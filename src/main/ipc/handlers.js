import { ipcMain, dialog, app, shell } from 'electron'
import { execFile } from 'child_process'
import { normalize, resolve, dirname, join } from 'path'
import { existsSync, statSync, readFileSync, readdirSync } from 'fs'
import { detectEngine, resolveShareUrl } from '../utils/engineRouter'
import { fetchRedditDirect } from '../utils/redditDirect'

function logToApp(mainWindow, level, ...args) {
  const msg = args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')
  if (level === 'error') console.error(`[Main] ${msg}`)
  else if (level === 'warn') console.warn(`[Main] ${msg}`)
  else console.log(`[Main] ${msg}`)

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:log', { level, message: msg, time: new Date().toLocaleTimeString() })
  }
}

function registerIpcHandlers(
  mainWindow,
  store,
  binaryManager,
  taskQueue,
  appUpdater,
  pluginManager,
  accountManager,
  galleryConfigManager
) {
  // ─── Binaries ─────────────────────────────────────────────────────────────
  ipcMain.handle('binaries:check', () => ({
    ready: binaryManager.areBinariesReady(),
    firstRun: store.isFirstRun()
  }))

  ipcMain.handle('binaries:download', async () => {
    return binaryManager.downloadBinaries((progress) => {
      mainWindow.webContents.send('binaries:progress', progress)
    })
  })

  ipcMain.handle('binaries:info', (_, forceRefresh) => binaryManager.getBinaryInfo(forceRefresh))
  ipcMain.handle('binaries:update', () => binaryManager.updateYtDlp((progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('binaries:progress', progress)
  }))
  ipcMain.handle('binaries:downloadFfmpeg', () => binaryManager.downloadFfmpeg((progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('binaries:progress', progress)
  }))
  ipcMain.handle('binaries:updateGalleryDl', () => binaryManager.updateGalleryDl((progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('binaries:progress', progress)
  }))
  ipcMain.handle('binaries:downloadGalleryDl', () => binaryManager.downloadGalleryDl((progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('binaries:progress', progress)
  }))
  ipcMain.handle('binaries:setCustomYtDlp', (_, filePath) => {
    const ok = binaryManager.setCustomYtDlp(filePath)
    return { success: ok }
  })
  ipcMain.handle('binaries:setCustomFfmpeg', (_, filePath) => {
    const ok = binaryManager.setCustomFfmpeg(filePath)
    return { success: ok }
  })
  ipcMain.handle('binaries:setCustomGalleryDl', (_, filePath) => {
    const ok = binaryManager.setCustomGalleryDl(filePath)
    return { success: ok }
  })

  ipcMain.handle('setup:complete', () => {
    store.completeFirstRun()
    return { success: true }
  })

  ipcMain.handle('setup:isFirstRun', () => {
    return store.isFirstRun()
  })

  ipcMain.handle('setup:reset', () => {
    return store.resetFirstRun()
  })

  // ─── DevTools / Debug Console ───────────────────────────────────────────────
  ipcMain.handle('devtools:toggle', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.toggleDevTools()
      return { success: true, isOpen: mainWindow.webContents.isDevToolsOpened() }
    }
    return { success: false }
  })

  ipcMain.handle('devtools:open', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.openDevTools()
      return { success: true }
    }
    return { success: false }
  })

  ipcMain.handle('devtools:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.closeDevTools()
      return { success: true }
    }
    return { success: false }
  })

  // ─── Accounts & Auth ───────────────────────────────────────────────────────
  ipcMain.handle('accounts:list', () => {
    return accountManager ? accountManager.listAccounts() : []
  })
  ipcMain.handle('accounts:openLogin', (_, serviceId) => {
    return accountManager
      ? accountManager.openExternalLogin(serviceId)
      : { success: false, error: 'AccountManager not available' }
  })
  ipcMain.handle('accounts:connectBrowser', (_, serviceId, browserName) => {
    return accountManager
      ? accountManager.connectBrowserSession(serviceId, browserName)
      : { success: false, error: 'AccountManager not available' }
  })
  ipcMain.handle('accounts:importCookieFile', (_, serviceId, filePath) => {
    return accountManager
      ? accountManager.importCookieFile(serviceId, filePath)
      : { success: false, error: 'AccountManager not available' }
  })
  ipcMain.handle('accounts:loginBrowser', (_, serviceId) => {
    return accountManager
      ? accountManager.openExternalLogin(serviceId)
      : { success: false, error: 'AccountManager not available' }
  })
  ipcMain.handle('accounts:loginOAuth', (_, serviceId) => {
    return accountManager
      ? accountManager.loginOAuth(serviceId)
      : { success: false, error: 'AccountManager not available' }
  })
  ipcMain.handle('accounts:saveCredentials', (_, serviceId, creds) => {
    return accountManager
      ? accountManager.saveCredentials(serviceId, creds)
      : { success: false, error: 'AccountManager not available' }
  })
  ipcMain.handle('accounts:logout', (_, serviceId) => {
    return accountManager
      ? accountManager.logout(serviceId)
      : { success: false, error: 'AccountManager not available' }
  })

  // ─── URL Analysis ──────────────────────────────────────────────────────────
  ipcMain.handle('url:analyze', async (_, rawUrl, forcedEngine) => {
    const lang = store.getSetting('language') || 'ru'
    if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return { success: false, error: lang === 'en' ? 'URL is not specified' : 'URL не указан' }
    }

    logToApp(mainWindow, 'info', '──────────────────────────────────────────────────────────')
    logToApp(mainWindow, 'info', `[Analyze] Incoming URL: ${rawUrl}`)

    const { url, error: resolveErr } = await resolveShareUrl(rawUrl, lang)
    if (resolveErr) {
      logToApp(mainWindow, 'error', `[Analyze] URL resolution error: ${resolveErr}`)
      return { success: false, error: resolveErr }
    }
    if (url !== rawUrl) {
      logToApp(mainWindow, 'info', `[Analyze] Resolved canonical URL: ${url}`)
    }

    const preferred = forcedEngine || store.getSettings()?.preferredEngine || 'auto'
    const route = detectEngine(url, preferred)
    logToApp(mainWindow, 'info', `[Analyze] Preferred engine: "${preferred}", Routed engine: "${route}"`)

    // Fast-path / Fallback for Reddit posts (bypasses Python TLS fingerprint block)
    if (url.includes('reddit.com') && url.includes('/comments/')) {
      logToApp(mainWindow, 'info', '[Analyze] Reddit post detected. Extracting post via native Reddit parser...')
      const directRes = await fetchRedditDirect(url, accountManager)
      if (directRes.success) {
        logToApp(
          mainWindow,
          'info',
          `[Analyze] Native Reddit extractor succeeded: "${directRes.data.title}" with ${directRes.data.galleryCount} media item(s).`
        )
        return directRes
      } else {
        logToApp(mainWindow, 'warn', `[Analyze] Native Reddit extractor failed: ${directRes.error}. Falling back to standard pipeline...`)
      }
    }

    if (route === 'gallery-dl' || route === 'cascade-gallery-first') {
      logToApp(mainWindow, 'info', '[Analyze] Analyzing with gallery-dl...')
      const gdlRes = await analyzeWithGalleryDl(url, binaryManager, galleryConfigManager, accountManager, mainWindow, store)
      if (gdlRes.success) {
        logToApp(mainWindow, 'info', `[Analyze] gallery-dl analysis succeeded: "${gdlRes.data?.title}"`)
        return gdlRes
      }
      logToApp(mainWindow, 'warn', `[Analyze] gallery-dl failed: ${gdlRes.error}`)
      if (route === 'cascade-gallery-first' || preferred === 'auto') {
        logToApp(mainWindow, 'info', '[Analyze] Cascading to yt-dlp...')
        return analyzeWithYtDlp(url, binaryManager, store, pluginManager, accountManager)
      }
      return gdlRes
    }

    // Default or yt-dlp path
    logToApp(mainWindow, 'info', '[Analyze] Analyzing with yt-dlp...')
    const ytdlRes = await analyzeWithYtDlp(url, binaryManager, store, pluginManager, accountManager)
    if (ytdlRes.success) {
      logToApp(mainWindow, 'info', `[Analyze] yt-dlp analysis succeeded: "${ytdlRes.data?.title}"`)
      return ytdlRes
    }
    logToApp(mainWindow, 'warn', `[Analyze] yt-dlp failed: ${ytdlRes.error}`)

    // Fallback to gallery-dl if auto or cascade
    if (route === 'auto' || route === 'cascade-ytdlp-first') {
      logToApp(mainWindow, 'info', '[Analyze] Cascading to gallery-dl...')
      const gdlRes = await analyzeWithGalleryDl(url, binaryManager, galleryConfigManager, accountManager, mainWindow, store)
      if (gdlRes.success) {
        logToApp(mainWindow, 'info', `[Analyze] gallery-dl fallback succeeded: "${gdlRes.data?.title}"`)
        return gdlRes
      }
      logToApp(mainWindow, 'warn', `[Analyze] gallery-dl fallback failed: ${gdlRes.error}`)
    }

    return ytdlRes
  })

  // ─── Downloads ────────────────────────────────────────────────────────────
  const syncTaskbarProgress = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    try {
      const { ratio, mode } = taskQueue.getTaskbarProgress()
      if (ratio < 0) {
        mainWindow.setProgressBar(-1)
      } else {
        mainWindow.setProgressBar(ratio, { mode })
      }
    } catch {}
  }

  taskQueue.setProgressCallback((data) => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('download:progress', data)
    syncTaskbarProgress()
  })
  taskQueue.setTaskUpdateCallback((data) => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('task:update', data)
    syncTaskbarProgress()
  })
  taskQueue.setQueueStateCallback((state) => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('queue:state', state)
    syncTaskbarProgress()
  })

  ipcMain.handle('download:start', async (_, options) => {
    const lang = store.getSetting('language') || 'ru'
    let resolvedOptions = { ...options }
    if (resolvedOptions.url) {
      const { url } = await resolveShareUrl(resolvedOptions.url, lang)
      resolvedOptions.url = url
      const lowerUrl = url.toLowerCase()
      if (accountManager?.ensureServiceCookies && (lowerUrl.includes('x.com') || lowerUrl.includes('twitter.com'))) {
        await accountManager.ensureServiceCookies('twitter')
      }
    }
    const task = taskQueue.addTask(resolvedOptions)
    return { success: true, task }
  })
  ipcMain.handle('download:batch', async (_, items) => {
    const lang = store.getSetting('language') || 'ru'
    const list = Array.isArray(items) ? items : []
    const resolvedItems = await Promise.all(
      list.map(async (opt) => {
        if (!opt?.url) return opt
        const { url } = await resolveShareUrl(opt.url, lang)
        let engine = opt.engine || opt.config?.engine || 'auto'

        if (engine === 'auto') {
          const detected = detectEngine(url, 'auto')
          engine = (detected === 'gallery-dl' || detected === 'cascade-gallery-first')
            ? 'gallery-dl'
            : 'yt-dlp'
        }

        // Fast-path / pre-resolution for Reddit links in batch mode
        if (url.includes('reddit.com') && url.includes('/comments/')) {
          try {
            const directRes = await fetchRedditDirect(url, accountManager)
            if (directRes.success && directRes.data) {
              return {
                ...opt,
                url,
                engine: 'gallery-dl',
                title: directRes.data.title || opt.title,
                uploader: directRes.data.uploader || '',
                channel: directRes.data.uploader || '',
                category: directRes.data.category || 'reddit',
                subcategory: directRes.data.subcategory || '',
                thumbnail: directRes.data.thumbnail || null,
                entries: directRes.data.entries || [],
                galleryCount: directRes.data.galleryCount || directRes.data.entries?.length || 0,
                config: {
                  ...(opt.config || {}),
                  engine: 'gallery-dl',
                  format: 'gallery'
                }
              }
            }
          } catch {}
        }

        return {
          ...opt,
          url,
          engine,
          config: {
            ...(opt.config || {}),
            engine,
            format: opt.config?.format === 'auto'
              ? (engine === 'gallery-dl' ? 'gallery' : 'video')
              : (opt.config?.format || (engine === 'gallery-dl' ? 'gallery' : 'video'))
          }
        }
      })
    )
    const tasks = resolvedItems.map((opt) => taskQueue.addTask(opt))
    return { success: true, tasks }
  })
  ipcMain.handle('download:cancel', (_, id) => ({ success: taskQueue.cancelTask(id) }))
  ipcMain.handle('download:cancelAll', () => ({ count: taskQueue.cancelAllActive() }))
  ipcMain.handle('download:retry', (_, id) => ({ success: taskQueue.retryTask(id) }))
  ipcMain.handle('download:retryAllFailed', () => ({ count: taskQueue.retryAllFailed() }))
  ipcMain.handle('download:setQueuePaused', (_, paused) => ({ paused: taskQueue.setQueuePaused(Boolean(paused)) }))
  ipcMain.handle('download:getQueuePaused', () => ({ paused: taskQueue.getQueuePaused() }))
  ipcMain.handle('download:remove', (_, id, deleteFile = false) => ({ success: taskQueue.removeTask(id, Boolean(deleteFile)) }))
  ipcMain.handle('download:clearCompleted', () => ({ success: taskQueue.clearCompleted() }))
  ipcMain.handle('tasks:get', () => taskQueue.getTasks())
  ipcMain.handle('tasks:syncFiles', () => taskQueue.syncFiles())

  // ─── Settings ─────────────────────────────────────────────────────────────
  ipcMain.handle('settings:get', () => store.getSettings())
  ipcMain.handle('settings:save', (_, settings) => {
    binaryManager.invalidateCache()
    const saved = store.saveSettings(settings)
    if (saved && saved.concurrency !== undefined) {
      taskQueue.setMaxConcurrent(saved.concurrency)
    }
    return saved
  })
  ipcMain.handle('settings:reset', () => {
    binaryManager.invalidateCache()
    const reset = store.resetSettings()
    if (reset && reset.concurrency !== undefined) {
      taskQueue.setMaxConcurrent(reset.concurrency)
    }
    return reset
  })

  // ─── Dialog ───────────────────────────────────────────────────────────────
  ipcMain.handle('dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory']
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle('dialog:selectFile', async (_, filters) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: filters || []
    })
    return result.canceled ? null : result.filePaths[0]
  })

  // ─── Window Controls ──────────────────────────────────────────────────────
  ipcMain.handle('window:minimize', () => mainWindow.minimize())
  ipcMain.handle('window:maximize', () => {
    mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize()
  })
  ipcMain.handle('window:isMaximized', () => mainWindow.isMaximized())
  ipcMain.handle('window:close', () => mainWindow.close())

  // ─── App Info ─────────────────────────────────────────────────────────────
  ipcMain.handle('app:version', () => app.getVersion())

  // ─── Shell ────────────────────────────────────────────────────────────────
  ipcMain.handle('shell:openPath', async (_, filePath) => {
    if (!filePath) return { success: false, error: 'Файл не указан' }
    try {
      const normalizedPath = normalize(resolve(filePath))
      if (!existsSync(normalizedPath)) {
        return { success: false, error: 'Файл не найден на диске' }
      }
      const err = await shell.openPath(normalizedPath)
      return { success: !err, error: err || null }
    } catch (e) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('shell:showInFolder', (_, filePath) => {
    try {
      if (filePath) {
        const normalizedPath = normalize(resolve(filePath))
        if (existsSync(normalizedPath)) {
          try {
            if (statSync(normalizedPath).isDirectory()) {
              shell.openPath(normalizedPath)
              return { success: true }
            }
          } catch {}
          shell.showItemInFolder(normalizedPath)
          return { success: true }
        }
        const parentDir = dirname(normalizedPath)
        if (existsSync(parentDir)) {
          shell.openPath(parentDir)
          return { success: true }
        }
      }
      const settings = store.getSettings()
      if (settings.downloadPath && existsSync(settings.downloadPath)) {
        shell.openPath(normalize(resolve(settings.downloadPath)))
        return { success: true }
      }
      return { success: false, error: 'Папка не найдена' }
    } catch (e) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('shell:openFolder', (_, folderPath) => {
    try {
      const target = folderPath || store.getSettings()?.downloadPath
      if (target) {
        const normalizedPath = normalize(resolve(target))
        if (existsSync(normalizedPath)) {
          shell.openPath(normalizedPath)
          return { success: true }
        }
      }
      return { success: false, error: 'Папка не найдена' }
    } catch (e) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('shell:openExternal', async (_, url) => {
    if (!url) return { success: false }
    try {
      await shell.openExternal(url)
      return { success: true }
    } catch (e) {
      return { success: false, error: e.message }
    }
  })

  // ─── OTA App Updates ───────────────────────────────────────────────────────
  ipcMain.handle('updater:check', async (_, isSilent = false) => {
    if (appUpdater) {
      return appUpdater.checkForUpdates(isSilent)
    }
    return { status: 'error', error: 'Updater not initialized' }
  })

  ipcMain.handle('updater:download', async () => {
    if (appUpdater) {
      return appUpdater.downloadUpdate()
    }
    return { success: false, error: 'Updater not initialized' }
  })

  ipcMain.handle('updater:install', () => {
    if (appUpdater) {
      appUpdater.quitAndInstall()
      return { success: true }
    }
    return { success: false, error: 'Updater not initialized' }
  })

  ipcMain.handle('updater:getState', () => {
    if (appUpdater) {
      return appUpdater.getState()
    }
    return null
  })

  // ─── Supported Sites ──────────────────────────────────────────────────────
  ipcMain.handle('sites:getList', () => {
    try {
      // Try resources dir first (packaged app), then project root (dev)
      const candidatePaths = [
        join(app.getAppPath(), 'resources', 'supportedsites.md'),
        join(__dirname, '../../resources/supportedsites.md'),
        join(__dirname, '../../../resources/supportedsites.md'),
        join(process.resourcesPath || '', 'supportedsites.md')
      ]

      let raw = null
      for (const p of candidatePaths) {
        if (existsSync(p)) {
          raw = readFileSync(p, 'utf-8')
          break
        }
      }

      if (!raw) return { success: false, error: 'supportedsites.md not found', sites: [] }

      const sites = []
      const lines = raw.split('\n')
      for (const line of lines) {
        const match = line.match(/^\s+-\s+\*\*(.+?)\*\*/)
        if (!match) continue
        const full = match[1]
        const isBroken = line.includes('Currently broken')
        const netrcMatch = line.match(/\[.*?\]\(## "netrc machine"\)/)
        const netrc = netrcMatch ? line.match(/\[(.+?)\]\(## "netrc machine"\)/)?.[1] || null : null
        sites.push({ name: full, isBroken, netrc })
      }

      return { success: true, sites, total: sites.length }
    } catch (e) {
      return { success: false, error: e.message, sites: [] }
    }
  })

  ipcMain.handle('sites:getGalleryDlList', () => {
    return new Promise((resolve) => {
      const galleryDlPath = binaryManager.getGalleryDlPath()
      if (!existsSync(galleryDlPath)) {
        return resolve({ success: false, error: 'gallery-dl не найден', sites: [] })
      }

      execFile(galleryDlPath, ['--list-extractors'], { timeout: 12000, maxBuffer: 10 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
        if (err && !stdout) {
          return resolve({ success: false, error: err.message, sites: [] })
        }

        const authKeywords = [
          'pixiv', 'twitter', 'instagram', 'patreon', 'danbooru', 'gelbooru',
          'kemono', 'coomer', 'exhentai', 'deviantart', 'reddit', 'fanbox',
          'fantia', 'e621', 'wallhaven', 'sankaku', 'furaffinity', 'subscribestar',
          'flickr', 'tumblr', 'bluesky', 'mangadex', 'smugmug', 'weibo'
        ]

        // Parse multi-line extractor blocks from `gallery-dl --list-extractors`
        // Each block contains lines like:
        //   ArtstationAlbumExtractor
        //   Extractor for ...
        //   Category: artstation - Subcategory: album
        //   Example : https://www.artstation.com/USER/albums/12345
        const blocks = (stdout || '').split(/\r?\n\s*\r?\n/)
        const siteMap = new Map()

        for (const block of blocks) {
          const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
          if (lines.length === 0) continue

          let category = ''
          let subcategory = ''
          let domain = ''

          for (const line of lines) {
            const catMatch = line.match(/^Category:\s*([^\s-]+)(?:\s*-\s*Subcategory:\s*(.+))?$/i)
            if (catMatch) {
              category = catMatch[1].trim()
              if (catMatch[2]) subcategory = catMatch[2].trim()
            }
            const exMatch = line.match(/^Example\s*:\s*(https?:\/\/\S+)/i)
            if (exMatch && !domain) {
              try {
                domain = new URL(exMatch[1]).hostname.replace(/^www\./i, '')
              } catch {}
            }
          }

          // Fallback if gallery-dl version outputs flat extractor names without Category lines
          if (!category) {
            const first = lines[0]
            if (/^(Category:|Example\s*:|Extractor for\b)/i.test(first)) continue
            category = first.replace(/Extractor$/i, '').trim()
          }

          if (!category) continue
          const key = category.toLowerCase()

          if (!siteMap.has(key)) {
            const displayName = category.charAt(0).toUpperCase() + category.slice(1)
            siteMap.set(key, {
              name: displayName,
              category: key,
              domain: domain || '',
              subcategories: new Set(subcategory ? [subcategory] : []),
              hasAuth: authKeywords.some((k) => key.includes(k))
            })
          } else {
            const existing = siteMap.get(key)
            if (subcategory) existing.subcategories.add(subcategory)
            if (!existing.domain && domain) existing.domain = domain
          }
        }

        const sites = Array.from(siteMap.values())
          .map((s) => ({
            name: s.name,
            category: s.category,
            domain: s.domain,
            extractorCount: Math.max(1, s.subcategories.size),
            hasAuth: s.hasAuth
          }))
          .sort((a, b) => a.name.localeCompare(b.name))

        resolve({ success: true, sites, total: sites.length })
      })
    })
  })

  // ─── Plugin Manager ────────────────────────────────────────────────────────
  ipcMain.handle('plugins:list', () => {
    if (!pluginManager) return []
    return pluginManager.listPlugins()
  })

  ipcMain.handle('plugins:getDir', () => {
    if (!pluginManager) return null
    return pluginManager.getPluginsDir()
  })

  ipcMain.handle('plugins:add', async (_, sourcePath) => {
    if (!pluginManager) return { success: false, error: 'PluginManager not initialized' }
    return pluginManager.addPlugin(sourcePath)
  })

  ipcMain.handle('plugins:remove', (_, name) => {
    if (!pluginManager) return { success: false, error: 'PluginManager not initialized' }
    return pluginManager.removePlugin(name)
  })

  ipcMain.handle('plugins:openDir', async () => {
    if (!pluginManager) return { success: false }
    const dir = pluginManager.getPluginsDir()
    try {
      await shell.openPath(dir)
      return { success: true }
    } catch (e) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('plugins:selectFile', async (_, type = 'file') => {
    const isFolder = type === 'folder' || type === 'directory'
    const result = await dialog.showOpenDialog(mainWindow, {
      title: isFolder ? 'Select Plugin Folder' : 'Select yt-dlp Plugin (.zip)',
      filters: isFolder ? [] : [
        { name: 'yt-dlp Plugins (*.zip)', extensions: ['zip'] },
        { name: 'All Files (*.*)', extensions: ['*'] }
      ],
      properties: isFolder ? ['openDirectory'] : ['openFile']
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })
}

async function analyzeWithYtDlp(url, binaryManager, store, pluginManager, accountManager) {
  const ytDlpPath = binaryManager.getYtDlpPath()
  const settings = store.getSettings()
  const u = url.toLowerCase()
  const isTwitterUrl = u.includes('twitter.com') || u.includes('x.com')

  const args = ['--dump-single-json', '--no-warnings', '--flat-playlist']

  // Cookie priority: 1) Per-service account (AccountManager) -> 2) Global browser cookies -> 3) Global cookies.txt
  let cookiesApplied = false
  if (accountManager) {
    let serviceId = null
    if (u.includes('reddit.com')) serviceId = 'reddit'
    else if (isTwitterUrl) serviceId = 'twitter'
    else if (u.includes('instagram.com')) serviceId = 'instagram'
    else if (u.includes('patreon.com')) serviceId = 'patreon'
    else if (u.includes('pixiv.net')) serviceId = 'pixiv'
    else if (u.includes('fanbox.cc')) serviceId = 'fanbox'
    else if (u.includes('kemono.su') || u.includes('coomer.su')) serviceId = 'kemono'

    if (serviceId) {
      const browserSrc = accountManager.getBrowserSource?.(serviceId)
      if (browserSrc) {
        args.push('--cookies-from-browser', browserSrc)
        cookiesApplied = true
      } else {
        const cPath = accountManager.ensureServiceCookies
          ? await accountManager.ensureServiceCookies(serviceId)
          : accountManager.getCookiesPath(serviceId)
        if (cPath && existsSync(cPath)) {
          args.push('--cookies', cPath)
          cookiesApplied = true
        }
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

  return new Promise((resolveResult) => {

    if (pluginManager) {
      try {
        const pDir = pluginManager.getPluginsDir()
        if (existsSync(pDir) && readdirSync(pDir).length > 0) {
          args.push('--plugin-dirs', pDir)
        }
      } catch {
        // ignore
      }
    }

    // Network & Connection Settings
    if (settings.proxy) args.push('--proxy', settings.proxy)
    if (settings.socketTimeout) args.push('--socket-timeout', String(settings.socketTimeout))
    if (settings.customUserAgent) args.push('--user-agent', settings.customUserAgent)

    // Custom extra arguments (e.g. --js-runtimes node, etc.)
    if (settings.extraArgs && settings.extraArgs.trim()) {
      const extraParts = settings.extraArgs.trim().match(/(?:[^\s"]+|"[^"]*")+/g) || []
      for (const part of extraParts) {
        const clean = part.replace(/^"|"$/g, '')
        if (clean) args.push(clean)
      }
    }

    args.push(url.trim())

    execFile(
      ytDlpPath,
      args,
      {
        maxBuffer: 25 * 1024 * 1024,
        timeout: 60000,
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          LC_ALL: 'C.UTF-8',
          LANG: 'C.UTF-8'
        },
        windowsHide: true
      },
      (error, stdout, stderr) => {
        if (error) {
          const errLine = stderr
            ? stderr.split('\n').find((l) => l.startsWith('ERROR:')) || stderr.split('\n')[0]
            : error.message
          let cleanErr = (errLine || 'Ошибка анализа URL').replace(/^ERROR:\s*/, '')
          if (
            cleanErr.includes('Account authentication is required') ||
            cleanErr.includes('Sign in to confirm you’re not a bot') ||
            cleanErr.includes('Private video') ||
            cleanErr.includes('Sign in to view') ||
            cleanErr.includes('NSFW tweet requires authentication')
          ) {
            const svcName = isTwitterUrl ? 'X (Twitter)' : u.includes('reddit.com') ? 'Reddit' : 'аккаунт'
            cleanErr = `Требуется авторизация (контент 18+ / NSFW или закрытый доступ). Подключите ${svcName} во вкладке «Настройки → Аккаунты» (через браузер, cookies.txt или auth_token + ct0).`
          } else if (cleanErr.includes('No video could be found in this tweet')) {
            cleanErr =
              'X (Twitter) не вернул видео для этого твита (No video could be found in this tweet). Возможные причины: 1) Для NSFW/18+ твитов yt-dlp нужны оба cookie — auth_token и ct0 (обновите сессию X в «Настройки → Аккаунты» или импортируйте cookies.txt); 2) В твите изображение/GIF — переключите режим на «Авто» или «gallery-dl»; 3) Устарел yt-dlp (обновите в Настройках).'
          } else if (cleanErr.includes('The page needs to be reloaded')) {
            cleanErr =
              'YouTube требует перезагрузки страницы или антибот-проверку (The page needs to be reloaded). Это происходит при устаревших Cookies или отсутствии JS-рантайма. Попробуйте обновить файл cookies, отключить cookies в Настройках или добавить «--js-runtimes node» в Дополнительные аргументы.'
          }
          resolveResult({ success: false, error: cleanErr })
          return
        }
        try {
          const data = JSON.parse(stdout)
          const isPlaylist = data._type === 'playlist' || Array.isArray(data.entries)

          if (isPlaylist) {
            const entries = data.entries || []
            const thumbnails = data.thumbnails || []
            const firstEntryThumb = entries[0]?.thumbnails?.[entries[0]?.thumbnails?.length - 1]?.url || entries[0]?.thumbnail || null
            const thumbnail = (thumbnails[thumbnails.length - 1] || {}).url || firstEntryThumb || data.thumbnail || null
            const totalDuration = entries.reduce((acc, e) => acc + (e.duration || 0), 0)

            resolveResult({
              success: true,
              data: {
                engine: 'yt-dlp',
                isPlaylist: true,
                playlistCount: entries.length || data.playlist_count || 0,
                title: data.title || data.playlist_title || '',
                thumbnail,
                duration: totalDuration,
                uploader: data.uploader || data.channel || entries[0]?.uploader || '',
                viewCount: data.view_count || null,
                platform: data.extractor_key || data.extractor || 'Playlist',
                description: data.description ? (data.description.length > 250 ? data.description.substring(0, 250) + '...' : data.description) : '',
                entries: entries.slice(0, 300).map((e, idx) => ({
                  index: idx + 1,
                  id: e.id,
                  title: e.title,
                  duration: e.duration,
                  uploader: e.uploader || e.channel || '',
                  url: e.webpage_url || e.url || (e.id ? `https://www.youtube.com/watch?v=${e.id}` : null)
                })),
                videoQualities: [
                  { label: '1080p Full HD', value: '1080' },
                  { label: '720p HD', value: '720' },
                  { label: '480p SD', value: '480' }
                ],
                hasAudio: true
              }
            })
            return
          }

          // Single Video
          const formats = data.formats || []
          const heights = [
            ...new Set(
              formats
                .filter((f) => f.vcodec && f.vcodec !== 'none' && f.height)
                .map((f) => f.height)
                .sort((a, b) => b - a)
            )
          ]
          const videoQualities = heights.map((h) => ({
            label: h >= 2160 ? `4K (${h}p)` : h >= 1440 ? `2K (${h}p)` : h >= 1080 ? `1080p Full HD` : `${h}p`,
            value: String(h)
          }))

          const thumbnails = data.thumbnails || []
          const thumbnail =
            (thumbnails[thumbnails.length - 1] || {}).url || data.thumbnail || null

          let uploadDate = null
          if (data.upload_date && data.upload_date.length === 8) {
            const y = data.upload_date.slice(0, 4)
            const m = data.upload_date.slice(4, 6)
            const d = data.upload_date.slice(6, 8)
            uploadDate = `${d}.${m}.${y}`
          }

          resolveResult({
            success: true,
            data: {
              engine: 'yt-dlp',
              isPlaylist: false,
              title: data.title,
              thumbnail,
              duration: data.duration,
              uploader: data.uploader || data.channel || data.creator || data.artist || '',
              uploaderUrl: data.uploader_url || data.channel_url || null,
              viewCount: data.view_count || null,
              likeCount: data.like_count || null,
              uploadDate,
              fps: data.fps || null,
              filesizeApprox: data.filesize_approx || data.filesize || null,
              platform: data.extractor_key || data.extractor || 'Web',
              tags: Array.isArray(data.tags) ? data.tags.slice(0, 5) : [],
              description: data.description ? (data.description.length > 250 ? data.description.substring(0, 250) + '...' : data.description) : '',
              videoQualities,
              hasAudio: formats.some((f) => f.acodec && f.acodec !== 'none')
            }
          })
        } catch {
          resolveResult({ success: false, error: 'Не удалось распарсить информацию о видео' })
        }
      }
    )
  })
}

function analyzeWithGalleryDl(url, binaryManager, galleryConfigManager, accountManager, mainWindow, store) {
  return new Promise((resolveResult) => {
    const galleryDlPath = binaryManager.getGalleryDlPath()
    if (!existsSync(galleryDlPath)) {
      logToApp(mainWindow, 'error', `[gallery-dl] Executable not found: ${galleryDlPath}`)
      return resolveResult({ success: false, error: 'gallery-dl не найден на диске' })
    }

    const configPath = galleryConfigManager ? galleryConfigManager.generateConfig() : null
    const args = []
    if (configPath) args.push('--config', configPath)
    args.push('--dump-json', '--range', '1-40')

    const settings = store ? store.getSettings() : galleryConfigManager?.store?.getSettings() || {}
    if (settings.galleryExtraArgs && settings.galleryExtraArgs.trim()) {
      const extraParts = settings.galleryExtraArgs.trim().match(/(?:[^\s"]+|"[^"]*")+/g) || []
      for (const part of extraParts) {
        const clean = part.replace(/^"|"$/g, '')
        if (clean) args.push(clean)
      }
    }

    args.push(url.trim())

    logToApp(mainWindow, 'info', `[gallery-dl] Running: "${galleryDlPath}" ${args.join(' ')}`)

    execFile(
      galleryDlPath,
      args,
      {
        maxBuffer: 25 * 1024 * 1024,
        timeout: 60000,
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          LC_ALL: 'C.UTF-8',
          LANG: 'C.UTF-8'
        },
        windowsHide: true
      },
      async (error, stdout, stderr) => {
        if (error && !stdout) {
          logToApp(mainWindow, 'warn', `[gallery-dl] Failed with error: ${error.message}`)
          if (stderr) logToApp(mainWindow, 'warn', `[gallery-dl] STDERR: ${stderr.trim()}`)

          // Reddit fallback
          if (url.includes('reddit.com')) {
            logToApp(mainWindow, 'info', '[gallery-dl] Trying native Reddit fallback extractor...')
            const directRes = await fetchRedditDirect(url, accountManager)
            if (directRes.success) {
              logToApp(mainWindow, 'info', `[gallery-dl] Native Reddit extractor recovered ${directRes.data.galleryCount} items!`)
              return resolveResult(directRes)
            }
          }

          const errLine = stderr
            ? stderr.split('\n').find((l) => l.includes('[error]') || l.startsWith('ERROR:')) || stderr.split('\n')[0]
            : error.message
          return resolveResult({
            success: false,
            error: (errLine || 'Не удалось проанализировать галерею').replace(/^.*\[error\]\s*/i, '').replace(/^ERROR:\s*/i, '')
          })
        }

        try {
          const lines = (stdout || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
          let dirMeta = null
          const previewItems = []
          let abortError = null

          for (const line of lines) {
            try {
              const parsed = JSON.parse(line)
              if (Array.isArray(parsed) && parsed.length >= 2) {
                const [code, itemData] = parsed
                if (code === -1 && itemData) {
                  abortError = itemData.message || itemData.error || null
                } else if (code === 2) {
                  dirMeta = itemData
                } else if (code === 3 && itemData) {
                  previewItems.push(itemData)
                }
              }
            } catch {}
          }

          logToApp(mainWindow, 'info', `[gallery-dl] Parsed ${lines.length} lines, found ${previewItems.length} media item(s)`)

          if (previewItems.length === 0) {
            // Reddit fallback if 0 items or blocked
            if (url.includes('reddit.com')) {
              logToApp(mainWindow, 'info', '[gallery-dl] 0 items from gallery-dl. Trying native Reddit fallback extractor...')
              const directRes = await fetchRedditDirect(url, accountManager)
              if (directRes.success) {
                logToApp(
                  mainWindow,
                  'info',
                  `[gallery-dl] Native Reddit extractor recovered ${directRes.data.galleryCount} media item(s)!`
                )
                return resolveResult(directRes)
              }
            }

            const errDetail = abortError || (stderr && stderr.includes('[error]') ? stderr.split('\n').find((l) => l.includes('[error]')) : null)
            if (errDetail) {
              const lower = String(errDetail).toLowerCase()
              if (
                lower.includes('blocked by network security') ||
                lower.includes('authentication') ||
                lower.includes('403') ||
                lower.includes('login') ||
                lower.includes('nsfw')
              ) {
                const isEn = settings.language === 'en'
                return resolveResult({
                  success: false,
                  error: isEn
                    ? 'Reddit account authorization is required (18+ / NSFW content is blocked without login). Sign in to Reddit in Settings -> Accounts & Login or paste your reddit_session cookie.'
                    : 'Требуется авторизация в аккаунте Reddit (контент 18+ / NSFW заблокирован сетью без входа). Войдите в Reddit во вкладке «Настройки -> Аккаунты и Вход» или вставьте cookie reddit_session.'
                })
              }
              return resolveResult({
                success: false,
                error: errDetail.replace(/^.*\[error\]\s*/i, '').trim()
              })
            }
            return resolveResult({
              success: false,
              error: settings.language === 'en' ? 'No media files found in gallery' : 'Медиафайлы не найдены в галерее'
            })
          }

          const firstItem = previewItems[0] || {}
          const thumbnail = firstItem.thumbnail || firstItem.url || null
          const title = dirMeta?.title || dirMeta?.user || dirMeta?.category || 'Галерея'
          const uploader = dirMeta?.user || dirMeta?.uploader || dirMeta?.artist || ''

          resolveResult({
            success: true,
            data: {
              engine: 'gallery-dl',
              isGallery: true,
              category: dirMeta?.category || 'gallery',
              subcategory: dirMeta?.subcategory || '',
              title,
              uploader,
              thumbnail,
              galleryCount: previewItems.length,
              hasUgoira: previewItems.some((i) => i.extension === 'zip') || dirMeta?.subcategory === 'ugoira',
              isManga: dirMeta?.subcategory === 'manga' || url.toLowerCase().includes('manga'),
              tags: Array.isArray(dirMeta?.tags) ? dirMeta.tags.slice(0, 15) : [],
              description: dirMeta?.description ? (dirMeta.description.length > 250 ? dirMeta.description.substring(0, 250) + '...' : dirMeta.description) : '',
              previewItems: previewItems.slice(0, 40).map((it, idx) => ({
                index: idx + 1,
                url: it.url,
                thumbnail: it.thumbnail || it.url,
                filename: it.filename || `item_${idx + 1}`,
                extension: it.extension || 'jpg',
                width: it.width || null,
                height: it.height || null
              })),
              entries: previewItems.map((it, idx) => ({
                index: idx + 1,
                url: it.url,
                title: it.filename || `item_${idx + 1}`,
                extension: it.extension || 'jpg'
              }))
            }
          })
        } catch (e) {
          logToApp(mainWindow, 'error', `[gallery-dl] Parsing exception: ${e.message}`)
          resolveResult({ success: false, error: 'Ошибка разбора структуры галереи' })
        }
      }
    )
  })
}

export { registerIpcHandlers }
