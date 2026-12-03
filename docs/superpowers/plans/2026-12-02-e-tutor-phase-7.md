# E-Tutor Phase 7 — Nhanh hơn, an toàn hơn, dùng được trên điện thoại, Whisper — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Đóng lỗ hổng app đang mở cho cả mạng Wi-Fi.
- Giảm độ trễ hội thoại, nhất là khi dùng Cloud.
- Cài app lên điện thoại như một ứng dụng (PWA), và tuỳ chọn dùng app chạy trên laptop từ điện thoại qua HTTPS riêng tư.
- Thêm Whisper trên máy để nhận dạng giọng nói khi mất mạng, và đo trôi chảy chính xác hơn.

**Architecture:** Bốn phần độc lập, làm theo thứ tự ưu tiên A → B → C → D. Mỗi phần tự chạy được và có thể dừng sau bất kỳ phần nào.
- **A:** đổi cấu hình khởi động.
- **B:** thêm "hedging" vào `callWithFallback` và đọc câu đầu trong lúc chuẩn bị câu sau.
- **C:** thêm manifest/icon (Next.js metadata) và chặn truy cập từ xa khi chưa đặt mã.
- **D:** thêm endpoint `/v1/audio/transcriptions` vào server Python sẵn có (cổng 8880, cùng venv với Kokoro) dùng faster-whisper trên CPU.

**Tech Stack:** Next.js 16 (`app/manifest.ts`, `allowedDevOrigins`, `proxy.ts`), Vitest (fake timers), Python FastAPI + faster-whisper (CTranslate2, CPU int8), sharp (tạo icon), Tailscale (tuỳ chọn, do chủ dự án cài).

**Spec:** `docs/superpowers/specs/2026-12-01-e-tutor-design.md` (mục 3, 7, Rủi ro) · **Roadmap:** Phase 7

## Global Constraints

- Giao diện tiếng Việt. Không commit trừ khi chủ dự án yêu cầu. Next.js 16: tra `node_modules/next/dist/docs/` trước khi viết config/route/manifest.
- Không phá Phase 1–6. Web Speech API vẫn là mặc định; Whisper là tuỳ chọn.
- **Không tự thay đổi cài đặt hệ thống** (tường lửa Windows, mạng): chỉ hướng dẫn, chủ dự án tự làm.
- **Tải model Whisper (khoảng 250–480 MB) và cài Tailscale cần chủ dự án đồng ý** ngay lúc đó.
- GPU đã gần đầy vì Gemma (15,2/16,3 GB), nên **Whisper chạy CPU**.
- TDD cho logic thuần (hedging, tách câu, quyết định truy cập, pause từ timestamp).

## Khảo sát thực tế (2026-12-02)

| Hạng mục | Kết quả |
|---|---|
| Cổng 3210 | Lắng nghe trên **`::` (mọi địa chỉ)**. Tường lửa có rule "Node.js JavaScript Runtime" **cho phép trên mạng Public**. Mạng hiện tại `PYT_5G` thuộc loại Public. Ollama 11434 và Kokoro 8880 chỉ nghe ở 127.0.0.1 (an toàn). |
| Hệ quả | Ai cùng Wi-Fi (kể cả mạng trên giàn) đều mở được app, đọc/ghi dữ liệu học, và **dùng key Gemini của bạn** qua `/api/*`. Không có mã vì `APP_PASSCODE` chỉ đặt trên Vercel. |
| Tutor reply — Local (Gemma) | **1,4–1,7 s** |
| Tutor reply — Cloud | **88–90 s** (lặp lại 2 lần). Đo từng model: `gemini-3.8-flash` (model chính) treo đến hết 45 s, `gemini-flash-latest` trả 503 "high demand" sau 40 s, `gemini-flash-lite-latest` trả lời trong **1,0 s**. |
| Nguyên nhân | `callWithFallback` chờ từng model hết timeout 45 s rồi mới thử model kế; model lỗi chỉ bị bỏ qua 2 phút. |
| Kokoro (CPU) | 1 câu: 0,3 s · 2 câu (~30 từ): 1,3 s |

