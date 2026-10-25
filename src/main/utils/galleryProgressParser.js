import { extname, basename } from 'path'

const MEDIA_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif', '.svg',
  '.mp4', '.mkv', '.webm', '.mov', '.avi', '.zip', '.cbz', '.tar', '.json', '.txt'
])

export function parseGalleryLine(line) {
  if (!line || typeof line !== 'string') return null
  const trimmed = line.trim()
  if (!trimmed) return null

  // 1. Skipped file (e.g. "# C:\path\to\file.jpg" or "# /path/to/file.png")
  if (trimmed.startsWith('# ')) {
    const rawPath = trimmed.slice(2).trim()
    const ext = extname(rawPath).toLowerCase()
    if (MEDIA_EXTS.has(ext)) {
      return {
        type: 'skipped',
        filePath: rawPath,
        filename: basename(rawPath)
      }
    }
  }

  // 2. Successful download (standalone file path line)
  // e.g. "C:\Users\Name\Downloads\artist\12345.jpg"
  if (!trimmed.startsWith('[') && !trimmed.startsWith('#') && !trimmed.startsWith('***')) {
    const ext = extname(trimmed).toLowerCase()
    if (MEDIA_EXTS.has(ext)) {
      return {
        type: 'downloaded',
        filePath: trimmed,
        filename: basename(trimmed)
      }
    }
  }

  // 3. Postprocessor notices
  if (trimmed.includes('[ugoira]') || trimmed.includes('Converting frames') || trimmed.includes('[zip]')) {
    return {
      type: 'postprocess',
      message: trimmed
    }
  }

  // 4. Errors
  if (trimmed.includes('[error]') || trimmed.startsWith('ERROR:')) {
    return {
      type: 'error',
      message: trimmed.replace(/^.*\[error\]\s*/i, '').replace(/^ERROR:\s*/i, '')
    }
  }

  return null
}
