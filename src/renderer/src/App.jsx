import { useState, useEffect, useRef } from 'react'
import { Link as LinkIcon, Clipboard, Sparkles, X } from 'lucide-react'
import Sidebar from './components/Sidebar'
import Titlebar from './components/Titlebar'
import AddPage from './pages/Add'
import QueuePage from './pages/Queue'
import SettingsPage from './pages/Settings'
import SetupPage from './pages/Setup'
import SupportedSitesPage from './pages/SupportedSites'
import useStore from './store/useStore'
import { t } from './utils/i18n'

export default function App() {
  const [page, setPage] = useState('add')
  const isSetupActive = useStore((state) => state.isSetupActive)
  const setIsSetupActive = useStore((state) => state.setIsSetupActive)
  const language = useStore((state) => state.language)

  const [isGlobalDragging, setIsGlobalDragging] = useState(false)
  const [clipboardToastUrl, setClipboardToastUrl] = useState(null)
  const clipboardTimerRef = useRef(null)
  const dragCounter = useRef(0)

  useEffect(() => {
    // Sync language from saved settings
    window.api.getSettings?.().then((settings) => {
      if (settings?.language) {
        useStore.getState().setLanguage(settings.language)
      }
    })

    // Check if first-run setup is needed
    window.api.checkBinaries?.().then((res) => {
      if (res?.firstRun) {
        setIsSetupActive(true)
      }
    }).catch(() => {})

    // Restore existing tasks & queue state from backend
    window.api.getTasks?.().then((tasks) => {
      if (tasks && tasks.length > 0) {
        useStore.getState().setTasks(tasks)
      }
    })
    window.api.getQueuePaused?.().then((res) => {
      if (res && typeof res.paused === 'boolean') {
        useStore.getState().setIsQueuePaused(res.paused)
      }
    })

    const unsubTask = window.api.onTaskUpdate?.((task) => {
      useStore.getState().updateTask(task)
    })
    const unsubProgress = window.api.onProgress?.((data) => {
      useStore.getState().updateTaskProgress(data)
    })
    const unsubQueueState = window.api.onQueueStateChange?.((state) => {
      if (state && typeof state.paused === 'boolean') {
        useStore.getState().setIsQueuePaused(state.paused)
      }
    })
    const unsubClipboard = window.api.onClipboardUrl?.((detectedUrl) => {
      if (!detectedUrl) return
      setClipboardToastUrl(detectedUrl)
      if (clipboardTimerRef.current) clearTimeout(clipboardTimerRef.current)
      clipboardTimerRef.current = setTimeout(() => {
        setClipboardToastUrl(null)
      }, 10000)
    })
    const unsubLog = window.api.onAppLog?.((data) => {
      const prefix = `[Backend ${data.time || ''}]`
      if (data.level === 'error') {
        console.error(`%c${prefix}`, 'color: #ff4d4f; font-weight: bold;', data.message)
      } else if (data.level === 'warn') {
        console.warn(`%c${prefix}`, 'color: #faad14; font-weight: bold;', data.message)
      } else {
        console.log(`%c${prefix}`, 'color: #52c41a; font-weight: bold;', data.message)
      }
    })

    // ── Robust Multi-Format Global Drag & Drop Handler (Single & Multi-URL + Files) ──
    const parseUrlsFromRawText = (text, pushUrl) => {
      if (!text) return
      const lines = text.split(/\r?\n/)
      for (const rawLine of lines) {
        const line = rawLine.trim()
        if (!line || line.startsWith('#')) continue

        const urlIni = line.match(/^URL=(https?:\/\/[^\r\n]+)/i)
        if (urlIni) {
          pushUrl(urlIni[1])
          continue
        }

        const httpMatches = line.match(/https?:\/\/[^\s"'<>]+/gi)
        if (httpMatches && httpMatches.length > 0) {
          for (const m of httpMatches) pushUrl(m)
          continue
        }

        // Bare domain fallback (e.g. youtube.com/watch?v=... or reddit.com/r/...)
        const domainMatch = line.match(/^(?:www\.)?(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/[^\s"'<>]+)?$/i)
        if (domainMatch) {
          pushUrl('https://' + domainMatch[0])
        }
      }
    }

    const readFileTextSafe = (file) =>
      new Promise((resolve) => {
        if (typeof file.text === 'function') {
          file.text().then(resolve).catch(() => {
            try {
              const reader = new FileReader()
              reader.onload = () => resolve(String(reader.result || ''))
              reader.onerror = () => resolve('')
              reader.readAsText(file)
            } catch {
              resolve('')
            }
          })
        } else {
          try {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result || ''))
            reader.onerror = () => resolve('')
            reader.readAsText(file)
          } catch {
            resolve('')
          }
        }
      })

    const extractUrlsFromSnapshot = async (snap) => {
      const found = []
      const seen = new Set()
      const pushUrl = (raw) => {
        if (!raw) return
        const cleaned = raw.trim().replace(/[.,;)>]+$/, '')
        if (!/^https?:\/\//i.test(cleaned)) return
        try {
          const parsed = new URL(cleaned)
          if (!parsed.hostname || !parsed.hostname.includes('.')) return
          if (!seen.has(cleaned)) {
            seen.add(cleaned)
            found.push(cleaned)
          }
        } catch {}
      }

      // 1. text/uri-list or URL
      if (snap.uriList) {
        parseUrlsFromRawText(snap.uriList, pushUrl)
      }

      // 2. Firefox text/x-moz-url ("url\ntitle")
      if (found.length === 0 && snap.mozUrl) {
        const firstLine = snap.mozUrl.split(/\r?\n/)[0].trim()
        pushUrl(firstLine)
      }

      // 3. Plain text (single or multi-line)
      if (found.length === 0 && snap.plain) {
        parseUrlsFromRawText(snap.plain, pushUrl)
      }

      // 4. HTML snippet (e.g. dragging a link element in Chromium/Edge)
      if (found.length === 0 && snap.html) {
        const hrefMatches = snap.html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)
        for (const m of hrefMatches) pushUrl(m[1])
        if (found.length === 0) {
          const srcMatch = snap.html.match(/src=["'](https?:\/\/[^"']+)["']/i)
          if (srcMatch) pushUrl(srcMatch[1])
        }
      }

      // 5. Async string items fallback (Edge / Telegram / some Windows apps)
      if (found.length === 0 && snap.stringItems.length > 0) {
        for (const item of snap.stringItems) {
          const val = await new Promise((res) => {
            try {
              item.getAsString((s) => res(s || ''))
            } catch {
              res('')
            }
          })
          if (val) parseUrlsFromRawText(val, pushUrl)
        }
      }

      // 6. Files: .txt, .url, .webloc, .m3u, .csv, or any text/* file
      if (found.length === 0 && snap.files.length > 0) {
        for (const file of snap.files) {
          const lower = (file.name || '').toLowerCase()
          const isTextLike =
            lower.endsWith('.url') ||
            lower.endsWith('.webloc') ||
            lower.endsWith('.txt') ||
            lower.endsWith('.m3u') ||
            lower.endsWith('.csv') ||
            (file.type && file.type.includes('text')) ||
            (!file.type && file.size > 0 && file.size < 2 * 1024 * 1024)

          if (isTextLike) {
            const fileText = await readFileTextSafe(file)
            parseUrlsFromRawText(fileText, pushUrl)
          }
        }
      }

      return found
    }

    const handleDragEnter = (e) => {
      e.preventDefault()
      dragCounter.current += 1
      if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.length > 0) {
        setIsGlobalDragging(true)
      }
    }

    const handleDragOver = (e) => {
      e.preventDefault()
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy'
      }
    }

    const handleDragLeave = (e) => {
      e.preventDefault()
      dragCounter.current -= 1
      if (dragCounter.current <= 0) {
        dragCounter.current = 0
        setIsGlobalDragging(false)
      }
    }

    const handleDrop = async (e) => {
      e.preventDefault()
      e.stopPropagation()
      dragCounter.current = 0
      setIsGlobalDragging(false)

      const dt = e.dataTransfer
      if (!dt) return

      // Snapshot all DataTransfer fields synchronously BEFORE any await
      let uriList = ''
      let mozUrl = ''
      let plain = ''
      let html = ''
      try { uriList = dt.getData('text/uri-list') || dt.getData('URL') || '' } catch {}
      try { mozUrl = dt.getData('text/x-moz-url') || '' } catch {}
      try { plain = dt.getData('text/plain') || '' } catch {}
      try { html = dt.getData('text/html') || '' } catch {}

      const files = Array.from(dt.files || [])
      const stringItems = Array.from(dt.items || []).filter((it) => it && it.kind === 'string')

      const candidates = await extractUrlsFromSnapshot({
        uriList,
        mozUrl,
        plain,
        html,
        files,
        stringItems
      })

      if (candidates.length > 1) {
        useStore.getState().setPendingBatchUrls(candidates)
        setPage('add')
      } else if (candidates.length === 1) {
        useStore.getState().setPendingUrl(candidates[0])
        setPage('add')
      }
    }

    document.addEventListener('dragenter', handleDragEnter, false)
    document.addEventListener('dragover', handleDragOver, false)
    document.addEventListener('dragleave', handleDragLeave, false)
    document.addEventListener('drop', handleDrop, false)

    const unsubLink = window.api.onLinkDropped?.((droppedUrl) => {
      if (droppedUrl) {
        let clean = droppedUrl.trim()
        const m = clean.match(/https?:\/\/[^\s"'<>]+/i)
        if (m) clean = m[0]
        useStore.getState().setPendingUrl(clean)
        setPage('add')
      }
    })

    return () => {
      unsubTask?.()
      unsubProgress?.()
      unsubQueueState?.()
      unsubClipboard?.()
      unsubLog?.()
      if (clipboardTimerRef.current) clearTimeout(clipboardTimerRef.current)
      document.removeEventListener('dragenter', handleDragEnter, false)
      document.removeEventListener('dragover', handleDragOver, false)
      document.removeEventListener('dragleave', handleDragLeave, false)
      document.removeEventListener('drop', handleDrop, false)
      unsubLink?.()
    }
  }, [])

  const handleSetupComplete = () => {
    setIsSetupActive(false)
    setPage('add')
  }

  if (isSetupActive) {
    return (
      <div className="app-container setup-mode">
        <div className="workspace setup-workspace">
          <header className="titlebar drag">
            <span className="titlebar-title">YT-DLP Client — Setup</span>
            <div className="titlebar-controls no-drag">
              <button className="titlebar-btn" title="Minimize" onClick={() => window.api.minimizeWindow()}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12" /></svg>
              </button>
              <button className="titlebar-btn" title="Maximize" onClick={() => window.api.maximizeWindow()}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /></svg>
              </button>
              <button className="titlebar-btn close" title="Close" onClick={() => window.api.closeWindow()}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
          </header>
          <SetupPage onComplete={handleSetupComplete} />
        </div>
      </div>
    )
  }

  const pages = {
    add:      <AddPage onNav={setPage} />,
    queue:    <QueuePage onNav={setPage} />,
    sites:    <SupportedSitesPage />,
    settings: <SettingsPage />
  }

  return (
    <div className="app-container" style={{ position: 'relative' }}>
      {isGlobalDragging && (
        <div style={{ position: 'fixed', inset: 8, background: 'rgba(18, 18, 18, 0.88)', backdropFilter: 'blur(8px)', zIndex: 99999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', border: '2px dashed rgba(255, 255, 255, 0.4)', borderRadius: 12, pointerEvents: 'none' }}>
          <LinkIcon size={44} style={{ color: '#fff', marginBottom: 12 }} />
          <span style={{ fontSize: 16, fontWeight: 600, color: '#fff' }}>{t('dragDropHint', language)}</span>
        </div>
      )}
      <Sidebar current={page} onNav={setPage} />
      <div className="workspace">
        <Titlebar page={page} />
        {pages[page]}
      </div>

      {/* Non-intrusive Clipboard Monitor Toast */}
      {clipboardToastUrl && (
        <div className="clipboard-toast">
          <div className="clipboard-toast-icon">
            <Clipboard size={16} />
          </div>
          <div className="clipboard-toast-body">
            <div className="clipboard-toast-title">{t('clipboardDetectedTitle', language)}</div>
            <div className="clipboard-toast-url" title={clipboardToastUrl}>
              {clipboardToastUrl}
            </div>
          </div>
          <div className="clipboard-toast-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                useStore.getState().setPendingUrl(clipboardToastUrl)
                setClipboardToastUrl(null)
                setPage('add')
              }}
            >
              <Sparkles size={13} />
              <span>{t('clipboardAnalyzeBtn', language)}</span>
            </button>
            <button
              type="button"
              className="clipboard-toast-close"
              title={t('clipboardDismissBtn', language)}
              onClick={() => setClipboardToastUrl(null)}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