## Quyết định cần chủ dự án duyệt (Claude đề xuất)

1. **A — Chỉ mở app trên chính laptop** (`127.0.0.1`). Muốn dùng từ điện thoại thì đi qua Tailscale (phần C), không mở ra Wi-Fi. Claude sửa file khởi động, còn rule tường lửa "Node.js… Public" thì **bạn tự xoá hoặc chuyển sang Private** (có hướng dẫn).
2. **B — Bỏ Gemini Live**, thay bằng hai việc rẻ hơn và hiệu quả hơn:
   - **Hedging:** model đầu chưa trả lời sau 6 s (fast: 4 s) thì gọi song song model kế, lấy kết quả nào về trước. Model quá tải bị bỏ qua 10 phút thay vì 2 phút. Kỳ vọng Cloud lúc quá tải giảm từ khoảng 90 s xuống khoảng 7 s.
   - **Đọc câu đầu ngay** trong lúc Kokoro tạo các câu sau (nhanh hơn khoảng 1 s).

   Gemini Live cần âm thanh hai chiều, tốn lượt, gói miễn phí giới hạn chặt, lại bỏ qua bước góp ý 4 kiểu và chấm điểm, nên không đáng làm lúc này.
3. **C — Điện thoại:**
   - **C1 (nên làm):** PWA (manifest + icon) để "Thêm vào màn hình chính", cho bản Vercel lẫn bản laptop.
   - **C2 (tuỳ chọn):** dùng app trên laptop từ điện thoại qua **Tailscale** (miễn phí cho cá nhân, HTTPS hợp lệ nên micro điện thoại dùng được, không lộ ra mạng giàn). Khi đó điện thoại cũng được dùng Gemma, Kokoro và phụ đề YouTube của laptop.
   - Mọi truy cập không phải từ chính laptop **bắt buộc nhập mã** (`APP_PASSCODE` trong `.env.local`). Chưa đặt mã thì từ chối.
   - Dữ liệu học trên điện thoại vẫn **tách riêng** (trình duyệt điện thoại có kho riêng); đồng bộ bằng sao lưu Drive như hiện nay.
4. **D — Whisper trên máy** (faster-whisper, CPU), gắn vào server Kokoro sẵn có, không thêm tiến trình mới.
   - Model: **`small.en`** nếu 60 s audio xử lý ≤ 10 s, không thì **`base.en`**. Task D1 đo rồi chọn.
   - Dùng khi:
     - **Benchmark 2 phút**: transcript chính xác hơn, giữ cả "um/uh" nhờ initial prompt, chỉ số ngừng tính từ timestamp từng từ.
     - **Tự chuyển sang Whisper khi Web Speech báo lỗi mạng** (E-Tutor, Nói với AI, Shadowing).
     - Thêm tuỳ chọn trong Cài đặt: Nhận dạng = Trình duyệt (mặc định) / Whisper trên máy / Tự động.
   - Bản Vercel giữ Web Speech.

## Review Focus

1. Sau phần A, mở `http://<IP-laptop>:3210` từ máy khác **không vào được**, còn shortcut trên laptop vẫn chạy (kiểm tra tay Task A1).
2. Hedging không gọi thừa khi model đầu nhanh: chỉ 1 lời gọi nếu xong trước 6 s; lỗi thật ("other", ví dụ schema sai) vẫn dừng ngay (test Task B1).
3. Đọc theo câu: bấm "Dừng"/gửi câu mới thì các câu đang chờ không đọc tiếp; Kokoro tắt thì vẫn lùi về giọng trình duyệt (test + kiểm tra tay Task B2).
4. Truy cập từ xa khi chưa đặt `APP_PASSCODE` bị chặn cả trang lẫn `/api/*`. `localhost`/`127.0.0.1` không bị hỏi mã (test Task C2).
5. Whisper chưa cài hoặc server tắt → mọi nơi tự dùng Web Speech như cũ, không báo lỗi khó hiểu. Audio dài 120 s không làm treo request (giới hạn thời gian) (test + kiểm tra tay Task D2–D3).

