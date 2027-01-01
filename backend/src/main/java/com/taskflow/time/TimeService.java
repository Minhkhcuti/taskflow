package com.taskflow.time;

import com.taskflow.activity.ActivityActor;
import com.taskflow.task.service.TaskAccess;
import com.taskflow.workspace.service.WorkspaceAccess;
import com.taskflow.workspace.entity.WorkspaceRole;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class TimeService {
    static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final JdbcTemplate db;
    private final NamedParameterJdbcTemplate named;
    private final TaskAccess tasks;
    private final WorkspaceAccess workspaces;
    private final ActivityActor actors;
    public TimeService(JdbcTemplate db,NamedParameterJdbcTemplate named,TaskAccess tasks,WorkspaceAccess workspaces,ActivityActor actors){
        this.db=db;this.named=named;this.tasks=tasks;this.workspaces=workspaces;this.actors=actors;
    }
    public record Entry(long id,long taskId,long projectId,long userId,String userName,Instant startedAt,Instant endedAt,String source,String note,long version) {}
    public record Estimate(int minutes,long version) {}
    public record TaskTime(Estimate estimate,long totalSeconds,long entryCount,List<Entry> entries,boolean canEdit) {}
    public record Active(long id,Long taskId,Long projectId,Long workspaceId,String taskTitle,Instant startedAt) {}
    public record ActiveState(Active active,Instant serverNow) {}
    public record Project(long id,String name) {}
    public record Member(long id,String name) {}
    public record Day(long projectId,long memberId,LocalDate date,long seconds) {}
    public record EstimateBucket(long projectId,long memberId,long minutes) {}
    public record Summary(LocalDate today,LocalDate from,LocalDate to,List<Project> projects,List<Member> members,List<Day> days,List<EstimateBucket> estimates) {}
    public record SheetEntry(Entry entry,String taskTitle,String projectName,long seconds) {}
    public record Sheet(List<SheetEntry> items,int page,boolean hasMore) {}

    private static final String ENTRY_COLS="e.id,e.task_id,e.project_id,e.user_id,u.full_name,e.started_at,e.ended_at,e.source,e.note,e.version";
    private static final RowMapper<Entry> ENTRY=(rs,i)->new Entry(rs.getLong(1),rs.getLong(2),rs.getLong(3),rs.getLong(4),rs.getString(5),
        instant(rs,6),instant(rs,7),rs.getString(8),rs.getString(9),rs.getLong(10));
    private static Instant instant(java.sql.ResultSet rs,int column)throws java.sql.SQLException {
        OffsetDateTime date=rs.getObject(column,OffsetDateTime.class);return date==null?null:date.toInstant();
    }
    private static Instant now(){return Instant.now().truncatedTo(ChronoUnit.MILLIS);}
    private static OffsetDateTime ts(Instant i){return i.atOffset(ZoneOffset.UTC);}
    private static ResponseStatusException bad(String s){return new ResponseStatusException(HttpStatus.BAD_REQUEST,s);}
    private static ResponseStatusException conflict(String s){return new ResponseStatusException(HttpStatus.CONFLICT,s);}
    private static ResponseStatusException missing(){return new ResponseStatusException(HttpStatus.NOT_FOUND,"Time entry not found");}
    // Serialize all writes for one user, including across different workspaces.
    private void lockUser(long actor){
        db.query("SELECT pg_advisory_xact_lock(hashtextextended(?,0))",(rs,i)->0,"taskflow.time:"+actor);
    }
    private TaskAccess.Context edit(long task,long user){
        var ctx=tasks.forWrite(task,user);tasks.requireEditor(ctx);return ctx;
    }
    private Entry entry(long task,long id,long user){
        return db.query("SELECT "+ENTRY_COLS+" FROM task_time_entries e JOIN users u ON u.id=e.user_id WHERE e.task_id=? AND e.id=? AND e.user_id=?",ENTRY,task,id,user)
            .stream().findFirst().orElseThrow(TimeService::missing);
    }
    private Estimate estimate(long task){
        return db.query("SELECT minutes,version FROM task_time_estimates WHERE task_id=?",(rs,i)->new Estimate(rs.getInt(1),rs.getLong(2)),task)
            .stream().findFirst().orElse(new Estimate(0,0));
    }
    private void version(long actual,Long expected){
        if(expected==null||expected<0)throw bad("A non-negative version is required");
        if(actual!=expected)throw conflict("Resource version changed; reload and retry");
    }
    private void audit(long workspace,long project,long task,String field,String before,String after){
        // Never include private session notes in immutable audit records.
        db.query("SELECT tf_audit_emit(?,?,?,'TASK','UPDATED',?,?,?)",(rs,i)->0,workspace,project,task,field,before,after);
    }
    private void audit(TaskAccess.Context ctx,String field,String before,String after){
        audit(ctx.project().project().getWorkspaceId(),ctx.task().getProjectId(),ctx.task().getId(),field,before,after);
    }
    private String duration(Instant start,Instant end){return Long.toString(Duration.between(start,end).getSeconds());}
    private String note(String s){if(s==null)return "";if(s.length()>240)throw bad("Time note is too long");return s.strip();}
    private void noOverlap(long user,long ignore,Instant start,Instant end){
        boolean overlaps=Boolean.TRUE.equals(db.queryForObject("""
            SELECT EXISTS(SELECT 1 FROM task_time_entries WHERE user_id=? AND id<>?
                AND started_at<coalesce(CAST(? AS timestamptz),'infinity'::timestamptz)
                AND coalesce(ended_at,'infinity'::timestamptz)>?)
            """,Boolean.class,user,ignore,end==null?null:ts(end),ts(start)));
        if(overlaps)throw conflict("Time entry overlaps another session");
    }
    private Instant[] validate(Instant start,Instant end){
        if(start==null||end==null)throw bad("Start and end times are required");
        start=start.truncatedTo(ChronoUnit.MILLIS);end=end.truncatedTo(ChronoUnit.MILLIS);
        if(start.isBefore(Instant.parse("2000-01-01T00:00:00Z"))||end.isAfter(now())||!end.isAfter(start)||Duration.between(start,end).compareTo(Duration.ofHours(24))>0)
            throw bad("Manual time must be in the past and last at most 24 hours");
        return new Instant[]{start,end};
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public TaskTime task(long id,long actor){
        var ctx=tasks.forRead(id,actor);
        long seconds=db.queryForObject("SELECT floor(coalesce(sum(extract(epoch from ended_at-started_at)),0))::bigint FROM task_time_entries WHERE task_id=? AND ended_at IS NOT NULL",Long.class,id);
        long count=db.queryForObject("SELECT count(*) FROM task_time_entries WHERE task_id=? AND ended_at IS NOT NULL",Long.class,id);
        // Notes are visible only to the author; other team members see time records, not private notes.
        var entries=db.query("SELECT e.id,e.task_id,e.project_id,e.user_id,u.full_name,e.started_at,e.ended_at,e.source,CASE WHEN e.user_id=? THEN e.note ELSE '' END,e.version FROM task_time_entries e JOIN users u ON u.id=e.user_id WHERE e.task_id=? AND e.ended_at IS NOT NULL ORDER BY e.started_at DESC,e.id DESC LIMIT 30",ENTRY,actor,id);
        return new TaskTime(estimate(id),seconds,count,entries,tasks.writable(ctx.project())&&tasks.mayEdit(ctx.task(),ctx.project()));
    }
    @Transactional
    public Estimate estimate(long id,long actor,Integer minutes,Long expected){
        var ctx=edit(id,actor);var old=estimate(id);version(old.version(),expected);
        if(minutes==null||minutes<0||minutes>60000)throw bad("Estimate must be between 0 and 60000 minutes");
        if(old.minutes()==minutes)return old;
        var result=db.queryForObject("""
            INSERT INTO task_time_estimates(task_id,project_id,minutes) VALUES(?,?,?)
            ON CONFLICT(task_id) DO UPDATE SET minutes=excluded.minutes,version=task_time_estimates.version+1
            RETURNING minutes,version
            """,(rs,i)->new Estimate(rs.getInt(1),rs.getLong(2)),id,ctx.task().getProjectId(),minutes);
        audit(ctx,"TIME_ESTIMATE",Integer.toString(old.minutes()),Integer.toString(minutes));return result;
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public ActiveState active(long actor){
        // Return no project or task details if access was revoked. The owner can still stop their timer.
        var rows=db.query("""
            SELECT e.id,e.task_id,e.project_id,p.workspace_id,t.title,e.started_at,
              (t.deleted_at IS NULL AND EXISTS(SELECT 1 FROM workspace_members wm
                 WHERE wm.workspace_id=p.workspace_id AND wm.user_id=e.user_id
                   AND (wm.role IN ('OWNER','ADMIN') OR EXISTS(SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.user_id=e.user_id))))
            FROM task_time_entries e JOIN tasks t ON t.id=e.task_id JOIN projects p ON p.id=e.project_id
            WHERE e.user_id=? AND e.ended_at IS NULL
            """,(rs,i)->{
                boolean visible=rs.getBoolean(7);
                return new Active(rs.getLong(1),visible?rs.getLong(2):null,visible?rs.getLong(3):null,visible?rs.getLong(4):null,visible?rs.getString(5):null,instant(rs,6));
            },actor);
        return new ActiveState(rows.stream().findFirst().orElse(null),Instant.now());
    }
    @Transactional
    public void start(long id,long actor){
        lockUser(actor);
        var ctx=edit(id,actor);
        Instant start=now();
        if(Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM task_time_entries WHERE user_id=? AND ended_at IS NULL)",Boolean.class,actor)))throw conflict("A timer is already running");
        noOverlap(actor,0,start,null);
        db.update("INSERT INTO task_time_entries(task_id,project_id,user_id,started_at,source) VALUES(?,?,?,?,'TIMER')",id,ctx.task().getProjectId(),actor,ts(start));
        audit(ctx,"TIME_STARTED",null,null);
    }
    @Transactional
    public void stop(long id,long actor){
        lockUser(actor);
        // No current task access needed for ending your own timer; otherwise archival/revocation
        // could leave an un-stoppable timer. No details are returned by the endpoint.
        var row=db.query("""
            SELECT e.task_id,e.project_id,p.workspace_id,e.started_at
            FROM task_time_entries e JOIN projects p ON p.id=e.project_id
            WHERE e.id=? AND e.user_id=? AND e.ended_at IS NULL
            """,(rs,i)->new StopInfo(rs.getLong(1),rs.getLong(2),rs.getLong(3),instant(rs,4)),id,actor).stream().findFirst().orElseThrow(TimeService::missing);
        Instant end=now();if(!end.isAfter(row.start()))end=row.start().plusMillis(1);
        db.update("UPDATE task_time_entries SET ended_at=?,version=version+1 WHERE id=? AND user_id=? AND ended_at IS NULL",ts(end),id,actor);
        actors.bind(actor);
        audit(row.workspace(),row.project(),row.task(),"TIME_STOPPED",null,duration(row.start(),end));
    }
    private record StopInfo(long task,long project,long workspace,Instant start){}

    @Transactional
    public Entry create(long id,long actor,Instant start,Instant end,String note){
        lockUser(actor);var ctx=edit(id,actor);var bounds=validate(start,end);start=bounds[0];end=bounds[1];
        noOverlap(actor,0,start,end);
        long key=db.queryForObject("INSERT INTO task_time_entries(task_id,project_id,user_id,started_at,ended_at,source,note) VALUES(?,?,?,?,?,'MANUAL',?) RETURNING id",Long.class,id,ctx.task().getProjectId(),actor,ts(start),ts(end),note(note));
        audit(ctx,"TIME_ENTRY",null,duration(start,end));return entry(id,key,actor);
    }
    @Transactional
    public Entry update(long task,long id,long actor,Instant start,Instant end,String note,Long expected){
        lockUser(actor);var ctx=edit(task,actor);var old=entry(task,id,actor);version(old.version(),expected);
        if(old.endedAt()==null)throw conflict("Stop the timer before editing");
        // A long forgotten timer can still have its note edited without changing its interval.
        if(!Objects.equals(old.startedAt(),start)||!Objects.equals(old.endedAt(),end)){
            var bounds=validate(start,end);start=bounds[0];end=bounds[1];
        }
        noOverlap(actor,id,start,end);
        String clean=note(note);
        if(old.startedAt().equals(start)&&old.endedAt().equals(end)&&old.note().equals(clean))return old;
        db.update("UPDATE task_time_entries SET started_at=?,ended_at=?,note=?,version=version+1 WHERE id=?",ts(start),ts(end),clean,id);
        audit(ctx,"TIME_ENTRY",duration(old.startedAt(),old.endedAt()),duration(start,end));return entry(task,id,actor);
    }
    @Transactional
    public void delete(long task,long id,long actor,long expected){
        lockUser(actor);var ctx=edit(task,actor);var old=entry(task,id,actor);version(old.version(),expected);
        if(old.endedAt()==null)throw conflict("Stop the timer before editing");
        db.update("DELETE FROM task_time_entries WHERE id=?",id);audit(ctx,"TIME_ENTRY",duration(old.startedAt(),old.endedAt()),null);
    }

    private static final String SCOPE="""
        WITH scope AS (
            SELECT p.id,p.name FROM projects p WHERE p.workspace_id=:workspace AND (:admin OR EXISTS(
                SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.user_id=:actor))
        ), visible_entries AS (
            SELECT e.* FROM task_time_entries e JOIN scope p ON p.id=e.project_id
            JOIN tasks t ON t.id=e.task_id WHERE t.deleted_at IS NULL AND e.ended_at IS NOT NULL
        )
        """;
    private record Range(LocalDate today,LocalDate from,LocalDate to,MapSqlParameterSource args){}
    private Range range(long workspace,long actor,LocalDate from,LocalDate to){
        var member=workspaces.forRead(workspace,actor);LocalDate today=LocalDate.now(ZONE);
        to=to==null?today:to;from=from==null?to.minusDays(6):from;
        if(from.getYear()<2000||to.isAfter(today)||from.isAfter(to)||ChronoUnit.DAYS.between(from,to)>89)
            throw bad("Time report dates must span 1 to 90 days and end no later than today");
        var args=new MapSqlParameterSource().addValue("workspace",workspace).addValue("actor",actor).addValue("admin",member.getRole()!=WorkspaceRole.MEMBER)
            .addValue("fromDay",from).addValue("toDay",to).addValue("start",from.atStartOfDay(ZONE).toOffsetDateTime()).addValue("end",to.plusDays(1).atStartOfDay(ZONE).toOffsetDateTime());
        return new Range(today,from,to,args);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Summary summary(long workspace,long actor,LocalDate from,LocalDate to){
        var r=range(workspace,actor,from,to);var args=r.args();
        var projects=named.query(SCOPE+" SELECT id,name FROM scope ORDER BY name,id",args,(rs,i)->new Project(rs.getLong(1),rs.getString(2)));
        var members=named.query(SCOPE+"""
            SELECT u.id,u.full_name FROM users u WHERE u.id IN(
                SELECT pm.user_id FROM project_members pm JOIN scope p ON p.id=pm.project_id
                UNION SELECT user_id FROM visible_entries WHERE started_at<:end AND ended_at>:start
            ) ORDER BY u.full_name,u.id
            """,args,(rs,i)->new Member(rs.getLong(1),rs.getString(2)));
        var days=named.query(SCOPE+"""
            SELECT e.project_id,e.user_id,d.day::date,
               floor(sum(extract(epoch from least(e.ended_at,(d.day+interval '1 day') AT TIME ZONE 'Asia/Ho_Chi_Minh')-
                    greatest(e.started_at,d.day AT TIME ZONE 'Asia/Ho_Chi_Minh'))))::bigint
            FROM visible_entries e
            CROSS JOIN LATERAL generate_series(
                greatest(CAST(:fromDay AS date),(e.started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::timestamp,
                least(CAST(:toDay AS date),((e.ended_at-interval '1 microsecond') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::timestamp,
                interval '1 day') AS d(day)
            WHERE e.started_at<:end AND e.ended_at>:start
            GROUP BY e.project_id,e.user_id,d.day ORDER BY d.day,e.project_id,e.user_id
            """,args,(rs,i)->new Day(rs.getLong(1),rs.getLong(2),rs.getObject(3,LocalDate.class),rs.getLong(4)));
        var estimates=named.query(SCOPE+"""
            SELECT t.project_id,coalesce(t.assignee_id,0),sum(e.minutes)
            FROM task_time_estimates e JOIN tasks t ON t.id=e.task_id JOIN scope p ON p.id=t.project_id
            WHERE t.deleted_at IS NULL GROUP BY t.project_id,t.assignee_id
            """,args,(rs,i)->new EstimateBucket(rs.getLong(1),rs.getLong(2),rs.getLong(3)));
        return new Summary(r.today(),r.from(),r.to(),projects,members,days,estimates);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Sheet sheet(long workspace,long actor,LocalDate from,LocalDate to,Long project,List<Long> members,int page,int size){
        var r=range(workspace,actor,from,to);var args=r.args();
        if(page<0||page>100000||size<1||size>100||project!=null&&project<=0||members!=null&&(members.size()>200||members.stream().anyMatch(m->m==null||m<=0)))throw bad("Invalid timesheet filters");
        String where="";
        if(project!=null){where+=" AND e.project_id=:project";args.addValue("project",project);}
        if(members!=null&&!members.isEmpty()){where+=" AND e.user_id IN (:members)";args.addValue("members",members);}
        args.addValue("limit",size+1).addValue("offset",(long)page*size);
        var rows=named.query(SCOPE+"""
            SELECT e.id,e.task_id,e.project_id,e.user_id,u.full_name,e.started_at,e.ended_at,e.source,
                CASE WHEN e.user_id=:actor THEN e.note ELSE '' END,e.version,t.title,p.name,
                floor(extract(epoch from least(e.ended_at,:end)-greatest(e.started_at,:start)))::bigint
            FROM visible_entries e JOIN users u ON u.id=e.user_id JOIN tasks t ON t.id=e.task_id JOIN scope p ON p.id=e.project_id
            WHERE e.started_at<:end AND e.ended_at>:start
            """+where+" ORDER BY e.started_at DESC,e.id DESC LIMIT :limit OFFSET :offset",args,(rs,i)->new SheetEntry(ENTRY.mapRow(rs,i),rs.getString(11),rs.getString(12),rs.getLong(13)));
        boolean more=rows.size()>size;return new Sheet(more?List.copyOf(rows.subList(0,size)):rows,page,more);
    }
}
