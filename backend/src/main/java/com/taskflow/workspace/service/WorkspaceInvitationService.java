package com.taskflow.workspace.service;

import com.taskflow.user.entity.User;
import com.taskflow.user.repository.UserRepository;
import com.taskflow.workspace.dto.InvitationResponse;
import com.taskflow.workspace.entity.*;
import com.taskflow.workspace.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import com.taskflow.notification.NotificationService;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class WorkspaceInvitationService {
    private final WorkspaceAccess access;
    private final WorkspaceRepository workspaces;
    private final WorkspaceMemberRepository members;
    private final WorkspaceInvitationRepository invitations;
    private final UserRepository users;
    private final NotificationService notifications;

    public WorkspaceInvitationService(WorkspaceAccess access, WorkspaceRepository workspaces,
                                      WorkspaceMemberRepository members, WorkspaceInvitationRepository invitations,
                                      UserRepository users, NotificationService notifications) {
        this.access = access;
        this.workspaces = workspaces;
        this.members = members;
        this.invitations = invitations;
        this.users = users;
        this.notifications = notifications;
    }

    @Transactional
    public InvitationResponse invite(Long workspaceId, Long actorId, String email) {
        WorkspaceMember actor = access.forWrite(workspaceId, actorId);
        access.requireAdministrator(actor);
        access.requireActive(actor.getWorkspace());
        User recipient = users.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Registered account not found"));
        if (members.existsInWorkspace(workspaceId, recipient.getId())) {
            throw conflict("Account is already a workspace member");
        }
        Instant now = Instant.now();
        invitations.expirePrevious(workspaceId, recipient.getId(), now,
                InvitationStatus.PENDING, InvitationStatus.EXPIRED);
        if (invitations.existsByWorkspaceIdAndRecipientIdAndStatus(
                workspaceId, recipient.getId(), InvitationStatus.PENDING)) {
            throw conflict("A pending invitation already exists");
        }
        var invitation = invitations.saveAndFlush(
                new WorkspaceInvitation(actor.getWorkspace(), recipient.getId(), actorId, now));
        notifications.send(recipient.getId(), actorId, workspaceId, null, null, "WORKSPACE_INVITED", null);
        return response(invitation, now);
    }

    @Transactional(readOnly = true)
    public List<InvitationResponse> listForWorkspace(Long workspaceId, Long actorId) {
        access.requireAdministrator(access.forRead(workspaceId, actorId));
        return responses(invitations.findForWorkspace(workspaceId), Instant.now());
    }

    @Transactional(readOnly = true)
    public List<InvitationResponse> listMine(Long actorId) {
        return responses(invitations.findForRecipient(actorId), Instant.now());
    }

    @Transactional
    public InvitationResponse cancel(Long workspaceId, Long actorId, Long invitationId) {
        WorkspaceMember actor = access.forWrite(workspaceId, actorId);
        access.requireAdministrator(actor);
        access.requireActive(actor.getWorkspace());
        var invitation = invitations.findByIdAndWorkspaceId(invitationId, workspaceId)
                .orElseThrow(WorkspaceInvitationService::notFound);
        Instant now = Instant.now();
        requirePending(invitation, now);
        invitation.resolve(InvitationStatus.CANCELED, now);
        return response(invitation, now);
    }

    @Transactional
    public InvitationResponse decide(Long actorId, Long invitationId, boolean accept) {
        // A recipient need not be a member yet. Validate recipient before locking.
        Long workspaceId = invitations.findWorkspaceForRecipient(invitationId, actorId)
                .orElseThrow(WorkspaceInvitationService::notFound);
        Workspace workspace = workspaces.findForUpdate(workspaceId)
                .orElseThrow(WorkspaceInvitationService::notFound);
        // Load entity only after taking the shared workspace lock.
        var invitation = invitations.findByIdAndRecipientId(invitationId, actorId)
                .orElseThrow(WorkspaceInvitationService::notFound);
        access.requireActive(workspace);
        Instant now = Instant.now();
        requirePending(invitation, now);
        access.auditActor(actorId);
        if (accept) {
            if (members.existsInWorkspace(workspaceId, actorId)) {
                throw conflict("Account is already a workspace member");
            }
            members.saveAndFlush(new WorkspaceMember(workspace, actorId, WorkspaceRole.MEMBER));
        }
        invitation.resolve(accept ? InvitationStatus.ACCEPTED : InvitationStatus.DECLINED, now);
        invitations.flush();
        if (accept) notifications.send(invitation.getInvitedBy(), actorId, workspaceId, null, null, "INVITATION_ACCEPTED", null);
        return response(invitation, now);
    }

    private List<InvitationResponse> responses(List<WorkspaceInvitation> rows, Instant now) {
        Set<Long> ids = new HashSet<>();
        for (var i : rows) {
            ids.add(i.getRecipientId());
            ids.add(i.getInvitedBy());
        }
        if (ids.isEmpty()) return List.of();
        var names = users.findAllById(ids).stream().collect(Collectors.toMap(User::getId, User::getFullName));
        return rows.stream().map(i -> InvitationResponse.from(i,
                names.get(i.getRecipientId()), names.get(i.getInvitedBy()), now)).toList();
    }

    private InvitationResponse response(WorkspaceInvitation invitation, Instant now) {
        return responses(List.of(invitation), now).getFirst();
    }

    private static void requirePending(WorkspaceInvitation i, Instant now) {
        if (i.effectiveStatus(now) != InvitationStatus.PENDING) {
            throw conflict("Invitation is no longer pending");
        }
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found");
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
