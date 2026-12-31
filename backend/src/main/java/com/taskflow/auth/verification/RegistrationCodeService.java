package com.taskflow.auth.verification;

import com.taskflow.user.repository.UserRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;

@Service
public class RegistrationCodeService {
    private final JdbcClient jdbc;
    private final UserRepository users;
    private final VerificationMail mail;
    private final SecretKey key;
    private final SecureRandom random = new SecureRandom();

    public RegistrationCodeService(JdbcClient jdbc, UserRepository users, VerificationMail mail, SecretKey key) {
        this.jdbc=jdbc; this.users=users; this.mail=mail; this.key=key;
    }
    private record Row(String hash, Instant expiry, Instant sent, int attempts, Instant start, int count) {}
    private java.util.Optional<Row> row(String email) {
        return jdbc.sql("select * from registration_codes where email=:email for update").param("email",email)
            .query((rs,i)->new Row(rs.getString("code_hash"),rs.getTimestamp("expires_at").toInstant(),
                rs.getTimestamp("sent_at").toInstant(),rs.getInt("attempts"),
                rs.getTimestamp("window_start").toInstant(),rs.getInt("send_count"))).optional();
    }
    private String hash(String email,String code) {
        try {
            Mac mac=Mac.getInstance("HmacSHA256"); mac.init(key);
            return HexFormat.of().formatHex(mac.doFinal(("register-otp:"+email+":"+code).getBytes(StandardCharsets.UTF_8)));
        } catch(Exception e) { throw new IllegalStateException(e); }
    }
    @Transactional
    public void send(String email) {
        if (!mail.enabled()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Email verification is not configured");
        // Serialize even first requests for an email.
        jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:email, 318))").param("email",email).query((rs,i)->1).single();
        jdbc.sql("delete from registration_codes where expires_at<now()-interval '1 day'").update();
        var prev=row(email);
        Instant now=Instant.now();
        if (prev.isPresent() && prev.get().sent.plusSeconds(60).isAfter(now))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Wait before requesting another code");
        boolean sameWindow=prev.isPresent() && prev.get().start.plusSeconds(3600).isAfter(now);
        if (sameWindow && prev.get().count>=5)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Too many verification emails");
        // Generic response for existing accounts; no OTP sent and no account enumeration.
        String code=String.format(Locale.ROOT,"%06d",random.nextInt(1_000_000));
        jdbc.sql("""
            insert into registration_codes(email,code_hash,expires_at,sent_at,attempts,window_start,send_count)
            values(:email,:hash,:expiry,:now,0,:start,:count)
            on conflict(email) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at,
              sent_at=excluded.sent_at,attempts=0,window_start=excluded.window_start,send_count=excluded.send_count
            """).param("email",email).param("hash",hash(email,code))
            .param("expiry",java.sql.Timestamp.from(now.plusSeconds(600))).param("now",java.sql.Timestamp.from(now))
            .param("start",java.sql.Timestamp.from(sameWindow?prev.get().start:now))
            .param("count",sameWindow?prev.get().count+1:1).update();
        if (!users.existsByEmail(email)) mail.send(email,code);
    }
    // Called in the same transaction as registration; invalid attempts MUST be committed.
    public void consume(String email,String code) {
        var r=row(email);
        if (r.isEmpty() || !r.get().expiry.isAfter(Instant.now()) || r.get().attempts>=5) throw new InvalidCode();
        if (!MessageDigest.isEqual(hash(email,code).getBytes(StandardCharsets.US_ASCII),r.get().hash.getBytes(StandardCharsets.US_ASCII))) {
            jdbc.sql("update registration_codes set attempts=attempts+1 where email=:email").param("email",email).update();
            throw new InvalidCode();
        }
        jdbc.sql("delete from registration_codes where email=:email").param("email",email).update();
    }
    public static class InvalidCode extends ResponseStatusException {
        public InvalidCode() { super(HttpStatus.BAD_REQUEST,"Invalid or expired verification code"); }
    }
}
