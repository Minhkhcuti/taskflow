# Performance & Liquid Glass Optimization

## Chế độ đồ họa

- **Mượt** (mặc định): giữ nền màu, độ trong, gradient, viền kính và bóng đổ.
  Không dùng backdrop-filter cho từng card/nút trong workspace; không tạo SVG
  displacement map cho đăng nhập.
- **Chi tiết**: thêm khúc xạ viền khung đăng nhập trên màn hình desktop và
  blur 10px cho sidebar/header; không phục hồi hiệu ứng nặng trên từng ô nhập.
  Thiết bị hoặc trình duyệt không hỗ trợ sử dụng CSS fallback.
- Chuyển chế độ từ nút hiệu ứng trên màn hình đăng nhập hoặc
  Tài khoản cá nhân → Hiệu ứng đồ họa. Lưu tại localStorage `tf-glass-quality`.
  Không gửi lên backend; áp dụng cả giữa các tab.
- Tôn trọng hệ thống yêu cầu giảm chuyển động/giảm độ trong suốt (nếu hỗ trợ).

## Tối ưu kỹ thuật

- Sidebar: một lần đổi grid width, chuyển động nhãn và thấu kính bằng transform;
  gộp đo vị trí lens vào requestAnimationFrame, không đo lại trên mỗi pixel.
- Auth: bỏ gradient bám liên tục theo chuột và displacement trên từng input;
  cache giới hạn 4 bản đồ cho viền chính, trì hoãn cập nhật khi resize;
  dây kéo không cần React render theo con trỏ; partition trượt bằng transform.
- Legacy landscape: chỉ vẽ canvas khi giao diện thực sự sử dụng nó
  (admin/legacy). Không vẽ canvas 2200×1450 bị ẩn trong auth/dashboard mới.
- Lazy-load project/board/task editor; giữ sidebar và header khi đang tải.
- Ổn định context workspace; tính chuỗi tìm kiếm và ngày một lần mỗi render.
- Giữ nguyên API, cache freshness, kiểm tra phân quyền và logic bảo mật.
  Không có migration SQL hay dependency mới.

## Kiểm thử

Tại `frontend`, chạy `npm run build` rồi `npm run preview -- --port 5173`.
Trong terminal thứ hai:

```powershell
npm run test:e2e -- dashboard.spec.mjs glass-performance.spec.mjs otp-ui.spec.mjs password-recovery.spec.mjs
```

Nếu đã có `auth-obsidian.spec.mjs`, chạy thêm bài đó.
Playwright dùng fixture API, không yêu cầu email/Google/DB thật cho nhóm test này.
Các test mới kiểm tra lựa chọn đồ họa, lưu khi reload, reduced-motion,
không vẽ canvas ẩn và khả năng thao tác. Độ mượt trên máy thật còn phụ thuộc
GPU, driver, trình duyệt, kích thước màn hình và tải hệ thống.

Để đo FPS thực tế: DevTools → Performance, record trong lúc mở/thu sidebar,
rê chuột, cuộn và chuyển tab. So sánh cùng kích thước viewport/cùng dữ liệu,
không mở các tab không liên quan. Kiểm tra ở production preview trước khi deploy.
