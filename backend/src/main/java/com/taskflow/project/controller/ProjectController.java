package com.taskflow.project.controller;

import com.taskflow.project.dto.*;
import com.taskflow.project.service.ProjectService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class ProjectController {
    private final ProjectService service;

    public ProjectController(ProjectService service) { this.service = service; }

    @PostMapping("/workspaces/{workspaceId}/projects")
    public ResponseEntity<ProjectResponse> create(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId,
                                                    @Valid @RequestBody ProjectRequest body) {
        var project = service.create(workspaceId, userId(jwt), body);
        return ResponseEntity.created(URI.create("/api/v1/projects/" + project.id())).body(project);
    }

    @GetMapping("/workspaces/{workspaceId}/projects")
    public List<ProjectResponse> list(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId) {
        return service.list(workspaceId, userId(jwt));
    }

    @GetMapping("/projects/{projectId}")
    public ProjectResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId) {
        return service.get(projectId, userId(jwt));
    }

    @PutMapping("/projects/{projectId}")
    public ProjectResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId,
                                   @Valid @RequestBody ProjectRequest body) {
        return service.update(projectId, userId(jwt), body);
    }

    @PostMapping("/projects/{projectId}/archive")
    public ProjectResponse archive(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId) {
        return service.archive(projectId, userId(jwt));
    }

    @PostMapping("/projects/{projectId}/restore")
    public ProjectResponse restore(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId) {
        return service.restore(projectId, userId(jwt));
    }

    @GetMapping("/projects/{projectId}/progress")
    public ProjectProgressResponse progress(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId) {
        return service.progress(projectId, userId(jwt));
    }

    private static Long userId(Jwt jwt) { return Long.valueOf(jwt.getSubject()); }
}
