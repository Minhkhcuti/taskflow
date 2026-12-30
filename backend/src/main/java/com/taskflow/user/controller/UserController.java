package com.taskflow.user.controller;

import com.taskflow.user.repository.UserRepository;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    private final UserRepository users;
    public UserController(UserRepository users) { this.users = users; }

    public record Profile(Long id, String fullName, String email, Instant createdAt) {}

    @GetMapping("/me")
    public Profile me(@AuthenticationPrincipal Jwt jwt) {
        var user = users.findById(Long.valueOf(jwt.getSubject()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return new Profile(user.getId(), user.getFullName(), user.getEmail(), user.getCreatedAt());
    }
}
