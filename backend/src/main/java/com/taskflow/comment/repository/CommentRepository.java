package com.taskflow.comment.repository;

import com.taskflow.comment.entity.Comment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface CommentRepository extends JpaRepository<Comment, Long> {
    List<Comment> findAllByTaskIdAndDeletedAtIsNullOrderByCreatedAtAscIdAsc(Long taskId);
    Optional<Comment> findByIdAndTaskIdAndDeletedAtIsNull(Long id, Long taskId);
}
