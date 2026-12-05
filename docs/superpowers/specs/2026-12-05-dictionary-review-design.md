# Phase 8 — Tra từ và ôn từ vựng (thiết kế)

**Ngày:** 2026-12-05 · **Chủ dự án:** Tùng (Operations Supervisor offshore, B2) · **Sau:** Phase 7 (`5f6c678`)
**Phase 9 (sau):** nâng cấp giao diện + GSAP, giữ nền tối. Có thiết kế riêng.

## 1. Mục đích

Tùng gặp từ lạ ở mọi nơi: tài liệu kỹ thuật, email, tin tức, lúc nói chuyện. Hiện app chỉ tra được khi bấm vào từ trong bài Shadowing.

Phase 8 thêm ba việc:
- **Trang "Tra từ" riêng:** gõ hoặc nói một từ/cụm từ, nhận ngay nghĩa Việt, mỗi nghĩa một câu ví dụ (kèm bản dịch), cùng ảnh minh hoạ nếu có.
- **Lưu từ** vào Sổ từ vựng.
- **Nhắc ôn đúng hạn** bằng flashcard kiểu Anki, kể cả khi app đang tắt (trên laptop).

**Thành công khi:**
- Tra một từ mất ≤ 3 s với Gemma, và tức thì với từ đã tra trước đó.
- Từ đã lưu xuất hiện lại để ôn đúng lịch.
- Sáng nào có từ đến hạn, Windows tự hiện thông báo "Có N từ cần ôn".

## 2. Mục tiêu / không làm / tránh

**Mục tiêu**
- Nhập bằng bàn phím hoặc micro (Web Speech / Whisper như Phase 7).
- Kết quả có 1–4 nghĩa thông dụng. Mỗi nghĩa gồm: từ loại, nghĩa Việt, 1 câu ví dụ tiếng Anh, bản dịch câu ví dụ. Kèm IPA và nút nghe (Kokoro).
- Ảnh minh hoạ cho từ cụ thể (thiết bị, đồ vật, con vật…), lấy từ kho ảnh miễn phí.
- Lưu theo từng nghĩa. Một từ lưu một thẻ; lưu thêm nghĩa thì gộp vào thẻ đó.
- Flashcard hai chiều, xen kẽ:
  - **Anh → Việt:** thấy từ + câu ví dụ, nhớ nghĩa.
  - **Việt → Anh:** thấy nghĩa Việt + ảnh, phải nói hoặc gõ ra từ tiếng Anh; app chấm.
- Nhắc ôn:
  - **Trong app:** chấm số trên mục Từ vựng, banner trang chủ (đã có), và thông báo trình duyệt lúc mở app (tối đa 1 lần/ngày, chỉ khi Tùng đã cho phép).
  - **Windows:** tác vụ mỗi sáng hiện thông báo kể cả khi app tắt.

**Không làm**
- Thông báo đẩy trên điện thoại khi app đóng (cần máy chủ đồng bộ). Điện thoại vẫn có nhắc trong app.
- Tự đồng bộ từ vựng giữa máy và điện thoại (vẫn qua sao lưu Drive như hiện nay).
- AI vẽ ảnh; kho ảnh trả phí.

**Tránh (dù chạy được vẫn coi là hỏng)**
- Nghĩa sai hoặc quá hiếm làm rối người học. Chỉ lấy nghĩa thông dụng; nghĩa chuyên ngành dầu khí chỉ khi thật sự phổ biến.
- Ảnh sai nghĩa (ví dụ "trip" ra ảnh đi du lịch trong khi nghĩa là ngắt máy). Ảnh gắn với từ khoá của **từng nghĩa**, không với từ trần. Không chắc thì không hiện ảnh.
- Thông báo làm phiền: tối đa 1 lần/ngày, chỉ khi thật có từ đến hạn.
- Flashcard không dùng được offshore khi mạng yếu: ảnh của từ đã lưu phải nằm sẵn trong máy.

## 3. Ràng buộc

