package com.taskflow.comment.dto;

import com.taskflow.common.dto.StrictJsonRequest;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CommentRequest(@NotBlank @Size(max = 5000) String content) implements StrictJsonRequest {}
