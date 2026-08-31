# Plan Chi Tiết: Phase 2 + 3 - Auto File/Link → Card bằng AI (Bỏ Phase 1)

> **Scope:** Không làm MVP rule-based `q|a`. Làm thẳng **AI auto-generate** từ file (txt/md/csv/json/pdf/docx/xlsx) + link (web/YouTube/Notion) + Anki `.apkg`. User drop 1 PDF 40 trang hoặc paste 1 URL → ra 15-30 cards tự sinh.

## 1. Kiến trúc tổng (Hybrid Client + Edge Function + LLM)

```
┌─────────────┐      drop/paste      ┌──────────────────┐
│ Desktop     │ file/link ─────────► │ Extract Raw Text │  desktop: Rust side (pdf/docx) + JS
│ (Tauri)     │                      │  pdfjs / mammoth │  mobile: JS wasm
└─────────────┘                      └──────┬───────────┘
                                           │ rawText (5k-80k chars)
┌─────────────┐                            ▼
│ Mobile      │ file/link ─────────► ┌──────────────────┐
│ (Expo)      │                      │  Chunk 2000c     │  overlap 200, max 6 chunks
└─────────────┘                      └──────┬───────────┘
                                           │ chunks[]
                                           ▼
                                   ┌──────────────────┐
                                   │ Supabase Edge Fn │  POST /functions/generate-cards
                                   │  /fetch-url      │  (Deno) - proxy CORS + LLM call
                                   │  /transcript     │  - giấu API_KEY, rate-limit
                                   └──────┬───────────┘
                                          │ prompt + chunks
                                          ▼
                                   ┌──────────────────┐
                                   │ LLM Provider     │  OpenAI gpt-4o-mini (khuyến nghị)
                                   │  Anthropic/Gemini│  fallback, hoặc Ollama local
                                   │  Ollama (Tauri)  │  offline không tốn tiền
                                   └──────┬───────────┘
                                          │ JSON [{q,a,source}]
                                          ▼
                                   ┌──────────────────┐
                                   │ Validate + Dedup │  Zod + cosine dedup + length check
                                   └──────┬───────────┘
                                          ▼
                                   ┌──────────────────┐
                                   │ Preview Editable │  Modal cho sửa/xóa trước khi save
                                   └──────┬───────────┘
                                          ▼
                                   flashcardsApi.bulkCreate(topicId, cards)
```

**Tại sao cần Edge Function?** 1) Giấu `OPENAI_API_KEY` (không để trong JS bundle), 2) Bypass CORS khi fetch link, 3) Rate-limit theo `user_id` (sau khi bỏ auth thì theo device_id).

## 2. Pipeline chi tiết từng loại Input

### 2.1 File → Raw Text (shared logic)

| Ext | Lib | Code | Ghi chú |
|-----|-----|------|---------|
| `.txt/.md` | native `file.text()` | `await file.text()` | 0 lib |
| `.csv` | `papaparse@5.4` | `Papa.parse(text, {header:true})` → nếu header `question/answer` → map, nếu không → fallback `parseImportText` | handle quote `"` |
| `.json` | native | `JSON.parse` → check `Array.isArray` + keys `q/question`, `a/answer` → nếu đúng JSON cards → dùng luôn, nếu JSON thô → `JSON.stringify` → cho LLM | Hỗ trợ Anki JSON |
| `.pdf` | `pdfjs-dist@4 + pdf-parse` (desktop Rust `pdf-extract` nhanh hơn) | `PDFJS.getDocument(arrayBuffer).promise → getPage → getTextContent` → join | **Desktop:** dùng `tauri-plugin-fs` read binary + Rust `lopdf` (nhanh, không WASM). **Mobile:** `expo-file-system` + `pdfjs` WASM, giới hạn 5MB |
| `.docx` | `mammoth@1.7` | `mammoth.extractRawText({arrayBuffer})` | Chỉ lấy text, bỏ image/table |
| `.xlsx` | `SheetJS/xlsx@0.18` | `XLSX.read → sheet_to_json` | Row 1 header `Q/A` |
| `.apkg` (Anki Phase 3) | `jszip` + `sql.js` (WASM) | unzip → `collection.anki2` SQLite → `select flds from notes` → split `\x1f` | Cần `sql.js` 1.1MB, chỉ desktop trước |

**File size limit:** 10MB desktop, 5MB mobile. Trên 80k chars → chunk.

