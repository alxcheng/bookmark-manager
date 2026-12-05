import { useEffect, useState } from 'react'
import { putBlob } from '../store/persist'

export type IconStyle = 'original' | 'dark' | 'glass'

export type Found = { src: string; size: number; local: boolean }

const STORE_KEY = 'bm:icon-sources'
const FAIL_TTL = 3 * 86_400_000

const known: Record<string, { src: string; size: number } | { failed: number }> = (() => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}')
  } catch {
    return {}
  }
})()

let saveTimer = 0
function remember(key: string, value: (typeof known)[string]) {
  known[key] = value
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => localStorage.setItem(STORE_KEY, JSON.stringify(known)), 500)
}

const busted: Record<string, number> = {}

export function forgetIcon(url: string) {
  const key = originOf(url)
  if (!key) return
  delete known[key]
  pending.delete(key)
  busted[key] = Date.now()
  localStorage.setItem(STORE_KEY, JSON.stringify(known))
}

function originOf(url: string) {
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol) ? u.origin : null
  } catch {
    return null
  }
}

function candidates(url: string, origin: string) {
  const host = new URL(origin).hostname
  return [
    { src: `/__icon?url=${encodeURIComponent(url)}${busted[origin] ? `&fresh=${busted[origin]}` : ''}`, min: 1 },
    { src: `${origin}/apple-touch-icon.png`, min: 48 },
    { src: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`, min: 17 },
    { src: `${origin}/favicon.ico`, min: 1 },
  ]
}

function probe(src: string) {
  return new Promise<number>((resolve) => {
    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    img.onload = () => resolve(img.naturalWidth || 64)
    img.onerror = () => resolve(0)
    img.src = src
  })
}

const pending = new Map<string, Promise<Found | null>>()

export function cachedIcon(url: string): Found | null | undefined {
  const key = originOf(url)
  if (!key) return null
  const k = known[key]
  if (!k) return undefined
  if ('failed' in k) return Date.now() - k.failed < FAIL_TTL ? null : undefined
  return { ...k, local: k.src.startsWith('/') }
}

export function resolveIcon(url: string): Promise<Found | null> {
  const key = originOf(url)
  if (!key) return Promise.resolve(null)
  const cached = cachedIcon(url)
  if (cached !== undefined) return Promise.resolve(cached)
  let p = pending.get(key)
  if (!p) {
    p = (async () => {
      for (const c of candidates(url, key)) {
        const size = await probe(c.src)
        if (size >= c.min) {
          remember(key, { src: c.src, size })
          return { src: c.src, size, local: c.src.startsWith('/') }
        }
      }
      remember(key, { failed: Date.now() })
      return null
    })()
    pending.set(key, p)
  }
  return p
}

export function useAutoIcon(url: string | null, epoch = 0) {
  const [found, setFound] = useState<Found | null | undefined>(() => (url ? cachedIcon(url) : null))
  useEffect(() => {
    let live = true
    if (!url) return setFound(null)
    setFound(cachedIcon(url))
    resolveIcon(url).then((f) => live && setFound(f))
    return () => {
      live = false
    }
  }, [url, epoch])
  return found
}

export type Styled = { src: string; hue: number; sat: number; light: number; full: boolean }

const styled = new Map<string, Promise<Styled | null>>()
const styledDone = new Map<string, Styled | null>()

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l * 100]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s * 100, l * 100]
}

async function process(src: string, style: Exclude<IconStyle, 'original'>): Promise<Styled | null> {
  const img = new Image()
  img.src = src
  await img.decode()
  const N = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const w0 = img.naturalWidth || N
  const h0 = img.naturalHeight || N
  const k = N / Math.max(w0, h0)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, (N - w0 * k) / 2, (N - h0 * k) / 2, w0 * k, h0 * k)
  const data = ctx.getImageData(0, 0, N, N).data

  let br = 0, bg = 0, bb = 0, bn = 0, ba = 0, ring = 0
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (x > 3 && x < N - 4 && y > 3 && y < N - 4) continue
      const i = (y * N + x) * 4
      ring++
      ba += data[i + 3]
      if (data[i + 3] > 200) {
        br += data[i]
        bg += data[i + 1]
        bb += data[i + 2]
        bn++
      }
    }
  }
  const opaqueBg = bn > ring * 0.6 && ba / ring > 180
  const bgc = opaqueBg ? [br / bn, bg / bn, bb / bn] : null

  const measure = (mask: Float32Array) => {
    let r = 0, g = 0, b = 0, w = 0, cover = 0
    let minX = N, minY = N, maxX = 0, maxY = 0
    for (let p = 0; p < N * N; p++) {
      const m = mask[p]
      if (m <= 0.15) continue
      const i = p * 4
      r += data[i] * m
      g += data[i + 1] * m
      b += data[i + 2] * m
      w += m
      cover += m
      const x = p % N
      const y = (p / N) | 0
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    const area = Math.max(1, (maxX - minX + 1) * (maxY - minY + 1))
    return { w, color: w ? [r / w, g / w, b / w] : [128, 128, 128], minX, minY, maxX, maxY, coverage: cover / area }
  }
  const separate = (bgc: number[] | null, within?: Float32Array) => {
    const mask = new Float32Array(N * N)
    for (let p = 0; p < N * N; p++) {
      const i = p * 4
      let m = within ? within[p] : data[i + 3] / 255
      if (bgc) {
        const d = Math.hypot(data[i] - bgc[0], data[i + 1] - bgc[1], data[i + 2] - bgc[2])
        m *= Math.min(1, Math.max(0, (d - 18) / 70))
      }
      mask[p] = m
    }
    return mask
  }

  let mask = separate(bgc)
  let info = measure(mask)
  if (info.w < 20) return null

  const [gh, gs, gl] = rgbToHsl(info.color[0], info.color[1], info.color[2])
  const bgHsl = bgc ? rgbToHsl(bgc[0], bgc[1], bgc[2]) : null
  let brand = bgHsl && bgHsl[1] > 25 && bgHsl[2] > 12 && bgHsl[2] < 88 ? bgHsl : gs > 25 ? [gh, gs, gl] : bgHsl && bgHsl[1] > 12 ? bgHsl : [gh, Math.min(gs, 8), 50]

  if (style === 'glass' && info.coverage > 0.55) {
    const inner = separate(info.color, mask)
    const innerInfo = measure(inner)
    if (innerInfo.w > 40 && innerInfo.w < info.w * 0.7) {
      mask = inner
      brand = gs > 12 ? [gh, gs, gl] : [gh, Math.min(gs, 8), Math.min(gl, 40)]
      info = innerInfo
    }
  }
  const { minX, minY, maxX, maxY } = info

  const out = document.createElement('canvas')
  out.width = out.height = N
  const octx = out.getContext('2d')!
  const pixels = octx.createImageData(N, N)
  const px = pixels.data
  const lum = (r: number, g: number, b: number) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  const bw = maxX - minX + 1
  const bh = maxY - minY + 1
  const full = bw > N * 0.94 && bh > N * 0.94
  for (let p = 0; p < N * N; p++) {
    const i = p * 4
    const m = mask[p]
    if (m <= 0) continue
    if (style === 'glass' && !full) {
      px[i] = px[i + 1] = px[i + 2] = 255
    } else if (style === 'glass') {
      px[i] = data[i]
      px[i + 1] = data[i + 1]
      px[i + 2] = data[i + 2]
    } else {
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const L = lum(r, g, b)
      const [, s] = rgbToHsl(r, g, b)
      if (L < 0.35 && s < 30) {
        const v = 235 - L * 60
        px[i] = px[i + 1] = px[i + 2] = v
      } else if (L < 0.3) {
        const lift = 0.3 / Math.max(L, 0.05)
        px[i] = Math.min(255, r * lift)
        px[i + 1] = Math.min(255, g * lift)
        px[i + 2] = Math.min(255, b * lift)
      } else {
        px[i] = r
        px[i + 1] = g
        px[i + 2] = b
      }
    }
    px[i + 3] = Math.round(m * 255)
  }
  octx.putImageData(pixels, 0, 0)

  const final = document.createElement('canvas')
  final.width = final.height = N
  const fctx = final.getContext('2d')!
  const target = full ? N : N * 0.74
  const s = target / Math.max(bw, bh)
  fctx.imageSmoothingQuality = 'high'
  fctx.drawImage(out, minX, minY, bw, bh, (N - bw * s) / 2, (N - bh * s) / 2, bw * s, bh * s)
  return { src: final.toDataURL('image/png'), hue: Math.round(brand[0]), sat: Math.round(brand[1]), light: Math.round(brand[2]), full }
}

export function useStyledIcon(src: string | null, style: IconStyle) {
  const key = src && style !== 'original' ? style + '|' + src : null
  const [result, setResult] = useState<Styled | null | undefined>(() => (key ? styledDone.get(key) : null))
  useEffect(() => {
    if (!key || !src || style === 'original') return setResult(null)
    if (styledDone.has(key)) return setResult(styledDone.get(key))
    let live = true
    setResult(undefined)
    let p = styled.get(key)
    if (!p) {
      p = process(src, style).catch(() => null)
      styled.set(key, p)
    }
    p.then((r) => {
      styledDone.set(key, r)
      if (live) setResult(r)
    })
    return () => {
      live = false
    }
  }, [key, src, style])
  return result
}

export function hueFor(seed: string) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h % 360
}

export function initialOf(seed: string) {
  const ch = [...seed.replace(/^(https?:\/\/)?(www\.)?/i, '').trim()][0]
  return ch ? ch.toUpperCase() : '•'
}

export async function shrinkImage(file: Blob, max: number, type = 'image/png', quality = 0.9): Promise<Blob> {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    const w0 = img.naturalWidth || max
    const h0 = img.naturalHeight || max
    const scale = Math.min(1, max / Math.max(w0, h0))
    const w = Math.max(1, Math.round(w0 * scale))
    const h = Math.max(1, Math.round(h0 * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, w, h)
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), type, quality))
  } finally {
    URL.revokeObjectURL(src)
  }
}

export async function storeIcon(file: Blob) {
  return putBlob(await shrinkImage(file, 256))
}

export async function storeWallpaper(file: Blob) {
  return putBlob(await shrinkImage(file, 2560, 'image/jpeg', 0.88))
}

export const HUES = [0, 22, 42, 95, 150, 190, 215, 250, 285, 325]
