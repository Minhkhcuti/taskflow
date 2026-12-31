# TaskFlow — quản trị hệ thống

## Phạm vi

System Admin là quyền toàn ứng dụng, độc lập với OWNER/ADMIN/MEMBER của
workspace hoặc quyền thành viên dự án. Đăng ký công khai luôn tạo USER.
Admin không tự động trở thành thành viên của workspace hay dự án.

- Tổng quan tài khoản, workspace, dự án, task, phiên đăng nhập.
- Danh sách tài khoản: tìm kiếm, lọc, phân trang, chi tiết, khóa/mở khóa,
  cấp/gỡ quyền hệ thống, thu hồi phiên đăng nhập.
- Danh sách workspace và dự án: chỉ metadata và số lượng, không đọc
  nội dung task/bình luận riêng tư, không thay đổi quyền membership.
- Nhật ký các thay đổi quản trị và lý do.
- Kiểm tra API, PostgreSQL và phiên bản migration; không phải giám sát CPU/RAM.

Không xóa tài khoản hoặc dữ liệu công việc; không gửi password hash, token
hoặc cấu hình nội bộ trong API admin. Không nhập bí mật vào lý do thao tác.

## Cài đặt và tạo admin đầu tiên

1. Áp dụng patch từ gốc repo đã có backend MVP và React Workbench,
   rồi chạy backend như trước. Flyway tự áp dụng V2 (không sửa V1).
2. Trong DBeaver kết nối đúng database `taskflow_dev`, kiểm tra:
   `SELECT current_database();` và
   `SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank;`.
3. Đăng ký một tài khoản do bạn sở hữu nếu chưa có.
4. Mở `backend/scripts/bootstrap-first-admin.sql` trong DBeaver,
   thay `REPLACE_WITH_YOUR_EMAIL` bằng email tài khoản đã đăng ký.
   Chạy **toàn bộ script** (Alt+X theo keymap mặc định). Cần quyền cập nhật schema.
   Script chỉ cấp admin đầu tiên nếu chưa có admin nào và ghi một audit log.
   Không chạy lại để cấp thêm admin: dùng chức năng quản lý tài khoản.
5. Đăng xuất và đăng nhập lại bằng mật khẩu cũ. Mở
   http://localhost:5173/admin hoặc chọn Quản trị hệ thống trong sidebar.
6. Tạo một tài khoản thử riêng để kiểm tra khóa/mở khóa, phân quyền và audit.

## Schema

`users.system_role` (USER/ADMIN), `users.enabled` (boolean).
Người dùng cũ mặc định USER và enabled. Bảng `admin_audit_logs`
ghi actor, target, action, previous/new value, lý do và thời gian.
Bootstrap có actor NULL vì do người vận hành DB thực hiện.

Không chỉnh sửa migration đã chạy; backup DB thật trước khi cập nhật.
V2 chỉ dành cho baseline Flyway V1. Nếu V2 khác đã tồn tại, dừng và đối chiếu.

## API

Tất cả route sau có prefix `/api/v1/admin`, yêu cầu access token của
tài khoản ADMIN đang hoạt động. Access token vẫn phải gắn với session hợp lệ.

| Method | Route | Chức năng |
| --- | --- | --- |
| GET | /overview | Các số liệu tổng hợp |
| GET | /users | Danh sách tài khoản |
| GET | /workspaces | Metadata workspace |
| GET | /projects | Metadata dự án |
| GET | /audit | Lịch sử thao tác |
| GET | /health | Kiểm tra API/DB/Flyway |
| POST | /users/{id}/actions | Thao tác tài khoản |

Các danh sách hỗ trợ q, page (từ 0), size (tối đa 100);
users/workspaces/projects hỗ trợ filter. Actions nhận JSON, ví dụ
`{"action":"LOCK","reason":"Tài khoản thử nghiệm"}`. Các action gồm
LOCK, UNLOCK, PROMOTE, DEMOTE, REVOKE. Thành công trả 204.

Thay đổi quyền/trạng thái/thu hồi session được thực hiện trong cùng
transaction với audit, có advisory lock để tuần tự hóa các thay đổi quản trị.
Admin không thể thực hiện các action này lên chính mình. Tài khoản khóa
không thể login, refresh hoặc dùng JWT đã cấp. Mở khóa yêu cầu đăng nhập mới.

## Kiểm thử trên database development

- Backend: từ thư mục backend chạy `python scripts/test-admin.py`
  (cần Python 3, backend đang chạy, nhập tài khoản admin khi được hỏi).
- Frontend: từ frontend chạy `npm ci`, `npm run build`.
- E2E: chạy frontend và backend, cài Chromium với `npx playwright install chromium`.
  Cấp biến môi trường TASKFLOW_ADMIN_TEST_EMAIL và
  TASKFLOW_ADMIN_TEST_PASSWORD từ tài khoản System Admin thử nghiệm.
  Chạy `npm run test:e2e -- tests/admin.spec.mjs`, sau đó xóa biến credentials.
- Các test tạo tài khoản thử và audit log thật. Không chạy trên DB production.
