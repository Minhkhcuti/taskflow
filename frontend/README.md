# TaskFlow Web

Giao diện React và TypeScript cho TaskFlow. Ứng dụng gọi Spring Boot qua /api/v1. Các biểu đồ, thẻ và danh sách lấy dữ liệu từ API. Cảnh núi, mặt hồ và ánh sáng được vẽ trên Canvas ngay trong trình duyệt. Font Inter đi cùng bản build.

## Chạy trên Windows

Dùng Node.js 22.12 trở lên và npm. Từ thư mục gốc taskflow, mở hai terminal PowerShell.

**Terminal 1** · Bật PostgreSQL và chạy backend của dự án.

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\backend\scripts\start-dev.ps1
~~~

Nhập tài khoản PostgreSQL và mật khẩu khi script hỏi. Giữ terminal mở đến khi có dòng Started TaskflowBackendApplication. Script chỉ đặt các biến môi trường cho tiến trình phát triển. Nếu backend đã chạy đúng cấu hình thì bỏ qua bước này.

**Terminal 2** · Cài gói lần đầu và chạy giao diện.

~~~powershell
Set-Location .\frontend
npm ci
npm run dev
~~~

Vào http://localhost:5173. Giữ nguyên tên miền localhost để khớp AUTH_ORIGIN của Spring Boot. Khi cổng 5173 đã có ứng dụng khác sử dụng, Vite sẽ dừng. Có thể thử http://localhost:5173/api/v1/health để kiểm tra kết nối qua proxy.

## Khám phá từng bước

1. Đăng ký bằng họ tên, email và mật khẩu 12–64 ký tự. Sau đăng ký, ứng dụng tự đăng nhập.
2. Tạo không gian làm việc. Tạo một dự án và một công việc trong cột Cần làm.
3. Để mời đồng đội, đăng ký tài khoản thứ hai trong cửa sổ ẩn danh. Tài khoản chủ mở Thành viên, nhập email người kia và gửi lời mời. Tài khoản thứ hai vào Lời mời và chọn Tham gia. Nếu trang đang mở sẵn, tải lại để thấy thông tin mới nhất.
4. Trong dự án, bấm biểu tượng cài đặt rồi thêm người từ không gian vào dự án. Chỉ thành viên có tên trong dự án mới có thể nhận việc.
5. Mở thẻ để giao việc, sửa, bình luận hoặc sao chép liên kết. Thành viên được sửa việc mình được giao và việc chưa giao do mình tạo. Quyền cụ thể do backend quyết định.
6. Kéo thẻ để sắp xếp hoặc đổi cột. Trên màn hình cảm ứng, nhấn giữ một lúc trước khi kéo. Cũng có thể đổi trạng thái trong thẻ. Trên máy tính, các nút lên và xuống hiện khi trỏ chuột hoặc dùng Tab. Khi đang lọc, bỏ lọc trước khi kéo để giữ đúng vị trí.
7. Thử Danh sách, Bộ lọc và Việc của tôi. Ctrl K hoặc ⌘ K mở tìm nhanh trang và dự án. Bấm biểu tượng mặt trăng để đổi giao diện.
8. Vào Tài khoản cá nhân để đổi tên hoặc đổi mật khẩu. Đổi mật khẩu sẽ thu hồi tất cả phiên. Ảnh đại diện lấy chữ cái từ tên vì API hiện tại chưa hỗ trợ tải ảnh.

## Dữ liệu demo tùy chọn

Dùng với backend phát triển tại 127.0.0.1 cổng 8080. Mở thêm một terminal trong frontend. Mỗi lần chạy sẽ tạo **5 tài khoản mới, 1 không gian, 3 dự án, 17 công việc và 1 bình luận** trong database mà backend đang kết nối. Dữ liệu được giữ lại. Script không dùng SQL, không ghi đè tài khoản cũ. Không dùng với database thật.

~~~powershell
npm run demo -- --create
~~~

