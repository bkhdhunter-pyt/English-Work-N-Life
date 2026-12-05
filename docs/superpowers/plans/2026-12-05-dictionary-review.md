# Phase 8 — Tra từ, flashcard hai chiều và nhắc ôn — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang "Tra từ" (gõ hoặc nói; 1–4 nghĩa, mỗi nghĩa 1 ví dụ, kèm ảnh nếu có), lưu theo nghĩa vào Sổ từ vựng, flashcard hai chiều xen kẽ, nhắc ôn trong app và bằng thông báo Windows.

**Architecture:**
- AI tạo nội dung qua `generateJsonWith` sẵn có (`/api/dictionary`).
- Ảnh tìm qua Openverse, dự phòng Wikimedia (`/api/image`). Bytes ảnh tải về qua proxy có danh sách host cho phép (`/api/image/file`), rồi lưu vào bảng Dexie mới `images` để ôn offline.
- Logic thuần nằm trong `src/lib/dictionary.ts`, `src/lib/images.ts`, `src/lib/review-reminder.ts` (TDD).
- Thông báo Windows: script PowerShell đọc file sao lưu tự động mới nhất.

**Tech Stack:** Next.js 16 route handlers, Dexie 4 (lên v4), Vitest + fake-indexeddb, Web Notifications API, PowerShell 5.1 + WinRT toast, Task Scheduler (Tùng tự cài).

**Spec:** `docs/superpowers/specs/2026-12-05-dictionary-review-design.md`

## Global Constraints

- Giao diện tiếng Việt. Next.js 16: đọc `node_modules/next/dist/docs/` trước khi viết route.
- Lint React compiler: không gọi `Date.now()` trong render hay handler (đưa vào helper trong lib); không setState trực tiếp trong effect (dùng callback của promise).
- Mỗi kết quả tra có 1–4 nghĩa thông dụng; tier `fast`, nhiệt độ 0,2. Mỗi lần tra tìm ảnh tối đa cho 2 nghĩa đầu có `image_query`.
- Bảng `images` không đưa vào sao lưu (giống `recordings`). Sao lưu vẫn `version: 3`.
- Không tự thay đổi cài đặt hệ thống và không tự tạo Scheduled Task: Claude viết script, Tùng tự chạy. Không đăng ký protocol mới.
- Thông báo trình duyệt tối đa 1 lần/ngày, chỉ sau khi Tùng bấm bật trong Cài đặt. Giờ nhắc Windows mặc định `07:30`.
- Không commit trừ khi chủ dự án yêu cầu.

## Review Focus

1. **AI trả JSON lệch khuôn** (quá 4 nghĩa, nghĩa rỗng, thiếu `example_vi`, `senses: []`): trang vẫn hiện kết quả sạch hoặc "Không tìm thấy", không crash. Test `cleanEntry` ở Task 1.
2. **Openverse bị giới hạn lượt hoặc hỏng mạng:** không hiện ảnh vỡ; lưu từ vẫn thành công khi không tải được ảnh. Test `pickOpenverse`/`pickWikimedia` với JSON rỗng và lỗi (Task 2); test `saveSense` khi `fetchImageBlob` trả null (Task 3).
3. **`/api/image/file` thành proxy mở** (SSRF tới `127.0.0.1:11434`, `file:`, host lạ): bị từ chối 400. Test `isAllowedImageUrl` ở Task 2.
4. **Trả lời Việt → Anh với cụm từ và dạng biến đổi** ("hand over" / "handed over", "valves", "tripping") và lỗi gõ nhỏ: chấm đúng. Câu sai hẳn hoặc rỗng: chấm sai. Test `checkAnswer` ở Task 1.
5. **File sao lưu cũ, thiếu `vocab` hoặc hỏng JSON:** đếm 0 và không hiện toast. Thẻ có `due: 0` (mới lưu): tính là đến hạn. Test `countDueInBackup` ở Task 6.

---

## File Structure

