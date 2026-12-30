package com.taskflow.task.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.*;

public record AssignTaskRequest(
        @NotNull @PositiveOrZero Long version,
        @JsonProperty(required = true) @Positive Long assigneeId
) implements StrictTaskRequest {}
