package com.taskflow.planning;

import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.service.TaskAccess;
import com.taskflow.task.entity.TaskStatus;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDate;
import java.util.*;

@Service
public class PlanningService {
    private final JdbcTemplate db;
    private final ProjectAccess projects;
    private final TaskAccess tasks;
    public PlanningService(JdbcTemplate db,ProjectAccess projects,TaskAccess tasks){
        this.db=db;this.projects=projects;this.tasks=tasks;
    }
    public record Node(long id,String title,String status,LocalDate startDate,LocalDate dueDate,Long milestoneId) {}
    public record Edge(long taskId,long predecessorId) {}
    public record Milestone(long id,String title,String description,LocalDate dueDate,long version) {}
    public record Plan(List<Node> tasks,List<Edge> dependencies,List<Milestone> milestones,boolean canManage,LocalDate today) {}
    private static final RowMapper<Milestone> MILESTONE=(rs,i)->new Milestone(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getObject(4,LocalDate.class),rs.getLong(5));
    private static ResponseStatusException conflict(String msg){return new ResponseStatusException(HttpStatus.CONFLICT,msg);}
    private static ResponseStatusException bad(String msg){return new ResponseStatusException(HttpStatus.BAD_REQUEST,msg);}
    private static ResponseStatusException missing(String msg){return new ResponseStatusException(HttpStatus.NOT_FOUND,msg);}
    private long count(String sql,Object...args){return db.queryForObject(sql,Long.class,args);}
    private TaskAccess.Context edit(long tid,long actor){var ctx=tasks.forWrite(tid,actor);tasks.requireEditor(ctx);return ctx;}
    private ProjectAccess.Context manage(long pid,long actor){var ctx=projects.forWrite(pid,actor);projects.requireAdministrator(ctx);projects.requireWritable(ctx);return ctx;}
    private void audit(ProjectAccess.Context ctx,Long task,String field,String before,String after,String subject){
        db.query("SELECT tf_audit_emit(?,?,?,?,'UPDATED',?,?,?,?)",(rs,i)->0,ctx.project().getWorkspaceId(),ctx.project().getId(),task,task==null?"PROJECT":"TASK",field,before,after,subject);
    }
    private Node node(long pid,long id){
        return db.query("""
            SELECT t.id,t.title,t.status,t.start_date,t.due_date,l.milestone_id
            FROM tasks t LEFT JOIN task_milestone_links l ON l.task_id=t.id
            WHERE t.project_id=? AND t.id=? AND t.deleted_at IS NULL
            """, (rs,i)->new Node(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getObject(4,LocalDate.class),rs.getObject(5,LocalDate.class),rs.getObject(6,Long.class)),pid,id)
            .stream().findFirst().orElseThrow(()->missing("Dependency task not found"));
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Plan plan(long pid,long actor){
        var ctx=projects.forRead(pid,actor);
        var nodes=db.query("""
            SELECT t.id,t.title,t.status,t.start_date,t.due_date,l.milestone_id
            FROM tasks t LEFT JOIN task_milestone_links l ON l.task_id=t.id
            WHERE t.project_id=? AND t.deleted_at IS NULL ORDER BY t.title,t.id
            """,(rs,i)->new Node(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getObject(4,LocalDate.class),rs.getObject(5,LocalDate.class),rs.getObject(6,Long.class)),pid);
        var edges=db.query("""
            SELECT d.task_id,d.predecessor_id FROM task_dependencies d
            JOIN tasks t ON t.id=d.task_id JOIN tasks p ON p.id=d.predecessor_id
            WHERE d.project_id=? AND t.deleted_at IS NULL AND p.deleted_at IS NULL ORDER BY d.task_id,d.predecessor_id
            """,(rs,i)->new Edge(rs.getLong(1),rs.getLong(2)),pid);
        var milestones=db.query("SELECT id,title,description,due_date,version FROM project_milestones WHERE project_id=? ORDER BY due_date,id",MILESTONE,pid);
        return new Plan(nodes,edges,milestones,tasks.writable(ctx)&&tasks.isAdministrator(ctx),LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")));
    }
    // Called ONLY inside the project's existing write transaction/lock,
    // before changing status. Do not prevent moving back to planning columns.
    public void checkTransition(long tid,TaskStatus from,TaskStatus to){
        if(from==to||to==TaskStatus.BACKLOG||to==TaskStatus.TODO)return;
        if(count("""
            SELECT count(*) FROM task_dependencies d JOIN tasks p ON p.id=d.predecessor_id
            WHERE d.task_id=? AND p.deleted_at IS NULL AND p.status<>'DONE'
            """,tid)>0)throw conflict("Task is blocked by unfinished dependencies");
    }
    @Transactional
    public void link(long tid,long predecessor,long actor,boolean add){
        var ctx=edit(tid,actor);long pid=ctx.task().getProjectId();
        if(tid==predecessor)throw bad("A task cannot depend on itself");
        var p=node(pid,predecessor);
        if(!add){
            if(db.update("DELETE FROM task_dependencies WHERE task_id=? AND predecessor_id=?",tid,predecessor)>0)
                audit(ctx.project(),tid,"DEPENDENCY",p.title(),null,null);
            return;
        }
        if(count("SELECT count(*) FROM task_dependencies WHERE task_id=? AND predecessor_id=?",tid,predecessor)>0)return;
        if(count("SELECT count(*) FROM task_dependencies WHERE task_id=?",tid)>=50||
            count("SELECT count(*) FROM task_dependencies WHERE project_id=?",pid)>=5000)throw conflict("Dependency limit reached");
        // Traverse backwards from the prerequisite. UNION (not UNION ALL) bounds
        // visits even if pre-existing maintenance data contains a cycle.
        boolean cycle=Boolean.TRUE.equals(db.queryForObject("""
            WITH RECURSIVE ancestors(id) AS (
                SELECT CAST(? AS bigint)
                UNION
                SELECT d.predecessor_id FROM task_dependencies d JOIN ancestors a ON d.task_id=a.id WHERE d.project_id=?
            ) SELECT EXISTS(SELECT 1 FROM ancestors WHERE id=?)
            """,Boolean.class,predecessor,pid,tid));
        if(cycle)throw conflict("Dependency would create a cycle");
        db.update("INSERT INTO task_dependencies(project_id,task_id,predecessor_id) VALUES(?,?,?)",pid,tid,predecessor);
        audit(ctx.project(),tid,"DEPENDENCY",null,p.title(),null);
    }
    private Milestone milestone(long pid,long id){
        return db.query("SELECT id,title,description,due_date,version FROM project_milestones WHERE project_id=? AND id=?",MILESTONE,pid,id)
            .stream().findFirst().orElseThrow(()->missing("Milestone not found"));
    }
    private void validate(String title,String description,LocalDate due){
        if(title==null||title.isBlank()||title.length()>120||description==null||description.length()>500||due==null||due.getYear()<1||due.getYear()>9999)
            throw bad("Invalid milestone data");
    }
    private void version(Milestone m,Long v){
        if(v==null||v<0)throw bad("A non-negative version is required");
        if(v!=m.version())throw conflict("Resource version changed; reload and retry");
    }
    @Transactional
    public Milestone create(long pid,long actor,String title,String description,LocalDate due){
        var ctx=manage(pid,actor);description=description==null?"":description.strip();validate(title,description,due);
        if(count("SELECT count(*) FROM project_milestones WHERE project_id=?",pid)>=100)throw conflict("Milestone limit reached");
        var m=db.queryForObject("INSERT INTO project_milestones(project_id,title,description,due_date) VALUES(?,?,?,?) RETURNING id,title,description,due_date,version",MILESTONE,pid,title.strip(),description,due);
        audit(ctx,null,"MILESTONE",null,m.title(),null);return m;
    }
    @Transactional
    public Milestone update(long pid,long id,long actor,String title,String description,LocalDate due,Long expected){
        var ctx=manage(pid,actor);var old=milestone(pid,id);version(old,expected);
        description=description==null?"":description.strip();validate(title,description,due);title=title.strip();
        if(old.title().equals(title)&&old.description().equals(description)&&old.dueDate().equals(due))return old;
        var m=db.queryForObject("UPDATE project_milestones SET title=?,description=?,due_date=?,version=version+1 WHERE id=? AND project_id=? RETURNING id,title,description,due_date,version",MILESTONE,title,description,due,id,pid);
        if(!old.title().equals(title))audit(ctx,null,"MILESTONE",old.title(),title,null);
        if(!old.dueDate().equals(due))audit(ctx,null,"MILESTONE_DATE",old.dueDate().toString(),due.toString(),title);
        if(!old.description().equals(description))audit(ctx,null,"MILESTONE_DESCRIPTION",null,null,title);
        return m;
    }
    @Transactional
    public void delete(long pid,long id,long actor,long expected){
        var ctx=manage(pid,actor);var old=milestone(pid,id);version(old,expected);
        db.update("DELETE FROM project_milestones WHERE project_id=? AND id=?",pid,id);
        audit(ctx,null,"MILESTONE",old.title(),null,null);
    }
    @Transactional
    public void assign(long tid,long actor,Long expected,Long target){
        var ctx=edit(tid,actor);long pid=ctx.task().getProjectId();
        var old=node(pid,tid).milestoneId();
        if(!Objects.equals(expected,old))throw conflict("Resource version changed; reload and retry");
        if(Objects.equals(old,target))return;
        var before=old==null?null:milestone(pid,old).title();
        var after=target==null?null:milestone(pid,target).title();
        if(target==null)db.update("DELETE FROM task_milestone_links WHERE task_id=?",tid);
        else db.update("""
            INSERT INTO task_milestone_links(task_id,project_id,milestone_id) VALUES(?,?,?)
            ON CONFLICT(task_id) DO UPDATE SET milestone_id=excluded.milestone_id
            """,tid,pid,target);
        audit(ctx.project(),tid,"MILESTONE_LINK",before,after,null);
    }
}
