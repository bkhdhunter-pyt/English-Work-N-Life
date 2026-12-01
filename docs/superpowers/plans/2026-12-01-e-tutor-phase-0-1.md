# E-Tutor Phase 0 + 1 — Dọn nền, XP & Cây tri thức — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sửa nền (file env mẫu, sao lưu gộp an toàn giữa thiết bị, ảnh cây tối ưu, danh ngôn), rồi thêm sổ cái XP, 100 level và cây tri thức lớn dần theo thành tích thật.

**Architecture:** Quy tắc XP/level/cây là hàm thuần trong `src/lib/xp.ts` (Vitest). Sự kiện XP ghi vào bảng Dexie `xpEvents` với khoá chuỗi ngẫu nhiên, nên sao lưu/khôi phục giữa máy tính và điện thoại gộp được mà không đè nhau. Các hoạt động sẵn có gọi `awardXp()` ở những điểm "đạt thành tích lần đầu" hoặc "tiến bộ so với chính mình".

**Tech Stack:** Next.js 16, Dexie 4 (+ `fake-indexeddb` để test), Vitest, `sharp` (script tối ưu ảnh, devDependency).

**Spec:** `docs/superpowers/specs/2026-12-01-e-tutor-design.md` · **Roadmap:** `docs/superpowers/plans/2026-12-01-e-tutor-roadmap.md`

## Global Constraints

- Giao diện tiếng Việt; key chỉ đọc ở server; không commit git trừ khi chủ dự án yêu cầu.
- Next.js 16: tra `node_modules/next/dist/docs/` trước khi viết route/page (AGENTS.md).
- Không phá v1: mọi trang/route cũ chạy như trước. Import được file sao lưu v1.
- Logic thuần trong `src/lib/*`, TDD (test viết trước, thấy đỏ rồi mới viết code).
- Không xoá/ghi đè ảnh gốc `levels/`. Ảnh gốc và `Encouragement.docx` **không** đưa lên Git (thêm vào `.gitignore`); chỉ commit `public/levels/*.webp` và `src/lib/quotes.ts`.
- Dexie: giữ nguyên `version(1)`, thêm `version(2)`.
- Cây bắt đầu ở **level 1, 0 XP** (không quy đổi lịch sử luyện cũ).
- XP thưởng **thành tích và tiến bộ thật**, không thưởng lặp lại vô ích: một câu chỉ cho XP "đạt" lần đầu đạt mốc, và cho XP "tiến bộ" khi vượt kỷ lục cũ của chính câu đó.
- Không bao giờ trừ XP.

## Quyết định đã chốt với chủ dự án (2026-12-01)

1. Danh ngôn trong `Encouragement.docx` (100 câu): mỗi ngày một câu trên thẻ cây, kèm một câu trong modal đổi hình cây.
2. Ảnh gốc không lên GitHub; chỉ WebP < 3 MB.
3. Level 1 từ đầu; XP dựa trên thành tích và tiến bộ thực tế.
4. Engine local: Gemma 4 12B, chọn LM Studio hay Ollama ở Phase 2 (ngoài phạm vi plan này).

## Điều chỉnh so với spec (Claude đề xuất, đã báo chủ dự án)

| Spec | Plan | Lý do |
|---|---|---|
| `XpEvent.id++`, `tutorSessions/tutorNotes ++id` | Khoá chuỗi `crypto.randomUUID()` | `++id` trùng số giữa 2 thiết bị → khôi phục bị đè/lỗi |
| Shadowing: mỗi câu ≥ 80 % → 1 XP | Chỉ lần **đầu** câu đó đạt ≥ 80 % → 2 XP; vượt kỷ lục cũ ≥ 10 điểm → 1 XP | "Thành tích, tiến bộ thật"; chặn cày một câu |
| Dictation: câu đúng → 1 | Lần **đầu** câu đó đạt 100 % → 2 XP; nếu đạt 100 % ngay lần gõ đầu tiên của câu → +1 | như trên |
| Nói với AI: 10 + 1/lượt | 10 + 1/lượt (tối đa 10) + 5 nếu điểm tổng kết ≥ 80 | thưởng chất lượng |
| (không có) | Lên level → toast kèm danh ngôn | quyết định 1 |

