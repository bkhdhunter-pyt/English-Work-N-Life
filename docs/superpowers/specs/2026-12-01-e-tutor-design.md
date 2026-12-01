# E-Tutor & Cây tri thức — Thiết kế (v2)

Ngày: 2026-12-01 · Trạng thái: chờ chủ dự án duyệt · Nền: `2026-11-24-english-work-life-design.md` (v1)

## Mục đích

Bổ sung **E-Tutor**: gia sư hội thoại tiếng Anh **tự do theo chủ đề**, hiểu bối cảnh **Onshore / Offshore** của
chủ dự án (Operations Supervisor, giàn khí, chu kỳ 3 tuần on / 3 tuần off), chạy bằng **Gemma local (LM Studio) +
Kokoro TTS** hoặc **Gemini API (cloud)**. Mỗi câu nói được phân tích để gợi ý cách nói đúng hơn, tự nhiên hơn,
ngắn gọn hơn, chuyên nghiệp hơn tuỳ hoàn cảnh. Mọi hoạt động luyện tập tạo **điểm thưởng (XP)** để nuôi
**một cái cây** lớn dần qua 100 level (ảnh trong `levels/`).

## Khác biệt với "Nói với AI" (v1)

| | Nói với AI (v1, giữ nguyên) | E-Tutor (mới) |
|---|---|---|
| Kiểu hội thoại | Nhập vai kịch bản cố định, có nhiệm vụ | Trò chuyện mở theo chủ đề người dùng nêu |
| Bối cảnh | Chung chung | Onshore (đời sống, sở thích) / Offshore (công việc thật) |
| Trí nhớ | Không | Hồ sơ, nhật ký công việc, ghi chú tutor (người dùng duyệt trước khi lưu) |
| Góp ý | Sửa lỗi + câu tự nhiên, hiện ngay | 4 chiều (Sửa lỗi / Tự nhiên / Ngắn gọn / Chuyên nghiệp), dạng gọn, bấm để mở |
| Luyện lại | Không | Nút **"Nói lại"**: nói lại câu đã sửa, chấm bằng `scoreSentence` |
| Engine | Gemini | Local (Gemma) hoặc Cloud (Gemini), chọn được |

Dùng lại: `useRecorder`, `speech.ts`, `scoreSentence`, `addVocab`, mẫu giao diện của `ChatView`, `retry.ts`.

## Quyết định đã chốt (chủ dự án trả lời 2026-12-01)

1. Offshore dùng **laptop MSI, mạng ổn định** → giữ Web Speech API để nhận dạng giọng nói. Whisper local là tuỳ chọn (Phase 7).
2. **Cho phép** gửi nội dung công việc offshore lên Gemini cloud. Không cần cảnh báo bắt buộc.
3. Góp ý: **gọn + mở khi cần**. Mỗi câu chỉ hiện một nhãn nhỏ; bấm vào mới xem chi tiết; cuối buổi tổng kết đầy đủ.
4. XP tính từ **tất cả hoạt động** (E-Tutor, Nói với AI, Shadowing, Dictation, ôn Từ vựng). E-Tutor có hệ số cao nhất.

## Mục tiêu

1. Chọn engine: **Local / Cloud / Auto** (Auto = Local nếu đang chạy, không thì Cloud; Cloud hết lượt → thử Local).
2. Chế độ **Onshore / Offshore**: tự đổi theo lịch hitch (ngày bắt đầu + 21/21 ngày), có nút đổi tay.
3. Chủ đề có sẵn cho từng chế độ, cộng thêm chủ đề tự tạo và "Free talk".
4. Mỗi lượt nói: tutor trả lời nhanh, phần góp ý chạy song song và không chặn hội thoại.
5. Góp ý 4 chiều kèm chấm điểm nhỏ; nút Nghe / Nói lại / Lưu cụm từ.
6. Tổng kết buổi: điểm, lỗi lặp lại, cụm nên học, chỉ số trôi chảy, XP nhận được, ghi chú đề xuất lưu.
7. XP ghi vào sổ cái (ledger), level 1–100, cây đổi hình theo mốc, có hiệu ứng lên level.
8. TTS Kokoro (local) với đường lùi về giọng trình duyệt.

