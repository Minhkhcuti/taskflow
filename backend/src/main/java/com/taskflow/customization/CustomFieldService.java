package com.taskflow.customization;

import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.service.TaskAccess;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@Service
public class CustomFieldService {
    private final JdbcTemplate db;
    private final ProjectAccess projects;
    private final TaskAccess tasks;
    public CustomFieldService(JdbcTemplate db, ProjectAccess projects, TaskAccess tasks) {
        this.db=db; this.projects=projects; this.tasks=tasks;
    }
    public enum Kind { TEXT, NUMBER, DATE, SELECT, CHECKBOX }
    public record Field(long id,String name,Kind kind,List<String> options,long version){}
    public record Value(long fieldId,String value,long version){}
    public record DefinitionList(List<Field> fields,boolean canManage){}
    public record TaskFields(List<Field> fields,List<Value> values,boolean canEdit){}
    private static final RowMapper<Field> FIELD=(rs,i)->new Field(rs.getLong(1),rs.getString(2),
        Kind.valueOf(rs.getString(3)),rs.getString(4).isEmpty()?List.of():List.of(rs.getString(4).split("\\n",-1)),rs.getLong(5));
    private static final RowMapper<Value> VALUE=(rs,i)->new Value(rs.getLong(1),rs.getString(2),rs.getLong(3));
    private List<Field> fields(long pid) {
        return db.query("SELECT id,name,kind,options,version FROM project_custom_fields WHERE project_id=? ORDER BY id",FIELD,pid);
    }
    private Field field(long pid,long id) {
        return db.query("SELECT id,name,kind,options,version FROM project_custom_fields WHERE project_id=? AND id=?",FIELD,pid,id)
            .stream().findFirst().orElseThrow(()->failure(HttpStatus.NOT_FOUND,"Custom field not found"));
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public DefinitionList project(long pid,long actor) {
        var ctx=projects.forRead(pid,actor);
        return new DefinitionList(fields(pid),tasks.isAdministrator(ctx)&&tasks.writable(ctx));
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public TaskFields task(long tid,long actor) {
        var ctx=tasks.forRead(tid,actor);
        return new TaskFields(fields(ctx.task().getProjectId()),
            db.query("SELECT field_id,value,version FROM task_custom_values WHERE task_id=?",VALUE,tid),
            tasks.writable(ctx.project())&&tasks.mayEdit(ctx.task(),ctx.project()));
    }
    @Transactional
    public Field create(long pid,long actor,String name,Kind kind,List<String> options) {
        var ctx=manage(pid,actor);
        name=cleanName(pid,name,0);
        if(kind==null) throw bad("Invalid custom field");
        if(fields(pid).size()>=20) throw conflict("Custom field limit reached");
        String choices=choices(kind,options);
        Field result=db.queryForObject("INSERT INTO project_custom_fields(project_id,name,kind,options) VALUES(?,?,?,?) RETURNING id,name,kind,options,version",
            FIELD,pid,name,kind.name(),choices);
        audit(ctx,null,"CUSTOM_FIELD",null,name,null);
        return result;
    }
    @Transactional
    public Field rename(long pid,long actor,long id,String name,long version) {
        var ctx=manage(pid,actor); var old=field(pid,id); checkVersion(old.version(),version);
        name=cleanName(pid,name,id);
        if(old.name().equals(name)) return old;
        var result=db.queryForObject("UPDATE project_custom_fields SET name=?,version=version+1 WHERE id=? AND project_id=? RETURNING id,name,kind,options,version",FIELD,name,id,pid);
        audit(ctx,null,"CUSTOM_FIELD",old.name(),name,null);
        return result;
    }
    @Transactional
    public void delete(long pid,long actor,long id,long version) {
        var ctx=manage(pid,actor); var old=field(pid,id); checkVersion(old.version(),version);
        db.update("DELETE FROM project_custom_fields WHERE id=? AND project_id=?",id,pid);
        audit(ctx,null,"CUSTOM_FIELD",old.name(),null,null);
    }
    @Transactional
    public Value setValue(long tid,long actor,long id,String value,long version) {
        var ctx=tasks.forWrite(tid,actor); tasks.requireEditor(ctx);
        long pid=ctx.task().getProjectId();
        var f=field(pid,id);
        var old=db.query("SELECT field_id,value,version FROM task_custom_values WHERE task_id=? AND field_id=?",VALUE,tid,id)
            .stream().findFirst().orElse(new Value(id,null,0));
        checkVersion(old.version(),version);
        value=normalize(f,value);
        if(Objects.equals(old.value(),value)) return old;
        var result=db.queryForObject("""
            INSERT INTO task_custom_values(project_id,task_id,field_id,value) VALUES(?,?,?,?)
            ON CONFLICT(task_id,field_id) DO UPDATE SET value=excluded.value,version=task_custom_values.version+1
            RETURNING field_id,value,version
            """,VALUE,pid,tid,id,value);
        // Audit only the fact of change, not potentially sensitive field contents.
        audit(ctx.project(),tid,"CUSTOM_VALUE",null,null,f.name());
        return result;
    }
    private ProjectAccess.Context manage(long pid,long actor) {
        var ctx=projects.forWrite(pid,actor); projects.requireAdministrator(ctx); projects.requireWritable(ctx); return ctx;
    }
    private String cleanName(long pid,String name,long id) {
        if(name==null||name.isBlank()||name.length()>60) throw bad("Invalid custom field");
        name=name.strip();
        if(db.queryForObject("SELECT tf_search_normalize(?)",String.class,name).isBlank()) throw bad("Invalid custom field");
        if(db.queryForObject("SELECT count(*) FROM project_custom_fields WHERE project_id=? AND tf_search_normalize(name)=tf_search_normalize(?) AND id<>?",Long.class,pid,name,id)>0)
            throw conflict("Custom field name already exists");
        return name;
    }
    private static String choices(Kind kind,List<String> input) {
        if(kind!=Kind.SELECT) {
            if(input!=null&&!input.isEmpty()) throw bad("Invalid custom field options");
            return "";
        }
        if(input==null||input.size()<2||input.size()>20) throw bad("Invalid custom field options");
        List<String> values=new ArrayList<>(); Set<String> seen=new HashSet<>();
        for(String item:input) {
            if(item==null||item.isBlank()||item.length()>60||item.contains("\n")||item.contains("\r")) throw bad("Invalid custom field options");
            String v=item.strip();
            if(!seen.add(v.toLowerCase(Locale.ROOT))) throw bad("Invalid custom field options");
            values.add(v);
        }
        return String.join("\n",values);
    }
    private static String normalize(Field f,String value) {
        if(value==null||value.isBlank()) return null;
        if(value.length()>1000) throw bad("Invalid custom field value");
        try {
            return switch(f.kind()) {
                case TEXT -> value.strip();
                case NUMBER -> {
                    if(!value.matches("[+-]?[0-9]{1,12}(\\.[0-9]{1,6})?")) throw new IllegalArgumentException();
                    yield new BigDecimal(value).stripTrailingZeros().toPlainString();
                }
                case DATE -> {
                    if(!value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||value.startsWith("0000")) throw new IllegalArgumentException();
                    yield LocalDate.parse(value).toString();
                }
                case SELECT -> {
                    if(!f.options().contains(value)) throw new IllegalArgumentException();
                    yield value;
                }
                case CHECKBOX -> {
                    if(!value.equals("true")&&!value.equals("false")) throw new IllegalArgumentException();
                    yield value;
                }
            };
        } catch(RuntimeException e) {throw bad("Invalid custom field value");}
    }
    private void audit(ProjectAccess.Context ctx,Long tid,String field,String before,String after,String subject) {
        db.query("SELECT tf_audit_emit(?,?,?,?,'UPDATED',?,?,?,?)",(rs,i)->0,
            ctx.project().getWorkspaceId(),ctx.project().getId(),tid,tid==null?"PROJECT":"TASK",field,before,after,subject);
    }
    private static void checkVersion(long actual,long expected) {
        if(expected<0) throw bad("A non-negative version is required");
        if(actual!=expected) throw conflict("Resource version changed; reload and retry");
    }
    static ResponseStatusException failure(HttpStatus code,String msg){return new ResponseStatusException(code,msg);}
    static ResponseStatusException bad(String msg){return failure(HttpStatus.BAD_REQUEST,msg);}
    static ResponseStatusException conflict(String msg){return failure(HttpStatus.CONFLICT,msg);}
}
