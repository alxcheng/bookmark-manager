import { ROOT, type BNode, type FolderNode, type NodeId, type Nodes } from '../types'

export const isFolder = (n: BNode | undefined): n is FolderNode => n?.type === 'folder'

export function pathTo(nodes: Nodes, id: NodeId): NodeId[] {
  const out: NodeId[] = []
  let cur: NodeId | null = id
  while (cur && nodes[cur]) {
    out.unshift(cur)
    cur = nodes[cur].parentId
  }
  return out
}

export function pathLabel(nodes: Nodes, id: NodeId | null): string {
  if (!id) return ''
  return pathTo(nodes, id)
    .filter((p) => p !== ROOT)
    .map((p) => nodes[p].title)
    .join(' / ')
}

export function isWithin(nodes: Nodes, id: NodeId, ancestor: NodeId): boolean {
  let cur: NodeId | null = id
  while (cur) {
    if (cur === ancestor) return true
    cur = nodes[cur]?.parentId ?? null
  }
  return false
}

export function subtree(nodes: Nodes, id: NodeId): NodeId[] {
  const out = [id]
  for (let i = 0; i < out.length; i++) {
    const n = nodes[out[i]]
    if (isFolder(n)) out.push(...n.children)
  }
  return out
}

export function walk(nodes: Nodes, from: NodeId = ROOT, depth = 0, out: { id: NodeId; depth: number }[] = []) {
  const n = nodes[from]
  if (!n) return out
  out.push({ id: from, depth })
  if (isFolder(n)) for (const c of n.children) walk(nodes, c, depth + 1, out)
  return out
}

export function folderList(nodes: Nodes, exclude: NodeId[] = []) {
  const out: { id: NodeId; depth: number }[] = []
  const visit = (id: NodeId, depth: number) => {
    const n = nodes[id]
    if (!isFolder(n) || exclude.includes(id)) return
    out.push({ id, depth })
    for (const c of n.children) visit(c, depth + 1)
  }
  visit(ROOT, 0)
  return out
}

export function search(nodes: Nodes, query: string): NodeId[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  return walk(nodes)
    .map((e) => nodes[e.id])
    .filter((n) => {
      if (n.id === ROOT) return false
      const hay = (n.title + ' ' + (n.type === 'bookmark' ? n.url : '')).toLowerCase()
      return terms.every((t) => hay.includes(t))
    })
    .map((n) => n.id)
}
