package com.taskflow.auth.verification;

import com.taskflow.auth.security.RefreshTokens;
import com.taskflow.auth.service.SessionService;
import com.taskflow.user.entity.User;
import com.taskflow.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.Locale;

@Service
public class GoogleIdentityService {
    private final String clientId;
    private final JwtDecoder decoder;
    private final JdbcClient jdbc;
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final SessionService sessions;
    public GoogleIdentityService(@Value("${taskflow.auth.google-client-id}") String clientId,
            JdbcClient jdbc, UserRepository users, PasswordEncoder passwords, SessionService sessions) {
        this.clientId=clientId.trim(); this.jdbc=jdbc; this.users=users; this.passwords=passwords; this.sessions=sessions;
        decoder=clientId.isBlank()?null:NimbusJwtDecoder.withJwkSetUri("https://www.googleapis.com/oauth2/v3/certs").build();
    }
    public String clientId() { return clientId; }
    @Transactional
    public String challenge() {
        configured();
        jdbc.sql("delete from google_login_challenges where expires_at<=now()").update();
        String nonce=RefreshTokens.generate();
        jdbc.sql("insert into google_login_challenges(nonce_hash,expires_at) values(:hash,now()+interval '5 minutes')")
            .param("hash",AuthRateLimit.digest(nonce)).update();
        return nonce;
    }
    private void configured() {
        if(decoder==null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Google sign-in is not configured");
    }
    @Transactional
    public SessionService.Result login(String credential,String nonce,String password) {
        configured();
        if(!RefreshTokens.validFormat(nonce)) throw invalid();
        Jwt token;
        try { token=decoder.decode(credential); }
        catch(JwtException|IllegalArgumentException e) { throw invalid(); }
        String issuer=token.getClaimAsString("iss"), subject=token.getSubject(), rawEmail=token.getClaimAsString("email");
        String azp=token.getClaimAsString("azp");
        if(!("https://accounts.google.com".equals(issuer)||"accounts.google.com".equals(issuer))
            || token.getExpiresAt()==null || !token.getExpiresAt().isAfter(Instant.now())
            || token.getAudience()==null || !token.getAudience().contains(clientId)
            || (azp!=null&&!clientId.equals(azp)) || !nonce.equals(token.getClaimAsString("nonce"))
            || !Boolean.TRUE.equals(token.getClaimAsBoolean("email_verified"))
            || subject==null || subject.isBlank() || subject.length()>255 || rawEmail==null) throw invalid();
        String email=rawEmail.strip().toLowerCase(Locale.ROOT);
        String hosted=token.getClaimAsString("hd");
        if(email.length()>254 || !email.contains("@") || (!email.endsWith("@gmail.com")&&(hosted==null||hosted.isBlank())))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Use a Gmail or Google Workspace account");
        // Consume on successful authentication, rollback on explicit password-confirmation error.
        int consumed=jdbc.sql("delete from google_login_challenges where nonce_hash=:hash and expires_at>now()")
            .param("hash",AuthRateLimit.digest(nonce)).update();
        if(consumed!=1) throw invalid();
        jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:email,318))").param("email",email)
            .query((rs,i)->1).single();
        var linked=users.findGoogleForUpdate(subject);
        if(linked.isPresent()) {
            if(!linked.get().isEnabled()) throw invalid();
            return sessions.openSession(linked.get().getId());
        }
        var existing=users.findByEmailForUpdate(email);
        if(existing.isPresent()) {
            User u=existing.get();
            if(!u.isEnabled() || u.getGoogleSubject()!=null) throw invalid();
            if(password==null || password.isBlank()) throw new ResponseStatusException(HttpStatus.CONFLICT,"Confirm existing TaskFlow password to link Google");
            if(!passwords.matches(password,u.getPasswordHash())) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Incorrect linking password");
            u.linkGoogle(subject); u.verifyEmail();
            users.saveAndFlush(u);
            return sessions.openSession(u.getId());
        }
        String name=token.getClaimAsString("name");
        if(name==null||name.strip().length()<2) name="Google User";
        name=name.strip();
        if(name.length()>100) name=name.substring(0,100);
        // No usable local password is created for a federated-only account.
        User u=new User(email,name,passwords.encode(RefreshTokens.generate()));
        u.linkGoogle(subject); u.verifyEmail();
        users.saveAndFlush(u);
        return sessions.openSession(u.getId());
    }
    private static ResponseStatusException invalid() { return new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Invalid Google credential or challenge"); }
}
