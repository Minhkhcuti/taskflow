# Attachments & File Management

## Giao diện

- Trong chi tiết công việc, mục Tệp đính kèm hỗ trợ chọn/kéo thả tối đa 5 tệp mỗi lượt, xem dung lượng, người tải lên, tải xuống, xem trước JPG/PNG, xóa có xác nhận. Tệp lưu ngay, độc lập với nút Sửa công việc.
- Trong dự án, tab Tệp có tổng số tệp và tổng dung lượng, tìm theo tên tệp hoặc công việc, phân trang 30 tệp, tải xuống và mở công việc chứa tệp.
- Tài khoản cá nhân: chọn ảnh JPG/PNG, xem trước, lưu hoặc xóa. Backend cắt ảnh vuông ở giữa và chuẩn hóa sang JPEG 256×256, bỏ metadata. Avatar hiển thị tại sidebar, hồ sơ và danh sách thành viên/thẻ công việc có metadata avatar. Thành viên cùng workspace được xem ảnh.
- Phong cách glass sử dụng token hiện tại, không thêm blur trên danh sách. Ảnh chỉ tải khi có revision, cache ngắn và giải phóng object URL.

## API / Database

Flyway V7 tạo `task_attachments`, `user_avatars`, cột `users.avatar_revision` và trigger dọn file khi soft-delete công việc. Không sửa migration cũ. Dữ liệu nhị phân dùng BYTEA PostgreSQL; danh sách chỉ trả metadata, không trả nội dung. Không có đường dẫn công khai hoặc file tĩnh.

| Phương thức | Đường dẫn (sau /api/v1) |
|---|---|
| GET | /projects/{projectId}/files?q=&page=0&size=30 |
| GET, POST multipart | /tasks/{taskId}/attachments |
| GET | /tasks/{taskId}/attachments/{id}/download |
| DELETE | /tasks/{taskId}/attachments/{id} |
| PUT multipart, DELETE | /users/me/avatar |
| GET | /users/{id}/avatar |

Multipart field: `file`. JWT bearer và cơ chế refresh hiện có được tái sử dụng. Quyền đọc dựa trên TaskAccess/ProjectAccess khi mỗi request chạy; upload/xóa chỉ cho người có quyền sửa công việc, dự án/không gian lưu trữ chỉ đọc. Xóa file không thay đổi task version. Trigger cập nhật revision dự án để client collaboration đang mở tự cập nhật danh sách tệp. Metadata được giao dịch cùng nội dung; xóa file hoặc task giải phóng dung lượng logic ngay. Avatar người khác cập nhật khi tải lại metadata thành viên (không phát thông báo riêng).

Giới hạn: 10 MiB/tệp; 20 tệp và 50 MiB/công việc; 250 MiB/workspace; avatar nguồn 2 MiB. File ảnh tối đa 4096 mỗi chiều và 12 triệu pixel. Workspace lock hiện có tuần tự hóa kiểm tra quota với upload/xóa. Kiểm tra extension, nội dung ảnh, PDF header, UTF-8 văn bản, cấu trúc ZIP Office/giới hạn giải nén; không cho SVG, HTML, executable, archive tùy ý, Office có VBA. Download bắt buộc dạng attachment, octet-stream, no-store. Chỉ JPG/PNG preview trong img; Office/PDF tải xuống. Đây không phải hệ thống quét mã độc: file tài liệu vẫn có thể chứa liên kết hoặc nội dung nguy hiểm. Không mở tài liệu không tin cậy; production cần thêm malware scanning và quota cấp hệ thống. Không triển khai object storage/CDN trong sprint này. Dữ liệu đã tải xuống máy người dùng không thể thu hồi.

## Chạy và kiểm tra

Sao lưu DB dev trước khi khởi động để Flyway áp dụng V7. Không chạy SQL thủ công và không đổi V1–V6. Backend vẫn dùng script start-gmail-dev.ps1, frontend `npm run build`, `npm run dev`. Không thêm dependency npm/Maven.

Test frontend: chạy Vite rồi `npx playwright test tests/files.spec.mjs`.
Test API: trên DB dev riêng với môi trường Mailpit như các test hiện tại, chạy `python backend/scripts/test-files.py`. Script tạo tài khoản/workspace kiểm thử, không chạy trên production.