```
src/lib/dictionary.ts              Task 1: kiểu DictSense/DictEntry + logic thuần (chuẩn hoá, làm sạch, gộp nghĩa, chiều thẻ, chấm)
src/lib/dictionary-prompt.ts       Task 1: system prompt + schema JSON
src/app/api/dictionary/route.ts    Task 1
src/lib/images.ts                  Task 2: chọn ảnh từ JSON Openverse/Wikimedia, allowlist host
src/app/api/image/route.ts         Task 2: GET ?q= → ImageHit | null
src/app/api/image/file/route.ts    Task 2: GET ?u= → bytes ảnh (allowlist, ≤ 2 MB)
src/lib/db.ts                      Task 3: v4 bảng images, trường mới của VocabCard, saveSense()
src/lib/dictionary-client.ts       Task 3: lookupWord() (cache), findImage(), fetchImageBlob()
src/app/dictionary/page.tsx        Task 4: trang Tra từ
src/components/Sidebar.tsx         Task 4: mục "Tra từ"; Task 6: chấm số đến hạn
src/app/page.tsx                   Task 4: ô "Tra từ nhanh"
src/components/Flashcards.tsx      Task 5: hai chiều, ảnh, nghĩa, ô trả lời + micro
src/lib/review-reminder.ts         Task 6: shouldNotify, countDueInBackup
src/components/ReviewNotifier.tsx  Task 6: thông báo trình duyệt lúc mở app (mount trong layout)
src/components/ReviewReminderSettings.tsx  Task 6: nút bật thông báo + hướng dẫn tác vụ Windows
scripts/review-reminder.ps1, scripts/install-review-reminder.ps1   Task 6
tests/dictionary.test.ts, tests/images.test.ts, tests/vocab-senses.test.ts, tests/review-reminder.test.ts
```

---

### Task 1: Logic tra từ + `/api/dictionary`

**Files:** Create `src/lib/dictionary.ts`, `src/lib/dictionary-prompt.ts`, `src/app/api/dictionary/route.ts` · Test `tests/dictionary.test.ts`

**Interfaces — Produces:**
- `DictSense`, `DictEntry` đúng như spec mục 5.2. Thêm vào `DictEntry` trường `provider?: string` để client biết engine.
- `normalizeQuery(q: string): string`: trim, bỏ dấu câu ở hai đầu, gộp khoảng trắng, chữ thường, `’` → `'`. Dùng làm khoá cache `dict:<…>`.
- `isVietnamese(q: string): boolean`: true nếu có ký tự dấu tiếng Việt (`/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i`).
- `cleanEntry(raw: unknown, query: string): DictEntry`: ép kiểu an toàn; tối đa 4 nghĩa; bỏ nghĩa thiếu `meaning_vi` hoặc `example`; `example_vi` thiếu thì `""`; `image_query` rỗng thì `null`. Không còn nghĩa nào thì `not_found: true`, `suggestions` ≤ 3.
- `mergeSenses(old: DictSense[] | undefined, add: DictSense[]): DictSense[]`: bỏ trùng theo `meaning_vi` đã chuẩn hoá (trim, chữ thường).
- `cardDirection(card: { reps: number; meaning?: string; senses?: DictSense[]; kind: string }): "en-vi" | "vi-en"`.
- `blankWord(example: string, word: string): string`: thay mọi lần xuất hiện của từ/cụm từ (kể cả dạng -s/-es/-ed/-ing, không phân biệt hoa thường) bằng `____`.
- `checkAnswer(answer: string, target: string): boolean`.

- [ ] **Step 1: Viết test thất bại**

