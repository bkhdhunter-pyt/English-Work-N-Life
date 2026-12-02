# E-Tutor Phase 5 — Trí nhớ & bối cảnh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tutor "nhớ" và "biết bối cảnh": nhật ký công việc offshore (Done / Ongoing / Planned) được đưa vào hội thoại; ghi chú đã duyệt được quản lý và dùng làm trí nhớ; chủ đề **Current news** có bản tin mỗi ngày; chế độ **Diễn tập trước ca** để nói thử nội dung thật trước họp sáng, bàn giao ca, báo cáo lên bờ.

**Architecture:** Thêm **bối cảnh** (`context`) vào phiên E-Tutor và vào prompt (đã có chỗ cho `notes` từ Phase 4). Logic thuần (chọn nhật ký gần đây, chọn ghi chú, đọc RSS, dựng prompt diễn tập, cắt độ dài bối cảnh) trong `src/lib/tutor/*` có unit test. Tin tức lấy từ **RSS miễn phí** ở server, AI (Gemma hoặc Gemini) viết lại thành bản tin dễ nói; client cache theo ngày nên mỗi ngày chỉ một lời gọi AI.

**Tech Stack:** Next.js 16 route handlers, `generateJsonWith` (Phase 2), Dexie (`workLog`, `tutorNotes`, `cache` đã có), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-e-tutor-design.md` (mục 4, 6) · **Roadmap:** Phase 5

## Global Constraints

- Giao diện tiếng Việt; không commit trừ khi chủ dự án yêu cầu; Next.js 16: tra `node_modules/next/dist/docs/` trước khi viết route.
- Không phá Phase 1–4. Phiên E-Tutor cũ (không có `context`) vẫn mở được.
- Bối cảnh gửi cho LLM gọn: nhật ký ≤ 3 ngày, ghi chú ≤ 10, tin ≤ 1 bài; tổng phần bối cảnh ≤ 1.500 ký tự.
- Không bịa thông tin về giàn/người/con số: prompt offshore giữ quy tắc "Never invent facts".
- TDD cho `src/lib/tutor/*` mới.

## Khảo sát thực tế (2026-12-02)

| Hạng mục | Kết quả |
|---|---|
| Gemini **có** công cụ Google Search (cả 4 model, kể cả bản lite) | **429 RESOURCE_EXHAUSTED**: gói miễn phí của key không có lượt tìm kiếm |
| Gemini **không** dùng tìm kiếm | Chạy bình thường |
| RSS miễn phí (không cần key) | BBC Football 69 tin, BBC Technology 21, BBC World 25, VnExpress International 60, Google News "offshore oil gas" 61, Google News "artificial intelligence" 101 |

## Quyết định cần chủ dự án duyệt (Claude đề xuất)

1. **Tin tức dùng RSS thay cho Gemini Search** (spec mục 6): Search cần gói trả phí; RSS miễn phí, không giới hạn, và **chạy được cả với Gemma offline** (AI chỉ viết lại tin đã tải). Nguồn theo sở thích trong hồ sơ (mặc định): AI → BBC Technology + Google News AI; Football → BBC Football; Vietnam → VnExpress International; World → BBC World; Oil & gas → Google News "offshore oil gas". Vẫn giữ ô **dán bài báo** cho bài bạn tự chọn.
2. **Diễn tập trước ca** là 3 "chủ đề diễn tập" trong chế độ Offshore, tutor **đóng vai người nghe thật** và hỏi lại như ngoài đời:
   - **Morning meeting** — người nghe: OIM và trưởng các bộ phận.
   - **Shift handover** — người nghe: supervisor ca kế tiếp.
   - **Report to onshore** — người nghe: Operations Manager trên bờ, qua điện thoại.
   Trước khi bắt đầu có ô ghi nhanh ý chính (tuỳ chọn). Tổng kết buổi diễn tập có thêm **bản hoàn chỉnh** (bài nói đã sửa, văn phong chuyên nghiệp/trang trọng) để đọc lại hoặc lưu.
3. **Nhật ký công việc** nhập nhanh theo ngày trên trang E-Tutor (chế độ Offshore), mỗi dòng một mục. Chủ đề **Daily operations** mở đầu bằng việc hỏi về mục "Planned" hôm qua / "Ongoing" gần nhất.
4. **Ghi chú**: trang `/tutor/notes` (xem, sửa, xoá, thêm tay, lọc Onshore/Offshore). 10 ghi chú mới nhất **cùng chế độ** được đưa vào mỗi lời gọi reply.

## Review Focus

1. Không có nhật ký/ghi chú/tin → tutor vẫn chạy như Phase 4 (test Task 1, 2, 5).
2. RSS lỗi/mất mạng → hiện "Chưa tải được tin" + ô dán bài báo; không treo (timeout 8 s mỗi nguồn) (test Task 3, kiểm tra tay Task 6).
3. Bản tin chỉ gọi AI **1 lần/ngày** (cache `news:YYYY-MM-DD`); bấm "Làm mới" mới gọi lại (kiểm tra tay Task 6).
4. Ghi chú/nhật ký dài hoặc nhiều → bối cảnh bị cắt gọn, không vượt 1.500 ký tự (test Task 1).
5. Sao lưu/khôi phục mang theo nhật ký và ghi chú (đã có trong `EXPORT_TABLES` từ Phase 1) — kiểm tra lại bằng test round-trip.

---

## File Structure

```
src/lib/tutor/context.ts      recentWorkLog, workLogContext, notesForContext, clampContext, workLogOpener
src/lib/tutor/rss.ts          parseRss(xml) → NewsItem[], FEEDS theo sở thích, pickFresh(items, now, hours)
src/lib/tutor/topics.ts       + REHEARSAL_TOPICS (rehearsal: { audience, goal })
src/lib/tutor/types.ts        TutorTopic.rehearsal?, TutorSession.context?, TutorProfile.interests, TutorSummary.model_answer?, WorkLogEntry, TutorNote, NewsItem, NewsDigest
src/lib/tutor/prompts.ts      buildReplyPrompt(+context, rehearsal persona), buildSummaryPrompt(+model_answer cho diễn tập)
src/lib/tutor/schemas.ts      SUMMARY_SCHEMA + model_answer (string|null); NEWS_SCHEMA
src/app/api/tutor/reply/route.ts, summary/route.ts   nhận context/notes
src/app/api/tutor/news/route.ts                      POST {interests, engine} → NewsDigest
src/app/tutor/page.tsx        + WorkLogPanel (offshore), + mục Diễn tập trước ca, + link "Ghi chú của tutor"
src/app/tutor/notes/page.tsx  quản lý ghi chú
src/app/tutor/[id]/TutorChatView.tsx  + NewsPicker (current-news), + ô ý chính (diễn tập), gửi context/notes, hiện bản hoàn chỉnh
src/components/tutor/WorkLogPanel.tsx, NewsPicker.tsx
src/components/tutor/ProfileSettings.tsx  + sở thích tin tức
tests/tutor-context.test.ts, tests/tutor-rss.test.ts, tests/tutor-prompts.test.ts (bổ sung), tests/db-merge.test.ts (bổ sung)
```

---

### Task 1: Nhật ký, ghi chú, cắt bối cảnh (hàm thuần)

**Interfaces — Produces:**
```ts
interface WorkLogEntry { date: string; done: string[]; ongoing: string[]; planned: string[]; notes?: string; updatedAt: number }
interface TutorNote { id: string; mode: TutorMode; text: string; createdAt: number; sessionId?: string }
recentWorkLog(rows: WorkLogEntry[], today: string, days = 3): WorkLogEntry[]          // mới nhất trước, bỏ ngày tương lai, bỏ entry rỗng
workLogContext(rows: WorkLogEntry[]): string                                        // "2026-12-10 — Done: …; Ongoing: …; Planned: …"
workLogOpener(rows: WorkLogEntry[], name: string, today: string): string | null     // ưu tiên Planned của hôm qua, rồi Ongoing gần nhất
notesForContext(notes: TutorNote[], mode: TutorMode, max = 10): string[]            // cùng chế độ, mới nhất trước
clampContext(parts: string[], maxChars = 1500): string                              // ghép theo thứ tự, cắt ở ranh giới dòng
```
- [ ] Step 1: `tests/tutor-context.test.ts`: chỉ lấy 3 ngày gần nhất và không lấy ngày sau hôm nay; entry toàn mảng rỗng bị bỏ; `workLogContext` đúng định dạng và giữ nguyên viết tắt (PSV, MoC); opener dùng "Planned" của hôm qua khi có, không thì "Ongoing" gần nhất, không có gì → `null`; `notesForContext` lọc đúng chế độ, ≤ 10, mới nhất trước; `clampContext` với 3 khối dài → ≤ 1.500 ký tự, giữ trọn khối đầu nếu vừa.
- [ ] Step 2: FAIL → Step 3: cài đặt → Step 4: PASS.

### Task 2: Prompt có bối cảnh + diễn tập

**Interfaces — Produces:**
```ts
TutorTopic.rehearsal?: { audience: string; goal: string }
REHEARSAL_TOPICS: TutorTopic[]   // morning-meeting, shift-handover, report-onshore (mode offshore, register professional/formal)
buildReplyPrompt({ …, notes?, context? })   // context = nhật ký / tin / ý chính; rehearsal → persona người nghe
buildSummaryPrompt({ …, rehearsal? })       // rehearsal → yêu cầu model_answer: bài nói hoàn chỉnh của Tùng
TutorSummary.model_answer?: string | null
```
- Persona diễn tập: *"You are {audience}. {name} is rehearsing: {goal}. Listen like the real audience: ask one realistic follow-up question at a time (numbers, timelines, risks, who/what/when), keep it short, never lecture. Keep his acronyms."*
- [ ] Step 1: bổ sung `tests/tutor-prompts.test.ts`: reply có `context` → chứa nội dung bối cảnh và tiêu đề "Context"; không có → không có mục đó; reply diễn tập chứa `audience` và "follow-up", không chứa "buddy"; summary diễn tập chứa `model_answer`; `REHEARSAL_TOPICS` có 3 chủ đề offshore, id không trùng `DEFAULT_TOPICS`.
- [ ] Step 2: FAIL → Step 3: cài đặt (schema summary thêm `model_answer: string|null`; route `reply`/`summary` nhận `context`, `notes`) → Step 4: PASS.

### Task 3: Tin tức qua RSS

**Interfaces — Produces:**
```ts
interface NewsItem { title: string; summary: string; link: string; source: string; published: number; topic: string }
interface NewsDigest { date: string; items: { headline: string; summary: string; source: string; link: string; topic: string }[]; raw?: boolean }
parseRss(xml: string, topic: string, fallbackSource: string): NewsItem[]   // CDATA, thực thể HTML, bỏ thẻ trong description, Google News "Title - Source"
FEEDS: Record<"ai" | "football" | "vietnam" | "world" | "oilgas", { url: string; source: string }[]>
pickFresh(items: NewsItem[], now: number, hours = 48, perTopic = 3): NewsItem[]
POST /api/tutor/news { interests: string[], engine } → NewsDigest
  // tải song song (timeout 8 s/nguồn), lấy tin mới; AI viết 5 tin: headline ngắn + 2 câu tiếng Anh đơn giản (B2), giữ nguồn & link.
  // AI lỗi → trả { raw: true, items: tiêu đề + mô tả gốc }.  Không tải được nguồn nào → 503 { code: "NEWS_DOWN" }.
```
- [ ] Step 1: `tests/tutor-rss.test.ts` với XML mẫu (fixture trong test): RSS BBC có CDATA → đúng title/summary/link/ngày; Google News "Headline - Reuters" → `title` "Headline", `source` "Reuters"; `&amp;` `&#39;` được giải mã; description có `<a>`/`<img>` → chỉ còn chữ; `pickFresh` bỏ tin cũ hơn 48 h, ≤ 3 tin/chủ đề, mới nhất trước.
- [ ] Step 2: FAIL → Step 3: cài đặt → Step 4: PASS.
- [ ] Step 5: Kiểm tra tay: `POST /api/tutor/news` với engine `local` và `cloud` → 5 tin hợp lệ, ghi thời gian.

### Task 4: Trang E-Tutor — nhật ký, diễn tập, ghi chú

- [ ] Step 1: `WorkLogPanel` (chỉ hiện ở Offshore): ngày (mặc định hôm nay, đổi được), 3 ô Done / Ongoing / Planned (mỗi dòng một mục), ghi chú tự do; lưu tự động vào `db.workLog` (`updatedAt`); dòng xem nhanh "Hôm qua: Planned …".
- [ ] Step 2: Mục **Diễn tập trước ca** (Offshore) với 3 thẻ; bấm → tạo phiên như chủ đề thường.
- [ ] Step 3: Trang `/tutor/notes`: danh sách theo chế độ (tab Onshore/Offshore), sửa tại chỗ, xoá (hỏi xác nhận), thêm tay; link từ trang E-Tutor ("Ghi chú của {tutorName} (n)").
- [ ] Step 4: Settings → Hồ sơ E-Tutor: chọn sở thích tin tức (AI, Football, Vietnam, World, Oil & gas).

### Task 5: Màn hội thoại dùng bối cảnh

- [ ] Step 1: Mỗi lời gọi `reply` gửi `notes = notesForContext(…)` và `context = clampContext([...])` gồm: nhật ký 3 ngày (Offshore), `session.context` (tin đã chọn / ý chính diễn tập).
- [ ] Step 2: **Daily operations**: nếu có nhật ký → opener là `workLogOpener` (không thì opener mặc định).
- [ ] Step 3: **Current news**: khi phiên mới chưa có tin nhắn → `NewsPicker`: bản tin hôm nay (từ cache `news:YYYY-MM-DD` hoặc gọi `/api/tutor/news`), nút "Làm mới", tab "Dán bài báo"; chọn tin → lưu `session.context`, opener "I read that {headline} — {summary}. What's your take, {name}?".
- [ ] Step 4: **Diễn tập**: phiên mới hiện ô "Ý chính bạn định nói (tuỳ chọn)" + nút "Bắt đầu"; ý chính lưu vào `session.context`; opener theo vai ("Go ahead, Tùng — what's the update?"). Tổng kết hiện **Bản hoàn chỉnh** với 🔊 Nghe, 🔖 Lưu.
- [ ] Step 5: `npx tsc --noEmit`, `npm run lint` sạch.

### Task 6: Kiểm thử tổng

- [ ] Step 1: Bổ sung `tests/db-merge.test.ts`: export → import giữ `workLog` và `tutorNotes`. `npx vitest run`, `npm run lint`, `npm run build` → PASS.
- [ ] Step 2: Kiểm tra tay (cổng 3210, engine Local và Cloud):
  - Offshore: nhập nhật ký 2 ngày (có PSV/MoC/PTW) → Daily operations mở đầu đúng mục "Planned" hôm qua; tutor nhắc lại đúng việc đã ghi, không bịa thêm.
  - Ghi chú: thêm 2 ghi chú Onshore → buổi Football tutor dùng đúng thông tin (ví dụ "Anfield trip").
  - Current news: bản tin 5 tin; lần mở thứ 2 trong ngày không gọi AI (xem network); chọn 1 tin → hội thoại bám tin đó; tắt mạng → hiện lỗi + ô dán bài báo dùng được.
  - Diễn tập "Report to onshore" với ý chính thật → tutor hỏi lại như quản lý trên bờ; tổng kết có Bản hoàn chỉnh giữ nguyên thuật ngữ.
- [ ] Step 3: Dọn dữ liệu thử; báo chủ dự án; commit khi được yêu cầu.

---

**Ngoài phạm vi:** Phase 6 (chỉ số trôi chảy, benchmark 3 tuần, sao lưu tự động vào thư mục), Gemini Search trả phí (có thể bật sau nếu nâng gói key).
