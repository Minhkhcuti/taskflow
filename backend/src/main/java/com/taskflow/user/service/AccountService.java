package com.taskflow.user.service;

import com.taskflow.auth.repository.AuthSessionRepository;
import com.taskflow.user.dto.*;
import com.taskflow.user.entity.User;
import com.taskflow.user.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;

@Service
public class AccountService {
    private final UserRepository users;
    private final AuthSessionRepository sessions;
    private final PasswordEncoder passwords;

    public AccountService(UserRepository users, AuthSessionRepository sessions, PasswordEncoder passwords) {
        this.users = users;
        this.sessions = sessions;
        this.passwords = passwords;
    }

    @Transactional(readOnly = true)
    public ProfileResponse get(Long actorId) {
        return ProfileResponse.from(users.findById(actorId).orElseThrow(AccountService::unauthorized));
    }

    @Transactional
    public ProfileResponse update(Long actorId, UpdateProfileRequest request) {
        User user = users.findForUpdate(actorId).orElseThrow(AccountService::unauthorized);
        user.updateFullName(request.fullName());
        users.flush();
        return ProfileResponse.from(user);
    }

    @Transactional
    public void changePassword(Long actorId, ChangePasswordRequest request) {
        // Login and password change use the same user row lock.
        User user = users.findForUpdate(actorId).orElseThrow(AccountService::unauthorized);
        if (!passwords.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect");
        }
        if (passwords.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New password must be different");
        }
        user.changePasswordHash(passwords.encode(request.newPassword()));
        users.flush();
        sessions.revokeAllForUser(actorId, Instant.now());
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account not available");
    }
}