---

## File Structure

```
scripts/launch.ps1                    A: next dev -H 127.0.0.1
src/lib/retry.ts                      B: callWithHedge (+ cooldown theo loại lỗi)
src/lib/llm/gemini.ts                 B: dùng callWithHedge, hedgeMs theo tier
src/lib/tts-core.ts                   B: splitSentences (thuần)
src/lib/tts.ts                        B: speak đọc từng câu, tải trước câu kế
src/app/manifest.ts                   C1
scripts/make-icons.mjs, public/icons/ C1: icon 192/512/maskable từ scripts/app.ico (sharp)
src/lib/passcode.ts, src/proxy.ts     C2: isLocalRequest, chặn từ xa khi chưa có mã
next.config.ts                        C2: allowedDevOrigins ["*.ts.net"]
docs/phone-access.md                  C2: hướng dẫn Tailscale + tường lửa (tiếng Việt)
scripts/tts/kokoro_server.py          D: POST /v1/audio/transcriptions (faster-whisper)
scripts/tts/requirements.txt, setup.ps1   D: faster-whisper, tải model
src/app/api/stt/route.ts              D: proxy tới 8880 (giống /api/tts)
src/lib/fluency.ts                    D: analyzeWords(words[]) → SignalStats từ timestamp
src/hooks/useRecorder.ts              D: engine "browser" | "whisper" | "auto"
src/app/settings/page.tsx             D: mục Nhận dạng giọng nói + trạng thái Whisper
tests/retry.test.ts, tests/tts-core.test.ts, tests/passcode.test.ts, tests/fluency.test.ts
```

---

## Phần A — Bảo mật

### Task A1: Chỉ lắng nghe trên laptop

**Files:** Modify `scripts/launch.ps1` (dòng 28), `README.md` (mục chạy local).

- [ ] **Step 1:** Sửa lệnh thành `npm run dev -- -H 127.0.0.1 -p $port`. Phần kiểm tra cổng trong `launch.ps1` (nếu gọi theo IP) phải dùng `127.0.0.1`.
- [ ] **Step 2:** Khởi động lại app bằng shortcut, rồi chạy `Get-NetTCPConnection -LocalPort 3210 -State Listen`. Kỳ vọng: `LocalAddress` là `127.0.0.1`, không phải `::`.
- [ ] **Step 3:** Truy cập `http://<IPv4 Wi-Fi của laptop>:3210` từ chính laptop. Kỳ vọng: không kết nối được. Truy cập `http://localhost:3210`. Kỳ vọng: 200.
- [ ] **Step 4:** Viết vào `docs/phone-access.md` đoạn hướng dẫn chủ dự án tự xoá hoặc thu hẹp rule tường lửa "Node.js JavaScript Runtime" (Public), kèm lệnh PowerShell để **chủ dự án tự chạy** với quyền Admin.

---

## Phần B — Độ trễ

### Task B1: Hedging cho Gemini

**Files:** Modify `src/lib/retry.ts`, `src/lib/llm/gemini.ts` · Test `tests/retry.test.ts`

**Interfaces:**
- Produces:
  - `callWithHedge<T>(models: string[], call: (model: string, signal: AbortSignal) => Promise<T>, opts: RetryOptions & { hedgeMs: number; now?: () => number }): Promise<T>`
  - `createModelHealth(now?, coolDownMs?)`: thêm `markBad(model, ms?)`. Lỗi quá tải/timeout gọi `markBad(model, 600_000)`.
  - `callWithFallback` giữ nguyên (các chỗ khác vẫn dùng).

Quy tắc của `callWithHedge`:
- Chạy model đầu.
- Model kế được bắt đầu khi (a) model đang chạy báo lỗi loại `skip`/`retry`, hoặc (b) đã quá `hedgeMs` mà chưa có model nào xong. Mỗi model chỉ bắt đầu một lần; tối đa 2 model chạy cùng lúc.
- Kết quả thành công đầu tiên thắng; các lời gọi còn lại bị `abort()`.
- Lỗi loại `other` dừng ngay và ném lỗi đó.
- Hết model thì ném lỗi cuối.

