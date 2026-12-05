import { forwardRef, useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { motion, type HTMLMotionProps } from 'motion/react'

export const refracts = typeof navigator !== 'undefined' && /Chrome\//.test(navigator.userAgent)

function displacementMap(w: number, h: number, r: number, depth = 0.1) {
  const edge = Math.max(2, Math.min(w, h) * depth)
  const blur = Math.max(3, Math.min(w, h) * 0.16)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
<linearGradient id="r" x1="100%" y1="0%" x2="0%" y2="0%"><stop offset="0%" stop-color="#000"/><stop offset="100%" stop-color="#f00"/></linearGradient>
<linearGradient id="b" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#000"/><stop offset="100%" stop-color="#00f"/></linearGradient>
</defs>
<rect width="${w}" height="${h}" fill="#000"/>
<rect width="${w}" height="${h}" rx="${r}" fill="url(#r)"/>
<rect width="${w}" height="${h}" rx="${r}" fill="url(#b)" style="mix-blend-mode:difference"/>
<rect x="${edge}" y="${edge}" width="${w - edge * 2}" height="${h - edge * 2}" rx="${Math.max(0, r - edge)}" fill="hsl(0 0% 50% / 0.94)" style="filter:blur(${blur}px)"/>
</svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

export function LensFilter({ id, w, h, r, strength, depth }: { id: string; w: number; h: number; r: number; strength: number; depth?: number }) {
  const map = useMemo(() => displacementMap(w, h, r, depth), [w, h, r, depth])
  return (
    <filter id={id} x="0" y="0" width={w} height={h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
      <feImage href={map} x="0" y="0" width={w} height={h} result="map" />
      <feDisplacementMap in="SourceGraphic" in2="map" scale={-strength} xChannelSelector="R" yChannelSelector="B" result="dr" />
      <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
      <feDisplacementMap in="SourceGraphic" in2="map" scale={-strength - 2} xChannelSelector="R" yChannelSelector="B" result="dg" />
      <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
      <feDisplacementMap in="SourceGraphic" in2="map" scale={-strength - 4} xChannelSelector="R" yChannelSelector="B" result="db" />
      <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
      <feBlend in="red" in2="green" mode="screen" result="rg" />
      <feBlend in="rg" in2="blue" mode="screen" />
    </filter>
  )
}

export function Rim() {
  return <span className="rim" aria-hidden />
}

type Props = Omit<HTMLMotionProps<'div'>, 'children'> & { radius?: number; strength?: number; frost?: number; children?: ReactNode }

export const LiquidGlass = forwardRef(function LiquidGlass(
  { radius, strength = 48, frost = 1.2, className, style, children, ...rest }: Props,
  outer: Ref<HTMLDivElement>,
) {
  const inner = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState<[number, number]>([0, 0])
  const fid = 'lg' + useId().replace(/[^a-zA-Z0-9]/g, '')

  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      inner.current = el
      if (typeof outer === 'function') outer(el)
      else if (outer) outer.current = el
    },
    [outer],
  )

  useLayoutEffect(() => {
    const el = inner.current
    if (!el || !refracts) return
    const measure = () => {
      const w = Math.round(el.offsetWidth)
      const h = Math.round(el.offsetHeight)
      setSize((s) => (s[0] === w && s[1] === h ? s : [w, h]))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const [w, h] = size
  const r = Math.min(radius ?? h / 2, w / 2, h / 2)
  const ready = refracts && w > 0 && h > 0
  const filter = ready ? `url(#${fid}) blur(${frost}px) saturate(${frost > 4 ? 1.6 : 2}) brightness(1.08)` : undefined

  return (
    <motion.div
      ref={setRef}
      data-lit="glass"
      className={`glass ${className ?? ''}`}
      style={{
        borderRadius: radius ?? 9999,
        ...(filter ? { backdropFilter: filter, WebkitBackdropFilter: filter } : null),
        ...style,
      }}
      {...rest}
    >
      {ready && (
        <svg className="glass-defs" aria-hidden width="0" height="0">
          <LensFilter id={fid} w={w} h={h} r={r} strength={strength} />
        </svg>
      )}
      <Rim />
      {children}
    </motion.div>
  )
})