Đăng nhập bằng email và mật khẩu ngẫu nhiên mà lệnh vừa in ra để mở Studio Mây. Chọn dự án **Ra mắt ứng dụng** để xem đủ năm cột. Giữ kín thông tin đăng nhập khi quay video hoặc chia sẻ màn hình.

## Kiểm tra chất lượng

~~~powershell
npm run check
npm run build
~~~

Để xem bản production cục bộ, tắt Vite dev bằng Ctrl+C sau đó dùng npm run preview. Cả hai dùng cổng 5173.

**Kiểm thử đầu cuối** dùng Playwright và tạo tài khoản, không gian, dự án, công việc mới qua API. Chỉ chạy với database phát triển riêng. Để hai server chạy, rồi mở terminal khác tại frontend.

~~~powershell
npx playwright install chromium
npm run test:e2e
~~~

Bài đầu kiểm tra đăng ký, tải lại phiên, giao việc, đổi trạng thái, bình luận, kéo thả, chế độ danh sách và xóa. Bài thứ hai dùng hai phiên trình duyệt để kiểm tra mời thành viên, phân quyền và bố cục di động. Bài thứ ba kiểm tra xung đột phiên bản khi hai tab cùng sửa một công việc.

## Tổ chức mã nguồn

| Tệp trong src | Trách nhiệm |
| --- | --- |
| main.tsx và api.ts | Khởi động, đăng nhập, HTTP, tự làm mới phiên và cache |
| model.ts | Kiểu phản hồi, trạng thái, quyền và quy tắc hiển thị |
| shell.tsx, context.ts và entity-form.tsx | Các tuyến đường và phạm vi không gian đang mở |
| overview.tsx | Dashboard, danh sách dự án, công việc cá nhân |
| project.tsx và tasks.tsx | Kanban, danh sách, chi tiết, giao việc, lịch và bình luận |
| people.tsx | Hồ sơ, bảo mật, thành viên, lời mời và cài đặt |
| scenery.tsx và các tệp CSS | Cảnh nền, lớp kính, sáng tối và bố cục responsive |

### Quy ước tích hợp

- Trình duyệt gọi /api/v1 cùng origin, Vite chuyển /api tới http://127.0.0.1:8080. Nếu backend ở cổng khác, đặt API_TARGET trong frontend/.env.local rồi khởi động lại Vite. Không đặt mật khẩu hoặc JWT_SECRET trong frontend.
- Access token ở bộ nhớ. Cookie làm mới HttpOnly do backend cấp. Khi mở ứng dụng, /auth/refresh có thể trả 401 nếu chưa đăng nhập. Khi access token hết hạn, các yêu cầu trong cùng trang chờ chung một lần refresh và thử lại tối đa một lần. Giao diện gửi X-TaskFlow-CSRF cùng cookie.
- Thống kê tổng và tiến độ có thể gồm dự án đã lưu trữ theo API dashboard. Việc đang mở thuộc các dự án hoạt động. Mốc quá hạn dùng UTC như backend. Ngày bắt đầu và ngày hạn được giữ ở dạng ngày lịch.
- Di chuyển thẻ gửi version của task, boardRevision và chỉ số đích sau khi bỏ thẻ gốc. Nếu dữ liệu đã đổi, giao diện yêu cầu tải lại và không ghi đè âm thầm. Bấm nút làm mới bảng hoặc quay lại thẻ trình duyệt sau khi dữ liệu hết thời gian cache để lấy thay đổi từ đồng đội. Ứng dụng chưa dùng WebSocket.
- Khi triển khai, phục vụ thư mục dist qua HTTPS, chuyển /api tới Spring trước quy tắc trả index.html cho các đường dẫn React, đặt AUTH_ORIGIN đúng origin và AUTH_COOKIE_SECURE=true. Bản build không kèm proxy của Vite.

## Authentication update (Google + email verification)

After applying V3, registration requires an emailed verification code. See
[Google and email configuration](../docs/authentication/google-and-email-verification.md).
Existing accounts can still sign in with their old password. The demo script
and automated registration tests now require a local Mailpit inbox.
