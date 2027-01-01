package com.taskflow.document;

import com.taskflow.project.service.ProjectAccess;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class ProjectDocuments {
    private final JdbcTemplate db;
    private final ProjectAccess access;
    public ProjectDocuments(JdbcTemplate db,ProjectAccess access){this.db=db;this.access=access;}
    public record Summary(long id,String title,long version,boolean archived,OffsetDateTime updatedAt,String updatedBy){}
    public record Document(long id,String title,String content,String liveState,long version,boolean archived,OffsetDateTime updatedAt,String updatedBy){}
    public record Save(String title,String content,String liveState,Long version){}
    public record Archive(Long version,Boolean archived){}
    private static final String SELECT="SELECT d.id,d.title,d.version,d.archived,d.updated_at,u.full_name";
    private static final String FROM=" FROM project_documents d LEFT JOIN users u ON u.id=d.updated_by";
    private static final RowMapper<Document> MAP=(r,i)->new Document(r.getLong("id"),r.getString("title"),r.getString("content"),r.getString("live_state"),r.getLong("version"),r.getBoolean("archived"),r.getObject("updated_at",OffsetDateTime.class),r.getString("full_name"));
    @Transactional(readOnly=true)
    public List<Summary> list(long project,long actor){
        access.forRead(project,actor);
        return db.query(SELECT+FROM+" WHERE d.project_id=? ORDER BY d.archived,d.updated_at DESC,d.id DESC",
            (r,i)->new Summary(r.getLong("id"),r.getString("title"),r.getLong("version"),r.getBoolean("archived"),r.getObject("updated_at",OffsetDateTime.class),r.getString("full_name")),project);
    }
    @Transactional(readOnly=true)
    public Document get(long project,long id,long actor){access.forRead(project,actor);return read(project,id);}
    private Document read(long project,long id){
        return db.query(SELECT+",d.content,d.live_state"+FROM+" WHERE d.project_id=? AND d.id=?",MAP,project,id).stream().findFirst()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Document not found"));
    }
    @Transactional
    public Document create(long project,long actor,Save request){
        access.requireWritable(access.forWrite(project,actor));
        if(db.queryForObject("SELECT count(*) FROM project_documents WHERE project_id=?",Long.class,project)>=200)
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Document limit reached");
        long id=db.queryForObject("INSERT INTO project_documents(project_id,title,content,created_by,updated_by) VALUES(?,?,?,?,?) RETURNING id",
            Long.class,project,title(request),content(request),actor,actor);
        return read(project,id);
    }
    @Transactional
    public Document save(long project,long id,long actor,Save request){
        access.requireWritable(access.forWrite(project,actor));
        Document old=read(project,id);
        if(old.archived()||request.version()==null||request.version()!=old.version())throw conflict();
        String title=title(request),content=content(request);
        String state=request.liveState();
        if(state!=null && (state.length()>2097152 || !state.matches("[A-Za-z0-9+/]++={0,2}")))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid collaboration state");
        if(old.liveState()!=null && state==null)throw conflict();
        if(old.title().equals(title)&&old.content().equals(content)&&java.util.Objects.equals(old.liveState(),state))return old;
        int n=db.update("UPDATE project_documents SET title=?,content=?,live_state=?,version=version+1,updated_by=?,updated_at=now() WHERE project_id=? AND id=? AND version=? AND NOT archived",
            title,content,state,actor,project,id,request.version());
        if(n!=1)throw conflict();
        return read(project,id);
    }
    @Transactional
    public Document archive(long project,long id,long actor,Archive request){
        var ctx=access.forWrite(project,actor);
        access.requireWritable(ctx);access.requireAdministrator(ctx);
        Document old=read(project,id);
        if(request.version()==null||request.version()!=old.version()||request.archived()==null)throw conflict();
        if(old.archived()==request.archived())return old;
        if(db.update("UPDATE project_documents SET archived=?,version=version+1,updated_by=?,updated_at=now() WHERE project_id=? AND id=? AND version=?",
            request.archived(),actor,project,id,request.version())!=1)throw conflict();
        return read(project,id);
    }
    private static String title(Save r){
        if(r.title()==null||r.title().strip().isEmpty()||r.title().strip().length()>200)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid document title");
        return r.title().strip();
    }
    private static String content(Save r){
        try{return DocumentMarkup.clean(r.content());}
        catch(IllegalArgumentException e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid document content");}
    }
    private static ResponseStatusException conflict(){return new ResponseStatusException(HttpStatus.CONFLICT,"Document changed; reload before saving");}
    public record Peer(long id,String name,boolean typing,String caret){}
    public record Room(long version,List<Peer> peers){}
    public record Change(long version,String name,String action,String title,OffsetDateTime at){}
    public record Snapshot(String title,String content){}

    private long visibleVersion(long project,long id,long actor){
        access.forRead(project,actor);
        return db.query("SELECT version FROM project_documents WHERE project_id=? AND id=?",
            (rs,i)->rs.getLong(1),project,id).stream().findFirst()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Document not found"));
    }

    @Transactional
    public Room presence(long project,long id,long actor,boolean typing,String caret){
        if(caret!=null && (caret.length()>2048||!caret.matches("[A-Za-z0-9+/]++={0,2}")))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid caret");
        long version=visibleVersion(project,id,actor);
        db.update("""
            INSERT INTO document_presence(document_id,actor,seen_at,typing_until,caret)
            VALUES(?,?,now(),CASE WHEN ? THEN now()+interval '5 seconds' ELSE now() END,?)
            ON CONFLICT(document_id,actor) DO UPDATE SET
                seen_at=excluded.seen_at, typing_until=excluded.typing_until,caret=excluded.caret
            """,id,actor,typing,caret);
        return new Room(version,db.query("""
            SELECT u.id,u.full_name,p.typing_until>now(),p.caret FROM document_presence p
            JOIN users u ON p.actor=u.id WHERE p.document_id=? AND p.actor<>?
            AND p.seen_at>now()-interval '12 seconds' ORDER BY 3 DESC,u.full_name
            """,(rs,i)->new Peer(rs.getLong(1),rs.getString(2),rs.getBoolean(3),rs.getString(4)),id,actor));
    }

    @Transactional(readOnly=true)
    public List<Change> history(long project,long id,long actor,long before){
        visibleVersion(project,id,actor);
        return db.query("""
            SELECT r.version,u.full_name,r.action,r.title,r.changed_at FROM document_revisions r
            LEFT JOIN users u ON u.id=r.actor WHERE document_id=? AND version<?
            ORDER BY version DESC LIMIT 30
            """,(rs,i)->new Change(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getString(4),
                rs.getObject(5,OffsetDateTime.class)),id,before);
    }

    @Transactional(readOnly=true)
    public Snapshot snapshot(long project,long id,long actor,long version){
        visibleVersion(project,id,actor);
        return db.query("SELECT title,content FROM document_revisions WHERE document_id=? AND version=?",
            (rs,i)->new Snapshot(rs.getString(1),rs.getString(2)),id,version).stream().findFirst()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Revision not found"));
    }
}
