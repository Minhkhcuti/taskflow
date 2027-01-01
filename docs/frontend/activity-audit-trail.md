# Activity & Audit Trail

## Giao diện

- Sidebar **Hoạt động**: nhật ký workspace, chỉ hiển thị phạm vi mà tài khoản hiện có quyền xem.
- Trong dự án chọn tab **Hoạt động**: công việc, thành viên, bình luận, file đính kèm, thay đổi dự án.
- Trong chi tiết công việc mở **Lịch sử hoạt động** để xem chính công việc đó (tải khi mở).
- Timeline theo ngày Việt Nam (Asia/Ho_Chi_Minh, UTC+7), hiển thị người thực hiện, hành động, giá trị trước/sau, thời điểm và liên kết tới dự án/công việc. Công việc đã xóa có nhãn thay vì liên kết mở.
- Lọc loại hoạt động, tìm người/công việc/tệp/giá trị, khoảng ngày Việt Nam ở workspace/project; cursor 30 hàng (task 15 hàng). Có nút xem cũ hơn, quay về mới nhất và làm mới.
- Dùng token Liquid Glass hiện có, không thêm backdrop-filter lên từng hàng; reuse Collaboration invalidation cho các đường dẫn workspaces/projects/tasks.

## Dữ liệu & API

Flyway `V8__activity_audit_trail.sql` tạo bảng `activity_events`, index theo workspace/project/task và trigger trên workspaces, workspace_members, workspace_invitations, projects, project_members, tasks, comments, task_attachments.

Các event được tạo cùng giao dịch nghiệp vụ. Timestamp lưu dưới dạng TIMESTAMPTZ, API tiếp tục trả Instant (UTC); chỉ giao diện, phân nhóm và khoảng lọc ngày dùng múi giờ Việt Nam. Không cộng 7 giờ vào dữ liệu đã lưu. Actor là ID từ JWT do ứng dụng gán bằng PostgreSQL transaction-local setting sau xác thực và kiểm tra phạm vi (workspace creation/invitation decision có luồng riêng). Không lấy actor từ request body. Khi transaction rollback, log cũng rollback. Không ghi thay đổi version/updated_at, không ghi các dịch chuyển thẻ lân cận do reindex; board ghi riêng thao tác sắp xếp thẻ được kéo khi đổi vị trí trong cùng cột. Thay đổi nhiều thuộc tính tạo nhiều dòng độc lập. Thay đổi do dọn thành viên/assignment thuộc cùng transaction và actor. Xóa task chỉ ghi sự kiện task, không nhân bản hàng log file cleanup.

| API | Phạm vi |
|---|---|
| GET /api/v1/workspaces/{id}/activity | OWNER/ADMIN xem toàn workspace; MEMBER chỉ dự án mình hiện được tham gia |
| GET /api/v1/projects/{id}/activity | ProjectAccess hiện tại |
| GET /api/v1/tasks/{id}/activity | TaskAccess hiện tại (task chưa bị xóa) |

Query params: `category` (TASK, COMMENT, FILE, MEMBER, PROJECT, WORKSPACE, INVITATION); `q` (tối đa 180 ký tự); `from`, `to` (ISO date theo Asia/Ho_Chi_Minh, inclusive); `size` (1..50); `beforeId` (positive cursor). Response `{items,nextBeforeId}`, no-store. Scope access và dữ liệu được đọc chung transaction REPEATABLE_READ. Thành viên bị gỡ hoặc bị hạ quyền không được đọc log cũ ngoài phạm vi mới. Tên người thực hiện/giá trị thay đổi là snapshot; tên project và task dùng label hiện tại từ bảng nghiệp vụ. Log task đã xóa vẫn xem được ở project/workspace nếu còn quyền project.

## Giới hạn và bảo mật

- Chỉ ghi dữ liệu từ thời điểm V8 được áp dụng; không dựng lịch sử giả từ dữ liệu cũ.
- Ghi tên/tiêu đề, trạng thái, ưu tiên, ngày, người được giao, vai trò, tên file và sự kiện; không lưu email, password/hash, token, OTP, nội dung mô tả/bình luận hay binary file.
- Audit quản trị hệ thống hiện có (`admin_audit_logs`) được giữ nguyên. Không bổ sung log đăng nhập hoặc hồ sơ cá nhân vào business feed.
- Không có API sửa/xóa nhật ký. Đây là business audit trail, không phải kho log chống giả mạo tuyệt đối: quản trị viên DB có quyền sửa, SQL ngoài ứng dụng không có audit actor không được ghi. Không có export/retention tự động; production nên tách quyền DB, backup và xác định chính sách lưu trữ.
- Không thêm dependency hoặc thay đổi V1–V7, không thay đổi phân quyền hiện có.

## Kiểm thử

Khởi động backend như cũ để Flyway tự chạy V8. Frontend `npm run build`, `npm run dev`.
Chạy `npx playwright test tests/activity.spec.mjs` với Vite; API integration script `python backend/scripts/test-activity.py` chỉ dùng DB dev riêng với Mailpit local (tạo tài khoản và dữ liệu thử).
