import { create } from 'zustand'
import { produce, type Draft } from 'immer'
import { noteNav, originFor } from '../lib/motion'
import { arrange, rescue, type Cell } from '../lib/layout'
import {
  ROOT,
  type BNode,
  type BookmarkNode,
  type FolderNode,
  type IconRef,
  type ImportItem,
  type NodeId,
  type Nodes,
  type Settings,
} from '../types'
import { isFolder, isWithin, search, subtree } from '../lib/tree'
import { hostOf } from '../lib/url'
import { forgetIcon, storeIcon } from '../lib/icons'
import { loadState, pruneBlobs, saveNodes } from './persist'

export type Editing = { id: NodeId | null; kind: 'bookmark' | 'folder'; parent: NodeId; from: { x: number; y: number } }
export type Menu = { x: number; y: number; ids: NodeId[] }
export type Drag = { active: NodeId; ids: NodeId[]; into: NodeId | null; cell: Cell | null }

export interface AppState {
  ready: boolean
  nodes: Nodes
  settings: Settings
  past: Nodes[]
  future: Nodes[]
  folder: NodeId
  selection: NodeId[]
  anchor: NodeId | null
  renaming: NodeId | null
  editing: Editing | null
  menu: Menu | null
  drag: Drag | null
  query: string
  searchOpen: boolean
  undoToast: number
  fileTarget: NodeId | null
  iconEpoch: number
  blockedToast: number
}

export const uid = () => crypto.randomUUID()

const rootFolder = (): FolderNode => ({
  id: ROOT,
  type: 'folder',
  parentId: null,
  title: '',
  children: [],
  createdAt: Date.now(),
})

export const defaultSettings: Settings = { autoIcons: true, wallpaper: null, palette: 'aurora', iconStyle: 'original' }

export const useApp = create<AppState>(() => ({
  ready: false,
  nodes: { [ROOT]: rootFolder() },
  settings: defaultSettings,
  past: [],
  future: [],
  folder: ROOT,
  selection: [],
  anchor: null,
  renaming: null,
  editing: null,
  menu: null,
  drag: null,
  query: '',
  searchOpen: false,
  undoToast: 0,
  fileTarget: null,
  iconEpoch: 0,
  blockedToast: 0,
}))

const get = useApp.getState
const set = useApp.setState

export async function boot() {
  const { nodes, settings } = await loadState()
  const fix = !localStorage.getItem('bm:rescued')
  const n: Nodes = produce(nodes && nodes[ROOT] ? nodes : { [ROOT]: rootFolder() }, (d) => {
    if (fix) rescue(d as Nodes)
    arrange(d as Nodes)
  })
  if (fix) {
    localStorage.setItem('bm:rescued', '1')
    saveNodes(n)
  }
  const s = { ...defaultSettings, ...settings }
  const saved = localStorage.getItem('bm:folder')
  set({ nodes: n, settings: s, folder: saved && isFolder(n[saved]) ? saved : ROOT, ready: true })
  const keep = new Set<string>()
  if (s.wallpaper) keep.add(s.wallpaper)
  for (const node of Object.values(n)) if (node.icon?.kind === 'upload') keep.add(node.icon.blobId)
  pruneBlobs(keep)
}

export function commit(recipe: (d: Draft<Nodes>) => void | Nodes) {
  const { nodes, past } = get()
  const raw = produce(nodes, recipe as (d: Draft<Nodes>) => void) as Nodes
  if (raw === nodes) return
  const next = produce(raw, (d) => arrange(d as Nodes))
  set({ nodes: next, past: [...past.slice(-99), nodes], future: [] })
}

function settle() {
  const s = get()
  set({
    folder: isFolder(s.nodes[s.folder]) ? s.folder : ROOT,
    selection: s.selection.filter((id) => s.nodes[id]),
    renaming: null,
    menu: null,
  })
}

export function undo() {
  const { past, nodes, future } = get()
  if (!past.length) return
  set({ nodes: past[past.length - 1], past: past.slice(0, -1), future: [nodes, ...future].slice(0, 100) })
  settle()
}

export function redo() {
  const { past, nodes, future } = get()
  if (!future.length) return
  set({ nodes: future[0], future: future.slice(1), past: [...past, nodes].slice(-100) })
  settle()
}

