# English, Work & Life — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web luyện tiếng Anh một người dùng, trọng tâm Shadowing trên video YouTube tự chọn, kèm Dictation, nói chuyện với AI (Gemini), từ vựng SRS và thống kê.

**Architecture:** Next.js App Router một khối. Logic thuần (tách câu, chấm từ, SRS, IPA, parse phụ đề) nằm trong `src/lib`, có unit test Vitest. Route handler `/api/*` giữ Gemini key và gọi YouTube. Dữ liệu người dùng ở IndexedDB (Dexie) phía trình duyệt.

**Tech Stack:** Next.js (latest) + TypeScript + Tailwind v4, Dexie + dexie-react-hooks, @google/genai, cmu-pronouncing-dictionary, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-24-english-work-life-design.md`

## Global Constraints

- Tên hiển thị: "English, Work & Life". Giao diện tiếng Việt.
- `GEMINI_API_KEY` chỉ đọc ở server (`process.env`), không bao giờ gửi xuống client.
- Model: `GEMINI_MODEL` mặc định `gemini-flash-latest`; `GEMINI_FAST_MODEL` mặc định `gemini-flash-lite-latest`.
- Ghi âm tối đa 30 giây. Tốc độ phát: 0.5, 0.75, 1, 1.25, 1.5. Ghép câu tối đa 2 lần.
- Câu dài hơn 25 từ phải được tách nhỏ.
- Không commit git trừ khi chủ dự án yêu cầu.

## Review Focus

1. Video không có phụ đề tiếng Anh → báo lỗi tiếng Việt rõ ràng + gợi ý dán phụ đề thủ công (test ở Task 2).
2. Link YouTube dạng `youtu.be/…`, `/shorts/…`, `/embed/…`, có `&t=`/`&list=` → vẫn ra đúng videoId (test ở Task 2).
3. Trình duyệt không hỗ trợ SpeechRecognition (Firefox) hoặc micro bị từ chối → vẫn ghi âm/nghe lại được nếu có thể, hiện hướng dẫn dùng Chrome/Edge (kiểm tra tay ở Task 5).
4. Chưa cấu hình Gemini key → nhập bài vẫn chạy (không dịch, tách câu bằng khoảng lặng), các nút AI hiện thông báo cách cấu hình (test ở Task 3, kiểm tra tay ở Task 9).
5. Chấm từ với số, viết tắt, dấu nháy cong (`I’d` vs `I'd`, `20` vs `twenty`) → không bị chấm sai oan (test ở Task 4).

---

## File Structure

```
src/lib/youtube/url.ts          parseVideoId(input) → string | null
src/lib/youtube/innertube.ts    fetchVideoInfo(videoId) → VideoInfo ; fetchCaptionEvents(track) → CaptionEvent[]
src/lib/transcript/types.ts     CaptionEvent, TimedWord, Sentence, Lesson types
src/lib/transcript/subtitles.ts parseSubtitleText(text) → CaptionEvent[]  (SRT/VTT/plain)
src/lib/transcript/segment.ts   sentencesFromManual(events) ; wordsFromAsr(events) ; sentencesFromWords(words, punctuated?) ; splitLong(sentence)
src/lib/ipa.ts                  wordToIpa(word) → string | null ; sentenceIpa(text) → string[]   (server only)
src/lib/gemini.ts               hasGemini() ; generateJson<T>(opts) → T                         (server only)
src/lib/score.ts                normalizeWord(w) ; alignWords(ref, hyp) → WordResult[] ; accuracy(results)
src/lib/srs.ts                  newCard() ; review(card, grade, now) → card
src/lib/stats.ts                streak(days, today) ; addPractice(...)
src/lib/db.ts                   Dexie DB: lessons, progress, vocab, practice, cache
src/lib/audio.ts                blobToWavBase64(blob) → Promise<string>
src/lib/scenarios.ts            SCENARIOS: Scenario[]
src/lib/suggestions.ts          SUGGESTED_VIDEOS: {id,title,category,level}[]
src/app/api/status/route.ts     GET → {gemini:boolean}
src/app/api/import/route.ts     POST {url|videoId, subtitleText?} → Lesson
src/app/api/coach/route.ts      POST {reference, recognized, audioWav?} → CoachFeedback
src/app/api/define/route.ts     POST {word, sentence} → Definition
src/app/api/chat/route.ts       POST {scenario, history} → ChatTurn
src/app/api/chat/summary/route.ts POST {scenario, history} → ChatSummary
src/hooks/useYouTube.ts         player control (load, playSegment, setRate, onTime)
src/hooks/useRecorder.ts        MediaRecorder + SpeechRecognition, 30s cap
src/hooks/usePracticeTimer.ts   ghi phút luyện theo kỹ năng
src/components/*                Sidebar, LessonCard, SentenceList, ShadowingPanel, DictationPanel, WordChips, WordLookup, Flashcard, ...
src/app/(pages)                 / , /library , /lesson/[id] , /speaking , /speaking/[id] , /vocab , /stats , /settings
tests/*.test.ts                 Vitest cho src/lib
```

