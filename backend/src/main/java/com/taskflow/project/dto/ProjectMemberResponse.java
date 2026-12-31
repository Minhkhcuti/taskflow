package com.taskflow.project.dto;

import com.taskflow.workspace.entity.WorkspaceRole;
import java.time.Instant;

public record ProjectMemberResponse(Long userId, String fullName, WorkspaceRole workspaceRole,
                                    Instant joinedAt, String avatarRevision) {}
