const SCHEME = /^(https?|file|ftp|mailto|chrome|edge|about|javascript):/i
const DOMAIN = /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#].*)?$/
const LOCAL = /^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#].*)?$/i

export function normalizeUrl(input: string): string | null {
  const s = input.trim()
  if (!s || /\s/.test(s)) return null
  if (SCHEME.test(s)) return s
  if (LOCAL.test(s)) return 'http://' + s
  if (DOMAIN.test(s) && /[a-z]/i.test(s.split(/[/:?#]/)[0].split('.').pop() ?? '')) return 'https://' + s
  return null
}

export function hostOf(url: string): string {
  try {
    const u = new URL(url)
    return u.hostname.replace(/^www\./, '') || url
  } catch {
    return url
  }
}

export function extractUrls(text: string): string[] {
  return text
    .split(/[\s\n]+/)
    .filter((l) => l && !l.startsWith('#'))
    .map(normalizeUrl)
    .filter((u): u is string => !!u)
}

export function titleFromHtml(html: string): string | undefined {
  if (!html) return undefined
  const a = new DOMParser().parseFromString(html, 'text/html').querySelector('a')
  return a?.textContent?.trim() || undefined
}