- [ ] **Step 1: Viết test thất bại** (dùng `vi.useFakeTimers()`):

```ts
it("one call when the first model answers before hedgeMs", async () => { /* m1 xong sau 2 s → calls == ["m1"] */ });
it("starts the next model after hedgeMs and takes the first answer", async () => {
  // m1 xong sau 40 s, m2 sau 1 s, hedgeMs 6000 → kết quả của m2 tại ~7 s; signal của m1 bị abort
});
it("moves on immediately when a model is overloaded", async () => { /* m1 ném 503 ngay → m2 bắt đầu tại 0 s */ });
it("stops on a real request error", async () => { /* m1 ném "400 INVALID_ARGUMENT" → reject, m2 không được gọi */ });
it("throws the last error when every model fails", async () => {});
it("skips models cooling down for 10 minutes after overload", async () => {});
```

- [ ] **Step 2:** Chạy `npx vitest run tests/retry.test.ts`. Kỳ vọng: FAIL.
- [ ] **Step 3: Viết `callWithHedge`.** Đổi `generateGeminiJson` sang dùng hàm này với `hedgeMs` 6000 (main) / 4000 (fast), truyền `abortSignal` vào `config` của `generateContent`.
- [ ] **Step 4:** Chạy `npx vitest run`. Kỳ vọng: toàn bộ PASS.
- [ ] **Step 5:** Đo lại bằng curl `/api/tutor/reply` với `engine: "cloud"` (3 lần). Kỳ vọng mỗi lần ≤ 10 s, kể cả khi model chính đang quá tải.

### Task B2: Đọc câu đầu ngay

**Files:** Modify `src/lib/tts-core.ts`, `src/lib/tts.ts` · Test `tests/tts-core.test.ts`

**Interfaces:**
- Produces: `splitSentences(text: string): string[]`:
  - Tách theo `. ! ?` (kèm ngoặc kép), không tách "e.g.", "Mr.", số thập phân "3.5", hay viết tắt "U.K.".
  - Gộp mảnh ngắn hơn 4 từ vào câu trước.
- `speak(text)` (Kokoro): đọc câu 1 ngay khi có audio, đồng thời tải trước câu 2. `stopSpeaking()` huỷ cả hàng chờ. Giọng trình duyệt vẫn đọc cả đoạn như cũ.

- [ ] **Step 1: Test thất bại:**

```ts
expect(splitSentences("Liverpool is a great choice. Did Salah score twice?")).toEqual(["Liverpool is a great choice.", "Did Salah score twice?"]);
expect(splitSentences("Pressure was 3.5 bar, e.g. normal. OK.")).toEqual(["Pressure was 3.5 bar, e.g. normal. OK."]);
expect(splitSentences("Nice! What happened next?")).toEqual(["Nice! What happened next?"]); // "Nice!" < 4 từ → gộp
```

- [ ] **Step 2:** Chạy test. Kỳ vọng: FAIL. **Step 3:** Viết hàm và nối vào `tts.ts`. **Step 4:** Chạy test. Kỳ vọng: PASS.
- [ ] **Step 5: Kiểm tra tay:** câu trả lời 2–3 câu bắt đầu phát trong khoảng 0,5 s sau khi chữ hiện ra. Bấm micro giữa chừng thì ngừng đọc hẳn.

---

## Phần C — Điện thoại

### Task C1: PWA

**Files:** Create `src/app/manifest.ts`, `scripts/make-icons.mjs`, `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `src/app/apple-icon.png`

- [ ] **Step 1:** Đọc `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md` và tài liệu `metadata/manifest`.
- [ ] **Step 2:** `make-icons.mjs` dùng sharp đọc `scripts/app.ico` (lấy ảnh lớn nhất) xuất 3 PNG. Bản maskable thêm 20% lề, nền `#0b1117`. Chạy `node scripts/make-icons.mjs`. Kỳ vọng: 3 file PNG đúng kích thước.
- [ ] **Step 3:** `manifest.ts` gồm:
  - `name`: "English, Work & Life"; `short_name`: "EWL"
  - `start_url`: "/"; `display`: "standalone"
  - `background_color` / `theme_color`: `#0b1117`
  - 3 icon trên
