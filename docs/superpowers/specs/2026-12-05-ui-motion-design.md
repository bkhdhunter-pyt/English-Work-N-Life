# Phase 9 — Giao diện sinh động hơn, có động lực hơn (thiết kế)

## 1. Ý định và lý do

Tùng mở app mỗi ngày để luyện tiếng Anh cho công việc Operations Supervisor offshore. Giao diện hiện tại đúng chức năng nhưng phẳng: mọi trang là thẻ tối viền mảnh, một màu nhấn xanh ngọc, gần như không có chuyển động. Tùng muốn app **sinh động hơn và tạo động lực học hơn**, nhất là khoảnh khắc mở app: một câu nói truyền động lực được trình bày đẹp và đọc lên bằng giọng truyền cảm.

Thành công là: mở app thấy có sức sống và muốn bắt đầu học ngay; dùng lâu không bị mệt mắt hay rối; mọi tính năng cũ (ghi âm, chấm điểm, flashcard, tra từ) chạy y như trước.

## 2. Mục tiêu, không làm, phải tránh

**Mục tiêu**
- Popup động lực ở lần mở app đầu tiên mỗi ngày, có giọng đọc.
- Nhận diện thương hiệu khớp logo: "Work & Life" màu cam, slogan mới.
- Một hệ thống giao diện thống nhất đẹp hơn (màu, chữ, thẻ, nút, sidebar), áp dụng cho cả 14 trang qua các thành phần dùng chung.
- Chuyển động mượt ở các khoảnh khắc đáng giá, và hiệu ứng nhỏ khi rê chuột/bấm.

**Không làm**
- Không đổi bố cục hay luồng chức năng của từng trang.
- Không đổi màu nền tối và màu chính xanh ngọc.
- Không thêm tính năng học mới.

**Phải tránh (dù chạy được vẫn là thất bại)**
- Chuyển động dày đặc, lặp mãi, làm phân tâm khi đang luyện nói/nghe.
- Popup hiện nhiều lần trong ngày hoặc chặn người dùng không đóng được.
- Làm chậm trang (nhất là trên điện thoại qua Vercel) hay làm hỏng ghi âm, giọng đọc, chấm điểm.
- Chữ khó đọc (tương phản kém, quá nhỏ).

## 3. Ràng buộc

- Next.js 16 (đọc `node_modules/next/dist/docs/` trước khi viết code), Tailwind 4 (`@theme`, `@utility` trong `src/app/globals.css`), React compiler lint (không `Date.now()` trong render; không setState trực tiếp trong effect).
- Trình duyệt chặn phát âm thanh khi người dùng chưa tương tác với trang.
- Tôn trọng `prefers-reduced-motion` (đã có một khối trong `globals.css`).
- Cài thêm `gsap` và `@gsap/react` (Tùng đã đồng ý hướng A, cần cài hai gói này).
- Không commit khi chưa được yêu cầu.

## 4. Các hướng đã cân nhắc

| Hướng | Mô tả | Đánh đổi |
|---|---|---|
| **A (đã chọn)** | Làm lại phần dùng chung; GSAP cho các khoảnh khắc chính, CSS cho hiệu ứng nhỏ | Cần cài 2 gói; rủi ro thấp vì không đụng logic các trang |
| B | Chỉ CSS | Nhẹ nhất, nhưng khó khớp chữ với giọng đọc và chuỗi hiệu ứng kém mượt; không dùng GSAP skill |
| C | Thiết kế lại bố cục từng trang, GSAP khắp nơi | Đẹp nhất trên giấy, nhưng dễ làm hỏng tính năng, tốn thời gian, chuyển động dày gây mệt |

Tùng chọn **A** vì cho đúng cảm giác sinh động, có động lực với rủi ro thấp nhất.

## 5. Những gì Tùng đã quyết

