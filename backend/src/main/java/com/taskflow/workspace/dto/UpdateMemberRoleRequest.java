package com.taskflow.workspace.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record UpdateMemberRoleRequest(@NotBlank @Pattern(regexp = "ADMIN|MEMBER") String role) {}
