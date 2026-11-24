# English, Work & Life — Thiết kế bản đầu (v1)

Ngày: 2026-11-24 · Trạng thái: đã duyệt

## Mục đích

Web luyện tiếng Anh giao tiếp **cho một người dùng** (chủ dự án), lấy cảm hứng từ S English
(senglish.net) nhưng có tên, giao diện riêng. Trọng tâm là **Shadowing trên video YouTube tự chọn**
(S English khoá tính năng này sau Premium). Chạy trên máy trước, sau này đưa lên Vercel.

## Mục tiêu

1. Dán link YouTube → web tự lấy phụ đề, tách câu, có mốc thời gian chính xác, dịch tiếng Việt, IPA.
2. Shadowing từng câu: nghe lặp, đổi tốc độ, ẩn/hiện câu mẫu/IPA/dịch, ghi âm, chấm từng từ,
   nghe lại giọng mình xen kẽ giọng gốc, AI coach (Gemini) nhận xét phát âm bằng tiếng Việt,
   ghép câu ngắn, lưu câu hay, tiến độ + độ chính xác theo bài.
3. Dictation trên cùng bài học: gõ lại câu, gợi ý chữ cái đầu / hiện từ, chấm lỗi.
4. Nói chuyện với AI theo kịch bản nhập vai (công sở + đời sống): nói bằng giọng, AI trả lời bằng
   giọng đọc, sửa lỗi mỗi câu, gợi ý cụm từ, tổng kết cuối buổi.
5. Từ vựng: bấm từ để tra (nghĩa tiếng Việt theo ngữ cảnh, IPA, phát âm), lưu từ/câu, ôn flashcard
   lặp lại ngắt quãng.
6. Thống kê: chuỗi ngày, phút luyện mỗi ngày theo kỹ năng.

## Không làm ở v1

Tài khoản/đăng nhập, nhiều người dùng, bảng xếp hạng, trò chơi, luyện viết, app điện thoại,
extension trình duyệt, chấm phát âm theo âm vị (Azure), thanh toán.

## Điều không được xảy ra (anti-goals)

- Mốc thời gian câu lệch khiến nghe lặp bị cắt cụt/thừa — Shadowing mất giá trị.
- Lộ Gemini API key ra trình duyệt.
- Mất dữ liệu học không có cách khôi phục (phải có sao lưu/khôi phục ra file JSON).

## Ràng buộc

- Một người dùng, giao diện tiếng Việt.
- Gemini API (gói miễn phí, có giới hạn lượt/phút) — gom lệnh, cache kết quả, dùng model nhẹ cho
  việc dịch/tra từ.
- Nhận dạng giọng nói dùng Web Speech API → cần Chrome hoặc Edge, có mạng.
- YouTube hay chặn lấy phụ đề từ IP cloud → trên Vercel có thể hỏng; v1 nhắm chạy local,
  có đường lùi: dán phụ đề thủ công (SRT/VTT/văn bản).

## Các phương án đã cân nhắc

| Phương án | Ưu | Nhược |
|---|---|---|
| **Next.js một khối (chọn)** | Một dự án, một lệnh chạy, lên Vercel gần như không sửa | Lấy phụ đề phải tự viết bằng Node |
| Python (FastAPI) + React | Thư viện phụ đề Python ổn định | Hai phần chạy riêng, Vercel phức tạp hơn |
| Chỉ frontend, Gemini chép lời video | Dễ deploy nhất | Mốc thời gian câu kém → Shadowing kém |

Đã thử nghiệm (spike): gọi API `youtubei/v1/player` với client ANDROID từ Node lấy được danh sách
phụ đề; tải `fmt=json3` được cả phụ đề thủ công (có dấu câu) và phụ đề tự động (có mốc từng từ).

## Kiến trúc

- **Next.js (App Router, TypeScript, Tailwind)**. Trang chạy ở trình duyệt; route handler `/api/*`
  chạy trên server giữ Gemini key (`GEMINI_API_KEY` trong `.env.local`).
- **Lưu trữ**: IndexedDB qua Dexie (bài học, tiến độ, từ vựng, phiên luyện). Sao lưu/khôi phục JSON.
- **Gemini**: SDK `@google/genai`. `GEMINI_MODEL` (chat, coach) và `GEMINI_FAST_MODEL`
  (dịch, chấm câu, tra từ) cấu hình được qua env.