### 5.1 Popup động lực
- Hiện ở **lần mở app đầu tiên mỗi ngày** (theo ngày địa phương), vài trăm ms sau khi trang tải. Không hiện trên trang `/unlock`.
- Nội dung: một câu trong 100 câu có sẵn (`src/lib/quotes.ts`, từ `Encouragement.docx`), kèm tác giả.
- Trình bày đẹp, sinh động: nền mờ phía sau, câu hiện dần **từng chữ theo nhịp giọng đọc**, tên tác giả hiện sau.
- **Có người đọc, giọng truyền cảm**: dùng giọng Kokoro trong Cài đặt (mặc định `af_heart`, giọng ấm), tốc độ chậm hơn thường một chút. Không có Kokoro thì dùng giọng trình duyệt.
- Nút: "Bắt đầu học" (đóng), "Câu khác" (đổi câu và đọc lại), nút nghe lại. Đóng được bằng Esc hoặc bấm ra ngoài.
- Khi trình duyệt chặn âm thanh: hiện nút "▶ Nghe" nổi bật; bấm một lần thì đọc và chữ bắt đầu hiện theo.

### 5.2 Logo và tên app
- Logo: **giữ nguyên** như Phase 8 (nền xanh ngọc, chữ E trắng to ở trên, "W&L" cam ở dưới). Không tạo lại icon.
- Sidebar: "English" trắng, **"Work & Life" màu cam** (cùng màu cam logo `#fb923c`).
- Slogan dưới tên: **"Speak Better. Work Smarter. Live Fuller."** (câu Tùng đưa; Claude đề xuất dùng nguyên câu này). Cập nhật cả mô tả trong manifest/metadata nếu có câu cũ.

### 5.3 Hướng A
- `gsap` + `@gsap/react` (`useGSAP`) cho: popup, nội dung trang hiện dần khi vào trang, số đếm lên ở thẻ thống kê trang chủ, hiệu ứng ôn xong lượt flashcard và lên level/đổi cây.
- CSS cho hiệu ứng nhỏ: thẻ bấm được nhích lên ~2px khi rê chuột, nút lún nhẹ khi bấm, focus rõ ràng.

## 6. Đề xuất của Claude (Tùng có thể sửa)

- **Hệ thống giao diện** (trong `globals.css`, các trang tự hưởng):
  - Thêm màu cam `--color-accent: #fb923c` cho thương hiệu và điểm nhấn động lực (chuỗi ngày, XP); xanh ngọc vẫn là màu hành động chính.
  - Nền có chiều sâu nhẹ: dải sáng xanh ngọc rất mờ ở góc trên, thẻ có viền sáng nhẹ phía trên thay vì phẳng hoàn toàn.
  - Tiêu đề trang to và đậm hơn; khoảng cách đều hơn.
  - Sidebar: mục đang chọn có thanh nhấn bên trái chuyển động mượt khi đổi trang.
- **Mức chuyển động**: mỗi trang chỉ một lần hiện dần khi vào (0,4–0,6 s, các khối nối tiếp cách nhau ~60 ms); không chuyển động lặp vô hạn trừ chỉ báo đang ghi âm/đang tải sẵn có.
- **Giảm chuyển động**: khi bật `prefers-reduced-motion`, bỏ hiện dần và đếm số; popup hiện ngay cả câu; giọng đọc vẫn chạy.
- **Ghi nhớ ngày đã hiện popup** trong `db.cache` (key `motivation:last`), để mỗi thiết bị một lần/ngày. Câu chọn theo ngày, tránh lặp câu của mấy ngày gần nhất.
- **Khớp chữ với giọng**: Kokoro không trả mốc thời gian từng chữ, nên chữ hiện theo nhịp ước lượng (độ dài câu ÷ tốc độ đọc), bắt đầu khi âm thanh bắt đầu; câu đọc xong thì hiện đủ chữ ngay.
- **Cài đặt**: thêm một công tắc "Hiện câu động lực khi mở app" (mặc định bật) trong Cài đặt.

## 7. Để người làm tự quyết

- Thời lượng và easing cụ thể trong khoảng đã nêu.
- Cách chia thành phần cho popup (component, hook đọc câu).
- Những trang nào cần gắn hiệu ứng hiện dần (ưu tiên: Trang chủ, E-Tutor, Tra từ, Từ vựng, Thống kê).
- Kiểm tra trên khung 390 px (điện thoại) và 1440 px.

## 8. Xong khi

- Lần mở app đầu tiên trong ngày thấy popup với câu hiện dần theo giọng đọc; lần mở thứ hai trong ngày không thấy.
- Sidebar có "Work & Life" màu cam và slogan mới.
- Các trang có chuyển động vào trang và hiệu ứng rê/bấm; bật giảm chuyển động thì tắt bớt.
- Test, lint, build qua; ghi âm, giọng đọc, flashcard, tra từ vẫn chạy.
