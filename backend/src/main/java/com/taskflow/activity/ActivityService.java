package com.taskflow.activity;

import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.service.TaskAccess;
import com.taskflow.workspace.entity.WorkspaceRole;
import com.taskflow.workspace.service.WorkspaceAccess;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;

@Service
public class ActivityService {
    private static final ZoneId ACTIVITY_ZONE=ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> CATEGORIES=Set.of("TASK","COMMENT","FILE","MEMBER","PROJECT","WORKSPACE","INVITATION");
    private final JdbcTemplate db;
    private final WorkspaceAccess workspaces;
    private final ProjectAccess projects;
    private final TaskAccess tasks;
    public ActivityService(JdbcTemplate db,WorkspaceAccess workspaces,ProjectAccess projects,TaskAccess tasks){
        this.db=db;this.workspaces=workspaces;this.projects=projects;this.tasks=tasks;
    }
    public record Event(long id,long workspaceId,Long projectId,String projectName,Long taskId,String taskTitle,
        boolean taskAvailable,long actorId,String actorName,String category,String action,String field,
        String oldValue,String newValue,String subjectName,Instant createdAt) {}
    public record Page(List<Event> items,Long nextBeforeId) {}
    public record Filter(String category,Long beforeId,int size,LocalDate from,LocalDate to,String q) {
        public Filter {
            if ((!category.isEmpty()&&!CATEGORIES.contains(category)) || (beforeId!=null&&beforeId<=0) ||
                size<1 || size>50 || q.length()>180 ||
                (from!=null&&(from.getYear()<1||from.getYear()>9999)) ||
                (to!=null&&(to.getYear()<1||to.getYear()>9999)) ||
                (from!=null&&to!=null&&from.isAfter(to)))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid activity filters");
        }
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Page workspace(long id,long actor,Filter filter){
        var member=workspaces.forRead(id,actor);
        if(member.getRole()!=WorkspaceRole.MEMBER)
            return page("e.workspace_id=?",List.of(id),filter);
        // Ordinary members see only projects they currently belong to; no invitations or workspace membership feed.
        return page("""
            e.workspace_id=? AND e.project_id IS NOT NULL AND EXISTS
            (SELECT 1 FROM project_members pm WHERE pm.project_id=e.project_id AND pm.user_id=?)
            """,List.of(id,actor),filter);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Page project(long id,long actor,Filter filter){
        projects.forRead(id,actor);
        return page("e.project_id=?",List.of(id),filter);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Page task(long id,long actor,Filter filter){
        tasks.forRead(id,actor);
        return page("e.task_id=?",List.of(id),filter);
    }
    private Page page(String scope,List<Object> scopeArgs,Filter f){
        StringBuilder sql=new StringBuilder("""
            SELECT e.id,e.workspace_id,e.project_id,p.name,e.task_id,t.title,
                (t.id IS NOT NULL AND t.deleted_at IS NULL) task_available,
                e.actor_id,e.actor_name,e.category,e.action,e.field,e.old_value,e.new_value,e.subject_name,e.created_at
            FROM activity_events e LEFT JOIN projects p ON p.id=e.project_id
            LEFT JOIN tasks t ON t.id=e.task_id WHERE
            """).append(scope);
        List<Object> args=new ArrayList<>(scopeArgs);
        if(f.beforeId()!=null){sql.append(" AND e.id<?");args.add(f.beforeId());}
        if(!f.category().isEmpty()){sql.append(" AND e.category=?");args.add(f.category());}
        if(f.from()!=null){sql.append(" AND e.created_at>=?");args.add(f.from().atStartOfDay(ACTIVITY_ZONE).toOffsetDateTime());}
        if(f.to()!=null){sql.append(" AND e.created_at<?");args.add(f.to().plusDays(1).atStartOfDay(ACTIVITY_ZONE).toOffsetDateTime());}
        String term=f.q().strip();
        if(!term.isEmpty()){
            sql.append(" AND strpos(lower(concat_ws(' ',e.actor_name,p.name,t.title,e.subject_name,e.old_value,e.new_value)),lower(?))>0");
            args.add(term);
        }
        sql.append(" ORDER BY e.id DESC LIMIT ?");args.add(f.size()+1);
        var rows=db.query(sql.toString(),(rs,row)->new Event(rs.getLong(1),rs.getLong(2),rs.getObject(3,Long.class),rs.getString(4),
            rs.getObject(5,Long.class),rs.getString(6),rs.getBoolean(7),rs.getLong(8),rs.getString(9),rs.getString(10),rs.getString(11),
            rs.getString(12),rs.getString(13),rs.getString(14),rs.getString(15),rs.getObject(16,OffsetDateTime.class).toInstant()),args.toArray());
        boolean more=rows.size()>f.size();
        var items=more?List.copyOf(rows.subList(0,f.size())):List.copyOf(rows);
        return new Page(items,more?items.getLast().id():null);
    }
}
