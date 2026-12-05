import { useEffect, type CSSProperties } from 'react'
import { buildTone } from '../lib/tone'
import { schedule } from '../lib/light'
import { useApp } from '../store/app'
import { useBlobUrl } from '../store/persist'
import { PALETTES } from '../lib/palettes'
import { DotWave } from './DotWave'

export function Background() {
  const wallpaper = useApp((s) => s.settings.wallpaper)
  const palette = useApp((s) => s.settings.palette)
  const url = useBlobUrl(wallpaper)
  useEffect(() => {
    let t = 0
    const rebuild = () => buildTone(url).then(schedule)
    const resize = () => {
      window.clearTimeout(t)
      t = window.setTimeout(rebuild, 200)
    }
    rebuild()
    window.addEventListener('resize', resize)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('resize', resize)
    }
  }, [url])
  const colors = PALETTES[palette]
  const vars = colors ? ({ '--b1': colors[0], '--b2': colors[1], '--b3': colors[2], '--b4': colors[3] } as CSSProperties) : undefined
  return (
    <div className="bg" aria-hidden style={vars}>
      {url ? (
        <div className="wallpaper" style={{ backgroundImage: `url(${url})` }} />
      ) : (
        <>
          <i className="blob b1" />
          <i className="blob b2" />
          <i className="blob b3" />
          <i className="blob b4" />
          <i className="blob b5" />
        </>
      )}
      <DotWave />
    </div>
  )
}
