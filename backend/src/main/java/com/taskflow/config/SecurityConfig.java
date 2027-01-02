package com.taskflow.config;

import com.taskflow.auth.repository.AuthSessionRepository;
import com.taskflow.auth.security.JwtService;
import com.taskflow.user.repository.UserRepository;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.SecurityFilterChain;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

@Configuration
public class SecurityConfig {

    @Bean
    SecretKey jwtKey(@Value("${taskflow.auth.jwt-secret}") String encoded) {
        byte[] key = Base64.getDecoder().decode(encoded);
        if (key.length < 32) throw new IllegalArgumentException("JWT_SECRET needs at least 32 random bytes (Base64)");
        return new SecretKeySpec(key, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey jwtKey) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(jwtKey));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey jwtKey, AuthSessionRepository sessions) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(jwtKey).build();
        OAuth2TokenValidator<Jwt> activeSession = jwt -> {
            try {
                if (jwt.getExpiresAt() != null && jwt.getExpiresAt().isAfter(Instant.now())
                        && jwt.getAudience() != null && jwt.getAudience().contains(JwtService.AUDIENCE)
                        && sessions.existsByIdAndUserIdAndRevokedAtIsNullAndExpiresAtAfter(
                            UUID.fromString(jwt.getClaimAsString("sid")),
                            Long.valueOf(jwt.getSubject()), Instant.now())) {
                    return OAuth2TokenValidatorResult.success();
                }
            } catch (IllegalArgumentException | NullPointerException ignored) {
                // Malformed claims are invalid.
            }
            return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"));
        };
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(JwtService.ISSUER), activeSession));
        return decoder;
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, UserRepository users) throws Exception {
        return http
                // Bearer-only protected API. Cookie endpoints have explicit
                // custom-header and origin validation in SessionController.
                .csrf(csrf -> csrf.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(c -> c.disable())
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.GET, "/api/v1/health", "/api/v1/health/ready", "/api/v1/auth/options").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/register",
                                "/api/v1/auth/login", "/api/v1/auth/refresh",
                                "/api/v1/auth/logout", "/api/v1/auth/registration-code",
                                "/api/v1/auth/google/challenge", "/api/v1/auth/google",
                                "/api/v1/auth/password-reset-code", "/api/v1/auth/verify-password-reset-code", "/api/v1/auth/reset-password").permitAll()
                        .requestMatchers("/api/v1/admin/**").access((authentication, context) -> {
                            var principal = authentication.get();
                            if (!(principal instanceof JwtAuthenticationToken token)) return new AuthorizationDecision(false);
                            return new AuthorizationDecision(users.existsByIdAndSystemRoleAndEnabledTrue(
                                    Long.valueOf(token.getToken().getSubject()), "ADMIN"));
                        })
                        .anyRequest().authenticated())
                .oauth2ResourceServer(o -> o.jwt(j -> {}))
                .build();
    }
}