### Nhập bài học (`/api/youtube/import`)

1. Lấy thông tin video + danh sách phụ đề (innertube ANDROID).
2. Ưu tiên phụ đề tiếng Anh thủ công; không có thì dùng phụ đề tự động.
3. Tách câu:
   - Thủ công: nối các sự kiện, tách theo dấu kết câu, mốc thời gian nội suy theo vị trí ký tự.
   - Tự động: có mốc từng từ → nhờ Gemini thêm dấu câu rồi khớp lại từng từ để lấy mốc;
     không có Gemini thì tách theo khoảng lặng / độ dài tối đa.
   - Câu dài quá ~25 từ được tách nhỏ; câu ngắn giữ nguyên (người học tự ghép).
4. Dịch tiếng Việt theo lô bằng Gemini (JSON).
5. IPA từng từ từ từ điển CMU (chuyển ARPAbet → IPA, giọng Mỹ).
6. Trả về bài học; client lưu vào IndexedDB.

Đường lùi: dán phụ đề thủ công (SRT/VTT) → cùng quy trình tách câu/dịch.

### Shadowing

- YouTube IFrame Player API; phát đoạn [start, end] của câu, tự dừng; tốc độ 0.5–1.5x; lặp.
- Chế độ Video / Chỉ âm thanh (ẩn khung video).
- Ghi âm: `MediaRecorder` (để nghe lại) + `SpeechRecognition` (để chấm) chạy song song, tối đa 30s.
- Chấm: căn chỉnh từ (Levenshtein theo từ) giữa câu mẫu và câu nhận dạng → đúng / gần đúng / sai /
  thiếu; độ chính xác %.
- Nghe so sánh: phát câu gốc rồi bản ghi của mình.
- AI coach: gửi WAV (chuyển từ bản ghi) + câu mẫu + câu nhận dạng → Gemini trả nhận xét tiếng Việt.
- Ghép câu kế tiếp (tối đa 2), lưu câu, tra từ khi bấm.

### Dictation

Cùng bài học. Ô nhập, Enter kiểm tra/qua câu, Ctrl nghe lại, gợi ý chữ cái đầu / hiện một từ,
so khớp từng từ (bỏ qua hoa/thường, dấu câu).

### Nói chuyện với AI

- Danh sách kịch bản có sẵn (công sở + đời sống, có cấp độ) + tự tạo kịch bản.
- Nhập giọng (SpeechRecognition) hoặc gõ phím; AI đọc bằng `speechSynthesis` (chọn giọng Mỹ/Anh,
  tốc độ).
- Mỗi lượt Gemini trả JSON: câu trả lời, sửa lỗi câu người học (nếu có) + giải thích tiếng Việt,
  cách nói tự nhiên hơn, gợi ý cho lượt sau, có nên kết thúc không.
- Kết thúc: tổng kết điểm mạnh, lỗi thường gặp, cụm từ nên học (lưu được vào từ vựng).

### Từ vựng & ôn tập

- Tra từ: IPA (CMU) + phát âm (speechSynthesis) + Gemini giải nghĩa tiếng Việt theo câu đang học;
  cache kết quả.
- Thẻ từ/câu với lịch ôn SM-2 (Again/Hard/Good/Easy).

### Thống kê

Ghi thời gian luyện thực (khi đang phát/ghi âm/gõ trong trang luyện) theo ngày + kỹ năng;
chuỗi ngày liên tiếp; biểu đồ 7/30 ngày.

## Giao diện

Tiếng Việt, nền tối, màu nhấn riêng (không dùng hồng của S English), thanh bên trái:
Trang chủ · Thư viện · Shadowing · Dictation · Nói với AI · Từ vựng · Thống kê · Cài đặt.

## Để người xây quyết

Bảng màu cụ thể, thư viện biểu đồ, danh sách video gợi ý (chỉ dùng video đã kiểm tra lấy được phụ đề),
nội dung kịch bản hội thoại.

## Quyết định do Claude đưa ra (chủ dự án có thể đổi)

- Next.js thay vì Python; IndexedDB thay vì cơ sở dữ liệu server.
- Model mặc định `gemini-flash-latest` / `gemini-flash-lite-latest`.
- IPA giọng Mỹ (từ điển CMU).
