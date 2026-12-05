import https from 'https'
import http from 'http'
import { URL } from 'url'

/**
 * Engine router: analyzes URL and determines whether yt-dlp or gallery-dl is best suited.
 */

const GALLERY_DOMAINS = [
  // Art & Pixiv
  'pixiv.net',
  'fanbox.cc',
  'pximg.net',
  'booth.pm',

  // Boorus
  'danbooru.donmai.us',
  'gelbooru.com',
  'rule34.xxx',
  'e621.net',
  'e926.net',
  'sankakucomplex.com',
  'safebooru.org',
  'konachan.com',
  'yande.re',
  'aibooru.online',
  'derpibooru.org',
  'tbib.org',

  // Manga & Doujinshi
  'mangadex.org',
  'webtoons.com',
  'dynasty-scans.com',
  'exhentai.org',
  'e-hentai.org',
  'nhentai.net',

  // Art Portfolios
  'deviantart.com',
  'artstation.com',
  'furaffinity.net',
  'hentaifoundry.com',
  'zerochan.net',

  // Creator Platforms & Archives
  'kemono.su',
  'coomer.su',
  'patreon.com',
  'fantia.jp',
  'subscribestar.adult',
  'subscribestar.com',
  'gumroad.com',

  // Photos & Wallpapers
  'wallhaven.cc',
  'flickr.com',
  'pinterest.com',
  'pin.it',
  'imgur.com',
  '500px.com',
  'unsplash.com',

  // Imageboards
  '4channel.org',
  '4chan.org',
  '2ch.hk'
]

const YTDLP_DOMAINS = [
  'youtube.com',
  'youtu.be',
  'rutube.ru',
  'vk.com',
  'vkvideo.ru',
  'twitch.tv',
  'vimeo.com',
  'soundcloud.com',
  'bilibili.com',
  'tiktok.com',
  'dailymotion.com'
]

const SOCIAL_MIXED_DOMAINS = [
  'x.com',
  'twitter.com',
  'instagram.com',
  'reddit.com',
  'tumblr.com',
  'bsky.app',
  'bluesky.app'
]

export function detectEngine(url = '', preferredEngine = 'auto') {
  if (preferredEngine && preferredEngine !== 'auto') {
    return preferredEngine
  }

  const cleanUrl = url.trim().toLowerCase()

  // 1. Direct check against dedicated gallery sites
  for (const domain of GALLERY_DOMAINS) {
    if (cleanUrl.includes(domain)) {
      return 'gallery-dl'
    }
  }

  // 2. Direct check against dedicated video sites
  for (const domain of YTDLP_DOMAINS) {
    if (cleanUrl.includes(domain)) {
      return 'yt-dlp'
    }
  }

  // 3. Social networks with mixed media: inspect path
  for (const domain of SOCIAL_MIXED_DOMAINS) {
    if (cleanUrl.includes(domain)) {
      // Explicit video indicator (e.g. x.com/.../status/.../video/1)
      if (cleanUrl.includes('/video/')) {
        return 'cascade-ytdlp-first'
      }
      // Photo indicators
      if (cleanUrl.includes('/photo/') || cleanUrl.includes('/media') || cleanUrl.includes('/status/') || cleanUrl.includes('/p/')) {
        return 'cascade-gallery-first'
      }
      return 'cascade-ytdlp-first'
    }
  }

  // 4. Default: try yt-dlp first, then cascade to gallery-dl
  return 'auto'
}

/**
 * Resolves redirect chains for shortened URLs (Reddit /s/, t.co, pin.it, vm.tiktok.com, etc.)
 * Returns { url: string, error?: string }
 */
export async function resolveShareUrl(targetUrl, lang = 'ru') {
  if (!targetUrl || typeof targetUrl !== 'string') return { url: targetUrl }
  const clean = targetUrl.trim()
  const isEn = lang === 'en'

  // 1. Check Reddit share links
  const redditMatch = clean.match(/reddit\.com\/(?:r|u|user)\/([^/?#]+)\/s\/([a-zA-Z0-9]+)/i)
  if (redditMatch) {
    const subreddit = redditMatch[1]
    const code = redditMatch[2]
    if (code.length < 10) {
      return {
        url: clean,
        error: isEn
          ? `Incomplete or broken Reddit link (code "${code}" has ${code.length} chars instead of 10). Reddit redirects it to the r/${subreddit} feed. Copy the link again or paste a direct post URL (reddit.com/r/.../comments/...).`
          : `Ссылка Reddit неполная или повреждена (код «${code}» содержит ${code.length} симв. вместо 10). Reddit перенаправляет её на общую ленту сабреддита r/${subreddit}. Скопируйте ссылку заново или вставьте прямую ссылку на пост (reddit.com/r/.../comments/...).`
      }
    }
  }

  // 2. Shortlink patterns
  const SHORTLINK_PATTERNS = [
    /reddit\.com\/(?:r|u|user)\/[^/?#]+\/s\/[a-zA-Z0-9]+/i,
    /redd\.it\//i,
    /t\.co\//i,
    /pin\.it\//i,
    /bit\.ly\//i,
    /vm\.tiktok\.com\//i,
    /vt\.tiktok\.com\//i,
    /youtu\.be\//i
  ]

  const isShortlink = SHORTLINK_PATTERNS.some((p) => p.test(clean))
  if (!isShortlink) {
    return { url: clean }
  }

  // Follow up to 3 redirects
  let current = clean
  for (let i = 0; i < 3; i++) {
    try {
      const u = new URL(current)
      const client = u.protocol === 'https:' ? https : http
      const nextUrl = await new Promise((resolve) => {
        const req = client.get(
          u,
          {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            },
            timeout: 5000
          },
          (res) => {
            if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
              const loc = new URL(res.headers.location, current).toString()
              res.resume()
              resolve(loc)
            } else {
              res.resume()
              resolve(null)
            }
          }
        )
        req.on('error', () => resolve(null))
        req.on('timeout', () => {
          req.destroy()
          resolve(null)
        })
      })

      if (!nextUrl || nextUrl === current) break
      current = nextUrl
    } catch {
      break
    }
  }

  // If resolved to a bare subreddit root (e.g. https://www.reddit.com/r/keyholdercaptions/ or without /comments/)
  const bareSubreddit = current.match(/reddit\.com\/r\/([^/?#]+)\/?$/i)
  if (bareSubreddit) {
    return {
      url: current,
      error: isEn
        ? `Link points to the subreddit root (r/${bareSubreddit[1]}) instead of a specific post. The post may have been deleted or the link is broken. Paste a direct post URL (reddit.com/r/.../comments/...).`
        : `Ссылка ведёт на главную страницу сабреддита (r/${bareSubreddit[1]}), а не на конкретный пост. Возможно, публикация была удалена или ссылка повреждена. Вставьте прямую ссылку на пост (reddit.com/r/.../comments/...).`
    }
  }

  return { url: current }
}
