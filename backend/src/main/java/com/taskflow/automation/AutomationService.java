package com.taskflow.automation;

import com.taskflow.activity.ActivityActor;
import com.taskflow.notification.NotificationService;
import com.taskflow.project.service.ProjectAccess;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;

@Service
public class AutomationService {
    public enum Trigger {TASK_CREATED,STATUS_CHANGED,DUE_SOON,OVERDUE,DEPENDENCY_READY,MILESTONE_COMPLETED}
    public enum Status {BACKLOG,TODO,IN_PROGRESS,IN_REVIEW,DONE}
    public enum Priority {LOW,MEDIUM,HIGH,URGENT}
    public enum Action {ASSIGN,SET_PRIORITY,NOTIFY}
    public record Rule(long id,String name,String trigger,String conditionStatus,String conditionPriority,String action,Long targetUserId,String targetPriority,boolean enabled,long version,long actorId){}
    public record Run(long id,String ruleName,String trigger,long taskId,String taskTitle,String state,String result,Instant createdAt,Instant finishedAt){}
    public record Page(List<Rule> rules,List<Run> runs,Long nextBefore,boolean canManage){}
    private record Event(long id,long project,long task,long rule,long version,String trigger,String status,LocalDate due,Long milestone){}
    private record TaskRow(String status,String priority,Long assignee,LocalDate due){}
    private static final String COLUMNS="id,name,trigger_code,condition_status,condition_priority,action_code,target_user_id,target_priority,enabled,version,actor_id";
    private static final RowMapper<Rule> RULE=(r,i)->new Rule(r.getLong(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),r.getString(6),r.getObject(7,Long.class),r.getString(8),r.getBoolean(9),r.getLong(10),r.getLong(11));
    private final JdbcTemplate db;
    private final ProjectAccess projects;
    private final ActivityActor audit;
    private final NotificationService notifications;
    public AutomationService(JdbcTemplate db,ProjectAccess projects,ActivityActor audit,NotificationService notifications){this.db=db;this.projects=projects;this.audit=audit;this.notifications=notifications;}
    private boolean exists(String sql,Object... args){return Boolean.TRUE.equals(db.queryForObject(sql,Boolean.class,args));}
    private static ResponseStatusException error(HttpStatus status,String message){return new ResponseStatusException(status,message);}
    private ProjectAccess.Context manage(long pid,long actor){var ctx=projects.forWrite(pid,actor);projects.requireAdministrator(ctx);projects.requireWritable(ctx);return ctx;}
    private boolean member(long pid,long uid){return exists("""
        SELECT EXISTS(SELECT 1 FROM project_members pm JOIN projects p ON p.id=pm.project_id
        JOIN workspace_members wm ON wm.workspace_id=p.workspace_id AND wm.user_id=pm.user_id
        JOIN users u ON u.id=pm.user_id WHERE pm.project_id=? AND pm.user_id=? AND u.enabled)
        """,pid,uid);}
    private boolean activeUser(long id){return exists("SELECT EXISTS(SELECT 1 FROM users WHERE id=? AND enabled)",id);}
    private Rule rule(long pid,long id){return db.query("SELECT "+COLUMNS+" FROM automation_rules WHERE project_id=? AND id=? AND deleted_at IS NULL",RULE,pid,id).stream().findFirst().orElse(null);}
    private Rule required(long pid,long id){var r=rule(pid,id);if(r==null)throw error(HttpStatus.NOT_FOUND,"Automation rule not found");return r;}
    private void checkVersion(Rule r,Long expected){if(expected==null||r.version()!=expected)throw error(HttpStatus.CONFLICT,"Resource version changed; reload and retry");}
    private void log(ProjectAccess.Context ctx,long actor,Long task,String before,String after,String subject){
        audit.bind(actor);
        db.query("SELECT tf_audit_emit(?,?,?,?,'UPDATED','AUTOMATION',?,?,?)",(rs,i)->0,ctx.project().getWorkspaceId(),ctx.project().getId(),task,task==null?"PROJECT":"TASK",before,after,subject);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Page list(long pid,long actor,Long before){
        var ctx=projects.forRead(pid,actor);
        boolean manage=true;
        try{projects.requireAdministrator(ctx);projects.requireWritable(ctx);}catch(ResponseStatusException ex){manage=false;}
        var rules=db.query("SELECT "+COLUMNS+" FROM automation_rules WHERE project_id=? AND deleted_at IS NULL ORDER BY id DESC",RULE,pid);
        var runs=db.query("""
            SELECT a.id,a.rule_name,a.trigger_code,a.task_id,CASE WHEN t.deleted_at IS NULL THEN t.title END,a.state,a.result,a.created_at,a.finished_at
            FROM automation_runs a JOIN tasks t ON t.id=a.task_id WHERE a.project_id=? AND a.id<? ORDER BY a.id DESC LIMIT 31
            """,(r,i)->new Run(r.getLong(1),r.getString(2),r.getString(3),r.getLong(4),r.getString(5),r.getString(6),r.getString(7),r.getTimestamp(8).toInstant(),r.getTimestamp(9)==null?null:r.getTimestamp(9).toInstant()),pid,before==null?Long.MAX_VALUE:before);
        boolean more=runs.size()>30;if(more)runs=List.copyOf(runs.subList(0,30));
        return new Page(rules,runs,more?runs.getLast().id():null,manage);
    }
    private String name(Enum<?> value){return value==null?null:value.name();}
    @Transactional
    public Rule save(long pid,Long id,long actor,AutomationController.Input in){
        var ctx=manage(pid,actor);
        if(in.action()==Action.ASSIGN&&in.targetUserId()==null||in.action()==Action.SET_PRIORITY&&(in.targetPriority()==null||in.targetUserId()!=null)
            ||in.action()!=Action.SET_PRIORITY&&in.targetPriority()!=null)
            throw error(HttpStatus.BAD_REQUEST,"Invalid automation action");
        if(in.enabled()&&in.targetUserId()!=null&&!member(pid,in.targetUserId()))throw error(HttpStatus.BAD_REQUEST,"Automation target must be an active project member");
        if(id==null&&db.queryForObject("SELECT count(*) FROM automation_rules WHERE project_id=? AND deleted_at IS NULL",Long.class,pid)>=30)
            throw error(HttpStatus.CONFLICT,"Automation rule limit reached");
        Rule old=id==null?null:required(pid,id);if(old!=null)checkVersion(old,in.version());
        Rule r;
        if(id==null)r=db.queryForObject("INSERT INTO automation_rules(project_id,name,trigger_code,condition_status,condition_priority,action_code,target_user_id,target_priority,enabled,actor_id) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING "+COLUMNS,
            RULE,pid,in.name().strip(),name(in.trigger()),name(in.conditionStatus()),name(in.conditionPriority()),name(in.action()),in.targetUserId(),name(in.targetPriority()),in.enabled(),actor);
        else r=db.queryForObject("UPDATE automation_rules SET name=?,trigger_code=?,condition_status=?,condition_priority=?,action_code=?,target_user_id=?,target_priority=?,enabled=?,actor_id=?,version=version+1 WHERE project_id=? AND id=? RETURNING "+COLUMNS,
            RULE,in.name().strip(),name(in.trigger()),name(in.conditionStatus()),name(in.conditionPriority()),name(in.action()),in.targetUserId(),name(in.targetPriority()),in.enabled(),actor,pid,id);
        log(ctx,actor,null,old==null?null:old.name(),r.name(),null);return r;
    }
    @Transactional
    public void delete(long pid,long id,long actor,long expected){
        var ctx=manage(pid,actor);var r=required(pid,id);checkVersion(r,expected);
        db.update("UPDATE automation_rules SET enabled=false,deleted_at=now(),version=version+1 WHERE id=?",id);
        log(ctx,actor,null,r.name(),null,null);
    }
    // One scan is bounded. Deduplication is per rule/task/due date, even after rule edits.
    @Transactional
    public void scanDue(){
        db.update("""
            INSERT INTO automation_runs(rule_id,rule_version,project_id,task_id,rule_name,trigger_code,event_key,event_due)
            SELECT r.id,r.version,r.project_id,t.id,r.name,r.trigger_code,'due:'||r.trigger_code||':'||t.id||':'||t.due_date,t.due_date
            FROM automation_rules r JOIN tasks t ON t.project_id=r.project_id
            JOIN projects p ON p.id=r.project_id JOIN workspaces w ON w.id=p.workspace_id
            WHERE r.enabled AND r.deleted_at IS NULL AND p.status='ACTIVE' AND w.status='ACTIVE'
            AND t.deleted_at IS NULL AND t.status<>'DONE'
            AND (r.condition_status IS NULL OR r.condition_status=t.status)
            AND (r.condition_priority IS NULL OR r.condition_priority=t.priority)
            AND ((r.trigger_code='DUE_SOON' AND t.due_date BETWEEN (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AND (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date+1)
              OR (r.trigger_code='OVERDUE' AND t.due_date BETWEEN (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-30 AND (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-1))
            AND NOT EXISTS(SELECT 1 FROM automation_runs a WHERE a.rule_id=r.id AND a.event_key='due:'||r.trigger_code||':'||t.id||':'||t.due_date)
            ORDER BY t.due_date,r.id,t.id LIMIT 200 ON CONFLICT(rule_id,event_key) DO NOTHING
            """);
    }
    public List<Long> pending(){return db.queryForList("SELECT id FROM automation_runs WHERE state='PENDING' ORDER BY id LIMIT 100",Long.class);}
    private Event event(long id,boolean lock){return db.query("""
        SELECT id,project_id,task_id,rule_id,rule_version,trigger_code,event_status,event_due,milestone_id FROM automation_runs WHERE id=? AND state='PENDING'
        """+(lock?" FOR UPDATE":""),(r,i)->new Event(r.getLong(1),r.getLong(2),r.getLong(3),r.getLong(4),r.getLong(5),r.getString(6),r.getString(7),r.getObject(8,LocalDate.class),r.getObject(9,Long.class)),id).stream().findFirst().orElse(null);}
    private void finish(long id,String state,String result){db.update("UPDATE automation_runs SET state=?,result=?,finished_at=now() WHERE id=? AND state='PENDING'",state,result,id);}
    @Transactional
    public void process(long id){
        var e=event(id,false);if(e==null)return;
        var r=rule(e.project(),e.rule());
        if(r==null){finish(id,"SKIPPED","RULE_CHANGED");return;}
        ProjectAccess.Context ctx;
        try{ctx=manage(e.project(),r.actorId());}catch(ResponseStatusException ex){finish(id,"SKIPPED","ACCESS_CHANGED");return;}
        // Lock order is workspace -> project -> event, shared by task operations.
        e=event(id,true);if(e==null)return;
        r=rule(e.project(),e.rule());
        if(r==null||!r.enabled()||r.version()!=e.version()){finish(id,"SKIPPED","RULE_CHANGED");return;}
        if(!activeUser(r.actorId())){finish(id,"SKIPPED","ACCESS_CHANGED");return;}
        var t=db.query("SELECT status,priority,assignee_id,due_date FROM tasks WHERE id=? AND project_id=? AND deleted_at IS NULL",
            (rs,i)->new TaskRow(rs.getString(1),rs.getString(2),rs.getObject(3,Long.class),rs.getObject(4,LocalDate.class)),e.task(),e.project()).stream().findFirst().orElse(null);
        if(t==null){finish(id,"SKIPPED","TASK_MISSING");return;}
        if(!matches(e,r,t)){finish(id,"SKIPPED","CONDITION_NOT_MET");return;}
        Long recipient=r.targetUserId()==null?t.assignee():r.targetUserId();
        if(!r.action().equals("SET_PRIORITY")&&(recipient==null||!member(e.project(),recipient))){finish(id,"SKIPPED","TARGET_UNAVAILABLE");return;}
        audit.bind(r.actorId());
        if(r.action().equals("ASSIGN")){
            if(Objects.equals(t.assignee(),recipient)){finish(id,"SKIPPED","NO_CHANGE");return;}
            db.update("UPDATE tasks SET assignee_id=?,version=version+1,updated_at=now() WHERE id=?",recipient,e.task());
            notifications.send(t.assignee(),null,ctx.project().getWorkspaceId(),e.project(),e.task(),"TASK_UNASSIGNED",null);
            notifications.send(recipient,null,ctx.project().getWorkspaceId(),e.project(),e.task(),"TASK_ASSIGNED",null);
        }else if(r.action().equals("SET_PRIORITY")){
            if(r.targetPriority().equals(t.priority())){finish(id,"SKIPPED","NO_CHANGE");return;}
            db.update("UPDATE tasks SET priority=?,version=version+1,updated_at=now() WHERE id=?",r.targetPriority(),e.task());
        }else notifications.send(recipient,null,ctx.project().getWorkspaceId(),e.project(),e.task(),"AUTOMATION",e.trigger());
        log(ctx,r.actorId(),e.task(),null,r.name(),null);
        finish(id,"SUCCEEDED","EXECUTED");
    }
    private boolean matches(Event e,Rule r,TaskRow t){
        if(r.conditionStatus()!=null&&!r.conditionStatus().equals(t.status())||r.conditionPriority()!=null&&!r.conditionPriority().equals(t.priority())
            ||e.status()!=null&&!e.status().equals(t.status()))return false;
        LocalDate today=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        return switch(e.trigger()){
            case "DUE_SOON" -> t.due()!=null&&t.due().equals(e.due())&&!t.status().equals("DONE")&&!t.due().isBefore(today)&&!t.due().isAfter(today.plusDays(1));
            case "OVERDUE" -> t.due()!=null&&t.due().equals(e.due())&&!t.status().equals("DONE")&&t.due().isBefore(today);
            case "DEPENDENCY_READY" -> !t.status().equals("DONE")&&exists("""
                SELECT EXISTS(SELECT 1 FROM task_dependencies WHERE task_id=?)
                AND NOT EXISTS(SELECT 1 FROM task_dependencies d JOIN tasks p ON p.id=d.predecessor_id WHERE d.task_id=? AND p.deleted_at IS NULL AND p.status<>'DONE')
                """,e.task(),e.task());
            case "MILESTONE_COMPLETED" -> e.milestone()!=null&&exists("""
                SELECT EXISTS(SELECT 1 FROM task_milestone_links WHERE task_id=? AND milestone_id=?)
                AND NOT EXISTS(SELECT 1 FROM task_milestone_links l JOIN tasks t ON t.id=l.task_id WHERE l.milestone_id=? AND t.deleted_at IS NULL AND t.status<>'DONE')
                """,e.task(),e.milestone(),e.milestone());
            default -> true;
        };
    }
    @Transactional
    public void fail(long id){finish(id,"FAILED","EXECUTION_FAILED");}
}
