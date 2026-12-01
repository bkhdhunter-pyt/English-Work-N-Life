# E-Tutor Phase 2 — Lớp LLM Local (Ollama · Gemma 4 12B) / Cloud (Gemini) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mọi tính năng AI (Nói với AI, tổng kết, tra từ, dịch, thêm dấu câu) chạy được bằng **Gemma 4 12B trên máy (Ollama)** hoặc **Gemini (cloud)**, chọn Local / Cloud / Auto, có báo lỗi tiếng Việt và nút chuyển engine.

**Architecture:** Thêm `src/lib/llm/` gồm hai provider cùng giao diện `generateJson`: Gemini (code hiện có, chuyển chỗ) và OpenAI-compatible (fetch thuần tới Ollama `/v1/chat/completions`, `response_format: json_schema`). Một bộ định tuyến thuần (`planProviders`) quyết định thứ tự provider theo engine; route nhận `engine` từ client và trả header `X-LLM-Provider`. Không gửi `engine` → Cloud, y như v1.

**Tech Stack:** Next.js 16 route handlers, `fetch` + `AbortSignal.timeout`, `@google/genai` (giữ), Vitest (mock `fetch`).

**Spec:** `docs/superpowers/specs/2026-12-01-e-tutor-design.md` (mục 1) · **Roadmap:** `docs/superpowers/plans/2026-12-01-e-tutor-roadmap.md` (Phase 2)

## Global Constraints

- Giao diện tiếng Việt; key và URL local chỉ dùng ở server; không commit trừ khi chủ dự án yêu cầu.
- Next.js 16: tra `node_modules/next/dist/docs/` trước khi viết route (AGENTS.md).
- **Không phá v1:** request không có `engine` → Cloud, kết quả như trước. `/api/coach` (gửi audio) luôn Cloud.
- TDD cho mọi logic trong `src/lib/llm/*`.
- Ghi âm, XP, sao lưu không đổi.

## Khảo sát thực tế (2026-12-01, máy chủ dự án)

| Hạng mục | Kết quả |
|---|---|
| LM Studio | Cài rồi nhưng **chưa có model chat** (chỉ `nomic-embed-text`) |
| Ollama 0.40.19 | Có sẵn `gemma4:12b` (8 GB), `gemma4:26b-a4b-it-qat`, `gemma4:e4b` |
| Ollama `/v1/chat/completions` + `response_format.json_schema` (có `type: ["object","null"]`) | Trả JSON đúng schema |
| Độ trễ `gemma4:12b`, mặc định (có suy nghĩ ẩn ~600 token) | 19,5 s lần đầu (nạp model), ~7–9 s sau đó |
| Như trên + `reasoning_effort: "none"` | **~1,8 s**, ~130 token, vẫn sửa lỗi ngữ pháp đúng |
| GPU khi model đã nạp | ~15 GB / 16 GB → Kokoro (Phase 3) nên chạy CPU |

## Quyết định (Claude đề xuất, chủ dự án duyệt cùng plan)

1. **Ollama là mặc định** (`http://localhost:11434/v1`, model `gemma4:12b`): model đã tải sẵn, không cần tải lại 8 GB cho LM Studio. LM Studio vẫn dùng được bằng cách đổi `LOCAL_LLM_BASE_URL=http://localhost:1234/v1`; không có code riêng.
2. **Tắt suy nghĩ ẩn mặc định** (`LOCAL_LLM_REASONING=none`) vì nhanh gấp ~5 lần. Đặt `low`/để trống nếu muốn góp ý kỹ hơn.
3. **Engine mặc định trên máy khách: `auto`** → trên laptop dùng Gemma (nhanh, miễn phí, không giới hạn lượt); trên Vercel/điện thoại không với tới Ollama → tự dùng Gemini.
4. **Làm nóng model**: khi mở màn hội thoại với engine local/auto, gửi một lời gọi nhỏ để Ollama nạp model trước (tránh câu đầu chờ ~20 s).
5. `strict: true` gửi kèm schema (Ollama bỏ qua cờ này, LM Studio dùng được).

## Review Focus

