import { readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 使用相對路徑，放在任何 GitHub Pages 儲存庫底下都能運作
export default defineConfig(({ mode }) => ({
  base: './',
  // 已有的子站插圖：還沒有插圖的主題先不開放，補上檔案後會自動出現
  define: { __PICS__: JSON.stringify(readdirSync('public/kotoba').filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5))) },
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', target: 'es2022', rollupOptions: { input: mode === 'single' ? 'index.html' : { main: 'index.html', kotoba: 'kotoba/index.html' } } },
  plugins: [
    react(),
    VitePWA({
      disable: mode === 'single', registerType: 'prompt', scope: './',
      includeAssets: ['apple-touch-icon.png', 'favicon.png'],
      manifest: {
        id: './', name: 'Eric Japanese Learning 日文日和', short_name: '日文日和', description: 'Eric 的日文學習 App', lang: 'zh-Hant', start_url: './', scope: './', display: 'standalone', background_color: '#f7f4ed', theme_color: '#f7f4ed',
        icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
      },
      workbox: { cacheId: 'eric-japanese-learning', globPatterns: ['**/*.{js,css,html,png,webp}'], navigateFallback: 'index.html', navigateFallbackDenylist: [/\/kotoba(\/|$)/], cleanupOutdatedCaches: true, maximumFileSizeToCacheInBytes: 3e6 },
    }),
    ...(mode === 'single' ? [viteSingleFile()] : []),
  ],
}))