Phần còn lại giữ đúng spec: đường cong `50 + 10·L`, trần theo ngày, quá 200 XP/ngày tính 50 %, 1 lần đóng băng chuỗi/tuần, ảnh theo ngưỡng.

## Review Focus

1. Khôi phục file sao lưu **điện thoại → máy tính** khi hai bên có từ vựng trùng và id trùng → không lỗi, không mất từ, giữ bản đã ôn nhiều hơn (test ở Task 3).
2. Khôi phục **cùng một file hai lần** → XP và số phút luyện không bị nhân đôi (test ở Task 3).
3. Import file sao lưu **v1** vào app v2 → chạy, XP = 0 (test ở Task 3).
4. Level 1–100 đều trỏ tới ảnh có thật trong `public/levels/` (test ở Task 4 + Task 2).
5. Qua nửa đêm khi đang luyện → XP ghi vào đúng ngày mới; trần ngày tính lại (test ở Task 4 qua `date` tham số).

---

## File Structure

```
.env.local.example                     sửa dòng dính chữ
.gitignore                             + levels/, Encouragement.docx
scripts/optimize-levels.mjs            levels/*.png → public/levels/lv{N}.webp (600 px)
scripts/extract-quotes.py              Encouragement.docx → src/lib/quotes.ts (chạy 1 lần)
public/levels/lv{1..9,10,15,…,60,70,80,90,100}.webp   24 file
src/lib/quotes.ts                      QUOTES: {text, author?, group}[] (100), quoteOfDay(date)
src/lib/db.ts                          version(2); mergeImport(); xpEvents; bảng tutor khai báo trước
src/lib/xp.ts                          hàm thuần: level, stage, quy tắc ngày, chuỗi có đóng băng
src/lib/xp-store.ts                    awardXp(), useXp() (client)
src/components/TreeCard.tsx            thẻ cây (đầy đủ / thu nhỏ)
src/components/XpToaster.tsx           toast lên level + modal đổi hình cây (lắng nghe sự kiện)
tests/db-merge.test.ts, tests/xp.test.ts, tests/quotes.test.ts, tests/levels-assets.test.ts
```

---

### Task 1: Dọn file env mẫu, .gitignore, xoá bản spec trùng

**Files:** `.env.local.example`, `.gitignore`, xoá `docs/superpowers/plans/2026-12-01-e-tutor-design.md` (giống hệt bản trong `specs/`).

- [ ] Step 1: Tách `GEMINI_FAST_MODEL=gemini-3.8-flash# Mã truy cập…` thành hai dòng; đảm bảo file kết thúc bằng xuống dòng.
- [ ] Step 2: Thêm `levels/` và `Encouragement.docx` vào `.gitignore`.
- [ ] Step 3: Kiểm tra: `grep -c "^APP_PASSCODE=$" .env.local.example` → `1`; `git status --short` không còn `levels/`, `Encouragement.docx`.

### Task 2: Ảnh cây WebP

**Files:** `scripts/optimize-levels.mjs`, `public/levels/*.webp`, `tests/levels-assets.test.ts`, `package.json` (script `levels:optimize`, devDependency `sharp`).

**Interfaces — Produces:** file `public/levels/lv{N}.webp` với N ∈ `STAGES` (Task 4).

