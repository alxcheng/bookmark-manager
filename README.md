# Bookmark Manager

A minimalist start page for your bookmarks, built around a liquid-glass look. Every link and folder is a rounded tile that you can place anywhere on a grid. Folders can hold other folders, and editing is meant to be quick.

![Bookmark Manager with a custom wallpaper](docs/wallpaper.jpg)

| Default background, dark | Default background, light |
| --- | --- |
| ![Dark mode](docs/dark.jpg) | ![Light mode](docs/light.jpg) |

## Features

- **Free-form grid:** drag tiles into any cell and leave gaps where you like.
  - Drop a tile on a folder to move it inside.
  - Drop a link on another link to make a folder from the two.
  - Drop a tile on the edge of another tile to swap them.
- **Nested folders** with breadcrumbs. Opening a folder zooms into it, iOS-style.
- **Editing:**
  - rename inline, or use the edit dialog
  - multi-select with ⌘/⇧-click or a selection box
  - a macOS-style right-click menu
  - duplicate, group into a folder, and move to another folder
  - undo and redo
- **Icons** are fetched automatically: a small local fetcher reads each site's `<link rel=icon>`, `apple-touch-icon` and manifest, the way browsers do. You can also upload your own icon, paste an image link, or use a letter tile.
  - There's an experimental "glass" and "dark" restyling of fetched icons.
- **Import** a browser bookmarks HTML export, a JSON backup, or pasted URLs.
- **Export** to a JSON backup (icons included) or a browser-compatible bookmarks HTML file.
- **Look:**
  - liquid-glass pill islands with SVG displacement refraction (Chromium)
  - a cursor-following rim light
  - text that adapts to light and dark areas of the wallpaper
  - a custom wallpaper, or one of the gradient palettes
  - an animated dot-wave background
- **Navigation:**
  - trackpad pan with capped speed
  - pinch, ⌘+ and ⌘− to zoom
  - an overview mode (Tab) that fits all tiles on screen
  - ⌘0 to reset the view
- Opens links in new tabs. Select several and open them all at once with ⌘O.
- Everything is stored locally in IndexedDB. Nothing leaves your browser.

## Shortcuts

| Keys | Action |
| --- | --- |
| Space / type | Search |
| ⌘N, ⇧⌘N | New bookmark, new folder |
| ⌘O | Open selection |
| ↩ / F2 | Rename |
| ⌘I | Edit |
| ⌘D | Duplicate |
| ⌘G | New folder with selection |
| ⌘C | Copy links |
| ⌫ | Delete (or go back when nothing is selected) |
| ⌘↑ | Go up a folder |
| ⌘Z, ⇧⌘Z | Undo, redo |
| Tab | Overview |
| ⌘+, ⌘−, ⌘0 | Zoom in, zoom out, reset view |

## Running

```sh
npm install
npm run dev
```

Then open the printed localhost URL. To serve a production build with the icon fetcher included:

```sh
npm run build
npm run preview
```

To open several links at once, allow pop-ups for the page in your browser.

## Stack

Vite, React and TypeScript, with zustand + immer for state and undo history, @dnd-kit for dragging, motion for animation, idb-keyval for storage and lucide icons.
