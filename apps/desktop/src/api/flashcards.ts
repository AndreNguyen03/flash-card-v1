import { createLocalFlashcardsApi } from '@flashlearn/local-db'
import { localDb } from '../lib/localDb'

export const flashcardsApi = createLocalFlashcardsApi(localDb)
