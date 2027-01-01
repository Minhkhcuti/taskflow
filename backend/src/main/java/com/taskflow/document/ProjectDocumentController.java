package com.taskflow.document;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/projects/{project}/documents")
public class ProjectDocumentController {
    private final ProjectDocuments docs;
    public ProjectDocumentController(ProjectDocuments docs){this.docs=docs;}
    private long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    private <T> ResponseEntity<T> result(T body){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);}
    @GetMapping public ResponseEntity<List<ProjectDocuments.Summary>> list(@PathVariable long project,@AuthenticationPrincipal Jwt jwt){return result(docs.list(project,actor(jwt)));}
    @GetMapping("/{id}") public ResponseEntity<ProjectDocuments.Document> get(@PathVariable long project,@PathVariable long id,@AuthenticationPrincipal Jwt jwt){return result(docs.get(project,id,actor(jwt)));}
    @GetMapping("/{id}/word")
    public ResponseEntity<byte[]> word(@PathVariable long project,@PathVariable long id,@AuthenticationPrincipal Jwt jwt){
        var doc=docs.get(project,id,actor(jwt));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document"))
            .header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename("taskflow-document-"+id+".docx").build().toString())
            .header("X-Content-Type-Options","nosniff").body(DocumentWord.write(doc.content()));
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public ProjectDocuments.Document create(@PathVariable long project,@AuthenticationPrincipal Jwt jwt,@RequestBody ProjectDocuments.Save body){return docs.create(project,actor(jwt),body);}
    @PutMapping("/{id}") public ResponseEntity<ProjectDocuments.Document> save(@PathVariable long project,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@RequestBody ProjectDocuments.Save body){return result(docs.save(project,id,actor(jwt),body));}
    @PutMapping("/{id}/archive") public ResponseEntity<ProjectDocuments.Document> archive(@PathVariable long project,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@RequestBody ProjectDocuments.Archive body){return result(docs.archive(project,id,actor(jwt),body));}
    public record Location(String caret){}
    @PostMapping("/{id}/presence")
    public ResponseEntity<ProjectDocuments.Room> presence(@PathVariable long project,@PathVariable long id,
            @AuthenticationPrincipal Jwt jwt,@RequestParam(defaultValue="false") boolean typing,@RequestBody(required=false) Location location){
        return result(docs.presence(project,id,actor(jwt),typing,location==null?null:location.caret()));
    }
    @GetMapping("/{id}/history")
    public ResponseEntity<List<ProjectDocuments.Change>> history(@PathVariable long project,@PathVariable long id,
            @AuthenticationPrincipal Jwt jwt,@RequestParam(required=false) Long before){
        return result(docs.history(project,id,actor(jwt),before==null?Long.MAX_VALUE:before));
    }
    @GetMapping("/{id}/history/{version}")
    public ResponseEntity<ProjectDocuments.Snapshot> snapshot(@PathVariable long project,@PathVariable long id,
            @AuthenticationPrincipal Jwt jwt,@PathVariable long version){
        return result(docs.snapshot(project,id,actor(jwt),version));
    }
}