1. Tắt Ollama giữa buổi "Nói với AI" → báo lỗi tiếng Việt kèm nút **"Chuyển sang Cloud"**; bấm là gửi lại đúng câu vừa nói, không mất tin nhắn (kiểm tra tay ở Task 6).
2. Model trả JSON kẹp trong ```json, kèm `<think>…</think>`, hoặc có chữ dẫn trước → vẫn đọc được (test Task 1).
3. Bản Vercel với engine `auto` → không treo chờ Ollama: ping timeout 1,5 s, kết quả cache 30 s (test Task 3).
4. Route cũ gọi không có `engine` → đi Cloud, giống hệt v1 (test Task 3 + kiểm tra tay).
5. Engine `local` nhưng gọi AI coach (audio) → vẫn chạy Cloud; không có Gemini key thì báo rõ (kiểm tra tay Task 6).

---

## File Structure

```
src/lib/llm/types.ts           Engine, ProviderId, LlmError, JsonRequest, LlmProvider, isEngine
src/lib/llm/json.ts            extractJson(text, requiredKeys) — bóc JSON an toàn
src/lib/llm/openai-compat.ts   createOpenAiCompatProvider(opts) — Ollama / LM Studio
src/lib/llm/gemini.ts          geminiProvider (chuyển từ src/lib/gemini.ts, giữ retry/fallback/health)
src/lib/llm/router.ts          planProviders(), createRouter({local, cloud, hasCloud}) → generateJsonWith
src/lib/llm/index.ts           instance mặc định: generateJsonWith, localStatus (cache 30 s), warmUpLocal
src/lib/gemini.ts              re-export (hasGemini, generateJson = Cloud, errorResponse, GeminiError = LlmError)
src/lib/lesson-ai.ts           punctuateWords/translateSentences nhận engine
src/app/api/{chat,chat/summary,define,translate,import}/route.ts   đọc engine, header X-LLM-Provider
src/app/api/status/route.ts    + local: { up, model, models, baseUrl }
src/app/api/llm/warmup/route.ts POST → làm nóng model local
src/lib/engine.ts              ENGINE_KEY, useEngine(), currentEngine()
src/lib/api.ts                 postAi() (tự gắn engine), useAiStatus() {cloud, local}
src/app/settings/page.tsx      mục "Engine AI"
src/app/speaking/[id]/ChatView.tsx, WordLookup.tsx, LessonView.tsx, library/page.tsx, speaking/page.tsx, page.tsx   dùng postAi/useAiStatus
tests/llm-json.test.ts, tests/llm-openai-compat.test.ts, tests/llm-router.test.ts
.env.local.example, README.md
```

---

### Task 1: Kiểu dùng chung + bóc JSON an toàn

**Interfaces — Produces:**
```ts
type Engine = "local" | "cloud" | "auto"; type ProviderId = "local" | "cloud";
class LlmError extends Error { code: "NO_KEY" | "QUOTA" | "LOCAL_DOWN" | "FAILED"; provider?: ProviderId }
interface JsonRequest { tier?: "main" | "fast"; system?: string; parts: (string | Part)[]; schema: object; temperature?: number }   // như hiện tại
interface LlmProvider { id: ProviderId; generateJson<T>(req: JsonRequest): Promise<T>; ping(): Promise<{ up: boolean; model?: string; models?: string[] }> }
isEngine(v: unknown): v is Engine
extractJson(text: string, required: string[]): Record<string, unknown>   // ném Error("BAD_JSON") khi không đọc được / thiếu khoá
```
- [ ] Step 1: `tests/llm-json.test.ts`: JSON thuần; có `<think>…</think>` phía trước; kẹp trong ```json … ```; có câu dẫn "Here is the JSON:" trước; chuỗi chứa `{` `}` bên trong; thiếu khoá bắt buộc → ném `BAD_JSON`; không có JSON → ném.
- [ ] Step 2: FAIL → Step 3: cài đặt (bỏ khối think, bỏ fence, quét object cân ngoặc đầu tiên có xét chuỗi/escape, kiểm tra `required`) → Step 4: PASS.

### Task 2: Provider OpenAI-compatible (Ollama / LM Studio)

**Interfaces — Produces:** `createOpenAiCompatProvider({ baseUrl, model?, reasoningEffort?, timeoutMs = 60_000, fetchImpl = fetch }): LlmProvider`
- Request: `POST {baseUrl}/chat/completions` `{ model, messages: [system?, user], temperature, response_format: { type: "json_schema", json_schema: { name: "result", schema, strict: true } }, reasoning_effort? }`.
- `model` trống → lấy model đầu tiên không phải embedding từ `GET {baseUrl}/models` (nhớ trong tiến trình).
- Nội dung `parts` chỉ nhận chuỗi; có `inlineData` (audio) → `LlmError("FAILED", "Engine local chưa nhận âm thanh…")`.
- JSON hỏng/thiếu khoá → gọi lại **1 lần** với thêm tin nhắn "Return only valid JSON matching the schema." → vẫn hỏng → `FAILED`.
- Không kết nối được (`fetch failed`, `ECONNREFUSED`, timeout) → `LOCAL_DOWN` ("Không kết nối được Ollama ở …"). HTTP 404 / "model not found" → `LOCAL_DOWN` ("Chưa có model … trong Ollama: chạy `ollama pull gemma4:12b`").
- `ping()`: `GET /models` timeout 1,5 s → `{ up, models, model }`.

- [ ] Step 1: `tests/llm-openai-compat.test.ts` (fetch giả lập ghi lại request): gửi đúng `model`, `response_format.json_schema.schema`, `reasoning_effort` khi có cấu hình và **không** gửi khi trống; đọc nội dung bọc `<think>`; JSON hỏng lần 1 → gọi lần 2 có lời nhắc → thành công (đúng 2 lời gọi); hỏng cả 2 → `FAILED`; `fetch` ném `TypeError("fetch failed")` → `LOCAL_DOWN`; HTTP 404 → `LOCAL_DOWN`; model trống → dùng model đầu tiên không chứa "embed"; part âm thanh → `FAILED` không gọi fetch; `ping` khi lỗi → `{ up: false }`.
- [ ] Step 2: FAIL → Step 3: cài đặt → Step 4: PASS.

### Task 3: Gemini provider + bộ định tuyến

**Interfaces — Produces:**
```ts
// router.ts (thuần, test được)
planProviders(engine: Engine, localUp: boolean, hasCloud: boolean): ProviderId[]
  // local → ["local"]; cloud → ["cloud"]; auto → localUp ? ["local", ...(hasCloud ? ["cloud"] : [])] : ["cloud"]
