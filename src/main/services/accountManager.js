import { app, BrowserWindow, session, safeStorage } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'fs'
import { spawn } from 'child_process'
import { URL } from 'url'
import https from 'https'

// ─── Supported Services Definitions ──────────────────────────────────────────
export const SUPPORTED_SERVICES = {
  pixiv: {
    id: 'pixiv',
    name: 'Pixiv',
    category: 'Art & Manga',
    icon: 'Sparkles',
    domain: '.pixiv.net',
    loginUrl: 'https://accounts.pixiv.net/login',
    authTypes: ['browser', 'oauth', 'credentials'],
    targetCookies: ['PHPSESSID'],
    requiresReferer: true
  },
  twitter: {
    id: 'twitter',
    name: 'X (Twitter)',
    category: 'Social Media',
    icon: 'Twitter',
    domain: '.x.com',
    fallbackDomains: ['.twitter.com'],
    loginUrl: 'https://x.com/i/flow/login',
    authTypes: ['browser', 'credentials'],
    credentialFields: [
      { key: 'cookie', label: 'Cookie auth_token (или весь Netscape cookie)', type: 'textarea', placeholder: 'Вставьте auth_token или файл cookies' },
      { key: 'username', label: 'Имя пользователя (опционально)', type: 'text' }
    ],
    targetCookies: ['auth_token', 'ct0']
  },
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    category: 'Social Media',
    icon: 'Instagram',
    domain: '.instagram.com',
    loginUrl: 'https://www.instagram.com/accounts/login/',
    authTypes: ['browser', 'credentials'],
    credentialFields: [
      { key: 'cookie', label: 'Cookie sessionid (или весь Netscape cookie)', type: 'textarea', placeholder: 'Вставьте sessionid или файл cookies' },
      { key: 'username', label: 'Имя пользователя (опционально)', type: 'text' }
    ],
    targetCookies: ['sessionid']
  },
  patreon: {
    id: 'patreon',
    name: 'Patreon',
    category: 'Creator Platform',
    icon: 'Heart',
    domain: '.patreon.com',
    loginUrl: 'https://www.patreon.com/login',
    authTypes: ['browser', 'credentials'],
    credentialFields: [
      { key: 'cookie', label: 'Cookie session_id (или весь Netscape cookie)', type: 'textarea', placeholder: 'Вставьте session_id или файл cookies' },
      { key: 'username', label: 'Имя пользователя (опционально)', type: 'text' }
    ],
    targetCookies: ['session_id']
  },
  fanbox: {
    id: 'fanbox',
    name: 'Pixiv FANBOX',
    category: 'Creator Platform',
    icon: 'Package',
    domain: '.fanbox.cc',
    fallbackDomains: ['.pixiv.net'],
    loginUrl: 'https://fanbox.cc/auth/login',
    authTypes: ['browser'],
    targetCookies: ['FANBOXSESSID', 'PHPSESSID']
  },
  kemono: {
    id: 'kemono',
    name: 'Kemono & Coomer',
    category: 'Archives',
    icon: 'Layers',
    domain: '.kemono.su',
    fallbackDomains: ['.coomer.su'],
    loginUrl: 'https://kemono.su/account/login',
    authTypes: ['browser', 'credentials'],
    targetCookies: ['session']
  },
  danbooru: {
    id: 'danbooru',
    name: 'Danbooru',
    category: 'Booru',
    icon: 'Image',
    authTypes: ['credentials'],
    credentialFields: [
      { key: 'username', label: 'Username', type: 'text' },
      { key: 'api_key', label: 'API Key', type: 'password' }
    ]
  },
  gelbooru: {
    id: 'gelbooru',
    name: 'Gelbooru / Rule34',
    category: 'Booru',
    icon: 'Image',
    authTypes: ['credentials'],
    credentialFields: [
      { key: 'user_id', label: 'User ID', type: 'text' },
      { key: 'api_key', label: 'API Key', type: 'password' }
    ]
  },
  e621: {
    id: 'e621',
    name: 'e621',
    category: 'Booru',
    icon: 'Image',
    authTypes: ['credentials'],
    credentialFields: [
      { key: 'username', label: 'Username', type: 'text' },
      { key: 'api_key', label: 'API Key', type: 'password' }
    ]
  },
  wallhaven: {
    id: 'wallhaven',
    name: 'Wallhaven',
    category: 'Wallpapers',
    icon: 'Image',
    authTypes: ['credentials'],
    credentialFields: [
      { key: 'api_key', label: 'API Key', type: 'password' }
    ]
  },
  deviantart: {
    id: 'deviantart',
    name: 'DeviantArt',
    category: 'Art & Design',
    icon: 'Sparkles',
    domain: '.deviantart.com',
    loginUrl: 'https://www.deviantart.com/users/login',
    authTypes: ['oauth', 'browser']
  },
  reddit: {
    id: 'reddit',
    name: 'Reddit',
    category: 'Social Media',
    icon: 'MessageSquare',
    domain: '.reddit.com',
    fallbackDomains: ['.reddit.com', 'reddit.com', 'www.reddit.com'],
    loginUrl: 'https://www.reddit.com/login/',
    authTypes: ['browser', 'credentials'],
    credentialFields: [
      {
        key: 'cookie',
        label: 'Cookie reddit_session (или весь Netscape cookie)',
        type: 'textarea',
        placeholder: 'Вставьте значение reddit_session или весь текст cookie-файла'
      },
      {
        key: 'username',
        label: 'Имя пользователя (опционально)',
        type: 'text',
        placeholder: 'u/username'
      }
    ],
    targetCookies: ['reddit_session']
  },
  exhentai: {
    id: 'exhentai',
    name: 'ExHentai / E-Hentai',
    category: 'Manga & Doujinshi',
    icon: 'BookOpen',
    domain: '.exhentai.org',
    fallbackDomains: ['.e-hentai.org'],
    loginUrl: 'https://e-hentai.org/bounce_login.php',
    authTypes: ['browser'],
    targetCookies: ['ipb_member_id', 'ipb_pass_hash', 'igneous']
  },
  furaffinity: {
    id: 'furaffinity',
    name: 'FurAffinity',
    category: 'Art & Community',
    icon: 'Users',
    domain: '.furaffinity.net',
    loginUrl: 'https://www.furaffinity.net/login/',
    authTypes: ['browser'],
    targetCookies: ['a', 'b']
  }
}