---

### Task 1: Khung dự án + layout + DB

**Files:** scaffold Next.js tại gốc repo; `src/app/layout.tsx`, `src/components/Sidebar.tsx`, `src/lib/db.ts`, `vitest.config.ts`, `.env.local.example`.

**Interfaces — Produces:**
- `db` (Dexie) với bảng:
  - `lessons: Lesson` key `id` (= videoId hoặc `manual-<ts>`)
  - `progress: {lessonId, mode:'shadowing'|'dictation', done:number[], scores:Record<number,number>, current:number, updatedAt}` key `[lessonId+mode]`
  - `vocab: VocabCard` key `++id`, index `text`, `due`
  - `practice: {date:'YYYY-MM-DD', activity:'shadowing'|'dictation'|'speaking'|'vocab', seconds}` key `[date+activity]`
  - `cache: {key, value, at}` key `key`
  - `recordings: {key:'lessonId:index', blob}` key `key`
- `exportAll(): Promise<string>` / `importAll(json:string): Promise<void>`

- [ ] Step 1: `npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`; cài `dexie dexie-react-hooks @google/genai cmu-pronouncing-dictionary` và dev `vitest`.
- [ ] Step 2: Layout nền tối, Sidebar với 8 mục (Trang chủ · Thư viện · Shadowing · Dictation · Nói với AI · Từ vựng · Thống kê · Cài đặt).
- [ ] Step 3: `npm run build` → PASS; `npx vitest run` chạy được (0 test).

### Task 2: URL + phụ đề YouTube + parse phụ đề thủ công

**Interfaces — Produces:**
- `parseVideoId(input: string): string | null`
- `fetchVideoInfo(videoId): Promise<{title, author, lengthSeconds, tracks: CaptionTrack[]}>`; `CaptionTrack = {baseUrl, languageCode, kind?: 'asr', name}`
- `pickEnglishTrack(tracks): CaptionTrack | null` — ưu tiên `en*` không phải asr, rồi `en*` asr.
- `fetchCaptionEvents(track): Promise<CaptionEvent[]>`; `CaptionEvent = {startMs, durMs, text, words?: {text, startMs}[]}`
- `parseSubtitleText(text): CaptionEvent[]`

- [ ] Step 1: Test `tests/url.test.ts`:
  - `parseVideoId('https://www.youtube.com/watch?v=iG9CE55wbtY&t=30s') === 'iG9CE55wbtY'`
  - `youtu.be/iG9CE55wbtY?si=x`, `/shorts/iG9CE55wbtY`, `/embed/iG9CE55wbtY`, `watch?list=PL1&v=iG9CE55wbtY`, chuỗi trần `iG9CE55wbtY` → `'iG9CE55wbtY'`
  - `parseVideoId('hello') === null`
- [ ] Step 2: Test `tests/subtitles.test.ts`: SRT 2 khối `00:00:01,000 --> 00:00:03,500` → `[{startMs:1000,durMs:2500,text:'Hello there.'}, …]`; VTT có header `WEBVTT` và tag `<c>` bị bỏ; văn bản thuần (không mốc) → ném lỗi `'NO_TIMESTAMPS'`.
- [ ] Step 3: Cài đặt; innertube dùng `POST https://www.youtube.com/youtubei/v1/player?prettyPrint=false`, client `ANDROID` version `20.10.38`, UA `com.google.android.youtube/20.10.38 (Linux; U; Android 14)`; captions `&fmt=json3`; asr → `words` từ `segs[].tOffsetMs`. Lỗi: `NO_CAPTIONS`, `VIDEO_UNAVAILABLE`.
- [ ] Step 4: `npx vitest run` → PASS; chạy thử thật với `iG9CE55wbtY` (thủ công) và một video chỉ có asr.

### Task 3: Tách câu + IPA + Gemini + API import

