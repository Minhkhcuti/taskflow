package com.taskflow.workspace.controller;

import com.taskflow.workspace.dto.*;
import com.taskflow.workspace.service.WorkspaceInvitationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/invitations")
public class WorkspaceInvitationController {
    private final WorkspaceInvitationService service;

    public WorkspaceInvitationController(WorkspaceInvitationService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public InvitationResponse invite(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId,
                                     @Valid @RequestBody InviteMemberRequest request) {
        return service.invite(workspaceId, Long.valueOf(jwt.getSubject()), request.email());
    }

    @GetMapping
    public List<InvitationResponse> list(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId) {
        return service.listForWorkspace(workspaceId, Long.valueOf(jwt.getSubject()));
    }

    @PostMapping("/{invitationId}/cancel")
    public InvitationResponse cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable Long workspaceId,
                                     @PathVariable Long invitationId) {
        return service.cancel(workspaceId, Long.valueOf(jwt.getSubject()), invitationId);
    }
}
