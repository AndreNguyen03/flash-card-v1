import { createFlashcardsApi } from '@flashlearn/api'
import { supabase } from '../lib/supabase'

export const flashcardsApi = createFlashcardsApi(supabase)
