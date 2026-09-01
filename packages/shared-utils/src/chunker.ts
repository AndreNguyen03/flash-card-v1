import { normalizeText } from './textNormalize'
import type { Language } from './i18n'

export function chunkText(text: string, size = 2000, overlap = 200): string[] {
  const chunks: string[] = []
  const step = size - overlap
  for (let i = 0; i < text.length; i += step) {
    chunks.push(text.slice(i, i + size))
  }
  return chunks.slice(0, 6)
}

/** Chunk after language-aware normalization (preferred for AI Import). */
export function chunkNormalizedText(text: string, lang: Language, size = 2000, overlap = 200): string[] {
  const normalized = normalizeText(text, lang)
  return chunkText(normalized, size, overlap)
}
