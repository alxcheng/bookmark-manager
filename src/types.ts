export type NodeId = string

export type IconRef =
  | { kind: 'auto' }
  | { kind: 'upload'; blobId: string }
  | { kind: 'url'; src: string }
  | { kind: 'letter'; hue?: number }

interface BaseNode {
  id: NodeId
  parentId: NodeId | null
  title: string
  createdAt: number
  pos?: { c: number; r: number }
}

export interface BookmarkNode extends BaseNode {
  type: 'bookmark'
  url: string
  icon: IconRef
}

export interface FolderNode extends BaseNode {
  type: 'folder'
  children: NodeId[]
  icon?: IconRef
  hue?: number
}

export type BNode = BookmarkNode | FolderNode

export type Nodes = Record<NodeId, BNode>

export interface Settings {
  autoIcons: boolean
  wallpaper: string | null
  palette: string
  iconStyle: 'original' | 'dark' | 'glass'
}

export interface ImportItem {
  title: string
  url?: string
  children?: ImportItem[]
}

export const ROOT = 'root'
