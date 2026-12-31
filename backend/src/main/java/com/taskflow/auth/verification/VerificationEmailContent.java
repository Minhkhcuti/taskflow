package com.taskflow.auth.verification;

/** Shared, self-contained UTF-8 transactional email; never loads tracking pixels. */
final class VerificationEmailContent {
    private VerificationEmailContent() {}

    static final String SUBJECT = "TaskFlow | Mã xác thực đăng ký";

    static String text(String code) {
        validate(code);
        return """
            TaskFlow — Xác thực email

            Mã xác thực TaskFlow của bạn: %s

            Nhập mã vào màn hình đăng ký để hoàn tất tạo tài khoản.
            Mã có hiệu lực trong 10 phút và chỉ được sử dụng một lần.

            Không chia sẻ mã với bất kỳ ai. Nếu không yêu cầu đăng ký,
            bạn có thể bỏ qua email này.

            Đội ngũ TaskFlow
            """.formatted(code);
    }

    static String html(String code) {
        validate(code);
        return """
            <!doctype html>
            <html lang="vi">
            <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Xác thực email | TaskFlow</title></head>
            <body style="margin:0;padding:0;background:#edf2f7;font-family:Arial,Helvetica,sans-serif;color:#152238">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#edf2f7">
                <tr><td align="center" style="padding:28px 12px">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                    style="max-width:520px;background:#ffffff;border:1px solid #dce3ed;border-radius:16px;overflow:hidden">
                    <tr><td style="padding:24px 28px;background:#152238;color:#ffffff">
                      <span style="font-size:22px;font-weight:bold;letter-spacing:-.5px">TaskFlow</span>
                    </td></tr>
                    <tr><td style="padding:30px 28px 24px">
                      <h1 style="font-size:24px;line-height:1.3;margin:0 0 14px">Xác thực địa chỉ email</h1>
                      <p style="font-size:15px;line-height:1.65;color:#4a5870;margin:0 0 24px">
                        Chào bạn! Nhập mã bên dưới vào trang đăng ký TaskFlow để hoàn tất tạo tài khoản.
                      </p>
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr><td align="center" style="background:#eef6ff;border:1px solid #cfdef0;border-radius:12px;padding:22px 8px">
                          <p style="font-size:12px;font-weight:bold;color:#3f5875;margin:0 0 12px">MÃ XÁC THỰC CỦA BẠN</p>
                          <div style="font-size:32px;font-weight:bold;font-family:Consolas,monospace;letter-spacing:5px;color:#183451">__OTP__</div>
                        </td></tr>
                      </table>
                      <p style="font-size:14px;line-height:1.6;color:#425267;margin:20px 0">
                        Mã có hiệu lực trong <strong>10 phút</strong> và chỉ được sử dụng một lần.
                      </p>
                      <p style="font-size:13px;line-height:1.65;color:#526077;background:#f5f7fa;border-left:3px solid #23744c;padding:12px;margin:0">
                        Không chia sẻ mã với bất kỳ ai. Nếu bạn không yêu cầu đăng ký, hãy bỏ qua email này.
                      </p>
                    </td></tr>
                    <tr><td style="border-top:1px solid #e5eaf1;padding:20px 28px;font-size:12px;line-height:1.6;color:#667589">
                      Đội ngũ TaskFlow<br>Đây là email tự động, vui lòng không trả lời.
                    </td></tr>
                  </table>
                </td></tr>
              </table>
            </body></html>
            """.replace("__OTP__", code);
    }

    static String resetText(String code) {
        validate(code);
        return """
            TaskFlow — Đặt lại mật khẩu

            Mã đặt lại mật khẩu của bạn: %s

            Nhập mã này trên màn hình khôi phục mật khẩu TaskFlow.
            Mã có hiệu lực trong 10 phút và chỉ sử dụng một lần.
            Sau khi đổi mật khẩu, tất cả phiên đăng nhập cũ sẽ hết hiệu lực.

            Không chia sẻ mã. Nếu bạn không yêu cầu đặt lại mật khẩu,
            hãy bỏ qua email này. Mật khẩu hiện tại của bạn chưa bị thay đổi.

            Đội ngũ TaskFlow
            """.formatted(code);
    }

    static String resetHtml(String code) {
        return html(code)
            .replace("Xác thực email | TaskFlow", "Đặt lại mật khẩu | TaskFlow")
            .replace("Xác thực địa chỉ email", "Đặt lại mật khẩu")
            .replace("Chào bạn! Nhập mã bên dưới vào trang đăng ký TaskFlow để hoàn tất tạo tài khoản.",
                "Chào bạn! Nhập mã bên dưới vào màn hình khôi phục mật khẩu TaskFlow. Sau khi đổi mật khẩu, tất cả phiên đăng nhập cũ sẽ hết hiệu lực.")
            .replace("MÃ XÁC THỰC CỦA BẠN", "MÃ ĐẶT LẠI MẬT KHẨU")
            .replace("Nếu bạn không yêu cầu đăng ký, hãy bỏ qua email này.",
                "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này. Mật khẩu hiện tại của bạn chưa bị thay đổi.");
    }

    private static void validate(String code) {
        if (code == null || !code.matches("[0-9]{6}")) {
            throw new IllegalArgumentException("Invalid verification code format");
        }
    }
}
