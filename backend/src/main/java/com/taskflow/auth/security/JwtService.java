package com.taskflow.auth.security;

import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.stereotype.Service;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class JwtService {
    public static final String ISSUER = "taskflow";
    public static final String AUDIENCE = "taskflow-api";
    public static final long ACCESS_SECONDS = 900;

    private final JwtEncoder encoder;
    public JwtService(JwtEncoder encoder) { this.encoder = encoder; }

    public String issue(Long userId, UUID sessionId, Instant sessionExpiresAt) {
        Instant now = Instant.now();
        Instant expiry = now.plusSeconds(ACCESS_SECONDS);
        if (expiry.isAfter(sessionExpiresAt)) expiry = sessionExpiresAt;
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER)
                .audience(List.of(AUDIENCE))
                .subject(userId.toString())
                .id(UUID.randomUUID().toString())
                .issuedAt(now)
                .expiresAt(expiry)
                .claim("sid", sessionId.toString())
                .build();
        return encoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }
}