export class AccountManager {
  constructor(binaryManager) {
    this.binaryManager = binaryManager
    this.authDir = join(app.getPath('userData'), 'auth')
    this.cookiesDir = join(this.authDir, 'cookies')
    this.credentialsFile = join(this.authDir, 'credentials.enc.json')
    this.statusFile = join(this.authDir, 'accounts.json')

    this._ensureDirs()
  }

  _ensureDirs() {
    if (!existsSync(this.authDir)) mkdirSync(this.authDir, { recursive: true })
    if (!existsSync(this.cookiesDir)) mkdirSync(this.cookiesDir, { recursive: true })
  }

  // ─── Encrypted Credentials Storage ──────────────────────────────────────────
  _readCredentials() {
    this._ensureDirs()
    if (!existsSync(this.credentialsFile)) return {}
    try {
      const raw = readFileSync(this.credentialsFile, 'utf-8')
      if (safeStorage.isEncryptionAvailable()) {
        const decrypted = safeStorage.decryptString(Buffer.from(raw, 'base64'))
        return JSON.parse(decrypted)
      } else {
        // Fallback Base64
        return JSON.parse(Buffer.from(raw, 'base64').toString('utf-8'))
      }
    } catch (e) {
      console.warn('Failed to read encrypted credentials:', e.message)
      return {}
    }
  }