export function visibleIds(s: AppState = get()): NodeId[] {
  return s.query.trim() ? search(s.nodes, s.query) : (s.nodes[s.folder] as FolderNode).children
}

export function navigate(id: NodeId) {
  const s = get()
  if (!isFolder(s.nodes[id])) return
  if (id !== s.folder || s.query) noteNav(s.nodes, s.query ? id : s.folder, id)
  localStorage.setItem('bm:folder', id)
  set({ folder: id, selection: [], anchor: null, renaming: null, query: '', searchOpen: false, menu: null })
}

export function goUp() {
  const s = get()
  const parent = s.nodes[s.folder].parentId
  if (!parent) return
  navigate(parent)
  set({ selection: [s.folder], anchor: s.folder })
}

export function openNode(id: NodeId) {
  const n = get().nodes[id]
  if (!n) return
  if (n.type === 'folder') return navigate(id)
  window.open(n.url, '_blank', 'noopener,noreferrer')
}

export function linksIn(ids: NodeId[]): string[] {
  const nodes = get().nodes
  const urls: string[] = []
  for (const id of ids) {
    for (const d of subtree(nodes, id)) {
      const n = nodes[d]
      if (n?.type === 'bookmark') urls.push(n.url)
    }
  }
  return [...new Set(urls)]
}

export function openSelection(ids: NodeId[]) {
  const nodes = get().nodes
  if (ids.length === 1 && nodes[ids[0]]?.type === 'folder') return navigate(ids[0])
  openLinks(ids)
}

export function openLinks(ids: NodeId[]) {
  const urls = linksIn(ids)
  if (urls.length === 1) return void window.open(urls[0], '_blank', 'noopener,noreferrer')
  let blocked = 0
  for (const url of urls) {
    const w = window.open(url, '_blank')
    if (w) w.opener = null
    else blocked++
  }
  if (blocked) set({ blockedToast: Date.now() })
}

export function copyLinks(ids: NodeId[]) {
  const urls = linksIn(ids)
  if (urls.length) navigator.clipboard.writeText(urls.join('\n')).catch(() => {})
}

export function select(ids: NodeId[], anchor: NodeId | null = ids[ids.length - 1] ?? null) {
  set({ selection: ids, anchor })
}

export function clickSelect(id: NodeId, shift: boolean, mod: boolean) {
  const s = get()
  const vis = visibleIds(s)
  if (shift && s.anchor && vis.includes(s.anchor)) {
    const a = vis.indexOf(s.anchor)
    const b = vis.indexOf(id)
    const range = vis.slice(Math.min(a, b), Math.max(a, b) + 1)
    set({ selection: mod ? [...new Set([...s.selection, ...range])] : range })
    return
  }
  const has = s.selection.includes(id)
  set({ selection: has ? s.selection.filter((x) => x !== id) : [...s.selection, id], anchor: id })
}

export function addBookmarks(
  items: { url: string; title?: string; icon?: IconRef }[],
  parent: NodeId = get().folder,
  index?: number,
): NodeId[] {
  if (!items.length || !isFolder(get().nodes[parent])) return []
  const now = Date.now()
  const made: BookmarkNode[] = items.map((it) => ({
    id: uid(),
    type: 'bookmark',
    parentId: parent,
    title: it.title?.trim() || hostOf(it.url),
    url: it.url,
    icon: it.icon ?? { kind: 'auto' },
    createdAt: now,
  }))
  commit((d) => {
    for (const b of made) d[b.id] = b
    const p = d[parent] as FolderNode
    p.children.splice(index ?? p.children.length, 0, ...made.map((b) => b.id))
  })
  const ids = made.map((b) => b.id)
  if (parent === get().folder && !get().query) select(ids)
  return ids
}

export function addFolder(parent: NodeId = get().folder, patch: Partial<FolderNode> = {}) {
  const id = uid()
  commit((d) => {
    d[id] = { id, type: 'folder', parentId: parent, title: 'Folder', children: [], createdAt: Date.now(), ...patch }
    ;(d[parent] as FolderNode).children.push(id)
  })
  return id
}

export function newFolder() {
  const s = get()
  const id = addFolder(s.query ? ROOT : s.folder)
  set({ selection: [id], anchor: id, renaming: id, query: '', searchOpen: false })
}

