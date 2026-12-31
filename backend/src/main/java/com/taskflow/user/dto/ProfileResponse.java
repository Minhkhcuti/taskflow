package com.taskflow.user.dto;

import com.taskflow.user.entity.User;
import java.time.Instant;

public record ProfileResponse(Long id, String fullName, String email, Instant createdAt, Instant updatedAt, String systemRole, String avatarRevision) {
    public static ProfileResponse from(User u) {
        return new ProfileResponse(u.getId(), u.getFullName(), u.getEmail(), u.getCreatedAt(), u.getUpdatedAt(), u.getSystemRole(), u.getAvatarRevision());
    }
}
