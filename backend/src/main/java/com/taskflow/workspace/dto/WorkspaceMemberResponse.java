package com.taskflow.workspace.dto;

import com.taskflow.workspace.entity.WorkspaceRole;
import java.time.Instant;

public record WorkspaceMemberResponse(Long userId, String fullName, WorkspaceRole role, Instant joinedAt, String avatarRevision) {}
