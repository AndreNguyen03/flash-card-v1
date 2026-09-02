import type { Language } from './i18n'

/**
 * Language-aware text normalization for AI Import.
 * - NFC Unicode normalization (critical for Vietnamese diacritics: ơ, ư, đ, á ...)
 * - Zero-width / BOM stripping, NBSP handling
 * - Smart-quote / dash normalization
 * - Line-break & whitespace collapsing (preserve paragraph breaks)
 * - Punctuation spacing fixes
 * - Per-language tweaks (vi preserves diacritics, en normalizes ligatures)
 */

export function normalizeText(input: string, lang: Language = 'vi'): string {
  if (!input) return ''
  let s = input.normalize('NFC')

  // Remove BOM and zero-width chars
  s = s.replace(/^\uFEFF/, '')
  s = s.replace(/[\u200B-\u200D\uFEFF]/g, '')

  // NBSP -> normal space, also other non-breaking spaces
  s = s.replace(/\u00A0/g, ' ')

  // Smart punctuation -> ASCII / standard
  s = s.replace(/[\u2018\u2019\u02BC]/g, "'")
  s = s.replace(/[\u201C\u201D]/g, '"')
  s = s.replace(/\u2026/g, '...')
  // En-dash / Em-dash normalization
  // Keep em-dash as " — " with spaces for readability (common in both vi/en)
  s = s.replace(/\u2013/g, '-')
  s = s.replace(/\u2014/g, ' — ')
  // Bullet / middle dot etc -> keep but normalize spaces around

  // Ligatures (primarily English typography)
  if (lang === 'en') {
    s = s
      .replace(/\uFB00/g, 'ff')
      .replace(/\uFB01/g, 'fi')
      .replace(/\uFB02/g, 'fl')
      .replace(/\uFB03/g, 'ffi')
      .replace(/\uFB04/g, 'ffl')
  }

  // Normalize line endings
  s = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  // Collapse horizontal whitespace per line, trim lines, preserve intentional empty lines
  s = s
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')

  // Collapse 3+ consecutive newlines -> 2 (preserve paragraph break)
  s = s.replace(/\n{3,}/g, '\n\n')

  // Remove space before punctuation: , . ; : ! ? ) ] }
  s = s.replace(/\s+([,.;:!?)\]}])/g, '$1')
  // Remove space after opening brackets: ( [ {
  s = s.replace(/([(\[{])\s+/g, '$1')

  // Ensure single space after , ; : when followed by letter (fix "a,b" -> "a, b")
  // Avoid breaking numbers like 3,14 already has no space in vi but we want "3, 14" not ideal.
  // So only when next char is letter (including Vietnamese letters)
  s = s.replace(/([,;:])([A-Za-zÀ-ỹ\u00C0-\u024F])/g, '$1 $2')

  // Ensure space after . ! ? when next char is letter/digit and not decimal/ellipsis
  // Skip if surrounded by digits (decimal) or already "..."
  // Use a function to avoid wrongly splitting abbreviations: we only fix when previous char is letter/digit and next is uppercase letter or digit without space
  s = s.replace(/([.!?])([A-Za-zÀ-ỹ0-9])/g, (match, p1, p2, offset, str) => {
    // Don't split ellipsis already " ..."
    if (str[offset - 1] === '.' && p1 === '.') return match
    // Don't split decimal: digit . digit
    const prev = str[offset - 1]
    const isPrevDigit = /[0-9]/.test(prev ?? '')
    const isNextDigit = /[0-9]/.test(p2)
    if (isPrevDigit && isNextDigit && p1 === '.') return match
    return `${p1} ${p2}`
  })

  // Collapse any accidental double spaces introduced above (preserve newlines)
  s = s
    .split('\n')
    .map((line) => line.replace(/ {2,}/g, ' '))
    .join('\n')

  // Trim start/end (including newlines) and remove trailing spaces on each line again
  s = s.trim()

  // For Vietnamese: ensure no stripping of diacritics - NFC already preserves them.
  // Optional: normalize Vietnamese-specific presentation (e.g., 'đ' vs 'Đ' case is preserved)

  return s
}

/** Normalize for dedup/search: NFC + trimmed + locale lower-cased */
export function normalizeForDedup(input: string, lang: Language = 'vi'): string {
  return normalizeText(input, lang).toLocaleLowerCase(lang === 'vi' ? 'vi-VN' : 'en-US')
}

/** Small helper to normalize topic names: single-line, collapsed, max 30 chars (short, 2-4 words) — extracts core topic, not generic */
export function normalizeTopicName(input: string, lang: Language = 'vi'): string {
  const normalized = normalizeText(input, lang).replace(/\n/g, ' ').replace(/ {2,}/g, ' ').trim()
  if (normalized.length <= 30) return normalized
  const cut = normalized.slice(0, 30)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > 12 ? cut.slice(0, lastSpace) : cut).trim()
}

/** Normalize a Q/A pair (both fields) */
export function normalizeCard(
  card: { question: string; answer: string },
  lang: Language = 'vi',
): { question: string; answer: string } {
  return {
    question: normalizeText(card.question, lang),
    answer: normalizeText(card.answer, lang),
  }
}
