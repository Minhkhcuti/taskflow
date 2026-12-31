package com.taskflow.auth.controller;

import com.taskflow.auth.dto.RegisterRequest;
import com.taskflow.auth.dto.ResetPasswordRequest;
import com.taskflow.auth.dto.VerifyPasswordResetRequest;
import com.taskflow.auth.dto.RegisterResponse;
import com.taskflow.auth.service.AuthService;
import com.taskflow.auth.verification.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;
    private final RegistrationCodeService codes;
    private final PasswordResetService resets;
    private final AuthRateLimit limit;
    private final VerificationMail mail;
    private final GoogleIdentityService google;
    private final String origin;

    public AuthController(AuthService authService, RegistrationCodeService codes, AuthRateLimit limit,
            VerificationMail mail, GoogleIdentityService google, PasswordResetService resets,
            @Value("${taskflow.auth.allowed-origin}") String origin) {
        this.authService=authService; this.codes=codes; this.limit=limit;
        this.mail=mail; this.google=google; this.resets=resets; this.origin=origin;
    }
    public record EmailRequest(@NotBlank @Email @Size(max=254) String email) {
        public EmailRequest { if(email!=null) email=email.strip().toLowerCase(Locale.ROOT); }
    }
    @GetMapping("/options")
    public Map<String,Object> options() {
        return Map.of("emailRegistrationEnabled",mail.enabled(),"googleClientId",google.clientId(),"passwordResetEnabled",mail.enabled());
    }
    @PostMapping("/registration-code")
    public ResponseEntity<Void> sendCode(@Valid @RequestBody EmailRequest body, HttpServletRequest req) {
        check(req);
        limit.check("otp-send",req.getRemoteAddr(),100);
        codes.send(body.email());
        return ResponseEntity.noContent().build();
    }
    @PostMapping("/register")
    public ResponseEntity<RegisterResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest req) {
        check(req);
        limit.check("register",req.getRemoteAddr(),300);
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }
    @PostMapping("/password-reset-code")
    public ResponseEntity<Void> sendResetCode(@Valid @RequestBody EmailRequest body, HttpServletRequest req) {
        check(req);
        limit.check("reset-send-ip",req.getRemoteAddr(),30);
        resets.send(body.email());
        return ResponseEntity.noContent().build();
    }
    @PostMapping("/verify-password-reset-code")
    public ResponseEntity<Map<String,String>> verifyResetCode(@Valid @RequestBody VerifyPasswordResetRequest body, HttpServletRequest req) {
        check(req);
        limit.check("reset-verify-ip",req.getRemoteAddr(),100);
        limit.check("reset-verify-email",body.email(),25);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(Map.of("resetToken",resets.verify(body)));
    }
    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest body, HttpServletRequest req) {
        check(req);
        limit.check("reset-finish-ip",req.getRemoteAddr(),100);
        limit.check("reset-finish-email",body.email(),25);
        resets.reset(body);
        return ResponseEntity.noContent().build();
    }
    private void check(HttpServletRequest req) {
        String actual=req.getHeader("Origin");
        if(!"1".equals(req.getHeader("X-TaskFlow-CSRF"))||(actual!=null&&!origin.equals(actual)))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Untrusted browser request");
    }
}
