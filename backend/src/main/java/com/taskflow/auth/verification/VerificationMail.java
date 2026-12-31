package com.taskflow.auth.verification;

import jakarta.mail.MessagingException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import java.io.UnsupportedEncodingException;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class VerificationMail {
    private final String mode, apiKey, from, gmailUsername;
    private final RestClient client;
    private final JavaMailSender smtp;

    public VerificationMail(@Value("${taskflow.auth.mail.mode}") String mode,
                            @Value("${taskflow.auth.mail.api-key}") String apiKey,
                            @Value("${taskflow.auth.mail.from}") String from,
                            @Value("${spring.mail.username}") String gmailUsername,
                            @Value("${spring.mail.password}") String gmailPassword,
                            JavaMailSender smtp) {
        this.mode=mode; this.apiKey=apiKey; this.from=from;
        this.gmailUsername=gmailUsername; this.smtp=smtp;
        if (!List.of("disabled","brevo","mailpit","gmail").contains(mode)) {
            throw new IllegalArgumentException("Unknown AUTH_MAIL_MODE");
        }
        if (mode.equals("brevo") && (apiKey.isBlank() || from.isBlank())) {
            throw new IllegalArgumentException("Brevo requires BREVO_API_KEY and AUTH_MAIL_FROM");
        }
        if (mode.equals("gmail") && (gmailUsername.isBlank() || gmailPassword.isBlank())) {
            throw new IllegalArgumentException("Gmail requires GMAIL_USERNAME and GMAIL_APP_PASSWORD");
        }
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(10));
        client=RestClient.builder().requestFactory(factory).build();
    }

    public boolean enabled() { return !mode.equals("disabled"); }

    public void send(String email, String code) {
        deliver(email, VerificationEmailContent.SUBJECT,
                VerificationEmailContent.text(code), VerificationEmailContent.html(code));
    }

    public void sendPasswordReset(String email, String code) {
        deliver(email, "TaskFlow | Mã đặt lại mật khẩu",
                VerificationEmailContent.resetText(code), VerificationEmailContent.resetHtml(code));
    }

    private void deliver(String email, String subject, String body, String html) {
        if (!enabled()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Email verification is not configured");
        try {
            switch (mode) {
                case "gmail" -> sendGmail(email,subject,body,html);
                case "brevo" -> client.post().uri("https://api.brevo.com/v3/smtp/email")
                    .header("api-key",apiKey).contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                    .body(Map.of("sender",Map.of("name","TaskFlow","email",from),"to",List.of(Map.of("email",email)),
                        "subject",subject,"htmlContent",html)).retrieve().toBodilessEntity();
                case "mailpit" -> client.post().uri("http://127.0.0.1:8025/api/v1/send")
                    .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                    .body(Map.of("From",Map.of("Email","taskflow@example.com","Name","TaskFlow"),
                        "To",List.of(Map.of("Email",email)),"Subject",subject,"Text",body,"HTML",html))
                    .retrieve().toBodilessEntity();
                default -> throw new IllegalStateException("Email provider not available");
            }
        } catch (MessagingException | UnsupportedEncodingException | RuntimeException e) {
            // Never expose SMTP responses, API keys, credentials or OTPs to logs/clients.
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Could not send verification email");
        }
    }

    private void sendGmail(String email,String subject,String text,String html)
            throws MessagingException, UnsupportedEncodingException {
        var message=smtp.createMimeMessage();
        var helper=new MimeMessageHelper(message,true,StandardCharsets.UTF_8.name());
        helper.setFrom(gmailUsername,"TaskFlow");
        helper.setTo(email);
        helper.setSubject(subject);
        helper.setText(text,html);
        smtp.send(message);
    }
}