```ts
expect(normalizeQuery("  Compressor! ")).toBe("compressor");
expect(normalizeQuery("Hand   over’s")).toBe("hand over's");
expect(isVietnamese("máy nén")).toBe(true);
expect(isVietnamese("compressor")).toBe(false);

const raw = { headword: "trip", senses: [
  { pos: "v", meaning_vi: "ngắt (máy)", example: "The pump tripped.", example_vi: "Bơm bị ngắt.", image_query: "" },
  { pos: "n", meaning_vi: "", example: "x", example_vi: "x", image_query: null },
  ...Array.from({ length: 5 }, (_, i) => ({ pos: "n", meaning_vi: `nghĩa ${i}`, example: `Ex ${i}.`, image_query: "trip" })),
] };
const e = cleanEntry(raw, "trip");
expect(e.senses).toHaveLength(4);
expect(e.senses[0].image_query).toBeNull();
expect(e.senses[1].example_vi).toBe("");
expect(cleanEntry({ senses: [], suggestions: ["compressor", "compress", "a", "b"] }, "compresor"))
  .toMatchObject({ not_found: true, suggestions: ["compressor", "compress", "a"] });
expect(cleanEntry("garbage", "x").not_found).toBe(true);

expect(mergeSenses([{ pos: "v", meaning_vi: "Ngắt (máy)", example: "a", example_vi: "", image_query: null }],
  [{ pos: "v", meaning_vi: "ngắt (máy) ", example: "b", example_vi: "", image_query: null },
   { pos: "n", meaning_vi: "chuyến đi", example: "c", example_vi: "", image_query: "trip" }])).toHaveLength(2);

expect(cardDirection({ reps: 0, meaning: "máy nén", kind: "word" })).toBe("en-vi");
expect(cardDirection({ reps: 1, meaning: "máy nén", kind: "word" })).toBe("vi-en");
expect(cardDirection({ reps: 1, kind: "word" })).toBe("en-vi");
expect(cardDirection({ reps: 1, meaning: "câu", kind: "sentence" })).toBe("en-vi");

expect(blankWord("The pump tripped twice. Trip it again.", "trip")).toBe("The pump ____ twice. ____ it again.");
expect(blankWord("She handed over the shift.", "hand over")).toBe("She ____ the shift.");

expect(checkAnswer("Compressor", "compressor")).toBe(true);
expect(checkAnswer("valves", "valve")).toBe(true);
expect(checkAnswer("tripping", "trip")).toBe(true);
expect(checkAnswer("handed over", "hand over")).toBe(true);
expect(checkAnswer("compresor", "compressor")).toBe(true);   // 1 ký tự, từ ≥ 6 chữ
expect(checkAnswer("vale", "valve")).toBe(false);            // từ < 6 chữ: phải đúng
expect(checkAnswer("pump", "compressor")).toBe(false);
expect(checkAnswer("", "compressor")).toBe(false);
```

- [ ] **Step 2:** Chạy `npx vitest run tests/dictionary.test.ts`. Kỳ vọng: FAIL.
- [ ] **Step 3: Viết code.**
  - `checkAnswer` và `blankWord` so theo từng từ của mục tiêu. Mỗi từ khớp nếu bằng nhau sau khi bỏ hậu tố `s|es|ed|d|ing` (cả hai phía, kể cả nhân đôi phụ âm cuối như `tripped`, `tripping`), hoặc nếu khoảng cách Levenshtein ≤ 1 khi từ dài ≥ 6. Dạng bất quy tắc: chấp nhận nếu Tùng tự chấm "Nhớ"; không cần bảng bất quy tắc.
  - `dictionary-prompt.ts` xuất `buildDictionaryPrompt(query: string, fromVi: boolean): { system: string; user: string }` và `DICTIONARY_SCHEMA`.
  - Prompt (tiếng Việt, như `/api/define`) ghi rõ các quy tắc:
    - chỉ nghĩa thông dụng, 1–4 nghĩa, phổ biến nhất trước;
    - ví dụ tự nhiên, ngắn (≤ 18 từ), ưu tiên ngữ cảnh vận hành/offshore khi hợp nghĩa;
    - `image_query` là 1–3 từ tiếng Anh tả vật cụ thể, `null` nếu trừu tượng;
    - không bịa; gõ sai thì `senses: []` + `suggestions`;
    - nhập tiếng Việt thì mỗi nghĩa là một từ/cụm tiếng Anh: đặt từ tiếng Anh vào `headword` của mục chính và ghi `meaning_vi` theo nghĩa Việt.
- [ ] **Step 4: Route `POST /api/dictionary`.**
  - Nhận `{ query, engine }`. Query rỗng hoặc dài quá 60 ký tự → 400.
  - Gọi `generateJsonWith(engine, { tier: "fast", temperature: 0.2, … })`, rồi `cleanEntry`. `ipa = wordToIpa(headword)` khi `headword` là một từ, còn lại `null`.
  - Trả về kèm header `X-LLM-Provider`; lỗi đi qua `errorResponse`.
