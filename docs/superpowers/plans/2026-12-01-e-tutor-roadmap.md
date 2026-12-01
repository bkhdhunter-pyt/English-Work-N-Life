# E-Tutor & Cây tri thức — Roadmap triển khai

> **Cho Claude Code:** Đây là roadmap theo phase, **chưa phải** plan chi tiết từng bước. Với mỗi phase: đọc spec,
> dùng `superpowers:writing-plans` viết plan chi tiết `docs/superpowers/plans/2026-12-xx-e-tutor-phase-N.md`,
> rồi thực thi bằng `superpowers:subagent-driven-development` hoặc `superpowers:executing-plans`.
> Làm **tuần tự từng phase**, kết thúc mỗi phase: `npm test`, `npm run lint`, `npm run build` đều phải qua, và chủ dự án kiểm tra tay.

**Spec:** `docs/superpowers/specs/2026-12-01-e-tutor-design.md`

## Global Constraints

- Giữ nguyên ràng buộc của plan v1: giao diện tiếng Việt, key chỉ đọc ở server, không commit git trừ khi chủ dự án yêu cầu.
- Đọc `AGENTS.md`: Next.js 16 có thay đổi lớn → tra `node_modules/next/dist/docs/` trước khi viết route/page.
- **Không phá tính năng v1.** Route cũ (`/api/chat`, `/api/coach`, …) chạy y như trước khi không gửi `engine`.
- Logic thuần đặt trong `src/lib/*` và có unit test Vitest (TDD: viết test trước).
- Không xoá hay ghi đè ảnh gốc trong `levels/`. Ảnh tối ưu là bản sao trong `public/levels/`.
- Dexie nâng lên `version(2)`, giữ nguyên định nghĩa `version(1)`.

## Review Focus (toàn dự án)

1. Tắt LM Studio giữa buổi → báo lỗi tiếng Việt + nút "Chuyển sang Cloud", không mất tin nhắn đã nói.
2. Feedback lỗi/timeout → câu trả lời của tutor vẫn hiện và vẫn được đọc.
3. Câu có thuật ngữ (PTW, MoC, PSV, SCSSSV, DOR, TAR) → feedback giữ nguyên thuật ngữ (test bằng fixture prompt + kiểm tra tay).
4. Import file sao lưu v1 vào app v2 → không lỗi, XP = 0. Export v2 → import lại → tổng XP và level giữ nguyên.
5. Level 1–100 đều map ra một file ảnh có thật (test duyệt cả 100 level).
6. Đổi ngày qua mốc hitch → chế độ tự đổi Onshore/Offshore; override tay được ưu tiên.

---

## Phase 0 — Dọn nền (≈ 0,5 ngày)

- Sửa `.env.local.example`: dòng `GEMINI_FAST_MODEL=gemini-3.8-flash# Mã truy cập…` bị dính comment (thiếu xuống dòng).
  Nếu `.env.local` thật được chép từ file này, `GEMINI_FAST_MODEL` có thể đang mang giá trị sai → kiểm tra luôn.
- Script `scripts/optimize-levels.mjs` (devDependency `sharp`): `levels/*.png` → `public/levels/lv{N}.webp` (rộng 600 px).
  Tên chuẩn hoá theo ngưỡng (`lv10.webp`, `lv15.webp`, …, `lv30.webp`, `lv100.webp`), không còn dấu `+`.
- Thêm `tests/` cho phần chạy script: kiểm tra đủ 24 file đầu ra.

**Xong khi:** `public/levels/` có 24 file WebP, tổng < 3 MB; app v1 chạy bình thường.

## Phase 1 — XP ledger & Cây (≈ 1,5 ngày) · làm trước vì độc lập và tạo động lực ngay

Files:
```
src/lib/xp.ts            needForLevel, levelFromXp, stageForLevel, STAGES, applyDailyRules(events, newEvent) → amount thực nhận
src/lib/xp-store.ts      awardXp(source, base, meta) (client, ghi db.xpEvents), useXp() → {total, level, todayXp, ...}
src/components/TreeCard.tsx, src/components/LevelUpModal.tsx
tests/xp.test.ts
```
- Dexie v2: thêm `xpEvents` (các bảng E-Tutor để sang Phase 4, hoặc khai báo luôn ở đây để chỉ migrate một lần; **khuyến nghị khai báo luôn**).
- Gắn `awardXp` vào hoạt động sẵn có: `saveScore` (Shadowing ≥ 80 %, Dictation đúng), ôn thẻ trong `Flashcards.tsx`,
  hoàn thành kịch bản trong `ChatView.tsx` (`finish`), lần luyện đầu ngày, chuỗi 7 ngày.
