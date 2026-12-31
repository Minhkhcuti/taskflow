package com.taskflow.auth.verification;

import com.taskflow.auth.dto.ResetPasswordRequest;
import com.taskflow.auth.dto.VerifyPasswordResetRequest;
import com.taskflow.auth.security.RefreshTokens;
import com.taskflow.auth.repository.AuthSessionRepository;
import com.taskflow.user.entity.User;
import com.taskflow.user.repository.UserRepository;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;

@Service
public class PasswordResetService {
    private final JdbcClient jdbc;
    private final UserRepository users;
    private final AuthSessionRepository sessions;
    private final PasswordEncoder passwords;
    private final VerificationMail mail;
    private final SecretKey key;
    private final SecureRandom random = new SecureRandom();

    public PasswordResetService(JdbcClient jdbc, UserRepository users, AuthSessionRepository sessions,
                                PasswordEncoder passwords, VerificationMail mail, SecretKey key) {
        this.jdbc = jdbc; this.users = users; this.sessions = sessions;
        this.passwords = passwords; this.mail = mail; this.key = key;
    }

    private record Row(String hash, Instant expiry, Instant sent, int attempts,
                       Instant start, int count, boolean consumed, String tokenHash, Instant tokenExpiry) {}

    // Serialize sends/resets even before the first row exists; independent of registration.
    private void lock(String email) {
        jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:email, 319))")
            .param("email", email).query((rs,i)->1).single();
    }

    private Optional<Row> row(String email) {
        return jdbc.sql("select * from password_reset_codes where email=:email for update")
            .param("email", email).query((rs,i)->new Row(
                rs.getString("code_hash"), rs.getTimestamp("expires_at").toInstant(),
                rs.getTimestamp("sent_at").toInstant(), rs.getInt("attempts"),
                rs.getTimestamp("window_start").toInstant(), rs.getInt("send_count"),
                rs.getTimestamp("consumed_at") != null, rs.getString("reset_token_hash"),
                rs.getTimestamp("reset_token_expires_at") == null ? null :
                    rs.getTimestamp("reset_token_expires_at").toInstant())).optional();
    }

    // Domain separated from registration; bind to account identity AND current password
    // hash so a password change, account recreation or subsequent reset invalidates old codes.
    private String hash(User user, String purpose, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            String material = purpose + ":" + user.getId() + ":" +
                    user.getEmail() + ":" + user.getPasswordHash() + ":" + secret;
            return HexFormat.of().formatHex(mac.doFinal(material.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    @Transactional
    public void send(String email) {
        if (!mail.enabled()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Email verification is not configured");
        lock(email);
        jdbc.sql("delete from password_reset_codes where expires_at<now()-interval '1 day'").update();
        var prev = row(email);
        Instant now = Instant.now();
        if (prev.isPresent() && prev.get().sent.plusSeconds(60).isAfter(now))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Wait before requesting another code");
        boolean sameWindow = prev.isPresent() && prev.get().start.plusSeconds(3600).isAfter(now);
        if (sameWindow && prev.get().count >= 5)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many verification emails");

        var account = users.findByEmail(email).filter(User::isEnabled);
        String code = String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
        byte[] unused = new byte[32];
        random.nextBytes(unused);
        String digest = account.map(u -> hash(u, "password-reset-otp", code)).orElse(HexFormat.of().formatHex(unused));
        jdbc.sql("""
            insert into password_reset_codes(email,code_hash,expires_at,sent_at,attempts,window_start,send_count,consumed_at)
            values(:email,:hash,:expiry,:now,0,:start,:count,null)
            on conflict(email) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at,
              sent_at=excluded.sent_at,attempts=0,window_start=excluded.window_start,
              send_count=excluded.send_count,consumed_at=null,reset_token_hash=null,reset_token_expires_at=null
            """).param("email", email).param("hash", digest)
            .param("expiry", Timestamp.from(now.plusSeconds(600))).param("now", Timestamp.from(now))
            .param("start", Timestamp.from(sameWindow ? prev.get().start : now))
            .param("count", sameWindow ? prev.get().count+1 : 1).update();

        // Same public response and limits for unknown, disabled and enabled accounts.
        // Do not expose delivery failure only for existing accounts.
        if (account.isPresent()) {
            try { mail.sendPasswordReset(email, code); }
            catch (ResponseStatusException e) {
                LoggerFactory.getLogger(PasswordResetService.class).warn("Password reset email delivery failed");
                jdbc.sql("update password_reset_codes set consumed_at=now() where email=:email")
                    .param("email", email).update();
            }
        }
    }

    // Persist invalid attempt counts, but roll back other failures, including session revocation.
    @Transactional(noRollbackFor=InvalidCode.class)
    public String verify(VerifyPasswordResetRequest request) {
        String email = request.email();
        lock(email);
        var account = users.findByEmailForUpdate(email).filter(User::isEnabled);
        var record = row(email);
        if (record.isEmpty() || record.get().consumed || record.get().attempts >= 5
                || !record.get().expiry.isAfter(Instant.now())) throw new InvalidCode();

        if (account.isEmpty() || !MessageDigest.isEqual(
                hash(account.get(), "password-reset-otp", request.code()).getBytes(StandardCharsets.US_ASCII),
                record.get().hash.getBytes(StandardCharsets.US_ASCII))) {
            jdbc.sql("update password_reset_codes set attempts=attempts+1 where email=:email")
                .param("email", email).update();
            throw new InvalidCode();
        }
        // Consume OTP atomically and issue a password-reset-only capability.
        String token = RefreshTokens.generate();
        jdbc.sql("""
            update password_reset_codes set consumed_at=now(),reset_token_hash=:hash,
                reset_token_expires_at=now()+interval '10 minutes' where email=:email
            """).param("email", email).param("hash", hash(account.get(), "password-reset-grant", token)).update();
        return token;
    }

    @Transactional
    public void reset(ResetPasswordRequest request) {
        String email = request.email();
        lock(email);
        var account = users.findByEmailForUpdate(email).filter(User::isEnabled);
        var record = row(email);
        if (account.isEmpty() || record.isEmpty() || !record.get().consumed
                || record.get().tokenHash == null || record.get().tokenExpiry == null
                || !record.get().tokenExpiry.isAfter(Instant.now())
                || !MessageDigest.isEqual(
                    hash(account.get(), "password-reset-grant", request.resetToken()).getBytes(StandardCharsets.US_ASCII),
                    record.get().tokenHash.getBytes(StandardCharsets.US_ASCII)))
            throw new InvalidGrant();
        User user = account.get();
        if (passwords.matches(request.newPassword(), user.getPasswordHash()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New password must be different");

        user.changePasswordHash(passwords.encode(request.newPassword()));
        // For legacy accounts, successful email possession also verifies the email.
        if (user.getEmailVerifiedAt() == null) user.verifyEmail();
        users.flush();
        sessions.revokeAllForUser(user.getId(), Instant.now());
        // Keep the row so a successful reset cannot bypass the hourly send limit.
        jdbc.sql("update password_reset_codes set reset_token_hash=null,reset_token_expires_at=null where email=:email")
            .param("email", email).update();
    }

    public static final class InvalidGrant extends ResponseStatusException {
        public InvalidGrant() { super(HttpStatus.BAD_REQUEST, "Invalid or expired password reset token"); }
    }

    public static final class InvalidCode extends ResponseStatusException {
        public InvalidCode() { super(HttpStatus.BAD_REQUEST, "Invalid or expired password reset code"); }
    }
}
