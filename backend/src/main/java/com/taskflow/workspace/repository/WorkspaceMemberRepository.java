package com.taskflow.workspace.repository;

import com.taskflow.workspace.entity.WorkspaceMember;
import com.taskflow.workspace.entity.WorkspaceMemberId;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface WorkspaceMemberRepository extends JpaRepository<WorkspaceMember, WorkspaceMemberId> {
    // Fetch the associated workspace in the same query (no N+1).
    @Query("""
        select m from WorkspaceMember m join fetch m.workspace w
        where m.id.userId = :userId order by w.updatedAt desc, w.id desc
        """)
    List<WorkspaceMember> findMine(@Param("userId") Long userId);

    List<WorkspaceMember> findAllByIdWorkspaceIdOrderByIdUserIdAsc(Long workspaceId);
}
