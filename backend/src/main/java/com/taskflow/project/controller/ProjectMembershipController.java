package com.taskflow.project.controller;

import com.taskflow.project.dto.*;
import com.taskflow.project.service.ProjectMembershipService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/members")
public class ProjectMembershipController {
    private final ProjectMembershipService service;

    public ProjectMembershipController(ProjectMembershipService service) { this.service = service; }

    @GetMapping
    public List<ProjectMemberResponse> list(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId) {
        return service.list(projectId, Long.valueOf(jwt.getSubject()));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectMemberResponse add(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId,
                                     @Valid @RequestBody AddProjectMemberRequest request) {
        return service.add(projectId, Long.valueOf(jwt.getSubject()), request.userId());
    }

    @DeleteMapping("/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId, @PathVariable Long userId) {
        service.remove(projectId, Long.valueOf(jwt.getSubject()), userId);
    }
}
