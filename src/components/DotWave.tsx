import { useEffect, useRef } from 'react'
import { lumAt, toneVersion } from '../lib/tone'

const GAP = 26
const R = 1.2
const BUCKETS = 12
const ON_LIGHT = { rgb: '20, 24, 50', a: 0.11 }
const ON_DARK = { rgb: '255, 255, 255', a: 0.1 }

function dotColor() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--dot').trim()
  const m = v.match(/rgba?\(([^)]+)\)/)
  if (!m) return { rgb: '40, 48, 110', a: 0.1 }
  const parts = m[1].split(',').map((x) => x.trim())
  return { rgb: parts.slice(0, 3).join(', '), a: parts[3] != null ? parseFloat(parts[3]) : 1 }
}

export function DotWave() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const scheme = matchMedia('(prefers-color-scheme: dark)')
    let color = dotColor()
    let xs = new Float32Array(0)
    let ys = new Float32Array(0)
    let tones = new Uint8Array(0)
    let seen = -1
    let w = 0
    let h = 0
    let raf = 0
    let last = 0
    const start = performance.now()

    const a1 = (25 * Math.PI) / 180
    const a2 = (115 * Math.PI) / 180
    const k1x = Math.cos(a1) * 0.011
    const k1y = Math.sin(a1) * 0.011
    const k2x = Math.cos(a2) * 0.007
    const k2y = Math.sin(a2) * 0.007

    const layout = () => {
      const dpr = Math.min(2, devicePixelRatio || 1)
      w = innerWidth
      h = innerHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const cols = Math.ceil(w / GAP)
      const rows = Math.ceil(h / GAP)
      xs = new Float32Array(cols * rows)
      ys = new Float32Array(cols * rows)
      let i = 0
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          xs[i] = c * GAP + GAP / 2
          ys[i] = r * GAP + GAP / 2
          i++
        }
      seen = -1
    }

    const retone = () => {
      seen = toneVersion()
      tones = new Uint8Array(xs.length)
      for (let i = 0; i < xs.length; i++) {
        const l = lumAt(xs[i], ys[i])
        tones[i] = l == null ? 0 : l > 0.56 ? 1 : 2
      }
    }

    const draw = (now: number) => {
      if (seen !== toneVersion()) retone()
      const t = (now - start) / 1000
      const cx = w / 2
      const cy = h * 0.45
      const paths = Array.from({ length: BUCKETS * 3 }, () => new Path2D())
      for (let i = 0; i < xs.length; i++) {
        const x = xs[i]
        const y = ys[i]
        const d = Math.hypot(x - cx, y - cy)
        const s =
          0.55 * Math.sin(k1x * x + k1y * y - 0.9 * t) +
          0.3 * Math.sin(k2x * x + k2y * y - 0.6 * t + 1.7) +
          0.15 * Math.sin(d * 0.012 - 1.3 * t)
        const v = Math.pow(0.5 + 0.5 * s, 2.2)
        const b = tones[i] * BUCKETS + Math.min(BUCKETS - 1, Math.floor(v * BUCKETS))
        paths[b].moveTo(x + R, y)
        paths[b].arc(x, y, R, 0, Math.PI * 2)
      }
      ctx.clearRect(0, 0, w, h)
      for (let b = 0; b < BUCKETS * 3; b++) {
        const c = b < BUCKETS ? color : b < BUCKETS * 2 ? ON_LIGHT : ON_DARK
        const v = ((b % BUCKETS) + 0.5) / BUCKETS
        ctx.fillStyle = `rgba(${c.rgb}, ${Math.min(1, c.a * (0.25 + 2.6 * v)).toFixed(3)})`
        ctx.fill(paths[b])
      }
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < 33) return
      last = now
      draw(now)
    }

    const run = () => {
      cancelAnimationFrame(raf)
      raf = 0
      if (still.matches) return draw(performance.now())
      if (!document.hidden) raf = requestAnimationFrame(loop)
    }

    const resize = () => {
      layout()
      draw(performance.now())
    }
    const recolor = () => {
      color = dotColor()
      draw(performance.now())
    }

    layout()
    run()
    addEventListener('resize', resize)
    document.addEventListener('visibilitychange', run)
    still.addEventListener('change', run)
    scheme.addEventListener('change', recolor)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', run)
      still.removeEventListener('change', run)
      scheme.removeEventListener('change', recolor)
    }
  }, [])

  return <canvas ref={ref} className="dots" />
}
