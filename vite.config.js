import { defineConfig } from 'vite'
import { releaseCopyPlugin } from './scripts/release.mjs'

// 发布期（production / winter）的定稿注入、映射拦截和发布清单
// 都在 releaseCopyPlugin 内处理；临时展和工作样保持 Vite 默认行为。
export default defineConfig(({ mode }) => ({
  plugins: [releaseCopyPlugin(process.cwd(), mode)],
}))
