# E-Tutor Phase 3 — Giọng đọc Kokoro (local) với đường lùi giọng trình duyệt — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AI đọc bằng giọng Kokoro tự nhiên chạy trên laptop (CPU, không cần mạng), tự lùi về giọng trình duyệt khi Kokoro không chạy (kể cả trên Vercel/điện thoại), chọn giọng và tốc độ trong Cài đặt.

**Architecture:** Một máy chủ TTS nhỏ chạy trên máy nói **API giống OpenAI** (`POST /v1/audio/speech`, `GET /v1/audio/voices`, `GET /health`) ở `127.0.0.1:8880`. Route `/api/tts` của app chỉ là proxy tới đó (URL local không lộ ra trình duyệt). Phía client, `speak()` giữ nguyên chữ ký nhưng đi qua `src/lib/tts.ts`: Kokoro (có cache trong phiên) → lỗi/timeout → `speechSynthesis`. Vì cùng một API, máy chủ TTS có thể là script Python của dự án **hoặc** Kokoro-FastAPI (Docker) chỉ bằng đổi `LOCAL_TTS_BASE_URL`.

**Tech Stack:** Python 3.12 + `kokoro-onnx` + `onnxruntime` (CPU) + FastAPI/uvicorn (máy chủ TTS); Next.js 16 route handler; `HTMLAudioElement`; Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-e-tutor-design.md` (mục 2) · **Roadmap:** Phase 3

## Global Constraints

- Giao diện tiếng Việt; URL local chỉ dùng ở server; không commit trừ khi chủ dự án yêu cầu.
- Next.js 16: tra `node_modules/next/dist/docs/` trước khi viết route (AGENTS.md).
- **Không phá v1/Phase 2:** mọi chỗ gọi `speak(text, prefs?, rate?)` / `stopSpeaking()` giữ nguyên chữ ký; Kokoro không chạy → giọng trình duyệt như cũ.
- Tải xuống (gói pip, file model) chỉ làm khi chủ dự án đồng ý ở bước tương ứng; file model nằm ngoài Git.
- TDD cho logic thuần trong `src/lib/tts*.ts`.

## Khảo sát thực tế (2026-12-01)

| Hạng mục | Kết quả |
|---|---|
| Docker | Đã cài (29.2) nhưng **Docker Desktop đang tắt**; phải mở mỗi lần (~30–60 s, tốn vài GB RAM) |
| Python | 3.12.10 có sẵn |
| GPU khi Gemma đã nạp | ~15/16 GB → Kokoro chạy **CPU** (spec cũng khuyến nghị) |
| Chỗ gọi `speak()` | 7 file: ChatView (đọc lời AI, Nghe lại, Chậm), speaking (Nghe thử), settings, vocab, Flashcards, WordLookup |

## Quyết định cần chủ dự án duyệt (Claude đề xuất)

| | A. Python `kokoro-onnx` (đề xuất) | B. Kokoro-FastAPI (Docker, như spec) |
|---|---|---|
| Cài | 1 lệnh script: tạo venv, `pip install` (~60 MB), tải model int8 ~90 MB + voices ~27 MB | Mở Docker Desktop, `docker run … kokoro-fastapi-cpu` (image ~2–5 GB) |
| Mỗi lần học | Biểu tượng app tự bật máy chủ TTS (thu nhỏ), sẵn sàng sau vài giây | Phải mở Docker Desktop trước |
| RAM | ~300–500 MB | VM Docker + container, vài GB |
| Chất lượng giọng | Cùng model Kokoro-82M, cùng bộ giọng | như A |
| Đổi qua lại | Cùng API → chỉ đổi `LOCAL_TTS_BASE_URL` | |

→ Plan viết theo **A**, giữ **B** làm tuỳ chọn cấu hình (không cần code riêng).

Các mặc định khác: định dạng âm thanh **WAV** (không cần ffmpeg để ra MP3; chạy cục bộ nên dung lượng không thành vấn đề); giọng theo lựa chọn hiện có — Mỹ nữ `af_heart`, Mỹ nam `am_michael`, Anh nữ `bf_emma`, Anh nam `bm_george`, có thể chọn giọng khác trong danh sách; engine giọng đọc mặc định **Tự động** (Kokoro nếu chạy, không thì trình duyệt).

## Review Focus

1. Kokoro tắt hoặc treo → trong ≤ 8 s app đọc bằng giọng trình duyệt; báo nhỏ **một lần** mỗi phiên, không lặp (test Task 4).
2. Gọi `speak()` liên tiếp (AI trả lời khi câu trước chưa đọc xong; bấm "Nghe lại" nhanh nhiều lần) → chỉ một giọng phát, câu cũ dừng ngay, không chồng tiếng (test Task 4).
3. `stopSpeaking()` dừng cả âm thanh Kokoro lẫn giọng trình duyệt (rời trang hội thoại, bấm micro) (test Task 4).
4. Bản Vercel/điện thoại → `/api/tts` trả 503 nhanh → giọng trình duyệt, không lỗi đỏ (kiểm tra tay Task 6).
5. Văn bản dài (tổng kết, câu ví dụ) hoặc có ký tự lạ/emoji → không làm máy chủ TTS lỗi; cắt độ dài tối đa ở route (test Task 2/3).

---

## File Structure

```
scripts/tts/kokoro_server.py      FastAPI: /health, /v1/audio/voices, /v1/audio/speech (WAV)
scripts/tts/requirements.txt      kokoro-onnx, onnxruntime, fastapi, uvicorn, soundfile
scripts/tts/setup.ps1             tạo .venv-tts, pip install, tải model vào scripts/tts/models/ (gitignored)
scripts/launch.ps1                + tự bật máy chủ TTS (thu nhỏ) nếu đã cài và cổng 8880 trống
src/lib/tts-core.ts               hàm thuần: kokoroVoiceFor, ttsCacheKey, LruCache, sanitizeForTts
src/lib/tts.ts                    client: speakKokoro/speakBrowser, cache phiên, fallback, một nguồn phát duy nhất
src/lib/speech.ts                 speak()/stopSpeaking() giữ chữ ký, chuyển qua tts.ts; VoicePrefs + ttsEngine, kokoroVoice
src/app/api/tts/route.ts          POST → proxy /v1/audio/speech (timeout 8 s), 503 TTS_DOWN
src/app/api/tts/voices/route.ts   GET → danh sách giọng
src/app/api/status/route.ts       + tts: { up, voices }
src/app/settings/page.tsx         mục "Giọng đọc": engine, giọng, tốc độ, Nghe thử, trạng thái, hướng dẫn
tests/tts-core.test.ts, tests/tts-client.test.ts
.gitignore (.venv-tts/, scripts/tts/models/), .env.local.example, README.md
```

---

### Task 1: Máy chủ TTS Kokoro (Python)

**Interfaces — Produces (HTTP, giống Kokoro-FastAPI/OpenAI):**
- `GET /health` → `{"status":"healthy"}`
- `GET /v1/audio/voices` → `{"voices": ["af_heart", …]}`
- `POST /v1/audio/speech` `{ input: string, voice: string, speed?: number (0.5–2), response_format?: "wav" }` → `audio/wav`; giọng lạ → 400; `input` rỗng → 400.

- [ ] Step 1: `requirements.txt`, `kokoro_server.py` (nạp model một lần khi khởi động; `kokoro.create(text, voice, speed, lang="en-us")` → `soundfile` ghi WAV vào bộ nhớ; chỉ nghe `127.0.0.1`).
- [ ] Step 2: `setup.ps1`: tạo `.venv-tts`, `pip install -r`, tải `kokoro-v1.0.int8.onnx` và `voices-v1.0.bin` (từ bản phát hành chính thức của kokoro-onnx trên GitHub) vào `scripts/tts/models/`. **Hỏi chủ dự án trước khi chạy** (tải ~150 MB).
- [ ] Step 3: Chạy thử: `curl /health` → healthy; `curl -X POST /v1/audio/speech -d '{"input":"Hi there, how was your day?","voice":"af_heart"}' -o t.wav` → file WAV phát được; đo thời gian cho câu 15 từ (mục tiêu < 1,5 s trên CPU).

### Task 2: Hàm thuần phía app

**Interfaces — Produces (`src/lib/tts-core.ts`):**
```ts
type TtsEngine = "auto" | "kokoro" | "browser";
kokoroVoiceFor(p: { accent: "en-US" | "en-GB"; gender: "female" | "male"; kokoroVoice?: string }): string
  // kokoroVoice nếu có; không thì af_heart / am_michael / bf_emma / bm_george
