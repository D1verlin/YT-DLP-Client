import { useState, useEffect, useMemo } from 'react'
import { Search, Globe, AlertTriangle, Key, Info, ExternalLink, X, Film, Image as ImageIcon } from 'lucide-react'
import useStore from '../store/useStore'
import { t } from '../utils/i18n'

export default function SupportedSitesPage() {
  const lang = useStore((s) => s.language)
  const [engine, setEngine] = useState('ytdlp') // 'ytdlp' | 'gallerydl'
  const [sites, setSites] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [filterBroken, setFilterBroken] = useState(false)
  const [filterNetrc, setFilterNetrc] = useState(false)
  const [filterAuth, setFilterAuth] = useState(false)

  useEffect(() => {
    setLoading(true)
    setError(null)
    const fetchSites = engine === 'ytdlp'
      ? window.api.getSupportedSites?.()
      : window.api.getGalleryDlSites?.()

    fetchSites
      ?.then((res) => {
        if (res?.success) {
          setSites(res.sites || [])
          setTotal(res.total || 0)
        } else {
          setError(res?.error || 'Unknown error')
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [engine])

  const filtered = useMemo(() => {
    let list = sites
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter((s) =>
        s.name.toLowerCase().includes(q) ||
        (s.domain && s.domain.toLowerCase().includes(q)) ||
        (s.category && s.category.toLowerCase().includes(q))
      )
    }
    if (engine === 'ytdlp') {
      if (filterBroken) list = list.filter((s) => s.isBroken)
      if (filterNetrc) list = list.filter((s) => s.netrc)
    } else {
      if (filterAuth) list = list.filter((s) => s.hasAuth)
    }
    return list
  }, [sites, query, filterBroken, filterNetrc, filterAuth, engine])

  const brokenCount = useMemo(() => sites.filter((s) => s.isBroken).length, [sites])
  const netrcCount  = useMemo(() => sites.filter((s) => s.netrc).length, [sites])
  const authCount   = useMemo(() => sites.filter((s) => s.hasAuth).length, [sites])

  return (
    <div className="page-content sites-page">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="sites-header">
        <div className="sites-header-left">
          <h1 className="settings-main-title">{t('titleSites', lang)}</h1>
          <p className="settings-subtitle">
            {engine === 'ytdlp'
              ? t('sitesSubtitle', lang)
              : (lang === 'en'
                ? 'Full list of imageboards, art archives, and galleries supported by gallery-dl'
                : 'Полный список сайтов и платформ, поддерживаемых движком gallery-dl')}
          </p>
        </div>
        {!loading && !error && (
          <span className="sites-total-badge">
            {t('sitesCount', lang, { count: total.toLocaleString() })}
          </span>
        )}
      </div>

      {/* ── Engine Switcher (yt-dlp vs gallery-dl) ────────────────────── */}
      <div className="engine-toggle" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={`engine-toggle-btn ${engine === 'ytdlp' ? 'active' : ''}`}
          onClick={() => {
            if (engine !== 'ytdlp') {
              setEngine('ytdlp')
              setQuery('')
              setFilterBroken(false)
              setFilterNetrc(false)
            }
          }}
        >
          <Film size={14} />
          <span>{t('sitesTabYtdlp', lang)}</span>
        </button>
        <button
          type="button"
          className={`engine-toggle-btn ${engine === 'gallerydl' ? 'active' : ''}`}
          onClick={() => {
            if (engine !== 'gallerydl') {
              setEngine('gallerydl')
              setQuery('')
              setFilterAuth(false)
            }
          }}
        >
          <ImageIcon size={14} />
          <span>{t('sitesTabGalleryDl', lang)}</span>
        </button>
      </div>

      {/* ── Info card ────────────────────────────────────────────────── */}
      <div className="sites-info-card">
        <div className="sites-info-icon">
          <Info size={16} />
        </div>
        <div className="sites-info-text">
          <span className="sites-info-title">
            {engine === 'ytdlp'
              ? t('sitesInfoTitle', lang)
              : (lang === 'en' ? 'gallery-dl Supported Sites' : 'Поддерживаемые сайты gallery-dl')}
          </span>
          <span className="sites-info-desc">
            {engine === 'ytdlp'
              ? t('sitesInfoDesc', lang)
              : (lang === 'en' ? 'gallery-dl extractors for imageboards, manga, art archives, and social galleries' : 'Экстракторы для имиджборд, архивов артов, манги, комиксов и галерей соцсетей')}
          </span>
        </div>
        <a
          href="#"
          className="sites-info-link"
          onClick={(e) => {
            e.preventDefault()
            const url = engine === 'ytdlp'
              ? 'https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md'
              : 'https://github.com/mikf/gallery-dl/blob/master/docs/supportedsites.md'
            window.api.openExternal?.(url)
          }}
        >
          <ExternalLink size={13} />
          GitHub
        </a>
      </div>

      {/* ── Search + Filter row ──────────────────────────────────────── */}
      <div className="sites-toolbar">
        <div className="sites-search-wrap">
          <Search size={15} className="sites-search-icon" />
          <input
            type="text"
            className="sites-search-input"
            placeholder={t('searchSitesPlaceholder', lang) || t('sitesSearchPlaceholder', lang)}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button className="sites-search-clear" onClick={() => setQuery('')}>
              <X size={13} />
            </button>
          )}
        </div>

        <div className="sites-filters">
          {engine === 'ytdlp' ? (
            <>
              <button
                className={`sites-filter-btn ${filterBroken ? 'is-active-broken' : ''}`}
                onClick={() => setFilterBroken((v) => !v)}
                title={t('sitesBroken', lang)}
              >
                <AlertTriangle size={13} />
                <span>{t('sitesBroken', lang)}</span>
                {!filterBroken && <span className="sites-filter-count">{brokenCount}</span>}
              </button>
              <button
                className={`sites-filter-btn ${filterNetrc ? 'is-active-netrc' : ''}`}
                onClick={() => setFilterNetrc((v) => !v)}
                title={t('sitesNetrc', lang)}
              >
                <Key size={13} />
                <span>{t('sitesNetrc', lang)}</span>
                {!filterNetrc && <span className="sites-filter-count">{netrcCount}</span>}
              </button>
            </>
          ) : (
            <button
              className={`sites-filter-btn ${filterAuth ? 'is-active-netrc' : ''}`}
              onClick={() => setFilterAuth((v) => !v)}
              title={lang === 'en' ? 'Requires / Supports Auth' : 'Требует / Поддерживает вход'}
            >
              <Key size={13} />
              <span>{lang === 'en' ? 'Auth Supported' : 'С авторизацией'}</span>
              {!filterAuth && <span className="sites-filter-count">{authCount}</span>}
            </button>
          )}
        </div>
      </div>

      {/* ── Content ──────────────────────────────────────────────────── */}
      {loading && (
        <div className="sites-state-box">
          <div className="spinner" style={{ width: 26, height: 26 }} />
          <span>{t('sitesLoading', lang)}</span>
        </div>
      )}

      {!loading && error && (
        <div className="sites-state-box sites-error">
          <AlertTriangle size={28} />
          <span>{t('sitesError', lang)}</span>
          <span className="sites-error-detail">{error}</span>
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="sites-state-box">
          <Globe size={36} style={{ opacity: 0.3 }} />
          <span style={{ fontWeight: 500 }}>{t('sitesNoResults', lang)}</span>
          {query && (
            <span className="settings-subtitle">
              {t('sitesNoResultsDesc', lang, { query })}
            </span>
          )}
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="sites-grid">
          {filtered.map((site) => (
            <div
              key={site.category ? `${site.category}-${site.name}` : site.name}
              className={`site-card ${site.isBroken ? 'site-card-broken' : ''}`}
              title={site.domain ? `${site.name} (${site.domain})` : site.name}
            >
              <div className="site-card-title-wrap">
                <span className="site-card-name">{site.name}</span>
                {site.domain && (
                  <span className="site-card-domain">{site.domain}</span>
                )}
              </div>
              <div className="site-card-badges">
                {site.isBroken && (
                  <span className="site-badge site-badge-broken">
                    <AlertTriangle size={10} />
                    {t('sitesBroken', lang)}
                  </span>
                )}
                {site.netrc && (
                  <span className="site-badge site-badge-netrc" title={`netrc: ${site.netrc}`}>
                    <Key size={10} />
                    {t('sitesNetrc', lang)}
                  </span>
                )}
                {site.hasAuth && (
                  <span className="site-badge site-badge-netrc" title={lang === 'en' ? 'Supports Account Authorization' : 'Поддерживает авторизацию'}>
                    <Key size={10} />
                    Auth
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
