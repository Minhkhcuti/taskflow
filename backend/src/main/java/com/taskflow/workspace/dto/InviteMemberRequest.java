package com.taskflow.workspace.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Locale;

public record InviteMemberRequest(@NotBlank @Email @Size(max = 254) String email) {
    public InviteMemberRequest {
        if (email != null) email = email.strip().toLowerCase(Locale.ROOT);
    }
}
