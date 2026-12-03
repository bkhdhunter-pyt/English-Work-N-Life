# English, Work & Life

Web luyện tiếng Anh giao tiếp cá nhân, trọng tâm **Shadowing trên video YouTube tự chọn**, kèm Dictation,
nói chuyện nhập vai với AI (Gemini), sổ từ vựng ôn bằng flashcard và thống kê thời gian luyện.

## Chạy trên máy

Yêu cầu: Node.js 20 trở lên, trình duyệt **Chrome hoặc Edge** (cần cho nhận dạng giọng nói).

```powershell
npm install
npm run dev
```

Mở địa chỉ mà lệnh in ra (thường là http://localhost:3000; nếu cổng 3000 đang bận thì Next.js tự dùng 3001).

### Mở bằng biểu tượng (khỏi gõ lệnh)

Chạy một lần để tạo biểu tượng **English, Work & Life** trên Desktop và Start Menu:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-shortcut.ps1
```

Từ đó chỉ cần click đúp biểu tượng: app tự khởi động (cổng 3210) và mở trình duyệt tại http://localhost:3210.
Một cửa sổ "English Work and Life" thu nhỏ dưới thanh tác vụ là server; đóng cửa sổ đó để tắt app.
Nếu chuyển thư mục dự án sang chỗ khác, chạy lại lệnh trên.
App chỉ mở cho chính laptop (`127.0.0.1`), máy khác cùng Wi-Fi không vào được. Muốn dùng trên điện thoại (cài lên màn hình chính, hoặc mở app của laptop qua Tailscale): xem [docs/phone-access.md](docs/phone-access.md).

### Bật các tính năng AI (Gemini, miễn phí)

1. Vào https://aistudio.google.com/apikey, đăng nhập Google, bấm **Create API key**.
2. Sao chép `.env.local.example` thành `.env.local`, dán key vào dòng `GEMINI_API_KEY=` **trong `.env.local`**
   (đừng dán vào file `.example`: file đó không bị Git bỏ qua nên key có thể bị lộ khi commit).
3. Tắt `npm run dev` (Ctrl+C) rồi chạy lại.

Model: `GEMINI_MODEL` (hội thoại, AI coach) và `GEMINI_FAST_MODEL` (dịch, tra từ, thêm dấu câu). Khi model quá tải (503),
hết lượt (429) hoặc không tồn tại (404), app tự chuyển sang `gemini-flash-latest` và các bản lite, đồng thời bỏ qua model lỗi
trong 2 phút. Đổi danh sách dự phòng bằng `GEMINI_FALLBACK_MODELS` (phân cách bằng dấu phẩy).

Không có key thì Shadowing, Dictation, chấm từng từ, flashcard và thống kê vẫn chạy. Riêng dịch câu, tra nghĩa,
AI coach phát âm, thêm dấu câu cho phụ đề tự động và nói chuyện với AI cần key.

### AI chạy trên máy (Ollama · Gemma 4 12B)

Ngoài Gemini (Cloud), app dùng được **Gemma 4 12B chạy ngay trên laptop** qua Ollama: nhanh (~2 giây mỗi câu), miễn phí,
không giới hạn lượt, dữ liệu không rời máy.

1. Cài và mở [Ollama](https://ollama.com), rồi tải model (chỉ một lần): `ollama pull gemma4:12b`.
2. Vào **Cài đặt → Engine AI**, chọn **Tự động** (mặc định) hoặc **Local**, bấm **Kiểm tra**.

| Engine | Dùng gì |
|---|---|
| Tự động | Gemma nếu Ollama đang chạy, không thì Gemini. Trên Vercel/điện thoại luôn là Gemini. |
| Local | Chỉ Gemma. Tắt Ollama giữa chừng → app báo và có nút "Chuyển sang Cloud". |
| Cloud | Chỉ Gemini, như trước. |

AI coach chấm phát âm luôn dùng Gemini (cần nghe file ghi âm). Cấu hình nâng cao trong `.env.local`:
`LOCAL_LLM_BASE_URL` (LM Studio: `http://localhost:1234/v1`), `LOCAL_LLM_MODEL`, `LOCAL_LLM_REASONING`
(`none` = tắt suy nghĩ ẩn cho nhanh), `LOCAL_LLM_TIMEOUT_MS`.

### Giọng đọc Kokoro (trên máy, không cần mạng)

AI có thể đọc bằng giọng **Kokoro** tự nhiên, chạy trên CPU của laptop. Cài một lần:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\tts\setup.ps1
```

Script tạo môi trường Python `.venv-tts`, cài gói và tải model (~150 MB) vào `scripts/tts/models/` (không đưa lên Git).
Từ đó biểu tượng app tự bật máy chủ giọng đọc (cửa sổ thu nhỏ "English Work and Life - TTS", cổng 8880).
Trong **Cài đặt → Giọng đọc của AI** chọn Tự động / Kokoro / Giọng trình duyệt và chọn giọng. Kokoro không chạy (hoặc trên
Vercel/điện thoại) → app tự đọc bằng giọng trình duyệt.

Muốn dùng Kokoro-FastAPI bằng Docker thay script Python: chạy container ở cổng 8880 và giữ `LOCAL_TTS_BASE_URL=http://127.0.0.1:8880/v1`.

## Tính năng

| Mục | Làm gì |
|---|---|
| Thư viện | Dán link YouTube → tự lấy phụ đề, tách câu, dịch tiếng Việt, IPA từng từ. Có 16 video gợi ý (công việc, cuộc sống, tin tức). Video không có phụ đề: dán file SRT/VTT. |
| Shadowing | Nghe từng câu, lặp, tốc độ 0.5–1.5x, ẩn/hiện câu mẫu/IPA/dịch, bấm từ để tra và lưu, ghi âm (tối đa 30 giây, tự dừng khi ngừng nói), chấm từng từ xanh/vàng/đỏ, nghe lại giọng mình, **so sánh gốc → mình**, AI coach nhận xét bằng tiếng Việt, ghép câu ngắn, lưu câu hay. |
| Dictation | Gõ lại câu vừa nghe, chấm từng từ, gợi ý chữ cái đầu / hiện 1 từ / hiện đáp án. |
| Nói với AI | 14 kịch bản (7 công sở, 7 đời sống) + tự tạo kịch bản. Nói bằng micro hoặc gõ, AI trả lời bằng giọng đọc, sửa lỗi và gợi ý cách nói tự nhiên sau mỗi câu, tổng kết cuối buổi. |
| Từ vựng | Sổ từ/cụm từ/câu, ôn flashcard lặp lại ngắt quãng (SM-2), xuất CSV. |
| Thống kê | Chuỗi ngày, phút luyện mỗi ngày theo kỹ năng (7/30 ngày). |
| Cài đặt | Trạng thái Gemini, giọng đọc AI, sao lưu/khôi phục JSON. |

**Phím tắt trong bài học:** `Space` phát/dừng câu · `←` `→` đổi câu · `R` ghi âm (Shadowing) · `Enter` kiểm tra,
`Ctrl` nghe lại (Dictation) · `Space` lật thẻ, `1–4` chấm thẻ (Flashcard).

## Cây tri thức & XP

Mỗi thành tích cho XP; XP nuôi một cái cây lớn dần qua 100 level (đổi hình ở level 1–10, 15, 20, …, 60, 70, 80, 90, 100).
XP chỉ thưởng **thành tích lần đầu và tiến bộ thật**, nên lặp lại một câu đã thuộc không được thêm XP:

| Hoạt động | XP |
|---|---|
| Shadowing: câu lần đầu đạt ≥ 80 % | 2 (tối đa 40/ngày) |
| Shadowing: vượt kỷ lục cũ của câu ≥ 10 điểm | 1 (tối đa 20/ngày) |
| Dictation: câu lần đầu đúng 100 % (+1 nếu đúng ngay lần gõ đầu, không gợi ý) | 2 (+1) |
| Ôn từ vựng: mỗi 2 thẻ | 1 (tối đa 20/ngày) |
| Nói với AI: hoàn thành kịch bản | 10 + 1/lượt (tối đa 10) + 5 nếu điểm ≥ 80 |
| Lần luyện đầu tiên trong ngày · chuỗi 7 ngày | 5 · 20 |

Quá 200 XP/ngày thì phần vượt tính một nửa. Chuỗi ngày được bỏ qua 1 ngày nghỉ mỗi tuần. Không bao giờ bị trừ XP;
nghỉ từ 3 ngày thì cây nhạt màu để nhắc bạn "tưới cây".

Ảnh cây gốc nằm trong `levels/` (không đưa lên Git). Sau khi đổi ảnh gốc, chạy `npm run levels:optimize` để tạo lại
bản WebP nhẹ trong `public/levels/`. Danh ngôn lấy từ `Encouragement.docx` bằng `python scripts/extract-quotes.py`.

## Dữ liệu

Mọi dữ liệu học lưu trong IndexedDB của trình duyệt đang dùng. Đổi trình duyệt/máy hoặc xoá dữ liệu trình duyệt
sẽ mất dữ liệu nếu không sao lưu → dùng **Cài đặt → Sao lưu (JSON)** định kỳ.
Khôi phục **gộp** dữ liệu (không ghi đè): từ trùng giữ bản đã ôn nhiều hơn, điểm câu lấy điểm cao nhất, khôi phục lại
cùng một file không làm nhân đôi XP hay số phút. Nhờ vậy chuyển qua lại giữa máy tính và điện thoại (qua Google Drive) an toàn.

## Kiểm thử

```powershell
npm test
```

## Đưa lên Vercel (sau này)

Dự án là Next.js nên deploy được thẳng lên Vercel (đặt `GEMINI_API_KEY` trong Environment Variables). Lưu ý:

- YouTube hay chặn lấy phụ đề từ máy chủ cloud → trên Vercel có thể phải dùng đường dán phụ đề thủ công.
- Web công khai thì ai có link cũng dùng được Gemini key của bạn → cần thêm mã truy cập trước khi deploy.
- Dữ liệu vẫn nằm trong từng trình duyệt (máy tính và điện thoại không tự đồng bộ).

## Cấu trúc

```
src/app/            trang (/, /library, /lesson/[id], /speaking, /vocab, /stats, /settings) và API (/api/*)
src/components/     giao diện dùng chung, bảng Shadowing/Dictation
src/hooks/          YouTube player, ghi âm + nhận dạng giọng nói, đếm thời gian luyện
src/lib/            tách câu, IPA, chấm từ, SRS, Gemini, IndexedDB
tests/              unit test (Vitest)
docs/superpowers/   thiết kế và kế hoạch triển khai
```
