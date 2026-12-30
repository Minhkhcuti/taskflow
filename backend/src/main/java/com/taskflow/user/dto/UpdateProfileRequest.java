package com.taskflow.user.dto;

import com.taskflow.common.dto.StrictJsonRequest;
import jakarta.validation.constraints.*;

public record UpdateProfileRequest(@NotBlank @Size(min = 2, max = 100) String fullName)
        implements StrictJsonRequest {
    public UpdateProfileRequest {
        if (fullName != null) fullName = fullName.strip();
    }
}