## Không làm ở v2

Nhiều người dùng, đồng bộ đám mây, app di động gốc, chấm phát âm theo âm vị, bảng xếp hạng, mua bán vật phẩm bằng XP.

## Điều không được xảy ra (anti-goals)

- **Mất XP/level** do lỗi dữ liệu → XP chỉ là tổng của sổ cái `xpEvents`, có trong file sao lưu.
- Tutor **sửa thuật ngữ chuyên ngành** (PTW, MoC, PSV, SCSSSV, ESD, TAR, DOR, CBTA…) hoặc **đổi ý** câu nói.
- Lỗi ở phần góp ý làm **mất câu trả lời** của tutor (hai lời gọi độc lập).
- Local engine tắt → treo/không báo gì. Phải báo rõ bằng tiếng Việt và cho chuyển sang Cloud bằng một nút.
- Lộ API key ra trình duyệt. URL local (LM Studio, Kokoro) cũng chỉ gọi từ server route.

## Kiến trúc

### 1. Lớp LLM provider (`src/lib/llm/`)

```
src/lib/llm/types.ts          Engine = "local" | "cloud" | "auto"; JsonRequest (giữ nguyên shape hiện có); LlmProvider
src/lib/llm/gemini.ts         chuyển từ src/lib/gemini.ts (giữ src/lib/gemini.ts re-export để route cũ không vỡ)
src/lib/llm/openai-compat.ts  POST {LOCAL_LLM_BASE_URL}/chat/completions, response_format json_schema
src/lib/llm/index.ts          getProvider(engine) + chính sách fallback + health check có cache 30 s
```

- `LlmProvider { id; generateJson<T>(req): Promise<T>; ping(): Promise<boolean> }`.
- OpenAI-compat dùng được cho **LM Studio** (mặc định `http://localhost:1234/v1`), có cấu trúc JSON bằng
  `response_format: { type: "json_schema", json_schema: { name, schema, strict: true } }`. Ollama (endpoint `/v1`)
  cần kiểm tra lại khi triển khai.
- Parse an toàn: cắt bỏ khối `<think>…</think>` nếu model trả về, lấy object JSON đầu tiên, validate các khoá bắt buộc.
  Sai → gọi lại 1 lần với lời nhắc "Return only valid JSON matching the schema".
- Lỗi dùng chung `GeminiError` → đổi tên thành `LlmError` (code: `NO_KEY` | `QUOTA` | `LOCAL_DOWN` | `FAILED`).
- Engine do client gửi kèm mỗi request (`engine` trong body). Server tự quyết khi gặp `auto`.
- AI coach phát âm (gửi audio) **chỉ chạy Cloud**, vì Gemma local chưa chắc nhận audio.

Biến môi trường mới (`.env.local.example`):

```
LOCAL_LLM_BASE_URL=http://localhost:1234/v1
LOCAL_LLM_MODEL=            # đúng id model trong LM Studio (GET /v1/models)
LOCAL_TTS_BASE_URL=http://localhost:8880/v1
LOCAL_TTS_VOICE=af_heart
```

### 2. TTS (`src/lib/tts.ts`, `/api/tts`)

- `speak(text, opts)` hiện tại → thêm engine `"browser" | "kokoro"`.
- Kokoro chạy qua **Kokoro-FastAPI** (Docker, endpoint OpenAI-compatible `POST /v1/audio/speech`, cổng 8880).
  Client gọi `/api/tts` (server proxy) → nhận `audio/mpeg` → phát. Cache theo hash(text+voice+speed) trong bộ nhớ phiên.
- Kokoro không chạy được → tự lùi về `speechSynthesis` và hiện cảnh báo nhỏ một lần.
- Cài đặt: chọn giọng (Mỹ/Anh, nam/nữ), tốc độ, nút "Nghe thử".
- VRAM: nếu Gemma chiếm gần hết GPU thì chạy Kokoro bản CPU. Model 82M đủ nhanh trên CPU.

### 3. Nhận dạng giọng nói

