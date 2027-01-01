import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'
import './kotoba/kotoba.css'
import type { Token } from './lib/content.ts'
import { init, setting, storageError, useStore } from './lib/store.ts'
import { ttsToken } from './lib/content.ts'
import { speak, stop } from './lib/speech.ts'
import { App, Icon, VoiceNotice, WordDock, WordPop, WordSheet } from './ui.tsx'
import { Copyright, Menu, TopBar } from './menu.tsx'
import { AdminPage } from './admin.tsx'
import { HardCards, HardPage } from './hard.tsx'
import { Keep, useKeep } from './keep.tsx'
import { boot } from './lib/update.ts'
import { NewVersion } from './update.tsx'
import { kInit } from './kotoba/store.ts'
import { Course, Flash, Lesson, Practice, Quiz, Settings, Words } from './pages.tsx'
import { Home } from './home.tsx'
import { ReviewAll } from './review.tsx'
import { GamePage, GamePlay } from './game.tsx'
import { ExamPage } from './exam.tsx'
import { Check, PlanPage, TalkPage, Today } from './today.tsx'
import { useStudyTime } from './lib/clock.ts'

const NAV = [['home', '首頁'], ['course', '課程'], ['practice', '練習'], ['words', '單字庫'], ['config', '設定']] as const
const read = () => location.hash.slice(1) || 'home'

function Main() {
  const s = useStore(), [r, setR] = useState(read), [w, setW] = useState<{ t: Token; el?: HTMLElement }>(), [full, setFull] = useState(false), [msg, setMsg] = useState<{ m: string; undo?: () => void }>()
  const tm = useRef(0), kp = useKeep('main', r), p = kp.page
  const shut = useCallback(() => { setW(undefined); setFull(false) }, [])
  /* 點單字：直接發音，再依設定顯示解說；在詳細解說內點字則直接換成那個字 */
  const open = useCallback((t: Token, el?: HTMLElement) => { speak(ttsToken(t)); if (el?.closest('.sheet')) setW({ t }); else { setFull(false); setW({ t, el }) } }, [])
  const go = useCallback((h: string) => { kp.leave(h); stop(); shut(); location.hash = h; setR(h) }, [])
  const toast = useCallback((m: string, undo?: () => void) => { clearTimeout(tm.current); setMsg({ m, undo }); tm.current = window.setTimeout(() => setMsg(undefined), undo ? 7000 : 2500) }, [])
  useEffect(() => { const f = () => { kp.leave(read()); stop(); shut(); setR(read()) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { const d = document.documentElement, { theme, size } = s.settings; if (theme === 'auto') delete d.dataset.mode; else d.dataset.mode = theme; d.style.setProperty('--ja', String(size)) }, [s.settings.theme, s.settings.size])
  useStudyTime()
  useEffect(() => { const v = () => { if (document.visibilityState === 'hidden') stop() }; document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v) }, [])
  /* 從選單直接開某個程度的課程 */
  useEffect(() => { if (r.startsWith('course-') && r.slice(7) !== s.settings.level) setting({ level: r.slice(7) }) }, [r])
  const tab = r.startsWith('lesson') || r.startsWith('course') ? 'course' : /^(quiz|review|hard|talk|check|exam|game)/.test(r) ? 'practice' : NAV.some(n => n[0] === r) ? r : 'home'
  const dock = s.settings.panel === 'dock' && (r.startsWith('lesson') || r === 'words' || r === 'admin')
  useEffect(() => { document.documentElement.classList.toggle('docked', dock) }, [dock])
  const page = !p ? null : p.startsWith('lesson-') ? <Lesson key={p} id={p.slice(7)} /> : p.startsWith('quiz-') ? <Quiz key={p} kind={p.slice(5)} /> : p === 'review-all' ? <Flash /> : p.startsWith('review') ? <ReviewAll key={p} /> : p.startsWith('today') ? <Today key={p} id={/^today-\d/.test(p) ? p.slice(6) : undefined} quick={p === 'today-quick'} /> : p === 'plan' ? <PlanPage /> : p === 'talk' ? <TalkPage /> : p === 'check' ? <Check /> : p === 'exam' ? <ExamPage /> : p === 'game' ? <GamePage /> : /^game-\d+$/.test(p) ? <GamePlay key={p} n={+p.slice(5)} /> : p.startsWith('course') ? <Course /> : p === 'practice' ? <Practice /> : p === 'words' ? <Words /> : p === 'hard' ? <HardPage /> : p === 'admin' ? <AdminPage /> : p === 'hard-cards' ? <HardCards /> : <Home />
  /* 在設定改了程度，就回到新程度的課程列表 */
  const back = kp.back && (() => go(/^course-/.test(kp.back!) && kp.back!.slice(7) !== s.settings.level ? 'course' : kp.back!))
  return <App.Provider value={{ open, go, toast, sel: w?.t }}>
    <nav className="side" aria-label="全站選單"><Menu site="main" route={r} /></nav><TopBar site="main" route={r} title="日文日和" />
    <nav className="bot" aria-label="主選單">{NAV.map(([h, n]) => <button key={h} aria-current={tab === h ? 'page' : undefined} onClick={() => go(h)}><Icon n={h === 'config' ? 'settings' : h} />{n}</button>)}</nav>
    <main className={full && w ? 'with' : ''}>{storageError && <p className="err" role="alert">{storageError}</p>}{r === 'home' && <NewVersion />}<Keep page={page} config={r === 'config' && <Settings />} back={back || undefined} /><Copyright /></main>
    {dock && <WordDock t={w?.t} detail={() => setFull(true)} />}
    {w && full && <WordSheet t={w.t} close={() => dock ? setFull(false) : shut()} />}
    {w?.el && !full && !dock && <WordPop t={w.t} el={w.el} detail={() => setFull(true)} close={shut} />}
    <VoiceNotice settings={() => { go('config'); setTimeout(() => document.getElementById('voice-sec')?.scrollIntoView(), 80) }} />
    {msg && <div className="toast" role="status">{msg.m}{msg.undo && <button onClick={() => { msg.undo!(); setMsg(undefined) }}>復原</button>}</div>}
  </App.Provider>
}
boot('./').then(() => Promise.all([init(), kInit()])).then(() => createRoot(document.getElementById('root')!).render(<StrictMode><Main /></StrictMode>))
