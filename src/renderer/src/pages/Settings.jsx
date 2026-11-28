import { useState, useEffect, useMemo } from 'react'
import {
  Save,
  FolderOpen,
  Globe,
  Sliders,
  Download,
  Film,
  Key,
  Cpu,
  Info,
  Music,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ExternalLink,
  Layers,
  FileCode,
  RefreshCw,
  Package,
  Puzzle,
  AlertTriangle,
  Lock,
  User,
  ShieldCheck,
  LogOut,
  Image as ImageIcon,
  Folder,
  FolderPlus,
  FileText,
  Edit3,
  X
} from 'lucide-react'
import CustomSelect from '../components/CustomSelect'
import logoSvg from '../assets/logo.svg'
import useStore from '../store/useStore'
import { t } from '../utils/i18n'

const TAGS = [
  { v: '%(title)s',          k: 'tagTitle' },
  { v: '%(uploader)s',       k: 'tagUploader' },
  { v: '%(upload_date)s',    k: 'tagDate' },
  { v: '%(id)s',             k: 'tagId' },
  { v: '%(ext)s',            k: 'tagExt' },
  { v: '%(resolution)s',     k: 'tagRes' },
  { v: '%(playlist_title)s', k: 'tagPlaylist' },
  { v: '%(playlist_index)s', k: 'tagIndex' }
]

const GALLERY_TAGS = [
  { v: '{author}',       k: 'tagAuthorDesc' },
  { v: '{channel}',      k: 'tagChannelDesc' },
  { v: '{category}',     k: 'tagCategoryDesc' },
  { v: '{subcategory}',  k: 'tagSubcategoryDesc' },
  { v: '{title}',        k: 'tagGalleryTitleDesc' }
]

const GALLERY_FOLDER_PRESETS = [
  { id: 'service_author', tpl: '{category}/{author}', labelKey: 'folderPresetServiceAuthor', descKey: 'folderPresetServiceAuthorDesc', icon: Folder },
  { id: 'author', tpl: '{author}', labelKey: 'folderPresetAuthor', descKey: 'folderPresetAuthorDesc', icon: User },
  { id: 'service_author_title', tpl: '{category}/{author}/{title}', labelKey: 'folderPresetServiceAuthorTitle', descKey: 'folderPresetServiceAuthorTitleDesc', icon: FolderPlus },
  { id: 'subcategory', tpl: '{category}/{subcategory}', labelKey: 'folderPresetSubcategory', descKey: 'folderPresetSubcategoryDesc', icon: Layers },
  { id: 'flat', tpl: '.', labelKey: 'folderPresetFlat', descKey: 'folderPresetFlatDesc', icon: FileText },
  { id: 'custom', tpl: '', labelKey: 'folderPresetCustom', descKey: 'folderPresetCustomDesc', icon: Edit3 }
]

const VIDEO_FOLDER_PRESETS = [
  { id: 'flat', labelKey: 'videoFolderFlat', icon: FileText },
  { id: 'channel', labelKey: 'videoFolderChannel', icon: User },
  { id: 'service_channel', labelKey: 'videoFolderServiceChannel', icon: Folder }
]

const SPEED_PRESETS = [
  { label: 'No Limit', val: '' },
  { label: '1 MB/s',   val: '1M' },
  { label: '2 MB/s',   val: '2M' },
  { label: '5 MB/s',   val: '5M' },
  { label: '10 MB/s',  val: '10M' },
  { label: '20 MB/s',  val: '20M' }
]

function ToggleSwitch({ checked, onChange, title, desc }) {
  return (
    <div className="settings-toggle-row" onClick={() => onChange(!checked)}>
      <div className="toggle-text-wrap">
        <span className="toggle-title">{title}</span>
        {desc && <span className="toggle-desc">{desc}</span>}
      </div>
      <div className={`switch-toggle ${checked ? 'active' : ''}`}>
        <div className="switch-knob" />
      </div>
    </div>
  )
}

