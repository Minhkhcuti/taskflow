package com.taskflow.auth.repository;

import com.taskflow.auth.entity.AuthSession;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import java.time.Instant;

public interface AuthSessionRepository extends JpaRepository<AuthSession, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from AuthSession s where s.refreshTokenHash = :hash")
    Optional<AuthSession> findByHashForUpdate(@Param("hash") String hash);

    @Modifying
    @Query("""
        update AuthSession s set s.revokedAt = case when s.createdAt > :now then s.createdAt else :now end
        where s.userId = :userId and s.revokedAt is null
        """)
    int revokeAllForUser(@Param("userId") Long userId, @Param("now") Instant now);

    @Query("""
        select (count(s) > 0) from AuthSession s, User u
        where s.id = :id and s.userId = :userId and u.id = s.userId
          and u.enabled = true and s.revokedAt is null and s.expiresAt > :now
        """)
    boolean existsByIdAndUserIdAndRevokedAtIsNullAndExpiresAtAfter(
            @Param("id") UUID id, @Param("userId") Long userId, @Param("now") Instant now);
}
