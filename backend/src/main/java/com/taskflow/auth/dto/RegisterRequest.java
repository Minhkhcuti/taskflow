package com.taskflow.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.Locale;

public record RegisterRequest(

    @NotBlank(message = "Full name is required")
    @Size(min = 2, max = 100,
          message = "Full name must contain 2-100 characters")
    String fullName,

    @NotBlank(message = "Email is required")
    @Email(message = "Invalid email format")
    @Size(max = 254, message = "Email is too long")
    String email,

    @NotBlank(message = "Password is required")
    @Size(min = 12, max = 64,
          message = "Password must contain 12-64 characters")
    String password,

    @NotBlank @jakarta.validation.constraints.Pattern(regexp = "[0-9]{6}")
    String code

) {
    public RegisterRequest {
        if (fullName != null) {
            fullName = fullName.strip();
        }

        if (email != null) {
            email = email.strip().toLowerCase(Locale.ROOT);
        }
    }

    @Override
    public String toString() {
        return "RegisterRequest[password=REDACTED]";
    }
}