export default function SettingsPage() {
  const lang = useStore((s) => s.language)
  const setLanguage = useStore((s) => s.setLanguage)
  const clearCompletedTasks = useStore((s) => s.clearCompletedTasks)

  const [activeTab, setActiveTab] = useState('general') // 'general' | 'downloads' | 'formats' | 'cookies' | 'engine' | 'developer' | 'about'
  const [cfg, setCfg] = useState({
    downloadPath: '',
    language: lang || 'en',
    concurrency: 3,
    limitRate: '',
    proxy: '',
    cookiesFromBrowser: '',
    cookiesFilePath: '',
    nameTemplate: '%(title)s.%(ext)s',
    autoUpdate: true,
    embedThumbnail: true,
    addMetadata: true,
    preferredVideoFormat: 'mp4',
    preferredAudioFormat: 'mp3',
    embedSubs: 'none',
    embedAutoSubs: false,
    sponsorBlock: 'none',
    notifyOnComplete: true,
    soundOnComplete: false,
    autoOpenFolder: false,
    clipboardMonitor: false,
    retries: 3,
    socketTimeout: 30,
    customUserAgent: '',
    extraArgs: '',
    customYtDlpPath: '',
    customFfmpegPath: '',
    customGalleryDlPath: '',
    videoFolderStructure: 'flat',
    galleryFolderPreset: 'service_author',
    galleryDirTemplate: '{category}/{author}',
    galleryFileTemplate: '{category}_{id}_{num}.{extension}',
    galleryUseArchive: true,
    galleryUgoiraFormat: 'mp4',
    galleryWriteMetadata: false,
    galleryWriteTags: false,
    galleryZipArchive: false,
    galleryExtraArgs: ''
  })
  const [saved, setSaved] = useState(false)
  
  // Binary info state
  const [binInfo, setBinInfo] = useState(null)
  const [isUpdatingYtDlp, setIsUpdatingYtDlp] = useState(false)
  const [isDownloadingFfmpeg, setIsDownloadingFfmpeg] = useState(false)
  const [isUpdatingGalleryDl, setIsUpdatingGalleryDl] = useState(false)
  const [updateStatusMsg, setUpdateStatusMsg] = useState(null)
  const [devResetSuccess, setDevResetSuccess] = useState(false)

  // Accounts & Auth state
  const [accounts, setAccounts] = useState([])
  const [loadingAccounts, setLoadingAccounts] = useState(false)
  const [credModal, setCredModal] = useState(null)
  const [credForm, setCredForm] = useState({})
  const [browserAuthModal, setBrowserAuthModal] = useState(null)
  const [selectedAuthBrowser, setSelectedAuthBrowser] = useState('firefox')
  const [browserAuthError, setBrowserAuthError] = useState(null)

  // App version & OTA Updater state
  const [appVersion, setAppVersion] = useState('')
  const [updaterState, setUpdaterState] = useState({
    status: 'idle',
    currentVersion: '',
    latestVersion: null,
    updateInfo: null,
    progress: null,
    error: null
  })

  const handleTestSetup = () => {
    useStore.getState().setIsSetupActive(true)
  }

  const handleResetFirstRun = async () => {
    try {
      await window.api.resetFirstRun?.()
      setDevResetSuccess(true)
      setTimeout(() => setDevResetSuccess(false), 3500)
    } catch (e) {
      console.error('Failed to reset firstRun:', e)
    }
  }

  const handleToggleDevTools = async () => {
    try {
      await window.api.toggleDevTools?.()
    } catch (e) {
      console.error('Failed to toggle DevTools:', e)
    }
  }

  // Load settings, binaries info & updater status
  useEffect(() => {
    window.api.getSettings?.().then((loaded) => {
      if (loaded) {
        setCfg(loaded)
        if (loaded.language && loaded.language !== lang) {
          setLanguage(loaded.language)
        }
      }
    })
    loadBinInfo()
    loadAccounts()

    window.api.getVersion?.().then((v) => {
      if (v) setAppVersion(v)
    }).catch(() => {})

    window.api.getAppUpdateState?.().then((st) => {
      if (st) setUpdaterState(st)
    })

    const unsubUpdater = window.api.onAppUpdateStatus?.((state) => {
      if (state) setUpdaterState(state)
    })

    return () => {
      unsubUpdater?.()
    }
  }, [])

  const loadBinInfo = async (forceRefresh = false) => {
    try {
      const info = await window.api.getBinaryInfo?.(forceRefresh)
      if (info) setBinInfo(info)
    } catch {
      // ignore
    }
  }

  const set = (k, v) => {
    setCfg((c) => ({ ...c, [k]: v }))
    setSaved(false)
  }

  const handleLanguageChange = (newLang) => {
    set('language', newLang)
    setLanguage(newLang)
    // Immediately persist language so navigating pages retains it
    if (cfg) {
      window.api.saveSettings({ ...cfg, language: newLang })
    }
  }

  const save = async () => {
    if (!cfg) return
    await window.api.saveSettings(cfg)
    setSaved(true)
    setTimeout(() => setSaved(false), 2200)
  }

  const pickDownloadFolder = async () => {
    const f = await window.api.selectFolder()
    if (f) set('downloadPath', f)
  }

  const openDownloadFolder = () => {
    if (cfg?.downloadPath) {
      window.api.openFolder?.(cfg.downloadPath)
    }
  }

  const pickCookiesFile = async () => {
    const f = await window.api.selectFile?.([
      { name: 'Text / Cookies File', extensions: ['txt'] },
      { name: 'All Files', extensions: ['*'] }
    ])
    if (f) set('cookiesFilePath', f)
  }

  const pickCustomYtDlp = async () => {
    const f = await window.api.selectFile?.([
      { name: 'Executable', extensions: ['exe'] },
      { name: 'All Files', extensions: ['*'] }
    ])
    if (f) set('customYtDlpPath', f)
  }

  const pickCustomFfmpeg = async () => {
    const f = await window.api.selectFile?.([
      { name: 'Executable', extensions: ['exe'] },
      { name: 'All Files', extensions: ['*'] }
    ])
    if (f) set('customFfmpegPath', f)
  }

  const handleUpdateYtDlp = async () => {
    setIsUpdatingYtDlp(true)
    setUpdateStatusMsg(null)
    try {
      const res = await window.api.updateYtDlp?.()
      if (res && res.success) {
        setUpdateStatusMsg({ type: 'success', text: res.message || 'yt-dlp успешно обновлен' })
        loadBinInfo()
      } else {
        setUpdateStatusMsg({ type: 'error', text: res?.error || 'Ошибка при обновлении yt-dlp' })
      }
    } catch (e) {
      setUpdateStatusMsg({ type: 'error', text: e.message })
    } finally {
      setIsUpdatingYtDlp(false)
    }
  }

  const handleDownloadFfmpeg = async () => {
    setIsDownloadingFfmpeg(true)
    setUpdateStatusMsg(null)
    try {
      const res = await window.api.downloadFfmpeg?.()
      if (res && res.success) {
        setUpdateStatusMsg({ type: 'success', text: res.message || 'FFmpeg успешно установлен' })
        loadBinInfo(true)
      } else {
        setUpdateStatusMsg({ type: 'error', text: res?.error || 'Ошибка при загрузке FFmpeg' })
      }
    } catch (e) {
      setUpdateStatusMsg({ type: 'error', text: e.message })
    } finally {
      setIsDownloadingFfmpeg(false)
    }
  }

  const loadAccounts = async () => {
    try {
      setLoadingAccounts(true)
      const list = await window.api.getAccounts?.()
      if (list) setAccounts(list)
    } catch (e) {
      console.error('Failed to load accounts:', e)
    } finally {
      setLoadingAccounts(false)
    }
  }

  const handleLoginBrowser = async (acc) => {
    setBrowserAuthError(null)
    setSelectedAuthBrowser(cfg?.cookiesFromBrowser || 'firefox')
    setBrowserAuthModal(acc)
    try {
      await window.api.openAccountLogin?.(acc.id)
    } catch (e) {
      console.error('External browser open error:', e)
    }
  }

  const handleConnectBrowserSession = async () => {
    if (!browserAuthModal || !selectedAuthBrowser) return
    setBrowserAuthError(null)
    const res = await window.api.connectAccountBrowser?.(browserAuthModal.id, selectedAuthBrowser)
    if (res?.success) {
      setBrowserAuthModal(null)
      await loadAccounts()
    } else {
      setBrowserAuthError(res?.error || 'Error')
    }
  }

  const handleImportAccountCookieFile = async () => {
    if (!browserAuthModal) return
    setBrowserAuthError(null)
    const filePath = await window.api.selectFile?.([{ name: 'Netscape Cookies', extensions: ['txt'] }])
    if (!filePath) return
    const res = await window.api.importAccountCookieFile?.(browserAuthModal.id, filePath)
    if (res?.success) {
      setBrowserAuthModal(null)
      await loadAccounts()
    } else {
      setBrowserAuthError(res?.error || 'Error')
    }
  }

  const handleLoginOAuth = async (serviceId) => {
    try {
      await window.api.loginAccountOAuth?.(serviceId)
      await loadAccounts()
    } catch (e) {
      console.error('OAuth login error:', e)
    }
  }

  const handleLogout = async (serviceId) => {
    try {
      await window.api.logoutAccount?.(serviceId)
      await loadAccounts()
    } catch (e) {
      console.error('Logout error:', e)
    }
  }

  const openCredModal = (account) => {
    const fields = account.credentialFields && account.credentialFields.length > 0
      ? account.credentialFields
      : [
          { key: 'username', label: 'Username / Email', type: 'text' },
          { key: 'password', label: 'Password / API Key', type: 'password' }
        ]
    const initial = {}
    fields.forEach((f) => { initial[f.key] = '' })
    setCredForm(initial)
    setCredModal({
      serviceId: account.id,
      serviceName: account.name,
      fields
    })
  }

  const handleSaveCredentials = async (e) => {
    if (e && e.preventDefault) e.preventDefault()
    if (!credModal) return
    try {
      await window.api.saveAccountCredentials?.(credModal.serviceId, credForm)
      setCredModal(null)
      await loadAccounts()
    } catch (e) {
      console.error('Save credentials error:', e)
    }
  }

  const pickCustomGalleryDl = async () => {
    const f = await window.api.selectFile?.([
      { name: 'Executable', extensions: ['exe', 'bin', ''] },
      { name: 'All Files', extensions: ['*'] }
    ])
    if (f) {
      set('customGalleryDlPath', f)
      await window.api.setCustomGalleryDl?.(f)
      loadBinInfo(true)
    }
  }

  const handleUpdateGalleryDl = async () => {
    setIsUpdatingGalleryDl(true)
    setUpdateStatusMsg(null)
    try {
      const res = await window.api.updateGalleryDl?.()
      if (res && res.success) {
        setUpdateStatusMsg({ type: 'success', text: res.message || 'gallery-dl успешно обновлен' })
        loadBinInfo(true)
      } else {
        setUpdateStatusMsg({ type: 'error', text: res?.error || 'Ошибка при обновлении gallery-dl' })
      }
    } catch (e) {
      setUpdateStatusMsg({ type: 'error', text: e.message })
    } finally {
      setIsUpdatingGalleryDl(false)
    }
  }

  const handleResetSettings = async () => {
    if (window.confirm(t('resetConfirm', lang))) {
      const reset = await window.api.resetSettings()
      if (reset) {
        setCfg(reset)
        if (reset.language) setLanguage(reset.language)
        setSaved(true)
        setTimeout(() => setSaved(false), 2000)
      }
    }
  }

  const handleClearCompleted = () => {
    window.api.clearCompletedDownloads?.()
    clearCompletedTasks()
  }

  const handleCheckAppUpdate = async () => {
    setUpdaterState((prev) => ({ ...prev, status: 'checking', error: null }))
    try {
      const res = await window.api.checkForAppUpdates?.(false)
      if (res && res.status) setUpdaterState(res)
    } catch (e) {
      setUpdaterState((prev) => ({ ...prev, status: 'error', error: e.message }))
    }
  }

  const handleDownloadAppUpdate = async () => {
    try {
      await window.api.downloadAppUpdate?.()
    } catch (e) {
      setUpdaterState((prev) => ({ ...prev, status: 'error', error: e.message }))
    }
  }

  const handleInstallAppUpdate = () => {
    window.api.installAppUpdate?.()
  }

  const handleOpenReleasePage = () => {
    if (updaterState.updateInfo?.htmlUrl) {
      window.api.openExternal(updaterState.updateInfo.htmlUrl)
    } else {
      window.api.openExternal('https://github.com/D1verlin/YT-DLP-Client/releases')
    }
  }

  const insertTag = (tag) => {
    set('nameTemplate', (cfg.nameTemplate || '') + tag)
  }

  // Live evaluated filename preview for videos
  const livePreview = useMemo(() => {
    const tpl = cfg?.nameTemplate || '%(title)s [%(resolution)s]'
    const ext = cfg?.preferredVideoFormat || 'mp4'
    const folderMode = cfg?.videoFolderStructure || 'flat'
    const base = (cfg?.downloadPath || 'Downloads').replace(/\\/g, '/')
    let prefix = ''
    if (folderMode === 'channel') {
      prefix = 'TechChannel/'
    } else if (folderMode === 'service_channel') {
      prefix = 'YouTube/TechChannel/'
    }

    let res = `${prefix}${tpl}`
      .replace(/%\(title\)s/g, 'Sample Video Title')
      .replace(/%\(uploader\)s/g, 'TechChannel')
      .replace(/%\(channel\)s/g, 'TechChannel')
      .replace(/%\(upload_date\)s/g, '20261025')
      .replace(/%\(id\)s/g, 'dQw4w9WgXcQ')
      .replace(/%\(ext\)s/g, ext)
      .replace(/%\(resolution\)s/g, '1080p')
      .replace(/%\(playlist_title\)s/g, 'Favorite Hits')
      .replace(/%\(playlist_index\)s/g, '01')
      .replace(/%\(extractor\)s/g, 'YouTube')
    
    if (!res.toLowerCase().endsWith(`.${ext}`)) {
      res = `${res}.${ext}`
    }
    return `${base}/${res}`.replace(/\/+/g, ' / ')
  }, [cfg?.nameTemplate, cfg?.preferredVideoFormat, cfg?.videoFolderStructure, cfg?.downloadPath])

  // Live evaluated directory & file preview for galleries
  const galleryLivePreview = useMemo(() => {
    const tpl = cfg?.galleryDirTemplate ?? '{category}/{author}'
    const fileTpl = cfg?.galleryFileTemplate || '{category}_{id}_{num}.{extension}'
    const base = (cfg?.downloadPath || 'Downloads').replace(/\\/g, '/')

    let resolvedDir = ''
    if (tpl && tpl !== '.' && tpl !== 'flat') {
      resolvedDir = tpl
        .replace(/\{category\}/gi, 'reddit')
        .replace(/\{author\}/gi, 'throw_away_again_1')
        .replace(/\{uploader\}/gi, 'throw_away_again_1')
        .replace(/\{channel\}/gi, 'throw_away_again_1')
        .replace(/\{subcategory\}/gi, 'keyholdercaptions')
        .replace(/\{title\}/gi, 'Post_Title')
    }

    const cleanFile = fileTpl
      .replace(/\{category\}/gi, 'reddit')
      .replace(/\{id\}/gi, '1xdhnbg')
      .replace(/\{num\}/gi, '01')
      .replace(/\{filename\}/gi, 'item_01')
      .replace(/\{extension\}/gi, 'jpg')
      .replace(/\{title\}/gi, 'Post_Title')

    const full = resolvedDir ? `${base}/${resolvedDir}/${cleanFile}` : `${base}/${cleanFile}`
    return full.replace(/\/+/g, ' / ')
  }, [cfg?.galleryDirTemplate, cfg?.galleryFileTemplate, cfg?.downloadPath])

  if (!cfg) {
    return (
      <div className="page-content center-spinner">
        <div className="spinner" style={{ width: 28, height: 28 }} />
      </div>
    )
  }

  // Select dropdown option collections
  const CONCURRENCY_OPTIONS = [1, 2, 3, 4, 6, 8].map((num) => ({
    value: num,
    label: `${num} ${lang === 'en' ? (num === 1 ? 'task' : 'tasks') : (num === 1 ? 'задача' : num < 5 ? 'задачи' : 'задач')}`
  }))

  const BROWSER_OPTIONS = [
    { value: '',        label: t('browserNone', lang) },
    { value: 'chrome',  label: 'Google Chrome' },
    { value: 'edge',    label: 'Microsoft Edge' },
    { value: 'firefox', label: 'Mozilla Firefox' },
    { value: 'brave',   label: 'Brave Browser' },
    { value: 'opera',   label: 'Opera' },
    { value: 'vivaldi', label: 'Vivaldi' },
    { value: 'safari',  label: 'Safari' }
  ]

  const VIDEO_CONTAINER_OPTIONS = [
    { value: 'mp4',  label: lang === 'en' ? 'MP4 (Recommended / Default)' : 'MP4 (Рекомендуется / По умолчанию)' },
    { value: 'mkv',  label: 'MKV (Matroska)' },
    { value: 'webm', label: 'WebM' }
  ]

  const AUDIO_FORMAT_OPTIONS = [
    { value: 'mp3',  label: lang === 'en' ? 'MP3 (Most Compatible)' : 'MP3 (Наиболее совместимый)' },
    { value: 'm4a',  label: lang === 'en' ? 'M4A / AAC (High Quality)' : 'M4A / AAC (Высокое качество)' },
    { value: 'flac', label: 'FLAC (Lossless)' },
    { value: 'opus', label: lang === 'en' ? 'Opus (Modern Codec)' : 'Opus (Современный кодек)' },
    { value: 'wav',  label: 'WAV' }
  ]

  const SUBS_OPTIONS = [
    { value: 'none', label: t('subsNone', lang) },
    { value: 'ru',   label: t('subsRu', lang) },
    { value: 'en',   label: t('subsEn', lang) },
    { value: 'all',  label: t('subsAll', lang) }
  ]

  const UGOIRA_OPTIONS = [
    { value: 'mp4',  label: 'MP4 Video (H.264 / AAC)' },
    { value: 'webm', label: 'WebM Video (VP9)' },
    { value: 'gif',  label: 'GIF Animation' },
    { value: 'zip',  label: 'Raw ZIP Archive' }
  ]

  const NAV_TABS = [
    { id: 'general',   label: t('catGeneral', lang),   Icon: Sliders },
    { id: 'downloads', label: t('catDownloads', lang), Icon: Download },
    { id: 'formats',   label: t('catFormats', lang),   Icon: Film },
    { id: 'cookies',   label: t('catAccounts', lang),  Icon: Key },
    { id: 'engine',    label: t('catEngine', lang),    Icon: Cpu },
    { id: 'plugins',   label: t('catPlugins', lang),   Icon: Package },
    { id: 'developer', label: t('catDeveloper', lang), Icon: FileCode },
    { id: 'about',     label: t('catAbout', lang),     Icon: Info }
  ]

  return (
    <div className="page-content settings-v2-container">
      {/* ── Top Header Row ────────────────────────────────────────────── */}
      <div className="settings-v2-header">
        <div className="settings-header-title-wrap">
          <h1 className="settings-main-title">{t('titleSettings', lang)}</h1>
          <p className="settings-subtitle">
            {lang === 'en' ? 'Configure application behavior, engine parameters, and media formats' : 'Настройка поведения программы, параметров движка и форматов медиа'}
          </p>
        </div>

        <button
          id="save-settings-btn"
          className={`btn btn-primary ${saved ? 'btn-saved' : ''}`}
          onClick={save}
        >
          {saved ? (
            <>
              <CheckCircle2 size={16} />
              <span>{t('settingsSaved', lang)}</span>
            </>
          ) : (
            <>
              <Save size={16} />
              <span>{t('btnSaveSettings', lang)}</span>
            </>
          )}
        </button>
      </div>

      {/* ── Main Layout: Sidebar Tabs + Content Panel ─────────────────── */}
      <div className="settings-v2-layout">
        {/* Left Navigation Bar */}
        <div className="settings-tabs-sidebar">
          {NAV_TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={`settings-nav-item ${activeTab === id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={17} className="settings-nav-icon" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Right Content Panel */}
        <div className="settings-tab-content-panel">
          {/* ══════════════════════════════════════════════════════════════
              TAB 1: GENERAL
             ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'general' && (
            <div className="settings-section-card animate-fade">
              <h2 className="section-card-title">
                <Sliders size={18} />
                <span>{t('catGeneral', lang)}</span>
              </h2>

              {/* Language Switcher */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('langSectionTitle', lang)}</span>
                  <span className="control-desc">{t('langSectionDesc', lang)}</span>
                </div>
                <div className="lang-segmented-group">
                  <button
                    type="button"
                    className={`lang-segment-btn ${lang === 'ru' ? 'is-active' : ''}`}
                    onClick={() => handleLanguageChange('ru')}
                  >
                    <span className="lang-code">RU</span>
                    <span className="lang-name">Русский</span>
                  </button>
                  <button
                    type="button"
                    className={`lang-segment-btn ${lang === 'en' ? 'is-active' : ''}`}
                    onClick={() => handleLanguageChange('en')}
                  >
                    <span className="lang-code">EN</span>
                    <span className="lang-name">English</span>
                  </button>
                </div>
              </div>

              {/* Download Directory */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('downloadFolderTitle', lang)}</span>
                  <span className="control-desc">{t('downloadFolderDesc', lang)}</span>
                </div>
                <div className="folder-picker-row">
                  <input
                    type="text"
                    className="input input-sm font-mono flex-1"
                    value={cfg.downloadPath || ''}
                    onChange={(e) => set('downloadPath', e.target.value)}
                  />
                  <button className="btn btn-secondary" onClick={pickDownloadFolder}>
                    <FolderOpen size={15} />
                    <span>{t('btnBrowse', lang)}</span>
                  </button>
                  <button className="btn btn-secondary" onClick={openDownloadFolder}>
                    <ExternalLink size={15} />
                    <span>{t('btnOpenFolder', lang)}</span>
                  </button>
                </div>
              </div>

              {/* Behavior & Notifications */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('behaviorTitle', lang)}</span>
                </div>
                <div className="toggle-switches-list">
                  <ToggleSwitch
                    title={t('optNotifyComplete', lang)}
                    desc={lang === 'en' ? 'Show desktop push notification when media file is ready' : 'Показывать системное оповещение на рабочем столе'}
                    checked={Boolean(cfg.notifyOnComplete)}
                    onChange={(val) => set('notifyOnComplete', val)}
                  />
                  <ToggleSwitch
                    title={t('optSoundComplete', lang)}
                    desc={lang === 'en' ? 'Play an audible chime upon successful completion' : 'Воспроизводить приятный звуковой сигнал'}
                    checked={Boolean(cfg.soundOnComplete)}
                    onChange={(val) => set('soundOnComplete', val)}
                  />
                  <ToggleSwitch
                    title={t('optAutoOpenFolder', lang)}
                    desc={lang === 'en' ? 'Reveal the output directory after task is finished' : 'Автоматически открывать проводник после завершения'}
                    checked={Boolean(cfg.autoOpenFolder)}
                    onChange={(val) => set('autoOpenFolder', val)}
                  />
                  <ToggleSwitch
                    title={t('optClipboardMonitor', lang)}
                    desc={t('optClipboardMonitorDesc', lang)}
                    checked={Boolean(cfg.clipboardMonitor)}
                    onChange={(val) => set('clipboardMonitor', val)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              TAB 2: DOWNLOADS & NETWORK
             ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'downloads' && (
            <div className="settings-section-card animate-fade">
              <h2 className="section-card-title">
                <Download size={18} />
                <span>{t('catDownloads', lang)}</span>
              </h2>

              {/* Concurrency */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('concurrencyTitle', lang)}</span>
                  <span className="control-desc">{t('concurrencyDesc', lang)}</span>
                </div>
                <div style={{ maxWidth: 360 }}>
                  <CustomSelect
                    value={cfg.concurrency || 3}
                    onChange={(val) => set('concurrency', Number(val))}
                    options={CONCURRENCY_OPTIONS}
                    icon={Layers}
                  />
                </div>
              </div>

              {/* Speed Limit */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('speedLimitTitle', lang)}</span>
                  <span className="control-desc">{t('speedLimitDesc', lang)}</span>
                </div>
                <div className="speed-limit-block">
                  <input
                    type="text"
                    className="input input-sm font-mono"
                    placeholder={lang === 'en' ? 'Unlimited (e.g. 5M, 500K)' : 'Без ограничений (напр. 5M, 500K)'}
                    value={cfg.limitRate || ''}
                    onChange={(e) => set('limitRate', e.target.value)}
                  />
                  <div className="speed-preset-chips">
                    {SPEED_PRESETS.map((p) => {
                      const isActive = (cfg.limitRate || '') === p.val
                      return (
                        <button
                          key={p.label}
                          type="button"
                          className={`preset-chip ${isActive ? 'active' : ''}`}
                          onClick={() => set('limitRate', p.val)}
                        >
                          {p.val === '' ? t('speedNoLimit', lang) : p.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Proxy */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('proxyTitle', lang)}</span>
                  <span className="control-desc">{t('proxyDesc', lang)}</span>
                </div>
                <input
                  type="text"
                  className="input input-sm font-mono"
                  placeholder={t('proxyPlaceholder', lang)}
                  value={cfg.proxy || ''}
                  onChange={(e) => set('proxy', e.target.value)}
                />
              </div>

              {/* Network Retries & Timeout */}
              <div className="settings-two-col-grid">
                <div className="settings-control-group">
                  <span className="control-title">{t('retriesTitle', lang)}</span>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    className="input input-sm"
                    value={cfg.retries ?? 5}
                    onChange={(e) => set('retries', Number(e.target.value))}
                  />
                </div>
                <div className="settings-control-group">
                  <span className="control-title">{t('timeoutTitle', lang)}</span>
                  <input
                    type="number"
                    min="5"
                    max="300"
                    className="input input-sm"
                    value={cfg.socketTimeout ?? 30}
                    onChange={(e) => set('socketTimeout', Number(e.target.value))}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              TAB 3: FORMATS & FILENAME
             ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'formats' && (
            <div className="settings-section-card animate-fade">
              <h2 className="section-card-title">
                <Film size={18} />
                <span>{t('catFormats', lang)}</span>
              </h2>

              {/* Filename Template */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('nameTemplateTitle', lang)}</span>
                  <span className="control-desc">{t('nameTemplateDesc', lang)}</span>
                </div>

                {/* Video Folder Structure Presets */}
                <div style={{ marginTop: 4, marginBottom: 8 }}>
                  <span className="tags-label" style={{ marginBottom: 6, display: 'block' }}>{t('videoFolderPresetTitle', lang)}</span>
                  <div className="folder-preset-cards-grid">
                    {VIDEO_FOLDER_PRESETS.map((vp) => {
                      const isActive = (cfg.videoFolderStructure || 'flat') === vp.id
                      const IconComponent = vp.icon
                      return (
                        <button
                          key={vp.id}
                          type="button"
                          className={`folder-preset-card ${isActive ? 'active' : ''}`}
                          onClick={() => set('videoFolderStructure', vp.id)}
                        >
                          <div className="folder-preset-card-header">
                            <IconComponent size={14} />
                            <span>{t(vp.labelKey, lang)}</span>
                          </div>
                          <span className="folder-preset-card-desc">
                            {vp.id === 'channel' ? 'Channel / Title.mp4' : vp.id === 'service_channel' ? 'Service / Channel / Title.mp4' : 'Title.mp4'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <input
                  type="text"
                  className="input input-sm font-mono"
                  value={cfg.nameTemplate || ''}
                  onChange={(e) => set('nameTemplate', e.target.value)}
                />

                {/* Tag chips */}
                <div className="tags-block">
                  <span className="tags-label">{t('insertTagTitle', lang)}</span>
                  <div className="tags-chips-list">
                    {TAGS.map(({ v, k }) => (
                      <button
                        key={v}
                        type="button"
                        className="template-tag-chip"
                        title={t(k, lang)}
                        onClick={() => insertTag(v)}
                      >
                        <span className="tag-code">{v}</span>
                        <span className="tag-desc">{t(k, lang)}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Output Filename Preview */}
                <div className="filename-live-preview-box">
                  <div className="preview-header">
                    <Sparkles size={14} className="preview-icon" />
                    <span>{t('livePreviewTitle', lang)}</span>
                  </div>
                  <div className="preview-filename-text font-mono">
                    {livePreview}
                  </div>
                </div>
              </div>

              {/* Preferred Video & Audio Formats */}
              <div className="settings-two-col-grid">
                <div className="settings-control-group">
                  <span className="control-title">{t('defaultVideoContainer', lang)}</span>
                  <CustomSelect
                    value={cfg.preferredVideoFormat || 'mp4'}
                    onChange={(val) => set('preferredVideoFormat', val)}
                    options={VIDEO_CONTAINER_OPTIONS}
                    icon={Film}
                  />
                </div>
                <div className="settings-control-group">
                  <span className="control-title">{t('defaultAudioFormat', lang)}</span>
                  <CustomSelect
                    value={cfg.preferredAudioFormat || 'mp3'}
                    onChange={(val) => set('preferredAudioFormat', val)}
                    options={AUDIO_FORMAT_OPTIONS}
                    icon={Music}
                  />
                </div>
              </div>

              {/* Metadata & Subtitles */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('metadataTitle', lang)}</span>
                </div>
                <div className="toggle-switches-list">
                  <ToggleSwitch
                    title={t('optEmbedThumbnail', lang)}
                    desc={lang === 'en' ? 'Embed album art/video poster directly into MP4/MP3/MKV' : 'Вшивать обложку в аудио/видео файл для отображения в плеерах'}
                    checked={Boolean(cfg.embedThumbnail)}
                    onChange={(val) => set('embedThumbnail', val)}
                  />
                  <ToggleSwitch
                    title={t('optAddMetadata', lang)}
                    desc={lang === 'en' ? 'Write title, artist, upload date, chapters, and description tags' : 'Встраивать главы, описание, автора и метатеги'}
                    checked={Boolean(cfg.addMetadata)}
                    onChange={(val) => set('addMetadata', val)}
                  />
                  <ToggleSwitch
                    title={t('optAutoSubsTitle', lang)}
                    desc={t('optAutoSubsDesc', lang)}
                    checked={Boolean(cfg.embedAutoSubs)}
                    onChange={(val) => set('embedAutoSubs', val)}
                  />
                </div>

                {/* Subtitles & SponsorBlock */}
                <div className="settings-two-col-grid" style={{ marginTop: 12 }}>
                  <div className="settings-subs-picker">
                    <span className="control-title">{t('optEmbedSubs', lang)}</span>
                    <div style={{ marginTop: 6 }}>
                      <CustomSelect
                        value={cfg.embedSubs || 'none'}
                        onChange={(val) => set('embedSubs', val)}
                        options={SUBS_OPTIONS}
                        icon={FileCode}
                      />
                    </div>
                  </div>
                  <div className="settings-subs-picker">
                    <span className="control-title">{t('sponsorBlockSettingsTitle', lang)}</span>
                    <div style={{ marginTop: 6 }}>
                      <CustomSelect
                        value={cfg.sponsorBlock || 'none'}
                        onChange={(val) => set('sponsorBlock', val)}
                        options={[
                          { value: 'none', label: t('sbNone', lang) },
                          { value: 'sponsor', label: t('sbSponsor', lang) },
                          { value: 'all', label: t('sbAll', lang) }
                        ]}
                        icon={ShieldCheck}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* ── gallery-dl Image & Manga Formats ────────────────── */}
              <div className="settings-control-group" style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <div className="control-group-header">
                  <span className="control-title">{lang === 'en' ? 'gallery-dl: Image & Manga Formatting' : 'gallery-dl: Настройки галерей, артов и манги'}</span>
                  <span className="control-desc">{lang === 'en' ? 'Configure directory layout, file templates, and postprocessors' : 'Шаблоны директорий, имена файлов и постпроцессоры'}</span>
                </div>

                {/* Directory Layout & Folder Presets */}
                <div className="settings-control-group" style={{ marginTop: 14 }}>
                  <div className="control-group-header">
                    <span className="control-title">{t('galleryFolderPresetTitle', lang)}</span>
                    <span className="control-desc">{t('galleryFolderPresetDesc', lang)}</span>
                  </div>

                  {/* Folder Preset Cards */}
                  <div className="folder-preset-cards-grid">
                    {GALLERY_FOLDER_PRESETS.map((gp) => {
                      const currentTpl = cfg.galleryDirTemplate ?? '{category}/{author}'
                      const isActive =
                        gp.id === 'custom'
                          ? !GALLERY_FOLDER_PRESETS.filter((p) => p.id !== 'custom').some((p) => p.tpl === currentTpl)
                          : currentTpl === gp.tpl

                      const IconComp = gp.icon
                      return (
                        <button
                          key={gp.id}
                          type="button"
                          className={`folder-preset-card ${isActive ? 'active' : ''}`}
                          onClick={() => {
                            if (gp.id !== 'custom') {
                              set('galleryDirTemplate', gp.tpl)
                              set('galleryFolderPreset', gp.id)
                            } else {
                              set('galleryFolderPreset', 'custom')
                            }
                          }}
                        >
                          <div className="folder-preset-card-header">
                            <IconComp size={14} />
                            <span>{t(gp.labelKey, lang)}</span>
                          </div>
                          <span className="folder-preset-card-desc">{t(gp.descKey, lang)}</span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Template input field */}
                  <div style={{ marginTop: 10 }}>
                    <span className="tags-label" style={{ marginBottom: 4, display: 'block' }}>{t('galleryDirTemplateTitle', lang)}</span>
                    <input
                      type="text"
                      className="input input-sm font-mono"
                      value={cfg.galleryDirTemplate ?? '{category}/{author}'}
                      onChange={(e) => {
                        set('galleryDirTemplate', e.target.value)
                        set('galleryFolderPreset', 'custom')
                      }}
                      placeholder="{category}/{author}"
                    />
                  </div>

                  {/* Tag chips */}
                  <div className="tags-block" style={{ marginTop: 6 }}>
                    <span className="tags-label">{t('insertTagTitle', lang)}</span>
                    <div className="tags-chips-list">
                      {GALLERY_TAGS.map(({ v, k }) => (
                        <button
                          key={v}
                          type="button"
                          className="template-tag-chip"
                          onClick={() => {
                            set('galleryDirTemplate', (cfg.galleryDirTemplate || '') + v)
                            set('galleryFolderPreset', 'custom')
                          }}
                        >
                          <span className="tag-code">{v}</span>
                          <span className="tag-desc">{t(k, lang)}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Gallery Path Preview */}
                  <div className="filename-live-preview-box" style={{ marginTop: 10 }}>
                    <div className="preview-header">
                      <Sparkles size={14} className="preview-icon" />
                      <span>{t('livePreviewTitle', lang)}</span>
                    </div>
                    <div className="preview-filename-text font-mono">
                      {galleryLivePreview}
                    </div>
                  </div>
                </div>

                {/* File Template */}
                <div className="settings-control-group" style={{ marginTop: 16 }}>
                  <span className="control-title">{t('galleryFileTemplateTitle', lang)}</span>
                  <input
                    type="text"
                    className="input input-sm font-mono"
                    value={cfg.galleryFileTemplate || '{category}_{id}_{num}.{extension}'}
                    onChange={(e) => set('galleryFileTemplate', e.target.value)}
                  />
                  <div className="tags-block" style={{ marginTop: 6 }}>
                    <div className="tags-chips-list">
                      {['{category}', '{id}', '{num}', '{title}', '{extension}'].map((tg) => (
                        <button
                          key={tg}
                          type="button"
                          className="template-tag-chip"
                          onClick={() => set('galleryFileTemplate', (cfg.galleryFileTemplate || '') + tg)}
                        >
                          <span className="tag-code">{tg}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Ugoira Format */}
                <div className="settings-control-group" style={{ marginTop: 12, maxWidth: 360 }}>
                  <span className="control-title">{t('ugoiraTitle', lang)}</span>
                  <CustomSelect
                    value={cfg.galleryUgoiraFormat || 'mp4'}
                    onChange={(val) => set('galleryUgoiraFormat', val)}
                    options={UGOIRA_OPTIONS}
                    icon={Film}
                  />
                </div>

                {/* Gallery Toggles */}
                <div className="toggle-switches-list" style={{ marginTop: 12 }}>
                  <ToggleSwitch
                    title={t('optUseArchive', lang)}
                    desc={lang === 'en' ? 'Keep SQLite index of downloaded image IDs to prevent re-downloading' : 'Вести SQLite архив скачанных ID для защиты от повторной загрузки'}
                    checked={Boolean(cfg.galleryUseArchive ?? true)}
                    onChange={(val) => set('galleryUseArchive', val)}
                  />
                  <ToggleSwitch
                    title={t('optWriteTags', lang)}
                    desc={lang === 'en' ? 'Save tags into separate text files alongside images' : 'Сохранять теги в текстовые файлы рядом с артами'}
                    checked={Boolean(cfg.galleryWriteTags)}
                    onChange={(val) => set('galleryWriteTags', val)}
                  />
                  <ToggleSwitch
                    title={t('optWriteJson', lang)}
                    desc={lang === 'en' ? 'Dump full JSON metadata for each post/artwork' : 'Сохранять полный JSON дамп метаданных'}
                    checked={Boolean(cfg.galleryWriteMetadata)}
                    onChange={(val) => set('galleryWriteMetadata', val)}
                  />
                  <ToggleSwitch
                    title={t('galleryFmtZip', lang)}
                    desc={lang === 'en' ? 'Automatically pack manga chapters and galleries into ZIP archives' : 'Автоматически упаковывать главы манги в ZIP архивы'}
                    checked={Boolean(cfg.galleryZipArchive)}
                    onChange={(val) => set('galleryZipArchive', val)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              TAB 4: AUTH & COOKIES
             ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'cookies' && (
            <div className="settings-section-card animate-fade">
              <h2 className="section-card-title">
                <Key size={18} />
                <span>{t('catAccounts', lang)}</span>
              </h2>

              {/* Account Authorization Hub */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('accountsTitle', lang)}</span>
                  <span className="control-desc">{t('accountsSub', lang)}</span>
                </div>

                {loadingAccounts ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 0', color: 'var(--text-sec)' }}>
                    <RefreshCw size={14} className="spin-anim" />
                    <span>Loading accounts...</span>
                  </div>
                ) : (
                  <div className="accounts-grid" style={{ marginTop: 12 }}>
                    {accounts.map((acc) => {
                      const isAuth = acc.isLoggedIn
                      const hasBrowser = acc.authTypes?.includes('browser')
                      const hasOAuth = acc.authTypes?.includes('oauth')
                      const hasCreds = acc.authTypes?.includes('credentials')

                      return (
                        <div key={acc.id} className="account-card">
                          <div className="account-card-header">
                            <div className="account-card-info">
                              <span className="account-card-name">{acc.name}</span>
                              <span className="account-card-cat">{acc.category}</span>
                            </div>
                            <span className={`account-status-badge ${isAuth ? 'authorized' : 'unauthorized'}`}>
                              {isAuth ? <CheckCircle2 size={12} /> : null}
                              <span>{isAuth ? t('statusAuthorized', lang) : t('statusNotAuthorized', lang)}</span>
                            </span>
                          </div>

                          {isAuth && (acc.username || acc.authType) && (
                            <div className="account-user-line">
                              <User size={12} style={{ display: 'inline', marginRight: 4 }} />
                              <span>{acc.username || 'Authorized session'}</span>
                              {acc.authType && <span style={{ opacity: 0.6, marginLeft: 6 }}>({acc.authType})</span>}
                            </div>
                          )}

                          <div className="account-card-actions">
                            {isAuth ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm danger-btn"
                                  onClick={() => handleLogout(acc.id)}
                                >
                                  <LogOut size={13} />
                                  <span>{t('btnLogout', lang)}</span>
                                </button>
                                {hasBrowser && acc.authType === 'oauth' && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleLoginBrowser(acc)}
                                    title={t('browserLoginHint', lang)}
                                  >
                                    <Globe size={13} />
                                    <span>{t('btnLoginBrowser', lang)}</span>
                                  </button>
                                )}
                                {hasCreds && acc.authType === 'oauth' && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => openCredModal(acc)}
                                    title={t('btnEnterCredentials', lang)}
                                  >
                                    <Key size={13} />
                                    <span>{t('btnEnterCredentials', lang)}</span>
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                {hasBrowser && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleLoginBrowser(acc)}
                                    title={t('browserLoginHint', lang)}
                                  >
                                    <Globe size={13} />
                                    <span>{t('btnLoginBrowser', lang)}</span>
                                  </button>
                                )}
                                {hasOAuth && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleLoginOAuth(acc.id)}
                                  >
                                    <ShieldCheck size={13} />
                                    <span>{t('btnLoginOAuth', lang)}</span>
                                  </button>
                                )}
                                {hasCreds && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => openCredModal(acc)}
                                  >
                                    <Key size={13} />
                                    <span>{t('btnEnterCredentials', lang)}</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* yt-dlp Browser & Cookies Section */}
              <div className="settings-control-group" style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <div className="control-group-header">
                  <span className="control-title">{lang === 'en' ? 'yt-dlp Browser & Netscape Cookies' : 'yt-dlp: Извлечение Cookies и Netscape файлы'}</span>
                  <span className="control-desc">{lang === 'en' ? 'Cookies used for video extractors (YouTube, Twitch, etc.)' : 'Файлы cookie для видеохостингов (YouTube, Twitch, VK и др.)'}</span>
                </div>

                <div className="settings-control-group" style={{ marginTop: 12 }}>
                  <div className="control-group-header">
                    <span className="control-title">{t('cookiesBrowserTitle', lang)}</span>
                    <span className="control-desc">{t('cookiesBrowserDesc', lang)}</span>
                  </div>
                  <div style={{ maxWidth: 360 }}>
                    <CustomSelect
                      value={cfg.cookiesFromBrowser || ''}
                      onChange={(val) => set('cookiesFromBrowser', val)}
                      options={BROWSER_OPTIONS}
                      icon={Globe}
                    />
                  </div>
                  {cfg.cookiesFromBrowser && (
                    <div className="settings-warning-box">
                      <AlertCircle size={15} />
                      <span>{t('browserWarning', lang)}</span>
                    </div>
                  )}
                </div>

                {/* Custom cookies.txt */}
                <div className="settings-control-group" style={{ marginTop: 12 }}>
                  <div className="control-group-header">
                    <span className="control-title">{t('cookiesFileTitle', lang)}</span>
                    <span className="control-desc">{t('cookiesFileDesc', lang)}</span>
                  </div>
                  <div className="folder-picker-row">
                    <input
                      type="text"
                      className="input input-sm font-mono flex-1"
                      placeholder="C:\path\to\cookies.txt"
                      value={cfg.cookiesFilePath || ''}
                      onChange={(e) => set('cookiesFilePath', e.target.value)}
                    />
                    <button className="btn btn-secondary" onClick={pickCookiesFile}>
                      <FolderOpen size={15} />
                      <span>{t('btnBrowse', lang)}</span>
                    </button>
                  </div>
                </div>

                {/* User-Agent */}
                <div className="settings-control-group" style={{ marginTop: 12 }}>
                  <div className="control-group-header">
                    <span className="control-title">{t('userAgentTitle', lang)}</span>
                  </div>
                  <input
                    type="text"
                    className="input input-sm font-mono"
                    placeholder={t('userAgentPlaceholder', lang)}
                    value={cfg.customUserAgent || ''}
                    onChange={(e) => set('customUserAgent', e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              TAB 5: ENGINE & BINARIES
             ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'engine' && (
            <div className="settings-section-card animate-fade">
              <h2 className="section-card-title">
                <Cpu size={18} />
                <span>{t('catEngine', lang)}</span>
              </h2>

              {/* Binary Status Grid */}
              <div className="binary-status-cards-grid">
                {/* Card 1: yt-dlp */}
                <div className="binary-status-card">
                  <div className="binary-card-head">
                    <div className="binary-card-icon">
                      <Cpu size={20} />
                    </div>
                    <div className="binary-card-info">
                      <h4 className="binary-card-title">{t('ytdlpEngineTitle', lang)}</h4>
                      <div className="binary-card-version">
                        {(binInfo?.ytdlp?.installed || binInfo?.ytdlp?.exists) ? (
                          <span className="badge-ver success">
                            ✓ {t('versionFound', lang, { version: binInfo.ytdlp.version || 'Ready' })}
                          </span>
                        ) : (
                          <span className="badge-ver alert">
                            {t('versionNotFound', lang)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="binary-card-body">
                    <p className="binary-card-path font-mono" title={binInfo?.ytdlp?.path || ''}>
                      {binInfo?.ytdlp?.path || 'bundled / default'}
                    </p>
                  </div>

                  <div className="binary-card-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleUpdateYtDlp}
                      disabled={isUpdatingYtDlp}
                    >
                      <RefreshCw size={13} className={isUpdatingYtDlp ? 'spin-anim' : ''} />
                      <span>{isUpdatingYtDlp ? t('updatingYtDlp', lang) : t('btnUpdateYtDlp', lang)}</span>
                    </button>
                  </div>
                </div>

                {/* Card 2: FFmpeg */}
                <div className="binary-status-card">
                  <div className="binary-card-head">
                    <div className="binary-card-icon">
                      <Film size={20} />
                    </div>
                    <div className="binary-card-info">
                      <h4 className="binary-card-title">{t('ffmpegEngineTitle', lang)}</h4>
                      <div className="binary-card-version">
                        {(binInfo?.ffmpeg?.installed || binInfo?.ffmpeg?.exists) ? (
                          <span className="badge-ver success">
                            ✓ {t('versionFound', lang, { version: binInfo.ffmpeg.version || 'Ready' })}
                          </span>
                        ) : (
                          <span className="badge-ver alert">
                            {t('versionNotFound', lang)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="binary-card-body">
                    <p className="binary-card-path font-mono" title={binInfo?.ffmpeg?.path || ''}>
                      {binInfo?.ffmpeg?.path || 'bundled / default'}
                    </p>
                  </div>

                  <div className="binary-card-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleDownloadFfmpeg}
                      disabled={isDownloadingFfmpeg}
                    >
                      <Download size={13} className={isDownloadingFfmpeg ? 'spin-anim' : ''} />
                      <span>
                        {isDownloadingFfmpeg
                          ? t('downloadingFfmpeg', lang)
                          : (binInfo?.ffmpeg?.installed || binInfo?.ffmpeg?.exists)
                            ? t('btnUpdateFfmpeg', lang)
                            : t('btnDownloadFfmpeg', lang)}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Card 3: gallery-dl */}
                <div className="binary-status-card">
                  <div className="binary-card-head">
                    <div className="binary-card-icon">
                      <ImageIcon size={20} />
                    </div>
                    <div className="binary-card-info">
                      <h4 className="binary-card-title">{t('galleryDlEngineTitle', lang)}</h4>
                      <div className="binary-card-version">
                        {(binInfo?.gallerydl?.installed || binInfo?.gallerydl?.exists) ? (
                          <span className="badge-ver success">
                            ✓ {t('versionFound', lang, { version: binInfo.gallerydl.version || 'Ready' })}
                          </span>
                        ) : (
                          <span className="badge-ver alert">
                            {t('versionNotFound', lang)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="binary-card-body">
                    <p className="binary-card-path font-mono" title={binInfo?.gallerydl?.path || ''}>
                      {binInfo?.gallerydl?.path || 'bundled / default'}
                    </p>
                  </div>

                  <div className="binary-card-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleUpdateGalleryDl}
                      disabled={isUpdatingGalleryDl}
                    >
                      <RefreshCw size={13} className={isUpdatingGalleryDl ? 'spin-anim' : ''} />
                      <span>{isUpdatingGalleryDl ? t('updatingGalleryDl', lang) : t('btnUpdateGalleryDl', lang)}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Update Feedback Status Toast */}
              {updateStatusMsg && (
                <div className={`settings-feedback-banner ${updateStatusMsg.type}`}>
                  {updateStatusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                  <span>{updateStatusMsg.text}</span>
                </div>
              )}

              {/* Custom Binary Paths */}
              <div className="settings-control-group" style={{ marginTop: 8 }}>
                <div className="control-group-header">
                  <span className="control-title">{t('customYtDlpTitle', lang)}</span>
                </div>
                <div className="folder-picker-row">
                  <input
                    type="text"
                    className="input input-sm font-mono flex-1"
                    placeholder="C:\tools\yt-dlp.exe"
                    value={cfg.customYtDlpPath || ''}
                    onChange={(e) => set('customYtDlpPath', e.target.value)}
                  />
                  <button className="btn btn-secondary" onClick={pickCustomYtDlp}>
                    <FolderOpen size={15} />
                    <span>{t('btnBrowse', lang)}</span>
                  </button>
                </div>
              </div>

              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('customFfmpegTitle', lang)}</span>
                </div>
                <div className="folder-picker-row">
                  <input
                    type="text"
                    className="input input-sm font-mono flex-1"
                    placeholder="C:\tools\ffmpeg.exe"
                    value={cfg.customFfmpegPath || ''}
                    onChange={(e) => set('customFfmpegPath', e.target.value)}
                  />
                  <button className="btn btn-secondary" onClick={pickCustomFfmpeg}>
                    <FolderOpen size={15} />
                    <span>{t('btnBrowse', lang)}</span>
                  </button>
                </div>
              </div>

              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('customGalleryDlTitle', lang)}</span>
                </div>
                <div className="folder-picker-row">
                  <input
                    type="text"
                    className="input input-sm font-mono flex-1"
                    placeholder="C:\tools\gallery-dl.exe"
                    value={cfg.customGalleryDlPath || ''}
                    onChange={(e) => set('customGalleryDlPath', e.target.value)}
                  />
                  <button className="btn btn-secondary" onClick={pickCustomGalleryDl}>
                    <FolderOpen size={15} />
                    <span>{t('btnBrowse', lang)}</span>
                  </button>
                </div>
              </div>

              {/* Extra CLI Arguments */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('extraArgsTitle', lang)}</span>
                </div>
                <input
                  type="text"
                  className="input input-sm font-mono"
                  placeholder={t('extraArgsPlaceholder', lang)}
                  value={cfg.extraArgs || ''}
                  onChange={(e) => set('extraArgs', e.target.value)}
                />
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              TAB 6: DEVELOPER & TESTING
             ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'developer' && (
            <div className="settings-section-card animate-fade">
              {/* Onboarding Wizard Testing */}
              <div className="settings-control-group">
                <div className="control-group-header">
                  <span className="control-title">{t('devTestSetupTitle', lang)}</span>
                  <span className="control-desc">{t('devTestSetupDesc', lang)}</span>
                </div>
                <div className="maintenance-buttons-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleTestSetup}
                  >
                    <Sparkles size={15} />
                    <span>{t('btnTestSetup', lang)}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleResetFirstRun}
                  >
                    <RotateCcw size={15} />
                    <span>{t('btnResetFirstRun', lang)}</span>
                  </button>
                </div>
                {devResetSuccess && (
                  <div className="settings-feedback-banner success" style={{ marginTop: 10 }}>
                    <CheckCircle2 size={16} />
                    <span>{t('firstRunResetSuccess', lang)}</span>
                  </div>
                )}
              </div>

              {/* DevTools Console */}
              <div className="settings-control-group" style={{ marginTop: 20 }}>
                <div className="control-group-header">
                  <span className="control-title">{t('devToolsTitle', lang)}</span>
                  <span className="control-desc">{t('devToolsDesc', lang)}</span>
                </div>
                <div className="maintenance-buttons-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleToggleDevTools}
                  >
                    <FileCode size={15} />
                    <span>{t('btnToggleDevTools', lang)}</span>
                  </button>
                </div>

                <div className="dev-code-hint-box" style={{ marginTop: 14 }}>
                  <div className="dev-hint-title">{lang === 'en' ? 'Code Configuration (src/main/index.js):' : 'Настройка в коде (src/main/index.js):'}</div>
                  <pre className="dev-hint-code">
                    {`const OPEN_DEVTOOLS_ON_STARTUP = true`}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              TAB: PLUGINS
             ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'plugins' && (
            <PluginsTab lang={lang} />
          )}

          {/* ══════════════════════════════════════════════════════════════
              TAB 7: ABOUT
             ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'about' && (
            <div className="settings-section-card animate-fade">
              <h2 className="section-card-title">
                <Info size={18} />
                <span>{t('catAbout', lang)}</span>
              </h2>

              {/* Unified App Identity Card (single source of truth for app version) */}
              <div className="about-hero-box">
                <img src={logoSvg} alt="App Logo" className="about-hero-logo" />
                <div className="about-hero-details">
                  <div className="about-hero-headline">
                    <h3 className="about-hero-title">{t('aboutClientTitle', lang)}</h3>
                    {(appVersion || updaterState.currentVersion) && (
                      <span className="about-pill accent">
                        v{appVersion || updaterState.currentVersion}
                      </span>
                    )}
                  </div>
                  <p className="about-desc-text">
                    {t('aboutDesc', lang)}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm about-github-btn"
                  onClick={handleOpenReleasePage}
                  title={t('otaOpenGitHub', lang)}
                >
                  <ExternalLink size={13} />
                  <span>GitHub</span>
                </button>
              </div>

              {/* ── Updates Section ────────────────────────────────────────── */}
              <div className="about-card-block">
                <div className="about-card-header">
                  <div className="about-card-header-text">
                    <span className="control-title">{t('otaTitle', lang)}</span>
                    <span className="control-desc">{t('otaDesc', lang)}</span>
                  </div>

                  {updaterState.status !== 'available' && updaterState.status !== 'downloaded' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={updaterState.status === 'checking' || updaterState.status === 'downloading'}
                      onClick={handleCheckAppUpdate}
                    >
                      <RefreshCw size={13} className={updaterState.status === 'checking' ? 'spin-anim' : ''} />
                      <span>
                        {updaterState.status === 'checking' ? t('otaChecking', lang) : t('otaCheckBtn', lang)}
                      </span>
                    </button>
                  )}
                </div>

                {/* Dynamic Update Status */}
                {updaterState.status !== 'idle' && (
                  <div className="about-ota-body">
                    {updaterState.status === 'checking' && (
                      <div className="ota-status-banner checking">
                        <RefreshCw size={14} className="spin-anim" />
                        <span>{t('otaChecking', lang)}</span>
                      </div>
                    )}

                    {updaterState.status === 'not-available' && (
                      <div className="ota-status-banner success">
                        <CheckCircle2 size={15} />
                        <div className="ota-status-text">
                          <span className="ota-status-title">{t('otaLatest', lang)}</span>
                          <span className="ota-status-subtitle">
                            {lang === 'en' ? 'You are using the latest version' : 'Установлена самая свежая версия программы'}
                          </span>
                        </div>
                      </div>
                    )}

                    {updaterState.status === 'available' && (
                      <div className="ota-update-available-panel">
                        <div className="ota-available-banner">
                          <div className="ota-available-info">
                            <div className="ota-available-tag">
                              <Sparkles size={13} />
                              <span>{t('otaAvailable', lang)}: <strong>v{updaterState.latestVersion}</strong></span>
                            </div>
                            {updaterState.updateInfo?.releaseDate && (
                              <span className="ota-available-date">
                                {new Date(updaterState.updateInfo.releaseDate).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm ota-action-btn"
                            onClick={handleDownloadAppUpdate}
                          >
                            <Download size={14} />
                            <span>{t('otaDownloadBtn', lang)}</span>
                          </button>
                        </div>

                        {updaterState.updateInfo?.releaseNotes && (
                          <div className="ota-notes-container">
                            <div className="ota-notes-header">
                              <span>{t('otaReleaseNotes', lang)}</span>
                            </div>
                            <div className="ota-notes-box">
                              {updaterState.updateInfo.releaseNotes}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {updaterState.status === 'downloading' && updaterState.progress && (
                      <div className="ota-progress-box">
                        <div className="ota-progress-meta">
                          <span className="ota-progress-label">
                            <Download size={13} />
                            {t('otaDownloading', lang)}
                          </span>
                          <span className="ota-progress-percent">{updaterState.progress.percent}%</span>
                        </div>
                        <div className="ota-progress-track">
                          <div
                            className="ota-progress-fill"
                            style={{ width: `${Math.max(4, Math.min(100, updaterState.progress.percent))}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {updaterState.status === 'downloaded' && (
                      <div className="ota-status-banner downloaded">
                        <div className="ota-status-left">
                          <CheckCircle2 size={16} />
                          <div className="ota-status-text">
                            <span className="ota-status-title">{t('otaDownloaded', lang)}</span>
                            <span className="ota-status-subtitle">
                              {lang === 'en' ? 'Restart application to apply update' : 'Перезапустите программу для завершения установки'} (v{updaterState.latestVersion})
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm ota-action-btn"
                          onClick={handleInstallAppUpdate}
                        >
                          <RefreshCw size={14} />
                          <span>{t('otaInstallBtn', lang)}</span>
                        </button>
                      </div>
                    )}

                    {updaterState.status === 'error' && (
                      <div className="ota-status-banner error">
                        <div className="ota-status-left">
                          <AlertCircle size={15} />
                          <div className="ota-status-text">
                            <span className="ota-status-title">{t('otaError', lang)}</span>
                            <span className="ota-status-subtitle">{updaterState.error}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm ota-retry-btn"
                          onClick={handleCheckAppUpdate}
                        >
                          <RefreshCw size={12} />
                          <span>{lang === 'en' ? 'Retry' : 'Повторить'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="about-card-divider" />

                <ToggleSwitch
                  title={t('otaAutoCheck', lang)}
                  desc={lang === 'en' ? 'Automatically check for updates on startup' : 'Автоматически проверять наличие обновлений при запуске'}
                  checked={cfg.autoUpdate !== false}
                  onChange={(val) => set('autoUpdate', val)}
                />
              </div>

              {/* ── Maintenance Section ────────────────────────────────────── */}
              <div className="about-card-block">
                <div className="about-card-header">
                  <div className="about-card-header-text">
                    <span className="control-title">
                      {lang === 'en' ? 'Maintenance & Reset' : 'Обслуживание и сброс'}
                    </span>
                    <span className="control-desc">
                      {lang === 'en' ? 'Clean completed history or restore default settings' : 'Очистка завершённых задач или возврат стандартных настроек'}
                    </span>
                  </div>
                </div>
                <div className="maintenance-buttons-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleClearCompleted}
                  >
                    <Trash2 size={14} />
                    <span>{t('btnClearCompletedTasks', lang)}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm danger-btn"
                    onClick={handleResetSettings}
                  >
                    <RotateCcw size={14} />
                    <span>{t('btnResetDefaults', lang)}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Modal Dialog: External System Browser Login ───────────── */}
      {browserAuthModal && (
        <div className="modal-overlay" onClick={() => setBrowserAuthModal(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {lang === 'en' ? `Sign in — ${browserAuthModal.name}` : `Вход в ${browserAuthModal.name}`}
              </h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setBrowserAuthModal(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p className="control-desc" style={{ margin: 0, lineHeight: 1.5 }}>
                {lang === 'en'
                  ? 'The login page was opened in your default browser. After signing in, bind your browser session or import a cookies.txt file.'
                  : 'Страница входа открыта в основном браузере. После авторизации привяжите сессию браузера или импортируйте файл cookies.txt.'}
              </p>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => window.api.openAccountLogin?.(browserAuthModal.id)}
              >
                <ExternalLink size={13} />
                <span>{lang === 'en' ? 'Open login page again' : 'Открыть страницу входа ещё раз'}</span>
              </button>

              <div className="settings-control-group" style={{ marginTop: 2 }}>
                <span className="control-title">
                  {lang === 'en' ? '1. Use cookies from your browser' : '1. Подхватить cookies из браузера'}
                </span>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                  <div style={{ flex: 1 }}>
                    <CustomSelect
                      value={selectedAuthBrowser}
                      onChange={setSelectedAuthBrowser}
                      options={BROWSER_OPTIONS.filter((b) => b.value)}
                      icon={Globe}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleConnectBrowserSession}
                  >
                    <CheckCircle2 size={14} />
                    <span>{lang === 'en' ? 'Connect' : 'Подключить'}</span>
                  </button>
                </div>
                <span className="control-desc" style={{ marginTop: 4 }}>
                  {lang === 'en'
                    ? 'Works instantly with Firefox. On Windows, Chrome/Edge 127+ may block direct cookie reading — use cookies.txt below if needed.'
                    : 'В Firefox работает сразу. На Windows в Chrome/Edge 127+ прямое чтение может блокироваться — в этом случае используйте cookies.txt ниже.'}
                </span>
              </div>

              <div className="about-card-divider" />

              <div className="settings-control-group">
                <span className="control-title">
                  {lang === 'en' ? '2. Or import cookies.txt (100% compatible)' : '2. Или импортируйте cookies.txt (работает всегда)'}
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleImportAccountCookieFile}
                  >
                    <FileText size={13} />
                    <span>{lang === 'en' ? 'Select cookies.txt file' : 'Выбрать файл cookies.txt'}</span>
                  </button>
                  {browserAuthModal.credentialFields?.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        const acc = browserAuthModal
                        setBrowserAuthModal(null)
                        openCredModal(acc)
                      }}
                    >
                      <Key size={13} />
                      <span>{lang === 'en' ? 'Paste cookie manually' : 'Вставить cookie текстом'}</span>
                    </button>
                  )}
                </div>
              </div>

              {browserAuthError && (
                <div className="analyze-error" style={{ marginTop: 0 }}>{browserAuthError}</div>
              )}

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setBrowserAuthModal(null)}
                >
                  {lang === 'en' ? 'Close' : 'Закрыть'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Dialog: Credentials ─────────────────────────────── */}
      {credModal && (
        <div className="modal-overlay" onClick={() => setCredModal(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {t('credentialsModalTitle', lang, { service: credModal.serviceName })}
              </h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setCredModal(null)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveCredentials} className="modal-body">
              {credModal.fields.map((f) => (
                <div key={f.key} className="settings-control-group">
                  <span className="control-title">{f.label}</span>
                  {f.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      className="input input-sm font-mono"
                      style={{ resize: 'vertical', minHeight: '65px' }}
                      placeholder={f.placeholder || ''}
                      value={credForm[f.key] || ''}
                      onChange={(e) => setCredForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      autoFocus={f.key === credModal.fields[0]?.key}
                      required={f.required !== false}
                    />
                  ) : (
                    <input
                      type={f.type || 'text'}
                      className="input input-sm font-mono"
                      placeholder={f.placeholder || ''}
                      value={credForm[f.key] || ''}
                      onChange={(e) => setCredForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      autoFocus={f.key === credModal.fields[0]?.key}
                      required={f.required !== false && f.key !== 'api_key' && f.key !== 'username' && f.key !== 'password'}
                    />
                  )}
                </div>
              ))}
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCredModal(null)}
                >
                  {lang === 'en' ? 'Cancel' : 'Отмена'}
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  {t('btnSaveCredentials', lang)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// ── PluginsTab ─────────────────────────────────────────────────────────────
function PluginsTab({ lang }) {
  const [plugins, setPlugins] = useState([])
  const [pluginsDir, setPluginsDir] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [addError, setAddError] = useState(null)
  const [addSuccess, setAddSuccess] = useState(null)

  const loadPlugins = async () => {
    try {
      const [list, dir] = await Promise.all([
        window.api.listPlugins?.(),
        window.api.getPluginsDir?.()
      ])
      setPlugins(list || [])
      setPluginsDir(dir || '')
    } catch {
      setPlugins([])
    }
  }

  useEffect(() => {
    loadPlugins()
  }, [])

  const handleAdd = async (type = 'file') => {
    setIsAdding(true)
    setAddError(null)
    setAddSuccess(null)
    try {
      const sourcePath = await window.api.selectPluginFile?.(type)
      if (!sourcePath) { setIsAdding(false); return }
      const res = await window.api.addPlugin?.(sourcePath)
      if (res?.success) {
        setAddSuccess(res.name)
        setTimeout(() => setAddSuccess(null), 3000)
        loadPlugins()
      } else {
        setAddError(res?.error || 'Failed to add plugin')
      }
    } catch (e) {
      setAddError(e.message)
    } finally {
      setIsAdding(false)
    }
  }

  const handleRemove = async (name) => {
    if (!window.confirm(t('pluginRemoveConfirm', lang, { name }))) return
    const res = await window.api.removePlugin?.(name)
    if (res?.success) loadPlugins()
  }

  const handleOpenDir = () => window.api.openPluginsDir?.()

  return (
    <div className="settings-section-card animate-fade">
      <h2 className="section-card-title">
        <Package size={18} />
        <span>{t('catPlugins', lang)}</span>
      </h2>

      {/* Info block */}
      <div className="plugin-info-block">
        <div className="plugin-info-icon"><Package size={16} /></div>
        <div className="plugin-info-text">
          <span className="plugin-info-title">{t('pluginsInfoTitle', lang)}</span>
          <span className="plugin-info-desc">{t('pluginsInfoDesc', lang)}</span>
        </div>
      </div>

      {/* External links */}
      <div className="plugin-links-row">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => window.api.openExternal('https://github.com/yt-dlp/yt-dlp/wiki/Plugins')}
        >
          <ExternalLink size={13} />
          <span>{t('pluginsDocsLink', lang)}</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => window.api.openExternal('https://github.com/yt-dlp/yt-dlp/wiki/Plugins#installing-plugins')}
        >
          <ExternalLink size={13} />
          <span>{t('pluginsWikiLink', lang)}</span>
        </button>
      </div>

      {/* Plugin directory */}
      <div className="settings-control-group" style={{ marginTop: 20 }}>
        <div className="control-group-header">
          <span className="control-title">{t('pluginsDirTitle', lang)}</span>
          <span className="control-desc">{t('pluginsDirDesc', lang)}</span>
        </div>
        <div className="folder-picker-row" style={{ marginTop: 10 }}>
          <input
            type="text"
            className="input input-sm font-mono flex-1"
            readOnly
            value={pluginsDir}
          />
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleOpenDir}>
            <FolderOpen size={14} />
            <span>{t('btnOpenPluginsDir', lang)}</span>
          </button>
        </div>
      </div>

      {/* Action buttons */}
      <div className="plugin-actions-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => handleAdd('file')}
          disabled={isAdding}
        >
          <Package size={15} />
          <span>{isAdding ? '...' : t('btnAddPluginZip', lang)}</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => handleAdd('folder')}
          disabled={isAdding}
        >
          <FolderOpen size={15} />
          <span>{t('btnAddPluginFolder', lang)}</span>
        </button>
        {addSuccess && (
          <span className="plugin-add-success">
            <CheckCircle2 size={14} />
            {addSuccess}
          </span>
        )}
        {addError && (
          <span className="plugin-add-error">
            <AlertTriangle size={14} />
            {addError}
          </span>
        )}
      </div>

      {/* Plugin list */}
      {plugins.length === 0 ? (
        <div className="plugin-empty-state">
          <Puzzle size={32} style={{ opacity: 0.3 }} />
          <span className="plugin-empty-title">{t('pluginsEmpty', lang)}</span>
          <span className="plugin-empty-desc">{t('pluginsEmptyDesc', lang)}</span>
        </div>
      ) : (
        <div className="plugin-list">
          {plugins.map((p) => (
            <div key={p.name} className="plugin-card">
              <div className="plugin-card-icon">
                {p.type === 'zip' ? <Package size={16} /> : <FolderOpen size={16} />}
              </div>
              <div className="plugin-card-info">
                <span className="plugin-card-name">{p.name}</span>
                <span className="plugin-card-meta">
                  <span className={`plugin-type-badge ${p.type === 'zip' ? 'badge-zip' : 'badge-folder'}`}>
                    {p.type === 'zip' ? t('pluginTypeZip', lang) : t('pluginTypeFolder', lang)}
                  </span>
                  {p.size != null && (
                    <span className="plugin-size">
                      {(p.size / 1024).toFixed(1)} KB
                    </span>
                  )}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm danger-btn"
                onClick={() => handleRemove(p.name)}
                title={t('btnRemovePlugin', lang)}
              >
                <Trash2 size={13} />
                <span>{t('btnRemovePlugin', lang)}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
