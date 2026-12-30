package com.taskflow.workspace.repository;

import com.taskflow.workspace.entity.Workspace;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface WorkspaceRepository extends JpaRepository<Workspace, Long> {
    // All future workspace mutations must use this lock before checking permissions.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Workspace w where w.id = :id")
    Optional<Workspace> findForUpdate(@Param("id") Long id);

    @Modifying
    @Query(value = """
        update workspace_invitations
        set status = 'CANCELED', resolved_at = greatest(current_timestamp, created_at)
        where workspace_id = :workspaceId and status = 'PENDING'
        """, nativeQuery = true)
    int cancelPendingInvitations(@Param("workspaceId") Long workspaceId);
}
