import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './style.css'
import type { Token } from './lib/content.ts'
import { bump, init, storageError, useStore } from './lib/store.ts'
import { stop, useSpeech } from './lib/speech.ts'
import { App, Icon, WordSheet } from './ui.tsx'
import { Course, Home, Lesson, Practice, Quiz, Review, Settings, Words } from './pages.tsx'

const NAV = [['home', '首頁'], ['course', '課程'], ['practice', '練習'], ['words', '單字庫'], ['config', '設定']] as const
const read = () => location.hash.slice(1) || 'home'

function Main() {
  const s = useStore(), sp = useSpeech(), [r, setR] = useState(read), [t, setT] = useState<Token>(), [msg, setMsg] = useState<{ m: string; undo?: () => void }>(), [upd, setU] = useState<() => void>()
  const tm = useRef(0), act = useRef(Date.now()), playing = useRef(false); playing.current = sp.playing
  const go = useCallback((h: string) => { stop(); setT(undefined); location.hash = h; setR(h) }, [])
  const toast = useCallback((m: string, undo?: () => void) => { clearTimeout(tm.current); setMsg({ m, undo }); tm.current = window.setTimeout(() => setMsg(undefined), undo ? 7000 : 2500) }, [])
  useEffect(() => { const f = () => { setT(undefined); setR(read()) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { scrollTo(0, 0) }, [r])
  useEffect(() => { const u = registerSW({ onNeedRefresh: () => setU(() => () => u(true)) }) }, [])
  useEffect(() => { const d = document.documentElement, { theme, size } = s.settings; if (theme === 'auto') delete d.dataset.mode; else d.dataset.mode = theme; d.style.setProperty('--ja', String(size)) }, [s.settings.theme, s.settings.size])
  /* 學習時間：畫面開啟，且 90 秒內有操作或正在播放才累計 */
  useEffect(() => {
    const a = () => { act.current = Date.now() }; for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, a, { passive: true })
    const i = setInterval(() => { if (document.visibilityState === 'visible' && (playing.current || Date.now() - act.current < 9e4)) bump({ sec: 10 }) }, 1e4)
    const v = () => { if (document.visibilityState === 'hidden') stop() }; document.addEventListener('visibilitychange', v)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', v); for (const e of ['pointerdown', 'keydown', 'scroll']) removeEventListener(e, a) }
  }, [])
  const tab = r.startsWith('lesson') ? 'course' : /^(quiz|review)/.test(r) ? 'practice' : NAV.some(n => n[0] === r) ? r : 'home'
  const page = r.startsWith('lesson-') ? <Lesson key={r} id={r.slice(7)} /> : r.startsWith('quiz-') ? <Quiz key={r} kind={r.slice(5)} /> : r === 'review-all' ? <Review key={r} all /> : r.startsWith('review') ? <Review key={r} /> : r === 'course' ? <Course /> : r === 'practice' ? <Practice /> : r === 'words' ? <Words /> : r === 'config' ? <Settings applyUpdate={upd} /> : <Home />
  return <App.Provider value={{ open: setT, go, toast, sel: t }}>
    <nav aria-label="主選單"><span className="logo" lang="ja">日文日和</span>{NAV.map(([h, n]) => <button key={h} aria-current={tab === h ? 'page' : undefined} onClick={() => go(h)}><Icon n={h === 'config' ? 'settings' : h} />{n}</button>)}</nav>
    <main className={t ? 'with' : ''}>{storageError && <p className="err" role="alert">{storageError}</p>}{page}</main>
    {t && <WordSheet t={t} close={() => setT(undefined)} />}
    {msg && <div className="toast" role="status">{msg.m}{msg.undo && <button onClick={() => { msg.undo!(); setMsg(undefined) }}>復原</button>}</div>}
  </App.Provider>
}
init().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><Main /></StrictMode>))
