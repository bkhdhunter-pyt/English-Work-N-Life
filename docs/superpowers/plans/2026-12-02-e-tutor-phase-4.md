# E-Tutor Phase 4 — Gia sư hội thoại tự do Onshore/Offshore — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang **E-Tutor**: Tùng trò chuyện tự do theo chủ đề với tutor "Alex", tutor hiểu chế độ Onshore/Offshore (tự đổi theo lịch hitch 21/21), mỗi câu nói nhận góp ý 4 chiều (Sửa lỗi / Tự nhiên / Ngắn gọn / Chuyên nghiệp) dạng gọn bấm-để-mở, có nút **Nói lại** chấm điểm, tổng kết buổi, ghi chú đề xuất (duyệt mới lưu) và XP.

**Architecture:** Logic thuần trong `src/lib/tutor/*` (chế độ theo hitch, chủ đề mặc định, dựng prompt có giới hạn lịch sử, quy tắc XP tutor) có unit test. Ba route `/api/tutor/{reply,feedback,summary}` dùng lớp LLM của Phase 2 (`generateJsonWith(engine, …)`). Mỗi lượt nói gọi `reply` và `feedback` **song song, độc lập**: tutor trả lời và đọc (Kokoro, Phase 3) ngay; góp ý gắn vào bong bóng khi xong, lỗi góp ý không ảnh hưởng câu trả lời. Phiên lưu ở Dexie `tutorSessions` (khoá UUID, đã có từ Phase 1).

