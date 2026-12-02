# E-Tutor Phase 6 — Chỉ số trôi chảy, benchmark & sao lưu tự động — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đo độ trôi chảy khi nói (tốc độ, số lần ngừng, từ đệm) ngay trên máy, không cần AI. Hiện kết quả ở tổng kết buổi E-Tutor và biểu đồ theo tuần trong Thống kê. Thêm **Benchmark 2 phút** ở đầu mỗi hitch để so sánh tiến bộ. Thêm **sao lưu tự động** hằng ngày vào một thư mục trên laptop.

**Architecture:** Hàm thuần `src/lib/fluency.ts` chạy trên `Float32Array` (giải mã từ blob ghi âm sẵn có của `useRecorder`) và transcript. Chỉ số từng lượt nói được lưu vào `TutorMessage.fluency`, tổng hợp vào `TutorSession.fluency` khi kết thúc buổi. Benchmark là bảng mới `benchmarks` (Dexie v3). Audio benchmark nằm trong bảng `recordings` sẵn có, chỉ trên máy này. Sao lưu tự động dùng File System Access API: handle thư mục lưu trong `db.cache`, ghi file mỗi ngày một lần khi mở app.

**Tech Stack:** Web Audio API (`OfflineAudioContext`), Dexie 4 (v3), File System Access API (Chrome/Edge desktop), Vitest + fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-01-e-tutor-design.md` (mục 3, 7, 9, 10) · **Roadmap:** Phase 6

## Global Constraints

- Giao diện tiếng Việt. Không commit trừ khi chủ dự án yêu cầu. Next.js 16: tra `node_modules/next/dist/docs/` trước khi viết page mới.
- Không phá Phase 1–5. Phiên cũ không có `fluency` vẫn mở được; file sao lưu v1/v2 vẫn khôi phục được.
- Chỉ số trôi chảy tính **trên trình duyệt**, không gửi audio đi đâu, không gọi LLM.
- Ngưỡng ngừng: **> 700 ms**. `wpm = words / speechSeconds × 60` (spec mục 7).
- Tính chỉ số không được làm chậm lời đáp của tutor (chạy sau khi gửi, lỗi thì bỏ qua).
- TDD cho mọi hàm thuần mới (`fluency.ts`, `benchmark.ts`, `autobackup.ts`).

## Quyết định cần chủ dự án duyệt (Claude đề xuất)

1. **Chỉ đo lượt nói bằng micro.** Lượt gõ phím không có audio nên không tính. Buổi không có lượt nói nào thì không hiện khối "Độ trôi chảy".
2. **Từ đệm:** đếm `um, uh, er, erm, hmm, you know, I mean`. **Bỏ "like"** vì đếm nhầm quá nhiều ("I like football"). Chrome thường lược bớt "um/uh" khỏi transcript, nên con số này là **mức tối thiểu**; giao diện ghi rõ điều đó.
3. **Benchmark 2 phút** với **một đề cố định** để các lần so được với nhau:
   > *"Introduce yourself and your job. Describe a normal day for you — offshore or at home — and tell me about one problem you handled recently and how you dealt with it."*
   - Nhắc trên `/tutor` trong **3 ngày đầu mỗi hitch** (cả về bờ lẫn ra giàn, tức khoảng 3 tuần một lần) nếu hitch này chưa làm. Chưa khai lịch hitch thì nhắc khi lần gần nhất đã quá 21 ngày. Làm thêm lúc nào cũng được.
   - Hiện thời lượng, tốc độ, số lần ngừng mỗi phút, ngừng dài nhất, từ đệm, transcript, nút nghe lại. So sánh với **lần trước** và **lần đầu tiên**.
   - **Audio chỉ lưu trên máy này** (khoảng 1–2 MB mỗi lần, không đưa vào file sao lưu). Chỉ số và transcript thì có trong sao lưu.
   - Không chấm bằng AI (để Phase 7 nếu cần).
4. **Sao lưu tự động** (tuỳ chọn, chỉ Chrome/Edge trên laptop):
   - Chọn thư mục một lần trong Cài đặt. Mỗi ngày đầu tiên mở app sẽ ghi `english-work-life-backup-YYYY-MM-DD.json` và giữ **7 file mới nhất**.
   - Gợi ý: chọn một thư mục nằm trong **Google Drive for desktop** thì bản sao lưu tự lên Drive, điện thoại khôi phục được ngay, không phải tải file bằng tay.
   - Sau khi khởi động lại trình duyệt, Chrome có thể hỏi lại quyền. Khi đó Cài đặt hiện nút "Cấp lại quyền", vì Chrome bắt buộc phải bấm tay.
5. **XP theo ngày đã có trong `/stats` từ Phase 1** nên Phase 6 chỉ thêm biểu đồ trôi chảy theo tuần (8 tuần gần nhất): tốc độ (từ/phút) và số lần ngừng/phút. Vẽ bằng `div` như `XpBars`, không thêm thư viện biểu đồ.

## Review Focus

1. Ghi âm có im lặng dài ở đầu/cuối (tự dừng sau 3 s im lặng) → không tính phần im lặng đầu/cuối vào `speechSeconds` và không đếm là "ngừng" (test Task 1).
2. Micro có tiếng ồn nền đều (quạt, máy nổ trên giàn) → ngưỡng thích nghi vẫn tách được tiếng nói (test Task 1 với nhiễu nền).
3. Giải mã audio lỗi / trình duyệt không có `MediaRecorder` → lượt nói vẫn gửi bình thường, chỉ thiếu chỉ số (Task 2, kiểm tra tay).
4. Benchmark 2 phút có những khoảng nghĩ dài → Web Speech tự kết thúc. Bộ ghi phải **khởi động lại nhận dạng** thay vì dừng ghi âm (Task 4, kiểm tra tay).
5. Không còn quyền ghi thư mục hoặc thư mục bị xoá → sao lưu tự động báo trạng thái, không làm hỏng app, không hiện lỗi mỗi lần mở trang (test Task 5 cho phần thuần, kiểm tra tay).

---

## File Structure

```
src/lib/fluency.ts                 analyzeSignal, countFillers, wordCount, fluencyMetrics, summarizeFluency, weeklyFluency (thuần)
src/lib/audio.ts                   + decodeToMono16k(blob) (blobToWavBase64 dùng lại)
src/lib/fluency-client.ts          measureFluency(blob, transcript) — giải mã + fluencyMetrics
src/lib/tutor/types.ts             + FluencyMetrics, FluencySummary; TutorMessage.fluency?, TutorSession.fluency?
src/lib/tutor/benchmark.ts         BENCHMARK_PROMPT, benchmarkDue(profile, today, dates) (thuần)
src/lib/db.ts                      v3: benchmarks "id, date, at"; Benchmark; EXPORT_TABLES + gộp theo id
src/lib/autobackup.ts              autoBackupDue, backupsToPrune (thuần) + pickBackupFolder, runAutoBackup, autoBackupStatus
src/hooks/useRecorder.ts           + option keepListening
src/app/tutor/[id]/TutorChatView.tsx   đo từng lượt nói, tổng hợp khi kết thúc, khối "Độ trôi chảy" trong SummaryCard
src/components/tutor/FluencyStats.tsx  khối hiển thị chỉ số (dùng ở tổng kết + benchmark)
src/app/tutor/benchmark/page.tsx   ghi benchmark, danh sách, so sánh, nghe lại
src/app/tutor/page.tsx             banner nhắc benchmark
src/components/FluencyTrend.tsx    biểu đồ tuần cho /stats
src/app/stats/page.tsx             + FluencyTrend
src/components/AutoBackup.tsx      chạy runAutoBackup một lần khi app mở (gắn ở layout)
src/app/settings/page.tsx          + mục "Sao lưu tự động"
tests/fluency.test.ts, tests/benchmark.test.ts, tests/autobackup.test.ts, tests/db-merge.test.ts
```

---

### Task 1: Hàm thuần đo trôi chảy

**Files:**
- Create: `src/lib/fluency.ts`
- Modify: `src/lib/tutor/types.ts`
- Test: `tests/fluency.test.ts`

**Interfaces:**
- Produces:
  - `analyzeSignal(pcm: Float32Array, sampleRate: number): { speechSeconds: number; pauseCount: number; longestPause: number; pauseSeconds: number }`
  - `countFillers(transcript: string): number`
  - `wordCount(transcript: string): number`
  - `fluencyMetrics(signal: ReturnType<typeof analyzeSignal>, transcript: string): FluencyMetrics`
  - `summarizeFluency(items: FluencyMetrics[]): FluencySummary | null`
  - `weeklyFluency(points: { date: string; summary: FluencySummary }[], today: string, weeks?: number): { weekStart: string; wpm: number | null; pausesPerMin: number | null; count: number }[]`
  - Trong `types.ts`:
    - `FluencyMetrics { words; speechSeconds; wpm; pauseCount; longestPause; fillers }`
    - `FluencySummary { turns; words; speechSeconds; wpm; pausesPerMin; longestPause; fillers }` (tất cả là `number`; giây làm tròn 0,1; wpm và pausesPerMin làm tròn 1 chữ số thập phân với pausesPerMin, số nguyên với wpm)
    - `TutorMessage.fluency?: FluencyMetrics`
    - `TutorSession.fluency?: FluencySummary`

- [ ] **Step 1: Viết test thất bại** (`tests/fluency.test.ts`). Có helper `tone(sec, amp=0.3)` (sin 220 Hz, 16 kHz), `silence(sec)`, `noise(sec, amp)`, `concat(...)`.

```ts
it("pure silence has no speech", () => {
  expect(analyzeSignal(silence(2), 16000)).toEqual({ speechSeconds: 0, pauseCount: 0, longestPause: 0, pauseSeconds: 0 });
});
it("leading and trailing silence are not speech or pauses", () => {
  const r = analyzeSignal(concat(silence(0.5), tone(2), silence(3)), 16000);
  expect(r.speechSeconds).toBeCloseTo(2, 1);
  expect(r.pauseCount).toBe(0);
});
it("a 1 s gap counts as one pause", () => {
  const r = analyzeSignal(concat(tone(1), silence(1), tone(1)), 16000);
  expect(r.speechSeconds).toBeCloseTo(3, 1);
  expect(r.pauseCount).toBe(1);
  expect(r.longestPause).toBeCloseTo(1, 1);
});
it("a 0.5 s gap is not a pause (threshold 700 ms)", () => {
  expect(analyzeSignal(concat(tone(1), silence(0.5), tone(1)), 16000).pauseCount).toBe(0);
});
it("works over steady background noise", () => {
  const sig = concat(tone(1), silence(1), tone(1)).map((v, i) => v + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.004);
  const r = analyzeSignal(sig, 16000);
  expect(r.pauseCount).toBe(1);
  expect(r.speechSeconds).toBeCloseTo(3, 1);
});
it("counts fillers but not 'like'", () => {
  expect(countFillers("um I mean we uh restart, you know, the train")).toBe(4);
  expect(countFillers("I like football and I like Liverpool")).toBe(0);
});
it("wpm from words and speech time", () => {
  const m = fluencyMetrics({ speechSeconds: 4, pauseCount: 0, longestPause: 0, pauseSeconds: 0 }, "I think we should restart Train B today");
  expect(m).toMatchObject({ words: 8, wpm: 120 });
});
it("wpm is 0 when under 1 s of speech", () => {
  expect(fluencyMetrics({ speechSeconds: 0.4, pauseCount: 0, longestPause: 0, pauseSeconds: 0 }, "yes sir").wpm).toBe(0);
});
it("summary weights by speech time", () => {
  const s = summarizeFluency([
    { words: 20, speechSeconds: 10, wpm: 120, pauseCount: 1, longestPause: 0.9, fillers: 1 },
    { words: 10, speechSeconds: 10, wpm: 60, pauseCount: 3, longestPause: 2.1, fillers: 0 },
  ]);
  expect(s).toEqual({ turns: 2, words: 30, speechSeconds: 20, wpm: 90, pausesPerMin: 12, longestPause: 2.1, fillers: 1 });
  expect(summarizeFluency([])).toBeNull();
});
it("weekly buckets start on Monday and include empty weeks", () => {
  const sum = (wpm: number) => ({ turns: 1, words: wpm, speechSeconds: 60, wpm, pausesPerMin: 2, longestPause: 1, fillers: 0 });
  const w = weeklyFluency([{ date: "2026-12-01", summary: sum(100) }, { date: "2026-12-02", summary: sum(140) }, { date: "2026-11-20", summary: sum(90) }], "2026-12-02", 3);
  expect(w.map((x) => x.weekStart)).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
  expect(w[2]).toMatchObject({ wpm: 120, count: 2 });
  expect(w[1]).toMatchObject({ wpm: null, count: 0 });
});
```

- [ ] **Step 2: Chạy** `npx vitest run tests/fluency.test.ts`. Kỳ vọng: FAIL (module chưa có).

- [ ] **Step 3: Viết `src/lib/fluency.ts` và thêm types.** Thuật toán `analyzeSignal` (spec không chốt chi tiết, plan chốt như sau):

```
frame = round(0.02 * sampleRate) mẫu; dB[i] = 20·log10(rms(frame i) + 1e-9)
floor = phân vị 10 của dB; peak = phân vị 95 của dB
nếu peak − floor < 6 hoặc peak < −60  → không có tiếng nói (trả toàn 0)
threshold = max(floor + 0.3·(peak − floor), −55)
voiced[i] = dB[i] > threshold; bỏ các đoạn voiced ngắn hơn 3 khung (tiếng click)
first/last = khung voiced đầu/cuối; speechSeconds = (last − first + 1)·0.02
pause = đoạn không voiced nằm giữa first và last, dài > 0.7 s
```

- `countFillers`: regex không phân biệt hoa thường, có ranh giới từ, cho `um+|uh+|er|erm|hmm+|you know|i mean`.
- `wordCount`: số từ tách theo khoảng trắng, chỉ tính token có chữ cái hoặc chữ số.
- `summarizeFluency`:
  - `wpm = round(Σwords / ΣspeechSeconds · 60)`.
  - `pausesPerMin = round1(ΣpauseCount / ΣspeechSeconds · 60)`.
  - `longestPause = max`.
- `weeklyFluency`:
  - Tuần bắt đầu thứ Hai, tính theo ngày `YYYY-MM-DD` ở UTC như `mode.ts`.
  - Mỗi tuần gộp các summary theo cách giống `summarizeFluency`.

- [ ] **Step 4: Chạy** `npx vitest run tests/fluency.test.ts`. Kỳ vọng: PASS.

---

### Task 2: Đo từng lượt nói và khối "Độ trôi chảy" ở tổng kết

**Files:**
- Modify: `src/lib/audio.ts`, `src/app/tutor/[id]/TutorChatView.tsx`
- Create: `src/lib/fluency-client.ts`, `src/components/tutor/FluencyStats.tsx`

**Interfaces:**
- Consumes: `analyzeSignal`, `fluencyMetrics`, `summarizeFluency` (Task 1).
- Produces:
  - `decodeToMono16k(blob: Blob): Promise<Float32Array>` (trong `audio.ts`; `blobToWavBase64` gọi lại hàm này, hành vi không đổi).
  - `measureFluency(blob: Blob, transcript: string): Promise<FluencyMetrics | null>` (trả `null` nếu giải mã lỗi hoặc audio ngắn hơn 0,5 s).
  - `<FluencyStats summary={FluencySummary | FluencyMetrics-like} compareTo?={...} />`, dùng lại ở Task 4.

- [ ] **Step 1: Tách `decodeToMono16k`** khỏi `blobToWavBase64`. Chạy `npx vitest run` (toàn bộ). Kỳ vọng: vẫn PASS.
- [ ] **Step 2: Viết `measureFluency`.** Bọc `try/catch` và trả `null` khi lỗi.
- [ ] **Step 3: Nối vào `TutorChatView`:**
  - `onMic` truyền `r.blob` vào `send(text, blob?)`.
  - Sau khi `send` đã gọi reply và feedback, chạy `measureFluency`, rồi `setMessages` gắn `fluency` vào đúng message theo `id`.
  - Khi `finish`:
    - Tính `summarizeFluency` từ các message user có `fluency`, rồi lưu vào `session.fluency`.
    - Truyền giá trị này cho `SummaryCard`.
- [ ] **Step 4: Viết `FluencyStats`** với 4 ô:
  - Tốc độ (từ/phút)
  - Ngừng/phút
  - Ngừng dài nhất (giây)
  - Từ đệm, kèm chú thích "tối thiểu, trình duyệt có thể bỏ sót um/uh"

  Thêm một dòng tham khảo nhỏ: "Hội thoại tự nhiên thường 120–160 từ/phút". Có `compareTo` thì mỗi ô hiện ↑/↓ chênh lệch; xanh khi tiến bộ (tốc độ tăng; ngừng và từ đệm giảm).
- [ ] **Step 5: Hiện `FluencyStats` trong `SummaryCard`,** dưới điểm số, chỉ khi `session.fluency` khác null.
- [ ] **Step 6: Chạy** `npx vitest run`, `npm run lint`. Kỳ vọng: PASS, không lỗi lint.

---

### Task 3: Biểu đồ trôi chảy theo tuần trong Thống kê

**Files:**
- Create: `src/components/FluencyTrend.tsx`
- Modify: `src/app/stats/page.tsx`

**Interfaces:**
- Consumes: `weeklyFluency` (Task 1). Nguồn dữ liệu:
  - `tutorSessions` có `fluency`, dùng ngày `dayKey(new Date(createdAt))`.
  - `benchmarks` (Task 4) có `fluency`, dùng `date`. Trước khi có Task 4 thì bỏ qua nguồn này.
- Produces: `<FluencyTrend points={{ date: string; summary: FluencySummary }[]} today={string} />`

- [ ] **Step 1: Viết `FluencyTrend`:**
  - Hai hàng cột cho 8 tuần: "Tốc độ (từ/phút)" và "Ngừng mỗi phút". Nhãn tuần dạng `dd/MM`.
  - Tuần không có dữ liệu hiện cột rỗng mờ.
  - Không có dữ liệu nào thì hiện "Nói bằng micro trong E-Tutor để thấy chỉ số trôi chảy."
- [ ] **Step 2: Thêm section "Độ trôi chảy (8 tuần)"** vào `/stats`, ngay sau "XP mỗi ngày".
- [ ] **Step 3: Chạy** `npm run lint`. Kỳ vọng: không lỗi.

---

### Task 4: Benchmark 2 phút

**Files:**
- Create: `src/lib/tutor/benchmark.ts`, `src/app/tutor/benchmark/page.tsx`
- Modify: `src/lib/db.ts`, `src/hooks/useRecorder.ts`, `src/app/tutor/page.tsx`, `src/app/stats/page.tsx`
- Test: `tests/benchmark.test.ts`, `tests/db-merge.test.ts`

**Interfaces:**
- Consumes: `measureFluency`, `summarizeFluency`, `FluencyStats`, `hitchInfo(profile, today)` (`src/lib/tutor/mode.ts`).
- Produces:
  - `BENCHMARK_PROMPT: string` (đúng câu ở mục Quyết định 3).
  - `BENCHMARK_SECONDS = 120`.
  - `benchmarkDue(profile: TutorProfile, today: string, dates: string[]): boolean`.
  - `db.ts`:
    - `Benchmark { id: string; at: number; date: string; prompt: string; transcript: string; durationSec: number; fluency: FluencySummary | null }`
    - `db.benchmarks: Table<Benchmark, string>`, khai báo ở `version(3).stores({ benchmarks: "id, date, at" })`.
    - Audio lưu ở `db.recordings` với key `benchmark:<id>`.
  - `useRecorder({ keepListening?: boolean })`: khi `true` và nhận dạng tự kết thúc lúc vẫn đang ghi, gọi `recog.start()` lại (giữ `finalRef`) thay vì dừng ghi âm.

- [ ] **Step 1: Viết test thất bại** (`tests/benchmark.test.ts`):

```ts
const hitch = { startDate: "2026-11-18", onDays: 21, offDays: 21, firstIs: "onshore" as const };
it("no schedule: due when never done or last is 21+ days ago", () => {
  const p = { ...DEFAULT_PROFILE, hitch: null };
  expect(benchmarkDue(p, "2026-12-02", [])).toBe(true);
  expect(benchmarkDue(p, "2026-12-02", ["2026-11-22"])).toBe(false);
  expect(benchmarkDue(p, "2026-12-02", ["2026-11-11"])).toBe(true);
});
it("with schedule: due in the first 3 days of a hitch until done", () => {
  const p = { ...DEFAULT_PROFILE, hitch };
  expect(benchmarkDue(p, "2026-12-10", [])).toBe(true);              // offshore ngày 2
  expect(benchmarkDue(p, "2026-12-10", ["2026-12-09"])).toBe(false); // đã làm ngày 1
  expect(benchmarkDue(p, "2026-12-15", ["2026-11-18"])).toBe(false); // ngày 7: hết cửa sổ
});
it("with schedule: never done at all is always due", () => {
  expect(benchmarkDue({ ...DEFAULT_PROFILE, hitch }, "2026-12-02", [])).toBe(true);
});
```

  Thêm vào `tests/db-merge.test.ts`: một benchmark qua `exportAll` → xoá DB → `importAll` hai lần → còn đúng 1 bản ghi, cùng `id`.

- [ ] **Step 2: Chạy** `npx vitest run tests/benchmark.test.ts tests/db-merge.test.ts`. Kỳ vọng: FAIL.
- [ ] **Step 3: Viết `benchmark.ts`,** thêm Dexie v3, đưa `benchmarks` vào `EXPORT_TABLES`, và trong `importAll` thêm nhánh `benchmarks` (bản ghi chưa có `id` thì thêm, có rồi thì giữ nguyên). Backup ghi `version: 3`; import vẫn nhận v1 và v2.
- [ ] **Step 4: Chạy lại** hai file test. Kỳ vọng: PASS.
- [ ] **Step 5: Thêm `keepListening`** vào `useRecorder`. Hành vi mặc định không đổi.
- [ ] **Step 6: Trang `/tutor/benchmark`:**
  - Đề bài (tiếng Anh, có nút Nghe).
  - Nút ghi: đồng hồ đếm ngược 2:00, dừng tay được, dùng `autoStop: false, keepListening: true, maxSeconds: 120`. Transcript tạm hiện trong lúc nói.
  - Lưu: `measureFluency` → `summarizeFluency([m])` → `db.benchmarks.put` + `db.recordings.put`.
  - Danh sách các lần, mới nhất trước: ngày, thời lượng, `FluencyStats` so với lần trước, nút nghe lại (thiếu audio thì ghi "Audio chỉ có trên máy đã ghi"), transcript thu gọn, nút xoá có xác nhận.
  - Đầu trang: thẻ "Tiến bộ từ lần đầu" khi có ≥ 2 lần.
- [ ] **Step 7: Banner trên `/tutor`:**
  - Khi `benchmarkDue` trả `true` thì hiện "Đầu hitch rồi — ghi Benchmark 2 phút để đo tiến bộ" kèm link.
  - Thêm link "Benchmark" cố định trong khu chủ đề.
  - `/stats` gộp benchmarks vào `FluencyTrend`.
- [ ] **Step 8: Chạy** `npx vitest run`, `npm run lint`, `npm run build`. Kỳ vọng: tất cả PASS.

---

### Task 5: Sao lưu tự động vào thư mục

**Files:**
- Create: `src/lib/autobackup.ts`, `src/components/AutoBackup.tsx`
- Modify: `src/app/layout.tsx`, `src/app/settings/page.tsx`
- Test: `tests/autobackup.test.ts`

**Interfaces:**
- Consumes: `exportAll()` (`src/lib/db.ts`), `dayKey()` (`src/lib/stats.ts`).
- Produces:
  - `autoBackupDue(lastDate: string | null, today: string): boolean`
  - `backupsToPrune(names: string[], keep?: number /* 7 */): string[]` (chỉ xét tên khớp `english-work-life-backup-YYYY-MM-DD.json`)
  - `autoBackupSupported(): boolean` (`"showDirectoryPicker" in window`)
  - `pickBackupFolder(): Promise<void>` (lưu handle vào `db.cache` key `autobackup:dir`)
  - `autoBackupStatus(): Promise<{ folder: string | null; last: string | null; permission: "granted" | "prompt" | "denied" | null }>`
  - `runAutoBackup(opts?: { force?: boolean }): Promise<"written" | "not-due" | "no-folder" | "need-permission" | "unsupported" | "error">`
    - Ngày sao lưu gần nhất lưu ở `db.cache` key `autobackup:last`.
    - Hàm không bao giờ throw.

- [ ] **Step 1: Viết test thất bại:**

```ts
it("due once per day", () => {
  expect(autoBackupDue(null, "2026-12-02")).toBe(true);
  expect(autoBackupDue("2026-12-02", "2026-12-02")).toBe(false);
  expect(autoBackupDue("2026-12-01", "2026-12-02")).toBe(true);
});
it("prunes all but the 7 newest backup files and ignores other files", () => {
  const names = Array.from({ length: 9 }, (_, i) => `english-work-life-backup-2026-11-${String(20 + i).padStart(2, "0")}.json`);
  expect(backupsToPrune([...names, "notes.txt"]).sort()).toEqual(names.slice(0, 2));
});
```

- [ ] **Step 2: Chạy** `npx vitest run tests/autobackup.test.ts`. Kỳ vọng: FAIL.
- [ ] **Step 3: Viết `autobackup.ts`.**
  - Phần dùng trình duyệt gọi `handle.queryPermission({ mode: "readwrite" })` và chỉ ghi khi kết quả là `granted`.
  - Hàm "Cấp lại quyền" gọi `requestPermission` và chỉ chạy trong click handler.
  - Ghi file: `getFileHandle(name, { create: true })` → `createWritable()` → `write(json)` → `close()`.
  - Prune: lặp `handle.values()` → `removeEntry`.
- [ ] **Step 4: Chạy lại** test. Kỳ vọng: PASS.
- [ ] **Step 5: Viết `AutoBackup.tsx`.** Đây là client component không render gì, gọi `runAutoBackup()` một lần sau mount, có trễ khoảng 5 s để không tranh tài nguyên khi mở app. Gắn vào `layout.tsx`.
- [ ] **Step 6: Thêm mục "Sao lưu tự động" trong Cài đặt:**
  - Các nút: chọn thư mục, tên thư mục, lần gần nhất, "Sao lưu ngay" (`force`), "Cấp lại quyền" (khi `prompt`), "Tắt" (xoá 2 key cache).
  - Kèm gợi ý dùng thư mục Google Drive for desktop.
  - Trình duyệt không hỗ trợ (điện thoại, Firefox) thì ghi "Chỉ có trên Chrome/Edge máy tính".
- [ ] **Step 7: Chạy** `npx vitest run`, `npm run lint`, `npm run build`. Kỳ vọng: tất cả PASS.

---

### Task 6: Kiểm tra tay & dọn dữ liệu thử

- [ ] Kiểm tra tay trên cổng 3210:
  - **Buổi E-Tutor:** 3 lượt nói bằng micro, có một lần cố ý ngừng khoảng 2 s.
    - Tổng kết hiện "Độ trôi chảy" hợp lý: tốc độ 80–160, ngừng ≥ 1, ngừng dài nhất khoảng 2 s.
    - Lượt gõ phím không làm lỗi.
  - **`/stats`:** cột tuần này có số liệu.
  - **Benchmark:**
    - Nói đủ 2 phút, có lúc im khoảng 8 s; bộ ghi không tự dừng.
    - Lưu được và nghe lại được.
    - Làm lần 2 thì thấy so sánh ↑/↓.
    - Banner `/tutor` biến mất sau khi làm.
  - **Sao lưu tự động:**
    - Chọn thư mục thử trong scratchpad → file JSON xuất hiện.
    - Mở lại app cùng ngày thì không ghi thêm.
    - Khôi phục file đó vào một hồ sơ trình duyệt khác thì có benchmark (không có audio).
- [ ] Dọn dữ liệu thử: phiên E-Tutor, xpEvents (`meta.sessionId`), benchmarks và audio `benchmark:*`, key `autobackup:*`, file trong thư mục thử.
- [ ] Báo chủ dự án; chỉ commit khi được yêu cầu.

**Xong khi** (roadmap): sau 2 buổi thấy chỉ số trên biểu đồ; benchmark lưu và phát lại được; sao lưu tự động ghi file mỗi ngày.