createRouter(deps: { local: LlmProvider; cloud: LlmProvider; hasCloud: () => boolean; localUp: () => Promise<boolean> })
  → { generateJsonWith<T>(engine: Engine, req): Promise<{ data: T; provider: ProviderId }> }
  // thử lần lượt theo planProviders; với auto: lỗi LOCAL_DOWN/FAILED ở local → sang cloud; QUOTA ở cloud → sang local nếu up.
  // engine local/cloud tường minh: không đổi provider, ném lỗi gốc.
// index.ts
generateJsonWith, localStatus(fresh?: boolean) (cache 30 s), warmUpLocal()
// gemini.ts (src/lib) giữ API cũ: generateJson(req) = cloud; hasGemini; errorResponse(e) xử lý LlmError (LOCAL_DOWN → 503, code LOCAL_DOWN)
```
- [ ] Step 1: Chuyển `src/lib/gemini.ts` → `src/lib/llm/gemini.ts` (thành `geminiProvider`, giữ nguyên retry/fallback/health). `src/lib/gemini.ts` chỉ còn re-export. Chạy `npx vitest run` → toàn bộ test cũ PASS (không đổi hành vi).
- [ ] Step 2: `tests/llm-router.test.ts`: bảng `planProviders` (6 ca); auto + local `LOCAL_DOWN` → dùng cloud, trả `provider: "cloud"`; local tường minh + down → ném `LOCAL_DOWN`, cloud **không** được gọi; cloud tường minh + `QUOTA` → ném `QUOTA`; auto + cloud `QUOTA` + local up → local; `localStatus` gọi `ping` 1 lần trong 30 s (đồng hồ giả lập).
- [ ] Step 3: FAIL → Step 4: cài đặt → Step 5: PASS.

### Task 4: Routes nhận engine

**Files:** `chat`, `chat/summary`, `define`, `translate`, `import` routes; `lesson-ai.ts`; `status`; `llm/warmup`.
- `engine = isEngine(body.engine) ? body.engine : "cloud"`; gọi `generateJsonWith(engine, req)`; trả header `X-LLM-Provider`.
- `translate`/`import`: điều kiện "có AI" đổi từ `hasGemini()` thành `hasGemini() || engine !== "cloud"`; `punctuateWords(words, engine)`, `translateSentences(sentences, title, engine)`.
- `/api/status`: thêm `local: { up, model, models, baseUrl }` (gọi `localStatus()`; `?fresh=1` bỏ cache).
- `/api/llm/warmup` (POST): nếu local up → gửi prompt nhỏ (không chờ kết quả quá 1 s) → `{ ok }`.
- [ ] Step 1: Kiểm tra không-đổi-hành-vi: `curl` `/api/define` **không** có engine → header `X-LLM-Provider: cloud`.
- [ ] Step 2: Cùng request với `engine:"local"` → `X-LLM-Provider: local`, JSON hợp lệ; tắt Ollama → HTTP 503 `code: "LOCAL_DOWN"`, thông điệp tiếng Việt.
- [ ] Step 3: `npm run build` PASS.

### Task 5: Phía client — engine, postAi, trạng thái

**Interfaces — Produces:**
```ts
// src/lib/engine.ts
ENGINE_KEY = "ewl-engine"; useEngine(): [Engine, (e: Engine) => void]  // useStored, mặc định "auto"
currentEngine(): Engine                                                  // đọc localStorage (ngoài React)
// src/lib/api.ts
postAi<T>(url, body): Promise<T>        // = postJson(url, { ...body, engine: currentEngine() })
useAiStatus(): { cloud: boolean; local: boolean; ready: boolean } | null   // ready = cloud || local
```
- [ ] Step 1: Thay `postJson` → `postAi` ở: ChatView (chat, summary), WordLookup (define), LessonView (translate), library (import). `ShadowingPanel` (coach) giữ `postJson`.
- [ ] Step 2: Thay `useGeminiReady()` bằng `useAiStatus()?.ready` ở các nút/biểu ngữ AI; nút AI coach vẫn dựa vào `cloud`. Biểu ngữ trang chủ: chỉ hiện khi **cả hai** không có.
- [ ] Step 3: ChatView: lỗi `code === "LOCAL_DOWN"` → nút **"Chuyển sang Cloud"** (đặt engine `cloud`, gọi lại `askAI(messages)`); mount với engine ≠ cloud → `POST /api/llm/warmup` (không chặn giao diện).
- [ ] Step 4: `npx tsc --noEmit`, `npm run lint` → sạch.

### Task 6: Cài đặt "Engine AI", tài liệu, kiểm thử tổng

- [ ] Step 1: Settings → mục **Engine AI**: 3 lựa chọn Local / Cloud / Auto (giải thích một dòng mỗi cái), chấm trạng thái Local (xanh/đỏ, model đang dùng, danh sách model) và Cloud; nút **Kiểm tra** (`/api/status?fresh=1` + làm nóng); hướng dẫn ngắn: mở Ollama, `ollama pull gemma4:12b`, hoặc đổi sang LM Studio qua `.env.local`.
- [ ] Step 2: `.env.local.example`: `LOCAL_LLM_BASE_URL=http://localhost:11434/v1`, `LOCAL_LLM_MODEL=gemma4:12b`, `LOCAL_LLM_REASONING=none`, `LOCAL_LLM_TIMEOUT_MS=60000` (có chú thích). README: mục "AI chạy trên máy (Ollama)".
- [ ] Step 3: `npx vitest run`, `npm run lint`, `npm run build` → PASS.
- [ ] Step 4: Kiểm tra tay trên trình duyệt:
  - Engine Local: 1 kịch bản "Nói với AI" trọn vẹn (có sửa lỗi + tổng kết), tra 1 từ, dịch cả bài 1 bài ngắn. Ghi độ trễ.
  - Engine Cloud: cùng kịch bản chạy như trước.
  - Engine Auto: tắt Ollama → lời tiếp theo tự dùng Cloud.
  - Engine Local + tắt Ollama giữa buổi → thông báo + "Chuyển sang Cloud" gửi lại đúng câu.
  - AI coach (Shadowing) với engine Local → vẫn chạy (Cloud).
- [ ] Step 5: Báo chủ dự án; commit khi được yêu cầu.

---

**Ngoài phạm vi:** Kokoro TTS (Phase 3), E-Tutor (Phase 4). Ghi chú cho Phase 4: lượt trả lời của tutor dùng `reasoning_effort: none` (nhanh), phần góp ý chạy song song có thể bật `low` nếu thấy chất lượng sửa lỗi chưa đủ — cấu hình theo tier, không cần đổi kiến trúc.
