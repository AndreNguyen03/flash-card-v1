# Feasibility Plan: Tự bỏ File / Link để tạo Card cho Topic

> **Câu hỏi:** Có khả thi làm tính năng kéo file, dán link → tự tạo flashcard trong TopicDetail không?
> **Kết luận ngắn:** **Khả thi 100%**. MVP file txt/csv/json + link text (rule-based) làm trong 2-3 ngày, không cần AI. Mở rộng AI auto-generate từ PDF/DOCX/URL dài thì khả thi có điều kiện (cần LLM API + backend proxy + chi phí).

## 1. Hiện trạng (baseline)

| Thành phần | File | Logic hiện tại |
|------------|------|----------------|
| Parser | `packages/shared-utils/src/importParser.ts:21` | `question | answer` / tab / ` - `, skip `#` và empty |
| UI Import | `apps/desktop/src/pages/TopicDetail.tsx:388` | Modal textarea + preview `importParsed.valid/errors` |
| Bulk create | `flashcardsApi.bulkCreate(userId, topicId, valid)` | insert batch |
| Mobile | `apps/mobile/app/topics/[topicId].tsx:288` | cùng parser, modal text |

→ Đã có pipeline **text → valid[] → bulkCreate**. Chỉ cần thêm **file → text** và **link → text** trước parser.

## 2. Phân loại đầu vào

### 2.1 File
| Loại | VD | Cách parse | Độ khó |
|------|----|------------|--------|
| `txt/md` | `q | a` mỗi dòng | Đọc `file.text()` → `parseImportText` | ⭐ Dễ |
| `csv` | `q,a` header | `papaparse` hoặc split `,` + handle quote | ⭐ Dễ |
| `json` | `[{q,a}]` / Anki export | `JSON.parse` → map `{question, answer}` | ⭐ Dễ |
| `pdf/docx` | slide, tài liệu | Cần `mammoth` (docx) + `pdf-parse`/`pdfjs` (pdf) → raw text → mới parse | ⭐⭐ Trung bình (bulk, WASM trên Tauri cần Rust side) |
| `xlsx` | bảng vocab | `SheetJS` → rows → Q/A | ⭐⭐ |

### 2.2 Link
| Loại | VD | Cách lấy text | Rào cản |
|------|----|---------------|---------|
| Web article | `https://vi.wikipedia.org/...` | `fetch(url).text()` → `DOMParser` strip tags → text | **CORS** - browser chặn, cần proxy |
| Notion/GDoc | share link | OAuth / export API | Không khả thi nếu private |
| YouTube | transcript | `youtube-transcript` API | Cần backend |
| Raw text link | `https://example.com/data.txt` | fetch trực tiếp | Dễ nếu CORS allow |

## 3. 3 Kiến trúc khả thi

### Option A: Rule-based (không AI) - MVP khuyến nghị
```
File (txt/csv/json) ─┐
                     ├→ readAsText() → parseImportText() → preview → bulkCreate
Link URL ────────────┘  fetch via proxy → text → parseImportText()
```
- **Pros:** 0 chi phí, offline, 0 key, làm ngay. Đáp ứng 80% case user tự soạn `q|a`.
- **Cons:** Không tự sinh Q/A từ đoạn văn dài. User phải tự format `|`.
- **Effort:** Desktop 1.5 ngày, Mobile 1 ngày, shared-utils 0.5 ngày.

### Option B: AI auto-generate (LLM)
```
File/Link → extract rawText (pdf/docx/fetch) → chunk (~2000 chars) → prompt LLM:
"Từ đoạn văn sau, tạo N flashcard JSON [{question, answer}]..." → validate → preview
```
- **Model:** `gpt-4o-mini` / `claude-3.5-haiku` / `gemini-flash` (rẻ, nhanh) hoặc local `ollama` (Tauri sidecar)
- **Backend cần:** `supabase/functions/generate-cards` (Edge Function) để giấu API key, hoặc `src-tauri/src/ai.rs` gọi OpenAI trực tiếp (desktop offline được nếu dùng Ollama)
- **CORS link:** Edge Function fetch URL server-side → trả text về client → tránh CORS
- **Pros:** Paste 1 link bài báo / drop PDF 50 trang → ra 20 cards tự động
- **Cons:** tốn token (~$0.01/20 cards), cần key, cần rate-limit, hallucination phải có preview/edit trước khi save
- **Effort:** +3-4 ngày (prompt tuning, streaming, error handling)

### Option C: Hybrid (khuyến nghị thực tế)
Phase 1 = A, Phase 2 = B. UI giữ 1 modal với 3 tab: `Text | File | Link`, thêm toggle `AI generate ✨` khi user dán đoạn dài.

