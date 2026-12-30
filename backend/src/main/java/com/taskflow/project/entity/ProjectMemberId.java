package com.taskflow.project.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.Objects;

@Embeddable
public class ProjectMemberId implements Serializable {
    private static final long serialVersionUID = 1L;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    protected ProjectMemberId() {}

    public ProjectMemberId(Long projectId, Long userId) {
        this.projectId = projectId;
        this.userId = userId;
    }

    public Long getProjectId() { return projectId; }
    public Long getUserId() { return userId; }

    @Override
    public boolean equals(Object other) {
        if (!(other instanceof ProjectMemberId id)) return false;
        return Objects.equals(projectId, id.projectId) && Objects.equals(userId, id.userId);
    }

    @Override
    public int hashCode() { return Objects.hash(projectId, userId); }
}
