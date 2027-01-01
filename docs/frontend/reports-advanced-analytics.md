# Reports & Advanced Analytics

## Giao diện
- Mở **Báo cáo** từ sidebar hoặc Global Command Palette.
- Lọc dự án và chọn nhiều người phụ trách, bao gồm nhóm **Chưa giao**. Chọn/bỏ chọn cập nhật toàn bộ KPI và biểu đồ ngay trên trình duyệt, không gọi API mới cho từng lần chọn.
- Xếp hạng theo việc chưa xong, đã hoàn thành hoặc quá hạn. Thanh có màu, tự thay đổi chiều dài và dịch chuyển theo thứ hạng; donut, thanh tiến độ và số liệu chuyển tiếp khi thay đổi phạm vi.
- Biểu đồ nhịp độ theo ngày; 36–90 ngày chia nhóm tối đa 7 ngày. Focus/hover/click để xem chi tiết; có bảng dữ liệu thay thế và hỗ trợ reduced motion.
- Xuất CSV UTF-8 BOM cho hiện trạng thành viên trong bộ lọc, gồm ngày báo cáo và dự án; escape công thức spreadsheet. Không xuất thông tin email hoặc nội dung task.
- Route lazy-loaded, dùng token Liquid Glass, animation CSS transform và không thêm backdrop-filter per chart row, không thêm npm dependency.

## API và cách tính

`GET /api/v1/workspaces/{id}/reports?from=YYYY-MM-DD&to=YYYY-MM-DD`

Mặc định 30 ngày gần nhất theo Asia/Ho_Chi_Minh; tối đa 90 ngày, inclusive, không vượt hôm nay. Response no-store; gồm `today`, `from`, `to`, `generatedAt`, `projects`, `members`, `buckets`, `days`.

- Phạm vi: OWNER/ADMIN xem dự án trong workspace; MEMBER chỉ xem dự án mình tham gia, giống ProjectAccess. Không sử dụng quyền admin hệ thống để vượt quyền workspace. Chỉ trả tên/ID người thuộc các dự án được phép xem, không email. Toàn bộ truy vấn đọc cùng transaction REPEATABLE_READ.
- Hiện trạng: status, priority, overdue, checklist, tỷ lệ hoàn thành, tiến độ dự án và khối lượng theo **người phụ trách hiện tại**. Gồm task chưa xóa, kể cả dự án lưu trữ; overdue chỉ tính workspace/project đang hoạt động và due date nhỏ hơn hôm nay (VN).
- Khoảng ngày chỉ ảnh hưởng biểu đồ lịch sử, không ảnh hưởng hiện trạng. Số tạo dựa vào task.created_at; số lượt hoàn tất dựa vào audit status chuyển sang DONE. Một task được mở lại rồi hoàn tất có thể có nhiều lượt. Chỉ task còn tồn tại và truy cập được; không dựng log thiếu hoặc tính task tạo thẳng DONE là sự kiện chuyển trạng thái. Không khẳng định đây là số liệu năng suất cá nhân.
- Đúng/trễ hạn là **ước tính** với ngày chuyển DONE gần nhất trong audit và deadline hiện tại (hai trường có thể thay đổi từ trước). Task DONE thiếu log hoặc deadline được đếm vào nhóm chưa đủ dữ liệu, không giả định timestamp.
- `V11__report_indexes.sql` chỉ thêm index cho thời gian tạo task và các audit event chuyển DONE. Không đổi/mất dữ liệu. Các số liệu tự cập nhật khi collaboration revision thay đổi.

## Kiểm tra
- Backend tự chạy Flyway V11 khi khởi động; frontend `npm run build`, `npm run dev`.
- API integration: `python backend/scripts/test-reports.py` dùng DB dev riêng và Mailpit local; tạo test accounts/projects. Kiểm tra phân quyền, project ẩn, task xóa mềm, subtasks, khoảng ngày, archive và thu hồi quyền.
- Browser: `npx playwright test tests/reports.spec.mjs` trong frontend khi Vite chạy. Kiểm tra chuyển rank khi chọn thêm member, lọc project, date, CSV injection, reduced motion, viewport mobile và lỗi quyền.
