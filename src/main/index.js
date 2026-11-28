import { app, BrowserWindow, shell, session, clipboard } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registerIpcHandlers } from './ipc/handlers'
import { AppStore } from './services/store'
import { BinaryManager } from './services/binaryManager'
import { TaskQueue } from './services/taskQueue'
import { AppUpdateManager } from './services/appUpdater'
import { PluginManager } from './services/pluginManager'
import { AccountManager } from './services/accountManager'
import { GalleryConfigManager } from './services/galleryConfigManager'

// ─── Debug & DevTools Configuration ──────────────────────────────────────────
// Set OPEN_DEVTOOLS_ON_STARTUP to true to automatically open DevTools when the app starts.
// You can also toggle DevTools at any time by pressing F12 or Ctrl+Shift+I.
const OPEN_DEVTOOLS_ON_STARTUP = false

// Suppress GPU disk-cache permission errors (harmless, occur when cache dir is locked)
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache')
app.commandLine.appendSwitch('disable-gpu-process-crash-limit')

let mainWindow
let activeTaskQueue = null
let clipboardInterval = null

function createWindow(taskQueue) {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 600,
    show: false,
    frame: false,
    backgroundColor: '#121212',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    if (OPEN_DEVTOOLS_ON_STARTUP) {
      mainWindow.webContents.openDevTools()
    }
  })

  mainWindow.on('maximize', () => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('window:maximized-change', true)
  })

  mainWindow.on('unmaximize', () => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('window:maximized-change', false)
  })

  // Keyboard shortcuts: F12 and Ctrl+Shift+I (or Cmd+Opt+I) to toggle DevTools
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const isF12 = input.key === 'F12'
    const isCtrlShiftI = (input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i'
    if (isF12 || isCtrlShiftI) {
      mainWindow.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  // Intercept dropped URL or file navigation from external browsers / Explorer
  const handleLinkNavigation = (event, navUrl) => {
    if (!navUrl) return
    if (navUrl.startsWith('http://localhost')) return
    if (navUrl.startsWith('file://') && navUrl.includes('renderer/index.html')) return
    event.preventDefault()
    if (!navUrl.startsWith('file://') && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:link-dropped', navUrl)
    }
  }

  mainWindow.webContents.on('will-navigate', handleLinkNavigation)
  mainWindow.webContents.on('will-frame-navigate', (event) => {
    handleLinkNavigation(event, event.url)
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.ytdlp.client')

  // Set up Referer headers for hotlink-protected image providers (Pixiv, Danbooru, Twitter)
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.pximg.net/*', '*://*.donmai.us/*', '*://*.twimg.com/*', '*://*.cdninstagram.com/*'] },
    (details, callback) => {
      const url = details.url
      const headers = { ...details.requestHeaders }

      if (url.includes('pximg.net')) {
        headers['Referer'] = 'https://www.pixiv.net/'
      } else if (url.includes('donmai.us')) {
        headers['Referer'] = 'https://danbooru.donmai.us/'
      } else if (url.includes('twimg.com')) {
        headers['Referer'] = 'https://x.com/'
      } else if (url.includes('cdninstagram.com')) {
        headers['Referer'] = 'https://www.instagram.com/'
      }

      callback({ cancel: false, requestHeaders: headers })
    }
  )

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  const store = new AppStore()
  const binaryManager = new BinaryManager(store)
  const accountManager = new AccountManager(binaryManager)
  const galleryConfigManager = new GalleryConfigManager(store, binaryManager, accountManager)
  const taskQueue = new TaskQueue(binaryManager, store, galleryConfigManager, accountManager)
  activeTaskQueue = taskQueue
  const appUpdater = new AppUpdateManager(null, store)
  const pluginManager = new PluginManager()

  createWindow(taskQueue)
  appUpdater.setWindow(mainWindow)

  registerIpcHandlers(
    mainWindow,
    store,
    binaryManager,
    taskQueue,
    appUpdater,
    pluginManager,
    accountManager,
    galleryConfigManager
  )

  // Optional Clipboard Monitor (polls only when enabled in Settings)
  let lastClipboardText = ''
  try {
    lastClipboardText = (clipboard.readText() || '').trim()
  } catch {}

  clipboardInterval = setInterval(() => {
    if (!store.getSetting('clipboardMonitor')) return
    if (!mainWindow || mainWindow.isDestroyed()) return
    try {
      const text = (clipboard.readText() || '').trim()
      if (!text || text === lastClipboardText) return
      lastClipboardText = text
      const match = text.match(/^https?:\/\/[^\s"'<>]+$/i)
      if (match) {
        mainWindow.webContents.send('clipboard:url-detected', match[0])
      }
    } catch {}
  }, 1200)

  // Background auto-check for updates after app startup
  const settings = store.getSettings()
  if (settings.autoUpdate !== false) {
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        appUpdater.checkForUpdates(true)
      }
    }, 4000)
  }

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(taskQueue)
      appUpdater.setWindow(mainWindow)
    }
  })
})

app.on('before-quit', () => {
  if (clipboardInterval) {
    clearInterval(clipboardInterval)
    clipboardInterval = null
  }
  if (activeTaskQueue) {
    activeTaskQueue.shutdown()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
