package com.taskflow.recurring;

import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.dto.CreateTaskRequest;
import com.taskflow.task.service.TaskAccess;
import com.taskflow.task.service.TaskService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;

@Service
public class RecurringService {
    public enum Cadence {DAILY,WEEKLY,MONTHLY}
    public record Rule(long id,String title,String description,String priority,Long assigneeId,String cadence,
        int intervalCount,LocalDate anchorDate,String runTime,Integer dueAfterDays,boolean enabled,Instant nextRunAt,
        long version,long actorId){}
    public record Run(long id,String title,Instant scheduledAt,Long taskId,String taskTitle,String state,String result,Instant finishedAt){}
    public record Page(List<Rule> rules,List<Run> runs,Long nextBefore,boolean canManage){}
    public record Candidate(long id,long projectId,long workspaceId,long version,Instant scheduledAt){}
    private static final String COLS="id,title,description,priority,assignee_id,cadence,interval_count,anchor_date,run_time,due_after_days,enabled,next_run_at,version,actor_id";
    private static final RowMapper<Rule> RULE=(r,i)->new Rule(r.getLong(1),r.getString(2),r.getString(3),r.getString(4),
        r.getObject(5,Long.class),r.getString(6),r.getInt(7),r.getObject(8,LocalDate.class),r.getObject(9,LocalTime.class).toString(),
        r.getObject(10,Integer.class),r.getBoolean(11),r.getTimestamp(12)==null?null:r.getTimestamp(12).toInstant(),r.getLong(13),r.getLong(14));
    private final JdbcTemplate db;
    private final ProjectAccess projects;
    private final TaskAccess access;
    private final TaskService tasks;
    public RecurringService(JdbcTemplate db,ProjectAccess projects,TaskAccess access,TaskService tasks){
        this.db=db;this.projects=projects;this.access=access;this.tasks=tasks;
    }
    private ProjectAccess.Context manage(long pid,long actor){var ctx=projects.forWrite(pid,actor);projects.requireAdministrator(ctx);projects.requireWritable(ctx);return ctx;}
    private static ResponseStatusException error(HttpStatus status,String msg){return new ResponseStatusException(status,msg);}
    private Rule rule(long pid,long id){return db.query("SELECT "+COLS+" FROM recurring_rules WHERE project_id=? AND id=? AND deleted_at IS NULL",RULE,pid,id).stream().findFirst().orElse(null);}
    private Rule required(long pid,long id){var r=rule(pid,id);if(r==null)throw error(HttpStatus.NOT_FOUND,"Recurring rule not found");return r;}
    private void version(Rule r,Long v){if(v==null||v<0)throw error(HttpStatus.BAD_REQUEST,"A non-negative version is required");if(r.version()!=v)throw error(HttpStatus.CONFLICT,"Resource version changed; reload and retry");}
    private boolean exists(String sql,Object...args){return Boolean.TRUE.equals(db.queryForObject(sql,Boolean.class,args));}
    private boolean activeMember(long pid,long uid){return exists("""
        SELECT EXISTS(SELECT 1 FROM project_members pm JOIN users u ON u.id=pm.user_id
          JOIN workspace_members wm ON wm.workspace_id=pm.workspace_id AND wm.user_id=pm.user_id
          WHERE pm.project_id=? AND pm.user_id=? AND u.enabled)
        """,pid,uid);}
    private void audit(ProjectAccess.Context ctx,Long tid,String before,String after,String subject){
        db.query("SELECT tf_audit_emit(?,?,?,?,'UPDATED','RECURRING',?,?,?)",(r,i)->0,
            ctx.project().getWorkspaceId(),ctx.project().getId(),tid,tid==null?"PROJECT":"TASK",before,after,subject);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Page list(long pid,long actor,Long before){
        var ctx=projects.forRead(pid,actor);
        var rules=db.query("SELECT "+COLS+" FROM recurring_rules WHERE project_id=? AND deleted_at IS NULL ORDER BY id DESC",RULE,pid);
        var runs=db.query("""
            SELECT r.id,r.title,r.scheduled_at,r.task_id,CASE WHEN t.deleted_at IS NULL THEN t.title END,r.state,r.result,r.finished_at
            FROM recurring_runs r LEFT JOIN tasks t ON t.id=r.task_id
            WHERE r.project_id=? AND r.id<? ORDER BY r.id DESC LIMIT 31
            """,(r,i)->new Run(r.getLong(1),r.getString(2),r.getTimestamp(3).toInstant(),r.getObject(4,Long.class),
               r.getString(5),r.getString(6),r.getString(7),r.getTimestamp(8).toInstant()),pid,before==null?Long.MAX_VALUE:before);
        boolean more=runs.size()>30;if(more)runs=List.copyOf(runs.subList(0,30));
        return new Page(rules,runs,more?runs.getLast().id():null,access.writable(ctx)&&access.isAdministrator(ctx));
    }
    @Transactional
    public Rule save(long pid,Long id,long actor,RecurringController.Input in){
        var ctx=manage(pid,actor);
        if(in.anchorDate().getYear()<2000||in.anchorDate().getYear()>2100||in.runTime().getSecond()!=0||in.runTime().getNano()!=0)
            throw error(HttpStatus.BAD_REQUEST,"Invalid recurrence schedule");
        if(in.enabled()&&in.assigneeId()!=null&&!activeMember(pid,in.assigneeId()))
            throw error(HttpStatus.BAD_REQUEST,"Recurring assignee must be an active project member");
        Rule old=id==null?null:required(pid,id);
        if(old!=null)version(old,in.version());
        else if(db.queryForObject("SELECT count(*) FROM recurring_rules WHERE project_id=? AND deleted_at IS NULL",Long.class,pid)>=30)
            throw error(HttpStatus.CONFLICT,"Recurring rule limit reached");
        String description=in.description()==null||in.description().isBlank()?null:in.description().strip();
        // Recalculate after now on create/edit/resume. Never replay an edited schedule's past slots.
        java.sql.Timestamp next=in.enabled()?db.queryForObject("SELECT tf_recurring_next(?,?,?, ?,now())",java.sql.Timestamp.class,
            in.anchorDate(),in.runTime(),in.intervalCount(),in.cadence().name()):null;
        Rule result;
        if(old==null)result=db.queryForObject("""
            INSERT INTO recurring_rules(project_id,title,description,priority,assignee_id,cadence,interval_count,anchor_date,run_time,due_after_days,enabled,next_run_at,actor_id)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING
            """+COLS,RULE,pid,in.title().strip(),description,in.priority().name(),in.assigneeId(),in.cadence().name(),in.intervalCount(),
            in.anchorDate(),in.runTime(),in.dueAfterDays(),in.enabled(),next,actor);
        else result=db.queryForObject("""
            UPDATE recurring_rules SET title=?,description=?,priority=?,assignee_id=?,cadence=?,interval_count=?,anchor_date=?,
              run_time=?,due_after_days=?,enabled=?,next_run_at=?,actor_id=?,version=version+1,retry_count=0,retry_after=NULL
            WHERE project_id=? AND id=? RETURNING
            """+COLS,RULE,in.title().strip(),description,in.priority().name(),in.assigneeId(),in.cadence().name(),in.intervalCount(),
            in.anchorDate(),in.runTime(),in.dueAfterDays(),in.enabled(),next,actor,pid,id);
        audit(ctx,null,old==null?null:old.title(),result.title(),null);return result;
    }
    @Transactional
    public void delete(long pid,long id,long actor,long expected){
        var ctx=manage(pid,actor);var r=required(pid,id);version(r,expected);
        db.update("UPDATE recurring_rules SET enabled=false,next_run_at=NULL,deleted_at=now(),version=version+1,retry_after=NULL,retry_count=0 WHERE id=?",id);
        audit(ctx,null,r.title(),null,null);
    }
    public List<Candidate> pending(){return db.query("""
        SELECT r.id,r.project_id,p.workspace_id,r.version,r.next_run_at FROM recurring_rules r
        JOIN projects p ON p.id=r.project_id JOIN workspaces w ON w.id=p.workspace_id
        WHERE r.enabled AND r.deleted_at IS NULL AND r.next_run_at<=now() AND (r.retry_after IS NULL OR r.retry_after<=now())
          AND p.status='ACTIVE' AND w.status='ACTIVE'
        ORDER BY r.next_run_at,r.id LIMIT 30
        """,(r,i)->new Candidate(r.getLong(1),r.getLong(2),r.getLong(3),r.getLong(4),r.getTimestamp(5).toInstant()));}
    // Same workspace -> project lock order as TaskService. Re-read after locking
    // so concurrent workers, edits, deletion and archive cannot duplicate a slot.
    private Rule lock(Candidate c){
        if(db.queryForList("SELECT id FROM workspaces WHERE id=? AND status='ACTIVE' FOR UPDATE",Long.class,c.workspaceId()).isEmpty())return null;
        if(db.queryForList("SELECT id FROM projects WHERE id=? AND workspace_id=? AND status='ACTIVE' FOR UPDATE",Long.class,c.projectId(),c.workspaceId()).isEmpty())return null;
        var r=rule(c.projectId(),c.id());
        if(r==null||!r.enabled()||r.version()!=c.version()||!Objects.equals(r.nextRunAt(),c.scheduledAt()))return null;
        if(!exists("SELECT EXISTS(SELECT 1 FROM recurring_rules WHERE id=? AND next_run_at<=now() AND (retry_after IS NULL OR retry_after<=now()))",c.id()))return null;
        return r;
    }
    private void log(Candidate c,Rule r,Long tid,String state,String result){
        db.update("INSERT INTO recurring_runs(rule_id,project_id,scheduled_at,task_id,title,state,result) VALUES(?,?,?,?,?,?,?)",
            r.id(),c.projectId(),java.sql.Timestamp.from(c.scheduledAt()),tid,r.title(),state,result);
    }
    private void pause(long id){db.update("UPDATE recurring_rules SET enabled=false,next_run_at=NULL,version=version+1,retry_count=0,retry_after=NULL WHERE id=?",id);}
    @Transactional
    public void process(Candidate c){
        var r=lock(c);if(r==null)return;
        if(exists("SELECT EXISTS(SELECT 1 FROM recurring_runs WHERE rule_id=? AND scheduled_at=?)",r.id(),java.sql.Timestamp.from(c.scheduledAt()))){
            advance(r.id());return;
        }
        if(!exists("""
            SELECT EXISTS(SELECT 1 FROM workspace_members wm JOIN users u ON u.id=wm.user_id
            WHERE wm.workspace_id=? AND wm.user_id=? AND wm.role IN ('OWNER','ADMIN') AND u.enabled)
            """,c.workspaceId(),r.actorId())){
            log(c,r,null,"SKIPPED","ACCESS_CHANGED");pause(r.id());return;
        }
        if(r.assigneeId()!=null&&!activeMember(c.projectId(),r.assigneeId())){
            log(c,r,null,"SKIPPED","ASSIGNEE_UNAVAILABLE");pause(r.id());return;
        }
        LocalDate today=db.queryForObject("SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date",LocalDate.class);
        var task=tasks.create(c.projectId(),r.actorId(),new CreateTaskRequest(r.title(),r.description(),"TODO",r.priority(),
            today,r.dueAfterDays()==null?null:today.plusDays(r.dueAfterDays()),r.assigneeId()));
        db.query("SELECT tf_audit_emit(?,?,?,'TASK','UPDATED','RECURRING',NULL,?,NULL)",(rs,i)->0,c.workspaceId(),c.projectId(),task.id(),r.title());
        log(c,r,task.id(),"SUCCEEDED","CREATED");
        advance(r.id());
    }
    private void advance(long id){
        // At most one catch-up task after downtime; next slot strictly after now.
        db.update("""
            UPDATE recurring_rules SET next_run_at=tf_recurring_next(anchor_date,run_time,interval_count,cadence, greatest(now(),next_run_at)),
              retry_after=NULL,retry_count=0 WHERE id=?
            """,id);
    }
    @Transactional
    public void failed(Candidate c){
        var r=lock(c);if(r==null)return;
        int retries=db.queryForObject("SELECT retry_count FROM recurring_rules WHERE id=?",Integer.class,r.id());
        if(retries>=2){log(c,r,null,"FAILED","EXECUTION_FAILED");pause(r.id());}
        else db.update("UPDATE recurring_rules SET retry_count=retry_count+1,retry_after=now()+interval '60 seconds' WHERE id=?",r.id());
    }
}
