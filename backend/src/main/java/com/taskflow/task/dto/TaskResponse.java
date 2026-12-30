package com.taskflow.task.dto;

import com.taskflow.task.entity.*;
import java.time.Instant;
import java.time.LocalDate;

public record TaskResponse(
        Long id, Long projectId, Long creatorId, Long assigneeId,
        String title, String description, TaskStatus status, TaskPriority priority,
        LocalDate startDate, LocalDate dueDate, long position, Long version,
        Instant createdAt, Instant updatedAt,
        boolean canEdit, boolean canAssign, boolean canDelete
) {
    public static TaskResponse from(Task t, boolean edit, boolean admin) {
        return new TaskResponse(t.getId(), t.getProjectId(), t.getCreatorId(), t.getAssigneeId(),
                t.getTitle(), t.getDescription(), t.getStatus(), t.getPriority(),
                t.getStartDate(), t.getDueDate(), t.getPosition(), t.getVersion(),
                t.getCreatedAt(), t.getUpdatedAt(), edit, admin, admin);
    }
}
