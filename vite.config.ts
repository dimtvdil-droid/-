import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages 프로젝트 사이트(https://<user>.github.io/<repo>/)로 배포하려면 base가 저장소 이름이어야 한다.
// 로컬에서 루트(/)로 띄우고 싶으면 `VITE_BASE=/ npm run dev`.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    base: process.env.VITE_BASE || env.VITE_BASE || '/ai-shorts-studio/',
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
