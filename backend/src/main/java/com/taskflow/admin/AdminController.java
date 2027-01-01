package com.taskflow.admin;

import jakarta.validation.Valid;
import com.taskflow.export.AdminExportService;
import org.springframework.http.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    private final AdminService service;
    private final AdminExportService exports;
    public AdminController(AdminService service,AdminExportService exports) { this.service = service;this.exports=exports; }

    private long actor(Jwt jwt) { return Long.parseLong(jwt.getSubject()); }

    @GetMapping("/overview")
    public Object overview(@AuthenticationPrincipal Jwt jwt) { return service.overview(actor(jwt)); }

    @GetMapping("/analytics")
    public Object analytics(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue="30") int days) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(service.analytics(actor(jwt), days));
    }

    @GetMapping("/{kind:users|workspaces|projects|audit}")
    public AdminService.Page list(@AuthenticationPrincipal Jwt jwt, @PathVariable String kind,
            @RequestParam(defaultValue="") String q, @RequestParam(defaultValue="") String filter,
            @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="20") int size) {
        return service.list(actor(jwt),kind,q,filter,page,size);
    }

    @GetMapping("/exports/{kind}")
    public ResponseEntity<byte[]> export(@AuthenticationPrincipal Jwt jwt,@PathVariable String kind,
            @RequestParam(defaultValue="xlsx") String format,@RequestParam(defaultValue="") String q,
            @RequestParam(defaultValue="") String filter,@RequestParam(defaultValue="30") int days) {
        var file=exports.download(actor(jwt),kind,format,q,filter,days);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(file.filename()).build().toString())
            .header("X-Content-Type-Options","nosniff").contentType(MediaType.parseMediaType(file.mediaType()))
            .contentLength(file.data().length).body(file.data());
    }

    public record ChangeRequest(@NotBlank @Size(max=12) String action, @NotBlank @Size(max=500) String reason) {}

    @PostMapping("/users/{id}/actions")
    public ResponseEntity<Void> change(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody ChangeRequest request) {
        service.change(actor(jwt),id,request.action(),request.reason());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/health")
    public Object health(@AuthenticationPrincipal Jwt jwt) { return service.health(actor(jwt)); }
}
