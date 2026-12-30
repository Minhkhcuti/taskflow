package com.taskflow.board.dto;

import com.taskflow.common.dto.StrictJsonRequest;
import jakarta.validation.constraints.*;

public record MoveTaskRequest(
        @NotNull @Positive Long taskId,
        @NotNull @PositiveOrZero Long version,
        @NotBlank @Pattern(regexp = "[0-9a-f]{64}") String boardRevision,
        @NotNull @Pattern(regexp = "BACKLOG|TODO|IN_PROGRESS|IN_REVIEW|DONE") String targetStatus,
        @NotNull @PositiveOrZero Integer targetIndex
) implements StrictJsonRequest {}