- Next.js 16 (đọc `node_modules/next/dist/docs/` trước khi viết route), Dexie (DB `english-work-life`, đang v3), Vitest. Giao diện tiếng Việt.
- AI qua `generateJsonWith(engine)` sẵn có: Local (Gemma 12B), Cloud (Gemini, đã có hedging), Tự động. Bản Vercel dùng Gemini.
- Ảnh đi qua route máy chủ của app (không lộ khoá, có lưu đệm). Bản Vercel cũng dùng được.
- Không tự đổi cài đặt hệ thống. Tác vụ Windows: Claude viết script, **Tùng tự chạy** để tạo.
- Sao lưu (JSON) không chứa blob ảnh, giống `recordings`.

## 4. Cách làm đã chọn

| Quyết định | Đã chọn | Phương án khác |
|---|---|---|
| Nguồn nội dung | **AI tạo toàn bộ** (Gemma/Gemini). Tra được cụm từ, chạy offline với Gemma. | Từ điển miễn phí + AI dịch (cần mạng, không tra được cụm). Từ điển offline (nặng, nghĩa khô). |
| Ảnh | **Kho ảnh miễn phí**: Openverse, dự phòng Wikimedia Commons. | Pixabay/Unsplash (cần key). AI vẽ. |
| Flashcard | **Hai chiều xen kẽ, một lịch ôn chung** cho mỗi thẻ. | Chỉ Anh → Việt; chỉ Việt → Anh. |
| Nhắc ôn | **Trong app + tác vụ Windows** đọc file sao lưu tự động. | Chỉ trong app; Google Calendar/email. |
| Thứ tự | **Phase 8 tra từ + ôn**, Phase 9 giao diện. | Giao diện trước. |

## 5. Thiết kế

### 5.1 Trang `/dictionary` ("Tra từ")

Mục mới trên sidebar (icon Search), đặt ngay trên "Từ vựng".

```
┌ [ compressor ..................... ] [🎤] [Tra] ┐
│ compressor  /kəmˈpresər/  🔊        ┌────────┐   │
│                                     │  ảnh   │   │
│ 1. (n) máy nén                      └────────┘   │
│    The gas compressor tripped at 3 a.m.  🔊      │
│    → Máy nén khí bị ngắt lúc 3 giờ sáng. [+ Lưu] │
│ 2. (n) cơ ép (y học)                    [+ Lưu]  │
│    ...                                           │
└──────────────────────────────────────────────────┘
Đã tra gần đây: valve · hand over · reliable · …
```

- Enter hoặc nút Tra để tìm. Micro: nói xong thì transcript điền vào ô và tự tra. Sửa được trước khi tra lại.
- Nhập tiếng Việt (có dấu) thì AI trả về từ tiếng Anh tương ứng, cùng khuôn kết quả: mỗi nghĩa là một từ Anh. **(Claude đề xuất)**
- "Đã tra gần đây": 20 từ cuối, bấm để mở lại ngay từ bộ đệm.
- Nút "Lưu" theo nghĩa. Đã lưu thì hiện "Đã lưu ✓". Từ đã có trong sổ thì hiện nhãn "Có trong Sổ từ vựng".

### 5.2 API

**`POST /api/dictionary`** `{ query, engine }` → `DictEntry`:

```ts
interface DictSense {
  pos: string;            // n, v, adj, phrase…
  meaning_vi: string;     // ngắn gọn
  example: string;        // 1 câu, tự nhiên; ưu tiên ngữ cảnh công việc/offshore khi hợp nghĩa
  example_vi: string;
  image_query: string | null; // 1–3 từ tiếng Anh tả vật cụ thể để tìm ảnh; null nếu nghĩa trừu tượng
}
interface DictEntry {
  query: string;
  headword: string;       // dạng gốc (lemma) hoặc cụm từ chuẩn
  ipa: string | null;     // từ CMU như /api/define; null với cụm từ không có
  from_vi: boolean;       // người dùng nhập tiếng Việt
  senses: DictSense[];    // 1–4, thông dụng nhất trước
  not_found?: boolean;    // gõ sai/không phải từ: kèm gợi ý
  suggestions?: string[];
}
```

