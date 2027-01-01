# Triển khai TaskFlow trên Render

Đây là cấu hình cho môi trường mới với PostgreSQL riêng. Không nhập dữ liệu, mật khẩu, tài khoản admin hoặc khóa từ máy dev. Xem lại gói, thời hạn lưu dữ liệu và chi phí trước khi tạo dịch vụ. Bản này chọn gói free để thử nghiệm. Với dữ liệu quan trọng, cần database bền vững và sao lưu được kiểm tra định kỳ.

1. Đẩy toàn bộ dự án đã có V1–V20 cùng patch lên GitHub. Không chỉ đẩy riêng thư mục deploy. Đảm bảo không có tệp .env, mật khẩu hoặc dump trong commit.
2. Trong Render, chọn New → Blueprint và kết nối repo cùng nhánh chứa render.yaml. Không tạo thêm database nếu đã có production database. Với DB riêng, thay các tham chiếu fromDatabase bằng biến bí mật DB_URL (JDBC PostgreSQL), DB_USERNAME, DB_PASSWORD và sao lưu trước khi chạy Flyway.
3. Tạo JWT_SECRET mới trên máy cá nhân bằng PowerShell bên dưới. Dán thẳng vào biến bí mật của dịch vụ, không gửi qua chat. Dùng GOOGLE_CLIENT_ID của OAuth Web application. Kiểm tra URL HTTPS do Render cấp rồi thêm vào Authorized JavaScript origins trên Google Cloud.
4. AUTH_ORIGIN mặc định lấy RENDER_EXTERNAL_URL. Khi đổi tên miền, đặt AUTH_ORIGIN bằng origin HTTPS chính xác không có dấu / cuối. Giữ cookie Secure. Với môi trường chưa có Google hoặc email, người dùng mới sẽ chưa đăng nhập được.
5. Email OTP ban đầu tắt. Nếu hosting cho phép kết nối SMTP 587, đặt AUTH_MAIL_MODE=gmail, GMAIL_USERNAME và GMAIL_APP_PASSWORD trong Environment. Nếu cần gửi qua HTTPS, mã nguồn cũng hỗ trợ AUTH_MAIL_MODE=brevo, BREVO_API_KEY, AUTH_MAIL_FROM với người gửi đã xác minh. Triển khai lại sau thay đổi.
6. Kiểm tra /api/v1/health, /api/v1/auth/options, đăng nhập, tải lại trang, mở Word trong tab mới, lưu tài liệu và kiểm tra bằng tài khoản thứ hai. Dùng backend/scripts/bootstrap-first-admin.sql cho tài khoản chính chủ nếu cần admin. Không commit email riêng vào script.
7. Auto deploy đang tắt. Chủ động deploy commit đã kiểm tra. Khi rollback, kiểm tra tương thích schema trước khi đổi image.

```powershell
$bytes = New-Object byte[] 48
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
[Convert]::ToBase64String($bytes) | Set-Clipboard
```

Docker chạy Caddy và Spring Boot cùng container. Caddy nhận HTTP sau proxy TLS của hosting, chuyển /api/* vào cổng nội bộ 8091 và trả index.html cho URL React. Khi tự host cần reverse proxy HTTPS bên ngoài. Không mở cổng 8091 công khai.
