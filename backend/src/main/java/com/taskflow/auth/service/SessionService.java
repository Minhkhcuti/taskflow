package com.taskflow.auth.service;

import com.taskflow.auth.dto.LoginRequest;
import com.taskflow.auth.dto.TokenResponse;
import com.taskflow.auth.entity.AuthSession;
import com.taskflow.auth.repository.AuthSessionRepository;
import com.taskflow.auth.security.JwtService;
import com.taskflow.auth.security.RefreshTokens;
import com.taskflow.user.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Service
public class SessionService {
    private final UserRepository users;
    private final AuthSessionRepository sessions;
    private final PasswordEncoder passwords;
    private final JwtService jwt;
    private final String dummyHash;

    public SessionService(UserRepository users, AuthSessionRepository sessions,
                          PasswordEncoder passwords, JwtService jwt) {
        this.users = users;
        this.sessions = sessions;
        this.passwords = passwords;
        this.jwt = jwt;
        this.dummyHash = passwords.encode(RefreshTokens.generate());
    }

    public record Result(TokenResponse response, String refreshToken, Instant expiresAt) {
        @Override public String toString() { return "Result[REDACTED]"; }
    }

    @Transactional
    public Result login(LoginRequest request) {
        var account = users.findByEmailForUpdate(request.email());
        String hash = account.map(u -> u.getPasswordHash()).orElse(dummyHash);
        if (!passwords.matches(request.password(), hash) || account.isEmpty() || !account.get().isEnabled()) {
            throw unauthorized();
        }

        return openSession(account.get().getId());
    }

    // Call only inside an authenticated transaction.
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public Result openSession(long userId) {
        Instant now = Instant.now();
        String refresh = RefreshTokens.generate();
        AuthSession session = new AuthSession(UUID.randomUUID(), userId,
                RefreshTokens.hash(refresh), now, now.plus(Duration.ofDays(7)));
        sessions.save(session);
        return result(session, refresh);
    }

    @Transactional
    public Result refresh(String raw) {
        AuthSession session = activeSession(raw);
        if (!users.existsByIdAndEnabledTrue(session.getUserId())) throw unauthorized();
        String next = RefreshTokens.generate();
        session.rotate(RefreshTokens.hash(next));
        return result(session, next);
    }

    @Transactional
    public void logout(String raw) {
        if (RefreshTokens.validFormat(raw)) {
            sessions.findByHashForUpdate(RefreshTokens.hash(raw))
                    .ifPresent(s -> s.revoke(Instant.now()));
        }
    }

    private AuthSession activeSession(String raw) {
        if (!RefreshTokens.validFormat(raw)) throw unauthorized();
        return sessions.findByHashForUpdate(RefreshTokens.hash(raw))
                .filter(s -> s.isActive(Instant.now()))
                .orElseThrow(SessionService::unauthorized);
    }

    private Result result(AuthSession session, String raw) {
        String access = jwt.issue(session.getUserId(), session.getId(), session.getExpiresAt());
        long remaining = Math.max(0, Math.min(JwtService.ACCESS_SECONDS,
                Duration.between(Instant.now(), session.getExpiresAt()).toSeconds()));
        return new Result(new TokenResponse(access, "Bearer", remaining), raw, session.getExpiresAt());
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials or session");
    }
}
