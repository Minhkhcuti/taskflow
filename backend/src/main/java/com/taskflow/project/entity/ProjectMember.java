package com.taskflow.project.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "project_members")
public class ProjectMember {
    @EmbeddedId
    private ProjectMemberId id;

    // V1 stores workspace_id to enforce both composite foreign keys.
    @Column(name = "workspace_id", nullable = false, updatable = false)
    private Long workspaceId;

    @Column(name = "joined_at", nullable = false, updatable = false)
    private Instant joinedAt;

    protected ProjectMember() {}

    public ProjectMember(Project project, Long userId) {
        id = new ProjectMemberId(project.getId(), userId);
        workspaceId = project.getWorkspaceId();
        joinedAt = Instant.now();
    }

    public Long getUserId() { return id.getUserId(); }
    public Long getProjectId() { return id.getProjectId(); }
    public Long getWorkspaceId() { return workspaceId; }
    public Instant getJoinedAt() { return joinedAt; }
}
