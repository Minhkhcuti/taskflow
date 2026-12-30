package com.taskflow.workspace.repository;

import com.taskflow.workspace.entity.InvitationStatus;
import com.taskflow.workspace.entity.WorkspaceInvitation;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface WorkspaceInvitationRepository extends JpaRepository<WorkspaceInvitation, Long> {

    // Scalar lookup must not cache an invitation entity before the workspace lock.
    @Query("select i.workspace.id from WorkspaceInvitation i where i.id = :id and i.recipientId = :recipientId")
    Optional<Long> findWorkspaceForRecipient(@Param("id") Long id, @Param("recipientId") Long recipientId);

    Optional<WorkspaceInvitation> findByIdAndRecipientId(Long id, Long recipientId);
    Optional<WorkspaceInvitation> findByIdAndWorkspaceId(Long id, Long workspaceId);

    boolean existsByWorkspaceIdAndRecipientIdAndStatus(Long workspaceId, Long recipientId, InvitationStatus status);

    @Query("""
        select i from WorkspaceInvitation i join fetch i.workspace
        where i.workspace.id = :workspaceId order by i.createdAt desc, i.id desc
        """)
    List<WorkspaceInvitation> findForWorkspace(@Param("workspaceId") Long workspaceId);

    @Query("""
        select i from WorkspaceInvitation i join fetch i.workspace
        where i.recipientId = :recipientId order by i.createdAt desc, i.id desc
        """)
    List<WorkspaceInvitation> findForRecipient(@Param("recipientId") Long recipientId);

    // Materialize logical expiration before inserting, freeing the partial unique index.
    @Modifying
    @Query("""
        update WorkspaceInvitation i set i.status = :expired, i.resolvedAt = :now
        where i.workspace.id = :workspaceId and i.recipientId = :recipientId
          and i.status = :pending and i.expiresAt <= :now
        """)
    int expirePrevious(@Param("workspaceId") Long workspaceId, @Param("recipientId") Long recipientId,
                       @Param("now") Instant now, @Param("pending") InvitationStatus pending,
                       @Param("expired") InvitationStatus expired);
}