  _writeCredentials(data) {
    this._ensureDirs()
    try {
      const jsonStr = JSON.stringify(data, null, 2)
      let out
      if (safeStorage.isEncryptionAvailable()) {
        out = safeStorage.encryptString(jsonStr).toString('base64')
      } else {
        out = Buffer.from(jsonStr, 'utf-8').toString('base64')
      }
      writeFileSync(this.credentialsFile, out, 'utf-8')
    } catch (e) {
      console.error('Failed to write encrypted credentials:', e.message)
    }
  }

  // ─── Status Metadata Storage ────────────────────────────────────────────────
  _readStatus() {
    this._ensureDirs()
    if (!existsSync(this.statusFile)) return {}
    try {
      return JSON.parse(readFileSync(this.statusFile, 'utf-8'))
    } catch {
      return {}
    }
  }

  _writeStatus(data) {
    this._ensureDirs()
    try {
      writeFileSync(this.statusFile, JSON.stringify(data, null, 2), 'utf-8')
    } catch (e) {
      console.error('Failed to write account status:', e.message)
    }
  }

  // ─── Public API ─────────────────────────────────────────────────────────────
  listAccounts() {
    const statuses = this._readStatus()
    const credentials = this._readCredentials()

    return Object.entries(SUPPORTED_SERVICES).map(([id, def]) => {
      const st = statuses[id] || {}
      const cred = credentials[id] || {}
      const cookiePath = this.getCookiesPath(id)
      const hasCookieFile = cookiePath ? existsSync(cookiePath) : false
      const hasCreds = Boolean(cred && Object.keys(cred).length > 0)

      const isLoggedIn = Boolean(st.isLoggedIn || hasCookieFile || hasCreds)

      return {
        id,
        name: def.name,
        category: def.category,
        icon: def.icon,
        authTypes: def.authTypes,
        credentialFields: def.credentialFields || [],
        isLoggedIn,
        username: st.username || cred.username || cred.user_id || null,
        authType: st.authType || (hasCookieFile ? 'browser' : (hasCreds ? 'credentials' : null)),
        lastLogin: st.lastLogin || null,
        cookieFileExists: hasCookieFile
      }
    })
  }

  getCookiesPath(serviceId) {
    const file = join(this.cookiesDir, `${serviceId}.txt`)
    return existsSync(file) ? file : null
  }

  getCredentials(serviceId) {
    const all = this._readCredentials()
    return all[serviceId] || null
  }

  saveCredentials(serviceId, creds) {
    if (!serviceId) return { success: false, error: 'No serviceId' }
    const def = SUPPORTED_SERVICES[serviceId] || {}
    const all = this._readCredentials()
    all[serviceId] = { ...creds }
    this._writeCredentials(all)

    // If cookie string or file content is provided, format and write Netscape cookie file
    if (creds.cookie && creds.cookie.trim()) {
      const raw = creds.cookie.trim()
      let netscapeText = ''

      if (raw.startsWith('# Netscape') || raw.includes('\tTRUE\t') || raw.includes('\tFALSE\t')) {
        netscapeText = raw + (raw.endsWith('\n') ? '' : '\n')
      } else {
        const domain = def.domain || `.${serviceId}.com`
        const targetCookieName = (def.targetCookies && def.targetCookies[0]) || 'session'
        let token = raw

        if (token.includes('=')) {
          const matchTarget = token.match(new RegExp(`${targetCookieName}=([^;\\s]+)`, 'i'))
          if (matchTarget) {
            token = matchTarget[1]
          } else {
            const parts = token.split(';').map((p) => p.trim())
            const lines = [
              '# Netscape HTTP Cookie File',
              '# https://curl.se/docs/http-cookies.html',
              ''
            ]
            const exp = Math.floor(Date.now() / 1000) + 31536000
            for (const part of parts) {
              const eq = part.indexOf('=')
              if (eq > 0) {
                const k = part.slice(0, eq).trim()
                const v = part.slice(eq + 1).trim()
                lines.push(`${domain}\tTRUE\t/\tTRUE\t${exp}\t${k}\t${v}`)
              }
            }
            netscapeText = lines.join('\n') + '\n'
          }
        }

        if (!netscapeText) {
          const exp = Math.floor(Date.now() / 1000) + 31536000
          netscapeText = [
            '# Netscape HTTP Cookie File',
            '# https://curl.se/docs/http-cookies.html',
            '',
            `${domain}\tTRUE\t/\tTRUE\t${exp}\t${targetCookieName}\t${token}`,
            `www${domain}\tFALSE\t/\tTRUE\t${exp}\t${targetCookieName}\t${token}`
          ].join('\n') + '\n'
        }
      }

      const cFile = join(this.cookiesDir, `${serviceId}.txt`)
      writeFileSync(cFile, netscapeText, 'utf-8')
    }

    // Update status
    const statuses = this._readStatus()
    statuses[serviceId] = {
      isLoggedIn: true,
      authType: 'credentials',
      username: creds.username || creds.user_id || (creds.cookie ? 'Cookie Session' : 'API Key'),
      lastLogin: new Date().toISOString()
    }
    this._writeStatus(statuses)

    return { success: true }
  }

