package com.taskflow.notification;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {
    private final NotificationService service;
    public NotificationController(NotificationService service) { this.service = service; }

    @GetMapping
    public ResponseEntity<NotificationService.Inbox> list(@AuthenticationPrincipal Jwt jwt,
         @RequestParam(required=false) Long beforeId, @RequestParam(defaultValue="false") boolean unread,
         @RequestParam(defaultValue="20") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(service.list(actor(jwt), beforeId, unread, size));
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<Void> read(@AuthenticationPrincipal Jwt jwt,@PathVariable long id) {
        service.mark(actor(jwt),id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/read-all")
    public ResponseEntity<Void> readAll(@AuthenticationPrincipal Jwt jwt) {
        service.markAll(actor(jwt));
        return ResponseEntity.noContent().build();
    }

    private long actor(Jwt jwt) { return Long.parseLong(jwt.getSubject()); }
}
