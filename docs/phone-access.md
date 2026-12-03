# Dùng app trên điện thoại

Có hai cách. Cả hai đều cài được app lên màn hình chính (mở toàn màn hình, có icon).

| | Bản Vercel | App trên laptop qua Tailscale |
|---|---|---|
| Cần laptop bật | Không | Có (laptop bật và đang chạy app) |
| AI | Gemini (Cloud) | Gemma trên laptop hoặc Gemini |
| Giọng đọc | Giọng trình duyệt | Kokoro của laptop |
| Phụ đề YouTube | Có thể bị YouTube chặn | Lấy qua laptop |
| Cài đặt thêm | Không | Tailscale trên laptop và điện thoại |

Dữ liệu học trên điện thoại **luôn tách riêng** khỏi laptop, vì mỗi trình duyệt có kho riêng. Muốn chuyển tiến độ thì dùng **Sao lưu → Google Drive** ở một máy rồi **Khôi phục** ở máy kia.

## 1. Thêm vào màn hình chính

- **Android (Chrome):** mở trang → menu ⋮ → **Thêm vào màn hình chính** (hoặc **Cài đặt ứng dụng**).
- **iPhone (Safari):** mở trang → nút Chia sẻ → **Thêm vào MH chính**.

## 2. Bảo mật trên laptop (nên làm ngay)

Từ Phase 7, app trên laptop chỉ nghe ở `127.0.0.1`: máy khác cùng Wi-Fi (kể cả mạng trên giàn) **không** mở được.

Windows vẫn còn một quy tắc tường lửa cũ cho phép Node.js nhận kết nối trên mạng **Public**. App không cần quy tắc này nữa, nên bạn tự tắt nó:

1. Mở **PowerShell bằng quyền Administrator**.
2. Xem các quy tắc của Node.js:

   ```powershell
   Get-NetFirewallRule -DisplayName "Node.js JavaScript Runtime" | Select-Object Name, Enabled, Profile, Action
   ```

3. Tắt những quy tắc áp dụng cho mạng Public (có thể bật lại bằng `Enable-NetFirewallRule`):

   ```powershell
   Get-NetFirewallRule -DisplayName "Node.js JavaScript Runtime" | Where-Object { $_.Profile -match 'Public|Any' } | Disable-NetFirewallRule
   ```

Nếu sau này Windows lại hỏi "Cho phép Node.js truy cập mạng?", hãy chọn **Hủy** (Cancel).

## 3. Mở app trên laptop từ điện thoại (Tailscale)

Tailscale tạo một mạng riêng giữa các thiết bị của bạn. App được phục vụ qua **HTTPS hợp lệ** (nên micro trên điện thoại dùng được), và chỉ các thiết bị đã đăng nhập tài khoản Tailscale của bạn mới thấy. App **không** lộ ra Internet hay mạng trên giàn.

1. **Đặt mã truy cập.** Mở file `.env.local` trong thư mục dự án, thêm một dòng (đặt mã của riêng bạn):

   ```
   APP_PASSCODE=ma-cua-ban
   ```

   Khởi động lại app (đóng cửa sổ "English Work and Life" trên thanh tác vụ rồi mở lại shortcut). Chưa đặt mã thì mọi truy cập từ điện thoại đều bị từ chối. Trên chính laptop, `localhost` vẫn vào thẳng không cần mã.

2. **Cài Tailscale** trên laptop (tailscale.com/download) và trên điện thoại (App Store / Google Play). Đăng nhập **cùng một tài khoản** trên cả hai.

3. **Bật phục vụ app qua Tailscale** trên laptop (PowerShell thường, không cần Admin):

   ```powershell
   tailscale serve --bg 3210
   ```

   Lần đầu, Tailscale có thể đưa một đường link để bật **HTTPS Certificates** cho tailnet; mở link đó và bấm bật. Lệnh in ra địa chỉ dạng `https://<tên-máy>.<tên-tailnet>.ts.net`.

4. **Trên điện thoại:** bật Tailscale, mở địa chỉ trên bằng Chrome/Safari → nhập mã truy cập → **Thêm vào màn hình chính**.

Tắt phục vụ khi không cần:

```powershell
tailscale serve reset
```

Lưu ý:
- Laptop phải bật, không ngủ, và đang chạy app.
- `tailscale serve` chỉ mở trong tailnet của bạn. **Không** dùng `tailscale funnel` (lệnh này mới mở ra Internet).
