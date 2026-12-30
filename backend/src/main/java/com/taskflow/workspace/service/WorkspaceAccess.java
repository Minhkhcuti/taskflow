package com.taskflow.workspace.service;

import com.taskflow.workspace.entity.*;
import com.taskflow.workspace.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class WorkspaceAccess {
    private final WorkspaceRepository workspaces;
    private final WorkspaceMemberRepository members;

    public WorkspaceAccess(WorkspaceRepository workspaces, WorkspaceMemberRepository members) {
        this.workspaces = workspaces;
        this.members = members;
    }

    // Call in a transaction. Lock the workspace first for every write, then read role.
    public WorkspaceMember forWrite(Long workspaceId, Long userId) {
        // Reject outsiders before taking the lock; still re-check after obtaining it.
        if (!members.existsById(new WorkspaceMemberId(workspaceId, userId))) {
            throw notFound();
        }
        workspaces.findForUpdate(workspaceId).orElseThrow(WorkspaceAccess::notFound);
        return forRead(workspaceId, userId);
    }

    public WorkspaceMember forRead(Long workspaceId, Long userId) {
        return members.findById(new WorkspaceMemberId(workspaceId, userId))
                .orElseThrow(WorkspaceAccess::notFound);
    }

    public void requireOwner(WorkspaceMember member) {
        if (member.getRole() != WorkspaceRole.OWNER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the workspace owner can do this");
        }
    }

    public void requireAdministrator(WorkspaceMember member) {
        if (member.getRole() == WorkspaceRole.MEMBER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Workspace administrator permission required");
        }
    }

    public void requireActive(Workspace workspace) {
        if (workspace.getStatus() != WorkspaceStatus.ACTIVE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Workspace is archived");
        }
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found");
    }
}
