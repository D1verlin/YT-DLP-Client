import { useState, useEffect, useMemo, useRef } from 'react'
import {
  Link as LinkIcon,
  Clipboard,
  Sparkles,
  Loader2,
  X,
  ListPlus,
  Download,
  Trash2,
  Video,
  Music,
  Film,
  Disc,
  FileText,
  Image,
  FolderOpen,
  ShieldOff,
  RotateCcw
} from 'lucide-react'
import FluidWaveform from '../components/FluidWaveform'
import ConfigCard from '../components/ConfigCard'
import CustomSelect from '../components/CustomSelect'
import useStore from '../store/useStore'
import { t } from '../utils/i18n'

const SUPPORTED_SITES = ['YouTube', 'Reddit', 'Pixiv', 'Rutube', 'VK Video', 'Danbooru', 'TikTok', 'Twitter / X', 'Patreon', 'Twitch', 'Wallhaven']

function extractUrlsFromText(text) {
  if (!text) return []
  const lines = text.split(/\r?\n/)
  const urls = []
  const seen = new Set()

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    let candidate = null
    const urlMatch = line.match(/https?:\/\/[^\s"'<>]+/i)
    if (urlMatch) {
      candidate = urlMatch[0]
    } else {
      const domainMatch = line.match(/(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/[^\s"'<>]*)?/i)
      if (domainMatch) {
        candidate = 'https://' + domainMatch[0]
      }
    }

    if (candidate) {
      try {
        candidate = candidate.replace(/[.,;]+$/, '')
        const parsed = new URL(candidate)
        if (parsed.hostname && parsed.hostname.includes('.')) {
          if (!seen.has(candidate)) {
            seen.add(candidate)
            urls.push(candidate)
          }
        }
      } catch {
        // Invalid URL, skip
      }
    }
  }

  return urls
}

function formatBatchCount(count, lang) {
  if (lang === 'ru') {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) {
      return t('batchDetectedSingular', lang, { count })
    }
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
      return t('batchDetectedFew', lang, { count })
    }
    return t('batchDetectedCount', lang, { count })
  }
  return count === 1
    ? t('batchDetectedSingular', lang, { count })
    : t('batchDetectedCount', lang, { count })
}

export default function AddPage({ onNav }) {
  const language = useStore((s) => s.language)
  const pendingUrl = useStore((s) => s.pendingUrl)
  const setPendingUrl = useStore((s) => s.setPendingUrl)
  const pendingBatchUrls = useStore((s) => s.pendingBatchUrls)
  const setPendingBatchUrls = useStore((s) => s.setPendingBatchUrls)

  // Mode: 'single' | 'batch'
  const [mode, setMode] = useState('single')
  const [engine, setEngine] = useState('auto') // 'auto' | 'yt-dlp' | 'gallery-dl'

  // Single mode states
  const [url, setUrl] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [info, setInfo] = useState(null)
  const [analyzeErr, setAnalyzeErr] = useState(null)
  const cancelledRef = useRef(false)

  // Batch mode states
  const [batchText, setBatchText] = useState('')
  const [batchSubmitting, setBatchSubmitting] = useState(false)
  const [batchMediaType, setBatchMediaType] = useState('video') // 'video' | 'audio' (applies to yt-dlp links)
  const [batchQuality, setBatchQuality] = useState('best')
  const [batchVideoCodec, setBatchVideoCodec] = useState('default')
  const [batchAudioBitrate, setBatchAudioBitrate] = useState('320k')
  const [batchSubtitles, setBatchSubtitles] = useState('none')
  const [batchAutoSubs, setBatchAutoSubs] = useState(false)
  const [batchSponsorBlock, setBatchSponsorBlock] = useState('none')
  const [batchDownloadPath, setBatchDownloadPath] = useState('')
  const [batchAllowPlaylists, setBatchAllowPlaylists] = useState(false)

  const validUrls = useMemo(() => extractUrlsFromText(batchText), [batchText])

  const batchUrlStats = useMemo(() => {
    let videos = 0
    let galleries = 0
    for (const u of validUrls) {
      const lower = u.toLowerCase()
      const isGdl =
        lower.includes('reddit.com') ||
        lower.includes('pixiv.net') ||
        lower.includes('fanbox.cc') ||
        lower.includes('danbooru') ||
        lower.includes('gelbooru') ||
        lower.includes('rule34') ||
        lower.includes('e621') ||
        lower.includes('sankaku') ||
        lower.includes('wallhaven') ||
        lower.includes('artstation') ||
        lower.includes('deviantart') ||
        lower.includes('mangadex') ||
        lower.includes('webtoons') ||
        lower.includes('kemono') ||
        lower.includes('coomer') ||
        lower.includes('patreon') ||
        lower.includes('fantia') ||
        lower.includes('booth.pm') ||
        lower.includes('furaffinity') ||
        lower.includes('imgur.com') ||
        lower.includes('pinterest') ||
        lower.includes('pin.it') ||
        lower.includes('4chan') ||
        lower.includes('2ch.hk') ||
        lower.includes('/photo/')
      if (isGdl) {
        galleries++
      } else {
        videos++
      }
    }
    return { videos, galleries, total: validUrls.length }
  }, [validUrls])

  useEffect(() => {
    window.api.getSettings?.().then((s) => {
      if (!s) return
      if (s.sponsorBlock) setBatchSponsorBlock(s.sponsorBlock)
      if (s.embedAutoSubs) setBatchAutoSubs(Boolean(s.embedAutoSubs))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (pendingUrl) {
      setMode('single')
      setInfo(null)
      setAnalyzeErr(null)
      setUrl(pendingUrl)
      analyze(pendingUrl)
      setPendingUrl(null)
    }
  }, [pendingUrl])

  useEffect(() => {
    if (Array.isArray(pendingBatchUrls) && pendingBatchUrls.length > 0) {
      setInfo(null)
      setAnalyzeErr(null)
      setMode('batch')
      setBatchText((prev) => {
        const existing = extractUrlsFromText(prev)
        const merged = [...existing]
        const seen = new Set(existing)
        for (const u of pendingBatchUrls) {
          if (!seen.has(u)) {
            seen.add(u)
            merged.push(u)
          }
        }
        return merged.join('\n')
      })
      setPendingBatchUrls(null)
    }
  }, [pendingBatchUrls])

  const analyze = async (targetUrl) => {
    const query = (targetUrl || url).trim()
    if (!query || analyzing) return
    cancelledRef.current = false
    setAnalyzing(true)
    setAnalyzeErr(null)

    console.log('[Frontend] Starting URL analysis for:', query, '| Preferred engine:', engine)

    try {
      const res = await window.api.analyzeUrl(query, engine)
      if (cancelledRef.current) return
      setAnalyzing(false)

      console.log('[Frontend] Analysis result received:', res)

      if (res.success) {
        setInfo({ ...res.data, url: query })
      } else {
        console.error('[Frontend] Analysis failed:', res.error)
        setAnalyzeErr(res.error || t('errorParse', language))
      }
    } catch (err) {
      if (cancelledRef.current) return
      setAnalyzing(false)
      console.error('[Frontend] Analysis exception:', err)
      setAnalyzeErr(err.message || t('errorParse', language))
    }
  }

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text && text.trim()) {
        const trimmed = text.trim()
        setUrl(trimmed)
        analyze(trimmed)
      }
    } catch {
      // If clipboard read fails
    }
  }

  const handleKey = (e) => {
    if (e.key === 'Enter') analyze()
  }

  const handleCancel = () => {
    cancelledRef.current = true
    setAnalyzing(false)
    setInfo(null)
    setAnalyzeErr(null)
  }

  const handleAdd = async (config) => {
    const res = await window.api.startDownload({
      engine: info.engine || config.engine || 'yt-dlp',
      url: info.url,
      title: info.title,
      uploader: info.uploader || info.channel || '',
      channel: info.channel || info.uploader || '',
      category: info.category || '',
      subcategory: info.subcategory || '',
      thumbnail: info.thumbnail,
      duration: info.duration,
      galleryCount: info.galleryCount,
      config,
      entries: config.entries || info.entries || []
    })
    if (res.success) {
      setInfo(null)
      setUrl('')
      if (onNav) {
        onNav('queue')
      }
    }
  }

  // Batch action handlers
  const handleBatchPaste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text && text.trim()) {
        setBatchText((prev) => (prev ? prev.trimEnd() + '\n' + text.trim() : text.trim()))
      }
    } catch {}
  }

  const handleBatchClear = () => {
    setBatchText('')
  }

  const handleStartBatchDownload = async () => {
    if (validUrls.length === 0 || batchSubmitting) return
    setBatchSubmitting(true)

    const items = validUrls.map((targetUrl) => {
      const lower = targetUrl.toLowerCase()
      const isKnownGallery =
        lower.includes('reddit.com') ||
        lower.includes('pixiv.net') ||
        lower.includes('fanbox.cc') ||
        lower.includes('danbooru') ||
        lower.includes('gelbooru') ||
        lower.includes('rule34') ||
        lower.includes('e621') ||
        lower.includes('sankaku') ||
        lower.includes('wallhaven') ||
        lower.includes('artstation') ||
        lower.includes('deviantart') ||
        lower.includes('mangadex') ||
        lower.includes('webtoons') ||
        lower.includes('kemono') ||
        lower.includes('coomer') ||
        lower.includes('patreon') ||
        lower.includes('fantia') ||
        lower.includes('booth.pm') ||
        lower.includes('furaffinity') ||
        lower.includes('imgur.com') ||
        lower.includes('pinterest') ||
        lower.includes('pin.it') ||
        lower.includes('4chan') ||
        lower.includes('2ch.hk') ||
        lower.includes('/photo/')

      let itemEngine
      let itemFormat
      if (engine === 'gallery-dl') {
        itemEngine = 'gallery-dl'
        itemFormat = 'gallery'
      } else if (engine === 'yt-dlp') {
        itemEngine = 'yt-dlp'
        itemFormat = batchMediaType === 'audio' ? 'audio' : 'video'
      } else {
        // Auto smart routing
        itemEngine = isKnownGallery ? 'gallery-dl' : 'yt-dlp'
        itemFormat = isKnownGallery ? 'gallery' : (batchMediaType === 'audio' ? 'audio' : 'video')
      }

      return {
        engine: itemEngine,
        url: targetUrl,
        title: targetUrl,
        thumbnail: null,
        duration: null,
        config: {
          engine: itemEngine,
          format: itemFormat,
          quality: itemFormat === 'video' ? batchQuality : undefined,
          videoCodec: itemFormat === 'video' ? batchVideoCodec : undefined,
          audioBitrate: itemFormat === 'audio' ? batchAudioBitrate : undefined,
          subtitles: itemFormat === 'video' && batchSubtitles !== 'none' ? batchSubtitles : undefined,
          autoSubs: itemFormat === 'video' && batchSubtitles !== 'none' ? batchAutoSubs : undefined,
          sponsorBlock: itemFormat === 'video' && batchSponsorBlock !== 'none' ? batchSponsorBlock : undefined,
          downloadPath: batchDownloadPath.trim() || undefined,
          allowPlaylists: batchAllowPlaylists,
          isPlaylist: false
        }
      }
    })

    try {
      if (window.api.startBatchDownload) {
        await window.api.startBatchDownload(items)
      } else {
        for (const item of items) {
          await window.api.startDownload(item)
        }
      }
      setBatchText('')
      setBatchSubmitting(false)
      if (onNav) {
        onNav('queue')
      }
    } catch (err) {
      console.error('Batch download failed:', err)
      setBatchSubmitting(false)
    }
  }

  // Select options for batch settings
  const mediaTypeOptions = [
    { value: 'video', label: t('formatVideo', language) },
    { value: 'audio', label: t('formatAudio', language) }
  ]

  const qualityOptions = [
    { value: 'best', label: t('qualityBest', language) },
    { value: '2160', label: '4K (2160p)' },
    { value: '1440', label: '2K (1440p)' },
    { value: '1080', label: '1080p Full HD' },
    { value: '720', label: '720p HD' },
    { value: '480', label: '480p SD' }
  ]

  const codecOptions = [
    { value: 'default', label: language === 'ru' ? 'Авто (Лучшее качество)' : 'Auto (Best Quality)' },
    { value: 'h264', label: language === 'ru' ? 'H.264 / AVC (Совместимость)' : 'H.264 / AVC (Compatibility)' },
    { value: 'av1', label: language === 'ru' ? 'AV1 / VP9 (Высокое сжатие)' : 'AV1 / VP9 (High Compression)' }
  ]

  const bitrateOptions = [
    { value: '320k', label: '320 kbps (Max)' },
    { value: '256k', label: '256 kbps' },
    { value: '192k', label: '192 kbps' },
    { value: '128k', label: '128 kbps' }
  ]

  const subtitleOptions = [
    { value: 'none', label: t('subsNone', language) },
    { value: 'ru', label: t('subsRu', language) },
    { value: 'en', label: t('subsEn', language) },
    { value: 'all', label: t('subsAll', language) }
  ]

  return (
    <div className={`add-page-container ${info ? 'has-config' : ''}`}>

      {/* ── STAGE 1 & 2: SEARCH & ANALYZING (STABLE ZERO-JUMP LAYOUT) ── */}
      {!info && (
        <div className="add-page-content">
          {/* Fluid Canvas Waveform Visual */}
          <div className="add-wave-wrapper">
            <FluidWaveform analyzing={analyzing} />
          </div>

          <div className="add-hero-brand">
            <h1 className="add-hero-title">{t('addHeroTitle', language)}</h1>
          </div>

          <p className="add-hero-subtitle">
            {mode === 'batch' ? t('batchHeroSub', language) : t('addHeroSub', language)}
          </p>

          {/* Unified Compact Controls Bar: Engine (left) + Mode Icons (right) */}
          <div className="add-controls-bar">
            <div className="engine-toggle">
              <button
                type="button"
                className={`engine-toggle-btn ${engine === 'auto' ? 'active' : ''}`}
                onClick={() => setEngine('auto')}
                title={language === 'ru' ? 'Автоматический выбор движка' : 'Automatic engine detection'}
              >
                <Sparkles size={13} />
                <span>{t('engineAuto', language)}</span>
              </button>
              <button
                type="button"
                className={`engine-toggle-btn ${engine === 'yt-dlp' ? 'active' : ''}`}
                onClick={() => setEngine('yt-dlp')}
                title={language === 'ru' ? 'Принудительно yt-dlp (Видео / Аудио)' : 'Force yt-dlp (Video / Audio)'}
              >
                <Video size={13} />
                <span>{t('engineYtdlp', language)}</span>
              </button>
              <button
                type="button"
                className={`engine-toggle-btn ${engine === 'gallery-dl' ? 'active' : ''}`}
                onClick={() => setEngine('gallery-dl')}
                title={language === 'ru' ? 'Принудительно gallery-dl (Галереи / Арты / Манга)' : 'Force gallery-dl (Galleries / Art / Manga)'}
              >
                <Image size={13} />
                <span>{t('engineGalleryDl', language)}</span>
              </button>
            </div>

            <div className="add-mode-icons" role="tablist" aria-label="Input mode">
              <button
                type="button"
                className={`add-mode-icon-btn ${mode === 'single' ? 'active' : ''}`}
                onClick={() => setMode('single')}
                title={t('modeSingle', language)}
              >
                <LinkIcon size={15} />
              </button>
              <button
                type="button"
                className={`add-mode-icon-btn ${mode === 'batch' ? 'active' : ''}`}
                onClick={() => setMode('batch')}
                title={t('modeBatch', language)}
              >
                <ListPlus size={15} />
              </button>
            </div>
          </div>

          {/* Animated Viewport for Smooth State Transition */}
          <div className="add-panels-viewport">
            <div key={mode} className="add-panel-animated">
              {/* MODE: SINGLE LINK INPUT */}
              {mode === 'single' && (
                <div className="add-input-card">
                  <div className="add-input-row">
                    <LinkIcon size={17} className="add-input-icon" />
                    <input
                      id="url-input"
                      className="add-input"
                      placeholder={t('urlPlaceholder', language)}
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      onKeyDown={handleKey}
                      disabled={analyzing}
                      autoFocus
                    />

                    <div className="add-input-trailing">
                      {url ? (
                        <button
                          type="button"
                          className="add-clear-btn"
                          title={t('btnClearInput', language)}
                          onClick={() => setUrl('')}
                          disabled={analyzing}
                        >
                          <X size={14} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="add-paste-btn"
                          title={t('btnPaste', language)}
                          onClick={handlePaste}
                          disabled={analyzing}
                        >
                          <Clipboard size={14} />
                          <span>{t('btnPaste', language)}</span>
                        </button>
                      )}

                      <button
                        id="analyze-btn"
                        className="btn btn-primary add-analyze-btn"
                        onClick={() => analyze()}
                        disabled={analyzing || !url.trim()}
                      >
                        {analyzing ? (
                          <>
                            <Loader2 size={15} className="spin" />
                            <span>{t('btnAnalyzing', language)}</span>
                          </>
                        ) : (
                          <>
                            <Sparkles size={15} />
                            <span>{t('btnAnalyze', language)}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Analyzing Live Status Pill (appears inside without shifting container height) */}
                  {analyzing && (
                    <div className="add-live-status-row">
                      <div className="add-live-status-pill">
                        <Loader2 size={13} className="spin" />
                        <span>{t('analyzingMsg', language)}</span>
                      </div>
                      <button
                        type="button"
                        className="add-cancel-tiny-btn"
                        onClick={handleCancel}
                      >
                        <X size={13} />
                        <span>{t('btnCancel', language)}</span>
                      </button>
                    </div>
                  )}

                  {analyzeErr && <div className="analyze-error">{analyzeErr}</div>}
                </div>
              )}

              {/* MODE: BATCH MULTIPLE LINKS INPUT */}
              {mode === 'batch' && (
                <div className="batch-input-card">
                  {/* Header / Actions toolbar */}
                  <div className="batch-card-header">
                    <div className="batch-counter-wrap">
                      <span className={`batch-counter-badge ${validUrls.length > 0 ? 'has-links' : ''}`}>
                        {formatBatchCount(validUrls.length, language)}
                        {validUrls.length > 0 && engine === 'auto' && batchUrlStats.galleries > 0 && batchUrlStats.videos > 0 && (
                          <span style={{ opacity: 0.85, marginLeft: 6, fontWeight: 500 }}>
                            ({batchUrlStats.videos} {language === 'ru' ? 'видео' : 'video'}, {batchUrlStats.galleries} {language === 'ru' ? 'галерей' : 'galleries'})
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="batch-actions-group">
                      <button
                        type="button"
                        className="batch-tool-btn"
                        onClick={handleBatchPaste}
                        title={t('batchPaste', language)}
                        disabled={batchSubmitting}
                      >
                        <Clipboard size={13} />
                        <span>{t('batchPaste', language)}</span>
                      </button>
                      {batchText && (
                        <button
                          type="button"
                          className="batch-tool-btn danger"
                          onClick={handleBatchClear}
                          title={t('batchClear', language)}
                          disabled={batchSubmitting}
                        >
                          <Trash2 size={13} />
                          <span>{t('batchClear', language)}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Textarea for links */}
                  <div className="batch-textarea-wrapper">
                    <textarea
                      className="batch-textarea"
                      placeholder={t('batchPlaceholder', language)}
                      value={batchText}
                      onChange={(e) => setBatchText(e.target.value)}
                      disabled={batchSubmitting}
                      rows={6}
                      autoFocus
                      spellCheck={false}
                    />
                  </div>

                  {/* Batch Configuration Strip (driven by top engine selector — no duplicate engine picker) */}
                  <div className="batch-config-strip">
                    {engine !== 'gallery-dl' && (
                      <div className="batch-config-grid">
                        <div className="batch-select-col">
                          <label className="batch-field-label">{t('fieldFormat', language)}</label>
                          <CustomSelect
                            value={batchMediaType}
                            onChange={setBatchMediaType}
                            options={mediaTypeOptions}
                            icon={batchMediaType === 'audio' ? Music : Video}
                          />
                        </div>

                        {batchMediaType === 'video' && (
                          <div className="batch-select-col">
                            <label className="batch-field-label">{t('fieldQuality', language)}</label>
                            <CustomSelect
                              value={batchQuality}
                              onChange={setBatchQuality}
                              options={qualityOptions}
                            />
                          </div>
                        )}

                        {batchMediaType === 'video' && (
                          <div className="batch-select-col">
                            <label className="batch-field-label">{t('fieldVideoCodec', language)}</label>
                            <CustomSelect
                              value={batchVideoCodec}
                              onChange={setBatchVideoCodec}
                              options={codecOptions}
                              icon={Film}
                            />
                          </div>
                        )}

                        {batchMediaType === 'audio' && (
                          <div className="batch-select-col">
                            <label className="batch-field-label">{t('fieldAudioBitrate', language)}</label>
                            <CustomSelect
                              value={batchAudioBitrate}
                              onChange={setBatchAudioBitrate}
                              options={bitrateOptions}
                              icon={Disc}
                            />
                          </div>
                        )}

                        {batchMediaType === 'video' && (
                          <div className="batch-select-col">
                            <label className="batch-field-label">{t('fieldSubtitles', language)}</label>
                            <CustomSelect
                              value={batchSubtitles}
                              onChange={setBatchSubtitles}
                              options={subtitleOptions}
                              icon={FileText}
                            />
                          </div>
                        )}

                        {batchMediaType === 'video' && (
                          <div className="batch-select-col">
                            <label className="batch-field-label">{t('fieldSponsorBlock', language)}</label>
                            <CustomSelect
                              value={batchSponsorBlock}
                              onChange={setBatchSponsorBlock}
                              options={[
                                { value: 'none', label: t('sbNone', language) },
                                { value: 'sponsor', label: t('sbSponsor', language) },
                                { value: 'all', label: t('sbAll', language) }
                              ]}
                              icon={ShieldOff}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Batch Extra Row: Auto-subs + Save folder override */}
                    <div className="task-folder-override-row" style={{ marginTop: engine !== 'gallery-dl' ? 4 : 0 }}>
                      <div className="task-folder-picker-group">
                        <FolderOpen size={14} className="text-sec" style={{ flexShrink: 0 }} />
                        <span className="task-folder-path" title={batchDownloadPath || t('saveFolderDefault', language)}>
                          {batchDownloadPath || t('saveFolderDefault', language)}
                        </span>
                        <button
                          type="button"
                          className="batch-tool-btn"
                          onClick={async () => {
                            const f = await window.api.selectFolder?.()
                            if (f) setBatchDownloadPath(f)
                          }}
                        >
                          <span>{t('btnChangeFolder', language)}</span>
                        </button>
                        {batchDownloadPath && (
                          <button
                            type="button"
                            className="batch-tool-btn"
                            title={t('btnResetFolder', language)}
                            onClick={() => setBatchDownloadPath('')}
                          >
                            <RotateCcw size={12} />
                          </button>
                        )}
                      </div>

                      {engine !== 'gallery-dl' && batchMediaType === 'video' && batchSubtitles !== 'none' && (
                        <label className="inline-checkbox-label">
                          <input
                            type="checkbox"
                            checked={batchAutoSubs}
                            onChange={(e) => setBatchAutoSubs(e.target.checked)}
                          />
                          <span>{t('optAutoSubs', language)}</span>
                        </label>
                      )}
                    </div>

                    {/* Batch Action Row */}
                    <div className="batch-submit-row">
                      <button
                        type="button"
                        className="btn btn-primary batch-download-btn"
                        onClick={handleStartBatchDownload}
                        disabled={validUrls.length === 0 || batchSubmitting}
                      >
                        {batchSubmitting ? (
                          <>
                            <Loader2 size={16} className="spin" />
                            <span>{t('batchAddingTasks', language)}</span>
                          </>
                        ) : (
                          <>
                            <Download size={16} />
                            <span>{t('batchDownloadBtn', language, { count: validUrls.length })}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Supported services tags */}
          <div className="add-supported-row">
            <span className="add-supported-label">{t('supportedLabel', language)}</span>
            <div className="add-tags">
              {SUPPORTED_SITES.map((site) => (
                <span key={site} className="add-site-tag">
                  {site}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── STAGE 3: RICH VIDEO & PLAYLIST CONFIGURATION ─────────────── */}
      {info && (
        <div className="add-config-stage">
          <ConfigCard
            info={info}
            onAdd={handleAdd}
            onCancel={handleCancel}
          />
        </div>
      )}
    </div>
  )
}
