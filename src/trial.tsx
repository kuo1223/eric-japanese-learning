/** 闖關試玩版：只有闖關，解鎖規則和正式版相同，不影響正式網站的進度。建置：npx vite build --mode trial */
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'
import './kotoba/kotoba.css'
import { GamePage, GamePlay } from './game.tsx'
import { kInit } from './kotoba/store.ts'
import { stop } from './lib/speech.ts'
import { init } from './lib/store.ts'
import { App } from './ui.tsx'

function Trial() {
  const [r, setR] = useState('game'), go = (h: string) => { stop(); scrollTo(0, 0); setR(/^game-\d+$/.test(h) ? h : 'game') }
  useEffect(() => { document.querySelectorAll('.link.back').forEach(b => { if (b.textContent === '首頁') (b as HTMLElement).style.display = 'none' }) })
  return <App.Provider value={{ open: () => {}, go, toast: () => {} }}><main>{r === 'game' ? <GamePage /> : <GamePlay key={r} n={+r.slice(5)} />}</main></App.Provider>
}
const run = () => createRoot(document.getElementById('root')!).render(<Trial />)
Promise.race([Promise.all([init(), kInit()]), new Promise(r => setTimeout(r, 2500))]).then(run, run)
