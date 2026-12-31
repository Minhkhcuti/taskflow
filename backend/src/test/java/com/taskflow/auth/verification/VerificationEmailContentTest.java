package com.taskflow.auth.verification;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class VerificationEmailContentTest {
    @Test
    void rendersSameCodeInBothAlternatives() {
        String code = "042817";
        String plain = VerificationEmailContent.text(code);
        String html = VerificationEmailContent.html(code);
        assertAll(
            () -> assertTrue(plain.contains(code)),
            () -> assertTrue(html.contains(code)),
            () -> assertTrue(plain.contains("10 phút")),
            () -> assertTrue(html.contains("10 phút")),
            () -> assertFalse(html.contains("__OTP__")),
            () -> assertFalse(html.contains("<script")),
            () -> assertFalse(html.contains("https://"))
        );
    }

    @Test
    void rejectsUnexpectedDataInsteadOfInjectingHtml() {
        assertThrows(IllegalArgumentException.class, () -> VerificationEmailContent.html("<img>"));
        assertThrows(IllegalArgumentException.class, () -> VerificationEmailContent.text("12345"));
        assertThrows(IllegalArgumentException.class, () -> VerificationEmailContent.text(null));
    }
}
