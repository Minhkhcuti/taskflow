package com.taskflow.trash;

import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.service.TaskAccess;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.List;

@Service
public class TrashService {
    private final JdbcTemplate db;
    private final ProjectAccess projects;
    private final TaskAccess tasks;
    public TrashService(JdbcTemplate db,ProjectAccess projects,TaskAccess tasks){this.db=db;this.projects=projects;this.tasks=tasks;}
    public record Item(long id,String title,String status,String priority,String deletedBy,Instant deletedAt,Instant restoreUntil,
        long version,long attachmentCount,long commentCount,boolean canRestore){}
    public record Page(List<Item> items,long total,long expired,long fileBytes,int page,int size,boolean canManage){}
    private static final RowMapper<Item> ITEM=(r,i)->new Item(r.getLong(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),
        r.getTimestamp(6).toInstant(),r.getTimestamp(7).toInstant(),r.getLong(8),r.getLong(9),r.getLong(10),r.getBoolean(11));
    private record Deleted(long version,String title,String status,boolean canRestore){}
    private static ResponseStatusException error(HttpStatus s,String m){return new ResponseStatusException(s,m);}
    private static final String SCOPE=" WHERE t.project_id=? AND t.deleted_at IS NOT NULL AND t.purged_at IS NULL";
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Page list(long pid,long actor,String q,boolean expiredOnly,int page,int size){
        var ctx=projects.forRead(pid,actor);
        // Trash reveals removed content. Restrict it to workspace owners/admins.
        projects.requireAdministrator(ctx);
        if(q.length()>100||page<0||page>100000||size<1||size>50)throw error(HttpStatus.BAD_REQUEST,"Invalid trash page");
        String filter=" AND strpos(tf_search_normalize(t.title),tf_search_normalize(?))>0"+(expiredOnly?" AND t.restore_until<=now()":"");
        // strpos(text,'') is 1 and therefore returns all rows for empty search.
        long total=db.queryForObject("SELECT count(*) FROM tasks t"+SCOPE+filter,Long.class,pid,q.strip());
        long expired=db.queryForObject("SELECT count(*) FROM tasks t"+SCOPE+" AND t.restore_until<=now()",Long.class,pid);
        long bytes=db.queryForObject("SELECT coalesce(sum(a.size_bytes),0) FROM task_attachments a JOIN tasks t ON t.id=a.task_id"+SCOPE,Long.class,pid);
        var rows=db.query("""
            SELECT t.id,t.title,t.status,t.priority,u.full_name,t.deleted_at,t.restore_until,t.version,
                (SELECT count(*) FROM task_attachments a WHERE a.task_id=t.id),
                (SELECT count(*) FROM comments c WHERE c.task_id=t.id AND c.deleted_at IS NULL),
                t.restore_until>now()
            FROM tasks t LEFT JOIN users u ON u.id=t.deleted_by
            """+SCOPE+filter+" ORDER BY t.deleted_at DESC,t.id DESC LIMIT ? OFFSET ?",ITEM,pid,q.strip(),size,(long)page*size);
        return new Page(rows,total,expired,bytes,page,size,tasks.writable(ctx));
    }
    private ProjectAccess.Context manage(long pid,long actor){
        var ctx=projects.forWrite(pid,actor);projects.requireAdministrator(ctx);projects.requireWritable(ctx);return ctx;
    }
    private Deleted require(long pid,long id,long version){
        var t=db.query("SELECT version,title,status,restore_until>now() FROM tasks WHERE project_id=? AND id=? AND deleted_at IS NOT NULL AND purged_at IS NULL",
            (r,i)->new Deleted(r.getLong(1),r.getString(2),r.getString(3),r.getBoolean(4)),pid,id).stream().findFirst()
            .orElseThrow(()->error(HttpStatus.NOT_FOUND,"Trashed task not found"));
        if(version<0)throw error(HttpStatus.BAD_REQUEST,"A non-negative version is required");
        if(version!=t.version())throw error(HttpStatus.CONFLICT,"Resource version changed; reload and retry");
        return t;
    }
    private void audit(ProjectAccess.Context ctx,long id,String field,String title){
        db.query("SELECT tf_audit_emit(?,?,?,'TASK','UPDATED',?,NULL,NULL,?)",(r,i)->0,
            ctx.project().getWorkspaceId(),ctx.project().getId(),id,field,title);
    }
    @Transactional
    public void restore(long pid,long id,long actor,long version){
        var ctx=manage(pid,actor);var t=require(pid,id,version);
        if(!t.canRestore())throw error(HttpStatus.CONFLICT,"Task recovery window expired");
        // Existing task mutations serialize on project lock; append to original column.
        int changed=db.update("""
            UPDATE tasks t SET deleted_at=NULL,version=version+1,updated_at=greatest(clock_timestamp(),updated_at),
              position=(SELECT coalesce(max(a.position),-1)+1 FROM tasks a
                  WHERE a.project_id=t.project_id AND a.status=t.status AND a.deleted_at IS NULL),
              assignee_id=CASE WHEN EXISTS(SELECT 1 FROM users u WHERE u.id=t.assignee_id AND u.enabled)
                  THEN t.assignee_id ELSE NULL END
            WHERE t.project_id=? AND t.id=? AND t.restore_until>now()
            """,pid,id);
        if(changed!=1)throw error(HttpStatus.CONFLICT,"Task recovery window expired");
        audit(ctx,id,"TASK_RESTORED",t.title());
    }
    @Transactional
    public void purge(long pid,long id,long actor,long version){
        var ctx=manage(pid,actor);var t=require(pid,id,version);
        // A legacy deleted task may still have a running timer. Do not erase it.
        if(Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM task_time_entries WHERE task_id=? AND ended_at IS NULL)",Boolean.class,id)))
            throw error(HttpStatus.CONFLICT,"Stop active timers before deleting task");
        // Retain a technical tombstone for automation/recurrence/time history
        // which has non-null references to tasks. Remove recoverable content.
        db.update("DELETE FROM task_attachments WHERE task_id=?",id);
        db.update("DELETE FROM comments WHERE task_id=?",id);
        db.update("DELETE FROM task_label_links WHERE task_id=?",id);
        db.update("DELETE FROM task_subtasks WHERE task_id=?",id);
        db.update("DELETE FROM task_custom_values WHERE task_id=?",id);
        db.update("DELETE FROM task_time_estimates WHERE task_id=?",id);
        db.update("DELETE FROM task_dependencies WHERE task_id=? OR predecessor_id=?",id,id);
        db.update("DELETE FROM task_milestone_links WHERE task_id=?",id);
        db.update("DELETE FROM notifications WHERE task_id=?",id);
        db.update("""
            UPDATE tasks SET title='[Đã xóa vĩnh viễn]',description=NULL,assignee_id=NULL,start_date=NULL,due_date=NULL,
                purged_at=clock_timestamp(),version=version+1,updated_at=greatest(clock_timestamp(),updated_at)
            WHERE id=? AND project_id=?
            """,id,pid);
        audit(ctx,id,"TASK_PURGED",t.title());
    }
}
