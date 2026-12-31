package com.taskflow.files;

import com.taskflow.task.service.TaskAccess;
import com.taskflow.project.service.ProjectAccess;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;

@Service
public class AttachmentService {
    public static final long TASK_LIMIT=50L*FileValidation.MIB, WORKSPACE_LIMIT=250L*FileValidation.MIB;
    private final JdbcTemplate db;
    private final TaskAccess access;
    private final ProjectAccess projects;
    public AttachmentService(JdbcTemplate db, TaskAccess access, ProjectAccess projects) { this.db=db; this.access=access; this.projects=projects; }

    public record Item(long id, String filename, String mediaType, long sizeBytes, long uploaderId, String uploaderName, Instant createdAt) {}
    public record Listing(List<Item> items, long usedBytes, long maxBytes, int maxFiles, boolean canWrite) {}
    public record Download(String filename, byte[] bytes) {}
    private static final String META="SELECT a.id,a.filename,a.media_type,a.size_bytes,a.uploader_id,u.full_name,a.created_at FROM task_attachments a JOIN users u ON u.id=a.uploader_id ";
    private static Item item(ResultSet rs,int row) throws SQLException {
        return new Item(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getLong(4),rs.getLong(5),rs.getString(6),rs.getTimestamp(7).toInstant());
    }
    public record ProjectFile(Item file, long taskId, String taskTitle) {}
    public record ProjectFiles(List<ProjectFile> items, long total, long totalBytes, long matching, int page, int size) {}
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public ProjectFiles projectFiles(long project,long actor,String search,int page,int size) {
        projects.forRead(project,actor);
        if(page<0 || page>100000 || size<1 || size>50 || search.length()>180)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid file page");
        String from=" FROM task_attachments a JOIN tasks t ON t.id=a.task_id WHERE t.project_id=? AND t.deleted_at IS NULL";
        String where=" WHERE t.project_id=? AND t.deleted_at IS NULL AND (strpos(lower(a.filename),lower(?))>0 OR strpos(lower(t.title),lower(?))>0 OR ?='')";
        String q=search.strip();
        long total=db.queryForObject("SELECT count(*)"+from,Long.class,project);
        long bytes=db.queryForObject("SELECT COALESCE(sum(a.size_bytes),0)"+from,Long.class,project);
        long matching=db.queryForObject("SELECT count(*) FROM task_attachments a JOIN tasks t ON t.id=a.task_id"+where,Long.class,project,q,q,q);
        var rows=db.query("""
            SELECT a.id,a.filename,a.media_type,a.size_bytes,a.uploader_id,u.full_name,a.created_at,t.id,t.title
            FROM task_attachments a JOIN users u ON u.id=a.uploader_id JOIN tasks t ON t.id=a.task_id
            """+where+" ORDER BY a.id DESC LIMIT ? OFFSET ?",
            (rs,row)->new ProjectFile(item(rs,row),rs.getLong(8),rs.getString(9)),project,q,q,q,size,(long)page*size);
        return new ProjectFiles(rows,total,bytes,matching,page,size);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Listing list(long task,long actor) {
        var ctx=access.forRead(task,actor);
        var rows=db.query(META+"WHERE a.task_id=? ORDER BY a.id DESC",AttachmentService::item,task);
        return new Listing(rows,rows.stream().mapToLong(Item::sizeBytes).sum(),TASK_LIMIT,20,
                access.writable(ctx.project()) && access.mayEdit(ctx.task(),ctx.project()));
    }
    @Transactional
    public Item upload(long task,long actor,MultipartFile file) {
        // Same workspace -> project locking order as existing task writes; serializes quotas.
        var ctx=access.forWrite(task,actor);
        access.requireEditor(ctx);
        var accepted=FileValidation.attachment(file);
        long count=db.queryForObject("SELECT count(*) FROM task_attachments WHERE task_id=?",Long.class,task);
        long used=db.queryForObject("SELECT COALESCE(sum(size_bytes),0) FROM task_attachments WHERE task_id=?",Long.class,task);
        long workspaceUsed=db.queryForObject("""
            SELECT COALESCE(sum(a.size_bytes),0) FROM task_attachments a JOIN tasks t ON t.id=a.task_id
            JOIN projects p ON p.id=t.project_id WHERE p.workspace_id=?
            """,Long.class,ctx.project().project().getWorkspaceId());
        int size=accepted.bytes().length;
        if(count>=20 || used+size>TASK_LIMIT || workspaceUsed+size>WORKSPACE_LIMIT)
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Attachment storage limit reached");
        long id=db.queryForObject("""
            INSERT INTO task_attachments(task_id,uploader_id,filename,media_type,size_bytes,content)
            VALUES(?,?,?,?,?,?) RETURNING id
            """,Long.class,task,actor,accepted.name(),accepted.type(),size,accepted.bytes());
        return db.queryForObject(META+"WHERE a.id=?",AttachmentService::item,id);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Download download(long task,long actor,long id) {
        access.forRead(task,actor);
        return db.query("SELECT filename,content FROM task_attachments WHERE task_id=? AND id=?",
            (rs,row)->new Download(rs.getString(1),rs.getBytes(2)),task,id).stream().findFirst().orElseThrow(AttachmentService::notFound);
    }
    @Transactional
    public void remove(long task,long actor,long id) {
        var ctx=access.forWrite(task,actor);
        access.requireEditor(ctx);
        // Any current task editor can maintain its files, same rule as task content.
        if(db.update("DELETE FROM task_attachments WHERE task_id=? AND id=?",task,id)==0) throw notFound();
    }
    private static ResponseStatusException notFound() { return new ResponseStatusException(HttpStatus.NOT_FOUND,"Attachment not found"); }
}
