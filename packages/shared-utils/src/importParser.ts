export interface ParsedCard {
  question: string
  answer: string
  line: number
}

export interface ParseResult {
  valid: ParsedCard[]
  errors: { line: number; raw: string; reason: string }[]
}

/**
 * Parse bulk import text.
 * Supported formats per line:
 *   question | answer
 *   question \t answer  (tab)
 *   question - answer  (if no | present, split on first " - " or " — ")
 * Empty lines are skipped.
 * Lines starting with # are comments.
 */
import { normalizeText } from './textNormalize'
import type { Language } from './i18n'

export function parseImportText(input: string, lang: Language = 'vi'): ParseResult {
  const lines = input.split(/\r?\n/)
  const valid: ParsedCard[] = []
  const errors: ParseResult['errors'] = []

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    const trimmed = raw.trim()
    if (!trimmed) continue
    if (trimmed.startsWith('#')) continue

    let q = ''
    let a = ''

    if (trimmed.includes('|')) {
      const idx = trimmed.indexOf('|')
      q = trimmed.slice(0, idx).trim()
      a = trimmed.slice(idx + 1).trim()
    } else if (trimmed.includes('\t')) {
      const idx = trimmed.indexOf('\t')
      q = trimmed.slice(0, idx).trim()
      a = trimmed.slice(idx + 1).trim()
    } else if (trimmed.includes(' — ')) {
      const idx = trimmed.indexOf(' — ')
      q = trimmed.slice(0, idx).trim()
      a = trimmed.slice(idx + 3).trim()
    } else if (trimmed.includes(' - ')) {
      const idx = trimmed.indexOf(' - ')
      q = trimmed.slice(0, idx).trim()
      a = trimmed.slice(idx + 3).trim()
    } else {
      errors.push({ line: i + 1, raw, reason: 'Missing separator. Use "question | answer"' })
      continue
    }

    // Language-aware normalization (NFC, whitespace, punctuation)
    q = normalizeText(q, lang)
    a = normalizeText(a, lang)

    if (!q || !a) {
      errors.push({ line: i + 1, raw, reason: 'Both question and answer required' })
      continue
    }
    if (q.length > 500 || a.length > 2000) {
      errors.push({ line: i + 1, raw, reason: 'Question/answer too long' })
      continue
    }

    valid.push({ question: q, answer: a, line: i + 1 })
  }

  return { valid, errors }
}