**Code mẫu shared:**
```ts
// packages/shared-utils/src/fileExtractor.ts
export async function extractRawText(file: File): Promise<string> {
  const ext = file.name.split('.').pop()!.toLowerCase();
  if (['txt','md'].includes(ext)) return file.text();
  if (ext==='csv') return file.text(); // để LLM tự hiểu, hoặc papaparse trước
  if (ext==='json') return file.text();
  if (ext==='pdf') return extractPdf(await file.arrayBuffer());
  if (ext==='docx') return (await mammoth.extractRawText({arrayBuffer: await file.arrayBuffer()})).value;
  if (ext==='xlsx') return extractXlsx(await file.arrayBuffer());
  throw new Error('Unsupported file');
}
```

### 2.2 Link → Raw Text

**Flow:**
```
user paste "https://en.wikipedia.org/wiki/Photosynthesis"
  → client gọi POST supabase/functions/fetch-url {url}
    → Deno fetch(url, {headers: {UserAgent}}) → check content-type
    → if html: deno-dom hoặc `linkedom` parse → `querySelector('article')` → `innerText` (bỏ script/style/nav)
    → if pdf link: fetch arrayBuffer → pdf extract
    → trả {rawText, title, length} → client chunk → generate-cards
```

**Edge Function `fetch-url` (Deno):**
```ts
// supabase/functions/fetch-url/index.ts
serve(async (req) => {
  const {url} = await req.json();
  // SSRF guard: chỉ allow http/https, block private IP, block file://
  const res = await fetch(url, {headers: {'User-Agent':'FlashLearnBot/1.0'}});
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const article = doc.querySelector('article') ?? doc.querySelector('main') ?? doc.body;
  const text = article.textContent.replace(/\s+/g,' ').slice(0, 50000);
  return new Response(JSON.stringify({rawText: text, title: doc.title}));
});
```

**YouTube (Phase 3):** `supabase/functions/transcript/index.ts` dùng `youtube-transcript` npm hoặc `yt-dlp` wrap. Input `https://youtube.com/watch?v=ID` → `Transcript.get(ID)` → join.

**Notion (Phase 3):** User paste Notion public link → fetch cần `notionhq/client` với token user → để Phase 3 sau, hiện tại báo "Notion private cần export Markdown rồi drop file".

### 2.3 Chunking

RawText 80k chars không gửi 1 lần → vượt token + hallucination.

```
function chunkText(text: string, size=2000, overlap=200): string[] {
  chunks = []
  for (i=0; i<text.length; i+= size-overlap) chunks.push(text.slice(i, i+size))
  return chunks.slice(0, 6) // max 12k chars ~ 3000 tokens input
}
```
- Mỗi chunk gọi LLM 1 lần → 5 cards/chunk → 30 cards max
- Sau đó dedup bằng `Set(normalized question)` + `embedding cosine` nếu có (để v2).
- Giữ `source: chunkIndex` để trace.

### 2.4 Prompt LLM (quan trọng nhất)

**System prompt (chung):**
```
Bạn là trợ lý tạo flashcard. Nhiệm vụ: từ đoạn văn, tạo 5-8 cặp Q/A.

Quy tắc:
- Question: 1 câu hỏi rõ ràng, <=120 chars, không lặp.
- Answer: ngắn gọn <=200 chars, chính xác, không bịa.
- Chỉ dùng thông tin trong đoạn văn, không thêm kiến thức ngoài.
- Trả về JSON thuần: [{"question":"...","answer":"..."}]
- Ngôn ngữ giữ nguyên ngôn ngữ input (VI -> VI, EN -> EN).
```

**User prompt:**
```
Đoạn văn:
"""${chunk}"""

Tạo ${cardsPerChunk} flashcard. Trả JSON array.
```

**Few-shot (2 ví dụ) để tăng chất lượng:**
```json
Input: "Photosynthesis is process by which plants convert light into chemical energy..."
Output: [{"question":"What is photosynthesis?","answer":"Process where plants convert light energy into chemical energy"}]
```

**JSON enforce:** Dùng `response_format: {type:"json_object"}` (OpenAI) hoặc `zod` validate sau:
```ts
const schema = z.array(z.object({question: z.string().min(5).max(500), answer: z.string().min(2).max(2000)}));
```

