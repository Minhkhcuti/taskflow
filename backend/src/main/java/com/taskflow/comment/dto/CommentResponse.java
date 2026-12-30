package com.taskflow.comment.dto;

import java.time.Instant;

public record CommentResponse(Long id, Long taskId, Long authorId, String authorName,
                              String content, Instant createdAt, Instant updatedAt,
                              boolean canEdit, boolean canDelete) {}
