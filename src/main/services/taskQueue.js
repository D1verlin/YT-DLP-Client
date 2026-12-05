import { spawn } from 'child_process'
import { join, dirname, basename, extname } from 'path'
import { existsSync, unlinkSync, readdirSync } from 'fs'
import { Notification, shell, app as electronApp } from 'electron'
import {
  parseProgress,
  parseDestination,
  parseAlreadyDownloaded,
  parsePlaylistItem,
  parsePlaylistTitle,
  parseMerging,
  parseMergeDestination,
  isFragmentPath
} from '../utils/progressParser'
import { parseGalleryLine } from '../utils/galleryProgressParser'
import { detectEngine } from '../utils/engineRouter'
import { fetchRedditDirect } from '../utils/redditDirect'

function generateId() {
  return Math.random().toString(36).substr(2, 9) + Date.now().toString(36)
}

class TaskQueue {
  constructor(binaryManager, store, galleryConfigManager, accountManager) {
    this.binaryManager = binaryManager
    this.store = store
    this.galleryConfigManager = galleryConfigManager
    this.accountManager = accountManager
    this.tasks = new Map()
    this.processes = new Map()
    this.progressCallback = null
    this.taskUpdateCallback = null
    this.queueStateCallback = null
    this.maxConcurrent = store.getSetting('concurrency') || 3
    this.isQueuePaused = false

    // Restore saved tasks from disk
    const saved = this.store.getSavedTasks() || []
    for (const t of saved) {
      if (t.status === 'downloading' || t.status === 'paused') {
        t.status = 'cancelled'
      }
      this.tasks.set(t.id, t)
    }
  }

  _saveTasks() {
    try {
      const list = Array.from(this.tasks.values())
      this.store.saveTasks(list)
    } catch (err) {
      console.error('Failed to save tasks:', err.message)
    }
  }

  setProgressCallback(cb) { this.progressCallback = cb }
  setTaskUpdateCallback(cb) { this.taskUpdateCallback = cb }
  setQueueStateCallback(cb) { this.queueStateCallback = cb }

  setMaxConcurrent(val) {
    const parsed = Number(val)
    this.maxConcurrent = Number.isFinite(parsed) && parsed >= 1 ? parsed : 3
    this._processQueue()
  }

  getQueuePaused() {
    return this.isQueuePaused
  }

  setQueuePaused(paused) {
    this.isQueuePaused = Boolean(paused)
    if (this.queueStateCallback) {
      this.queueStateCallback({ paused: this.isQueuePaused })
    }
    if (!this.isQueuePaused) {
      this._processQueue()
    }
    return this.isQueuePaused
  }

  getTaskbarProgress() {
    let activeCount = 0
    let sum = 0
    for (const t of this.tasks.values()) {
      if (t.status === 'downloading') {
        activeCount++
        sum += Math.min(100, Math.max(0, Number(t.progress) || 0))
      }
    }
    if (activeCount === 0) {
      return { ratio: -1, mode: 'none' }
    }
    const avg = sum / (activeCount * 100)
    return {
      ratio: Math.max(0.02, Math.min(1, avg)),
      mode: this.isQueuePaused ? 'paused' : 'normal'
    }
  }