- [ ] Step 1: Test `tests/levels-assets.test.ts`: với mỗi N trong `[1..9,10,15,20,25,30,35,40,45,50,55,60,70,80,90,100]` tồn tại `public/levels/lv{N}.webp`; tổng dung lượng < 3 MB; không có file thừa.
- [ ] Step 2: Chạy → FAIL (thư mục chưa có).
- [ ] Step 3: Script đọc `levels/*.png`, lấy số từ tên (`lv30.png`, `lv35+.png` → 30, 35), `sharp(...).resize({ width: 600 }).webp({ quality: 80 })`; không đụng file gốc.
- [ ] Step 4: `npm run levels:optimize` rồi chạy test → PASS. Mở 2–3 ảnh xem bằng mắt.

### Task 3: Sao lưu gộp an toàn giữa thiết bị + Dexie v2

**Files:** `src/lib/db.ts`, `tests/db-merge.test.ts`, devDependency `fake-indexeddb`.

**Interfaces — Produces:**
- `db.version(2).stores({ ...v1, xpEvents: "id, date, source, at", tutorTopics: "id, mode", tutorSessions: "id, mode, topicId, updatedAt", workLog: "date", tutorNotes: "id, mode, createdAt" })`
- `XpEvent = { id: string; at: number; date: string; source: XpSource; amount: number; meta?: Record<string, string | number> }`
- `exportAll()` → JSON `version: 2`, có `xpEvents` và các bảng tutor.
- `importAll(json)` gộp theo khoá tự nhiên:
  - `lessons` theo `id`: giữ bản có nhiều câu đã dịch hơn.
  - `progress` theo `[lessonId+mode]`: `scores` lấy max từng câu; `current` theo `updatedAt` mới hơn.
  - `vocab` theo `key`: nếu đã có → giữ bản có `reps + lapses` lớn hơn (hoà → `due` muộn hơn), giữ `id` cục bộ; nếu chưa có → thêm mới **không mang `id` cũ**.
  - `practice` theo `[date+activity]`: lấy **max** (khôi phục lại cùng file không nhân đôi).
  - `conversations`: bỏ qua nếu đã có bản cùng `scenarioId` + `createdAt`; nếu không thì thêm mới không mang `id` cũ.
  - `scenarios`, `tutorTopics` theo `id`; `xpEvents`, `tutorSessions`, `tutorNotes` theo `id` chuỗi (bulkPut, idempotent); `workLog` theo `date` (bản `updatedAt` mới hơn).
  - File v1 (không có `version` hoặc `version: 1`) vẫn nhận.

- [ ] Step 1: Test (dùng `fake-indexeddb/auto`, mỗi test `db.delete()` rồi `db.open()`):
  - `"restoring another device's backup keeps both vocab lists"`: máy A có `{id:1,key:"deadline"}`, file từ B có `{id:1,key:"colleague"}` và `{id:2,key:"deadline",reps:5}` → sau import có 2 thẻ, `deadline.reps === 5`, không lỗi.
  - `"restoring the same file twice does not double practice minutes or XP"`: import 2 lần → `practice` và tổng `xpEvents.amount` giữ nguyên.
  - `"progress scores merge by best score"`: A `{0:70,1:90}`, file `{0:85}` → `{0:85,1:90}`.
  - `"imports a v1 backup"`: file không có `xpEvents` → không lỗi, `xpEvents.count() === 0`.
  - `"export then import round-trips XP"`.
- [ ] Step 2: Chạy → FAIL.
- [ ] Step 3: Cài đặt trong `db.ts` (một transaction `rw` trên các bảng liên quan).
- [ ] Step 4: `npx vitest run` → PASS toàn bộ.

### Task 4: Hàm thuần XP / level / cây / chuỗi

**Files:** `src/lib/xp.ts`, `tests/xp.test.ts`