  logout(serviceId) {
    if (!serviceId) return { success: false }

    // 1. Remove cookies file
    const cPath = join(this.cookiesDir, `${serviceId}.txt`)
    if (existsSync(cPath)) {
      try { unlinkSync(cPath) } catch {}
    }

    // 2. Remove credentials
    const creds = this._readCredentials()
    delete creds[serviceId]
    this._writeCredentials(creds)

    // 3. Remove status
    const statuses = this._readStatus()
    delete statuses[serviceId]
    this._writeStatus(statuses)

    return { success: true }
  }

  // ─── Browser Login with Persistent Partition ────────────────────────────────
  async loginBrowser(serviceId, parentWindow) {
    const def = SUPPORTED_SERVICES[serviceId]
    if (!def || !def.loginUrl) {
      return { success: false, error: 'Service does not support browser login' }
    }

    const authPartition = `persist:gallery_auth_${serviceId}`
    const authSession = session.fromPartition(authPartition)

    const CHROME_UA =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    authSession.setUserAgent(CHROME_UA)

    // Pixiv PKCE code verifier and challenge setup
    let pixivCodeVerifier = null
    let loginSuccessResult = null

    return new Promise((resolve) => {
      let isResolved = false
      let showTimer = null
      let cookieInterval = null

      const authWin = new BrowserWindow({
        width: 580,
        height: 760,
        minWidth: 450,
        minHeight: 600,
        title: `Вход - ${def.name}`,
        backgroundColor: '#1a1a1b',
        autoHideMenuBar: true,
        show: false,
        webPreferences: {
          partition: authPartition,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: false,
          webSecurity: true
        }
      })

      authWin.webContents.setUserAgent(CHROME_UA)

      authWin.once('ready-to-show', () => {
        authWin.show()
        authWin.focus()
      })

      showTimer = setTimeout(() => {
        if (!authWin.isDestroyed() && !authWin.isVisible()) {
          authWin.show()
          authWin.focus()
        }
      }, 1500)

      const finish = async (success, payload = {}) => {
        if (isResolved) return
        isResolved = true
        if (showTimer) clearTimeout(showTimer)
        if (cookieInterval) clearInterval(cookieInterval)
        authSession.cookies.removeListener('changed', cookieListener)
        if (!authWin.isDestroyed()) {
          authWin.close()
        }
        resolve({ success, ...payload })
      }

      // Check cookies helper
      const checkTargetCookies = async () => {
        try {
          const domains = [def.domain, ...(def.fallbackDomains || [])]
          const allCookies = []

          for (const d of domains) {
            const domainCookies = await authSession.cookies.get({ domain: d.replace(/^\./, '') })
            allCookies.push(...domainCookies)
          }

          if (def.targetCookies && def.targetCookies.length > 0) {
            const hasAuth = def.targetCookies.some((target) =>
              allCookies.some((c) => c.name.toLowerCase() === target.toLowerCase() && c.value && c.value.length > 4)
            )

            if (hasAuth) {
              // Convert to Netscape format and save
              const netscapeText = this._exportToNetscape(allCookies)
              const destFile = join(this.cookiesDir, `${serviceId}.txt`)
              writeFileSync(destFile, netscapeText, 'utf-8')

              // Attempt to discover username from cookies
              let discoveredUser = null
              const userCookie = allCookies.find((c) =>
                ['user_id', 'ds_user_id', 'screen_name', 'username', 'ipb_member_id'].includes(c.name.toLowerCase())
              )
              if (userCookie) discoveredUser = userCookie.value

              const statuses = this._readStatus()
              statuses[serviceId] = {
                isLoggedIn: true,
                authType: 'browser',
                username: discoveredUser || 'Authorized User',
                lastLogin: new Date().toISOString()
              }
              this._writeStatus(statuses)

              return finish(true, { message: 'Successfully logged in!', username: discoveredUser })
            }
          }
        } catch (e) {
          console.warn('Cookie check error:', e.message)
        }
      }

      const cookieListener = () => {
        checkTargetCookies()
      }
      authSession.cookies.on('changed', cookieListener)
      cookieInterval = setInterval(checkTargetCookies, 1200)

      // Special Pixiv OAuth intercept
      if (serviceId === 'pixiv') {
        authSession.webRequest.onBeforeRequest({ urls: ['pixiv://*'] }, (details, callback) => {
          callback({ cancel: true })
          try {
            const parsed = new URL(details.url)
            const code = parsed.searchParams.get('code')
            if (code) {
              this._exchangePixivCode(code)
                .then((res) => {
                  checkTargetCookies().then(() => {
                    finish(true, { message: 'Pixiv OAuth successfully configured!', ...res })
                  })
                })
                .catch((err) => {
                  console.error('Pixiv token exchange error:', err)
                  checkTargetCookies()
                })
            }
          } catch (e) {
            console.error('Pixiv redirect parse error:', e)
          }
        })
      }

      authWin.webContents.on('did-fail-load', (e, code, desc, url) => {
        console.warn(`[BrowserLogin] did-fail-load: ${code} ${desc} for ${url}`)
        if (!authWin.isDestroyed() && !authWin.isVisible()) {
          authWin.show()
        }
      })

      authWin.webContents.on('did-finish-load', () => {
        checkTargetCookies()
      })

      authWin.webContents.on('did-navigate', () => {
        checkTargetCookies()
      })

      authWin.on('close', () => {
        clearTimeout(showTimer)
        if (cookieInterval) clearInterval(cookieInterval)
        authSession.cookies.removeListener('changed', cookieListener)
        // If closed manually, run one last check in case user logged in
        checkTargetCookies().then(() => {
          if (!isResolved) {
            finish(false, { error: 'Окно авторизации было закрыто' })
          }
        })
      })

      authWin.loadURL(def.loginUrl)
    })
  }

