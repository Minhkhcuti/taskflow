# TaskFlow

Nền tảng quản lý dự án và cộng tác nhóm full-stack (React + TypeScript + Vite và Spring Boot 4 + Java 21 + PostgreSQL + Flyway).

## Tính năng đã hoàn thiện

- **Xác thực & bảo mật**: Đăng nhập/đăng ký bằng email + OTP, khôi phục mật khẩu, Google Sign-In, JWT access token + HttpOnly refresh cookie, chống CSRF, phân quyền System Admin / Workspace Owner / Admin / Member.
- **Không gian & dự án**: Đa workspace, lời mời thành viên, phân quyền theo dự án, lưu trữ/khôi phục workspace & dự án, mẫu dự án (project templates), trường tùy chỉnh (custom fields).
- **Quản lý công việc**: Bảng Kanban kéo thả (`@dnd-kit`), Danh sách lọc/sắp xếp, Lịch (ngày/tuần/tháng), Timeline, Gantt có phụ thuộc & cột mốc, nhãn (labels), việc con (subtasks), bình luận, tìm kiếm nhanh toàn cục (`Ctrl/⌘ K`).
- **Tài liệu & tệp**: Soạn thảo cộng tác trực tiếp (Yjs + ProseMirror) kèm lịch sử phiên bản & con trỏ đồng đội, xuất HTML/Word/PDF, đính kèm tệp và xem trước PDF, ảnh, TXT/CSV, DOCX, XLSX, PPTX.
- **Tự động hóa & vận hành**: Quy tắc tự động hóa (triggers/conditions/actions), công việc định kỳ (recurring tasks), theo dõi thời gian & Timesheet, thùng rác khôi phục 30 ngày, nhật ký hoạt động (audit trail), thông báo & đồng bộ trực tiếp (long-poll), báo cáo phân tích & xuất CSV/XLSX/ZIP sao lưu.
- **Quản trị hệ thống (`/admin`)**: Thống kê tổng quan, biểu đồ tăng trưởng, quản lý tài khoản/khóa/phân quyền/thu hồi phiên, nhật ký quản trị, kiểm tra sức khỏe hệ thống và xuất dữ liệu.

## Công nghệ sử dụng

### Frontend (`frontend/`)
- React 19, TypeScript 5.8, Vite 7, React Router 7
- TanStack Query 5, `@dnd-kit/core`, `lucide-react`
- Yjs + ProseMirror (tài liệu cộng tác), `docx-preview` / `jszip` / `fflate` (xem trước Office)
- CSS thuần tùy biến theo hệ thống thiết kế glassmorphism sáng/tối (`@fontsource-variable/inter`)
- Playwright cho kiểm thử E2E

### Backend (`backend/`)
- Java 21, Spring Boot 4.2, Spring Web MVC, Spring Security (OAuth2 Resource Server + Argon2)
- Spring Data JPA, PostgreSQL, Flyway (migrations `V1`–`V20`)
- Spring Mail (Gmail SMTP / Brevo HTTPS API cho OTP)

### Triển khai
- Docker multi-stage build: build frontend + build Spring Boot JAR + đóng gói cùng Caddy reverse proxy trong một container (`Dockerfile`, `deploy/Caddyfile`, `deploy/start.sh`).
- Blueprint sẵn cho Render (`render.yaml`).

## Chạy cục bộ

Xem hướng dẫn chi tiết cho backend và frontend tại [`frontend/README.md`](frontend/README.md).

```powershell
# Kiểm tra TypeScript & build frontend
cd frontend
npm ci
npm run check
npm run build
```

## Triển khai production

Xem hướng dẫn từng bước cho Render tại [`deploy/README.md`](deploy/README.md).

- Health check liveness: `/api/v1/health`
- Health check readiness (kiểm tra kết nối PostgreSQL): `/api/v1/health/ready`
- Biến môi trường bắt buộc: `AUTH_ORIGIN`, `JWT_SECRET`, `DB_USERNAME`, `DB_PASSWORD`, và `DB_URL` (hoặc `PGHOST`/`PGPORT`/`PGDATABASE`).
- Để người dùng mới có thể đăng ký/đăng nhập trên môi trường mới, cần cấu hình `GOOGLE_CLIENT_ID` và/hoặc `AUTH_MAIL_MODE` (`gmail` hoặc `brevo`).

## Tác giả

Nguyen The Tu
