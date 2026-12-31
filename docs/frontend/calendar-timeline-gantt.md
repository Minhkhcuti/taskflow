# Calendar, Timeline & Gantt

## Sử dụng

Trong một dự án, chọn Bảng, Danh sách, Lịch, Timeline hoặc Gantt.
- Lịch: ngày, tuần (bắt đầu thứ Hai), tháng; chọn ngày để xem danh sách; nút + tạo việc với ngày bắt đầu và hạn hoàn thành mặc định là ngày đó.
- Timeline: nhóm theo mốc bắt đầu (hoặc hạn nếu không có ngày bắt đầu), gồm cả việc kéo dài từ trước khoảng đang xem.
- Gantt: 2 hoặc 4 tuần theo trục thời gian, giữ tên công việc cố định khi cuộn ngang; thanh bị cắt ở biên khoảng hiển thị có chỉ dấu tiếp diễn.
- Việc có một mốc ngày hiển thị tại mốc đó, thanh Gantt nét đứt; việc không có cả hai mốc nằm trong mục Chưa lên lịch.
- Chọn công việc để xem chi tiết và dùng Sửa để cập nhật lịch nếu được cấp quyền.
- Tìm kiếm, bộ lọc trạng thái, mức ưu tiên và người được giao dùng chung với Kanban. View, ngày, kỳ và số tuần được lưu trong URL.
- Bộ đếm phía trên tính toàn bộ dự án sau bộ lọc; bộ đếm trong panel tính riêng khoảng đang xem.

## Tích hợp

Sử dụng dữ liệu GET /projects/{id}/board, GET /projects/{id}/members và API tạo/sửa công việc hiện tại. Không thay đổi backend, migration, quyền hay khóa lạc quan. View dùng chung cache board với Kanban và cơ chế đồng bộ Notification/Collaboration của sprint trước. Dự án lưu trữ chỉ xem. Ngày ISO không bị lệch khi đổi múi giờ; ngày hôm nay theo trình duyệt.

Không thêm thư viện hoặc lớp backdrop-filter vào từng ô. Calendar giới hạn 3 sự kiện trong ô, phần còn lại có thể xem trong agenda. Gantt, timeline, agenda và danh sách chưa lên lịch phân trang 40 hàng. Lịch là theo dự án; không có quan hệ phụ thuộc, kéo giãn thanh hoặc tổng hợp nhiều dự án ở phiên bản này.

## Kiểm tra

```sh
npm ci
npm run build
npm run dev
```

Trong terminal frontend khác, chạy `npx playwright install chromium` (lần đầu) và `npx playwright test tests/schedule.spec.mjs`. Test dùng API giả lập để kiểm tra khoảng qua tháng, một mốc ngày, tạo từ lịch, sửa lịch, bộ lọc và dự án lưu trữ trên mobile.
