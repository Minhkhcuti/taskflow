package com.taskflow.user.controller;

import com.taskflow.user.dto.*;
import com.taskflow.user.service.AccountService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.time.Duration;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    private final AccountService service;
    private final boolean secure;

    public UserController(AccountService service, @Value("${taskflow.auth.cookie-secure}") boolean secure) {
        this.service = service;
        this.secure = secure;
    }

    @GetMapping("/me")
    public ProfileResponse me(@AuthenticationPrincipal Jwt jwt) {
        return service.get(Long.valueOf(jwt.getSubject()));
    }

    @PutMapping("/me")
    public ProfileResponse update(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody UpdateProfileRequest request) {
        return service.update(Long.valueOf(jwt.getSubject()), request);
    }

    @PutMapping("/me/password")
    public ResponseEntity<Void> password(@AuthenticationPrincipal Jwt jwt,
                                         @Valid @RequestBody ChangePasswordRequest request) {
        service.changePassword(Long.valueOf(jwt.getSubject()), request);
        // All server sessions are revoked, including the current session. Clear browser cookie too.
        ResponseCookie expired = ResponseCookie.from("taskflow_refresh", "")
                .httpOnly(true).secure(secure).sameSite("Strict").path("/api/v1/auth")
                .maxAge(Duration.ZERO).build();
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, expired.toString()).build();
    }
}