  _killProcessTree(proc) {
    if (!proc || !proc.pid) return
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true })
      } else {
        proc.kill('SIGKILL')
      }
    } catch {
      try { proc.kill() } catch {}
    }
  }

  shutdown() {
    for (const [id, proc] of this.processes.entries()) {
      const task = this.tasks.get(id)
      if (task && task.status === 'downloading') {
        task.status = 'cancelled'
      }
      this._killProcessTree(proc)
    }
    this.processes.clear()
    this._saveTasks()
  }

  addTask(options) {
    const id = generateId()
    const settings = this.store.getSettings()
    let engine = options.engine || options.config?.engine || 'auto'
    if ((engine === 'auto' || !engine) && options.url) {
      const route = detectEngine(options.url, 'auto')
      engine = (route === 'gallery-dl' || route === 'cascade-gallery-first') ? 'gallery-dl' : 'yt-dlp'
    }

    const rawConfig = options.config || {}
    const resolvedConfig = {
      ...rawConfig,
      engine,
      videoContainer: rawConfig.videoContainer || settings.preferredVideoFormat || 'mp4',
      audioFormat: rawConfig.audioFormat || settings.preferredAudioFormat || 'mp3'
    }

    const task = {
      id,
      engine,
      url: options.url,
      title: options.title,
      uploader: options.uploader || options.channel || '',
      channel: options.channel || options.uploader || '',
      category: options.category || '',
      subcategory: options.subcategory || '',
      thumbnail: options.thumbnail,
      duration: options.duration,
      config: resolvedConfig,
      entries: Array.isArray(options.entries)
        ? options.entries
        : (Array.isArray(options.config?.entries) ? options.config.entries : []),
      status: 'pending',
      partial: false,
      progress: 0,
      speed: '',
      eta: '',
      totalSize: '',
      filePath: null,
      streamLabel: '',
      playlistCurrent: null,
      playlistTotal: null,
      playlistTitle: null,
      galleryDownloaded: 0,
      gallerySkipped: 0,
      galleryTotal: options.galleryCount || options.config?.galleryCount || (Array.isArray(options.entries) && options.entries.length > 0 ? options.entries.length : null) || null,
      errorMessage: null,
      errorLog: [],
      createdAt: new Date().toISOString()
    }
    this.tasks.set(id, task)
    this._saveTasks()
    this._notifyTaskUpdate({ ...task })
    this._processQueue()
    return task
  }

  _getRunningCount() {
    let n = 0
    for (const t of this.tasks.values()) if (t.status === 'downloading') n++
    return n
  }

  _getPendingTasks() {
    const arr = []
    for (const t of this.tasks.values()) if (t.status === 'pending') arr.push(t)
    return arr
  }

  _processQueue() {
    if (this.isQueuePaused) return
    while (this._getRunningCount() < this.maxConcurrent) {
      const pending = this._getPendingTasks()
      if (!pending.length) break
      this._startDownload(pending[0])
    }
  }

  _startDownload(task) {
    if (!task.engine || task.engine === 'auto') {
      const route = detectEngine(task.url, 'auto')
      task.engine = (route === 'gallery-dl' || route === 'cascade-gallery-first') ? 'gallery-dl' : 'yt-dlp'
    }

    if (task.engine === 'gallery-dl') {
      return this._startGalleryDownload(task)
    }

    task.status = 'downloading'
    this._saveTasks()
    this._notifyTaskUpdate({ ...task })

    const settings = this.store.getSettings()
    const ytDlpPath = this.binaryManager.getYtDlpPath()
    const ffmpegPath = this.binaryManager.getFfmpegPath()
    const args = this._buildArgs(task, settings, ffmpegPath)

    let proc
    try {
      proc = spawn(ytDlpPath, args, {
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          LC_ALL: 'C.UTF-8',
          LANG: 'C.UTF-8'
        },
        windowsHide: true
      })
      proc.stdout.setEncoding('utf8')
      proc.stderr.setEncoding('utf8')
    } catch (err) {
      task.status = 'error'
      task.errorMessage = err.message
      this._saveTasks()
      this._notifyTaskUpdate({ ...task })
      this._processQueue()
      return
    }

    this.processes.set(task.id, proc)

    let buffer = ''
    let lastProgressAt = 0
    let streamIndex = 0
    let destCount = 0
    let totalStreams = (task.config && task.config.format === 'audio') ? 1 : 2
    let isMerging = false

    proc.stdout.on('data', (data) => {
      buffer += data.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        // Playlist item tracking
        const playlistItem = parsePlaylistItem(line)
        if (playlistItem) {
          task.playlistCurrent = playlistItem.current
          task.playlistTotal = playlistItem.total
          task.streamLabel = `Track ${playlistItem.current} / ${playlistItem.total}`

          if (task.entries && task.entries.length > 0) {
            const currentIdx = playlistItem.current - 1
            task.entries.forEach((entry, i) => {
              if (i < currentIdx) {
                if (entry.status !== 'completed') {
                  entry.status = 'completed'
                  entry.progress = 100
                }
              } else if (i === currentIdx) {
                if (entry.status !== 'completed') {
                  entry.status = 'downloading'
                }
              } else {
                if (entry.status !== 'completed') {
                  entry.status = 'pending'
                  entry.progress = 0
                }
              }
            })
          }
        }

        const playlistTitle = parsePlaylistTitle(line)
        if (playlistTitle) {
          task.playlistTitle = playlistTitle
        }

        const dest = parseDestination(line)
        if (dest && !isFragmentPath(dest)) {
          task.filePath = dest
          if ((!task.title || task.title === task.url) && !task.config?.isPlaylist) {
            try {
              const derivedTitle = basename(dest, extname(dest))
              if (derivedTitle) {
                task.title = derivedTitle
                this._notifyTaskUpdate({ ...task })
              }
            } catch {}
          }
          if (destCount > 0) streamIndex = Math.min(streamIndex + 1, totalStreams - 1)
          destCount++

          if (task.entries && task.entries.length > 0 && task.playlistCurrent) {
            const currentIdx = task.playlistCurrent - 1
            if (task.entries[currentIdx]) {
              task.entries[currentIdx].filePath = dest
            }
          }
        }

        const mergeDest = parseMergeDestination(line)
        if (mergeDest) {
          task.filePath = mergeDest
          if ((!task.title || task.title === task.url) && !task.config?.isPlaylist) {
            try {
              const derivedTitle = basename(mergeDest, extname(mergeDest))
              if (derivedTitle) {
                task.title = derivedTitle
                this._notifyTaskUpdate({ ...task })
              }
            } catch {}
          }
          if (task.entries && task.entries.length > 0 && task.playlistCurrent) {
            const currentIdx = task.playlistCurrent - 1
            if (task.entries[currentIdx]) {
              task.entries[currentIdx].filePath = mergeDest
            }
          }
        }

        if (parseMerging(line)) {
          isMerging = true
          task.streamLabel = 'Merging...'
          this._notifyProgress(task)
        }

        const alreadyPath = parseAlreadyDownloaded(line)
        if (alreadyPath) {
          if ((!task.title || task.title === task.url) && !task.config?.isPlaylist) {
            try {
              const derivedTitle = basename(alreadyPath, extname(alreadyPath))
              if (derivedTitle) task.title = derivedTitle
            } catch {}
          }
          if (task.config?.isPlaylist) {
            if (task.entries && task.entries.length > 0 && task.playlistCurrent) {
              const currentIdx = task.playlistCurrent - 1
              if (task.entries[currentIdx]) {
                task.entries[currentIdx].status = 'completed'
                task.entries[currentIdx].progress = 100
                task.entries[currentIdx].filePath = alreadyPath
              }
            }
            task.filePath = alreadyPath
          } else {
            task.progress = 100
            task.status = 'completed'
            task.streamLabel = ''
            task.filePath = alreadyPath
            task.earlyComplete = true
            this._saveTasks()
            this._notifyTaskUpdate({ ...task })
            this._processQueue()
            return
          }
        }

        const progress = parseProgress(line)
        const now = Date.now()
        if (progress && now - lastProgressAt > 150) {
          lastProgressAt = now
          isMerging = false

          if (task.entries && task.entries.length > 0 && task.playlistCurrent) {
            const currentIdx = task.playlistCurrent - 1
            if (task.entries[currentIdx] && task.entries[currentIdx].status !== 'completed') {
              task.entries[currentIdx].progress = progress.percent
              task.entries[currentIdx].status = 'downloading'
            }
          }

          let unified
          if (task.config?.isPlaylist && task.playlistTotal) {
            const itemPercent = (progress.percent || 0) / task.playlistTotal
            const basePercent = (((task.playlistCurrent || 1) - 1) / task.playlistTotal) * 100
            unified = Math.min(100, basePercent + itemPercent)
          } else if (totalStreams === 1) {
            unified = progress.percent
            task.streamLabel = ''
          } else {
            const sliceSize = 100 / totalStreams
            unified = sliceSize * streamIndex + (progress.percent * sliceSize) / 100
            task.streamLabel = streamIndex === 0 ? 'Video' : 'Audio'
          }

          task.progress = unified
          task.speed = progress.speed
          task.eta = progress.eta
          task.totalSize = progress.totalSize
          this._notifyProgress(task)
        }
      }
    })

    proc.stderr.on('data', (data) => {
      const text = data.toString()
      if (!task.errorLog) task.errorLog = []
      for (const line of text.split('\n')) {
        const trimmed = line.trim()
        if (trimmed) {
          task.errorLog.push(trimmed)
          if (task.errorLog.length > 100) task.errorLog.shift()
        }

        const dest = parseDestination(line)
        if (dest && !isFragmentPath(dest)) {
          task.filePath = dest
          if (destCount > 0) streamIndex = Math.min(streamIndex + 1, totalStreams - 1)
          destCount++
          if (task.entries && task.entries.length > 0 && task.playlistCurrent) {
            const currentIdx = task.playlistCurrent - 1
            if (task.entries[currentIdx]) {
              task.entries[currentIdx].filePath = dest
            }
          }
        }
        const mergeDest = parseMergeDestination(line)
        if (mergeDest) {
          task.filePath = mergeDest
          if (task.entries && task.entries.length > 0 && task.playlistCurrent) {
            const currentIdx = task.playlistCurrent - 1
            if (task.entries[currentIdx]) {
              task.entries[currentIdx].filePath = mergeDest
            }
          }
        }
      }
      console.error(`[task:${task.id}] ${text.trim()}`)
    })

    proc.on('close', (code) => {
      this.processes.delete(task.id)
      if (task.status === 'cancelled' || task.earlyComplete) {
        this._saveTasks()
        this._notifyTaskUpdate({ ...task })
        this._processQueue()
        return
      }
      if (code === 0) {
        task.status = 'completed'
        task.progress = 100
        task.streamLabel = ''

        if (task.filePath && (!task.title || task.title === task.url) && !task.config?.isPlaylist) {
          try {
            const derivedTitle = basename(task.filePath, extname(task.filePath))
            if (derivedTitle) task.title = derivedTitle
          } catch {}
        }

        if (task.entries && task.entries.length > 0) {
          task.entries.forEach((entry) => {
            entry.status = 'completed'
            entry.progress = 100
          })
        }

        // On Complete: Notification, Sound, Auto-Open
        try {
          const currentSettings = this.store.getSettings()
          if (currentSettings.notifyOnComplete && Notification.isSupported()) {
            const isEn = currentSettings.language === 'en'
            const notif = new Notification({
              title: 'YT-DLP Client',
              body: isEn
                ? `✓ Download completed: ${task.title || 'File ready'}`
                : `✓ Загрузка завершена: ${task.title || 'Файл готов'}`
            })
            notif.on('click', () => {
              if (task.filePath && existsSync(task.filePath)) {
                shell.showItemInFolder(task.filePath)
              }
            })
            notif.show()
          }
          if (currentSettings.soundOnComplete) {
            shell.beep()
          }
          if (currentSettings.autoOpenFolder && task.filePath && existsSync(task.filePath)) {
            shell.showItemInFolder(task.filePath)
          }
        } catch (e) {
          console.error('Notification/Sound error:', e)
        }
      } else {
        // Dual-Engine Fallback: If yt-dlp failed because of Unsupported URL or No video formats, try gallery-dl
        const fullErr = (task.errorLog || []).join(' ')
        if (
          !task._triedFallback &&
          task.engine === 'yt-dlp' &&
          (fullErr.includes('Unsupported URL') ||
            fullErr.includes('No video formats found') ||
            fullErr.includes('not a supported') ||
            fullErr.includes('is not a valid URL') ||
            fullErr.includes('gallery'))
        ) {
          console.log(`[TaskQueue:Fallback] yt-dlp unsupported for ${task.url}. Cascading to gallery-dl...`)
          task._triedFallback = true
          task.engine = 'gallery-dl'
          task.status = 'pending'
          task.errorLog = []
          task.errorMessage = null
          this._saveTasks()
          this._notifyTaskUpdate({ ...task })
          this._processQueue()
          return
        }

        task.status = 'error'
        if (!task.errorMessage && task.errorLog && task.errorLog.length > 0) {
          const errLine = task.errorLog.find((l) => l.startsWith('ERROR:')) || task.errorLog[task.errorLog.length - 1]
          task.errorMessage = (errLine || 'Ошибка загрузки').replace(/^ERROR:\s*/, '')
        }
      }
      this._saveTasks()
      this._notifyTaskUpdate({ ...task })
      this._processQueue()
    })
  }

  async _startGalleryDownload(task) {
    task.status = 'downloading'
    this._saveTasks()
    this._notifyTaskUpdate({ ...task })

    // If Reddit post with empty entries (e.g. from batch download), pre-resolve with native Reddit extractor
    if (
      task.url &&
      task.url.includes('reddit.com') &&
      task.url.includes('/comments/') &&
      (!Array.isArray(task.entries) || task.entries.length === 0)
    ) {
      try {
        const directRes = await fetchRedditDirect(task.url, this.accountManager)
        if (directRes.success && directRes.data) {
          task.title = directRes.data.title || task.title
          task.uploader = directRes.data.uploader || task.uploader
          task.channel = directRes.data.uploader || task.channel
          task.category = directRes.data.category || 'reddit'
          task.subcategory = directRes.data.subcategory || task.subcategory
          task.thumbnail = directRes.data.thumbnail || task.thumbnail
          task.entries = directRes.data.entries || []
          task.galleryTotal = directRes.data.galleryCount || task.entries.length
          this._notifyTaskUpdate({ ...task })
        }
      } catch (e) {
        console.warn('[TaskQueue] Batch Reddit extraction error:', e.message)
      }
    }

    const settings = this.store.getSettings()
    const galleryDlPath = this.binaryManager.getGalleryDlPath()
    const taskConfigPath = join(electronApp.getPath('userData'), `gdl-${task.id}.json`)

    const configOverrides = {
      ...(task.config || {}),
      downloadPath: task.config?.downloadPath || '',
      uploader: task.uploader,
      author: task.uploader || task.channel,
      channel: task.channel || task.uploader,
      category: task.category,
      subcategory: task.subcategory,
      title: task.title,
      customConfPath: taskConfigPath
    }

    const configPath = this.galleryConfigManager
      ? this.galleryConfigManager.generateConfig(configOverrides)
      : null

    const args = []
    if (configPath) {
      args.push('--config', configPath)
    }

    const config = task.config || {}
    if (config.range) {
      args.push('--range', String(config.range))
    }
    if (config.chapterRange) {
      args.push('--chapter-range', String(config.chapterRange))
    }
    if (config.filter) {
      args.push('--filter', String(config.filter))
    }
    if (settings.galleryExtraArgs && settings.galleryExtraArgs.trim()) {
      const extraParts = settings.galleryExtraArgs.trim().match(/(?:[^\s"]+|"[^"]*")+/g) || []
      for (const part of extraParts) {
        const clean = part.replace(/^"|"$/g, '')
        if (clean) args.push(clean)
      }
    }

    // If Reddit comments URL with resolved entries, pass direct media URLs instead of the blocked HTML URL
    if (
      task.url &&
      task.url.includes('reddit.com') &&
      Array.isArray(task.entries) &&
      task.entries.length > 0
    ) {
      const directUrls = task.entries.map((e) => e.url).filter((u) => u && u.startsWith('http'))
      if (directUrls.length > 0) {
        console.log(`[TaskQueue:gallery-dl] Passing ${directUrls.length} direct Reddit media URLs to gallery-dl`)
        args.push(...directUrls)
      } else {
        args.push(task.url)
      }
    } else {
      args.push(task.url)
    }

    let proc
    try {
      proc = spawn(galleryDlPath, args, {
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          LC_ALL: 'C.UTF-8',
          LANG: 'C.UTF-8'
        },
        windowsHide: true
      })
      proc.stdout.setEncoding('utf8')
      proc.stderr.setEncoding('utf8')
    } catch (err) {
      task.status = 'error'
      task.errorMessage = err.message
      this._saveTasks()
      this._notifyTaskUpdate({ ...task })
      this._processQueue()
      return
    }

    this.processes.set(task.id, proc)

    let buffer = ''
    task.galleryDownloaded = task.galleryDownloaded || 0
    task.gallerySkipped = task.gallerySkipped || 0
    if (!Array.isArray(task.entries)) task.entries = []

    proc.stdout.on('data', (data) => {
      buffer += data.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const parsed = parseGalleryLine(line)
        if (!parsed) continue

        if (parsed.type === 'downloaded') {
          task.galleryDownloaded++
          task.filePath = parsed.filePath
          const idx = task.galleryDownloaded - 1

          if (Array.isArray(task.entries) && task.entries[idx]) {
            task.entries[idx].filePath = parsed.filePath
            task.entries[idx].title = parsed.filename || task.entries[idx].title
            task.entries[idx].status = 'completed'
            task.entries[idx].progress = 100
          } else {
            if (!Array.isArray(task.entries)) task.entries = []
            task.entries.push({
              index: task.entries.length + 1,
              filePath: parsed.filePath,
              title: parsed.filename,
              status: 'completed',
              progress: 100
            })
          }

          const total = task.galleryTotal || task.entries.length || 1
          task.progress = Math.min(100, Math.round(((task.galleryDownloaded + task.gallerySkipped) / total) * 100))
          task.streamLabel = `${task.galleryDownloaded} / ${total}`
          this._notifyProgress(task)
        } else if (parsed.type === 'skipped') {
          task.gallerySkipped++
          const idx = task.galleryDownloaded + task.gallerySkipped - 1

          if (Array.isArray(task.entries) && task.entries[idx]) {
            task.entries[idx].filePath = parsed.filePath
            task.entries[idx].title = parsed.filename || task.entries[idx].title
            task.entries[idx].status = 'completed'
            task.entries[idx].progress = 100
            task.entries[idx].isSkipped = true
          } else {
            if (!Array.isArray(task.entries)) task.entries = []
            task.entries.push({
              index: task.entries.length + 1,
              filePath: parsed.filePath,
              title: parsed.filename,
              status: 'completed',
              progress: 100,
              isSkipped: true
            })
          }

          const total = task.galleryTotal || task.entries.length || 1
          task.progress = Math.min(100, Math.round(((task.galleryDownloaded + task.gallerySkipped) / total) * 100))
          this._notifyProgress(task)
        } else if (parsed.type === 'postprocess') {
          task.streamLabel = parsed.message
          this._notifyProgress(task)
        }
      }
    })

    proc.stderr.on('data', (data) => {
      const text = data.toString()
      if (!task.errorLog) task.errorLog = []
      for (const line of text.split('\n')) {
        const trimmed = line.trim()
        if (trimmed) {
          task.errorLog.push(trimmed)
          if (task.errorLog.length > 100) task.errorLog.shift()
        }
      }
    })

    proc.on('close', (code) => {
      this.processes.delete(task.id)
      try {
        if (taskConfigPath && existsSync(taskConfigPath)) {
          unlinkSync(taskConfigPath)
        }
      } catch {}

      if (task.status === 'cancelled') {
        this._saveTasks()
        this._notifyTaskUpdate({ ...task })
        this._processQueue()
        return
      }

      if (code === 0 || task.galleryDownloaded > 0) {
        const isPartial = code !== 0 && task.galleryDownloaded > 0
        task.status = 'completed'
        task.partial = isPartial
        task.progress = 100
        task.streamLabel = ''

        if (isPartial) {
          const isEn = this.store.getSetting('language') === 'en'
          const errLine = (task.errorLog || []).find((l) => l.includes('[error]') || l.startsWith('ERROR:')) || (task.errorLog || [])[task.errorLog.length - 1]
          const cleanErr = errLine ? errLine.replace(/^.*\[error\]\s*/i, '') : ''
          task.errorMessage = cleanErr || (isEn
            ? `Partially downloaded (${task.galleryDownloaded} files); some items failed`
            : `Скачано частично (${task.galleryDownloaded} файлов); часть элементов не загрузилась`)
        } else {
          task.errorMessage = null
        }

        if (Array.isArray(task.entries) && !isPartial) {
          task.entries.forEach((e) => {
            if (e.status !== 'completed') {
              e.status = 'completed'
              e.progress = 100
            }
          })
        }

        try {
          const currentSettings = this.store.getSettings()
          if (currentSettings.notifyOnComplete && Notification.isSupported()) {
            const isEn = currentSettings.language === 'en'
            const notif = new Notification({
              title: 'YT-DLP Client',
              body: isPartial
                ? (isEn
                  ? `⚠ Gallery partially downloaded: ${task.title || 'Gallery'}`
                  : `⚠ Галерея скачана частично: ${task.title || 'Галерея'}`)
                : (isEn
                  ? `✓ Gallery download completed: ${task.title || 'Gallery ready'}`
                  : `✓ Загрузка галереи завершена: ${task.title || 'Галерея готова'}`)
            })
            notif.on('click', () => {
              if (task.filePath && existsSync(task.filePath)) {
                shell.showItemInFolder(task.filePath)
              }
            })
            notif.show()
          }
          if (currentSettings.soundOnComplete) {
            shell.beep()
          }
          if (currentSettings.autoOpenFolder && task.filePath && existsSync(task.filePath)) {
            shell.showItemInFolder(task.filePath)
          }
        } catch (e) {
          console.error('Notification/Sound error:', e)
        }
      } else {
        const fullErr = (task.errorLog || []).join(' ')
        if (
          !task._triedFallback &&
          task.engine === 'gallery-dl' &&
          (fullErr.includes('No suitable extractor') ||
            fullErr.includes('Unsupported URL') ||
            fullErr.includes('Unknown extractor'))
        ) {
          console.log(`[TaskQueue:Fallback] gallery-dl unsupported for ${task.url}. Cascading to yt-dlp...`)
          task._triedFallback = true
          task.engine = 'yt-dlp'
          task.status = 'pending'
          task.errorLog = []
          task.errorMessage = null
          this._saveTasks()
          this._notifyTaskUpdate({ ...task })
          this._processQueue()
          return
        }

        task.status = 'error'
        if (!task.errorMessage && task.errorLog && task.errorLog.length > 0) {
          const errLine = task.errorLog.find((l) => l.includes('[error]') || l.startsWith('ERROR:')) || task.errorLog[task.errorLog.length - 1]
          task.errorMessage = (errLine || 'Ошибка загрузки галереи').replace(/^.*\[error\]\s*/, '')
        }
      }
      this._saveTasks()
      this._notifyTaskUpdate({ ...task })
      this._processQueue()
    })
  }

  _buildArgs(task, settings, ffmpegPath) {
    const args = []
    const config = task.config || {}

    // Force UTF-8 encoding in yt-dlp
    args.push('--encoding', 'utf-8')

    // Format, Codec & Bitrate handling
    if (config.format === 'audio') {
      const audioFormat = config.audioFormat || settings.preferredAudioFormat || 'mp3'
      const audioBitrate = config.audioBitrate || '320k'
      args.push('-f', 'ba/b', '-x', '--audio-format', audioFormat)
      if (audioBitrate && audioBitrate !== 'best') {
        args.push('--audio-quality', audioBitrate)
      }
    } else {
      const container = config.videoContainer || settings.preferredVideoFormat || 'mp4'
      const quality = config.quality || 'best'
      const codec = config.videoCodec || 'default'

      if (codec === 'h264') {
        if (quality === 'best') {
          args.push('-f', 'bv*[vcodec^=avc1]+ba[acodec^=mp4a]/bv*[vcodec^=avc1]+ba/b[vcodec^=avc1]/bv*+ba/b')
        } else {
          args.push('-f', `bv*[vcodec^=avc1][height<=?${quality}]+ba[acodec^=mp4a]/bv*[vcodec^=avc1][height<=?${quality}]+ba/bv*[height<=?${quality}]+ba/b[height<=?${quality}]/bv*+ba/b`)
        }
      } else if (codec === 'av1') {
        if (quality === 'best') {
          args.push('-f', 'bv*[vcodec^=av01]+ba/bv*+ba/b')
        } else {
          args.push('-f', `bv*[vcodec^=av01][height<=?${quality}]+ba/bv*[height<=?${quality}]+ba/b[height<=?${quality}]/bv*+ba/b`)
        }
      } else {
        if (quality === 'best') {
          args.push('-f', 'bv*+ba/b')
        } else {
          args.push('-f', `bv*[height<=?${quality}]+ba/b[height<=?${quality}]/bv*+ba/b`)
        }
      }
      args.push('--merge-output-format', container)
    }

    // Subtitles
    const subs = config.subtitles || settings.embedSubs
    if (subs && subs !== 'none') {
      args.push('--write-subs', '--embed-subs')
      const autoSubs = config.autoSubs !== undefined ? config.autoSubs : Boolean(settings.embedAutoSubs)
      if (autoSubs) {
        args.push('--write-auto-subs')
      }
      if (subs === 'ru') args.push('--sub-langs', 'ru,ru-orig')
      else if (subs === 'en') args.push('--sub-langs', 'en,en-orig')
      else if (subs === 'all') args.push('--sub-langs', 'all')
    }

    // SponsorBlock
    const sponsorBlock = config.sponsorBlock !== undefined ? config.sponsorBlock : settings.sponsorBlock
    if (sponsorBlock === 'sponsor') {
      args.push('--sponsorblock-remove', 'sponsor')
    } else if (sponsorBlock === 'all') {
      args.push('--sponsorblock-remove', 'sponsor,selfpromo,interaction,intro,outro,preview')
    }

    // Time trimming section (e.g. *00:01:10-00:02:30)
    if (config.timeRange && config.timeRange.trim()) {
      args.push('--download-sections', config.timeRange.trim())
      if (config.forceKeyframes) {
        args.push('--force-keyframes-at-cuts')
      }
    }

    // FFmpeg directory
    const ffmpegDir = dirname(ffmpegPath)
    args.push('--ffmpeg-location', ffmpegDir)

    // Output template & playlist folder structure
    const targetDir = (config.downloadPath && config.downloadPath.trim())
      ? config.downloadPath.trim()
      : settings.downloadPath

    let outputPath
    const videoFolderStructure = settings.videoFolderStructure || 'flat'
    let folderPrefix = ''
    if (videoFolderStructure === 'channel') {
      folderPrefix = '%(uploader,channel)s'
    } else if (videoFolderStructure === 'service_channel') {
      folderPrefix = '%(extractor)s/%(uploader,channel)s'
    }

    if (config.isPlaylist) {
      args.push('--yes-playlist')
      if (config.playlistItems) {
        args.push('--playlist-items', String(config.playlistItems))
      }
      const itemTemplate = settings.nameTemplate || '%(playlist_index)02d - %(title)s.%(ext)s'
      outputPath = folderPrefix
        ? join(targetDir, folderPrefix, '%(playlist_title,playlist)s', itemTemplate)
        : join(targetDir, '%(playlist_title,playlist)s', itemTemplate)
    } else {
      if (!config.allowPlaylists) {
        args.push('--no-playlist')
      }
      const template = settings.nameTemplate || '%(title)s.%(ext)s'
      outputPath = folderPrefix
        ? join(targetDir, folderPrefix, template)
        : join(targetDir, template)
    }
    args.push('-o', outputPath)

    // Network & Connection Settings
    if (settings.limitRate) args.push('--limit-rate', settings.limitRate)
    if (settings.proxy) args.push('--proxy', settings.proxy)
    if (settings.retries) args.push('--retries', String(settings.retries))
    if (settings.socketTimeout) args.push('--socket-timeout', String(settings.socketTimeout))
    if (settings.customUserAgent) args.push('--user-agent', settings.customUserAgent)

    // Multi-fragment concurrent download acceleration
    args.push('--concurrent-fragments', '4')

    // Cookies: 1) Per-service account (AccountManager) -> 2) Global browser cookies -> 3) Global cookies.txt
    let cookiesApplied = false
    if (this.accountManager) {
      const u = (task.url || '').toLowerCase()
      let serviceId = null
      if (u.includes('reddit.com')) serviceId = 'reddit'
      else if (u.includes('twitter.com') || u.includes('x.com')) serviceId = 'twitter'
      else if (u.includes('instagram.com')) serviceId = 'instagram'
      else if (u.includes('patreon.com')) serviceId = 'patreon'
      else if (u.includes('pixiv.net')) serviceId = 'pixiv'
      else if (u.includes('fanbox.cc')) serviceId = 'fanbox'
      else if (u.includes('kemono.su') || u.includes('coomer.su')) serviceId = 'kemono'

      if (serviceId) {
        const browserSrc = this.accountManager.getBrowserSource?.(serviceId)
        const cPath = this.accountManager.getCookiesPath(serviceId)
        if (browserSrc) {
          args.push('--cookies-from-browser', browserSrc)
          cookiesApplied = true
        } else if (cPath && existsSync(cPath)) {
          args.push('--cookies', cPath)
          cookiesApplied = true
        }
      }
    }

    if (!cookiesApplied) {
      if (settings.cookiesFromBrowser && settings.cookiesFromBrowser.trim()) {
        args.push('--cookies-from-browser', settings.cookiesFromBrowser.trim())
      } else if (settings.cookiesFilePath && settings.cookiesFilePath.trim()) {
        if (existsSync(settings.cookiesFilePath.trim())) {
          args.push('--cookies', settings.cookiesFilePath.trim())
        }
      }
    }

    // Metadata & thumbnail
    if (settings.embedThumbnail) args.push('--embed-thumbnail')
    if (settings.addMetadata) args.push('--add-metadata')

    // Custom extra arguments
    if (settings.extraArgs && settings.extraArgs.trim()) {
      const extraParts = settings.extraArgs.trim().match(/(?:[^\s"]+|"[^"]*")+/g) || []
      for (const part of extraParts) {
        const clean = part.replace(/^"|"$/g, '')
        if (clean) args.push(clean)
      }
    }

    // Continue on non-fatal errors
    args.push('--no-abort-on-error')

    // Plugin directories support — inject --plugin-dirs if plugins folder has content
    try {
      const appDir = electronApp.isPackaged ? dirname(electronApp.getPath('exe')) : electronApp.getAppPath()
      const appPluginsDir = join(appDir, 'plugins')
      const userDataPluginsDir = join(electronApp.getPath('userData'), 'plugins')
      const legacyPluginsDir = join(electronApp.getPath('userData'), 'yt-dlp-plugins')

      const dirToCheck = existsSync(appPluginsDir)
        ? appPluginsDir
        : (existsSync(userDataPluginsDir) ? userDataPluginsDir : legacyPluginsDir)

      if (existsSync(dirToCheck) && readdirSync(dirToCheck).length > 0) {
        args.push('--plugin-dirs', dirToCheck)
      }
    } catch {
      // ignore — plugin dirs are optional
    }

    args.push('--newline')
    args.push(task.url)

    return args
  }

  cancelTask(id) {
    const task = this.tasks.get(id)
    if (!task) return false
    task.status = 'cancelled'
    const proc = this.processes.get(id)
    if (proc) {
      this._killProcessTree(proc)
      this.processes.delete(id)
    }
    this._saveTasks()
    this._notifyTaskUpdate({ ...task })
    this._processQueue()
    return true
  }

  cancelAllActive() {
    let count = 0
    for (const [id, task] of this.tasks.entries()) {
      if (task.status === 'downloading' || task.status === 'pending') {
        task.status = 'cancelled'
        const proc = this.processes.get(id)
        if (proc) {
          this._killProcessTree(proc)
          this.processes.delete(id)
        }
        this._notifyTaskUpdate({ ...task })
        count++
      }
    }
    if (count > 0) this._saveTasks()
    return count
  }

  retryTask(id) {
    const task = this.tasks.get(id)
    if (!task) return false
    task.status = 'pending'
    task.partial = false
    task._triedFallback = false
    task.progress = 0
    task.speed = ''
    task.eta = ''
    task.errorMessage = null
    task.errorLog = []
    if (task.entries && task.entries.length > 0) {
      task.entries.forEach((entry) => {
        entry.status = 'pending'
        entry.progress = 0
      })
    }
    this._saveTasks()
    this._notifyTaskUpdate({ ...task })
    this._processQueue()
    return true
  }

  retryAllFailed() {
    let count = 0
    for (const task of this.tasks.values()) {
      if (task.status === 'error' || task.status === 'cancelled' || task.partial) {
        task.status = 'pending'
        task.partial = false
        task._triedFallback = false
        task.progress = 0
        task.speed = ''
        task.eta = ''
        task.errorMessage = null
        task.errorLog = []
        if (task.entries && task.entries.length > 0) {
          task.entries.forEach((entry) => {
            entry.status = 'pending'
            entry.progress = 0
          })
        }
        this._notifyTaskUpdate({ ...task })
        count++
      }
    }
    if (count > 0) {
      this._saveTasks()
      this._processQueue()
    }
    return count
  }

  removeTask(id, deleteFile = false) {
    const task = this.tasks.get(id)
    if (!task) return false
    if (task.status === 'downloading') {
      this.cancelTask(id)
    }
    if (deleteFile && task.filePath && existsSync(task.filePath)) {
      try {
        unlinkSync(task.filePath)
      } catch (err) {
        console.error(`Failed to delete file ${task.filePath}:`, err.message)
      }
    }
    this.tasks.delete(id)
    this._saveTasks()
    return true
  }

  syncFiles() {
    let changed = false
    for (const [id, task] of this.tasks.entries()) {
      if (task.status === 'completed' && task.filePath) {
        if (!existsSync(task.filePath)) {
          this.tasks.delete(id)
          changed = true
        }
      }
    }
    if (changed) {
      this._saveTasks()
    }
    return { changed, tasks: this.getTasks() }
  }

  clearCompleted() {
    for (const [id, task] of this.tasks.entries()) {
      if (task.status === 'completed' || task.status === 'cancelled') {
        this.tasks.delete(id)
      }
    }
    this._saveTasks()
    return true
  }

  getTasks() {
    return Array.from(this.tasks.values())
  }

  _notifyProgress(task) {
    if (this.progressCallback) {
      this.progressCallback({
        id: task.id,
        engine: task.engine || 'yt-dlp',
        progress: task.progress,
        speed: task.speed,
        eta: task.eta,
        totalSize: task.totalSize,
        streamLabel: task.streamLabel || '',
        filePath: task.filePath || null,
        playlistCurrent: task.playlistCurrent || null,
        playlistTotal: task.playlistTotal || null,
        playlistTitle: task.playlistTitle || null,
        galleryDownloaded: task.galleryDownloaded || 0,
        gallerySkipped: task.gallerySkipped || 0,
        galleryTotal: task.galleryTotal || null,
        entries: task.entries || []
      })
    }
  }

  _notifyTaskUpdate(task) {
    if (this.taskUpdateCallback) this.taskUpdateCallback(task)
  }
}

export { TaskQueue }