- [ ] **Step 4:** `npm run build` rồi mở `/manifest.webmanifest`. Kỳ vọng: JSON đúng. DevTools (Application → Manifest) không báo lỗi.
- [ ] **Step 5:** Sau khi push, chủ dự án mở bản Vercel trên điện thoại → "Thêm vào màn hình chính" → app mở toàn màn hình, có icon cây.

### Task C2: Dùng app trên laptop từ điện thoại (Tailscale) — tuỳ chọn

**Files:** Modify `src/lib/passcode.ts`, `src/proxy.ts`, `next.config.ts` · Create `docs/phone-access.md` · Test `tests/passcode.test.ts`

**Interfaces:**
- Produces: `isLocalRequest(host: string | null, forwardedHost: string | null): boolean`. Chỉ `true` khi **cả hai** (nếu có) là `localhost`, `127.0.0.1` hoặc `[::1]` (bỏ qua cổng).
- `accessDecision({ passcode, cookie, path, local })`:
  - `local === true` và không có `passcode` → `allow` (như hiện nay).
  - `local === false` và không có `passcode` → `"deny"` cho `/api/*`; với trang thì chuyển tới `/unlock?remote=1`. Trang này báo "Đặt APP_PASSCODE trong .env.local để mở từ điện thoại".
  - Có `passcode` thì giữ quy tắc cũ cho mọi nguồn.

- [ ] **Step 1: Test thất bại:**

```ts
expect(isLocalRequest("localhost:3210", null)).toBe(true);
expect(isLocalRequest("127.0.0.1:3210", "laptop.tail1234.ts.net")).toBe(false);
expect(isLocalRequest("laptop.tail1234.ts.net", null)).toBe(false);
expect(await accessDecision({ passcode: undefined, cookie: undefined, path: "/api/tutor/reply", local: false })).toBe("deny");
expect(await accessDecision({ passcode: undefined, cookie: undefined, path: "/tutor", local: true })).toBe("allow");
```

- [ ] **Step 2:** Chạy test. Kỳ vọng: FAIL. **Step 3:** Viết code. `proxy.ts` đọc `request.headers.get("host")` và `x-forwarded-host`. Thêm `allowedDevOrigins: ["*.ts.net"]`. **Step 4:** Chạy test. Kỳ vọng: PASS.
- [ ] **Step 5: `docs/phone-access.md`** (tiếng Việt, từng bước). Chủ dự án tự làm:
  1. Cài Tailscale trên laptop và điện thoại, đăng nhập cùng tài khoản.
  2. Đặt `APP_PASSCODE` trong `.env.local`.
  3. Chạy `tailscale serve --bg 3210`.
  4. Mở `https://<tên-máy>.<tailnet>.ts.net` trên điện thoại → nhập mã → "Thêm vào màn hình chính".

  Ghi rõ thêm:
  - Laptop phải bật và đang chạy app.
  - Dữ liệu điện thoại tách riêng; đồng bộ bằng sao lưu Drive.
  - `tailscale serve` chỉ mở trong tailnet của bạn, không lộ ra Internet hay mạng giàn.
- [ ] **Step 6: Kiểm tra tay** (khi chủ dự án đã cài Tailscale):
  - Điện thoại mở được qua HTTPS, có hỏi mã.
  - Micro chạy; E-Tutor dùng Gemma; nghe được giọng Kokoro.
  - Gọi `/api/tutor/reply` từ xa không có cookie → 401.

---

## Phần D — Whisper trên máy

### Task D1: Server nhận dạng + chọn model

**Files:** Modify `scripts/tts/kokoro_server.py`, `scripts/tts/requirements.txt`, `scripts/tts/setup.ps1`

