const SUPPORTED = ['txt', 'md', 'csv', 'json', 'pdf', 'docx', 'xlsx']

export function isSupportedFile(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return SUPPORTED.includes(ext)
}

export function getSupportedExtensions(): string {
  return SUPPORTED.map((e) => `.${e}`).join(',')
}

export async function extractRawText(file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''

  if (['txt', 'md', 'csv', 'json'].includes(ext)) {
    return file.text()
  }

  if (ext === 'pdf') {
    return extractPdf(await file.arrayBuffer())
  }

  if (ext === 'docx') {
    return extractDocx(await file.arrayBuffer())
  }

  if (ext === 'xlsx') {
    return extractXlsx(await file.arrayBuffer())
  }

  throw new Error(`Unsupported file type: .${ext}`)
}

async function extractPdf(buffer: ArrayBuffer): Promise<string> {
  const pdfjsLib = await import('pdfjs-dist')
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).href

  const doc = await pdfjsLib.getDocument({ data: buffer }).promise
  const pages: string[] = []

  for (let i = 1; i <= Math.min(doc.numPages, 80); i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
    pages.push(pageText)
  }

  return pages.join('\n')
}

async function extractDocx(buffer: ArrayBuffer): Promise<string> {
  const mammoth = await import('mammoth')
  const result = await mammoth.extractRawText({ arrayBuffer: buffer })
  return result.value
}

async function extractXlsx(buffer: ArrayBuffer): Promise<string> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(buffer, { type: 'array' })
  const lines: string[] = []

  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName]
    const csv = XLSX.utils.sheet_to_csv(sheet)
    lines.push(csv)
  }

  return lines.join('\n')
}
