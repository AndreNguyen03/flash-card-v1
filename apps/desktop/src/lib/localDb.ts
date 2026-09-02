import type { DbAdapter } from '@flashlearn/local-db'
import { runSchema } from '@flashlearn/local-db'

let _db: Awaited<ReturnType<typeof loadDb>> | null = null

async function loadDb() {
  const { default: Database } = await import('@tauri-apps/plugin-sql')
  return Database.load('sqlite:flashlearn.db')
}

async function getDb() {
  if (!_db) _db = await loadDb()
  return _db
}

export const localDb: DbAdapter = {
  async execute(sql: string, params: unknown[] = []) {
    const db = await getDb()
    await db.execute(sql, params as never[])
  },
  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const db = await getDb()
    return db.select<T>(sql, params as never[])
  },
}

export async function initLocalDb(): Promise<void> {
  await runSchema((sql) => localDb.execute(sql))
}