**Interfaces — Produces:**
```ts
type XpSource = "shadow_master" | "shadow_improve" | "dictation_master" | "dictation_first_try"
  | "vocab_review" | "speaking_complete" | "daily_first" | "streak_7"
  | "tutor_turn" | "tutor_retry" | "tutor_session";            // tutor_* dùng ở Phase 4
STAGES: number[]                                              // [1..9,10,15,…,60,70,80,90,100]
needForLevel(L): number                                       // 50 + 10·L, L = 1…99
levelFromXp(total): { level; intoLevel; needed; totalForNext; stage; nextStage: number | null; nextStageLevel: number | null }
stageForLevel(L): number                                      // ngưỡng lớn nhất ≤ L
stageImage(stage): string                                     // `/levels/lv${stage}.webp`
DAILY_CAPS: Partial<Record<XpSource, number>>                 // theo bảng dưới
grantAmount(todayEvents: {source; amount}[], source, base): number
streakWithFreeze(dates: string[], today: string): { days: number; frozeThisWeek: boolean }
```
Bảng thưởng (base): `shadow_master 2` (trần 40) · `shadow_improve 1` (trần 20) · `dictation_master 2` (trần 30) · `dictation_first_try 1` (trần 15) · `vocab_review 1` mỗi 2 thẻ (trần 20) · `speaking_complete 10 + min(lượt,10) + (điểm ≥ 80 ? 5 : 0)` · `daily_first 5` (trần 5) · `streak_7 20`. Trần tính trên tổng `amount` đã nhận của nguồn đó trong ngày; tổng ngày > 200 → phần vượt × 0,5 (làm tròn xuống, tối thiểu 0).

- [ ] Step 1: Test:
  - `levelFromXp(59).level === 1`, `levelFromXp(60).level === 2`, `levelFromXp(900).level === 10`, `levelFromXp(54_450).level === 100`, `levelFromXp(10_000_000)` → level 100, `needed === 0`.
  - `stageForLevel` cho mọi L 1…100 ∈ `STAGES` và `stageForLevel(64) === 60`, `stageForLevel(30) === 30`, `stageForLevel(99) === 90`.
  - `grantAmount`: trần `shadow_master` (đã có 39 → base 2 → 1; đã có 40 → 0); tổng ngày 199 + base 10 → 1 + 4 = 5; `daily_first` lần 2 → 0.
  - `streakWithFreeze`: chuỗi 5 ngày có 1 ngày trống trong tuần → vẫn tính liên tục; 2 ngày trống trong cùng tuần → đứt; ngày trống tuần sau dùng được lượt đóng băng mới.
- [ ] Step 2: Chạy → FAIL. Step 3: Cài đặt. Step 4: PASS.

### Task 5: `awardXp`, `useXp`, gắn vào hoạt động

**Files:** `src/lib/xp-store.ts`, sửa `src/lib/db.ts` (`saveScore` trả về điểm cũ), `ShadowingPanel.tsx`, `DictationPanel.tsx`, `Flashcards.tsx`, `ChatView.tsx`

**Interfaces — Produces:**
```ts
saveScore(lessonId, mode, index, score): Promise<{ previous: number | undefined }>   // trước đây Promise<void>
awardXp(source: XpSource, base: number, meta?): Promise<{ amount: number; before: LevelInfo; after: LevelInfo }>
  // tự ghi thêm daily_first nếu là sự kiện đầu ngày, và streak_7 khi chuỗi đạt bội số 7; phát window event "ewl-xp"
useXp(): { total: number; today: number; info: LevelInfo; lastPracticeDate: string | null } | undefined
```
- Shadowing: sau `saveScore` → `previous === undefined || previous < 80` và điểm ≥ 80 → `shadow_master 2`; `previous !== undefined` và điểm ≥ `previous + 10` → `shadow_improve 1`.
- Dictation: `previous < 100` và điểm = 100 → `dictation_master 2`; nếu đó là lần kiểm tra đầu tiên của câu trong lượt này (chưa bấm kiểm tra/hiện từ trước) → `+ dictation_first_try 1`.
- Flashcards: đếm thẻ trong phiên, mỗi thẻ chẵn → `vocab_review 1`.
- ChatView `finish` sau khi có tổng kết → `speaking_complete` theo công thức.
- [ ] Step 1: Test `awardXp` với `fake-indexeddb`: sự kiện đầu ngày tạo thêm `daily_first`; ghi `date` theo ngày địa phương; trả `before/after` đúng khi vượt mốc level.
- [ ] Step 2: FAIL → Step 3: cài đặt → Step 4: PASS.
- [ ] Step 5: Kiểm tra tay: luyện 1 câu Shadowing (dùng câu gõ giả lập nếu không có micro) → bảng `xpEvents` có `shadow_master` + `daily_first`.

