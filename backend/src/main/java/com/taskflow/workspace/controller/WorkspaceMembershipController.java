package com.taskflow.workspace.controller;

import com.taskflow.workspace.dto.*;
import com.taskflow.workspace.service.WorkspaceMembershipService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}")
public class WorkspaceMembershipController {
    private final WorkspaceMembershipService service;

    public WorkspaceMembershipController(WorkspaceMembershipService service) {
        this.service = service;
    }

    @PutMapping("/members/{userId}/role")
    public WorkspaceMemberResponse role(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId,
                                        @PathVariable Long userId, @Valid @RequestBody UpdateMemberRoleRequest request) {
        return service.changeRole(workspaceId, Long.valueOf(jwt.getSubject()), userId, request.role());
    }

    @DeleteMapping("/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId, @PathVariable Long userId) {
        service.remove(workspaceId, Long.valueOf(jwt.getSubject()), userId);
    }

    @PostMapping("/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId) {
        service.leave(workspaceId, Long.valueOf(jwt.getSubject()));
    }
}
