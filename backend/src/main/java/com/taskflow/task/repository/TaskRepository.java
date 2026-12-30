package com.taskflow.task.repository;

import com.taskflow.task.entity.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface TaskRepository extends JpaRepository<Task, Long> {
    // Scalar lookup before workspace/project locks; ignore soft-deleted rows.
    @Query("select t.projectId from Task t where t.id = :id and t.deletedAt is null")
    Optional<Long> findVisibleProjectId(@Param("id") Long id);

    Optional<Task> findByIdAndDeletedAtIsNull(Long id);

    List<Task> findAllByProjectIdAndDeletedAtIsNullOrderByPositionAscIdAsc(Long projectId);

    List<Task> findAllByProjectIdAndStatusAndDeletedAtIsNullOrderByPositionAscIdAsc(
            Long projectId, TaskStatus status);
}
