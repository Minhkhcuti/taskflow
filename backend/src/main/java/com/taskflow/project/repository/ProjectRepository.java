package com.taskflow.project.repository;

import com.taskflow.project.entity.Project;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<Project, Long> {
    // Scalar lookup: never cache the project before obtaining workspace lock.
    @Query("select p.workspaceId from Project p where p.id = :id")
    Optional<Long> findWorkspaceId(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Project p where p.id = :id and p.workspaceId = :workspaceId")
    Optional<Project> findForUpdate(@Param("id") Long id, @Param("workspaceId") Long workspaceId);

    List<Project> findAllByWorkspaceIdOrderByUpdatedAtDescIdDesc(Long workspaceId);

    @Query("""
        select p from Project p where p.workspaceId = :workspaceId
          and exists (select m from ProjectMember m where m.id.projectId = p.id and m.id.userId = :userId)
        order by p.updatedAt desc, p.id desc
        """)
    List<Project> findAccessible(@Param("workspaceId") Long workspaceId, @Param("userId") Long userId);
}
