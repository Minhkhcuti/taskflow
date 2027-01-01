package com.taskflow.export;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/workspaces/{wid}/exports")
public class ExportController {
    private final ExportService service;
    public ExportController(ExportService service){this.service=service;}
    private long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    @GetMapping("/tasks")
    public ResponseEntity<byte[]> tasks(@PathVariable long wid,@AuthenticationPrincipal Jwt jwt,
        @RequestParam(required=false) Long projectId,@RequestParam(defaultValue="csv") String format,
        @RequestParam(defaultValue="") String status,@RequestParam(defaultValue="") String priority,
        @RequestParam(defaultValue="") String q){
        return download(service.tasks(wid,actor(jwt),projectId,format,status,priority,q));
    }
    @GetMapping("/summary")
    public ResponseEntity<ExportService.Summary> summary(@PathVariable long wid,@AuthenticationPrincipal Jwt jwt){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.summary(wid,actor(jwt)));
    }
    @GetMapping("/backup")
    public ResponseEntity<byte[]> backup(@PathVariable long wid,@AuthenticationPrincipal Jwt jwt,
        @RequestParam(defaultValue="false") boolean includeFiles){
        return download(service.backup(wid,actor(jwt),includeFiles));
    }
    private ResponseEntity<byte[]> download(ExportService.Download file){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(file.filename()).build().toString())
            .header("X-Content-Type-Options","nosniff").contentType(MediaType.parseMediaType(file.mediaType()))
            .contentLength(file.data().length).body(file.data());
    }
}