Giữ `useRecorder` (Web Speech API + MediaRecorder). Bổ sung:
- Giới hạn 30 s lên **60 s** cho E-Tutor (cấu hình qua option), vì trả lời mở thường dài hơn.
- Trả kèm `blob` để tính chỉ số trôi chảy (mục 7).

### 4. Hồ sơ, chế độ, chủ đề, trí nhớ

```ts
// localStorage (qua useStored), key "ewl-tutor-profile"
TutorProfile {
  name: "Tùng"; role; workplace; level: "B2"; goals_vi: string;
  hitch: { startDate: "YYYY-MM-DD"; onDays: 21; offDays: 21; firstIs: "offshore" | "onshore" } | null;
  modeOverride: "onshore" | "offshore" | null;   // null = theo lịch hitch
  engine: Engine; feedbackStrictness: "light" | "normal" | "strict";
  tutorName: "Alex";
}

// IndexedDB (Dexie v2)
TutorTopic   { id; mode; title; title_vi; angle; register: "casual" | "professional" | "formal"; openers: string[]; custom? }
TutorSession { id++; mode; topicId; engine; messages: TutorMessage[]; summary?; xpAwarded; createdAt; updatedAt }
WorkLogEntry { date; done: string[]; ongoing: string[]; planned: string[]; notes?: string }   // offshore
TutorNote    { id++; mode; text; createdAt; sessionId }                                   // chỉ lưu khi người dùng bấm duyệt
XpEvent      { id++; at; date; source: XpSource; amount; meta? }
```

`currentMode(profile, today)` là **hàm thuần** (có unit test): tính theo `startDate` và chu kỳ `onDays + offDays`, có override.

Chủ đề mặc định (người dùng sửa/xoá/thêm được):

| Onshore (register casual → professional) | Offshore (register professional / formal) |
|---|---|
| AI & technology | Daily operations: done / ongoing / planned |
| Personal growth & habits | People management: team, conflict, coaching, performance |
| Leadership | Reporting: DOR, handover note, incident report, email lên onshore |
| Football | Meetings with management / vendors / contractors |
| Current news (xem mục 6) | Safety talk: toolbox talk, PTW/MoC discussion, lessons learnt |
| Free talk | Free talk (work) |

Ngữ cảnh gửi cho LLM mỗi lượt (giới hạn khoảng 1.500 token): tóm tắt hồ sơ, chủ đề, 10 ghi chú gần nhất của
chế độ đó, nhật ký công việc 3 ngày gần nhất (offshore), 12 tin nhắn gần nhất của phiên.

### 5. Luồng một lượt nói: 2 lời gọi song song

```
Người dùng nói → transcript
  ├─ POST /api/tutor/reply     → { reply, reply_vi }              (hiện + đọc ngay)
  └─ POST /api/tutor/feedback  → TurnFeedback                     (gắn vào bong bóng khi xong)
```

```ts
TurnFeedback {
  verdict: "great" | "good" | "fix";
  correction: { corrected: string; explanation_vi: string } | null;   // chỉ lỗi ngữ pháp/từ thật
  natural: string | null;        // cách người bản xứ nói
  concise: string | null;        // chỉ khi câu gốc > 12 từ và rút được ≥ 20 %
  professional: string | null;   // theo register của chủ đề (formal cho chủ đề Reporting)
  tips_vi: string[];             // tối đa 2
  scores: { grammar: 0-5; vocabulary: 0-5; clarity: 0-5; register: 0-5 };
  phrases: { en: string; vi: string }[];   // tối đa 2 cụm đáng học
}
```

Giao diện dưới bong bóng người dùng:
- Nhãn gọn: `✓ Tốt` / `✎ 1 lỗi` / `★ Có cách hay hơn` (màu theo verdict).
- Bấm vào → mở các tab **Sửa lỗi | Tự nhiên | Ngắn gọn | Chuyên nghiệp** (ẩn tab không có nội dung). Mỗi tab có 🔊 Nghe, 🎤 **Nói lại**, 🔖 Lưu.
- "Nói lại": ghi âm → `scoreSentence(target, heard)` → ≥ 85 % là đạt, được XP thưởng.
- Cài đặt độ khắt khe: light (chỉ lỗi nặng), normal, strict (soi cả collocation, register).