- Prompt chỉ lấy nghĩa thông dụng, tối đa 4, và cấm bịa. Từ gõ sai thì trả `not_found` kèm tối đa 3 gợi ý chính tả.
- Tier `fast`, nhiệt độ 0,2.
- Client lưu đệm theo `dict:<query chuẩn hoá>` (`cached()` trong `db.cache`), nên lần sau và khi offline đều ra ngay.

**`GET /api/image?q=<image_query>`** → `{ url, thumb, source, license, creator } | null`:
- Openverse (`api.openverse.org/v1/images`, ẩn danh), lấy ảnh đầu tiên có giấy phép cho phép, `mature=false`. Không có thì thử Wikimedia Commons.
- Lưu đệm trên máy chủ (bộ nhớ, 24 giờ) và ở client theo query.
- Giới hạn của Openverse khi dùng ẩn danh nhỏ, nên chỉ gọi cho nghĩa có `image_query`, và mỗi lần tra tối đa 2 ảnh (2 nghĩa đầu).

### 5.3 Dữ liệu

`VocabCard` thêm các trường (không đánh index, không cần đổi schema Dexie):

```ts
senses?: DictSense[];      // các nghĩa đã lưu (thẻ từ trang Tra từ)
imageKey?: string;         // khoá ảnh trong bảng images
imageCredit?: string;      // "Tên tác giả · CC BY · Openverse"
```

- `meaning` / `example` / `exampleVi` vẫn được điền từ nghĩa đầu, để màn hình và CSV cũ chạy như trước.
- **Bảng mới `images`** (Dexie v4: `images: "key"`): `{ key, blob, at }`. Ảnh thumbnail của từ đã lưu được tải về đây để flashcard dùng được offline. Không đưa vào sao lưu.
- `addVocab` hiện bỏ qua từ trùng. Thêm `addSense(text, sense, image?)`: chưa có thì tạo thẻ, có rồi thì gộp nghĩa (không trùng `meaning_vi`).

### 5.4 Flashcard hai chiều

- Mỗi thẻ vẫn chỉ **một lịch SM-2** (`srs.ts` giữ nguyên).
- Chiều của lần ôn: `reps` chẵn → Anh → Việt; lẻ → Việt → Anh. Chỉ thẻ có nghĩa Việt mới có chiều Việt → Anh; thẻ câu hoặc thẻ không có nghĩa luôn Anh → Việt.
- **Anh → Việt:** như hiện nay. Mặt trước là từ + câu ví dụ, tự đọc từ. Mặt sau là các nghĩa + ảnh.
- **Việt → Anh:**
  - Mặt trước: nghĩa Việt, ảnh, và câu ví dụ có từ bị che (`The gas ____ tripped…`).
  - Tùng **nói** (micro) hoặc **gõ** câu trả lời. App so với từ gốc: không phân biệt hoa thường, chấp nhận biến thể -s/-ed/-ing và lỗi 1 ký tự với từ ≥ 6 chữ.
  - Lật thẻ thì hiện đúng/sai, kèm IPA và nghe. Nút chấm điểm vẫn do Tùng bấm: app chỉ gợi ý ("Nhớ" khi đúng, "Quên" khi sai).
- XP giữ như cũ (1 XP / 2 thẻ).

### 5.5 Nhắc ôn

**Trong app**
- Sidebar: chấm số đỏ cạnh "Từ vựng" = số thẻ đến hạn (live query).
- Trang chủ: banner hiện có.
- Thông báo trình duyệt:
  - Cài đặt có nút "Bật thông báo ôn từ"; app chỉ xin quyền khi Tùng bấm.
  - Khi app mở, nếu có từ đến hạn và hôm nay chưa báo, hiện một thông báo. Bấm vào thì mở `/vocab`.
  - Lưu ngày đã báo trong `db.cache`.

