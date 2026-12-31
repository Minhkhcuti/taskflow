package com.taskflow.auth.dto;

import com.taskflow.common.dto.StrictJsonRequest;
import jakarta.validation.constraints.*;
import java.util.Locale;

public record ResetPasswordRequest(
        @NotBlank @Email @Size(max=254) String email,
        @NotBlank @Pattern(regexp="[A-Za-z0-9_-]{43}") String resetToken,
        @NotBlank @Size(min=12,max=64) String newPassword
) implements StrictJsonRequest {
    public ResetPasswordRequest {
        if (email != null) email = email.strip().toLowerCase(Locale.ROOT);
    }
    @Override public String toString() { return "ResetPasswordRequest[REDACTED]"; }
}