**Interfaces — Produces:**
- `Sentence = {index, start, end, text, words: string[], ipa?: string[], vi?: string}` (giây)
- `Lesson = {id, videoId?, title, author, durationSec, source:'manual'|'asr'|'pasted', sentences: Sentence[], createdAt, level?}`
- `sentencesFromManual(events): Sentence[]` — nối text, tách sau `.?!…` (+ nháy đóng), không tách ở `Mr.`/`Dr.`/`Mrs.`/`Ms.`/`U.S.`/số thập phân; mốc nội suy theo ký tự trong event.
- `sentencesFromWords(words: TimedWord[], punctuated?: string): Sentence[]` — có `punctuated` thì khớp tuần tự từng từ để lấy biên câu; không có thì cắt khi khoảng lặng > 700ms hoặc ≥ 18 từ.
- `splitLong(s: Sentence, max=25): Sentence[]` — cắt ở dấu phẩy/liên từ gần giữa nhất.
- `wordToIpa(word): string | null` (CMU → IPA, bỏ dấu câu, giữ trọng âm ˈ ˌ)
- `hasGemini(): boolean`; `generateJson<T>({model?:'main'|'fast', system?, parts, schema}): Promise<T>`
- `POST /api/import` → `Lesson` (dịch `vi` theo lô 60 câu bằng model fast; lỗi dịch không làm hỏng import).

- [ ] Step 1: Test `tests/segment.test.ts`:
  - 2 event `"Good morning. How are"`(0–2000) + `"you? Fine."`(2000–4000) → 3 câu `Good morning.` / `How are you?` / `Fine.`; câu 1 start 0, câu 2 end ≈ 2000+ phần tỷ lệ, câu 3 end 4.0.
  - `"Mr. Smith arrived at 3.5 pm."` → 1 câu.
  - `sentencesFromWords` với khoảng lặng 1000ms giữa từ 3 và 4 → 2 câu; với `punctuated` `"Good morning. How are you?"` → 2 câu, start câu 2 = start của từ `how`.
  - `splitLong` câu 40 từ có dấu phẩy ở từ 20 → 2 câu, mỗi câu ≤ 25 từ, start/end liên tục.
- [ ] Step 2: Test `tests/ipa.test.ts`: `wordToIpa('today') === 'təˈdeɪ'`; `wordToIpa('Hello,')` ≠ null; `wordToIpa('xqzt') === null`.
- [ ] Step 3: Cài đặt; asr + có Gemini: gửi văn bản thô theo đoạn ≤ 400 từ, yêu cầu trả đúng các từ đó có thêm dấu câu/hoa.
- [ ] Step 4: `npx vitest run` → PASS; `curl -X POST localhost:3000/api/import -d '{"url":"https://youtu.be/iG9CE55wbtY"}'` → JSON có `sentences.length > 100`, câu đầu chứa `Good morning`.

### Task 4: Chấm từ + SRS + streak

**Interfaces — Produces:**
- `normalizeWord(w): string` — thường hoá, bỏ dấu câu, `’`→`'`, số 0–100 → chữ.
- `alignWords(ref: string[], hyp: string[]): {word:string, status:'correct'|'close'|'wrong'|'missing', heard?:string}[]` — Levenshtein theo từ; `close` khi khoảng cách ký tự chuẩn hoá ≤ 0.34 hoặc cùng gốc.
- `accuracy(results): number` (0–100, correct=1, close=0.5)
- `review(card, grade: 0|1|2|3, now: Date): card` — SM-2; grade 0/1 (Again/Hard) → due ngày mai.
- `streak(dates: string[], today: string): number`

- [ ] Step 1: Test `tests/score.test.ts`: ref `I’d like to look at bone` vs hyp `I'd like to look at bone` → tất cả correct, 100; hyp `I like to look at the bone` → `I’d` missing/wrong, `the` không làm lệch các từ sau; `milestone` vs `method` → wrong, `possession` vs `possessance` → close; `20` vs `twenty` → correct.
- [ ] Step 2: Test `tests/srs.test.ts`: thẻ mới + Good → interval 1 ngày; lần 2 Good → 6; Again → reps 0, due = ngày mai; ease không < 1.3.
- [ ] Step 3: Test `tests/stats.test.ts`: `streak(['2026-11-22','2026-11-23','2026-11-24'],'2026-11-24') === 3`; thiếu hôm nay nhưng có hôm qua → vẫn tính chuỗi đến hôm qua; khoảng trống → cắt.
- [ ] Step 4: Cài đặt → `npx vitest run` PASS.

### Task 5: Thư viện + Shadowing

**Files:** `src/app/library/page.tsx`, `src/app/lesson/[id]/page.tsx`, `src/hooks/useYouTube.ts`, `src/hooks/useRecorder.ts`, `src/hooks/usePracticeTimer.ts`, `src/components/lesson/*`, `src/components/WordLookup.tsx`, `src/app/api/coach/route.ts`, `src/app/api/define/route.ts`, `src/lib/audio.ts`, `src/lib/suggestions.ts`.

**Interfaces — Produces:**
- `useYouTube(containerId, videoId)` → `{ready, playSegment(start,end), pause(), setRate(r), seek(t), state}` — tự dừng ở `end` (poll 50ms).
- `useRecorder()` → `{supported:{media, speech}, recording, start(), stop(), transcript, blob, error}` — dừng tự động sau 30s.
- `POST /api/coach` → `{summary_vi, tips: {word, issue_vi, fix_vi}[], score?: number}`
- `POST /api/define` → `{word, ipa, pos, meaning_vi, example, example_vi}` (cache ở client theo `word|sentence`)