ttsCacheKey(text: string, voice: string, speed: number): string     // ổn định, không phân biệt khoảng trắng thừa
sanitizeForTts(text: string, max = 600): string                     // bỏ emoji/ký tự điều khiển, gộp khoảng trắng, cắt ở ranh giới câu ≤ max
class LruCache<V> { constructor(max: number, onEvict?: (v: V) => void); get(k); set(k, v); clear() }
```
- [ ] Step 1: `tests/tts-core.test.ts`: 4 tổ hợp giọng + ghi đè; khoá cache giống nhau khi khác khoảng trắng, khác nhau khi khác tốc độ; `sanitizeForTts("Great job! 🎉🎉")` → `"Great job!"`; văn bản 1.000 ký tự → ≤ 600 và kết thúc ở dấu câu; LRU vượt `max` → gọi `onEvict` với mục cũ nhất, `get` làm mục "mới".
- [ ] Step 2: FAIL → Step 3: cài đặt → Step 4: PASS.

### Task 3: Route `/api/tts`, `/api/tts/voices`, trạng thái

- `POST /api/tts` `{ text, voice, speed }` → `sanitizeForTts` → `fetch(LOCAL_TTS_BASE_URL + "/audio/speech", { signal: AbortSignal.timeout(8000) })` → trả nguyên `audio/wav` (header `Cache-Control: no-store`). Không kết nối được/timeout → `503 { code: "TTS_DOWN", error: "Chưa bật máy chủ giọng đọc Kokoro…" }`. Văn bản rỗng sau làm sạch → 400.
- `GET /api/tts/voices` → danh sách giọng hoặc 503.
- `/api/status` thêm `tts: { up, voices: number }` (cache 30 s, dùng lại `createLocalStatus` của Phase 2 với hàm ping riêng).
- [ ] Step 1: Kiểm tra tay khi máy chủ tắt: `POST /api/tts` → 503 `TTS_DOWN` trong < 1 s.
- [ ] Step 2: Khi bật: trả `audio/wav`, phát được; gửi chuỗi 3.000 ký tự có emoji → vẫn 200.
- [ ] Step 3: `npm run build` PASS.

### Task 4: `speak()` qua Kokoro, có đường lùi

**Interfaces — Produces (`src/lib/tts.ts`, client):**
```ts
speakVia(engine: TtsEngine, text: string, opts: { voice: string; speed: number; browser: () => Promise<void> }): Promise<void>
stopAll(): void
// speech.ts (giữ chữ ký cũ):
speak(text, prefs = loadVoicePrefs(), rateOverride?) → speakVia(prefs.ttsEngine, …, browser = speechSynthesis cũ)
stopSpeaking() → stopAll()
VoicePrefs += { ttsEngine: TtsEngine; kokoroVoice?: string }   // mặc định ttsEngine "auto"
```
- Một `HTMLAudioElement` dùng chung; mỗi lần `speak` tăng "phiên phát" — phiên cũ bị huỷ (dừng audio, huỷ `fetch` bằng `AbortController`, `speechSynthesis.cancel()`).
- Cache phiên: `LruCache<objectURL>(50, URL.revokeObjectURL)` theo `ttsCacheKey`.
- `auto`/`kokoro`: gọi `/api/tts`; lỗi/503 → giọng trình duyệt; với `auto` thì nhớ "Kokoro không chạy" 60 s để khỏi thử lại liên tục; báo một lần/phiên qua `console.info` + sự kiện `ewl-tts-fallback` (Settings hiển thị).
- Tốc độ: `rateOverride` (nút "Chậm" = 0.75) ánh xạ sang `speed` của Kokoro.
- [ ] Step 1: `tests/tts-client.test.ts` (môi trường `jsdom`, `fetch`/`Audio` giả lập): Kokoro OK → phát URL blob, không gọi giọng trình duyệt; fetch lỗi → gọi giọng trình duyệt đúng 1 lần, sự kiện fallback phát 1 lần cho 2 lần lỗi; hai `speak` liên tiếp → audio của lần 1 bị `pause()`, request lần 1 bị abort; cùng câu đọc lại → `fetch` chỉ 1 lần (cache); `stopAll()` → `pause()` + `speechSynthesis.cancel()`; engine `browser` → không gọi `fetch`.
- [ ] Step 2: FAIL → Step 3: cài đặt (`npm i -D jsdom` nếu chưa có) → Step 4: PASS toàn bộ `npx vitest run`.

### Task 5: Cài đặt "Giọng đọc" + launcher

- [ ] Step 1: Settings, gộp vào mục "Giọng đọc của AI" hiện có: lựa chọn **Tự động / Kokoro / Trình duyệt**, đèn trạng thái Kokoro (từ `/api/status`), danh sách giọng (`/api/tts/voices`, nhóm Mỹ/Anh, nam/nữ theo tiền tố `af_ am_ bf_ bm_`), tốc độ (giữ Chậm/Vừa/Nhanh), **Nghe thử** (đọc qua engine đang chọn), dòng "Đang đọc bằng: Kokoro (af_heart)" hoặc "giọng trình duyệt (vì …)". Hướng dẫn cài: chạy `powershell -ExecutionPolicy Bypass -File scripts\tts\setup.ps1` một lần.
- [ ] Step 2: Trang "Nói với AI" (modal chọn giọng): nút Nghe thử dùng `speak()` mới, không đổi giao diện.
- [ ] Step 3: `scripts/launch.ps1`: nếu có `.venv-tts` và cổng 8880 trống → bật `kokoro_server.py` trong cửa sổ thu nhỏ "English Work and Life - TTS" trước khi mở trình duyệt; không chờ TTS (app vẫn mở được ngay, giọng trình duyệt dùng tạm).
- [ ] Step 4: `.gitignore` thêm `.venv-tts/`, `scripts/tts/models/`; `.env.local.example` thêm `LOCAL_TTS_BASE_URL=http://127.0.0.1:8880/v1`; README mục "Giọng đọc Kokoro" (cả cách A và B).

### Task 6: Kiểm thử tổng

- [ ] Step 1: `npx vitest run`, `npm run lint`, `npm run build` → PASS.
- [ ] Step 2: Kiểm tra tay trên trình duyệt (cổng 3210):
  - Kokoro bật: buổi "Nói với AI" đọc bằng Kokoro; Nghe lại / Chậm; flashcard và tra từ đọc bằng Kokoro; đo độ trễ từ lúc có câu trả lời tới lúc bắt đầu nghe.
  - Tắt máy chủ TTS giữa buổi → câu tiếp theo đọc bằng giọng trình duyệt, không lỗi.
  - Bấm micro khi AI đang đọc → giọng dừng ngay.
  - Mở bằng biểu tượng app (sau khi tắt hết) → cả web lẫn TTS tự bật.
  - (Nếu tiện) mở bản Vercel → đọc bằng giọng trình duyệt như cũ.
- [ ] Step 3: Báo chủ dự án; commit khi được yêu cầu.

---

**Ngoài phạm vi:** E-Tutor (Phase 4), chấm phát âm theo âm vị, đọc tiếng Việt bằng Kokoro (bản dịch vẫn hiển thị chữ).
