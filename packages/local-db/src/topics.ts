import type { DbAdapter } from './adapter'
import type { Topic } from '@flashlearn/shared-types'

function uid() { return crypto.randomUUID() }
function now() { return new Date().toISOString() }

function mapRow(r: Record<string, unknown>): Topic {
  return {
    id:        r.id as string,
    userId:    r.user_id as string,
    name:      r.name as string,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
    deletedAt: r.deleted_at as string | null,
    examDate:  r.exam_date as string | null,
    dailyGoal: r.daily_goal as number | null,
  }
}

export function createLocalTopicsApi(db: DbAdapter) {
  return {
    async getAll(userId: string): Promise<Topic[]> {
      const rows = await db.query<Record<string, unknown>>(
        'SELECT * FROM topics WHERE user_id=? AND deleted_at IS NULL ORDER BY created_at DESC',
        [userId],
      )
      return rows.map(mapRow)
    },

    async create(userId: string, name: string): Promise<Topic> {
      const id = uid(); const ts = now()
      await db.execute(
        'INSERT INTO topics (id,user_id,name,created_at,updated_at,dirty) VALUES (?,?,?,?,?,1)',
        [id, userId, name, ts, ts],
      )
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM topics WHERE id=?', [id])
      return mapRow(rows[0])
    },

    async update(id: string, name: string): Promise<Topic> {
      await db.execute(
        'UPDATE topics SET name=?,updated_at=?,dirty=1 WHERE id=?',
        [name, now(), id],
      )
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM topics WHERE id=?', [id])
      return mapRow(rows[0])
    },

    async getById(id: string): Promise<Topic | null> {
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM topics WHERE id=?', [id])
      return rows[0] ? mapRow(rows[0]) : null
    },

    async updateExamDate(id: string, examDate: string | null): Promise<Topic> {
      await db.execute(
        'UPDATE topics SET exam_date=?,updated_at=?,dirty=1 WHERE id=?',
        [examDate, now(), id],
      )
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM topics WHERE id=?', [id])
      return mapRow(rows[0])
    },

    async delete(id: string, userId: string): Promise<void> {
      const ts = now()
      await db.execute(
        'UPDATE topics SET deleted_at=?,updated_at=?,dirty=1 WHERE id=? AND user_id=?',
        [ts, ts, id, userId],
      )
    },
  }
}