- [ ] Step 1: Thư viện: ô dán link + nút "Thêm bài", tab dán phụ đề thủ công, lưới bài đã thêm (tiến độ %), mục gợi ý video (chỉ ID đã kiểm tra import được).
- [ ] Step 2: Trang bài học: video/âm thanh bên trái + danh sách câu (ẩn/hiện chữ, tiến độ, độ chính xác); bên phải bảng luyện theo `?mode=`.
- [ ] Step 3: Shadowing: câu mẫu + IPA + dịch (bật/tắt từng thứ), bấm từ → WordLookup (lưu từ), phát/lặp/tốc độ, micro → chấm WordChips + %, nghe lại bản ghi, "So sánh" (gốc rồi giọng mình), "AI coach", ghép câu (≤2), lưu câu, câu tiếp. Phím tắt: Space phát, R ghi âm, ←/→ đổi câu.
- [ ] Step 4: Kiểm tra trên trình duyệt: nhập `iG9CE55wbtY`, phát câu 1 dừng đúng cuối câu, chấm thử bằng transcript giả lập.

### Task 6: Dictation

- [ ] Step 1: `DictationPanel`: ô nhập, Enter kiểm tra (lần 2 sang câu), Ctrl nghe lại, gợi ý chữ cái đầu / hiện một từ / hiện tất cả, hiện kết quả so khớp bằng `alignWords`, lưu điểm vào `progress` mode `dictation`.
- [ ] Step 2: Kiểm tra trên trình duyệt: gõ đúng câu 1 → 100%, sang câu 2.

### Task 7: Nói chuyện với AI

**Interfaces — Produces:**
- `Scenario = {id, title, title_vi, level, category:'work'|'life', partner, partnerRole, context, goal_vi, starter, hints: string[]}`
- `POST /api/chat` `{scenario, history:{role:'ai'|'user', text}[]}` → `{reply, correction?: {original, corrected, explanation_vi}, better?: string, suggestions: string[], shouldEnd: boolean}`
- `POST /api/chat/summary` → `{overall_vi, strengths_vi: string[], mistakes: {original, corrected, explanation_vi}[], phrases: {en, vi}[]}`

- [ ] Step 1: `src/lib/scenarios.ts` ≥ 12 kịch bản (≥ 6 work: họp, phỏng vấn, small talk đồng nghiệp, gọi điện khách hàng, trình bày ý kiến, xin nghỉ phép; ≥ 6 life: nhà hàng, khách sạn, hỏi đường, mua sắm, bác sĩ, làm quen).
- [ ] Step 2: Trang danh sách (lọc work/life, cấp độ) + modal bối cảnh (chọn giọng, tốc độ) + trang hội thoại (micro hoặc gõ, AI đọc bằng speechSynthesis, nút dịch/nghe lại từng câu AI, gợi ý, sửa lỗi dưới câu người học, Kết thúc → tổng kết, lưu cụm từ vào vocab).
- [ ] Step 3: Kiểm tra trên trình duyệt với Gemini key (gõ phím thay micro).

### Task 8: Từ vựng, Trang chủ, Thống kê, Cài đặt

- [ ] Step 1: `/vocab`: danh sách từ/câu đã lưu (tìm, xoá), nút "Ôn tập (n)" → Flashcard (mặt trước: từ + câu ví dụ, nghe; mặt sau: nghĩa, IPA) với Again/Hard/Good/Easy → `review`.
- [ ] Step 2: `/` : chào, chuỗi ngày, phút hôm nay, số từ cần ôn, bài đang học dở, gợi ý kịch bản.
- [ ] Step 3: `/stats`: biểu đồ cột 7/30 ngày theo kỹ năng (SVG tự vẽ), tổng phút, chuỗi dài nhất.
- [ ] Step 4: `/settings`: trạng thái Gemini key (từ `/api/status`) + hướng dẫn cấu hình, giọng đọc mặc định, sao lưu/khôi phục JSON, xoá dữ liệu.

### Task 9: Kiểm thử tổng

- [ ] Step 1: `npx vitest run` → PASS; `npm run build` → PASS; `npm run lint` → không lỗi.
- [ ] Step 2: Đi hết luồng trên trình duyệt: thêm bài → shadowing → dictation → lưu từ → ôn → nói với AI → thống kê; không có lỗi console.
- [ ] Step 3: Viết `README.md` tiếng Việt: cài đặt, lấy Gemini key, chạy `npm run dev`, ghi chú Vercel.
