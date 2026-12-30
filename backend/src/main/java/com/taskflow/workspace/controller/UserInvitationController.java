package com.taskflow.workspace.controller;

import com.taskflow.workspace.dto.InvitationResponse;
import com.taskflow.workspace.service.WorkspaceInvitationService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/invitations")
public class UserInvitationController {
    private final WorkspaceInvitationService service;

    public UserInvitationController(WorkspaceInvitationService service) {
        this.service = service;
    }

    @GetMapping
    public List<InvitationResponse> mine(@AuthenticationPrincipal Jwt jwt) {
        return service.listMine(Long.valueOf(jwt.getSubject()));
    }

    @PostMapping("/{invitationId}/accept")
    public InvitationResponse accept(@AuthenticationPrincipal Jwt jwt, @PathVariable Long invitationId) {
        return service.decide(Long.valueOf(jwt.getSubject()), invitationId, true);
    }

    @PostMapping("/{invitationId}/decline")
    public InvitationResponse decline(@AuthenticationPrincipal Jwt jwt, @PathVariable Long invitationId) {
        return service.decide(Long.valueOf(jwt.getSubject()), invitationId, false);
    }
}
