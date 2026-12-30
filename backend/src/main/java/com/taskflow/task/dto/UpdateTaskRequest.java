package com.taskflow.task.dto;

import jakarta.validation.constraints.*;
import java.time.LocalDate;

public record UpdateTaskRequest(
        @NotNull @PositiveOrZero Long version,
        @NotBlank @Size(max = 200) String title,
        @Size(max = 10000) String description,
        @NotNull @Pattern(regexp = "BACKLOG|TODO|IN_PROGRESS|IN_REVIEW|DONE") String status,
        @NotNull @Pattern(regexp = "LOW|MEDIUM|HIGH|URGENT") String priority,
        LocalDate startDate, LocalDate dueDate
) implements StrictTaskRequest {}
