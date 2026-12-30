package com.taskflow.project.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ProjectRequest(
        @NotBlank @Size(max = 100) String name,
        @Size(max = 2000) String description
) {
    public ProjectRequest {
        if (name != null) name = name.strip();
        if (description != null) description = description.isBlank() ? null : description.strip();
    }
}
