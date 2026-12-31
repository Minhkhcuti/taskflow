package com.taskflow.auth.dto;

import com.taskflow.common.dto.StrictJsonRequest;
import jakarta.validation.constraints.*;
import java.util.Locale;

public record VerifyPasswordResetRequest(
        @NotBlank @Email @Size(max=254) String email,
        @NotBlank @Pattern(regexp="[0-9]{6}") String code
) implements StrictJsonRequest {
    public VerifyPasswordResetRequest {
        if (email != null) email = email.strip().toLowerCase(Locale.ROOT);
    }
    @Override public String toString() { return "VerifyPasswordResetRequest[REDACTED]"; }
}
