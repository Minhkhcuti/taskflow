package com.taskflow.customization;

import com.taskflow.project.dto.*;
import com.taskflow.project.service.*;
import com.taskflow.workspace.service.WorkspaceAccess;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.util.List;

import static com.taskflow.customization.CustomFieldService.*;

@Service
public class ProjectTemplateService {
    private final JdbcTemplate db;
    private final WorkspaceAccess workspaces;
    private final ProjectAccess projects;
    private final ProjectService projectService;
    public ProjectTemplateService(JdbcTemplate db,WorkspaceAccess workspaces,ProjectAccess projects,ProjectService projectService) {
        this.db=db;this.workspaces=workspaces;this.projects=projects;this.projectService=projectService;
    }
    public record Template(long id,String name,String description,int taskCount,int fieldCount,int labelCount){}
    private static final String COLUMNS="id,name,description,jsonb_array_length(snapshot->'tasks'),jsonb_array_length(snapshot->'fields'),jsonb_array_length(snapshot->'labels')";
    private static final RowMapper<Template> TEMPLATE=(rs,i)->new Template(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getInt(4),rs.getInt(5),rs.getInt(6));
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<Template> list(long wid,long actor) {
        workspaces.requireAdministrator(workspaces.forRead(wid,actor));
        return db.query("SELECT "+COLUMNS+" FROM project_templates WHERE workspace_id=? ORDER BY id DESC",TEMPLATE,wid);
    }
    @Transactional
    public Template save(long pid,long actor,String name) {
        var ctx=projects.forWrite(pid,actor); projects.requireAdministrator(ctx);projects.requireWritable(ctx);
        long wid=ctx.project().getWorkspaceId();
        if(name==null||name.isBlank()||name.length()>100) throw bad("Invalid template name");
        name=name.strip();
        if(db.queryForObject("SELECT tf_search_normalize(?)",String.class,name).isBlank()) throw bad("Invalid template name");
        if(count("SELECT count(*) FROM project_templates WHERE workspace_id=?",wid)>=30) throw conflict("Template limit reached");
        if(count("SELECT count(*) FROM project_templates WHERE workspace_id=? AND tf_search_normalize(name)=tf_search_normalize(?)",wid,name)>0)
            throw conflict("Template name already exists");
        if(count("SELECT count(*) FROM tasks WHERE project_id=? AND deleted_at IS NULL",pid)>100
            || count("SELECT count(*) FROM task_subtasks s JOIN tasks t ON t.id=s.task_id WHERE s.project_id=? AND t.deleted_at IS NULL",pid)>1000)
            throw conflict("Template source too large");
        return db.queryForObject("""
            INSERT INTO project_templates(workspace_id,name,description,created_by,snapshot)
            SELECT p.workspace_id,?,p.description,?,jsonb_build_object(
                'fields',coalesce((SELECT jsonb_agg(jsonb_build_object('name',f.name,'kind',f.kind,'options',f.options) ORDER BY f.id)
                    FROM project_custom_fields f WHERE f.project_id=p.id),'[]'::jsonb),
                'labels',coalesce((SELECT jsonb_agg(jsonb_build_object('name',l.name,'color',l.color) ORDER BY l.id)
                    FROM project_labels l WHERE l.project_id=p.id),'[]'::jsonb),
                'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('title',t.title,'description',t.description,'priority',t.priority,
                    'subtasks',coalesce((SELECT jsonb_agg(s.title ORDER BY s.id) FROM task_subtasks s WHERE s.task_id=t.id),'[]'::jsonb),
                    'labels',coalesce((SELECT jsonb_agg(l.name ORDER BY l.id) FROM task_label_links k
                        JOIN project_labels l ON l.id=k.label_id WHERE k.task_id=t.id),'[]'::jsonb))
                    ORDER BY t.position,t.id) FROM tasks t WHERE t.project_id=p.id AND t.deleted_at IS NULL),'[]'::jsonb))
            FROM projects p WHERE p.id=?
            RETURNING
            """+COLUMNS,TEMPLATE,name,actor,pid);
    }
    @Transactional
    public ProjectResponse instantiate(long wid,long id,long actor,ProjectRequest input) {
        manage(wid,actor);
        String snapshot=db.query("SELECT snapshot::text FROM project_templates WHERE workspace_id=? AND id=?",(rs,i)->rs.getString(1),wid,id)
            .stream().findFirst().orElseThrow(()->failure(HttpStatus.NOT_FOUND,"Project template not found"));
        var project=projectService.create(wid,actor,input);
        db.query("SELECT tf_instantiate_template(?,?,CAST(? AS jsonb))",(rs,i)->0,project.id(),actor,snapshot);
        return project;
    }
    @Transactional
    public void delete(long wid,long id,long actor) {
        manage(wid,actor);
        if(db.update("DELETE FROM project_templates WHERE workspace_id=? AND id=?",wid,id)==0)
            throw failure(HttpStatus.NOT_FOUND,"Project template not found");
    }
    private void manage(long wid,long actor) {
        var ctx=workspaces.forWrite(wid,actor); workspaces.requireAdministrator(ctx); workspaces.requireActive(ctx.getWorkspace());
    }
    private long count(String sql,Object... args){return db.queryForObject(sql,Long.class,args);}
}
