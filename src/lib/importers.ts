import { ROOT, type ImportItem, type Nodes } from '../types'
import { addBookmarks, addTree, replaceAll, setSettings } from '../store/app'
import { putBlob } from '../store/persist'
import { extractUrls, hostOf } from './url'

export function parseBookmarksHtml(html: string): ImportItem[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const dl = doc.querySelector('dl')
  return dl ? readList(dl) : []
}

function readList(dl: Element): ImportItem[] {
  const out: ImportItem[] = []
  for (const dt of dl.querySelectorAll(':scope > dt, :scope > p > dt')) {
    const a = dt.querySelector(':scope > a')
    const h = dt.querySelector(':scope > h3')
    if (a) {
      const url = a.getAttribute('href')
      if (url) out.push({ title: a.textContent?.trim() || hostOf(url), url })
    } else if (h) {
      let sub = dt.querySelector(':scope > dl')
      if (!sub) {
        let n = dt.nextElementSibling
        while (n && n.tagName === 'P') n = n.nextElementSibling
        if (n?.tagName === 'DL') sub = n
      }
      out.push({ title: h.textContent?.trim() ?? '', children: sub ? readList(sub) : [] })
    }
  }
  return out
}

interface Backup {
  app: 'bookmarks'
  version: number
  nodes: Nodes
  settings?: { autoIcons?: boolean }
  icons?: Record<string, string>
}

async function restore(data: Backup) {
  for (const [id, dataUrl] of Object.entries(data.icons ?? {})) {
    const blob = await (await fetch(dataUrl)).blob()
    await putBlob(blob, id)
  }
  replaceAll(data.nodes)
  if (typeof data.settings?.autoIcons === 'boolean') setSettings({ autoIcons: data.settings.autoIcons })
}

export async function importFile(file: File) {
  const text = await file.text()
  const name = file.name.replace(/\.[^.]+$/, '') || file.name
  if (/\.json$/i.test(file.name) || /^\s*\{/.test(text)) {
    try {
      const data = JSON.parse(text) as Backup
      if (data?.nodes?.[ROOT]) return restore(data)
    } catch {
      return
    }
    return
  }
  if (/<dl/i.test(text)) {
    const items = parseBookmarksHtml(text)
    if (items.length) addTree(name, items)
    return
  }
  const urls = extractUrls(text)
  if (urls.length) addBookmarks(urls.map((url) => ({ url })))
}
