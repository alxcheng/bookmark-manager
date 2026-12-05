import { useState, type CSSProperties } from 'react'
import type { BNode, FolderNode, IconRef } from '../types'
import { useApp } from '../store/app'
import { useBlobUrl } from '../store/persist'
import { hueFor, initialOf, useAutoIcon, useStyledIcon } from '../lib/icons'
import { hostOf } from '../lib/url'
import { cls } from '../lib/files'

export function TileIcon({ node, mini = false }: { node: BNode; mini?: boolean }) {
  if (node.type === 'folder') {
    if (node.icon && node.icon.kind !== 'auto') return <IconFace icon={node.icon} seed={node.title} hue={node.hue} />
    if (mini) return <span className="mini-folder" style={{ '--h': node.hue ?? 220 } as CSSProperties} />
    return <FolderPreview node={node} />
  }
  return <IconFace icon={node.icon} seed={node.title || hostOf(node.url)} url={node.url} />
}

function IconFace({ icon, seed, url, hue }: { icon: IconRef; seed: string; url?: string; hue?: number }) {
  const autoIcons = useApp((s) => s.settings.autoIcons)
  const style = useApp((s) => s.settings.iconStyle)
  const epoch = useApp((s) => s.iconEpoch)
  const blob = useBlobUrl(icon.kind === 'upload' ? icon.blobId : null)
  const found = useAutoIcon(icon.kind === 'auto' && autoIcons && url ? url : null, epoch)
  const styled = useStyledIcon(icon.kind === 'auto' && found?.local ? found.src : null, style)
  const letterHue = icon.kind === 'letter' && icon.hue != null ? icon.hue : hue ?? hueFor(seed)
  const letter = <Letter seed={seed} hue={letterHue} />

  if (icon.kind === 'upload') {
    return <span className="icon-box">{blob && <img className="icon-img on own" src={blob} alt="" draggable={false} />}</span>
  }
  if (icon.kind === 'letter') return <span className="icon-box">{letter}</span>
  if (icon.kind === 'url') {
    return (
      <span className="icon-box">
        {letter}
        <Img key={icon.src} src={icon.src} />
      </span>
    )
  }
  if (style !== 'original' && styled) {
    return (
      <span className="icon-box">
        <span
          className={cls('gicon', style, styled.full && 'full')}
          style={{ '--gh': styled.hue, '--gs': styled.sat, '--gl': styled.light } as CSSProperties}
        >
          <img src={styled.src} alt="" draggable={false} />
        </span>
      </span>
    )
  }
  if (style !== 'original' && found?.local && styled === undefined) return <span className="icon-box">{letter}</span>
  return (
    <span className="icon-box">
      {letter}
      {found && <Img key={found.src} src={found.src} />}
    </span>
  )
}

function Img({ src }: { src: string }) {
  const [state, setState] = useState<'wait' | 'ok' | 'bad'>('wait')
  const [large, setLarge] = useState(false)
  if (state === 'bad') return null
  return (
    <img
      className={cls('icon-img', 'plate', state === 'ok' && 'on', large && 'large')}
      src={src}
      alt=""
      draggable={false}
      referrerPolicy="no-referrer"
      onLoad={(e) => {
        setLarge(e.currentTarget.naturalWidth >= 100)
        setState('ok')
      }}
      onError={() => setState('bad')}
    />
  )
}

function Letter({ seed, hue }: { seed: string; hue: number }) {
  return (
    <span className="letter" style={{ '--h': hue } as CSSProperties}>
      {initialOf(seed)}
    </span>
  )
}

function FolderPreview({ node }: { node: FolderNode }) {
  const nodes = useApp((s) => s.nodes)
  const kids = node.children
    .slice(0, 4)
    .map((id) => nodes[id])
    .filter(Boolean)
  return (
    <span className="mini-grid">
      {kids.map((k) => (
        <span key={k.id} className="mini-cell">
          <TileIcon node={k} mini />
        </span>
      ))}
    </span>
  )
}
