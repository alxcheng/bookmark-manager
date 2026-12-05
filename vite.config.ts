import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { iconServer } from './server/icons'

export default defineConfig({
  plugins: [react(), iconServer()],
})
