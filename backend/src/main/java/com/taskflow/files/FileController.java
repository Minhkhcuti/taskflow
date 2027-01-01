package com.taskflow.files;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/v1/tasks/{taskId}/attachments")
public class FileController {
    private final AttachmentService service;
    public FileController(AttachmentService service) { this.service=service; }
    @GetMapping
    public AttachmentService.Listing list(@PathVariable long taskId,@AuthenticationPrincipal Jwt jwt) {
        return service.list(taskId,actor(jwt));
    }
    @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public AttachmentService.Item upload(@PathVariable long taskId,@AuthenticationPrincipal Jwt jwt,@RequestParam("file") MultipartFile file) {
        return service.upload(taskId,actor(jwt),file);
    }
    @GetMapping("/{id}/download")
    public ResponseEntity<byte[]> download(@PathVariable long taskId,@PathVariable long id,@AuthenticationPrincipal Jwt jwt) {
        var file=service.download(taskId,actor(jwt),id);
        // Never render arbitrary files in the authenticated origin.
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
            .header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(file.filename(),StandardCharsets.UTF_8).build().toString())
            .header("X-Content-Type-Options","nosniff").header("Content-Security-Policy","sandbox; default-src 'none'")
            .cacheControl(CacheControl.noStore()).body(file.bytes());
    }
    @GetMapping("/{id}/preview")
    public ResponseEntity<java.util.Map<String,String>> preview(@PathVariable long taskId,@PathVariable long id,@AuthenticationPrincipal Jwt jwt) {
        var file=service.download(taskId,actor(jwt),id);
        if(!file.filename().toLowerCase(java.util.Locale.ROOT).endsWith(".docx"))
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST,"Document preview unavailable");
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(java.util.Map.of("text",OfficeTextPreview.docx(file.bytes())));
        } catch(IllegalArgumentException e){
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST,"Document preview unavailable");
        }
    }
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable long taskId,@PathVariable long id,@AuthenticationPrincipal Jwt jwt) {
        service.remove(taskId,actor(jwt),id);
    }
    private static long actor(Jwt jwt) {return Long.parseLong(jwt.getSubject());}
}