- [ ] **Step 5:** Chạy `npx vitest run`. Kỳ vọng: PASS.
- [ ] **Step 6: Thử thật.** `curl` với `{query:"compressor",engine:"local"}`, `"máy nén"`, `"compresor"`. Kỳ vọng: JSON đúng khuôn, `compresor` cho `not_found` kèm gợi ý.

### Task 2: Ảnh minh hoạ

**Files:** Create `src/lib/images.ts`, `src/app/api/image/route.ts`, `src/app/api/image/file/route.ts` · Test `tests/images.test.ts`

**Interfaces — Produces:**
- `interface ImageHit { url: string; thumb: string; credit: string; landing: string }`. `credit` dạng `"<creator> · CC BY-SA 2.0 · Openverse"` hoặc `"… · Wikimedia Commons"`.
- `pickOpenverse(json: unknown): ImageHit | null`: kết quả đầu có `thumbnail`, không `mature`. `thumb` = `thumbnail`.
- `pickWikimedia(json: unknown): ImageHit | null`: trang đầu có `imageinfo[0].thumburl`. Credit lấy từ `extmetadata.Artist` (bỏ thẻ HTML) và `LicenseShortName`.
- `isAllowedImageUrl(u: string): boolean`: chỉ `https:`, host thuộc `api.openverse.org`, `upload.wikimedia.org`, `thumb.wikimedia.org`, `live.staticflickr.com`, `*.staticflickr.com`.
- `GET /api/image?q=` → `ImageHit | null` (200).
  - Openverse: `https://api.openverse.org/v1/images/?q=<q>&page_size=5&mature=false`.
  - Không có thì Wikimedia: `action=query&generator=search&gsrnamespace=6&gsrlimit=3&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=400`.
  - Header `User-Agent: EWL-dictionary/1.0`; timeout 6 s mỗi nguồn.
  - Lưu đệm trong bộ nhớ 24 giờ theo `q` đã chuẩn hoá; lỗi thì trả `null`.
- `GET /api/image/file?u=` → bytes ảnh.
  - Ngoài allowlist → 400.
  - `content-type` không phải `image/*` hoặc lớn hơn 2 MB → 415/413.
  - Đi theo redirect chỉ khi URL đích cũng thuộc allowlist.

- [ ] **Step 1: Test thất bại.** Fixture rút gọn từ response thật:

```ts
expect(pickOpenverse({ results: [{ thumbnail: "https://api.openverse.org/v1/images/x/thumb/", url: "https://live.staticflickr.com/a.jpg", creator: "sirdle", license: "by-sa", license_version: "2.0", foreign_landing_url: "https://www.flickr.com/p" }] }))
  .toEqual({ url: "https://live.staticflickr.com/a.jpg", thumb: "https://api.openverse.org/v1/images/x/thumb/", credit: "sirdle · CC BY-SA 2.0 · Openverse", landing: "https://www.flickr.com/p" });
expect(pickOpenverse({ results: [] })).toBeNull();
expect(pickOpenverse(null)).toBeNull();
expect(pickWikimedia({ query: { pages: { "1": { title: "File:A.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/a.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:A.jpg", extmetadata: { Artist: { value: "<a href='x'>Bob</a>" }, LicenseShortName: { value: "CC BY 4.0" } } }] } } } }))
  .toMatchObject({ thumb: "https://upload.wikimedia.org/a.jpg", credit: "Bob · CC BY 4.0 · Wikimedia Commons" });
expect(pickWikimedia({})).toBeNull();
expect(isAllowedImageUrl("https://api.openverse.org/v1/images/x/thumb/")).toBe(true);
expect(isAllowedImageUrl("https://farm5.staticflickr.com/a.jpg")).toBe(true);
expect(isAllowedImageUrl("http://upload.wikimedia.org/a.jpg")).toBe(false);
expect(isAllowedImageUrl("https://127.0.0.1:11434/")).toBe(false);
expect(isAllowedImageUrl("https://evil.com/?u=https://upload.wikimedia.org")).toBe(false);
expect(isAllowedImageUrl("file:///C:/x.png")).toBe(false);
```