**Tech Stack:** Next.js 16, Dexie 4, `generateJsonWith` (Gemma/Gemini), `speak()` (Kokoro/trình duyệt), `useRecorder`, `scoreSentence`, `addVocab`, `awardXp`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-e-tutor-design.md` (mục 3–5, 8, 10) · **Roadmap:** Phase 4

## Global Constraints

- Giao diện tiếng Việt; tutor nói tiếng Anh; giải thích góp ý bằng tiếng Việt.
- Không phá "Nói với AI" (v1) và các phase trước. Không commit trừ khi chủ dự án yêu cầu.
- Next.js 16: tra `node_modules/next/dist/docs/` trước khi viết route/page (AGENTS.md).
- Tutor **không sửa thuật ngữ chuyên ngành / viết tắt** (PTW, MoC, PSV, SCSSSV, ESD, TAR, DOR, CBTA, …) và **không đổi ý** câu nói.
- TDD cho `src/lib/tutor/*` và quy tắc XP mới.

## Thông tin chủ dự án (2026-12-02)

- Tên: **Tùng**. Cách xưng hô của tutor: gọi "Tùng"; khi chuyện đời thường có thể thân mật ("buddy", "mate", "my friend", "brother"); chủ đề công việc chuyên nghiệp/trang trọng chỉ gọi "Tùng".
- Lịch hitch: về bờ **18/11/2026**, ra giàn **09/12/2026** → `hitch = { startDate: "2026-11-18", onDays: 21, offDays: 21, firstIs: "onshore" }`. Hôm nay 02/12 → **Onshore**.
- Vai trò: Operations Supervisor, giàn khí; trình độ B2; tutor tên **Alex**.

## Phạm vi

**Có trong Phase 4:** hồ sơ + lịch hitch (Cài đặt), chế độ tự động/đổi tay, 12 chủ đề mặc định + chủ đề tự tạo + Free talk, hội thoại 2 lời gọi song song, góp ý 4 chiều + độ khắt khe, Nói lại (ghi âm tối đa 60 s), Lưu cụm từ, tổng kết + ghi chú đề xuất (checkbox, chỉ lưu mục được chọn), XP tutor, mục E-Tutor ở Sidebar.

**Để Phase 5:** nhật ký công việc offshore, trang quản lý ghi chú, đưa ghi chú vào ngữ cảnh, Current news có tìm kiếm, "Diễn tập trước ca". (Phase 4 vẫn **lưu** ghi chú được duyệt; `buildContext` đã có tham số `notes` để Phase 5 chỉ việc truyền vào.)

## Quyết định (Claude đề xuất, duyệt cùng plan)

1. XP tutor theo nguyên tắc "thành tích thật" của Phase 1:
   - Lượt nói ≥ 5 từ: 2 XP (+1 nếu verdict `great`); lượt < 5 từ: 0.
   - Nói lại đạt ≥ 85 %: 3 XP, **mỗi tin nhắn chỉ thưởng 1 lần** (trần ngày 30).
   - Hoàn thành buổi (≥ 6 lượt có nghĩa và bấm Kết thúc): 15 XP (+10 nếu điểm tổng kết ≥ 80).
2. Tutor reply tối đa 4 câu, luôn kết thúc bằng một câu hỏi mở; không sửa lỗi trong reply (đã có feedback riêng).
3. Mặc định độ khắt khe góp ý: **normal**.
4. URL phiên: `/tutor/[sessionId]` (mở lại phiên cũ từ "Phiên gần đây").
5. Lịch sử gửi cho LLM: 12 tin nhắn gần nhất; ngữ cảnh hồ sơ + chủ đề ≤ ~1.500 token.

## Review Focus

1. Feedback lỗi/timeout → câu trả lời của tutor vẫn hiện, vẫn được đọc; nhãn góp ý hiện "Chưa có góp ý · Thử lại" (kiểm tra tay Task 6, test thứ tự xử lý ở Task 3).
2. Câu có thuật ngữ (PTW, MoC, PSV, SCSSSV, DOR, TAR) → `corrected/natural/concise/professional` giữ nguyên các thuật ngữ (test prompt có quy tắc + kiểm tra tay bằng 3 câu mẫu ở Task 6).
3. Đổi ngày qua mốc hitch (08/12 → 09/12) → chế độ tự đổi sang Offshore; override tay được ưu tiên; xoá override về lại tự động (test Task 1).
4. Ollama tắt giữa buổi → báo lỗi + nút "Chuyển sang Cloud", gửi lại đúng lượt (dùng lại cơ chế Phase 2).
5. Bấm "Nói lại" khi tutor đang đọc → giọng dừng; điểm Nói lại chỉ cộng XP lần đạt đầu tiên của tin nhắn đó (test Task 2).

---

## File Structure

```
src/lib/tutor/types.ts        TutorProfile, TutorMode, TutorTopic, TutorMessage, TurnFeedback, TutorSummary, Strictness, Register
src/lib/tutor/mode.ts         currentMode(profile, today), hitchInfo(profile, today) → { mode, dayOf, daysLeft, nextSwitch }
src/lib/tutor/topics.ts       DEFAULT_TOPICS (6 onshore + 6 offshore), topicById
src/lib/tutor/prompts.ts      buildReplyPrompt, buildFeedbackPrompt, buildSummaryPrompt, trimHistory, addressRule
src/lib/tutor/profile.ts      PROFILE_KEY, DEFAULT_PROFILE (Tùng, hitch 2026-11-18), useTutorProfile()
src/lib/xp.ts                 + tutorTurnXp, tutorRetryXp, tutorSessionXp
src/app/api/tutor/reply/route.ts, feedback/route.ts, summary/route.ts
src/app/tutor/page.tsx                      chế độ, engine, chủ đề, phiên gần đây, TreeCard mini
src/app/tutor/[id]/page.tsx + TutorChatView.tsx
src/components/tutor/FeedbackChip.tsx, FeedbackPanel.tsx, RetryRecorder.tsx, TopicGrid.tsx, ModeSwitch.tsx, TutorSummaryCard.tsx
src/hooks/useRecorder.ts      + option maxSeconds (mặc định 30, E-Tutor 60)
src/app/settings/page.tsx     + mục "Hồ sơ E-Tutor" (tên, vai trò, nơi làm, trình độ, mục tiêu, lịch hitch, độ khắt khe, tên tutor)
src/components/Sidebar.tsx    + "E-Tutor" (GraduationCap) dưới Trang chủ
tests/tutor-mode.test.ts, tests/tutor-prompts.test.ts, tests/xp.test.ts (bổ sung)
```

---

### Task 1: Kiểu, hồ sơ, chế độ theo hitch

**Interfaces — Produces:**
```ts
type TutorMode = "onshore" | "offshore"; type Strictness = "light" | "normal" | "strict"; type Register = "casual" | "professional" | "formal";
interface TutorProfile { name; role; workplace; level: "B1"|"B2"|"C1"; goals_vi; tutorName;
  hitch: { startDate: string; onDays: number; offDays: number; firstIs: TutorMode } | null;
  modeOverride: TutorMode | null; strictness: Strictness }
currentMode(p: TutorProfile, today: string): TutorMode
hitchInfo(p, today): { mode: TutorMode; dayOf: number; length: number; daysLeft: number; nextSwitch: string } | null
DEFAULT_PROFILE   // Tùng, Operations Supervisor, offshore gas platform, B2, Alex, hitch 2026-11-18 21/21 onshore, normal
useTutorProfile(): [TutorProfile, (p: Partial<TutorProfile>) => void]   // useStored "ewl-tutor-profile"
```
- [ ] Step 1: `tests/tutor-mode.test.ts`: 2026-11-18 → onshore (ngày 1/21); 2026-12-02 → onshore, `daysLeft` = 7, `nextSwitch` = "2026-12-09"; 2026-12-08 → onshore; 2026-12-09 → offshore (ngày 1/21); 2026-12-29 → offshore; 2026-12-30 → onshore; ngày **trước** `startDate` vẫn tính đúng chu kỳ lùi (2026-11-17 → offshore); `modeOverride` thắng lịch; `hitch: null` → onshore khi không override; `firstIs: "offshore"` đảo chiều.
- [ ] Step 2: FAIL → Step 3: cài đặt → Step 4: PASS.
- [ ] Step 5: Settings → mục "Hồ sơ E-Tutor": các trường trên, ngày bắt đầu hitch (input date), số ngày on/off, hitch đầu là bờ/giàn, dòng xem trước "Hôm nay: Onshore — ngày 15/21, còn 7 ngày đến 09/12 (ra giàn)".

### Task 2: Chủ đề, prompt, XP tutor

**Interfaces — Produces:**
```ts
interface TutorTopic { id; mode: TutorMode; title; title_vi; angle; register: Register; openers: string[]; custom?: boolean }
DEFAULT_TOPICS: TutorTopic[]  // onshore: ai-tech, growth-habits, leadership, football, current-news (người dùng tự kể/dán tin), free-onshore
                              // offshore: daily-ops (done/ongoing/planned), people-mgmt, reporting (formal), meetings, safety-talk, free-offshore
trimHistory(msgs: {role; text}[], max = 12): {role; text}[]
addressRule(register: Register): string     // casual → "Tùng" + buddy/mate/my friend/brother thỉnh thoảng; professional/formal → chỉ "Tùng"
buildReplyPrompt({ profile, topic, mode, history, notes? }): { system: string; user: string }
buildFeedbackPrompt({ profile, topic, utterance, previousTutorLine, strictness }): { system: string; user: string }
buildSummaryPrompt({ profile, topic, mode, history }): { system: string; user: string }
// xp.ts
tutorTurnXp(words: number, verdict: "great" | "good" | "fix" | null): number      // <5 từ → 0; 2 (+1 great)
tutorRetryXp(accuracy: number, alreadyRewarded: boolean): number                    // ≥85 & chưa thưởng → 3
tutorSessionXp(meaningfulTurns: number, score: number): number                      // <6 → 0; 15 (+10 nếu ≥80)
```
- Prompt dùng nội dung đề xuất trong spec mục 5, thêm: quy tắc xưng hô; danh sách lỗi cần soát (mạo từ, trợ động từ, dạng động từ, dạng từ, thì, giới từ, trật tự từ) — bài học từ Phase 2; "keep technical terms and acronyms exactly"; `concise` chỉ khi câu gốc > 12 từ và rút được ≥ 20 %; `professional` theo register của chủ đề.
- [ ] Step 1: `tests/tutor-prompts.test.ts`: reply prompt chứa tên Tùng, tutorName, tiêu đề chủ đề, chế độ; offshore prompt chứa "Never invent facts"; `trimHistory` 20 tin → 12 tin cuối; feedback prompt chứa từng viết tắt đã nêu và quy tắc "unchanged", chứa register và strictness; `addressRule("casual")` nhắc "buddy", `addressRule("formal")` không có "buddy"; `DEFAULT_TOPICS` có 6+6, id duy nhất, mọi chủ đề có ≥ 1 opener.
- [ ] Step 2: bổ sung `tests/xp.test.ts`: `tutorTurnXp(4,"great")===0`, `(5,"good")===2`, `(8,"great")===3`; `tutorRetryXp(90,false)===3`, `(90,true)===0`, `(80,false)===0`; `tutorSessionXp(5,95)===0`, `(6,70)===15`, `(6,80)===25`.
- [ ] Step 3: FAIL → Step 4: cài đặt (thêm `DAILY_CAPS.tutor_retry = 30` đã có) → Step 5: PASS.

### Task 3: Routes `/api/tutor/*`

- `POST /api/tutor/reply` `{ profile, topic, mode, history, engine }` → `{ reply, reply_vi }` (tier `main`, temperature 0.8, header `X-LLM-Provider`).
- `POST /api/tutor/feedback` `{ profile, topic, utterance, previousTutorLine, strictness, engine }` → `TurnFeedback` (tier `main`, temperature 0.2). Schema: `verdict`, `correction` (object|null: corrected, explanation_vi), `natural`, `concise`, `professional` (string|null), `tips_vi` (≤ 2), `scores` {grammar, vocabulary, clarity, register: 0–5}, `phrases` (≤ 2 {en, vi}).
- `POST /api/tutor/summary` `{ profile, topic, mode, history, engine }` → `TutorSummary` `{ score, overall_vi, strengths_vi[], recurring_mistakes[{pattern_vi, example, corrected}], phrases[{en, vi}] ≤ 6, notes_suggested: string[] ≤ 5 }` (ghi chú: sự thật hữu ích về Tùng/công việc rút ra từ buổi, tiếng Anh ngắn).
- Lỗi dùng `errorResponse` (LOCAL_DOWN/QUOTA như Phase 2).
- [ ] Step 1: Kiểm tra tay bằng `curl` trên cả `engine: local` và `cloud`: reply < 3 s (local, model đã nạp), feedback hợp lệ theo schema, summary hợp lệ.
- [ ] Step 2: Câu thử thuật ngữ: *"yesterday we was isolating the PSV for the TAR but MoC not approve yet so PTW is hold"* → `correction.corrected` vẫn chứa PSV, TAR, MoC, PTW và sửa đúng ngữ pháp (cả 2 engine).
- [ ] Step 3: `npm run build` PASS.

### Task 4: Trang `/tutor`

- [ ] Step 1: `ModeSwitch`: hai nút Onshore/Offshore + "Tự động theo hitch (còn N ngày)"; đổi tay ghi `modeOverride`; nút "Về tự động".
- [ ] Step 2: Đèn engine (Local/Cloud như Phase 2, link sang Cài đặt), TreeCard mini, `TopicGrid` lọc theo chế độ (chủ đề mặc định + chủ đề tự tạo trong `db.tutorTopics`) + nút "Tạo chủ đề" (tiêu đề, góc nhìn, register).
- [ ] Step 3: Bấm chủ đề → tạo `TutorSessionRow { id: uuid, mode, topicId, engine, messages: [], createdAt, updatedAt }` → `/tutor/{id}`. "Phiên gần đây": 8 phiên mới nhất (chủ đề, ngày, số lượt, điểm nếu đã tổng kết) → mở lại.
- [ ] Step 4: Sidebar thêm "E-Tutor" (icon `GraduationCap`) ngay dưới Trang chủ; `active` khớp `/tutor`.

### Task 5: Màn hội thoại `/tutor/[id]`

**Interfaces — Produces:**
```ts
interface TutorMessage { id: string; role: "tutor" | "user"; text: string; vi?: string;
  feedback?: TurnFeedback | null; feedbackState?: "loading" | "error"; retryBest?: number; retryRewarded?: boolean }
```
- [ ] Step 1: Mở phiên: nếu chưa có tin nhắn → tutor mở đầu bằng `opener` ngẫu nhiên của chủ đề (thay tên bằng "Tùng"), đọc bằng `speak()`; làm nóng model local (Phase 2).
- [ ] Step 2: Mỗi lượt (micro tối đa **60 s** qua `useRecorder({ maxSeconds: 60 })`, hoặc gõ): thêm tin nhắn user → gọi `reply` và `feedback` **song song**. `reply` xong → thêm tin tutor + `speak()`; `feedback` xong → gắn vào tin user (theo `id`), lỗi → `feedbackState: "error"` + nút Thử lại chỉ gọi lại feedback. Lưu phiên vào Dexie sau mỗi thay đổi. Cộng XP `tutorTurnXp` khi feedback về.
- [ ] Step 3: `FeedbackChip` dưới bong bóng user: `✓ Tốt` / `✎ 1 lỗi` / `★ Có cách hay hơn` (màu theo verdict; "Đang góp ý…" khi loading). Bấm → `FeedbackPanel` với tab **Sửa lỗi | Tự nhiên | Ngắn gọn | Chuyên nghiệp** (ẩn tab rỗng), điểm 4 tiêu chí nhỏ, `tips_vi`; mỗi tab có 🔊 Nghe (`speak`), 🎤 **Nói lại** (`RetryRecorder`: dừng giọng tutor, ghi âm, `scoreSentence(target, heard)`, hiện % + chip từ, ≥ 85 % → "Đạt!" + `tutorRetryXp` lần đầu), 🔖 Lưu (`addVocab` kind "sentence", meaning = explanation/tips).
- [ ] Step 4: Lỗi `LOCAL_DOWN` ở `reply` → nút "Chuyển sang Cloud" gửi lại lượt (như ChatView Phase 2). Không có ô "gợi ý câu trả lời" như "Nói với AI": tutor hỏi mở để Tùng tự diễn đạt.
- [ ] Step 5: **Kết thúc** → `summary` → `TutorSummaryCard`: điểm, nhận xét, điểm mạnh, lỗi lặp lại (mẫu + ví dụ + sửa), cụm nên học (Lưu từng cụm), **ghi chú đề xuất** dạng checkbox (mặc định không chọn) + nút "Lưu ghi chú đã chọn" → `db.tutorNotes` `{ id: uuid, mode, text, createdAt, sessionId }`; XP nhận được trong buổi (tổng các sự kiện có `meta.sessionId`) + `tutorSessionXp`.

### Task 6: Kiểm thử tổng

- [ ] Step 1: `npx vitest run`, `npm run lint`, `npm run build` → PASS.
- [ ] Step 2: Kiểm tra tay (cổng 3210), engine **Local** rồi **Cloud**:
  - Buổi **Onshore – Football** ≥ 6 lượt (gõ phím thay micro): tutor trả lời tự nhiên, có xưng hô thân mật; góp ý hiện dạng chip, mở được 4 tab; Nói lại (mô phỏng bằng transcript nếu không có micro); tổng kết; lưu 1 ghi chú; XP tăng đúng.
  - Buổi **Offshore – Reporting** (đổi tay sang Offshore) với 3 câu có PSV/MoC/PTW/DOR: thuật ngữ giữ nguyên; register Formal ở tab Chuyên nghiệp; tutor chỉ gọi "Tùng".
  - Tắt Ollama giữa buổi → "Chuyển sang Cloud" gửi lại đúng lượt; feedback lỗi giả lập (chặn route bằng engine sai) → reply vẫn hiện.
  - Mở lại phiên từ "Phiên gần đây" → đủ tin nhắn và góp ý.
- [ ] Step 3: Dọn dữ liệu thử; báo chủ dự án; commit khi được yêu cầu.

---

**Ngoài phạm vi:** Phase 5 (nhật ký công việc, quản lý ghi chú + đưa vào ngữ cảnh, Current news có tìm kiếm, Diễn tập trước ca), Phase 6 (chỉ số trôi chảy).