  // ─── OAuth CLI Flow (gallery-dl oauth:<service>) ────────────────────────────
  async loginOAuth(serviceId, parentWindow) {
    const galleryDlPath = this.binaryManager.getGalleryDlPath()
    if (!existsSync(galleryDlPath)) {
      return { success: false, error: 'gallery-dl executable not found' }
    }

    return new Promise((resolve) => {
      let proc
      try {
        proc = spawn(galleryDlPath, [`oauth:${serviceId}`], {
          windowsHide: true,
          env: {
            ...process.env,
            PYTHONIOENCODING: 'utf-8',
            LC_ALL: 'C.UTF-8',
            LANG: 'C.UTF-8'
          }
        })
      } catch (err) {
        return resolve({ success: false, error: err.message })
      }

      let capturedUrl = null
      let isDone = false

      const cleanup = () => {
        if (proc && !proc.killed) {
          try { proc.kill() } catch {}
        }
      }

      proc.stdout.on('data', (chunk) => {
        const text = chunk.toString()
        const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i)
        if (urlMatch && !capturedUrl) {
          capturedUrl = urlMatch[0]
          this._openOAuthModal(capturedUrl, serviceId, parentWindow)
        }
      })

      proc.stderr.on('data', (chunk) => {
        const text = chunk.toString()
        const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i)
        if (urlMatch && !capturedUrl) {
          capturedUrl = urlMatch[0]
          this._openOAuthModal(capturedUrl, serviceId, parentWindow)
        }
      })

      proc.on('close', (code) => {
        cleanup()
        if (code === 0) {
          const statuses = this._readStatus()
          statuses[serviceId] = {
            isLoggedIn: true,
            authType: 'oauth',
            username: 'OAuth Verified',
            lastLogin: new Date().toISOString()
          }
          this._writeStatus(statuses)
          resolve({ success: true, message: 'OAuth authorization completed!' })
        } else {
          resolve({ success: false, error: `gallery-dl exited with code ${code}` })
        }
      })
    })
  }

  _openOAuthModal(url, serviceId) {
    const CHROME_UA =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    const win = new BrowserWindow({
      width: 620,
      height: 780,
      title: `OAuth Авторизация - ${serviceId}`,
      backgroundColor: '#1a1a1b',
      autoHideMenuBar: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false
      }
    })
    win.webContents.setUserAgent(CHROME_UA)
    win.loadURL(url)
  }

  // ─── Helpers: Netscape Cookies Exporter ──────────────────────────────────────
  _exportToNetscape(cookies) {
    const lines = [
      '# Netscape HTTP Cookie File',
      '# https://curl.se/docs/http-cookies.html',
      '# This file was generated by YT-DLP & Gallery-DL Client',
      ''
    ]

    const seen = new Set()
    for (const c of cookies) {
      const domain = c.domain.startsWith('.') ? c.domain : `.${c.domain}`
      const flag = domain.startsWith('.') ? 'TRUE' : 'FALSE'
      const path = c.path || '/'
      const secure = c.secure ? 'TRUE' : 'FALSE'
      const expiry = c.expirationDate ? Math.floor(c.expirationDate) : (Math.floor(Date.now() / 1000) + 31536000)
      const name = c.name
      const value = c.value

      const key = `${domain}:${path}:${name}`
      if (seen.has(key)) continue
      seen.add(key)

      lines.push(`${domain}\t${flag}\t${path}\t${secure}\t${expiry}\t${name}\t${value}`)
    }

    return lines.join('\n') + '\n'
  }

  // ─── Pixiv OAuth Helper ─────────────────────────────────────────────────────
  async _exchangePixivCode(code) {
    // Pixiv OAuth client parameters used by mobile apps
    const postData = new URLSearchParams({
      client_id: 'MOBrBDSfdipYugOCNgrTarget9P',
      client_secret: 'lsACyCD94FhDUtGTXi3vgProblem',
      code: code,
      grant_type: 'authorization_code',
      include_policy: 'true'
    }).toString()

    return new Promise((resolve, reject) => {
      const req = https.request(
        'https://oauth.secure.pixiv.net/auth/token',
        {
          method: 'POST',
          headers: {
            'User-Agent': 'PixivAndroidApp/5.0.234 (Android 11; Pixel 5)',
            'Content-Type': 'application/x-www-form-urlencoded',
            'Content-Length': Buffer.byteLength(postData)
          }
        },
        (res) => {
          let body = ''
          res.on('data', (d) => (body += d))
          res.on('end', () => {
            try {
              const data = JSON.parse(body)
              if (data.response && data.response.refresh_token) {
                const creds = this._readCredentials()
                creds['pixiv'] = {
                  ...(creds['pixiv'] || {}),
                  refresh_token: data.response.refresh_token,
                  user_id: data.response.user?.id,
                  username: data.response.user?.account || data.response.user?.name
                }
                this._writeCredentials(creds)
                resolve({ refresh_token: data.response.refresh_token })
              } else {
                reject(new Error(data.error || 'No refresh_token returned'))
              }
            } catch (err) {
              reject(err)
            }
          })
        }
      )

      req.on('error', reject)
      req.write(postData)
      req.end()
    })
  }
}
