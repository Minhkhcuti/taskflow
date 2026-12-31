package com.taskflow.activity;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1")
public class ActivityController {
    private final ActivityService service;
    public ActivityController(ActivityService service){this.service=service;}
    @GetMapping("/workspaces/{id}/activity")
    public ResponseEntity<ActivityService.Page> workspace(@PathVariable long id,@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue="") String category,@RequestParam(required=false) Long beforeId,@RequestParam(defaultValue="30") int size,
            @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate to,@RequestParam(defaultValue="") String q) {
        return response(service.workspace(id,actor(jwt),new ActivityService.Filter(category,beforeId,size,from,to,q)));
    }
    @GetMapping("/projects/{id}/activity")
    public ResponseEntity<ActivityService.Page> project(@PathVariable long id,@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue="") String category,@RequestParam(required=false) Long beforeId,@RequestParam(defaultValue="30") int size,
            @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate to,@RequestParam(defaultValue="") String q) {
        return response(service.project(id,actor(jwt),new ActivityService.Filter(category,beforeId,size,from,to,q)));
    }
    @GetMapping("/tasks/{id}/activity")
    public ResponseEntity<ActivityService.Page> task(@PathVariable long id,@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue="") String category,@RequestParam(required=false) Long beforeId,@RequestParam(defaultValue="30") int size,
            @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate to,@RequestParam(defaultValue="") String q) {
        return response(service.task(id,actor(jwt),new ActivityService.Filter(category,beforeId,size,from,to,q)));
    }
    private static long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    private static ResponseEntity<ActivityService.Page> response(ActivityService.Page page){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(page);
    }
}
