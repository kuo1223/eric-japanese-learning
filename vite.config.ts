import { readdirSync, readFileSync } from 'node:fs'
import { parseThemes, parseGrammar } from './src/kotoba/parse.ts'
import { parseKana } from './src/kotoba/kanadata.ts'
import { parseTyping } from './src/kotoba/typedata.ts'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 使用相對路徑，放在任何 GitHub Pages 儲存庫底下都能運作
const PICS = readdirSync('public/kotoba').filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)), has = (i: string) => PICS.includes(i), txt = (f: string) => readFileSync('src/' + f, 'utf8')
const T = parseThemes(txt('content/lexicon.txt'), txt('kotoba/lexicon.txt'), txt('kotoba/themes.txt'), has), G = parseGrammar(txt('kotoba/grammar.txt'), T.lex, has)
const MENU = { themes: T.themes.map(t => ({ id: t.id, zh: t.zh, cat: t.cat, ready: t.ready })), lessons: G.lessons.map(l => ({ id: l.id, zh: l.zh })), kana: parseKana(txt('kotoba/kana.txt'), has).units.map(u => ({ id: u.id, set: u.set, zh: u.zh })), typing: parseTyping(txt('kotoba/typing.txt')).units.map(u => ({ id: u.id, zh: u.zh })) }

export default defineConfig(({ mode }) => ({
  base: './',
  // 已有的子站插圖：還沒有插圖的主題先不開放，補上檔案後會自動出現
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version), __PICS__: JSON.stringify(PICS), __MENU__: JSON.stringify(MENU) },
  build: { outDir: mode === 'single' ? 'dist-single' : mode === 'trial' ? 'dist-trial' : 'dist', target: 'es2022', rollupOptions: { input: mode === 'single' ? 'index.html' : mode === 'trial' ? 'trial/index.html' : { main: 'index.html', kotoba: 'kotoba/index.html' } } },
  plugins: [
    react(),
    VitePWA({
      disable: mode !== 'production', registerType: 'prompt', injectRegister: false, scope: './',
      includeAssets: ['apple-touch-icon.png', 'favicon.png'],
      manifest: {
        id: './', name: 'Eric Japanese Learning 日文日和', short_name: '日文日和', description: 'Eric 的日文學習 App', lang: 'zh-Hant', start_url: './', scope: './', display: 'standalone', background_color: '#f7f4ed', theme_color: '#f7f4ed',
        icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
      },
      workbox: { cacheId: 'eric-japanese-learning', globPatterns: ['**/*.{js,css,html,png,webp}', 'voice/index.txt'], globIgnores: ['guide/**'], navigateFallback: 'index.html', navigateFallbackDenylist: [/\/(kotoba|guide)(\/|$)/], runtimeCaching: [{ urlPattern: ({ url }) => /\/voice\/.+\.bin$/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'eric-japanese-learning-voice', expiration: { maxEntries: 6000 } } }], cleanupOutdatedCaches: true, maximumFileSizeToCacheInBytes: 3e6 },
    }),
    ...(mode === 'single' ? [viteSingleFile()] : []),
  ],
}))