**Interfaces:**
- Produces: `POST http://127.0.0.1:8880/v1/audio/transcriptions` (multipart: `file`, `model`, `language=en`, `timestamp_granularities[]=word`, `prompt?`) → `{ text, duration, words: [{ word, start, end }] }`. Theo kiểu OpenAI `verbose_json`.
- `GET /health` thêm `stt: { ready: boolean, model: string | null }`.
- Model nạp lười (lần gọi đầu), `compute_type="int8"`, `cpu_threads` = số nhân thật. Mặc định `initial_prompt` là "Umm, let me think, uh... so, you know, I mean..." để Whisper giữ từ đệm.

- [ ] **Step 1: Hỏi chủ dự án** trước khi `pip install faster-whisper` và tải model (dung lượng cụ thể khi hỏi).
- [ ] **Step 2:** Đo trên một file WAV 60 s (ghi giọng thật hoặc dùng TTS Kokoro đọc một đoạn khoảng 150 từ). Đo `small.en` và `base.en`, ghi thời gian và WER ước lượng vào plan. Chọn mặc định theo quy tắc ở Quyết định 4. Ghi vào `.env.local` → `WHISPER_MODEL`.
- [ ] **Step 3:** Viết endpoint, giới hạn audio ≤ 180 s (413 nếu dài hơn). `setup.ps1` tải sẵn model đã chọn.
- [ ] **Step 4:** `curl -F file=@sample.wav -F "timestamp_granularities[]=word" http://127.0.0.1:8880/v1/audio/transcriptions`. Kỳ vọng: JSON có `words` với `start`/`end` tăng dần.

### Task D2: Proxy, recorder và chỉ số từ timestamp

**Files:** Create `src/app/api/stt/route.ts` · Modify `src/lib/fluency.ts`, `src/lib/fluency-client.ts`, `src/hooks/useRecorder.ts` · Test `tests/fluency.test.ts`

**Interfaces:**
- Produces:
  - `POST /api/stt` (multipart, chuyển tiếp tới 8880, timeout 60 s) → `{ text, duration, words }`. Trả 503 `STT_DOWN` nếu server tắt.
  - `analyzeWords(words: { start: number; end: number }[]): SignalStats`:
    - `speechSeconds = last.end − first.start`
    - pause = khoảng giữa `end` của từ trước và `start` của từ sau, > 0,7 s
  - `measureFluency(blob, transcript, words?)`: có `words` thì dùng `analyzeWords`, không thì như cũ.
  - `useRecorder({ stt?: "browser" | "whisper" | "auto" })`. `RecordingResult` thêm `words?`.
    - `whisper`: chỉ ghi âm, khi dừng gửi blob lên `/api/stt`.
    - `auto`: dùng Web Speech; nếu báo lỗi `network` hoặc kết thúc với transcript rỗng mà có audio thì gửi blob lên `/api/stt`.
    - Không có Whisper: giữ kết quả Web Speech.

- [ ] **Step 1: Test thất bại:**

```ts
const w = (s: number, e: number) => ({ word: "x", start: s, end: e });
expect(analyzeWords([w(0.5, 0.9), w(1.0, 1.4), w(2.5, 2.9), w(3.0, 3.3)])).toEqual({ speechSeconds: 2.8, pauseCount: 1, longestPause: 1.1, pauseSeconds: 1.1 });
expect(analyzeWords([])).toEqual({ speechSeconds: 0, pauseCount: 0, longestPause: 0, pauseSeconds: 0 });
```

- [ ] **Step 2:** Chạy test. Kỳ vọng: FAIL. **Step 3:** Viết code. **Step 4:** Chạy test. Kỳ vọng: PASS. Chạy `npm run lint`. Kỳ vọng: không lỗi.

### Task D3: Cài đặt và nơi dùng

**Files:** Modify `src/app/settings/page.tsx`, `src/lib/speech.ts` (thêm `sttEngine` vào `VoicePrefs`, mặc định `"auto"`), `src/app/tutor/benchmark/page.tsx`, các chỗ gọi `useRecorder`

