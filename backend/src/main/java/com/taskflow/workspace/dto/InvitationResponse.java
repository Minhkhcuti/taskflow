package com.taskflow.workspace.dto;

import com.taskflow.workspace.entity.InvitationStatus;
import com.taskflow.workspace.entity.WorkspaceInvitation;
import com.taskflow.workspace.entity.WorkspaceStatus;
import java.time.Instant;

public record InvitationResponse(
        Long id, Long workspaceId, String workspaceName, WorkspaceStatus workspaceStatus,
        Long recipientId, String recipientName, Long invitedBy, String inviterName,
        InvitationStatus status, Instant createdAt, Instant expiresAt, Instant resolvedAt
) {
    public static InvitationResponse from(WorkspaceInvitation i, String recipientName,
                                          String inviterName, Instant now) {
        return new InvitationResponse(i.getId(), i.getWorkspace().getId(), i.getWorkspace().getName(),
                i.getWorkspace().getStatus(), i.getRecipientId(), recipientName, i.getInvitedBy(),
                inviterName, i.effectiveStatus(now), i.getCreatedAt(), i.getExpiresAt(), i.getResolvedAt());
    }
}
