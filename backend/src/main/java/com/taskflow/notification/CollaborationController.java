package com.taskflow.notification;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.request.async.DeferredResult;

@RestController
@RequestMapping("/api/v1/collaboration")
public class CollaborationController {
    private final CollaborationService service;
    public CollaborationController(CollaborationService service) { this.service=service; }

    @GetMapping("/watch")
    public DeferredResult<ResponseEntity<CollaborationService.Revision>> watch(
            @AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue="") String data,
            @RequestParam(defaultValue="") String inbox) {
        return service.watch(jwt,data,inbox);
    }
}
