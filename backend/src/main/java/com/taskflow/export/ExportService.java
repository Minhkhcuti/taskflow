package com.taskflow.export;

import com.taskflow.workspace.service.WorkspaceAccess;
import com.taskflow.project.service.ProjectAccess;
import com.taskflow.workspace.entity.WorkspaceRole;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.io.*;
import java.sql.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.Semaphore;
import java.util.zip.*;
import static com.taskflow.export.ExportFormats.*;

@Service
public class ExportService {
    private static final int MAX_TASKS=20_000, MAX_TABLE_ROWS=100_000;
    private static final long MAX_BYTES=48L*1024*1024;
    private static final Semaphore SLOTS=new Semaphore(2,true);
    private final JdbcTemplate db;
    private final WorkspaceAccess workspaces;
    private final ProjectAccess projects;
    public ExportService(JdbcTemplate db,WorkspaceAccess workspaces,ProjectAccess projects){
        this.db=db;this.workspaces=workspaces;this.projects=projects;
    }
    public record Download(String filename,String mediaType,byte[] data){}
    public record Summary(long projects,long tasks,long deletedTasks,long files,long fileBytes,long limitBytes){}
    private static final String[] HEADERS={"ID","Dự án","Tiêu đề","Mô tả","Trạng thái","Ưu tiên","Người phụ trách","Ngày bắt đầu","Hạn hoàn thành","Ngày tạo (UTC+7)","Cập nhật (UTC+7)","Nhãn","Việc con hoàn thành","Tổng việc con"};
    private static final Set<String> STATUSES=Set.of("","BACKLOG","TODO","IN_PROGRESS","IN_REVIEW","DONE");
    private static final Set<String> PRIORITIES=Set.of("","LOW","MEDIUM","HIGH","URGENT");
    private static final String TASKS="""
        SELECT t.id::text,p.name,t.title,t.description,t.status,t.priority,u.full_name,
               t.start_date::text,t.due_date::text,
               to_char(t.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI:SS'),
               to_char(t.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI:SS'),
               (SELECT string_agg(l.name, ' | ' ORDER BY l.name,l.id) FROM task_label_links a
                JOIN project_labels l ON l.id=a.label_id WHERE a.task_id=t.id),
               (SELECT count(*)::text FROM task_subtasks s WHERE s.task_id=t.id AND s.done),
               (SELECT count(*)::text FROM task_subtasks s WHERE s.task_id=t.id)
        FROM tasks t JOIN projects p ON p.id=t.project_id LEFT JOIN users u ON u.id=t.assignee_id
        WHERE p.workspace_id=? AND t.deleted_at IS NULL
          AND (? OR EXISTS(SELECT 1 FROM project_members m WHERE m.project_id=p.id AND m.user_id=?))
          AND (?=0 OR p.id=?)
          AND (?='' OR t.status=?) AND (?='' OR t.priority=?)
          AND (?='' OR strpos(tf_search_normalize(t.title),tf_search_normalize(?))>0)
        ORDER BY p.id,t.id LIMIT 20001
        """;
    private static ResponseStatusException bad(String m){return new ResponseStatusException(HttpStatus.BAD_REQUEST,m);}
    private static ResponseStatusException limit(){return new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE,"Export size limit exceeded");}
    static void acquire(){if(!SLOTS.tryAcquire())throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Exports are busy");}
    static void release(){SLOTS.release();}
    static final class Budget{
        long remaining=MAX_BYTES;
        void take(long n){if(n>remaining)throw limit();remaining-=n;}
        void write(OutputStream out,String value)throws IOException {byte[] bytes=value.getBytes(java.nio.charset.StandardCharsets.UTF_8);take(bytes.length);out.write(bytes);}
    }
    @FunctionalInterface private interface IOAction{void run()throws IOException;}
    private static void io(IOAction action){try{action.run();}catch(IOException e){throw new UncheckedIOException(e);}}
    private void rows(String sql,RowCallbackHandler handler,Object... args){
        // PostgreSQL cursor fetches a bounded batch inside the read transaction.
        db.query(conn->{PreparedStatement ps=conn.prepareStatement(sql);ps.setFetchSize(128);ps.setQueryTimeout(45);
            for(int i=0;i<args.length;i++)ps.setObject(i+1,args[i]);return ps;},handler);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ,timeout=60)
    public Download tasks(long wid,long actor,Long pid,String format,String status,String priority,String q){
        var member=workspaces.forRead(wid,actor);
        if(pid!=null){
            var ctx=projects.forRead(pid,actor);
            if(ctx.project().getWorkspaceId()!=wid)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Project not found");
        }
        if(!Set.of("csv","xlsx").contains(format)||!STATUSES.contains(status)||!PRIORITIES.contains(priority)||q.length()>100)
            throw bad("Invalid export filters");
        boolean admin=member.getRole()!=WorkspaceRole.MEMBER;
        acquire();
        try {
            var data=new ByteArrayOutputStream();var budget=new Budget();
            boolean excel="xlsx".equals(format);int[] count={0};
            try(ZipOutputStream zip=excel?new ZipOutputStream(data):null){
                OutputStream out=excel?zip:data;
                if(excel){workbook(zip);zip.putNextEntry(new ZipEntry("xl/worksheets/sheet1.xml"));budget.write(out,SHEET_START);}
                else budget.write(out,"\uFEFF");
                budget.write(out,excel?sheetRow(1,HEADERS):csvRow(HEADERS));
                // Zero is the all-visible-projects sentinel; actual IDs are positive.
                long selected=pid==null?0:pid;
                rows(TASKS,rs->{
                    if(++count[0]>MAX_TASKS)throw limit();
                    String[] cells=new String[HEADERS.length];
                    for(int i=0;i<cells.length;i++)cells[i]=rs.getString(i+1);
                    io(()->budget.write(out,excel?sheetRow(count[0]+1,cells):csvRow(cells)));
                },wid,admin,actor,selected,selected,status,status,priority,priority,q.strip(),q.strip());
                if(excel){budget.write(out,"</sheetData><autoFilter ref=\"A1:N"+(count[0]+1)+"\"/></worksheet>");zip.closeEntry();zip.finish();}
            }
            return new Download("taskflow-tasks-"+wid+"."+format,excel?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"text/csv; charset=UTF-8",data.toByteArray());
        }catch(IOException e){throw new UncheckedIOException(e);}finally{release();}
    }

    private record Dataset(String name,String select){}
    // Fixed allowlist; never serialize users, sessions, credentials, OTPs, or system admin tables.
    private static final String P=" WHERE project_id IN (SELECT id FROM projects WHERE workspace_id=?)";
    private static final String T=" WHERE task_id IN (SELECT t.id FROM tasks t JOIN projects p ON p.id=t.project_id WHERE p.workspace_id=?)";
    private static final List<Dataset> DATASETS=List.of(
        new Dataset("workspaces","SELECT id,name,description,status,created_by,created_at,updated_at FROM workspaces WHERE id=?"),
        new Dataset("workspace_members","SELECT m.workspace_id,m.user_id,m.role,m.joined_at,u.full_name FROM workspace_members m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=?"),
        new Dataset("projects","SELECT id,workspace_id,name,description,status,created_by,created_at,updated_at FROM projects WHERE workspace_id=?"),
        new Dataset("project_members","SELECT project_id,workspace_id,user_id,joined_at FROM project_members WHERE workspace_id=?"),
        new Dataset("tasks","SELECT * FROM tasks"+P),
        new Dataset("comments","SELECT * FROM comments"+T),
        new Dataset("attachments","SELECT id,task_id,uploader_id,filename,media_type,size_bytes,created_at FROM task_attachments"+T),
        new Dataset("labels","SELECT * FROM project_labels"+P),
        new Dataset("task_labels","SELECT * FROM task_label_links"+P),
        new Dataset("subtasks","SELECT * FROM task_subtasks"+P),
        new Dataset("time_estimates","SELECT * FROM task_time_estimates"+P),
        new Dataset("time_entries","SELECT * FROM task_time_entries"+P),
        new Dataset("dependencies","SELECT * FROM task_dependencies"+P),
        new Dataset("milestones","SELECT * FROM project_milestones"+P),
        new Dataset("milestone_links","SELECT * FROM task_milestone_links"+P),
        new Dataset("custom_fields","SELECT * FROM project_custom_fields"+P),
        new Dataset("custom_values","SELECT * FROM task_custom_values"+P),
        new Dataset("project_templates","SELECT * FROM project_templates WHERE workspace_id=?"),
        new Dataset("automation_rules","SELECT * FROM automation_rules"+P),
        new Dataset("automation_runs","SELECT * FROM automation_runs"+P),
        new Dataset("recurring_rules","SELECT * FROM recurring_rules"+P),
        new Dataset("recurring_runs","SELECT * FROM recurring_runs"+P),
        new Dataset("project_documents","SELECT * FROM project_documents"+P),
        new Dataset("activity","SELECT * FROM activity_events WHERE workspace_id=?")
    );
    private static final String FILE_SCOPE=" FROM task_attachments a JOIN tasks t ON t.id=a.task_id JOIN projects p ON p.id=t.project_id WHERE p.workspace_id=?";
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ,timeout=60)
    public Summary summary(long wid,long actor){
        workspaces.requireOwner(workspaces.forRead(wid,actor));
        return new Summary(
            db.queryForObject("SELECT count(*) FROM projects WHERE workspace_id=?",Long.class,wid),
            db.queryForObject("SELECT count(*) FROM tasks"+P+" AND deleted_at IS NULL",Long.class,wid),
            db.queryForObject("SELECT count(*) FROM tasks"+P+" AND deleted_at IS NOT NULL AND purged_at IS NULL",Long.class,wid),
            db.queryForObject("SELECT count(*)"+FILE_SCOPE,Long.class,wid),
            db.queryForObject("SELECT coalesce(sum(a.size_bytes),0)"+FILE_SCOPE,Long.class,wid),MAX_BYTES);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ,timeout=60)
    public Download backup(long wid,long actor,boolean files){
        workspaces.requireOwner(workspaces.forRead(wid,actor));
        acquire();
        try{
            db.execute("SET LOCAL TIME ZONE 'UTC'");
            if(files&&db.queryForObject("SELECT coalesce(sum(a.size_bytes),0)"+FILE_SCOPE,Long.class,wid)>MAX_BYTES)throw limit();
            var data=new ByteArrayOutputStream();var budget=new Budget();
            try(var zip=new ZipOutputStream(data)){
                var counts=new StringJoiner(",");
                for(Dataset ds:DATASETS){
                    zip.putNextEntry(new ZipEntry("data/"+ds.name()+".json"));
                    budget.write(zip,"[");int[] n={0};
                    rows("SELECT row_to_json(x)::text FROM ("+ds.select()+") x LIMIT 100001",r->{
                        if(++n[0]>MAX_TABLE_ROWS)throw limit();
                        String json=r.getString(1);
                        io(()->budget.write(zip,(n[0]==1?"":",\n")+json));
                    },wid);
                    budget.write(zip,"]\n");zip.closeEntry();
                    counts.add("\""+ds.name()+"\":"+n[0]);
                }
                if(files){
                    rows("SELECT a.id,a.content"+FILE_SCOPE+" ORDER BY a.id LIMIT 100001",r->{
                        long id=r.getLong(1);byte[] content=r.getBytes(2);budget.take(content.length);
                        io(()->{zip.putNextEntry(new ZipEntry("attachments/"+id+".bin"));zip.write(content);zip.closeEntry();});
                    },wid);
                }
                entry(zip,"manifest.json","{\"format\":\"taskflow-workspace-export\",\"version\":1,\"workspaceId\":"+wid+
                    ",\"exportedAt\":\""+Instant.now()+"\",\"attachmentsIncluded\":"+files+",\"counts\":{"+counts+"}}");
                entry(zip,"README.txt","TaskFlow workspace data export. JSON data files contain original identifiers. Attachment bytes, if selected, are stored as attachments/<id>.bin; use data/attachments.json for names. This is a logical export, not a PostgreSQL dump or an automated restore package. No user passwords, OTPs, sessions, notifications or credentials are included. Keep private.");
            }
            return new Download("taskflow-workspace-"+wid+"-backup.zip","application/zip",data.toByteArray());
        }catch(IOException e){throw new UncheckedIOException(e);}finally{release();}
    }
}
