import { supabase } from '../lib/supabase'
import type { Topic } from '@flashlearn/shared-types'

export const topicsApi = {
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

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('topics').delete().eq('id', id)
    if (error) throw error
  },
}

function mapTopic(row: {
  id: string
  user_id: string
  name: string
  created_at: string
  updated_at: string
  deleted_at: string | null
}): Topic {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  }
}
