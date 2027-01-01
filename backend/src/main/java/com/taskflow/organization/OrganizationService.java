package com.taskflow.organization;

import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.service.TaskAccess;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@Service
public class OrganizationService {
    private static final Set<String> COLORS = Set.of("SLATE","BLUE","CYAN","GREEN","AMBER","ROSE","VIOLET","ORANGE");
    private final JdbcTemplate db;
    private final ProjectAccess projects;
    private final TaskAccess tasks;
    public OrganizationService(JdbcTemplate db, ProjectAccess projects, TaskAccess tasks) {
        this.db = db; this.projects = projects; this.tasks = tasks;
    }
    public record Label(long id, String name, String color, long version) {}
    public record Subtask(long id, String title, boolean done, long version) {}
    public record TaskSummary(List<Long> labelIds, int total, int completed) {}
    public record ProjectSummary(List<Label> labels, Map<Long, TaskSummary> tasks, boolean canManage) {}
    public record TaskOrganization(List<Label> labels, List<Long> labelIds, List<Subtask> subtasks, boolean canEdit) {}
    private static final RowMapper<Label> LABEL = (rs,i) -> new Label(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getLong(4));
    private static final RowMapper<Subtask> SUBTASK = (rs,i) -> new Subtask(rs.getLong(1),rs.getString(2),rs.getBoolean(3),rs.getLong(4));

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public ProjectSummary project(long pid, long actor) {
        var ctx = projects.forRead(pid, actor);
        Map<Long,TaskSummary> summary = new LinkedHashMap<>();
        db.query("""
            SELECT l.task_id,l.label_id FROM task_label_links l JOIN tasks t ON t.id=l.task_id
            WHERE l.project_id=? AND t.deleted_at IS NULL ORDER BY l.task_id,l.label_id
            """, (RowCallbackHandler) rs -> summary.computeIfAbsent(rs.getLong(1),
                k -> new TaskSummary(new ArrayList<>(),0,0)).labelIds().add(rs.getLong(2)), pid);
        db.query("""
            SELECT s.task_id,count(*),count(*) FILTER (WHERE s.done) FROM task_subtasks s JOIN tasks t ON t.id=s.task_id
            WHERE s.project_id=? AND t.deleted_at IS NULL GROUP BY s.task_id
            """, (RowCallbackHandler) rs -> {
                long tid=rs.getLong(1);
                var old=summary.get(tid);
                summary.put(tid,new TaskSummary(old==null?List.of():old.labelIds(),rs.getInt(2),rs.getInt(3)));
            }, pid);
        return new ProjectSummary(labels(pid), summary, tasks.writable(ctx) && tasks.isAdministrator(ctx));
    }
    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public TaskOrganization task(long tid,long actor) {
        var ctx=tasks.forRead(tid,actor);
        return new TaskOrganization(labels(ctx.task().getProjectId()),
            db.queryForList("SELECT label_id FROM task_label_links WHERE task_id=? ORDER BY label_id",Long.class,tid),
            db.query("SELECT id,title,done,version FROM task_subtasks WHERE task_id=? ORDER BY id",SUBTASK,tid),
            tasks.writable(ctx.project()) && tasks.mayEdit(ctx.task(),ctx.project()));
    }
    @Transactional
    public Label createLabel(long pid,long actor,String name,String color) {
        var ctx=manage(pid,actor);
        name=labelName(name,color);
        if(count("SELECT count(*) FROM project_labels WHERE project_id=?",pid)>=50) throw conflict("Project label limit reached");
        unique(pid,name,0);
        Label created=db.queryForObject("INSERT INTO project_labels(project_id,name,color) VALUES(?,?,?) RETURNING id,name,color,version",LABEL,pid,name,color);
        audit(ctx,null,"PROJECT","LABEL",null,name,null);
        return created;
    }
    @Transactional
    public Label editLabel(long pid,long id,long actor,String name,String color,Long version) {
        var ctx=manage(pid,actor);
        var old=label(pid,id); requireVersion(old.version(),version);
        name=labelName(name,color);
        unique(pid,name,id);
        if(old.name().equals(name)&&old.color().equals(color)) return old;
        var updated=db.queryForObject("UPDATE project_labels SET name=?,color=?,version=version+1 WHERE project_id=? AND id=? RETURNING id,name,color,version",LABEL,name,color,pid,id);
        if(!old.name().equals(name)) audit(ctx,null,"PROJECT","LABEL",old.name(),name,null);
        if(!old.color().equals(color)) audit(ctx,null,"PROJECT","LABEL_COLOR",old.color(),color,name);
        return updated;
    }
    @Transactional
    public void deleteLabel(long pid,long id,long actor,long version) {
        var ctx=manage(pid,actor); var old=label(pid,id); requireVersion(old.version(),version);
        db.update("DELETE FROM project_labels WHERE project_id=? AND id=?",pid,id);
        audit(ctx,null,"PROJECT","LABEL",old.name(),null,null);
    }
    @Transactional
    public void link(long tid,long id,long actor,boolean add) {
        var ctx=edit(tid,actor); long pid=ctx.task().getProjectId();
        var label=label(pid,id);
        if(add) {
            if(count("SELECT count(*) FROM task_label_links WHERE task_id=? AND label_id=?",tid,id)>0) return;
            if(count("SELECT count(*) FROM task_label_links WHERE task_id=?",tid)>=12) throw conflict("Task label limit reached");
            db.update("INSERT INTO task_label_links(project_id,task_id,label_id) VALUES(?,?,?)",pid,tid,id);
        } else if(db.update("DELETE FROM task_label_links WHERE task_id=? AND label_id=?",tid,id)==0) return;
        audit(ctx.project(),tid,"TASK","LABEL",add?null:label.name(),add?label.name():null,null);
    }
    @Transactional
    public Subtask createSubtask(long tid,long actor,String title) {
        var ctx=edit(tid,actor); title=clean(title,200);
        if(count("SELECT count(*) FROM task_subtasks WHERE task_id=?",tid)>=100) throw conflict("Subtask limit reached");
        var sub=db.queryForObject("INSERT INTO task_subtasks(project_id,task_id,title) VALUES(?,?,?) RETURNING id,title,done,version",
                SUBTASK,ctx.task().getProjectId(),tid,title);
        audit(ctx.project(),tid,"TASK","SUBTASK",null,title,null); return sub;
    }
    @Transactional
    public Subtask editSubtask(long tid,long id,long actor,String title,Boolean done,Long version) {
        var ctx=edit(tid,actor); var old=subtask(tid,id); requireVersion(old.version(),version);
        title=clean(title,200);
        if(done==null) throw bad("Subtask completion is required");
        if(old.title().equals(title)&&old.done()==done) return old;
        var updated=db.queryForObject("UPDATE task_subtasks SET title=?,done=?,version=version+1 WHERE task_id=? AND id=? RETURNING id,title,done,version",
                SUBTASK,title,done,tid,id);
        if(!old.title().equals(title)) audit(ctx.project(),tid,"TASK","SUBTASK",old.title(),title,null);
        if(old.done()!=done) audit(ctx.project(),tid,"TASK","SUBTASK_DONE",String.valueOf(old.done()),String.valueOf(done),title);
        return updated;
    }
    @Transactional
    public void deleteSubtask(long tid,long id,long actor,long version) {
        var ctx=edit(tid,actor); var old=subtask(tid,id); requireVersion(old.version(),version);
        db.update("DELETE FROM task_subtasks WHERE task_id=? AND id=?",tid,id);
        audit(ctx.project(),tid,"TASK","SUBTASK",old.title(),null,null);
    }