- [ ] **Step 1: Thêm mục "Nhận dạng giọng nói"** trong Cài đặt:
  - Các lựa chọn: Trình duyệt / Whisper trên máy / Tự động (mặc định).
  - Có chấm trạng thái lấy từ `/api/status` (thêm `stt`).
  - Nút "Thử": ghi 5 s rồi hiện transcript.
- [ ] **Step 2: Benchmark dùng `stt: "whisper"`** khi Whisper sẵn sàng (lấy transcript và `words` để đo). Các nơi khác dùng `sttEngine` trong Cài đặt.
- [ ] **Step 3:** Chạy `npx vitest run`, `npm run lint`, `npm run build`. Kỳ vọng: tất cả PASS.

---

### Task E: Kiểm tra tay & dọn dữ liệu thử

- [ ] **A:** máy khác trong mạng không mở được cổng 3210; shortcut vẫn chạy.
- [ ] **B:** 3 lượt Cloud đều ≤ 10 s; 3 lượt Local vẫn ≤ 3 s; giọng đọc bắt đầu sớm hơn.
- [ ] **C:** manifest hợp lệ; truy cập giả lập từ xa (header `x-forwarded-host`) bị chặn khi chưa có mã.
- [ ] **D:** tắt mạng Wi-Fi rồi nói trong E-Tutor (chế độ Tự động) → vẫn có transcript nhờ Whisper. Benchmark hiện "um/uh" và số lần ngừng hợp lý.
- [ ] Dọn dữ liệu thử (phiên, xpEvents, practice hôm nay, benchmarks, file mẫu). Báo chủ dự án; chỉ commit khi được yêu cầu.

**Xong khi:** cổng 3210 không còn mở ra mạng; Cloud không còn chờ 90 s; cài được app lên màn hình điện thoại; khi mất mạng vẫn nói được nhờ Whisper.

---

## Kết quả (2026-12-03)

| Hạng mục | Kết quả |
|---|---|
| A | Cổng 3210 chỉ nghe ở `127.0.0.1`. Mở bằng IP mạng `192.168.1.2:3210` → không kết nối được; `localhost` → 200. Rule tường lửa: chủ dự án tự tắt (docs/phone-access.md mục 2). |
| B1 Cloud | Lượt đầu với giới hạn 2 model song song vẫn mất 53 s (model chính và `gemini-flash-latest` cùng treo). Đã nâng lên **tối đa 3 model**, mỗi `hedgeMs` thêm một model. Đo lại: **5,0 / 1,2 / 1,3 s**. Local: 1,4–1,7 s. |
| B2 | "Nghe thử" (2 câu): câu đầu phát sau **0,32 s**; câu hai được tải trong lúc câu đầu đang đọc. |
| C | `/manifest.webmanifest` hợp lệ. Manifest và icon không cần mã (trình duyệt tải không kèm cookie). Giả lập từ xa: trang → `/unlock?remote=1`, API → 401. |
| D1 model | 60,5 s audio (Kokoro, có "um/uh" và chỗ ngừng), CPU int8: `base.en` 3,5 s, WER 9,8 %, từ đệm 4/5. `small.en` (8 luồng) 10,4 s, WER 7,7 %, từ đệm 5/5. `small.en` (12 luồng) **8,6 s** → chọn `small.en`, 12 luồng. Đã xoá `base.en`. Tên model lưu ở `scripts/tts/models/whisper/MODEL`. |
| D2–D3 | Qua `/api/stt`, 60 s audio mất 7–8 s; timestamp từng từ tăng dần. Chế độ Tự động khi Web Speech báo lỗi `network` → Whisper trả về "Um, yesterday we restarted train B. Uh, it was fine." Benchmark 22 s: transcript từ Whisper, 4 từ đệm, 159 từ/phút. |
| Dọn dữ liệu | Đã xoá benchmark thử, bản ghi âm của nó và dòng practice hôm nay (speaking, 30 s). |
