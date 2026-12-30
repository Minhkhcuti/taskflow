package com.taskflow.workspace.dto;

import com.taskflow.workspace.entity.*;
import java.time.Instant;

public record WorkspaceResponse(
        Long id, String name, String description, WorkspaceStatus status,
        Long createdBy, Instant createdAt, Instant updatedAt, WorkspaceRole myRole
) {
    public static WorkspaceResponse from(Workspace w, WorkspaceRole role) {
        return new WorkspaceResponse(w.getId(), w.getName(), w.getDescription(),
                w.getStatus(), w.getCreatedBy(), w.getCreatedAt(), w.getUpdatedAt(), role);
    }
}