**Windows (laptop, kể cả khi app tắt)**
- Dựa trên **sao lưu tự động hằng ngày** (Phase 6): file `english-work-life-backup-YYYY-MM-DD.json` chứa bảng `vocab` với mốc `due`.
- Mốc `due` chỉ đổi khi ôn trong app. Vì vậy dù file cũ vài ngày (không mở app), số từ đến hạn tính từ file vẫn đúng.
- `scripts/review-reminder.ps1 -BackupFolder <thư mục>`:
  1. Đọc file sao lưu mới nhất.
  2. Đếm thẻ có `due <= bây giờ`.
  3. Nếu > 0 thì hiện Windows toast "English, Work & Life: có N từ cần ôn", kèm 3 từ đầu.
  4. Bấm vào toast thì chạy `launch.vbs` và mở `/vocab`.
- `scripts/install-review-reminder.ps1 -BackupFolder <thư mục> [-At 07:30]` tạo Scheduled Task chạy mỗi ngày. **Tùng tự chạy** (Claude không tự tạo).
- Có lệnh gỡ: `-Uninstall`.
- Cài đặt (mục Sao lưu tự động) hiện hướng dẫn và lệnh copy được. Thư mục sao lưu do Tùng chọn trong trình duyệt, nên trình duyệt không biết đường dẫn thật; Tùng tự điền đường dẫn vào lệnh.

### 5.6 Nơi khác

- Nút "Tra từ nhanh" trên trang chủ: ô nhập và Enter thì chuyển tới `/dictionary?q=…`.
- Popup tra từ trong bài Shadowing giữ nguyên (đã có ngữ cảnh câu).

## 6. Kiểm thử

- **Logic thuần (TDD):**
  - chuẩn hoá query, phát hiện tiếng Việt;
  - gộp nghĩa (`addSense`);
  - chọn chiều thẻ;
  - chấm câu trả lời Việt → Anh (biến thể, lỗi 1 ký tự);
  - đếm đến hạn từ JSON sao lưu (viết bằng JS để test, PowerShell làm theo cùng quy tắc);
  - quy tắc "báo tối đa 1 lần/ngày".
- **Route:** mock LLM trả JSON; `/api/image` với Openverse mock (có ảnh / không có / lỗi → `null`).
- **Kiểm tra tay:**
  - tra "compressor", "trip", "hand over", "reliable", "máy nén", "compresor" (gõ sai);
  - lưu 2 nghĩa của "trip";
  - ôn hai chiều, nói câu trả lời;
  - tắt mạng rồi ôn (ảnh vẫn hiện);
  - chạy `review-reminder.ps1` bằng tay để thấy toast;
  - Engine Local và Cloud.
- Dọn dữ liệu thử sau khi kiểm tra.

## 7. Phần để người làm tự quyết

- Chi tiết bố cục và style trong khuôn class hiện có (`card`, `btn-*`, `chip`). Phase 9 sẽ làm đẹp chung.
- Câu chữ prompt, miễn đúng các quy tắc ở 5.2.
- Thứ tự thẻ trong phiên ôn (giữ cách hiện tại: hạn sớm trước).
- **Cách bấm toast mở app:** chọn cách nào cũng được, miễn kết quả cuối là app đang chạy và mở ở `/vocab`. Nếu cần đường dẫn, `launch.ps1` được thêm tham số `-Path /vocab`. **Không** đăng ký giao thức (protocol) mới trong Windows: đó là đổi cài đặt hệ thống.
- **Ghi nguồn ảnh:** ảnh Openverse/Wikimedia cần ghi nguồn theo giấy phép. Hiện `imageCredit` một dòng chữ nhỏ dưới ảnh, ở trang Tra từ và mặt sau flashcard.

## 8. Các điểm Claude tự quyết (Tùng xem và sửa nếu cần)

1. Nhập tiếng Việt thì tra ngược sang tiếng Anh.
2. Một lịch ôn chung cho cả hai chiều. Anki tách thành 2 thẻ; cách này đơn giản hơn và không nhân đôi số thẻ phải ôn.
3. Chỉ lấy ảnh cho 2 nghĩa đầu, và chỉ khi nghĩa đó là vật cụ thể.
4. Thông báo trình duyệt tối đa 1 lần/ngày, chỉ sau khi Tùng bật trong Cài đặt.
5. Giờ nhắc Windows mặc định 07:30, đổi được bằng `-At`.
