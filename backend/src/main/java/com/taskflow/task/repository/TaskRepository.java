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

    @Query(value="SELECT EXISTS(SELECT 1 FROM task_time_entries WHERE task_id=:taskId AND ended_at IS NULL)",nativeQuery=true)
    boolean hasRunningTimer(@Param("taskId") Long taskId);

    List<Task> findAllByProjectIdAndDeletedAtIsNullOrderByPositionAscIdAsc(Long projectId);

    List<Task> findAllByProjectIdAndStatusAndDeletedAtIsNullOrderByPositionAscIdAsc(
            Long projectId, TaskStatus status);
}