- [ ] **Step 2:** Chạy test. Kỳ vọng: FAIL. **Step 3:** Viết code. **Step 4:** Chạy test. Kỳ vọng: PASS.
- [ ] **Step 5: Thử thật.**
  - `curl "localhost:3210/api/image?q=gas%20compressor"` → có `thumb`; tải `thumb` qua `/api/image/file` → `image/*`.
  - `/api/image/file?u=http://127.0.0.1:11434` → 400.

### Task 3: Lưu theo nghĩa + ảnh offline

**Files:** Modify `src/lib/db.ts` · Create `src/lib/dictionary-client.ts` · Test `tests/vocab-senses.test.ts`

**Interfaces:**
- Consumes: `DictSense`, `mergeSenses` (Task 1); `ImageHit` (Task 2).
- Produces:
  - `VocabCard` thêm `senses?: DictSense[]; imageKey?: string; imageCredit?: string`.
  - Dexie `version(4).stores({ images: "key" })`; `ImageRow { key: string; blob: Blob; at: number }`; `db.images`.
  - `saveSense(input: { text: string; ipa?: string | null; sense: DictSense; image?: { hit: ImageHit; blob: Blob } | null }): Promise<"created" | "merged" | "exists">`
    - Chưa có thẻ (`vocabKey(text)`): tạo thẻ mới `kind` = `"phrase"` nếu có khoảng trắng, ngược lại `"word"`; `due: 0`; `senses: [sense]`; điền `meaning` = `"(pos) meaning_vi"`, `example`, `exampleVi`.
    - Có thẻ rồi: `mergeSenses`, rồi ghép `meaning` thành `"(pos) a; (pos) b"`. Trả `"exists"` khi nghĩa đã có.
    - Có `image` và thẻ chưa có ảnh: lưu `images` với `key = "vocab:" + vocabKey(text)`, đặt `imageKey` và `imageCredit`.
  - `dictionary-client.ts` (`"use client"`):
    - `lookupWord(query: string): Promise<DictEntry>`: `cached("dict:" + normalizeQuery(q), () => postAi("/api/dictionary", { query }))`. Không lưu đệm kết quả `not_found`.
    - `findImage(q: string): Promise<ImageHit | null>`: cache `img:<q>`.
    - `fetchImageBlob(hit: ImageHit): Promise<Blob | null>`: qua `/api/image/file?u=`; lỗi thì null.
    - `recentLookups(): Promise<string[]>`: 20 mục cuối, lưu trong `db.cache` key `dict:recent`. `pushRecent(q)` đưa từ mới lên đầu và bỏ trùng.
- Bảng `images` **không** thêm vào `EXPORT_TABLES`. `clearAll`, nếu có, xoá luôn `images`.

- [ ] **Step 1: Test thất bại** (fake-indexeddb, như `db-merge.test.ts`):

```ts
const s = (m: string) => ({ pos: "v", meaning_vi: m, example: `ex ${m}`, example_vi: "", image_query: null });
expect(await saveSense({ text: "Trip", sense: s("ngắt (máy)") })).toBe("created");
expect(await saveSense({ text: "trip", sense: s("chuyến đi") })).toBe("merged");
expect(await saveSense({ text: "trip", sense: s("Ngắt (máy)") })).toBe("exists");
const c = await db.vocab.where("key").equals("trip").first();
expect(c!.senses).toHaveLength(2);
expect(c!.meaning).toBe("(v) ngắt (máy); (v) chuyến đi");
expect(c!.due).toBe(0);
await saveSense({ text: "hand over", sense: s("bàn giao"), image: { hit: { url: "u", thumb: "t", credit: "Bob · CC BY · Openverse", landing: "l" }, blob: new Blob(["x"]) } });
const h = await db.vocab.where("key").equals("hand over").first();
expect(h!.kind).toBe("phrase");
expect(await db.images.get(h!.imageKey!)).toBeTruthy();
expect(JSON.parse(await exportAll()).data.images).toBeUndefined();
```

- [ ] **Step 2:** Chạy test. Kỳ vọng: FAIL. **Step 3:** Viết code. **Step 4:** Chạy `npx vitest run`. Kỳ vọng: toàn bộ PASS, kể cả `db-merge.test.ts`.

