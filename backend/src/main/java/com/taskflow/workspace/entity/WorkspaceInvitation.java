package com.taskflow.workspace.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Entity
@Table(name = "workspace_invitations")
public class WorkspaceInvitation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false, updatable = false)
    private Workspace workspace;

    @Column(name = "recipient_id", nullable = false, updatable = false)
    private Long recipientId;

    @Column(name = "invited_by", nullable = false, updatable = false)
    private Long invitedBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InvitationStatus status = InvitationStatus.PENDING;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false, updatable = false)
    private Instant expiresAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    protected WorkspaceInvitation() {}

    public WorkspaceInvitation(Workspace workspace, Long recipientId, Long invitedBy, Instant now) {
        this.workspace = workspace;
        this.recipientId = recipientId;
        this.invitedBy = invitedBy;
        this.createdAt = now;
        this.expiresAt = now.plus(7, ChronoUnit.DAYS);
    }

    public InvitationStatus effectiveStatus(Instant now) {
        return status == InvitationStatus.PENDING && !now.isBefore(expiresAt)
                ? InvitationStatus.EXPIRED : status;
    }

    public void resolve(InvitationStatus next, Instant now) {
        if (effectiveStatus(now) != InvitationStatus.PENDING
                || (next != InvitationStatus.ACCEPTED && next != InvitationStatus.DECLINED
                && next != InvitationStatus.CANCELED)) {
            throw new IllegalStateException("Invalid invitation transition");
        }
        status = next;
        resolvedAt = now.isBefore(createdAt) ? createdAt : now;
    }

    public Long getId() { return id; }
    public Workspace getWorkspace() { return workspace; }
    public Long getRecipientId() { return recipientId; }
    public Long getInvitedBy() { return invitedBy; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getResolvedAt() { return resolvedAt; }
}
