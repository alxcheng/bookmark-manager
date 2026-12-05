import { useEffect } from 'react'
import { MotionConfig } from 'motion/react'
import { useApp } from './store/app'
import { startLight } from './lib/light'
import { useExternalInput, useGlobalKeys } from './hooks'
import { Background } from './components/Background'
import { DnD } from './components/DnD'
import { Grid } from './components/Grid'
import { Breadcrumbs } from './components/Breadcrumbs'
import { SearchPill } from './components/SearchPill'
import { Dock } from './components/Dock'
import { ContextMenu } from './components/ContextMenu'
import { EditDialog } from './components/EditDialog'

export function App() {
  const ready = useApp((s) => s.ready)
  const iconStyle = useApp((s) => s.settings.iconStyle)
  useEffect(startLight, [])
  useEffect(() => {
    document.documentElement.dataset.icons = iconStyle
  }, [iconStyle])
  useGlobalKeys()
  useExternalInput()
  return (
    <MotionConfig reducedMotion="user">
      <Background />
      {ready && (
        <DnD>
          <Grid />
          <header className="top">
            <Breadcrumbs />
            <div className="top-right">
              <SearchPill />
            </div>
          </header>
          <Dock />
          <ContextMenu />
          <EditDialog />
        </DnD>
      )}
    </MotionConfig>
  )
}