### Task 4: Trang Tra từ, sidebar, ô tra nhanh

**Files:** Create `src/app/dictionary/page.tsx` · Modify `src/components/Sidebar.tsx`, `src/app/page.tsx`

**Interfaces — Consumes:** `lookupWord`, `findImage`, `fetchImageBlob`, `recentLookups`, `pushRecent` (Task 3); `saveSense` (Task 3); `useRecorder` (Phase 7, có `transcribing`); `speak`; `useAiReady` / `NO_AI_HINT`.

- [ ] **Step 1: Trang `/dictionary`** theo bản phác ở spec 5.1:
  - Đọc `?q=` (qua `PageProps` của trang server bọc một component client, như `/unlock`) và tự tra.
  - Ô nhập (`autoFocus`, Enter để tra), nút micro (`useRecorder({ autoStop: true, maxSeconds: 8, silenceMs: 1200 })`: transcript bỏ dấu chấm cuối, điền vào ô rồi tự tra), nút Tra.
  - Kết quả: headword, IPA, nút nghe (`speak(headword)`). Mỗi nghĩa: số thứ tự, `(pos)`, nghĩa Việt, câu ví dụ (nút nghe), bản dịch, nút "Lưu" → "Đã lưu ✓" / "Có trong Sổ từ vựng".
  - Ảnh: hiện ở bên phải (dưới trên điện thoại), cho tối đa 2 nghĩa đầu có `image_query`. `loading="lazy"`, bỏ ảnh nếu `onError`; credit chữ nhỏ dưới ảnh.
  - Khi lưu một nghĩa có ảnh: `fetchImageBlob`, rồi `saveSense({ …, image })`. Không tải được thì lưu không ảnh.
  - `not_found`: "Không tìm thấy “x”. Có phải bạn muốn:" + các gợi ý (bấm để tra).
  - "Đã tra gần đây": các chip.
  - Chưa có AI → `NO_AI_HINT`. Đang tra → spinner. Lỗi → thông báo đỏ và nút Thử lại.
  - `from_vi` → dòng phụ "Tra từ tiếng Việt → tiếng Anh".
  - Ping practice: `usePracticeTimer("vocab")`.
- [ ] **Step 2:** Sidebar thêm `{ href: "/dictionary", label: "Tra từ", icon: Search }` ngay trước "Từ vựng".
- [ ] **Step 3:** Trang chủ thêm ô "Tra từ nhanh" (form GET tới `/dictionary`, input `name="q"`), đặt gần thẻ Từ vựng.
- [ ] **Step 4:** `npx tsc --noEmit`, `npm run lint`. Kỳ vọng: không lỗi.
- [ ] **Step 5: Kiểm tra tay** (browser pane, engine Local):
  - tra "compressor", "trip", "hand over", "reliable", "máy nén", "compresor";
  - lưu 2 nghĩa của "trip"; thấy thẻ ở `/vocab`;
  - tra lại "compressor" → ra ngay (cache).
  - Ảnh: "compressor" có ảnh, "reliable" không.

### Task 5: Flashcard hai chiều

**Files:** Modify `src/components/Flashcards.tsx`

**Interfaces — Consumes:** `cardDirection`, `blankWord`, `checkAnswer` (Task 1); `db.images` (Task 3); `useRecorder`.

- [ ] **Step 1: Chiều thẻ.** `const dir = cardDirection(card)`.
- [ ] **Step 2: Anh → Việt** như hiện nay. Mặt sau hiện mọi nghĩa trong `senses` (nếu có; không thì `meaning`), ví dụ của từng nghĩa, ảnh + credit.
- [ ] **Step 3: Việt → Anh.**
  - Mặt trước: nghĩa Việt (các nghĩa nối bằng " · "), ảnh nếu có, câu ví dụ đầu đã `blankWord`. **Không** tự đọc từ.
  - Ô nhập + nút micro (`useRecorder({ autoStop: true, maxSeconds: 6, silenceMs: 1200 })`). Enter hoặc nói xong → `checkAnswer`.
  - Sau khi kiểm tra: lật thẻ, hiện "Đúng ✓" / "Chưa đúng · đáp án: <text>", đọc từ, viền nút gợi ý: đúng → "Nhớ", sai → "Quên". Không tự chấm.
  - Space chỉ lật thẻ khi ô nhập không có focus.
