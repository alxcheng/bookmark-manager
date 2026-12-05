import { ROOT, type Nodes } from '../types'
import { useApp } from '../store/app'
import { getBlob } from '../store/persist'

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = rej
    r.readAsDataURL(blob)
  })

const stamp = () => new Date().toISOString().slice(0, 10)

export async function exportJson() {
  const { nodes, settings } = useApp.getState()
  const icons: Record<string, string> = {}
  for (const n of Object.values(nodes)) {
    if (n.icon?.kind !== 'upload' || icons[n.icon.blobId]) continue
    const blob = await getBlob(n.icon.blobId)
    if (blob) icons[n.icon.blobId] = await toDataUrl(blob)
  }
  const data = { app: 'bookmarks', version: 1, nodes, settings: { autoIcons: settings.autoIcons }, icons }
  download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `bookmarks-${stamp()}.json`)
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function exportHtml() {
  const { nodes } = useApp.getState()
  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
  ]
  const write = (nodes: Nodes, id: string, pad: string) => {
    const n = nodes[id]
    if (n.type === 'bookmark') {
      lines.push(`${pad}<DT><A HREF="${esc(n.url)}" ADD_DATE="${Math.floor(n.createdAt / 1000)}">${esc(n.title)}</A>`)
      return
    }
    if (id !== ROOT) lines.push(`${pad}<DT><H3 ADD_DATE="${Math.floor(n.createdAt / 1000)}">${esc(n.title)}</H3>`)
    lines.push(`${pad}<DL><p>`)
    for (const c of n.children) write(nodes, c, pad + '    ')
    lines.push(`${pad}</DL><p>`)
  }
  write(nodes, ROOT, '')
  download(new Blob([lines.join('\n')], { type: 'text/html' }), `bookmarks-${stamp()}.html`)
}
