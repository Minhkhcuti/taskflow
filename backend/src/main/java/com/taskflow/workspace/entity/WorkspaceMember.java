package com.taskflow.workspace.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "workspace_members")
public class WorkspaceMember {
    @EmbeddedId
    private WorkspaceMemberId id;

    @MapsId("workspaceId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    private Workspace workspace;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private WorkspaceRole role;

    @Column(name = "joined_at", nullable = false, updatable = false)
    private Instant joinedAt;

    protected WorkspaceMember() {}

    public WorkspaceMember(Workspace workspace, Long userId, WorkspaceRole role) {
        this.workspace = workspace;
        this.id = new WorkspaceMemberId(workspace.getId(), userId);
        this.role = role;
        this.joinedAt = Instant.now();
    }

    public Long getUserId() { return id.getUserId(); }
    public Workspace getWorkspace() { return workspace; }
    public WorkspaceRole getRole() { return role; }
    public Instant getJoinedAt() { return joinedAt; }
    public void changeRole(WorkspaceRole role) { this.role = role; }
}