- [ ] **Step 4: Ảnh** đọc từ `db.images.get(card.imageKey)`, hiện bằng `URL.createObjectURL` và thu hồi khi đổi thẻ (callback của promise, không setState trực tiếp trong effect).
- [ ] **Step 5:** `npx tsc --noEmit`, `npm run lint`, `npx vitest run`. Kỳ vọng: không lỗi.
- [ ] **Step 6: Kiểm tra tay** với các thẻ lưu ở Task 4:
  - đặt `reps` lẻ cho 1 thẻ (DevTools), ôn: đủ 2 chiều;
  - nói đáp án bằng micro giả lập; thấy ảnh khi tắt mạng (DevTools offline).

### Task 6: Nhắc ôn — trong app và Windows

**Files:** Create `src/lib/review-reminder.ts`, `src/components/ReviewNotifier.tsx`, `src/components/ReviewReminderSettings.tsx`, `scripts/review-reminder.ps1`, `scripts/install-review-reminder.ps1` · Modify `src/components/Sidebar.tsx`, `src/app/layout.tsx`, `src/app/settings/page.tsx`, `scripts/launch.ps1` · Test `tests/review-reminder.test.ts`

**Interfaces — Produces:**
- `shouldNotify(o: { enabled: boolean; permission: NotificationPermission | "unsupported"; due: number; lastDate: string | null; today: string }): boolean`.
- `countDueInBackup(json: string, now: number): { count: number; words: string[] }`. `words` là tối đa 3 từ đến hạn sớm nhất. JSON hỏng hoặc thiếu `data.vocab` → `{ count: 0, words: [] }`.
- `db.cache` keys: `reminder:enabled` (boolean), `reminder:last` (YYYY-MM-DD).
- `launch.ps1 -Path <đường dẫn>` mở `http://localhost:3210<Path>` (mặc định `/`); `-NoBrowser` chỉ khởi động server.

- [ ] **Step 1: Test thất bại:**

```ts
const base = { enabled: true, permission: "granted" as const, due: 3, lastDate: "2026-12-04", today: "2026-12-05" };
expect(shouldNotify(base)).toBe(true);
expect(shouldNotify({ ...base, lastDate: "2026-12-05" })).toBe(false);
expect(shouldNotify({ ...base, due: 0 })).toBe(false);
expect(shouldNotify({ ...base, enabled: false })).toBe(false);
expect(shouldNotify({ ...base, permission: "default" })).toBe(false);
expect(shouldNotify({ ...base, lastDate: null })).toBe(true);

const now = Date.UTC(2026, 11, 5, 0, 30);
const backup = JSON.stringify({ app: "english-work-life", version: 3, data: { vocab: [
  { text: "valve", due: now - 1000 }, { text: "trip", due: 0 }, { text: "later", due: now + 86_400_000 },
  { text: "compressor", due: now - 5000 }, { text: "hand over", due: now - 9000 } ] } });
expect(countDueInBackup(backup, now)).toEqual({ count: 4, words: ["trip", "hand over", "compressor"] });
expect(countDueInBackup("{oops", now)).toEqual({ count: 0, words: [] });
expect(countDueInBackup(JSON.stringify({ data: {} }), now)).toEqual({ count: 0, words: [] });
```

- [ ] **Step 2:** Chạy test. Kỳ vọng: FAIL. **Step 3:** Viết `review-reminder.ts`. **Step 4:** Chạy test. Kỳ vọng: PASS.
- [ ] **Step 5: Sidebar.** Chấm số đỏ cạnh "Từ vựng" khi có thẻ đến hạn: `useLiveQuery(() => db.vocab.where("due").belowOrEqual(nowMs()).count())`, với `nowMs()` là helper trong lib. Hiện "99+" khi > 99.
- [ ] **Step 6: `ReviewNotifier`** (mount trong `layout.tsx`, cạnh `AutoBackup`).
  - 5 s sau khi mở app: đọc các key `reminder:*` và số thẻ đến hạn; nếu `shouldNotify` thì tạo `new Notification("Có N từ cần ôn", { body: 3 từ đầu, icon: "/icons/icon-192.png", tag: "ewl-review" })` và ghi `reminder:last`.
  - Bấm vào thông báo → `window.focus()` và chuyển tới `/vocab`.
