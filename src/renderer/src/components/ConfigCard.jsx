import { useState, useMemo, useEffect } from 'react'
import {
  Clock,
  User,
  Download,
  ArrowLeft,
  Video,
  Music,
  Eye,
  ThumbsUp,
  Calendar,
  Layers,
  HardDrive,
  Film,
  Tag,
  ListVideo,
  CheckSquare,
  Square,
  Check,
  Scissors,
  FileText,
  Disc,
  Image,
  BookOpen,
  Archive,
  Sparkles,
  Package,
  FolderOpen,
  ShieldOff,
  RotateCcw
} from 'lucide-react'
import CustomSelect from './CustomSelect'
import useStore from '../store/useStore'
import { t } from '../utils/i18n'

function formatViews(n, lang = 'ru') {
  if (!n) return null
  const word = t('viewsWord', lang)
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')}M ${word}`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.0', '')}K ${word}`
  return `${n} ${word}`
}

function formatLikes(n) {
  if (!n) return null
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.0', '')}K`
  return `${n}`
}

function formatBytes(bytes) {
  if (!bytes) return null
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `~${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`
}

function fmtDuration(sec) {
  if (!sec) return ''
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`
}

export default function ConfigCard({ info, onAdd, onCancel }) {
  const language = useStore((s) => s.language)
  const [format, setFormat] = useState('video')
  const [quality, setQuality] = useState(info.videoQualities?.[0]?.value || 'best')
  const [videoCodec, setVideoCodec] = useState('default')
  const [audioBitrate, setAudioBitrate] = useState('320k')
  const [subtitles, setSubtitles] = useState('none')
  const [autoSubs, setAutoSubs] = useState(false)
  const [sponsorBlock, setSponsorBlock] = useState('none')
  const [videoContainer, setVideoContainer] = useState('mp4')
  const [audioFormat, setAudioFormat] = useState('mp3')
  const [customDownloadPath, setCustomDownloadPath] = useState('')
  const [isTrimming, setIsTrimming] = useState(false)
  const [forceKeyframes, setForceKeyframes] = useState(false)
  const [trimStart, setTrimStart] = useState('00:00')
  const [trimEnd, setTrimEnd] = useState(info.duration ? fmtDuration(info.duration) : '')
  const isPlaylist = Boolean(info.isPlaylist)
  const isGallery = Boolean(info.isGallery || info.engine === 'gallery-dl')

  useEffect(() => {
    window.api.getSettings?.().then((s) => {
      if (!s) return
      if (s.sponsorBlock) setSponsorBlock(s.sponsorBlock)
      if (s.embedAutoSubs) setAutoSubs(Boolean(s.embedAutoSubs))
      if (s.embedSubs && s.embedSubs !== 'none') setSubtitles(s.embedSubs)
      if (s.preferredVideoFormat) setVideoContainer(s.preferredVideoFormat)
      if (s.preferredAudioFormat) setAudioFormat(s.preferredAudioFormat)
    }).catch(() => {})
  }, [])

  // Gallery-specific configuration states
  const [gallerySaveFmt, setGallerySaveFmt] = useState('folder') // 'folder' | 'cbz' | 'zip'
  const [ugoiraFmt, setUgoiraFmt] = useState('mp4')
  const [galleryRange, setGalleryRange] = useState('')
  const [galleryFilter, setGalleryFilter] = useState('all')
  const [writeTags, setWriteTags] = useState(false)
  const [writeDesc, setWriteDesc] = useState(false)
  const [writeMeta, setWriteMeta] = useState(false)
  const [useArchive, setUseArchive] = useState(true)

  // Playlist item selections (array of 1-based indices)
  const allEntries = useMemo(() => info.entries || [], [info.entries])
  const [selectedIndices, setSelectedIndices] = useState(() =>
    allEntries.map((e) => e.index)
  )
  const [showPlaylistEntries, setShowPlaylistEntries] = useState(isPlaylist)

  const toggleSelectAll = () => {
    if (selectedIndices.length === allEntries.length) {
      setSelectedIndices([])
    } else {
      setSelectedIndices(allEntries.map((e) => e.index))
    }
  }

  const toggleIndex = (idx) => {
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b)
    )
  }

  const formatOptions = [
    { value: 'video', label: isPlaylist ? t('optVideoPlaylist', language) : t('optVideoSingle', language) },
    ...(info.hasAudio ? [{ value: 'audio', label: isPlaylist ? t('optAudioPlaylist', language) : t('optAudioSingle', language) }] : [])
  ]

  const qualityOptions = useMemo(() => {
    const list = [{ value: 'best', label: t('qualityBest', language) }]
    const seen = new Set(['best'])

    for (const q of info.videoQualities || []) {
      if (!seen.has(q.value)) {
        seen.add(q.value)
        list.push({
          value: q.value,
          label: q.label || `${q.value}p`
        })
      }
    }
    return list
  }, [info.videoQualities, language])

  const codecOptions = [
    { value: 'default', label: t('codecAuto', language) },
    { value: 'h264', label: t('codecH264', language) },
    { value: 'av1', label: t('codecAV1', language) }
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

  const sponsorBlockOptions = [
    { value: 'none', label: t('sbNone', language) },
    { value: 'sponsor', label: t('sbSponsor', language) },
    { value: 'all', label: t('sbAll', language) }
  ]

  const galleryFormatOptions = [
    { value: 'folder', label: t('galleryFmtFolder', language) },
    { value: 'cbz', label: t('galleryFmtCbz', language) },
    { value: 'zip', label: t('galleryFmtZip', language) }
  ]

  const ugoiraOptions = [
    { value: 'mp4', label: t('ugoiraMp4', language) },
    { value: 'webm', label: t('ugoiraWebm', language) },
    { value: 'gif', label: t('ugoiraGif', language) },
    { value: 'zip', label: t('ugoiraZip', language) }
  ]

  const galleryFilterOptions = [
    { value: 'all', label: t('filterAll', language) },
    { value: 'images', label: t('filterImagesOnly', language) },
    { value: 'videos', label: t('filterVideosOnly', language) },
    { value: 'landscape', label: t('filterLandscape', language) }
  ]

  const viewCountStr = formatViews(info.viewCount, language)
  const likeCountStr = formatLikes(info.likeCount)
  const sizeStr = formatBytes(info.filesizeApprox)

  const handleDownloadClick = () => {
    if (isGallery) {
      let filterExpr = undefined
      if (galleryFilter === 'images') filterExpr = 'extension in ("jpg", "png", "gif", "webp", "avif")'
      else if (galleryFilter === 'videos') filterExpr = 'extension in ("mp4", "webm", "mkv", "mov")'
      else if (galleryFilter === 'landscape') filterExpr = 'width >= 1920 and width > height'

      return onAdd({
        engine: 'gallery-dl',
        packArchive: gallerySaveFmt !== 'folder' ? gallerySaveFmt : undefined,
        ugoiraFormat: ugoiraFmt,
        range: galleryRange.trim() || undefined,
        filter: filterExpr,
        writeTags,
        writeDescription: writeDesc,
        writeMetadata: writeMeta,
        useArchive,
        downloadPath: customDownloadPath.trim() || undefined,
        galleryCount: info.galleryCount || info.previewItems?.length
      })
    }

    let timeRange = null
    if (isTrimming && trimStart.trim() && trimEnd.trim()) {
      timeRange = `*${trimStart.trim()}-${trimEnd.trim()}`
    }

    const baseConfig = {
      format,
      quality,
      videoContainer: format === 'video' ? videoContainer : undefined,
      audioFormat: format === 'audio' ? audioFormat : undefined,
      videoCodec: format === 'video' ? videoCodec : undefined,
      audioBitrate: format === 'audio' ? audioBitrate : undefined,
      subtitles: subtitles !== 'none' ? subtitles : undefined,
      autoSubs: subtitles !== 'none' ? autoSubs : undefined,
      sponsorBlock: format === 'video' && sponsorBlock !== 'none' ? sponsorBlock : undefined,
      downloadPath: customDownloadPath.trim() || undefined,
      timeRange,
      forceKeyframes: timeRange ? forceKeyframes : undefined
    }

    if (isPlaylist) {
      const itemsParam =
        selectedIndices.length === allEntries.length || selectedIndices.length === 0
          ? null
          : selectedIndices.join(',')

      const selectedSet = new Set(selectedIndices.map(Number))
      const chosen = (allEntries && allEntries.length > 0)
        ? allEntries.filter((e) => selectedSet.size === 0 || selectedSet.has(Number(e.index)))
        : []

      const entries = chosen.map((e) => ({
        index: e.index,
        id: e.id,
        title: e.title,
        duration: e.duration,
        uploader: e.uploader,
        url: e.url || (e.id ? `https://www.youtube.com/watch?v=${e.id}` : null),
        status: 'pending',
        progress: 0,
        filePath: null
      }))

      onAdd({
        ...baseConfig,
        isPlaylist: true,
        playlistItems: itemsParam,
        entries
      })
    } else {
      onAdd({
        ...baseConfig,
        isPlaylist: false
      })
    }
  }

  return (
    <div className="config-card-seamless">
      {/* ── TOP HEADER / NAVIGATION ─────────────────────────── */}
      <div className="config-nav-header">
        <button
          type="button"
          className="config-back-btn"
          onClick={onCancel}
          title={t('tipChangeUrl', language)}
        >
          <ArrowLeft size={15} />
          <span>{t('changeUrl', language)}</span>
        </button>

        <div className="config-header-badges">
          {(info.platform || info.category) && (
            <span className="config-platform-pill">
              {info.category ? info.category.toUpperCase() : info.platform}
            </span>
          )}
          <span className="config-status-badge">
            {isGallery ? <Image size={13} /> : (isPlaylist ? <ListVideo size={13} /> : <Film size={13} />)}
            <span>
              {isGallery
                ? (info.isManga ? t('mangaBadge', language) : t('galleryBadge', language))
                : (isPlaylist
                  ? t('playlistBadgeCount', language, { count: info.playlistCount })
                  : t('readyToDownload', language))}
            </span>
          </span>
        </div>
      </div>

      {/* ── MAIN MEDIA SHOWCASE ─────────────────────────────── */}
      <div className="config-media-box">
        {/* Left: 16:9 Thumbnail with Overlay */}
        <div className="config-thumb-container">
          <div className="config-thumb-wrap">
            {info.thumbnail ? (
              <img src={info.thumbnail} alt="" className="config-video-thumb" />
            ) : (
              <div className="config-thumb-placeholder">{t('noThumbnail', language)}</div>
            )}
            {info.duration ? (
              <div className="config-duration-badge">
                <Clock size={11} />
                <span>{fmtDuration(info.duration)}</span>
              </div>
            ) : null}
            {isPlaylist && (
              <div className="config-playlist-overlay">
                <Layers size={13} />
                <span>{t('videosCount', language, { count: info.playlistCount })}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Comprehensive Info Block */}
        <div className="config-info-content">
          <h1 className="config-title-text" title={info.title}>
            {info.title || (isPlaylist ? t('playlistDefaultTitle', language) : t('videoDefaultTitle', language))}
          </h1>

          {/* Author / Channel */}
          {info.uploader && (
            <div className="config-author-row">
              <div className="config-author-chip">
                <User size={13} className="text-sec" />
                <span className="config-author-name">{info.uploader}</span>
              </div>
            </div>
          )}

          {/* Metadata Chips Grid */}
          <div className="config-meta-grid">
            {viewCountStr && (
              <div className="config-meta-item" title={t('viewsTooltip', language)}>
                <Eye size={13} />
                <span>{viewCountStr}</span>
              </div>
            )}
            {likeCountStr && (
              <div className="config-meta-item" title={t('likesTooltip', language)}>
                <ThumbsUp size={13} />
                <span>{t('likesCount', language, { count: likeCountStr })}</span>
              </div>
            )}
            {info.uploadDate && (
              <div className="config-meta-item" title={t('uploadDateTooltip', language)}>
                <Calendar size={13} />
                <span>{info.uploadDate}</span>
              </div>
            )}
            {info.fps && (
              <div className="config-meta-item" title={t('fpsTooltip', language)}>
                <Film size={13} />
                <span>{info.fps} FPS</span>
              </div>
            )}
            {sizeStr && (
              <div className="config-meta-item" title={t('filesizeTooltip', language)}>
                <HardDrive size={13} />
                <span>{sizeStr}</span>
              </div>
            )}
          </div>

          {/* Tags */}
          {info.tags && info.tags.length > 0 && (
            <div className="config-tags-list">
              <Tag size={12} className="text-sec" />
              {info.tags.map((tItem, i) => (
                <span key={i} className="config-mini-tag">
                  #{tItem}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── PLAYLIST TRACKLIST & SELECTION (IF PLAYLIST) ─────── */}
      {isPlaylist && allEntries.length > 0 && (
        <div className="config-playlist-section">
          <div className="config-playlist-header-row">
            <button
              type="button"
              className="config-playlist-toggle"
              onClick={() => setShowPlaylistEntries(!showPlaylistEntries)}
            >
              <ListVideo size={14} />
              <span>
                {showPlaylistEntries ? t('hidePlaylistList', language) : t('showPlaylistList', language)}
              </span>
              <span className="config-playlist-count-pill">
                {t('selectedPlaylistCount', language, { selected: selectedIndices.length, total: allEntries.length })}
              </span>
            </button>

            <button
              type="button"
              className="config-playlist-select-all-btn"
              onClick={toggleSelectAll}
            >
              {selectedIndices.length === allEntries.length ? (
                <>
                  <CheckSquare size={13} />
                  <span>{t('unselectAll', language)}</span>
                </>
              ) : (
                <>
                  <Square size={13} />
                  <span>{t('selectAll', language)}</span>
                </>
              )}
            </button>
          </div>

          {showPlaylistEntries && (
            <div className="config-playlist-list">
              {allEntries.map((item) => {
                const isSelected = selectedIndices.includes(item.index)
                return (
                  <div
                    key={item.index}
                    className={`config-playlist-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => toggleIndex(item.index)}
                  >
                    <div className="config-playlist-check-box">
                      {isSelected && <Check size={11} />}
                    </div>
                    <span className="config-playlist-num">{item.index}.</span>
                    <span className="config-playlist-title" title={item.title}>
                      {item.title}
                    </span>
                    {item.duration ? (
                      <span className="config-playlist-dur">{fmtDuration(item.duration)}</span>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── GALLERY PREVIEW GRID (IF GALLERY-DL) ───────────── */}
      {isGallery && info.previewItems && info.previewItems.length > 0 && (
        <div className="gallery-preview-container" style={{ margin: '0 20px 16px' }}>
          <div className="gallery-preview-header">
            <span className="gallery-preview-count">
              <Image size={15} />
              <span>{info.previewItems.length} {t('galleryItemsCount', language)}</span>
            </span>
            {info.hasUgoira && (
              <span className="badge-ver success" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Sparkles size={11} /> Ugoira
              </span>
            )}
          </div>
          <div className="gallery-preview-grid">
            {info.previewItems.map((item, idx) => (
              <div key={idx} className="gallery-preview-thumb-wrap">
                <img src={item.thumbnail || item.url} alt="" loading="lazy" />
                <span className="gallery-preview-badge">
                  {item.width && item.height ? `${item.width}×${item.height}` : (item.extension || 'img').toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TIME TRIMMING SECTION (SINGLE VIDEO ONLY) ────────── */}
      {!isPlaylist && !isGallery && (
        <div className="config-trim-section" style={{ margin: '0 20px 14px', padding: '10px 14px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={isTrimming}
                onChange={(e) => setIsTrimming(e.target.checked)}
                style={{ cursor: 'pointer', accentColor: '#ffffff' }}
              />
              <Scissors size={14} className="text-sec" />
              <span>{t('trimSectionTitle', language)}</span>
            </label>
            {isTrimming && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t('trimFrom', language)}:</span>
                  <input
                    type="text"
                    value={trimStart}
                    onChange={(e) => setTrimStart(e.target.value)}
                    placeholder="00:00"
                    className="input input-sm font-mono"
                    style={{ width: 76, textAlign: 'center', padding: '4px 6px', fontSize: 12 }}
                  />
                </div>
                <span style={{ color: 'var(--text-secondary)' }}>—</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t('trimTo', language)}:</span>
                  <input
                    type="text"
                    value={trimEnd}
                    onChange={(e) => setTrimEnd(e.target.value)}
                    placeholder={fmtDuration(info.duration) || "00:00"}
                    className="input input-sm font-mono"
                    style={{ width: 76, textAlign: 'center', padding: '4px 6px', fontSize: 12 }}
                  />
                </div>
                <label className="inline-checkbox-label" style={{ marginLeft: 8 }}>
                  <input
                    type="checkbox"
                    checked={forceKeyframes}
                    onChange={(e) => setForceKeyframes(e.target.checked)}
                  />
                  <span>{t('optForceKeyframes', language)}</span>
                </label>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CONFIGURATION & ACTION BAR ──────────────────────── */}
      <div className="config-action-strip">
        {isGallery ? (
          /* ── GALLERY CONTROLS ──────────────────────────────── */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
            <div className="config-selects-row" style={{ flexWrap: 'wrap' }}>
              <div className="config-select-col">
                <label className="config-field-label">{t('gallerySaveFormat', language)}</label>
                <CustomSelect
                  value={gallerySaveFmt}
                  onChange={setGallerySaveFmt}
                  options={galleryFormatOptions}
                  icon={Package}
                />
              </div>

              {(info.hasUgoira || info.category === 'pixiv') && (
                <div className="config-select-col">
                  <label className="config-field-label">{t('ugoiraTitle', language)}</label>
                  <CustomSelect
                    value={ugoiraFmt}
                    onChange={setUgoiraFmt}
                    options={ugoiraOptions}
                    icon={Sparkles}
                  />
                </div>
              )}

              <div className="config-select-col">
                <label className="config-field-label">{t('galleryFilter', language)}</label>
                <CustomSelect
                  value={galleryFilter}
                  onChange={setGalleryFilter}
                  options={galleryFilterOptions}
                  icon={Film}
                />
              </div>

              <div className="config-select-col" style={{ minWidth: 160 }}>
                <label className="config-field-label">{t('galleryRange', language)}</label>
                <input
                  type="text"
                  className="input input-sm font-mono"
                  placeholder={t('galleryRangePlaceholder', language)}
                  value={galleryRange}
                  onChange={(e) => setGalleryRange(e.target.value)}
                  style={{ height: 38 }}
                />
              </div>
            </div>

            {/* Checkboxes Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', padding: '0 4px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontSize: 12.5, color: 'var(--text-sec)' }}>
                <input
                  type="checkbox"
                  checked={writeTags}
                  onChange={(e) => setWriteTags(e.target.checked)}
                />
                <span>{t('optWriteTags', language)}</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontSize: 12.5, color: 'var(--text-sec)' }}>
                <input
                  type="checkbox"
                  checked={writeDesc}
                  onChange={(e) => setWriteDesc(e.target.checked)}
                />
                <span>{t('optWriteDesc', language)}</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontSize: 12.5, color: 'var(--text-sec)' }}>
                <input
                  type="checkbox"
                  checked={writeMeta}
                  onChange={(e) => setWriteMeta(e.target.checked)}
                />
                <span>{t('optWriteJson', language)}</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontSize: 12.5, color: 'var(--text-sec)' }}>
                <input
                  type="checkbox"
                  checked={useArchive}
                  onChange={(e) => setUseArchive(e.target.checked)}
                />
                <span>{t('optUseArchive', language)}</span>
              </label>
            </div>

            {/* Per-task Save Folder Override */}
            <div className="task-folder-override-row">
              <div className="task-folder-picker-group">
                <FolderOpen size={14} className="text-sec" style={{ flexShrink: 0 }} />
                <span className="task-folder-path" title={customDownloadPath || t('saveFolderDefault', language)}>
                  {customDownloadPath || t('saveFolderDefault', language)}
                </span>
                <button
                  type="button"
                  className="batch-tool-btn"
                  onClick={async () => {
                    const f = await window.api.selectFolder?.()
                    if (f) setCustomDownloadPath(f)
                  }}
                >
                  <span>{t('btnChangeFolder', language)}</span>
                </button>
                {customDownloadPath && (
                  <button
                    type="button"
                    className="batch-tool-btn"
                    title={t('btnResetFolder', language)}
                    onClick={() => setCustomDownloadPath('')}
                  >
                    <RotateCcw size={12} />
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary config-main-download-btn"
              onClick={handleDownloadClick}
              style={{ alignSelf: 'flex-start', marginTop: 4 }}
            >
              <Download size={18} />
              <span>{t('btnDownloadGallery', language)}</span>
            </button>
          </div>
        ) : (
          /* ── VIDEO / AUDIO CONTROLS ────────────────────────── */
          <>
            <div className="config-selects-row" style={{ flexWrap: 'wrap' }}>
              <div className="config-select-col">
                <label className="config-field-label">{t('fieldFormat', language)}</label>
                <CustomSelect
                  value={format}
                  onChange={setFormat}
                  options={formatOptions}
                  icon={format === 'video' ? Video : Music}
                />
              </div>

              {format === 'video' && (
                <div className="config-select-col">
                  <label className="config-field-label">{t('fieldQuality', language)}</label>
                  <CustomSelect
                    value={quality}
                    onChange={setQuality}
                    options={qualityOptions}
                  />
                </div>
              )}

              {format === 'video' && (
                <div className="config-select-col">
                  <label className="config-field-label">{t('fieldVideoCodec', language)}</label>
                  <CustomSelect
                    value={videoCodec}
                    onChange={setVideoCodec}
                    options={codecOptions}
                    icon={Film}
                  />
                </div>
              )}

              {format === 'audio' && (
                <div className="config-select-col">
                  <label className="config-field-label">{t('fieldAudioBitrate', language)}</label>
                  <CustomSelect
                    value={audioBitrate}
                    onChange={setAudioBitrate}
                    options={bitrateOptions}
                    icon={Disc}
                  />
                </div>
              )}

              {format === 'video' && (
                <div className="config-select-col">
                  <label className="config-field-label">{t('fieldSubtitles', language)}</label>
                  <CustomSelect
                    value={subtitles}
                    onChange={setSubtitles}
                    options={subtitleOptions}
                    icon={FileText}
                  />
                </div>
              )}

              {format === 'video' && (
                <div className="config-select-col">
                  <label className="config-field-label">{t('fieldSponsorBlock', language)}</label>
                  <CustomSelect
                    value={sponsorBlock}
                    onChange={setSponsorBlock}
                    options={sponsorBlockOptions}
                    icon={ShieldOff}
                  />
                </div>
              )}
            </div>

            {/* Per-task folder & Auto-subtitles row */}
            <div className="task-folder-override-row" style={{ width: '100%' }}>
              <div className="task-folder-picker-group">
                <FolderOpen size={14} className="text-sec" style={{ flexShrink: 0 }} />
                <span className="task-folder-path" title={customDownloadPath || t('saveFolderDefault', language)}>
                  {customDownloadPath || t('saveFolderDefault', language)}
                </span>
                <button
                  type="button"
                  className="batch-tool-btn"
                  onClick={async () => {
                    const f = await window.api.selectFolder?.()
                    if (f) setCustomDownloadPath(f)
                  }}
                >
                  <span>{t('btnChangeFolder', language)}</span>
                </button>
                {customDownloadPath && (
                  <button
                    type="button"
                    className="batch-tool-btn"
                    title={t('btnResetFolder', language)}
                    onClick={() => setCustomDownloadPath('')}
                  >
                    <RotateCcw size={12} />
                  </button>
                )}
              </div>

              {format === 'video' && subtitles !== 'none' && (
                <label className="inline-checkbox-label">
                  <input
                    type="checkbox"
                    checked={autoSubs}
                    onChange={(e) => setAutoSubs(e.target.checked)}
                  />
                  <span>{t('optAutoSubs', language)}</span>
                </label>
              )}
            </div>

            <button
              type="button"
              className="btn btn-primary config-main-download-btn"
              onClick={handleDownloadClick}
              disabled={isPlaylist && selectedIndices.length === 0}
            >
              <Download size={18} />
              <span>
                {isPlaylist
                  ? selectedIndices.length === allEntries.length
                    ? t('btnDownloadAllPlaylist', language, { count: allEntries.length })
                    : t('btnDownloadSelectedPlaylist', language, { selected: selectedIndices.length, total: allEntries.length })
                  : format === 'video'
                    ? t('btnDownloadVideo', language)
                    : t('btnDownloadAudio', language)}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  )
}
