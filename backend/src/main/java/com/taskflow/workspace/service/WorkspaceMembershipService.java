package com.taskflow.workspace.service;

import com.taskflow.user.repository.UserRepository;
import com.taskflow.workspace.dto.WorkspaceMemberResponse;
import com.taskflow.workspace.entity.*;
import com.taskflow.workspace.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class WorkspaceMembershipService {
    private final WorkspaceAccess access;
    private final WorkspaceMemberRepository members;
    private final WorkspaceMembershipCleanup cleanup;
    private final UserRepository users;

    public WorkspaceMembershipService(WorkspaceAccess access, WorkspaceMemberRepository members,
                                      WorkspaceMembershipCleanup cleanup, UserRepository users) {
        this.access = access;
        this.members = members;
        this.cleanup = cleanup;
        this.users = users;
    }

    @Transactional
    public WorkspaceMemberResponse changeRole(Long workspaceId, Long actorId, Long targetId, String role) {
        WorkspaceMember actor = access.forWrite(workspaceId, actorId);
        access.requireOwner(actor);
        access.requireActive(actor.getWorkspace());
        WorkspaceMember target = target(workspaceId, targetId);
        if (target.getRole() == WorkspaceRole.OWNER) {
            throw forbidden("Owner role can only change by ownership transfer");
        }
        if (!"ADMIN".equals(role) && !"MEMBER".equals(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose ADMIN or MEMBER");
        }
        target.changeRole(WorkspaceRole.valueOf(role));
        members.flush();
        var user = users.findById(targetId).orElseThrow();
        return new WorkspaceMemberResponse(targetId, user.getFullName(), target.getRole(), target.getJoinedAt(), user.getAvatarRevision());
    }

    @Transactional
    public void remove(Long workspaceId, Long actorId, Long targetId) {
        WorkspaceMember actor = access.forWrite(workspaceId, actorId);
        access.requireAdministrator(actor);
        access.requireActive(actor.getWorkspace());
        WorkspaceMember target = target(workspaceId, targetId);
        if (target.getRole() == WorkspaceRole.OWNER ||
                (actor.getRole() == WorkspaceRole.ADMIN && target.getRole() == WorkspaceRole.ADMIN)) {
            throw forbidden("You cannot remove this member");
        }
        deleteMembership(workspaceId, target);
    }

    @Transactional
    public void leave(Long workspaceId, Long actorId) {
        WorkspaceMember actor = access.forWrite(workspaceId, actorId);
        access.requireActive(actor.getWorkspace());
        if (actor.getRole() == WorkspaceRole.OWNER) {
            throw forbidden("Transfer ownership before leaving");
        }
        deleteMembership(workspaceId, actor);
    }

    private void deleteMembership(Long workspaceId, WorkspaceMember target) {
        cleanup.removeProjectAccess(workspaceId, target.getUserId());
        members.delete(target);
        members.flush();
    }

    private WorkspaceMember target(Long workspaceId, Long userId) {
        return members.findById(new WorkspaceMemberId(workspaceId, userId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found"));
    }

    private static ResponseStatusException forbidden(String message) {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, message);
    }
}
