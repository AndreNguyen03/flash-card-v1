import { createLocalTopicsApi } from '@flashlearn/local-db'
import { localDb } from '../lib/localDb'

export const topicsApi = createLocalTopicsApi(localDb)