**Model khuyến nghị:**
| Model | Giá /1M tokens | Tốc độ | Dùng khi |
|-------|----------------|--------|----------|
| `gpt-4o-mini` | $0.15 in / $0.60 out | nhanh | **Mặc định** |
| `gemini-1.5-flash` | free tier | nhanh | fallback rẻ |
| `claude-3.5-haiku` | $1 | vừa | chất lượng cao hơn |
| `ollama/llama3.1:8b` local | 0đ | chậm (cần GPU) | **Tauri offline** (Phase 3) |

**Cost ước:** 1 PDF 40 trang ~ 30k chars → 6 chunks × ~700 tokens = 4200 in + 1500 out ≈ $0.0015 (gần free).

### 2.5 Edge Function `generate-cards` (Deno)

```ts
// supabase/functions/generate-cards/index.ts
import { createClient } from '@supabase/supabase-js';
serve(async (req) => {
  const { chunks, topicId, userId, provider='openai' } = await req.json();
  // Rate-limit: 10 req/min per userId (Upstash Redis hoặc in-memory Map)
  // Auth: check supabase auth header (khi còn auth), nếu no-auth thì check device_id
  let allCards = [];
  for (const chunk of chunks.slice(0,6)) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      headers: {Authorization: `Bearer ${Deno.env.get('OPENAI_KEY')}`},
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.3,
        response_format: {type:'json_object'},
        messages: [{role:'system', content: SYSTEM}, {role:'user', content: `Đoạn:\n"""${chunk}"""\nTạo 5 cards JSON`}],
      }),
    });
    const data = await res.json();
    const cards = JSON.parse(data.choices[0].message.content).cards ?? JSON.parse(data.choices[0].message.content);
    allCards.push(...cards);
  }
  // Dedup + validate zod
  const validated = schema.parse(allCards);
  const deduped = dedup(validated);
  return new Response(JSON.stringify({cards: deduped.slice(0,30)}));
});
```

**Ollama local (Tauri no-cloud):** Nếu user không có key, fallback `http://localhost:11434/api/chat` với `llama3.1:8b`. Code desktop detect `if (!apiKey) → fetch localhost`.

## 3. UI/UX chi tiết (Desktop + Mobile)

**Desktop TopicDetail Modal mới (3 tab):**
```
┌ Modal: Tạo Card tự động ✨ ──────────────┐
│ [ Text ] [ File ] [ Link ]  [AI ✨ ON]  │
│                                         │
│ File tab:                               │
│ ┌─────────────────────────────────────┐ │
│ │  📂 Kéo thả file vào đây             │ │ onDragOver → dashed accent
│ │  hoặc click chọn                     │ │ accept=".txt,.md,.csv,.json,.pdf,.docx,.xlsx,.apkg"
│ │  Hỗ trợ pdf/docx/xlsx/apkg          │ │
│ └─────────────────────────────────────┘ │
│ Link tab: [https://...________] [Fetch] │
│  -> preview rawText 800 chars           │
│                                         │
│ Trạng thái: ⏳ Đang trích xuất...      │
│ Preview: 18 cards sẽ tạo │ ✏️ sửa     │
│ ┌─────────────────────────────────────┐ │
│ │ Q: What is closure? │ A: ... [x]   │ │
│ │ Q: CAP theorem?     │ A: ... [x]   │ │
│ └─────────────────────────────────────┘ │
│ [Hủy] [Tạo 18 cards]                    │
└─────────────────────────────────────────┘
```

**Mobile:** Dùng `expo-document-picker` + `BottomSheet` 3 tab, link tab có `TextInput` + `Fetch` button.

**Component mới:**
- `apps/desktop/src/components/AutoImportModal.tsx` (tách từ TopicDetail inline)
- `apps/desktop/src/hooks/useFileDrop.ts` (drag events)
- `packages/shared-utils/src/fileExtractor.ts`, `linkFetcher.ts`, `aiPrompt.ts`

## 4. Files thay đổi cụ thể

