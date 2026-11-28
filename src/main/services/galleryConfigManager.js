import { app } from 'electron'
import { join } from 'path'
import { existsSync, writeFileSync, mkdirSync } from 'fs'

function sanitizeDirPart(name) {
  if (!name || typeof name !== 'string') return ''
  return name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\.+$/g, '')
    .trim()
    .substring(0, 100)
}

export class GalleryConfigManager {
  constructor(store, binaryManager, accountManager) {
    this.store = store
    this.binaryManager = binaryManager
    this.accountManager = accountManager
    this.configPath = join(app.getPath('userData'), 'gallery-dl.conf.json')
    this.archivePath = join(app.getPath('userData'), 'gallery-archive.sqlite3')
  }

  getConfigPath() {
    return this.configPath
  }

  getArchivePath() {
    return this.archivePath
  }

  /**
   * Generates a complete gallery-dl JSON configuration and writes it to disk.
   * Can accept optional task-specific overrides.
   */
  generateConfig(taskOverrides = {}) {
    const settings = this.store.getSettings()
    const ytdlpPath = this.binaryManager.getYtDlpPath()
    const ffmpegPath = this.binaryManager.getFfmpegPath()

    // ── Base & Directory Templates ───────────────────────────────────────────
    const baseDir =
      taskOverrides.downloadPath && taskOverrides.downloadPath.trim()
        ? taskOverrides.downloadPath.trim()
        : settings.downloadPath || app.getPath('downloads')
    let dirTpl = taskOverrides.dirTemplate || settings.galleryDirTemplate || '{category}/{author}'
    const fileTpl = taskOverrides.fileTemplate || settings.galleryFileTemplate || '{filename}.{extension}'

    let dirParts = []
    if (dirTpl && dirTpl !== '.' && dirTpl !== 'flat') {
      // 1. Substitute known task overrides if provided
      const knownAuthor = taskOverrides.author || taskOverrides.uploader || taskOverrides.channel
      const knownChannel = taskOverrides.channel || taskOverrides.author || taskOverrides.uploader
      const knownCategory = taskOverrides.category
      const knownSubcategory = taskOverrides.subcategory
      const knownTitle = taskOverrides.title

      if (knownAuthor) {
        const cleanAuthor = sanitizeDirPart(knownAuthor)
        if (cleanAuthor) {
          dirTpl = dirTpl
            .replace(/\{author\}/gi, cleanAuthor)
            .replace(/\{uploader\}/gi, cleanAuthor)
        }
      }
      if (knownChannel) {
        const cleanChannel = sanitizeDirPart(knownChannel)
        if (cleanChannel) {
          dirTpl = dirTpl.replace(/\{channel\}/gi, cleanChannel)
        }
      }
      if (knownCategory) {
        const cleanCat = sanitizeDirPart(knownCategory)
        if (cleanCat) {
          dirTpl = dirTpl.replace(/\{category\}/gi, cleanCat)
        }
      }
      if (knownSubcategory) {
        const cleanSub = sanitizeDirPart(knownSubcategory)
        if (cleanSub) {
          dirTpl = dirTpl.replace(/\{subcategory\}/gi, cleanSub)
        }
      }
      if (knownTitle) {
        const cleanTitle = sanitizeDirPart(knownTitle)
        if (cleanTitle) {
          dirTpl = dirTpl.replace(/\{title\}/gi, cleanTitle)
        }
      }

      // 2. Protect any remaining tags with robust fallback syntax so gallery-dl NEVER outputs "None"
      dirTpl = dirTpl
        .replace(/\{author\}/gi, "{author|uploader|channel|user|artist|'General'}")
        .replace(/\{uploader\}/gi, "{uploader|author|channel|user|artist|'General'}")
        .replace(/\{channel\}/gi, "{channel|author|uploader|user|artist|'General'}")
        .replace(/\{subcategory\}/gi, "{subcategory|category|'General'}")
        .replace(/\{title\}/gi, "{title|id|'Media'}")
        .replace(/\{category\}/gi, "{category|'General'}")

      dirParts = dirTpl
        .split('/')
        .map((s) => s.trim())
        .filter((s) => s && s !== '.')
    }

    const conf = {
      extractor: {
        'base-directory': baseDir,
        directory: dirParts,
        filename: fileTpl
      },
      downloader: {
        ytdl: {
          module: 'yt_dlp',
          cmd: ytdlpPath
        },
        ffmpeg: {
          cmd: ffmpegPath
        }
      },
      output: {
        mode: 'auto',
        progress: true,
        shorten: true
      }
    }

    // ── SQLite Archive (Deduplication) ───────────────────────────────────────
    const useArchive = taskOverrides.useArchive !== undefined
      ? taskOverrides.useArchive
      : settings.galleryUseArchive !== false

    if (useArchive) {
      conf.extractor.archive = this.archivePath
    }

    // ── Global Cookies Fallback ──────────────────────────────────────────────
    if (settings.cookiesFromBrowser && settings.cookiesFromBrowser.trim()) {
      conf.extractor.cookies = [settings.cookiesFromBrowser.trim()]
    } else if (settings.cookiesFilePath && existsSync(settings.cookiesFilePath)) {
      conf.extractor.cookies = settings.cookiesFilePath
    }

    // ── Proxy Configuration ──────────────────────────────────────────────────
    if (settings.proxy && settings.proxy.trim()) {
      conf.extractor.proxy = settings.proxy.trim()
      conf.downloader.proxy = settings.proxy.trim()
    }

    // ── Per-Service Accounts & Auth Configuration ────────────────────────────
    const accounts = this.accountManager ? this.accountManager.listAccounts() : []

    for (const acc of accounts) {
      const serviceConf = {}
      const cookiePath = this.accountManager.getCookiesPath(acc.id)
      const browserSrc = this.accountManager.getBrowserSource?.(acc.id)
      const creds = this.accountManager.getCredentials(acc.id)

      if (browserSrc) {
        serviceConf.cookies = [browserSrc]
      } else if (cookiePath && existsSync(cookiePath)) {
        serviceConf.cookies = cookiePath
      }

      if (creds) {
        if (creds.username) serviceConf.username = creds.username
        if (creds.password) serviceConf.password = creds.password
        if (creds.user_id) serviceConf['user-id'] = creds.user_id
        if (creds.api_key) serviceConf['api-key'] = creds.api_key
        if (creds.refresh_token) serviceConf['refresh-token'] = creds.refresh_token
      }

      // Reddit OAuth fallback from cache only if no cookie file exists
      if (acc.id === 'reddit' && acc.authType === 'oauth' && !serviceConf.cookies && !serviceConf['refresh-token']) {
        serviceConf['client-id'] = '6N9uN0krSDE-ig'
        serviceConf['refresh-token'] = 'cache'
      }

      if (Object.keys(serviceConf).length > 0) {
        conf.extractor[acc.id] = {
          ...(conf.extractor[acc.id] || {}),
          ...serviceConf
        }
      }
    }

    // ── Postprocessors ───────────────────────────────────────────────────────
    const postprocessors = []

    // 1. Ugoira (Pixiv animations)
    const ugoiraFmt = taskOverrides.ugoiraFormat || settings.galleryUgoiraFormat || 'mp4'
    if (ugoiraFmt !== 'zip') {
      postprocessors.push({
        name: 'ugoira',
        extension: ugoiraFmt,
        'ffmpeg-location': ffmpegPath
      })
    }

    // 2. Packaging: ZIP or CBZ for manga/comics
    const packArchive = taskOverrides.packArchive || settings.galleryZipArchive
    if (packArchive) {
      postprocessors.push({
        name: 'zip',
        extension: packArchive === 'cbz' ? 'cbz' : 'zip',
        mode: 'chapter',
        delete: true
      })
    }

    // 3. Metadata, Tags & Description
    const writeMeta = taskOverrides.writeMetadata ?? settings.galleryWriteMetadata
    const writeTags = taskOverrides.writeTags ?? settings.galleryWriteTags
    const writeDesc = taskOverrides.writeDescription ?? settings.galleryWriteDescription

    if (writeMeta) {
      postprocessors.push({
        name: 'metadata',
        event: 'post',
        filename: '{filename}.json',
        mode: 'json'
      })
    }

    if (writeTags) {
      postprocessors.push({
        name: 'metadata',
        event: 'post',
        filename: '{filename}.txt',
        format: '{tags\n}'
      })
    }

    if (writeDesc) {
      postprocessors.push({
        name: 'metadata',
        event: 'post',
        filename: '{filename}.description.txt',
        format: '{description}'
      })
    }

    if (postprocessors.length > 0) {
      conf.extractor.postprocessors = postprocessors
    }

    // ── Write configuration to disk ──────────────────────────────────────────
    try {
      const outPath = taskOverrides.customConfPath || this.configPath
      writeFileSync(outPath, JSON.stringify(conf, null, 2), 'utf-8')
      return outPath
    } catch (e) {
      console.error('Failed to write gallery-dl config:', e)
      return this.configPath
    }
  }
}
