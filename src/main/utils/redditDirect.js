import https from 'https'
import { existsSync, readFileSync } from 'fs'

/**
 * Direct Reddit post extractor via Node.js native HTTPS.
 * Resolves gallery and media items directly, completely bypassing Python/Fastly TLS blocks.
 */
export async function fetchRedditDirect(url, accountManager) {
  const m = url.match(/\/comments\/([a-zA-Z0-9]+)/i)
  if (!m) return { success: false, error: 'Не удалось определить ID поста Reddit' }
  const postId = m[1]

  let cookieHeader = ''
  const cookiePath = accountManager?.getCookiesPath?.('reddit')
  if (cookiePath && existsSync(cookiePath)) {
    try {
      const raw = readFileSync(cookiePath, 'utf-8')
      cookieHeader = raw
        .split('\n')
        .filter((l) => l && !l.startsWith('#'))
        .map((l) => {
          const parts = l.split('\t')
          return parts.length >= 7 ? `${parts[5]}=${parts[6].trim()}` : ''
        })
        .filter(Boolean)
        .join('; ')
    } catch {}
  }

  const endpoint = `https://www.reddit.com/comments/${postId}/.json?limit=0&raw_json=1`
  const CHROME_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

  return new Promise((resolve) => {
    const req = https.get(
      endpoint,
      {
        headers: {
          'User-Agent': CHROME_UA,
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          Accept: 'application/json, text/plain, */*',
          'Accept-Language': 'en-US,en;q=0.9',
          Referer: 'https://www.reddit.com/'
        }
      },
      (res) => {
        let body = ''
        res.on('data', (chunk) => (body += chunk))
        res.on('end', () => {
          try {
            if (res.statusCode === 403 || res.statusCode === 401) {
              return resolve({
                success: false,
                error:
                  'Доступ к посту Reddit ограничен (HTTP ' +
                  res.statusCode +
                  '). Войдите в Reddit во вкладке «Настройки -> Аккаунты и Вход» или вставьте cookie reddit_session.'
              })
            }
            if (res.statusCode !== 200) {
              return resolve({
                success: false,
                error: `Reddit вернул ошибку HTTP ${res.statusCode}`
              })
            }

            const parsed = JSON.parse(body)
            const post = parsed?.[0]?.data?.children?.[0]?.data
            if (!post) {
              return resolve({ success: false, error: 'Пост Reddit не найден или удален' })
            }

            const previewItems = []
            if (post.is_gallery && post.media_metadata) {
              const galleryOrder = post.gallery_data?.items || []
              const orderedIds =
                galleryOrder.length > 0
                  ? galleryOrder.map((it) => it.media_id)
                  : Object.keys(post.media_metadata)

              for (const mid of orderedIds) {
                const meta = post.media_metadata[mid]
                if (!meta || !meta.s) continue
                const directUrl = (meta.s.gif || meta.s.u || meta.s.mp4 || '').replace(/&amp;/g, '&')
                let ext = 'jpg'
                if (meta.m) {
                  ext = meta.m.split('/')[1] || 'jpg'
                } else if (meta.s.gif) {
                  ext = 'gif'
                } else if (meta.s.mp4) {
                  ext = 'mp4'
                }
                if (directUrl) {
                  previewItems.push({
                    url: directUrl,
                    filename: mid,
                    extension: ext,
                    width: meta.s.x || null,
                    height: meta.s.y || null
                  })
                }
              }
            } else if (post.url_overridden_by_dest) {
              const u = post.url_overridden_by_dest
              let ext = 'jpg'
              const extMatch = u.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)
              if (extMatch) ext = extMatch[1]
              previewItems.push({
                url: u,
                filename: postId,
                extension: ext
              })
            }

            if (previewItems.length === 0) {
              return resolve({
                success: false,
                error: 'Медиафайлы не найдены в посте Reddit'
              })
            }

            const title = post.title || 'Reddit Gallery'
            const uploader = post.author || post.subreddit || ''
            const thumbnail = previewItems[0]?.url || post.thumbnail || null

            resolve({
              success: true,
              data: {
                engine: 'gallery-dl',
                isGallery: previewItems.length > 1,
                category: 'reddit',
                subcategory: post.subreddit || 'post',
                title,
                uploader,
                thumbnail,
                galleryCount: previewItems.length,
                hasUgoira: false,
                isManga: false,
                tags: post.link_flair_text ? [post.link_flair_text] : [],
                description: post.selftext
                  ? post.selftext.length > 250
                    ? post.selftext.substring(0, 250) + '...'
                    : post.selftext
                  : '',
                previewItems: previewItems.slice(0, 40).map((it, idx) => ({
                  index: idx + 1,
                  url: it.url,
                  thumbnail: it.url,
                  filename: it.filename || `item_${idx + 1}`,
                  extension: it.extension || 'jpg',
                  width: it.width,
                  height: it.height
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
            resolve({ success: false, error: `Ошибка разбора данных Reddit: ${e.message}` })
          }
        })
      }
    )

    req.on('error', (err) => {
      resolve({ success: false, error: `Ошибка сетевого запроса к Reddit: ${err.message}` })
    })
  })
}