- TreeCard trên Trang chủ + bản thu nhỏ ở chân Sidebar. Toast khi lên level, modal khi đổi hình cây.
- Backup/restore: thêm `xpEvents`, `version: 2`, import nhận v1.

Test: biên level (59/60 XP), level 100 không vượt, trần ngày, hệ số 50 % sau 200 XP, `stageForLevel` cho 1…100,
chuỗi ngày với "đóng băng" 1 lần/tuần.

**Xong khi:** luyện Shadowing vài câu thấy XP tăng, cây hiện đúng ảnh, export/import giữ nguyên XP.

## Phase 2 — Lớp LLM provider Local/Cloud (≈ 1,5 ngày)

Files: `src/lib/llm/{types,gemini,openai-compat,index}.ts`, `src/lib/gemini.ts` (re-export), `tests/llm-openai-compat.test.ts`, `tests/llm-select.test.ts`.
- `openai-compat`: `fetch` thuần (không cần SDK), `response_format.json_schema`, timeout 60 s, parse an toàn (bỏ `<think>`,
  lấy object JSON đầu tiên, kiểm khoá bắt buộc), gọi lại 1 lần nếu JSON hỏng.
- `getProvider(engine)` + `auto` + fallback Cloud→Local khi `QUOTA`, Local→Cloud khi `LOCAL_DOWN` (chỉ khi engine = auto).
- `/api/status` trả thêm `{ local: { up, model }, tts: { up } }`.
- Settings: mục "Engine AI" (Local/Cloud/Auto, nút Kiểm tra kết nối, hiện model đang nạp từ `GET /v1/models`).
- Route `/api/chat`, `/api/chat/summary`, `/api/define`, `/api/translate` nhận `engine` tuỳ chọn. `/api/coach` vẫn chỉ Cloud.

Test (mock `fetch`): JSON hợp lệ; JSON có `<think>`; JSON hỏng rồi sửa được ở lần 2; LM Studio tắt → `LOCAL_DOWN`; chọn provider theo engine.

**Xong khi:** kịch bản "Nói với AI" chạy được cả bằng Gemma local lẫn Gemini.

## Phase 3 — Kokoro TTS (≈ 1 ngày)

- Hướng dẫn trong README: `docker run --gpus all -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-gpu`
  (hoặc `kokoro-fastapi-cpu`). Kiểm tra bằng `curl http://localhost:8880/health`.
- `/api/tts` (POST `{text, voice, speed}` → proxy `/v1/audio/speech`, trả `audio/mpeg`). `src/lib/tts.ts`: engine browser|kokoro,
  cache phiên, lùi về `speechSynthesis` khi lỗi.
- Thay các chỗ gọi `speak()` để đi qua `tts.ts`. Không đổi chữ ký hàm nếu không cần.
- Settings: giọng (danh sách từ `GET /v1/audio/voices`), tốc độ, Nghe thử.

**Xong khi:** tutor đọc bằng giọng Kokoro; tắt container thì app tự đọc bằng giọng trình duyệt.

## Phase 4 — E-Tutor lõi (≈ 3–4 ngày) · phase lớn nhất