Đề xuất system prompt (Claude Code tinh chỉnh khi triển khai):

```
[reply — onshore]
You are {tutorName}, a curious, well-read friend and English conversation partner for {name},
a Vietnamese offshore operations supervisor (CEFR B2). Topic: {topic.title} — {topic.angle}.
Talk like a real person: 2–4 spoken sentences, share your own view briefly, then ask ONE open question.
Follow his lead if he changes direction. Never correct his English here (feedback is handled separately).

[reply — offshore]
You are {tutorName}, an experienced offshore operations mentor and English coach for {name}
(Operations Supervisor). Topic: {topic.title}. Help him think through his real work: what was done,
what is ongoing, what is next, people issues, reports. Ask clarifying questions, give practical,
concise advice from general industry practice. Never invent facts about his platform, people or numbers;
ask instead. Keep technical terms and acronyms exactly as he uses them. 2–4 sentences, one question.

[feedback]
Evaluate ONLY the learner's last utterance. It comes from speech recognition: ignore punctuation and
capitalisation, and treat likely mis-recognised words charitably. Preserve meaning and keep all technical
terms/acronyms unchanged. Target register: {register}. Strictness: {strictness}.
Return null for any field that would not genuinely improve the sentence. explanation_vi and tips_vi in Vietnamese.
```

### 6. Chủ đề "Current news"

- **Cloud**: lời gọi 1 dùng Gemini + `google_search` để lấy bản tin ngắn (5 tin) theo sở thích trong hồ sơ
  (AI, football, Việt Nam & thế giới, oil & gas), dạng văn bản thường. Lời gọi 2 (nếu cần cấu trúc) mới dùng JSON schema.
  Tách 2 bước vì kết hợp search với JSON schema có lỗi đã được báo cáo. **Cache 1 lần/ngày**, vì Gemini 3 tính phí
  theo từng truy vấn search.
- **Local**: không có tìm kiếm → người dùng dán đoạn tin/bài báo vào làm ngữ cảnh. Tuỳ chọn: đọc file tin tức hằng ngày từ một thư mục cấu hình sẵn.

### 7. Chỉ số trôi chảy (`src/lib/fluency.ts`, hàm thuần, không cần LLM)

Từ `Float32Array` PCM (giải mã blob như `audio.ts`): khung 20 ms, RMS, ngưỡng im lặng thích nghi →
`speechSeconds`, `pauseCount (>700 ms)`, `longestPause`, `wpm = words / speechSeconds × 60`, `fillers` (um/uh/like/you know trong
transcript; lưu ý Chrome thường lược bớt "um"). Hiện ở tổng kết buổi và biểu đồ xu hướng trong Thống kê.

### 8. XP & cây (`src/lib/xp.ts`, hàm thuần)

**Đường cong level:** cần `50 + 10·L` XP để đi từ level L lên L+1 (L = 1…99).

| Mốc | Tổng XP | Ở mức ~150 XP/ngày (45 phút) |
|---|---|---|
| Level 2 | 60 | ngày đầu |
| Level 10 | 900 | ~1 tuần |
| Level 30 | 5.800 | ~6 tuần |
| Level 50 | 14.700 | ~3,5 tháng |
| Level 100 | 54.450 | ~1 năm |

**Quy tắc thưởng** (mỗi quy tắc là một `XpSource`; có trần theo ngày):

| Nguồn | XP | Trần/ngày |
|---|---|---|
| E-Tutor: lượt nói ≥ 5 từ | 2 (+1 nếu verdict `great`) | — |
| E-Tutor: "Nói lại" đạt ≥ 85 % | 3 | 30 |
| E-Tutor: hoàn thành buổi (≥ 6 lượt) | 15 (+10 nếu điểm tổng kết ≥ 80) | — |
| Nói với AI: hoàn thành kịch bản | 10 (+1/lượt) | — |
| Shadowing: câu ≥ 80 % | 1 | 40 |
| Dictation: câu đúng | 1 | 30 |
| Từ vựng: mỗi 2 thẻ ôn | 1 | 20 |
| Lần luyện đầu tiên trong ngày | 5 | 5 |
| Chuỗi 7 ngày liên tục | 20 | — |

