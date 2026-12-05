const CELL = 16
let grid: Float32Array | null = null
let gw = 0
let gh = 0
let version = 0
let built = 0

export const toneVersion = () => built

export function lumAt(x: number, y: number) {
  if (!grid) return null
  const cx = Math.min(gw - 1, Math.max(0, Math.floor(x / CELL)))
  const cy = Math.min(gh - 1, Math.max(0, Math.floor(y / CELL)))
  return grid[cy * gw + cx]
}

export async function buildTone(url: string | null) {
  const v = ++version
  if (!url) {
    grid = null
    built++
    return
  }
  const img = new Image()
  img.src = url
  await img.decode()
  if (v !== version) return
  gw = Math.ceil(innerWidth / CELL)
  gh = Math.ceil(innerHeight / CELL)
  const canvas = document.createElement('canvas')
  canvas.width = gw
  canvas.height = gh
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const s = Math.max(gw / img.naturalWidth, gh / img.naturalHeight)
  const w = img.naturalWidth * s
  const h = img.naturalHeight * s
  ctx.drawImage(img, (gw - w) / 2, (gh - h) / 2, w, h)
  const d = ctx.getImageData(0, 0, gw, gh).data
  const next = new Float32Array(gw * gh)
  for (let i = 0; i < next.length; i++) {
    next[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255
  }
  grid = next
  built++
}

export function toneAt(r: DOMRect): 'light' | 'dark' | null {
  if (!grid) return null
  const x0 = Math.max(0, Math.floor(r.left / CELL))
  const x1 = Math.min(gw - 1, Math.floor(r.right / CELL))
  const y0 = Math.max(0, Math.floor(r.top / CELL))
  const y1 = Math.min(gh - 1, Math.floor(r.bottom / CELL))
  if (x1 < x0 || y1 < y0) return null
  let sum = 0
  let n = 0
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      sum += grid[y * gw + x]
      n++
    }
  }
  return sum / n > 0.56 ? 'light' : 'dark'
}
