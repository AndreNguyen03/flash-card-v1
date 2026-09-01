import { createTopicsApi } from '@flashlearn/api'
import { supabase } from '../lib/supabase'

export const topicsApi = createTopicsApi(supabase)