| File | Thay đổi |
|------|----------|
| `packages/shared-utils/src/fileExtractor.ts` | NEW: extractRawText, extractPdf, extractDocx |
| `packages/shared-utils/src/chunker.ts` | NEW: chunkText |
| `packages/shared-utils/src/aiPrompt.ts` | NEW: SYSTEM_PROMPT, buildPrompt |
| `supabase/functions/fetch-url/index.ts` | NEW |
| `supabase/functions/generate-cards/index.ts` | NEW |
| `supabase/functions/transcript/index.ts` | NEW (Phase 3 YouTube) |
| `apps/desktop/src/pages/TopicDetail.tsx` | Refactor Modal → import `AutoImportModal`, thêm state `file, link, aiCards` |
| `apps/mobile/app/topics/[topicId].tsx` | Tương tự + DocumentPicker |
| `apps/desktop/src-tauri/Cargo.toml` | Thêm `tauri-plugin-http` (fetch bypass CORS), optional `ollama sidecar` |
| `apps/desktop/package.json` | Thêm `pdfjs-dist`, `mammoth`, `xlsx`, `papaparse`, `jszip`, `sql.js` |
| `apps/mobile/package.json` | Thêm `expo-document-picker` đã có, thêm `mammoth` nếu cần docx mobile |
| `.env` | Thêm `OPENAI_API_KEY`, `ANTHROPIC_KEY` (chỉ server, không commit) |

## 5. Bảo mật & Lưu trữ Key

- **Không** để key trong `apps/desktop/src` JS bundle (dễ extract).
- Desktop: lưu key trong `tauri-plugin-store` encrypted hoặc `keychain` (dùng `tauri-plugin-stronghold`), hoặc chỉ lưu trên Edge Function env.
- Mobile: `expo-secure-store` nếu cho user tự nhập key (BYOK mode).
- Khi No Auth (sau migrate sqlite): thay `user_id` rate-limit bằng `device_id = localStorage UUID` gửi kèm mỗi request.

## 6. Rủi ro kỹ thuật & Mitigation

| Rủi ro | Mitigation |
|--------|------------|
| PDF WASM nặng (2MB) làm Tauri bundle to | Lazy load `pdfjs` chỉ khi user drop pdf, code-split `import('pdfjs-dist')` |
| CORS link private (Notion, GDoc) | Edge Function fetch server-side + báo lỗi rõ "Link cần public" |
| LLM hallucination | Preview editable bắt buộc, `temperature 0.3`, prompt "chỉ dùng thông tin trong đoạn", zod max length |
| Hallucination tiếng Việt | Thêm few-shot VI, test với `vi.wikipedia.org` |
| Quota OpenAI hết | Fallback `gemini-flash` free, hoặc Ollama local, UI báo "Thử lại sau" |
| Mobile RAM khi pdf 10MB | Giới hạn 5MB mobile, chunk streaming, `ActivityIndicator` |

## 7. Timeline chi tiết (1 dev full-time, 7-8 ngày)

| Ngày | Việc | Output |
|------|------|--------|
| D1 | `fileExtractor.ts` + `chunker.ts` + `papaparse` test txt/csv/json | Unit test 10 file mẫu pass |
| D2 | Edge Function `fetch-url` + `generate-cards` (gpt-4o-mini) + prompt tuning | `curl` test link Wikipedia → JSON cards |
| D3 | Desktop `AutoImportModal` File tab (drag-drop) + Link tab + preview | Desktop drop pdf → preview |
| D4 | Mobile same + `expo-document-picker` + fetch-url | Mobile drop file/link work |
| D5 | YouTube transcript + Anki `.apkg` (Phase 3) | Paste youtube → cards |
| D6 | Validation, dedup, editable preview, bulkCreate, error UI, rate-limit | E2E 1 PDF → 20 cards → save |
| D7 | Ollama fallback (Tauri sidecar), BYOK key UI, CORS http plugin | Offline mode test |
| D8 | Polish, cost logging, docs, test 20 file/link mix, fix mobile pdf memory | Release beta |

## 8. Đề xuất quyết định

**Khuyến nghị làm Phase 2+3 luôn nhưng theo thứ tự:**
1. **Tuần 1:** File txt/csv/json/pdf/docx + Link web thường + LLM gpt-4o-mini (đủ 90% nhu cầu).
2. **Tuần 2:** Mới thêm YouTube + Notion + Anki `.apkg` + Ollama local (ít user dùng, để Phase 3 thực sự).

Nếu ngân sách hạn chế, dùng `gemini-1.5-flash` free tier trước, sau đó mới mua OpenAI.

> **Next step:** Nếu bạn duyệt đầu tư LLM key + Edge Function, mình sẽ tạo PR `feat(auto-import-ai)` với 4 file core (`fileExtractor`, `generate-cards`, `AutoImportModal` desktop/mobile) để bạn test drop 1 PDF trước.
