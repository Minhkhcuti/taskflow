package com.taskflow.project.repository;

import com.taskflow.project.entity.ProjectMember;
import com.taskflow.project.entity.ProjectMemberId;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface ProjectMemberRepository extends JpaRepository<ProjectMember, ProjectMemberId> {
    @Query("select count(m) > 0 from ProjectMember m where m.id.projectId = :projectId and m.id.userId = :userId")
    boolean existsInProject(@Param("projectId") Long projectId, @Param("userId") Long userId);

    @Query("select m.id.projectId from ProjectMember m where m.workspaceId = :workspaceId and m.id.userId = :userId")
    List<Long> findMine(@Param("workspaceId") Long workspaceId, @Param("userId") Long userId);

    List<ProjectMember> findAllByIdProjectIdOrderByIdUserIdAsc(Long projectId);
}
