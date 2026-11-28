import { app, shell, safeStorage } from 'electron'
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
    credentialFields: [
      { key: 'cookie', label: 'Cookie PHPSESSID (или весь Netscape cookie)', type: 'textarea', placeholder: 'Вставьте PHPSESSID или текст файла cookies.txt' },
      { key: 'username', label: 'Имя пользователя (опционально)', type: 'text' }
    ],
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
    authTypes: ['browser', 'credentials'],
    credentialFields: [
      { key: 'cookie', label: 'Cookie FANBOXSESSID (или весь Netscape cookie)', type: 'textarea', placeholder: 'Вставьте FANBOXSESSID или текст файла cookies.txt' }
    ],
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
    credentialFields: [
      { key: 'cookie', label: 'Cookie session (или весь Netscape cookie)', type: 'textarea', placeholder: 'Вставьте session или текст файла cookies.txt' }
    ],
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
    authTypes: ['browser', 'credentials'],
    credentialFields: [
      { key: 'cookie', label: 'Cookies (Netscape cookies.txt)', type: 'textarea', placeholder: 'Вставьте содержимое cookies.txt' }
    ],
    targetCookies: ['ipb_member_id', 'ipb_pass_hash', 'igneous']
  },
  furaffinity: {
    id: 'furaffinity',
    name: 'FurAffinity',
    category: 'Art & Community',
    icon: 'Users',
    domain: '.furaffinity.net',
    loginUrl: 'https://www.furaffinity.net/login/',
    authTypes: ['browser', 'credentials'],
    credentialFields: [
      { key: 'cookie', label: 'Cookies a/b (или Netscape cookies.txt)', type: 'textarea', placeholder: 'Вставьте содержимое cookies.txt' }
    ],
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
        loginUrl: def.loginUrl || null,
        authTypes: def.authTypes,
        credentialFields: def.credentialFields || [],
        isLoggedIn,
        username: st.username || cred.username || cred.user_id || null,
        authType: st.authType || (hasCookieFile ? 'cookies' : (hasCreds ? 'credentials' : null)),
        browser: st.browser || null,
        lastLogin: st.lastLogin || null,
        cookieFileExists: hasCookieFile
      }
    })
  }

  getCookiesPath(serviceId) {
    const file = join(this.cookiesDir, `${serviceId}.txt`)
    return existsSync(file) ? file : null
  }

  getBrowserSource(serviceId) {
    const statuses = this._readStatus()
    const st = statuses[serviceId]
    if (st && st.authType === 'browser' && st.browser) {
      return st.browser
    }
    return null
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

  // ─── External Default Browser Login & Session Binding ──────────────────────
  async openExternalLogin(serviceId) {
    const def = SUPPORTED_SERVICES[serviceId]
    if (!def || !def.loginUrl) {
      return { success: false, error: 'Service does not have a web login URL' }
    }
    try {
      await shell.openExternal(def.loginUrl)
      return { success: true, url: def.loginUrl }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  connectBrowserSession(serviceId, browserName) {
    if (!serviceId || !browserName || !browserName.trim()) {
      return { success: false, error: 'Browser is not specified' }
    }
    const cleanBrowser = browserName.trim().toLowerCase()
    const labels = {
      chrome: 'Google Chrome',
      edge: 'Microsoft Edge',
      firefox: 'Mozilla Firefox',
      brave: 'Brave',
      opera: 'Opera',
      vivaldi: 'Vivaldi',
      safari: 'Safari'
    }
    const statuses = this._readStatus()
    statuses[serviceId] = {
      isLoggedIn: true,
      authType: 'browser',
      browser: cleanBrowser,
      username: labels[cleanBrowser] || cleanBrowser,
      lastLogin: new Date().toISOString()
    }
    this._writeStatus(statuses)
    return { success: true, browser: cleanBrowser }
  }

  importCookieFile(serviceId, filePath) {
    if (!serviceId || !filePath || !existsSync(filePath)) {
      return { success: false, error: 'Cookie file not found' }
    }
    try {
      const content = readFileSync(filePath, 'utf-8')
      if (!content || !content.trim()) {
        return { success: false, error: 'Cookie file is empty' }
      }
      this._ensureDirs()
      const destFile = join(this.cookiesDir, `${serviceId}.txt`)
      writeFileSync(destFile, content, 'utf-8')

      const statuses = this._readStatus()
      statuses[serviceId] = {
        isLoggedIn: true,
        authType: 'cookies',
        username: 'cookies.txt',
        lastLogin: new Date().toISOString()
      }
      this._writeStatus(statuses)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // ─── OAuth CLI Flow via Default System Browser (gallery-dl oauth:<service>) ─
  async loginOAuth(serviceId) {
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

      const cleanup = () => {
        if (proc && !proc.killed) {
          try { proc.kill() } catch {}
        }
      }

      const handleOutput = (chunk) => {
        const text = chunk.toString()
        const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i)
        if (urlMatch && !capturedUrl) {
          capturedUrl = urlMatch[0]
          shell.openExternal(capturedUrl).catch(() => {})
        }
      }

      proc.stdout.on('data', handleOutput)
      proc.stderr.on('data', handleOutput)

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