- [ ] **Step 7: `ReviewReminderSettings`** (Cài đặt, ngay sau mục Sao lưu tự động):
  - Nút "Bật thông báo ôn từ": `Notification.requestPermission()`, rồi ghi `reminder:enabled`. Hiện trạng thái: Đã bật / Bị chặn (hướng dẫn mở lại trong trình duyệt) / Không hỗ trợ. Có nút tắt.
  - Khối "Nhắc cả khi app đang tắt (Windows)": cần Sao lưu tự động đang bật; ô nhập đường dẫn thư mục sao lưu; lệnh được sinh sẵn để copy:
    `powershell -ExecutionPolicy Bypass -File scripts\install-review-reminder.ps1 -BackupFolder "<đường dẫn>" -At 07:30`.
    Kèm lệnh gỡ `-Uninstall` và lệnh thử ngay `scripts\review-reminder.ps1 -BackupFolder "<đường dẫn>"`.
- [ ] **Step 8: `scripts/review-reminder.ps1 -BackupFolder <dir>`.**
  1. Lấy file `english-work-life-backup-*.json` mới nhất; đếm như `countDueInBackup` (cùng quy tắc: `due <= now`, 3 từ có `due` nhỏ nhất).
  2. Nếu `count > 0`: chạy `launch.ps1 -NoBrowser` để khởi động app nếu chưa chạy.
  3. Hiện toast WinRT (`Windows.UI.Notifications`, AUMID của PowerShell) với tiêu đề "English, Work & Life", nội dung "Có N từ cần ôn: a, b, c"; `activationType="protocol" launch="http://localhost:3210/vocab"`.
  4. Không có file hoặc `count = 0` thì thoát im lặng; ghi một dòng log vào `%LOCALAPPDATA%\EWL\review-reminder.log`.
- [ ] **Step 9: `scripts/install-review-reminder.ps1`.**
  - `-BackupFolder <dir> [-At 07:30] [-Uninstall]`; kiểm tra thư mục tồn tại.
  - `Register-ScheduledTask` tên `EWL Review Reminder`, trigger hằng ngày `-At`, chạy `powershell -WindowStyle Hidden -ExecutionPolicy Bypass -File review-reminder.ps1 -BackupFolder …`, chỉ khi người dùng đã đăng nhập, `StartWhenAvailable`.
  - `-Uninstall` → `Unregister-ScheduledTask -Confirm:$false`. **Claude không chạy script này.**
- [ ] **Step 10:** Chạy `npx vitest run`, `npm run lint`, `npm run build`. Kỳ vọng: PASS.
- [ ] **Step 11: Kiểm tra tay.**
  - Chạy `review-reminder.ps1` trên một thư mục tạm chứa file sao lưu mẫu có 2 thẻ đến hạn → thấy toast; bấm vào → mở `/vocab`.
  - Bật thông báo trong pane (nếu pane cho phép; không thì chỉ kiểm tra logic) và xoá `reminder:last` → thấy thông báo một lần.
  - Xoá thư mục tạm.

### Task 7: Kiểm tra tổng và dọn dữ liệu thử

- [ ] Engine Local và Cloud đều tra được; mỗi lần tra ≤ 3 s với Gemma; lần tra lại tức thì.
- [ ] Dọn dữ liệu thử:
  - thẻ đã lưu, `images`, các key cache `dict:*` / `img:*` / `reminder:*`;
  - practice hôm nay, xpEvents tạo trong lúc thử;
  - file sao lưu mẫu.

  Báo chủ dự án; chỉ commit khi được yêu cầu (kèm logo mới và hai file thiết kế/plan).

**Xong khi:** tra được bằng gõ và nói, ra 1–4 nghĩa kèm ví dụ và ảnh khi hợp; lưu theo nghĩa; ôn hai chiều (kể cả offline, ảnh vẫn hiện); có chấm đỏ và thông báo trong app; script Windows hiện toast "Có N từ cần ôn".
