package com.taskflow.user.dto;

import com.taskflow.common.dto.StrictJsonRequest;
import jakarta.validation.constraints.*;

public record ChangePasswordRequest(
        @NotBlank @Size(max = 64) String currentPassword,
        @NotBlank @Size(min = 12, max = 64) String newPassword
) implements StrictJsonRequest {
    @Override public String toString() { return "ChangePasswordRequest[REDACTED]"; }
}
