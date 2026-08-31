# Plan Migrate: Supabase -> SQLite (No Auth) - FlashLearn

> **Mục tiêu:** Bỏ hoàn toàn `Supabase + auth.users`, chạy offline 100% trên SQLite. 1 DB / 1 device, không `user_id`, không RLS. Backup/Restore chuyển thành file local. QR Sync nếu giữ thì phải đổi sang LAN (không qua Supabase Realtime).

## 1. Hiện trạng cần cắt (audit)

Grep `supabase` hiện tại chạm mọi layer:

| File | Dùng Supabase để làm gì |
|------|-------------------------|
| `apps/desktop/src/lib/supabase.ts`, `apps/mobile/src/lib/supabase.ts` | client init, `auth.getSession`, `onAuthStateChange` |
| `apps/desktop/src/features/auth/*`, `apps/mobile/src/features/auth/*` | Login, signOut, ProtectedRoute |
| `apps/desktop/src/api/{topics,flashcards,backup,dashboard}.ts` | `select/insert/update/delete/upsert` với `eq(user_id)` + RLS |
| `apps/mobile/src/api/{same}` | tương tự |
| `apps/desktop/src/api/qrSync.ts`, `apps/mobile/src/api/qrSync.ts` | `qr_sync_sessions` + `postgres_changes` Realtime |
| `packages/shared-types/src/database.ts` | type `Database` mirror Supabase |
| `supabase/migrations/20260*.sql` | 3 migration (`topics`, `flashcards`, `review_logs`, `qr_sync_sessions`) |
| `supabase/config.toml` | project config |

**Quyết định kiến trúc: 1 DB abstraction layer duy nhất.**
Không sửa trực tiếp từng `api/*.ts` sang `sqlite`. Tạo `packages/local-db` -> interface `DbProvider` -> 2 implementation: `TauriSql` (plugin-sql) và `ExpoSql` (expo-sqlite). Toàn bộ `topicsApi, flashcardsApi, backupApi...` chỉ gọi `db.` không biết underlying.

## 2. Schema SQLite (no auth)

```sql
-- packages/local-db/schema.sql
PRAGMA journal_mode=WAL;
CREATE TABLE topics (
  id TEXT PRIMARY KEY NOT NULL, -- uuid v4 gen ở JS, giữ tương thích backup cũ
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  deleted_at TEXT
);
CREATE TABLE flashcards (
  id TEXT PRIMARY KEY NOT NULL,
  topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  question TEXT NOT NULL, answer TEXT NOT NULL,
  correct_count INTEGER NOT NULL DEFAULT 0, wrong_count INTEGER NOT NULL DEFAULT 0,
  review_level INTEGER NOT NULL DEFAULT 0,
  next_review_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE review_logs (
  id TEXT PRIMARY KEY NOT NULL,
  flashcard_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  rating TEXT NOT NULL, -- 'again'|'hard'|'good'|'easy'
  reviewed_at TEXT NOT NULL
);
-- Bỏ qr_sync_sessions nếu full offline. Nếu giữ LAN sync:
CREATE TABLE qr_sync_sessions (
  id TEXT PRIMARY KEY, pin TEXT NOT NULL, status TEXT NOT NULL,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX idx_flashcards_topic ON flashcards(topic_id);
CREATE INDEX idx_flashcards_next_review ON flashcards(next_review_at);
```

Thay đổi chính: **bỏ cột `user_id` toàn bộ**, bỏ RLS, `id` gen ở client (`crypto.randomUUID()` giữ backup import idempotent).

`packages/shared-types/src/models.ts` -> xóa `User`, xóa `userId` trong `Topic/Flashcard`, `packages/shared-types/src/database.ts` xóa `Database` hoặc thay bằng `LocalDatabase` type thuần.

## 3. Packages & Dependencies

```bash
pnpm add @tauri-apps/plugin-sql --filter @flashlearn/desktop   # Rust: tauri-plugin-sql
pnpm add expo-sqlite --filter @flashlearn/mobile               # SDK 54 đã có expo-sqlite 15.x
# KHÔNG dùng drizzle-orm / better-sqlite3 - overhead. Dùng raw SQL + thin wrapper
```

Tạo `packages/local-db`:
```
packages/local-db/src/
  index.ts (export createDb)
  schema.ts (CREATE statements)
  client.tauri.ts (import Database from @tauri-apps/plugin-sql)
  client.expo.ts (import * as SQLite from 'expo-sqlite')
  provider.ts (interface: query, exec, batch)
  migrations.ts (versioning PRAGMA user_version)
```

## 4. Refactor API layer (giữ nguyên signature, bỏ userId param)

```ts
// Trước
backupApi.exportData(userId: string)
// Sau
backupApi.exportData(): Promise<BackupData>  // SELECT * FROM topics WHERE deleted_at IS NULL

// Trước
supabase.from('topics').select().eq('user_id', userId)
// Sau
db.select('SELECT * FROM topics WHERE deleted_at IS NULL ORDER BY created_at')
```

