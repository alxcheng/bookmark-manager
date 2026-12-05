import { useEffect } from 'react'
import {
  addBookmarks,
  duplicate,
  goUp,
  groupIntoFolder,
  newFolder,
  copyLinks,
  openSelection,
  startEdit,
  redo,
  removeNodes,
  select,
  setSettings,
  setUploadedIcon,
  startCreate,
  startRename,
  undo,
  useApp,
  visibleIds,
} from './store/app'
import { importFile } from './lib/importers'
import { storeWallpaper } from './lib/icons'
import { isFolder } from './lib/tree'
import { extractUrls, titleFromHtml } from './lib/url'
import { isField } from './lib/files'
import { reveal, resetCamera, toggleOverview, zoomAt } from './lib/camera'

function tileEl(id: string) {
  return document.querySelector<HTMLElement>(`[data-tile="${CSS.escape(id)}"]`)
}

function moveCursor(key: string, extend: boolean) {
  const s = useApp.getState()
  const ids = visibleIds(s)
  if (!ids.length) return
  const cur = s.anchor && ids.includes(s.anchor) ? s.anchor : null
  let next = ids[0]
  if (cur) {
    const i = ids.indexOf(cur)
    const here = s.query.trim() ? undefined : s.nodes[cur].pos
    if (here) {
      const dc = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0
      const dr = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0
      let best: string | null = null
      let score = Infinity
      for (const id of ids) {
        const p = s.nodes[id].pos
        if (!p || id === cur) continue
        const along = dc ? (p.c - here.c) * dc : (p.r - here.r) * dr
        if (along <= 0) continue
        const across = dc ? Math.abs(p.r - here.r) : Math.abs(p.c - here.c)
        const v = along + across * 3
        if (v < score) (score = v), (best = id)
      }
      if (best) next = best
      else next = cur
    } else if (key === 'ArrowLeft') next = ids[Math.max(0, i - 1)]
    else if (key === 'ArrowRight') next = ids[Math.min(ids.length - 1, i + 1)]
    else {
      const top = tileEl(ids[0])?.getBoundingClientRect().top
      const cols = Math.max(1, ids.filter((id) => tileEl(id)?.getBoundingClientRect().top === top).length)
      next = ids[Math.min(ids.length - 1, Math.max(0, i + (key === 'ArrowDown' ? cols : -cols)))]
    }
  }
  if (extend && cur) {
    useApp.setState({ selection: [...new Set([...s.selection, next])], anchor: next })
  } else select([next])
  reveal(tileEl(next))
}

export function useGlobalKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState()
      if (s.editing) {
        if (e.key === 'Escape') useApp.setState({ editing: null })
        return
      }
      if (isField(e.target) || s.menu) return
      const mod = e.metaKey || e.ctrlKey
      const k = e.key.toLowerCase()
      const sel = s.selection

      if (mod && k === 'z') {
        e.preventDefault()
        return e.shiftKey ? redo() : undo()
      }
      if (mod && k === 'y') return e.preventDefault(), redo()
      if (mod && k === 'k') return e.preventDefault(), useApp.setState({ searchOpen: true })
      if (mod && k === 'n') return e.preventDefault(), e.shiftKey ? newFolder() : startCreate('bookmark')
      if (mod && k === 'a') return e.preventDefault(), select([...visibleIds(s)])
      if (mod && k === 'd' && sel.length) return e.preventDefault(), duplicate(sel)
      if (mod && k === 'g' && sel.length) return e.preventDefault(), groupIntoFolder(sel)
      if (mod && (k === 'o' || e.key === 'ArrowDown') && sel.length) return e.preventDefault(), openSelection(sel)
      if (mod && k === 'c' && sel.length) return e.preventDefault(), copyLinks(sel)
      if (mod && (e.key === '=' || e.key === '+')) return e.preventDefault(), zoomAt(1.25, innerWidth / 2, innerHeight / 2, true)
      if (mod && e.key === '-') return e.preventDefault(), zoomAt(0.8, innerWidth / 2, innerHeight / 2, true)
      if (mod && e.key === '0') return e.preventDefault(), resetCamera()
      if (!mod && !e.altKey && e.key === 'Tab') return e.preventDefault(), toggleOverview()
      if (mod && k === 'i' && sel.length === 1) return e.preventDefault(), startEdit(sel[0])
      if ((mod && e.key === 'ArrowUp') || (e.altKey && e.key === 'ArrowLeft')) return e.preventDefault(), goUp()
      if (e.key === 'Escape') {
        if (s.query) return useApp.setState({ query: '', searchOpen: false })
        return select([])
      }
      if ((e.key === 'F2' || e.key === 'Enter') && sel.length === 1) return e.preventDefault(), startRename(sel[0])
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        return sel.length ? removeNodes(sel) : e.key === 'Backspace' && goUp()
      }
      if (e.key.startsWith('Arrow') && !mod && !e.altKey) return e.preventDefault(), moveCursor(e.key, e.shiftKey)
      if (e.key === ' ' && !mod && !e.altKey) {
        e.preventDefault()
        return useApp.setState({ searchOpen: true, selection: [] })
      }
      if (!mod && !e.altKey && e.key.length === 1 && /\S/.test(e.key)) {
        e.preventDefault()
        useApp.setState({ searchOpen: true, query: s.query + e.key, selection: [] })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

export function useExternalInput() {
  useEffect(() => {
    const accepts = (e: DragEvent) => {
      const t = e.dataTransfer?.types ?? []
      return t.includes('Files') || t.includes('text/uri-list') || t.includes('text/plain')
    }
    const over = (e: DragEvent) => {
      if (!accepts(e)) return
      e.preventDefault()
      const el = (e.target as HTMLElement).closest?.('[data-tile]') as HTMLElement | null
      const id = el?.dataset.tile ?? null
      if (useApp.getState().fileTarget !== id) useApp.setState({ fileTarget: id })
    }
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) useApp.setState({ fileTarget: null })
    }
    const drop = async (e: DragEvent) => {
      if (!accepts(e) || !e.dataTransfer) return
      e.preventDefault()
      const s = useApp.getState()
      const target = s.fileTarget ? s.nodes[s.fileTarget] : undefined
      useApp.setState({ fileTarget: null })
      const dt = e.dataTransfer
      const files = [...dt.files]
      if (files.length) {
        for (const f of files) {
          if (f.type.startsWith('image/')) {
            if (target) await setUploadedIcon(target.id, f)
            else setSettings({ wallpaper: await storeWallpaper(f) })
          } else await importFile(f)
        }
        return
      }
      const urls = extractUrls(dt.getData('text/uri-list') || dt.getData('text/plain'))
      if (!urls.length) return
      const title = urls.length === 1 ? titleFromHtml(dt.getData('text/html')) : undefined
      addBookmarks(
        urls.map((url) => ({ url, title })),
        isFolder(target) ? target.id : s.query ? undefined : s.folder,
      )
    }
    const paste = (e: ClipboardEvent) => {
      const s = useApp.getState()
      if (isField(document.activeElement) || s.editing || !e.clipboardData) return
      const img = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'))
      if (img && s.selection.length === 1) {
        e.preventDefault()
        setUploadedIcon(s.selection[0], img)
        return
      }
      const urls = extractUrls(e.clipboardData.getData('text'))
      if (urls.length) {
        e.preventDefault()
        addBookmarks(urls.map((url) => ({ url })))
      }
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
    }
  }, [])
}
