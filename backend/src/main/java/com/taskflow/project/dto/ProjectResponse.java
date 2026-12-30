package com.taskflow.project.dto;

import com.taskflow.project.entity.*;
import com.taskflow.workspace.entity.*;
import java.time.Instant;

public record ProjectResponse(
        Long id, Long workspaceId, String name, String description,
        ProjectStatus status, WorkspaceStatus workspaceStatus, Long createdBy,
        Instant createdAt, Instant updatedAt, WorkspaceRole myRole,
        boolean projectMember
) {
    public static ProjectResponse from(Project p, WorkspaceMember member, boolean projectMember) {
        return new ProjectResponse(p.getId(), p.getWorkspaceId(), p.getName(), p.getDescription(),
                p.getStatus(), member.getWorkspace().getStatus(), p.getCreatedBy(),
                p.getCreatedAt(), p.getUpdatedAt(), member.getRole(), projectMember);
    }
}