export function updateNode(id: NodeId, patch: Partial<BookmarkNode> | Partial<FolderNode>) {
  commit((d) => {
    if (d[id]) Object.assign(d[id], patch)
  })
}

export function moveNodes(ids: NodeId[], target: NodeId) {
  const s = get()
  if (!isFolder(s.nodes[target])) return
  const ok = ids.filter(
    (id) => id !== ROOT && s.nodes[id] && s.nodes[id].parentId !== target && !isWithin(s.nodes, target, id),
  )
  if (!ok.length) return
  commit((d) => {
    for (const id of ok) {
      const p = d[d[id].parentId!] as FolderNode
      p.children = p.children.filter((c) => c !== id)
      d[id].parentId = target
      delete d[id].pos
      ;(d[target] as FolderNode).children.push(id)
    }
  })
  set({ selection: get().selection.filter((id) => !ok.includes(id)) })
}

export function placeCells(ids: NodeId[], active: NodeId, cell: Cell) {
  const s = get()
  const parent = s.folder
  const kids = (s.nodes[parent] as FolderNode).children
  const base = s.nodes[active]?.pos
  if (!base || !kids.includes(active)) return
  const movers = kids.filter((k) => ids.includes(k) && s.nodes[k].pos)
  const key = (p: Cell) => `${p.c},${p.r}`
  const targets = new Map<NodeId, Cell>()
  for (const m of movers) {
    const p = s.nodes[m].pos!
    targets.set(m, { c: Math.max(0, cell.c + p.c - base.c), r: Math.max(0, cell.r + p.r - base.r) })
  }
  if (movers.every((m) => key(targets.get(m)!) === key(s.nodes[m].pos!))) return
  const taken = new Set([...targets.values()].map(key))
  const vacated = movers.map((m) => s.nodes[m].pos!).filter((p) => !taken.has(key(p)))
  commit((d) => {
    for (const k of kids) {
      if (ids.includes(k)) continue
      const p = d[k].pos
      if (p && taken.has(key(p))) {
        const v = vacated.shift()
        if (v) d[k].pos = { ...v }
        else delete d[k].pos
      }
    }
    for (const m of movers) d[m].pos = targets.get(m)!
  })
}

export function mergeInto(target: NodeId, ids: NodeId[]) {
  const s = get()
  const t = s.nodes[target]
  if (!t?.parentId || ids.includes(target)) return
  const parent = t.parentId
  const kids = (s.nodes[parent] as FolderNode).children
  const moving = kids.filter((k) => ids.includes(k))
  if (!moving.length) return
  const fid = uid()
  commit((d) => {
    const p = d[parent] as FolderNode
    p.children = p.children.filter((c) => !moving.includes(c))
    p.children.splice(p.children.indexOf(target), 1, fid)
    d[fid] = { id: fid, type: 'folder', parentId: parent, title: 'Folder', children: [target, ...moving], createdAt: Date.now(), pos: t.pos ? { ...t.pos } : undefined }
    for (const m of [target, ...moving]) {
      d[m].parentId = fid
      delete d[m].pos
    }
  })
  set({ selection: [fid], anchor: fid, renaming: fid })
}

export function removeNodes(ids: NodeId[]) {
  const s = get()
  const targets = ids.filter((id) => id !== ROOT && s.nodes[id])
  if (!targets.length) return
  const all = new Set(targets.flatMap((id) => subtree(s.nodes, id)))
  commit((d) => {
    for (const id of targets) {
      const p = d[d[id].parentId!] as FolderNode | undefined
      if (p) p.children = p.children.filter((c) => c !== id)
    }
    for (const id of all) delete d[id]
  })
  set({ selection: [], renaming: null, undoToast: Date.now() })
}