- Quá 200 XP/ngày thì phần vượt chỉ được tính 50 % (chống "cày").
- Chuỗi ngày được **1 lần "đóng băng"/tuần** (ngày bận vẫn giữ chuỗi), hợp với lịch offshore.
- `levelFromXp(total) → { level, intoLevel, needed, stage }`, tối đa 100.
- `stageForLevel(L)`: ảnh có ngưỡng `[1…9, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100]` → chọn ngưỡng lớn nhất ≤ L.
  Trong thư mục không có `lv65+`, `lv75+`, `lv85+`, `lv95+`, và `lv30.png` không có dấu `+` (khác các file cùng nhóm).
- Ảnh gốc rất nặng (lv1 ≈ 8 MB) → script chuyển sang WebP rộng 600 px vào `public/levels/` (giữ nguyên ảnh gốc).
- Giao diện `TreeCard` (Trang chủ, E-Tutor, thu nhỏ ở Sidebar): ảnh cây, level, thanh tiến độ, "Hình kế tiếp ở level X".
  Lên level → toast. Sang ảnh mới → modal có hiệu ứng phóng to/toả sáng.
- Không luyện ≥ 3 ngày → cây hơi nhạt màu (CSS `saturate`) và có lời nhắc tưới cây. **Không bao giờ trừ XP.**

### 9. Dexie v2 & sao lưu

`db.version(2).stores({ ...v1, tutorTopics: "id, mode", tutorSessions: "++id, mode, topicId, updatedAt",
workLog: "date", tutorNotes: "++id, mode, createdAt", xpEvents: "++id, date, source, at" })`.
Thêm các bảng này vào `EXPORT_TABLES`; backup `version: 2`, import vẫn nhận file v1.
**Sao lưu tự động** (tuỳ chọn): File System Access API ghi JSON vào thư mục người dùng chọn, mỗi ngày 1 lần.

### 10. Trang & điều hướng

- `/tutor`: thanh chế độ (Onshore/Offshore, ghi "tự động theo hitch"), chọn engine có chấm trạng thái (xanh/đỏ),
  TreeCard, lưới chủ đề, ô nhật ký công việc nhanh (offshore), phiên gần đây.
- `/tutor/[id]`: màn hội thoại (dựa trên `ChatView`) + nhãn góp ý + tổng kết.
- `/settings`: thêm các mục Engine (URL, model, nút Kiểm tra), TTS Kokoro (giọng, Nghe thử), Hồ sơ & lịch hitch, Độ khắt khe góp ý.
- Sidebar: thêm "E-Tutor" (icon `GraduationCap`) ngay dưới Trang chủ. Cây thu nhỏ đặt ở chân Sidebar.
- `/stats`: thêm XP theo ngày, chỉ số trôi chảy theo tuần.

## Rủi ro & ghi chú

- **VRAM**: RTX 5080 laptop phải chia GPU cho Gemma + Kokoro. Ưu tiên GPU cho Gemma, Kokoro chạy CPU. Đo độ trễ thực tế.
- **Độ trễ mục tiêu**: tutor trả lời < 3 s (Cloud), < 6 s (Local); góp ý < 8 s.
- **JSON từ model local** có thể sai định dạng → parse an toàn + gọi lại 1 lần + unit test với các ca hỏng.
- **Gemini gói miễn phí**: theo điều khoản Gemini API, nội dung gửi qua gói không trả phí có thể được Google dùng để
  cải thiện sản phẩm. Chủ dự án đã chấp nhận cho nội dung công việc. Nếu muốn chặt hơn, bật "Offshore → ưu tiên Local".
- Web Speech API cần mạng (dịch vụ nhận dạng của Chrome/Edge). Nếu mạng offshore xấu đi → Phase 7 (Whisper local).

## Quyết định do Claude đề xuất (chủ dự án có thể đổi)

Tên tutor "Alex"; đường cong `50 + 10·L`; bảng XP và các mức trần ở trên; đọc/ghi hồ sơ qua localStorage (giống `ewl-voice`);
hai lời gọi riêng cho reply/feedback; ghi chú tutor chỉ lưu khi người dùng duyệt.
