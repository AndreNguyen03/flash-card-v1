import * as SQLite from 'expo-sqlite'
import type { DbAdapter } from '@flashlearn/local-db'
import { runSchema } from '@flashlearn/local-db'

let _db: SQLite.SQLiteDatabase | null = null

async function getDb() {
  if (!_db) {
    _db = await SQLite.openDatabaseAsync('flashlearn.db')
    await _db.execAsync('PRAGMA journal_mode = WAL')
  }
  return _db
}

export const localDb: DbAdapter = {
  async execute(sql: string, params: unknown[] = []) {
    const db = await getDb()
    await db.runAsync(sql, params as SQLite.SQLiteBindValue[])
  },
  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const db = await getDb()
    return db.getAllAsync<T>(sql, params as SQLite.SQLiteBindValue[])
  },
}

export async function initLocalDb(): Promise<void> {
  await runSchema((sql) => localDb.execute(sql))
}