Files phải sửa (giữ tên file, đổi impl):
- `apps/desktop/src/api/topics.ts`, `flashcards.ts`, `dashboard.ts`, `backup.ts`
- `apps/mobile/src/api/...` tương tự
- `apps/desktop/src/store/index.ts` (xóa `user`, `sessionLoading`, `setUser`)
- `apps/desktop/src/features/auth/*` -> xóa, `ProtectedRoute` -> xóa
- `apps/desktop/src/routes/index.tsx` -> bỏ `ProtectedRoute` wrapper, `/login` route xóa
- `apps/mobile/app/_layout.tsx` -> xóa `AuthGuard`, `supabase.auth.getSession`
- `apps/mobile/app/login.tsx` -> xóa

Backup mới: `backupApi.exportData` dump toàn bộ `topics+flashcards+reviewLogs` ra JSON local file (`FileSystem` / `document.createElement a` giữ nguyên), `importData` `INSERT OR REPLACE` batch 500 (SQLite `BEGIN TRANSACTION`).

## 5. Desktop Tauri impl chi tiết

1. `src-tauri/Cargo.toml` thêm `tauri-plugin-sql = "2"`
2. `src-tauri/src/lib.rs` `.plugin(tauri_plugin_sql::Builder::default().build())`
3. `tauri.conf.json` thêm `plugins.sql` config path `sqlite:flashlearn.db`
4. `apps/desktop/src/lib/db.ts` -> `Database.load('sqlite:flashlearn.db')`, chạy `schema.sql` + `PRAGMA user_version` migration
5. `index.html` giữ `link icon` đã fix, không liên quan auth

## 6. Mobile Expo impl

1. `SQLite.openDatabaseAsync('flashlearn.db')` singleton
2. `useEffect` đầu app mở DB + migrate
3. `expo-file-system` giữ cho Export/Import JSON file picker

## 7. Migration data 1 lần (Supabase -> SQLite)

Script `scripts/migrate-supabase-to-sqlite.ts` (chạy 1 lần trước khi xóa Supabase):
```
1. supabase backupApi.exportData(oldUserId) -> backup.json
2. sqlite importData(backup.json) // INSERT OR REPLACE
```
Hoặc cho user: Settings -> Export JSON ở bản Supabase cũ -> cài bản SQLite mới -> Import.

## 8. QR Sync: 2 lựa chọn

| Option | Mô tả | Khi nào dùng |
|--------|-------|--------------|
| **A. Bỏ QR Sync luôn** (khuyến nghị cho No Auth MVP) | Sync qua Export/Import file. Xóa `qrSync.ts`, `QRSync.tsx`, `qr-scan.tsx` | Muốn full offline nhanh nhất, 2 tuần xong |
| **B. Giữ QR qua LAN** | Thay `supabase_realtime` bằng `WebSocket local` hoặc `tauri-plugin-websocket` + QR chứa `ip:port + pin`. Desktop mở HTTP server nhỏ (Rust `tiny_http`), mobile fetch qua LAN. | Vẫn muốn scan QR không dây, thêm ~1 tuần |

Khuyến nghị **A cho v1**, B làm v2 nếu user demand.

## 9. Thứ tự implement (2 người, ~10 ngày)

1. **Day 1-2:** Tạo `packages/local-db`, schema, Tauri + Expo client, `user_version` migration
2. **Day 3:** Refactor `packages/shared-types`, xóa `user_id`
3. **Day 4-5:** Sửa `desktop/api/*` + xóa auth/store/routes/login (desktop smoke test `vite dev`)
4. **Day 6-7:** Sửa `mobile/api/*` + xóa auth/_layout/login (smoke `expo start`)
5. **Day 8:** `backupApi` batch transaction, test Export/Import chéo desktop<->mobile qua file
6. **Day 9:** Script migrate Supabase JSON -> SQLite, test với data thật
7. **Day 10:** Xóa `supabase/` folder, `supabase-js` dependency, `.env` keys, viết `MIGRATION_GUIDE.md`, E2E test

## 10. Rủi ro & Mitigation

- **Mất data khi xóa user_id:** backup JSON cũ vẫn có `user_id` -> script bỏ field, map lại. Test với DB 10k cards.
- **WAL + Tauri plugin-sql** chưa stable trên Windows: fallback `rusqlite` trực tiếp nếu plugin lỗi.
- **expo-sqlite** không có `deleted_at` filter tự động: phải thêm `WHERE deleted_at IS NULL` mọi query (đã có trong logic cũ).
- **No auth = không multi-user:** nếu sau này cần lại auth, phải thêm `user_id` lại -> giữ `uuid` gen client để dễ thêm lại.

**Kết luận:** Làm `packages/local-db` abstraction trước, xóa auth layer sau, cuối cùng mới xóa Supabase dependency. Đừng sửa lẻ từng api file sang sqlite trực tiếp sẽ thành 20 file conflict.