## 4. Thiết kế UX (desktop TopicDetail + mobile)

```
[Import ▼] → Modal
┌─────────────────────────────────┐
│ Tab: [Paste Text*] [Drop File] [Link] │
│                                 │
│ File tab: ┌─────────────────┐  │
│  Drag & drop / Click chọn   │  │
│  hỗ trợ .txt .csv .json .md │  │
│  (pdf/docx nếu có AI)       │  │
│ Link tab: [https://... ] [Fetch]│
│  → preview rawText 500 chars │  │
│                                 │
│ Preview: 12 valid · 2 errors   │
│ [ ] Toggle AI: tự sinh từ đoạn dài│
│ [Cancel] [Import 12 cards]      │
└─────────────────────────────────┘
```
- Desktop: `onDragOver/onDrop` + `<input type="file" accept=".txt,.csv,.json,.md">` + `fetch` qua `tauri-plugin-http` (bypass CORS trên desktop)
- Mobile: `expo-document-picker` đã có ở `settings.tsx`, thêm `expo-file-system` read, link dùng `fetch` (CORS ít chặn hơn trên RN) hoặc gọi Edge Function

## 5. Files sẽ đụng

| File mới/sửa | Việc |
|--------------|------|
| `packages/shared-utils/src/fileParser.ts` | NEW: `parseFileContent(text, filename)` → auto detect csv/json/txt |
| `packages/shared-utils/src/linkFetcher.ts` | NEW: `fetchLinkText(url)` → gọi Edge Function `/functions/fetch-url` |
| `supabase/functions/fetch-url/index.ts` | NEW (nếu có Supabase) proxy fetch tránh CORS |
| `supabase/functions/generate-cards/index.ts` | NEW (nếu làm AI) LLM prompt |
| `apps/desktop/src/pages/TopicDetail.tsx:388` | Sửa Modal: thêm Tab, drop zone (`react-dropzone` hoặc native drag), file input |
| `apps/mobile/app/topics/[topicId].tsx:288` | Thêm DocumentPicker + Link input |
| `apps/desktop/src-tauri/...` | Nếu dùng Ollama local: thêm sidecar |

## 6. Rủi ro & Mitigation

| Rủi ro | Mức | Giải pháp |
|--------|-----|-----------|
| CORS khi fetch link client-side | Cao | Desktop dùng `tauri-plugin-http`, mobile/web dùng Edge Function proxy |
| PDF/DOCX parse nặng, crash mobile | TB | Giới hạn 5MB, chunk, chỉ desktop hỗ trợ pdf lúc đầu |
| AI hallucination / Q/A rác | Cao | Bắt buộc preview editable trước khi `bulkCreate`, prompt có JSON schema strict |
| Token cost / rate limit | TB | Giới hạn 30 cards/lần, debounce, cache, cho user tự nhập key |
| Mobile `expo-document-picker` khác MIME desktop | Thấp | Dùng `copyToCacheDirectory:true` + `readAsStringAsync` đã pattern ở `settings.tsx` |

## 7. Đánh giá khả thi tổng

| Tiêu chí | Kết quả |
|----------|---------|
| Kỹ thuật rule-based file txt/csv/json | ✅ **Khả thi cao**, 0 blocker |
| Link fetch text | ✅ **Khả thi**, cần proxy cho web |
| PDF/DOCX extract | ⚠️ Khả thi trung bình, cần thêm lib |
| AI generate | ✅ Khả thi có điều kiện (cần key + backend) |
| Thời gian MVP (không AI) | **2-3 ngày** 1 dev |
| Thời gian Full (có AI) | **6-8 ngày** |
| Chi phí vận hành | Rule-based 0đ, AI ~ $0.15/1000 cards |

## 8. Đề xuất lộ trình

**Phase 1 (MVP - làm ngay):** File `.txt/.csv/.json/.md` drag-drop + Link fetch text → reuse `parseImportText`. Không AI. Đủ cho user tự soạn `q|a`.

**Phase 2 (nâng cấp):** Thêm AI toggle. Khi user paste đoạn văn dài / PDF / URL bài báo → gọi `generate-cards` → ra JSON → preview sửa → import.

**Phase 3 (nice-to-have):** YouTube transcript, Notion export, Anki `.apkg` import.

> **Quyết định:** Nên làm Phase 1 trước để validate nhu cầu, sau đó mới đầu tư AI. Nếu bạn đồng ý Phase 1, mình triển khai ngay trên `TopicDetail.tsx` desktop + mobile trong 1 PR.