### Task 6: Danh ngôn

**Files:** `scripts/extract-quotes.py`, `src/lib/quotes.ts`, `tests/quotes.test.ts`

**Interfaces — Produces:** `QUOTES: { text: string; author?: string; group: string }[]`, `quoteOfDay(date: string): Quote`, `randomQuote(seed: number): Quote`.

- [ ] Step 1: Test: `QUOTES.length === 100`; không câu nào chứa `&amp;` hay ký tự `�`; `quoteOfDay("2026-12-01")` ổn định và khác `quoteOfDay("2026-12-02")`.
- [ ] Step 2: FAIL → Step 3: script đọc `word/document.xml`, tách tiêu đề nhóm (5 nhóm), câu có `" - "` thì tách tác giả, sửa ký tự hỏng (`character�that` → `character—that`), sinh `quotes.ts` → Step 4: PASS.

### Task 7: Giao diện cây

**Files:** `src/components/TreeCard.tsx`, `src/components/XpToaster.tsx`, sửa `src/app/page.tsx`, `src/components/Sidebar.tsx`, `src/app/layout.tsx`, `src/app/stats/page.tsx`

- [ ] Step 1: `TreeCard` (`variant="full" | "mini"`): ảnh `stageImage`, "Level L", thanh tiến độ `intoLevel/needed`, "Hình kế tiếp ở level X", XP hôm nay, danh ngôn trong ngày (bản full). Không luyện ≥ 3 ngày → `saturate-50` + dòng "Cây đang khát, luyện vài phút để tưới cây nhé". Level 100 → "Cây đã trưởng thành".
- [ ] Step 2: Trang chủ: TreeCard full ở đầu. Sidebar: TreeCard mini thay dòng chữ ở chân.
- [ ] Step 3: `XpToaster` gắn trong layout, nghe `ewl-xp`: lên level → toast "Lên level L!" + danh ngôn (tự ẩn 5 s); sang ảnh mới → modal ảnh phóng to dần + phát sáng (CSS keyframes, tôn trọng `prefers-reduced-motion`).
- [ ] Step 4: `/stats`: thêm ô "Level & tổng XP" và cột XP/ngày trong biểu đồ 7/30 ngày.
- [ ] Step 5: Kiểm tra trên trình duyệt: tạo sự kiện XP giả qua console (`awardXp`) để thấy toast, modal, đổi ảnh ở level 10.

### Task 8: Kiểm thử tổng

- [ ] Step 1: `npx vitest run` → PASS; `npm run lint` → 0 lỗi; `npm run build` → PASS.
- [ ] Step 2: Trên trình duyệt: luyện Shadowing/Dictation/flashcard/Nói với AI → XP tăng đúng bảng; sao lưu → xoá dữ liệu → khôi phục → XP, level, cây như cũ; khôi phục file v1 cũ → không lỗi.
- [ ] Step 3: Cập nhật README (mục Cây tri thức & XP, lệnh `npm run levels:optimize`).
- [ ] Step 4: Báo chủ dự án kiểm tra tay; commit khi được yêu cầu.

---

**Ngoài phạm vi (Phase 2 trở đi):** engine Local/Cloud. Ghi chú cho Phase 2: đề xuất **LM Studio** (đã có trong spec, hỗ trợ `response_format: json_schema` ổn định, có giao diện tải/đổi model); Ollama dùng được qua cùng lớp OpenAI-compatible (`http://localhost:11434/v1`) nên để làm tuỳ chọn cấu hình, không cần code riêng.