Files chính:
```
src/lib/tutor/types.ts       TutorProfile, TutorTopic, TutorMessage, TurnFeedback, TutorSummary
src/lib/tutor/mode.ts        currentMode(profile, today)                      (+ tests/tutor-mode.test.ts)
src/lib/tutor/topics.ts      DEFAULT_TOPICS (onshore/offshore)
src/lib/tutor/prompts.ts     buildReplyPrompt, buildFeedbackPrompt, buildSummaryPrompt, buildContext (giới hạn token)
                             (+ tests/tutor-prompts.test.ts: có thuật ngữ, cắt lịch sử, đúng register)
src/app/api/tutor/reply/route.ts, src/app/api/tutor/feedback/route.ts, src/app/api/tutor/summary/route.ts
src/app/tutor/page.tsx, src/app/tutor/[id]/page.tsx + TutorChatView.tsx
src/components/tutor/FeedbackChip.tsx, FeedbackPanel.tsx, RetryRecorder.tsx, TopicGrid.tsx, ModeSwitch.tsx, EngineBadge.tsx
```
- Hồ sơ + lịch hitch trong Settings (ngày bắt đầu hitch, 21/21, hitch đầu là onshore hay offshore).
- Mỗi lượt: gọi `reply` và `feedback` song song; feedback gắn vào tin nhắn theo `turnId`.
- Nhãn gọn → panel 4 tab; "Nói lại" dùng `useRecorder` + `scoreSentence`; "Lưu" dùng `addVocab`.
- Ghi âm tối đa 60 s cho E-Tutor (`useRecorder` thêm option `maxSeconds`).
- Tổng kết: điểm, lỗi lặp lại, cụm nên học (lưu được), XP nhận được, **ghi chú đề xuất** (checkbox, chỉ lưu mục được chọn).
- XP: theo bảng trong spec.

**Xong khi:** 1 buổi Onshore (Football) và 1 buổi Offshore (Reporting) chạy trọn vẹn trên cả Local và Cloud, có góp ý, Nói lại, tổng kết, XP.

## Phase 5 — Trí nhớ & bối cảnh (≈ 1,5 ngày)

- Nhật ký công việc (offshore): form nhanh 3 cột Done / Ongoing / Planned trên `/tutor`. Tutor offshore mở đầu bằng việc hỏi về các mục này.
- Ghi chú tutor: trang quản lý (xem/sửa/xoá), đưa 10 ghi chú gần nhất vào ngữ cảnh.
- Current news: Cloud dùng search 2 bước, cache theo ngày (`db.cache`, key `news:YYYY-MM-DD`). Local dùng ô dán bài báo.
- "**Diễn tập trước ca**" (5 phút): chọn "Morning meeting / Handover / Report to onshore" → tutor đóng vai người nghe,
  anh nói thử nội dung thật sắp trình bày → góp ý register Professional/Formal.

**Xong khi:** buổi offshore thứ 2 trong ngày nhắc lại đúng việc đã ghi; bản tin chỉ gọi search 1 lần/ngày.

## Phase 6 — Chỉ số trôi chảy & thống kê (≈ 1,5 ngày)

- `src/lib/fluency.ts` (hàm thuần trên `Float32Array`, test với tín hiệu tổng hợp: im lặng/sóng sin) → WPM, số lần ngừng > 700 ms, ngừng dài nhất, filler.
- Hiện ở tổng kết buổi. `/stats` thêm biểu đồ XP/ngày, WPM và số lần ngừng theo tuần.
- "**Benchmark 3 tuần**": mỗi đầu hitch, nhắc ghi âm 2 phút nói về một đề cố định → lưu blob + chỉ số → so sánh các lần.
- Sao lưu tự động vào thư mục (File System Access API), tuỳ chọn.

**Xong khi:** sau 2 buổi thấy chỉ số trên biểu đồ; benchmark lưu và phát lại được.

## Phase 7 — Tuỳ chọn, làm khi cần

- Whisper local (ví dụ server OpenAI-compatible `POST /v1/audio/transcriptions`) thay Web Speech API khi mạng offshore xấu; có timestamp từng từ → chỉ số trôi chảy chính xác hơn.
- PWA để mở trên điện thoại cùng mạng LAN với laptop.
- Gemini Live / streaming để giảm độ trễ hội thoại.

---

## Prompt dán vào Claude Code (mở trong thư mục `F:\Python\SEnglish`)

```
Đọc docs/superpowers/specs/2026-12-01-e-tutor-design.md và docs/superpowers/plans/2026-12-01-e-tutor-roadmap.md.
Bắt đầu Phase 0 và Phase 1. Dùng superpowers:writing-plans để viết plan chi tiết cho 2 phase này
(lưu vào docs/superpowers/plans/), cho tôi duyệt plan trước, rồi mới thực thi theo TDD.
Nếu thấy điểm nào trong spec mâu thuẫn với code hiện tại thì hỏi tôi trước khi tự quyết.
```

Các phase sau: thay "Phase 0 và Phase 1" bằng phase tiếp theo.
