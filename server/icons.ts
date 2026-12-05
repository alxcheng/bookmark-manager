import type { Connect, Plugin } from 'vite'
import { isIP } from 'node:net'
import { lookup } from 'node:dns/promises'

type Hit = { type: string; body: Buffer }
type Candidate = { href: string; size: number }

const cache = new Map<string, { at: number; hit: Hit | null }>()
const inflight = new Map<string, Promise<Hit | null>>()
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'
const MAX = 1_500_000

function privateAddress(ip: string) {
  if (isIP(ip) === 6) return ip === '::1' || /^f[cd]/i.test(ip) || /^fe80/i.test(ip) || ip.startsWith('::ffff:') && privateAddress(ip.slice(7))
  const [a, b] = ip.split('.').map(Number)
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

async function allowed(u: URL) {
  if (!/^https?:$/.test(u.protocol)) return false
  if (u.hostname === 'localhost' || u.hostname.endsWith('.local')) return false
  try {
    const { address } = await lookup(u.hostname)
    return !privateAddress(address)
  } catch {
    return false
  }
}

async function get(url: string, accept: string) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 6000)
  try {
    let cur = url
    for (let hop = 0; hop < 5; hop++) {
      if (!(await allowed(new URL(cur)))) return null
      const res = await fetch(cur, { headers: { 'user-agent': UA, accept }, redirect: 'manual', signal: ctrl.signal })
      const loc = res.headers.get('location')
      if (res.status >= 300 && res.status < 400 && loc) {
        cur = new URL(loc, cur).href
        continue
      }
      if (!res.ok) return null
      const len = Number(res.headers.get('content-length') ?? 0)
      if (len > MAX) return null
      const body = Buffer.from(await res.arrayBuffer())
      if (!body.length || body.length > MAX) return null
      return { url: cur, type: res.headers.get('content-type') ?? '', body }
    }
    return null
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}

const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(2).find((v) => v != null)

function sizeOf(sizes: string | undefined, href: string) {
  if (/\.svg(\?|$)/i.test(href) || sizes === 'any') return 512
  const nums = (sizes ?? '').match(/\d+/g)?.map(Number) ?? []
  return nums.length ? Math.max(...nums) : 0
}

async function candidates(page: URL): Promise<Candidate[]> {
  const out: Candidate[] = []
  const doc = await get(page.href, 'text/html')
  if (doc && /html/i.test(doc.type)) {
    const html = doc.body.toString('utf8').slice(0, 400_000)
    const base = new URL(attr(html.match(/<base\b[^>]*>/i)?.[0] ?? '', 'href') ?? doc.url, doc.url)
    for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
      const rel = (attr(tag, 'rel') ?? '').toLowerCase()
      const href = attr(tag, 'href')
      if (!href) continue
      if (rel.includes('manifest')) {
        const m = await get(new URL(href, base).href, 'application/json')
        try {
          const json = JSON.parse(m?.body.toString('utf8') ?? '')
          for (const icon of json.icons ?? []) {
            if (icon.src && !/monochrome/.test(icon.purpose ?? '')) {
              out.push({ href: new URL(icon.src, m!.url).href, size: sizeOf(icon.sizes, icon.src) - (/maskable/.test(icon.purpose ?? '') ? 1 : 0) })
            }
          }
        } catch {}
        continue
      }
      if (!/\bicon\b|apple-touch-icon|fluid-icon/.test(rel) || rel.includes('mask-icon')) continue
      const size = sizeOf(attr(tag, 'sizes'), href) || (rel.includes('apple-touch') ? 180 : rel.includes('fluid') ? 512 : 32)
      out.push({ href: new URL(href, base).href, size })
    }
  }
  out.push({ href: new URL('/apple-touch-icon.png', page).href, size: 179 })
  out.push({ href: new URL('/favicon.ico', page).href, size: 16 })
  const seen = new Set<string>()
  return out
    .filter((c) => !seen.has(c.href) && seen.add(c.href))
    .sort((a, b) => Math.min(b.size, 512) - Math.min(a.size, 512))
}

async function find(page: URL): Promise<Hit | null> {
  for (const c of await candidates(page)) {
    const u = new URL(c.href)
    if (!(await allowed(u))) continue
    const r = await get(u.href, 'image/*')
    if (!r) continue
    const svg = /svg/i.test(r.type) || /^\s*(<\?xml|<svg)/.test(r.body.subarray(0, 100).toString())
    if (!svg && !/^image\//i.test(r.type) && !/icon|octet/i.test(r.type)) continue
    if (/html/i.test(r.type)) continue
    return { type: svg ? 'image/svg+xml' : r.type.startsWith('image/') ? r.type : 'image/x-icon', body: r.body }
  }
  return null
}

const handler: Connect.NextHandleFunction = async (req, res, next) => {
  if (!req.url?.startsWith('/__icon')) return next()
  let page: URL
  try {
    page = new URL(new URL(req.url, 'http://local').searchParams.get('url') ?? '')
  } catch {
    res.statusCode = 400
    return res.end()
  }
  if (!(await allowed(page))) {
    res.statusCode = 404
    return res.end()
  }
  const key = page.origin
  const fresh = new URL(req.url, 'http://local').searchParams.has('fresh')
  const cached = fresh ? undefined : cache.get(key)
  let hit: Hit | null
  if (cached && Date.now() - cached.at < (cached.hit ? 86_400_000 : 3_600_000)) hit = cached.hit
  else {
    let p = inflight.get(key)
    if (!p) {
      p = find(new URL('/', page)).catch(() => null)
      inflight.set(key, p)
    }
    hit = await p
    inflight.delete(key)
    cache.set(key, { at: Date.now(), hit })
  }
  if (!hit) {
    res.statusCode = 404
    res.setHeader('cache-control', 'max-age=3600')
    return res.end()
  }
  res.setHeader('content-type', hit.type)
  res.setHeader('cache-control', 'public, max-age=604800')
  res.setHeader('x-content-type-options', 'nosniff')
  if (hit.type.includes('svg')) res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'")
  res.end(hit.body)
}

export function iconServer(): Plugin {
  return {
    name: 'icon-server',
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}
