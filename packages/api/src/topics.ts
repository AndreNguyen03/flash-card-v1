import type { SupabaseClient } from '@supabase/supabase-js'
import type { Topic } from '@flashlearn/shared-types'
import type { Database } from '@flashlearn/shared-types'

type Client = SupabaseClient<Database>

function mapTopic(row: {
  id: string
  user_id: string
  name: string
  created_at: string
  updated_at: string
  deleted_at: string | null
  exam_date?: string | null
  daily_goal?: number | null
}): Topic {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    examDate: row.exam_date ?? null,
    dailyGoal: row.daily_goal ?? null,
  }
}

export function createTopicsApi(supabase: Client) {
  return {
    async getAll(userId: string): Promise<Topic[]> {
      const { data, error } = await supabase
        .from('topics')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data.map(mapTopic)
    },

    async create(userId: string, name: string): Promise<Topic> {
      const { data, error } = await supabase
        .from('topics')
        .insert({ user_id: userId, name })
        .select()
        .single()
      if (error) throw error
      return mapTopic(data)
    },

    async update(id: string, name: string): Promise<Topic> {
      const { data, error } = await supabase
        .from('topics')
        .update({ name, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return mapTopic(data)
    },

    async getById(id: string): Promise<Topic | null> {
      const { data, error } = await supabase
        .from('topics')
        .select('*')
        .eq('id', id)
        .single()
      if (error) return null
      return mapTopic(data)
    },

    async updateExamDate(id: string, examDate: string | null): Promise<Topic> {
      const { data, error } = await supabase
        .from('topics')
        .update({ exam_date: examDate, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return mapTopic(data)
    },

    async delete(id: string, userId: string): Promise<void> {
      const { error } = await supabase.from('topics').delete().eq('id', id).eq('user_id', userId)
      if (error) throw error
    },
  }
}
