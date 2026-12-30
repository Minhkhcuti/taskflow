package com.taskflow.task.dto;

import jakarta.validation.constraints.*;

public record TaskStatusRequest(
        @NotNull @PositiveOrZero Long version,
        @NotNull @Pattern(regexp = "BACKLOG|TODO|IN_PROGRESS|IN_REVIEW|DONE") String status
) implements StrictTaskRequest {}
