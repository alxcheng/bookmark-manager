import { useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { Ban, Check, LayoutGrid, Link, Sparkles, Type, Upload, X } from 'lucide-react'
import type { BNode, IconRef } from '../types'
import { addBookmarks, addFolder, updateNode, useApp, type Editing } from '../store/app'
import { HUES, storeIcon } from '../lib/icons'
import { hostOf, normalizeUrl } from '../lib/url'
import { cls, pickFiles } from '../lib/files'
import { LiquidGlass, Rim } from './LiquidGlass'
import { IconButton } from './PillIsland'
import { fade, pop, zoom } from '../lib/motion'
import { TileIcon } from './TileIcon'

const close = () => useApp.setState({ editing: null })

export function EditDialog() {
  const editing = useApp((s) => s.editing)
  return (
    <AnimatePresence>
      {editing && (
        <motion.div
          key="scrim"
          className="scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: fade }}
          exit={{ opacity: 0, transition: { ...fade, delay: 0.06 } }}
          onPointerDown={(e) => e.target === e.currentTarget && close()}
        >
          <Panel editing={editing} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Panel({ editing }: { editing: Editing }) {
  const orig = useApp((s) => (editing.id ? s.nodes[editing.id] : undefined))
  const kind = orig?.type ?? editing.kind
  const [title, setTitle] = useState(orig?.title ?? '')
  const [url, setUrl] = useState(orig?.type === 'bookmark' ? orig.url : '')
  const [icon, setIcon] = useState<IconRef>(orig?.icon ?? { kind: 'auto' })
  const [hue, setHue] = useState<number | undefined>(orig?.type === 'folder' ? orig.hue : undefined)
  const [iconSrc, setIconSrc] = useState(icon.kind === 'url' ? icon.src : '')
  const [urlScope, animateUrl] = useAnimate<HTMLInputElement>()
  const titleRef = useRef<HTMLInputElement>(null)

  const normalized = normalizeUrl(url)
  const preview: BNode =
    kind === 'bookmark'
      ? { id: 'preview', type: 'bookmark', parentId: null, title: title || hostOf(normalized ?? url), url: normalized ?? '', icon, createdAt: 0 }
      : {
          id: 'preview',
          type: 'folder',
          parentId: null,
          title: title || 'Folder',
          children: orig?.type === 'folder' ? orig.children : [],
          icon,
          hue,
          createdAt: 0,
        }

  const save = (e?: FormEvent) => {
    e?.preventDefault()
    if (kind === 'bookmark') {
      if (!normalized) {
        animateUrl(urlScope.current, { x: [0, -8, 8, -5, 5, 0] }, { duration: 0.35 })
        urlScope.current?.focus()
        return
      }
      const t = title.trim() || hostOf(normalized)
      if (orig) updateNode(orig.id, { title: t, url: normalized, icon })
      else addBookmarks([{ url: normalized, title: t, icon }], editing.parent)
    } else {
      const t = title.trim() || 'Folder'
      if (orig) updateNode(orig.id, { title: t, icon, hue })
      else addFolder(editing.parent, { title: t, icon, hue })
    }
    close()
  }

  const kinds: { k: IconRef['kind']; label: string; icon: typeof Sparkles }[] = [
    { k: 'auto', label: kind === 'folder' ? 'Contents' : 'Automatic', icon: kind === 'folder' ? LayoutGrid : Sparkles },
    { k: 'upload', label: 'Upload', icon: Upload },
    { k: 'url', label: 'Image link', icon: Link },
    { k: 'letter', label: 'Letter', icon: Type },
  ]

  const choose = async (k: IconRef['kind']) => {
    if (k === 'auto') setIcon({ kind: 'auto' })
    if (k === 'letter') setIcon({ kind: 'letter', hue: icon.kind === 'letter' ? icon.hue : undefined })
    if (k === 'url') setIcon({ kind: 'url', src: iconSrc })
    if (k === 'upload') {
      const [f] = await pickFiles('image/*')
      if (f) setIcon({ kind: 'upload', blobId: await storeIcon(f) })
    }
  }

  const showHues = kind === 'folder' || icon.kind === 'letter'
  const activeHue = kind === 'folder' ? hue : icon.kind === 'letter' ? icon.hue : undefined
  const pickHue = (h: number | undefined) => {
    if (kind === 'folder') setHue(h)
    else setIcon({ kind: 'letter', hue: h })
  }

  return (
    <LiquidGlass
      className="dialog frosted"
      radius={32}
      strength={26}
      frost={28}
      initial={{ opacity: 0, scale: 0.3, x: editing.from.x - innerWidth / 2, y: editing.from.y - innerHeight / 2 }}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0, transition: { ...zoom, opacity: { duration: 0.16 } } }}
      exit={{
        opacity: 0,
        scale: 0.3,
        x: editing.from.x - innerWidth / 2,
        y: editing.from.y - innerHeight / 2,
        transition: { ...pop, opacity: { duration: 0.18, delay: 0.04 } },
      }}
      transition={{ layout: pop }}
      layout
      onDragOver={(e) => e.preventDefault()}
      onDrop={async (e) => {
        const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'))
        if (!f) return
        e.preventDefault()
        e.stopPropagation()
        setIcon({ kind: 'upload', blobId: await storeIcon(f) })
      }}
    >
      <form onSubmit={save} className="dialog-body">
        <div className="dialog-top">
          <div
            data-lit="tile"
            className={cls('tile', 'big', kind, kind === 'folder' && hue != null && 'tinted')}
            style={hue != null ? ({ '--h': hue } as CSSProperties) : undefined}
          >
            <Rim />
            <TileIcon node={preview} />
          </div>
          <div className="fields">
            {kind === 'bookmark' && (
              <motion.input
                ref={urlScope}
                className="field"
                value={url}
                placeholder="https://"
                spellCheck={false}
                autoFocus={!orig}
                aria-label="URL"
                onChange={(e) => setUrl(e.target.value)}
              />
            )}
            <input
              ref={titleRef}
              className="field"
              value={title}
              placeholder={kind === 'bookmark' ? (normalized ? hostOf(normalized) : '') : 'Folder'}
              spellCheck={false}
              autoFocus={!!orig || kind === 'folder'}
              aria-label="Title"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        </div>

        <div className="row kinds">
          {kinds.map(({ k, label, icon: I }) => (
            <IconButton key={k} label={label} icon={I} active={icon.kind === k} onClick={() => choose(k)} />
          ))}
        </div>

        <AnimatePresence initial={false}>
          {icon.kind === 'url' && (
            <motion.input
              key="src"
              className="field"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 40 }}
              exit={{ opacity: 0, height: 0 }}
              value={iconSrc}
              placeholder="https://"
              spellCheck={false}
              aria-label="Image link"
              onChange={(e) => {
                setIconSrc(e.target.value)
                setIcon({ kind: 'url', src: e.target.value.trim() })
              }}
            />
          )}
          {showHues && (
            <motion.div key="hues" className="hues" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <button type="button" className={cls('hue', 'none', activeHue == null && 'on')} onClick={() => pickHue(undefined)} aria-label="Default">
                <Ban size={14} strokeWidth={1.6} />
              </button>
              {HUES.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={cls('hue', activeHue === h && 'on')}
                  style={{ '--h': h } as CSSProperties}
                  onClick={() => pickHue(h)}
                  aria-label={`Hue ${h}`}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="row actions">
          <IconButton label="Cancel" icon={X} onClick={close} />
          <button type="submit" className="ib primary" title="Save" aria-label="Save">
            <Check size={18} strokeWidth={1.8} />
          </button>
        </div>
      </form>
    </LiquidGlass>
  )
}
