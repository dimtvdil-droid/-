import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// 기본 base는 상대 경로('./')라 저장소 이름과 상관없이 GitHub Pages·Vercel 어디서나 그대로 동작한다.
// 특정 경로에 고정하고 싶으면 `VITE_BASE=/저장소이름/ npm run build`, 로컬 루트는 `VITE_BASE=/ npm run dev`.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    base: process.env.VITE_BASE || env.VITE_BASE || './',
    plugins: [react()],
    build: {
      target: 'es2020',
      chunkSizeWarningLimit: 1200,
      sourcemap: false,
    },
    server: {
      host: true,
    },
  }
})