    private ProjectAccess.Context manage(long pid,long actor) {
        var ctx=projects.forWrite(pid,actor); projects.requireAdministrator(ctx); projects.requireWritable(ctx); return ctx;
    }
    private TaskAccess.Context edit(long tid,long actor) {
        var ctx=tasks.forWrite(tid,actor); tasks.requireEditor(ctx); return ctx;
    }
    private List<Label> labels(long pid) {
        return db.query("SELECT id,name,color,version FROM project_labels WHERE project_id=? ORDER BY id",LABEL,pid);
    }
    private Label label(long pid,long id) {
        return db.query("SELECT id,name,color,version FROM project_labels WHERE project_id=? AND id=?",LABEL,pid,id)
            .stream().findFirst().orElseThrow(()->missing("Label not found"));
    }
    private Subtask subtask(long tid,long id) {
        return db.query("SELECT id,title,done,version FROM task_subtasks WHERE task_id=? AND id=?",SUBTASK,tid,id)
            .stream().findFirst().orElseThrow(()->missing("Subtask not found"));
    }
    private long count(String sql,Object... args) { return db.queryForObject(sql,Long.class,args); }
    private void unique(long pid,String name,long id) {
        if(count("SELECT count(*) FROM project_labels WHERE project_id=? AND tf_search_normalize(name)=tf_search_normalize(?) AND id<>?",pid,name,id)>0)
            throw conflict("Label name already exists");
    }
    private String labelName(String name,String color) {
        if(color==null||!COLORS.contains(color)) throw bad("Invalid label color");
        name=clean(name,40);
        if(db.queryForObject("SELECT tf_search_normalize(?)",String.class,name).isBlank()) throw bad("Invalid label name");
        return name;
    }
    private static String clean(String name,int max) {
        if(name==null||name.isBlank()||name.length()>max) throw bad("Invalid name or title");
        return name.strip();
    }
    private static void requireVersion(long actual,Long expected) {
        if(expected==null||expected<0) throw bad("A non-negative version is required");
        if(expected!=actual) throw conflict("Resource version changed; reload and retry");
    }
    private void audit(ProjectAccess.Context ctx,Long tid,String category,String field,String before,String after,String subject) {
        db.query("SELECT tf_audit_emit(?,?,?,?,'UPDATED',?,?,?,?)",(rs,i)->0,
            ctx.project().getWorkspaceId(),ctx.project().getId(),tid,category,field,before,after,subject);
    }
    private static ResponseStatusException missing(String s) { return new ResponseStatusException(HttpStatus.NOT_FOUND,s); }
    private static ResponseStatusException conflict(String s) { return new ResponseStatusException(HttpStatus.CONFLICT,s); }
    private static ResponseStatusException bad(String s) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,s); }
}