export function duplicate(ids: NodeId[]) {
  const s = get()
  const fresh: Nodes = {}
  const now = Date.now()
  const clone = (id: NodeId, parent: NodeId): NodeId => {
    const n = s.nodes[id]
    const nid = uid()
    fresh[nid] =
      n.type === 'folder'
        ? { ...n, id: nid, parentId: parent, createdAt: now, children: n.children.map((c) => clone(c, nid)) }
        : { ...n, id: nid, parentId: parent, createdAt: now }
    return nid
  }
  const pairs = ids.filter((id) => id !== ROOT && s.nodes[id]).map((id) => [id, clone(id, s.nodes[id].parentId!)])
  if (!pairs.length) return
  commit((d) => {
    Object.assign(d, fresh)
    for (const [orig, copy] of pairs) {
      const p = d[d[orig].parentId!] as FolderNode
      p.children.splice(p.children.indexOf(orig) + 1, 0, copy)
    }
  })
  select(pairs.map((p) => p[1]))
}

export function groupIntoFolder(ids: NodeId[]) {
  const s = get()
  const first = s.nodes[ids[0]]
  if (!first?.parentId) return
  const parent = first.parentId
  const kids = (s.nodes[parent] as FolderNode).children
  const members = kids.filter((k) => ids.includes(k))
  if (!members.length) return
  const at = kids.indexOf(members[0])
  const fid = uid()
  commit((d) => {
    const p = d[parent] as FolderNode
    p.children = p.children.filter((c) => !members.includes(c))
    p.children.splice(at, 0, fid)
    const first = d[members[0]].pos
    d[fid] = { id: fid, type: 'folder', parentId: parent, title: 'Folder', children: members, createdAt: Date.now(), pos: first ? { ...first } : undefined }
    for (const m of members) {
      d[m].parentId = fid
      delete d[m].pos
    }
  })
  set({ selection: [fid], anchor: fid, renaming: fid, menu: null })
}

export function addTree(title: string, items: ImportItem[], parent: NodeId = get().folder) {
  const fresh: Nodes = {}
  const now = Date.now()
  const build = (item: ImportItem, parentId: NodeId): NodeId => {
    const id = uid()
    if (item.url) {
      fresh[id] = {
        id,
        type: 'bookmark',
        parentId,
        title: item.title || hostOf(item.url),
        url: item.url,
        icon: { kind: 'auto' },
        createdAt: now,
      }
    } else {
      const folder: FolderNode = { id, type: 'folder', parentId, title: item.title, children: [], createdAt: now }
      fresh[id] = folder
      folder.children = (item.children ?? []).map((c) => build(c, id))
    }
    return id
  }
  const top = build({ title, children: items }, parent)
  commit((d) => {
    Object.assign(d, fresh)
    ;(d[parent] as FolderNode).children.push(top)
  })
  select([top])
  return top
}

export function replaceAll(nodes: Nodes) {
  commit(() => nodes)
  navigate(ROOT)
}

export async function setUploadedIcon(id: NodeId, file: Blob) {
  const blobId = await storeIcon(file)
  updateNode(id, { icon: { kind: 'upload', blobId } })
}

export function setSettings(patch: Partial<Settings>) {
  set({ settings: { ...get().settings, ...patch } })
}

export function openMenu(x: number, y: number, ids: NodeId[]) {
  set({ menu: { x, y, ids }, renaming: null })
}

let menuClosedAt = 0
export const closeMenu = () => {
  if (get().menu) menuClosedAt = Date.now()
  set({ menu: null })
}
export const menuJustClosed = () => Date.now() - menuClosedAt < 300

export function startRename(id: NodeId) {
  set({ renaming: id, selection: [id], anchor: id, menu: null })
}

export function startEdit(id: NodeId) {
  const n = get().nodes[id]
  if (!n) return
  set({ editing: { id, kind: n.type, parent: n.parentId ?? ROOT, from: originFor(id) }, menu: null, renaming: null })
}

export function startCreate(kind: 'bookmark' | 'folder', parent?: NodeId) {
  const s = get()
  set({ editing: { id: null, kind, parent: parent ?? (s.query ? ROOT : s.folder), from: originFor() }, menu: null, renaming: null })
}

export function nodeOf(id: NodeId): BNode | undefined {
  return get().nodes[id]
}

let dragEndedAt = 0
export const markDragEnd = () => {
  dragEndedAt = Date.now()
}
export const justDragged = () => Date.now() - dragEndedAt < 150

export function refetchIcon(id: NodeId) {
  const n = get().nodes[id]
  if (n?.type !== 'bookmark') return
  forgetIcon(n.url)
  set({ iconEpoch: get().iconEpoch + 1 })
}
