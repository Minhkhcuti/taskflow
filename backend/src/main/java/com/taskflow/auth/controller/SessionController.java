package com.taskflow.auth.controller;

import com.taskflow.auth.dto.LoginRequest;
import com.taskflow.auth.dto.TokenResponse;
import com.taskflow.auth.service.SessionService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.Duration;
import java.time.Instant;

@RestController
@RequestMapping("/api/v1/auth")
public class SessionController {

    private static final String COOKIE = "taskflow_refresh";
    private final SessionService sessions;
    private final boolean secure;
    private final String allowedOrigin;

    public SessionController(SessionService sessions,
                             @Value("${taskflow.auth.cookie-secure}") boolean secure,
                             @Value("${taskflow.auth.allowed-origin}") String allowedOrigin) {
        this.sessions = sessions;
        this.secure = secure;
        this.allowedOrigin = allowedOrigin;
    }

    @PostMapping("/login")
    public ResponseEntity<TokenResponse> login(
            @RequestHeader(value = "X-TaskFlow-CSRF", required = false) String header,
            @RequestHeader(value = "Origin", required = false) String origin,
            @Valid @RequestBody LoginRequest body) {
        checkBrowser(header, origin);
        return respond(sessions.login(body));
    }

    @PostMapping("/refresh")
    public ResponseEntity<TokenResponse> refresh(
            @RequestHeader(value = "X-TaskFlow-CSRF", required = false) String header,
            @RequestHeader(value = "Origin", required = false) String origin,
            @CookieValue(value = COOKIE, required = false) String cookie) {
        checkBrowser(header, origin);
        return respond(sessions.refresh(cookie));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @RequestHeader(value = "X-TaskFlow-CSRF", required = false) String header,
            @RequestHeader(value = "Origin", required = false) String origin,
            @CookieValue(value = COOKIE, required = false) String cookie) {
        checkBrowser(header, origin);
        sessions.logout(cookie);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE,
                cookie("", Duration.ZERO).toString()).build();
    }

    private void checkBrowser(String header, String origin) {
        // Keep same-origin deployment (Vite proxy during local development).
        // Browsers cannot send this header cross-origin without successful CORS preflight.
        if (!"1".equals(header) || (origin != null && !allowedOrigin.equals(origin))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Untrusted browser request");
        }
    }

    private ResponseEntity<TokenResponse> respond(SessionService.Result result) {
        Duration remaining = Duration.between(Instant.now(), result.expiresAt());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE,
                        cookie(result.refreshToken(), remaining.isNegative() ? Duration.ZERO : remaining).toString())
                .body(result.response());
    }

    private ResponseCookie cookie(String raw, Duration age) {
        return ResponseCookie.from(COOKIE, raw)
                .httpOnly(true).secure(secure).sameSite("Strict")
                .path("/api/v1/auth").maxAge(age).build();
    }
}
