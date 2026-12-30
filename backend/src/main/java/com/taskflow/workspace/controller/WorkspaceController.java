package com.taskflow.workspace.controller;

import com.taskflow.workspace.dto.*;
import com.taskflow.workspace.service.WorkspaceService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/v1/workspaces")
public class WorkspaceController {
    private final WorkspaceService service;

    public WorkspaceController(WorkspaceService service) { this.service = service; }

    @PostMapping
    public ResponseEntity<WorkspaceResponse> create(@AuthenticationPrincipal Jwt jwt,
                                                     @Valid @RequestBody WorkspaceRequest request) {
        var workspace = service.create(userId(jwt), request);
        return ResponseEntity.created(URI.create("/api/v1/workspaces/" + workspace.id())).body(workspace);
    }

    @GetMapping
    public List<WorkspaceResponse> list(@AuthenticationPrincipal Jwt jwt) {
        return service.list(userId(jwt));
    }

    @GetMapping("/{workspaceId}")
    public WorkspaceResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId) {
        return service.get(workspaceId, userId(jwt));
    }

    @PutMapping("/{workspaceId}")
    public WorkspaceResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId,
                                    @Valid @RequestBody WorkspaceRequest request) {
        return service.update(workspaceId, userId(jwt), request);
    }

    @PostMapping("/{workspaceId}/archive")
    public WorkspaceResponse archive(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId) {
        return service.archive(workspaceId, userId(jwt));
    }

    @PostMapping("/{workspaceId}/restore")
    public WorkspaceResponse restore(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId) {
        return service.restore(workspaceId, userId(jwt));
    }

    @PostMapping("/{workspaceId}/transfer-ownership")
    public WorkspaceResponse transfer(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId,
                                      @Valid @RequestBody TransferOwnershipRequest request) {
        return service.transfer(workspaceId, userId(jwt), request.userId());
    }

    @GetMapping("/{workspaceId}/members")
    public List<WorkspaceMemberResponse> members(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId) {
        return service.listMembers(workspaceId, userId(jwt));
    }

    private static Long userId(Jwt jwt) { return Long.valueOf(jwt.getSubject()); }
}
