/** 全站共用選單：電腦在左側，手機從「單元」按鈕開啟。單字與文法單元由建置時的教材自動產生 */
import { useEffect, useRef, useState } from 'react'
import { COURSES, items, itemOf } from './lib/data.ts'
import { useStore } from './lib/store.ts'
import { useK } from './kotoba/store.ts'
import { groupName, isPhraseCat, PHRASE } from './kotoba/parse.ts'
import { Icon } from './ui.tsx'

type Site = 'main' | 'kotoba'
const { themes, lessons, kana, typing } = __MENU__, SETS = [...new Set(kana.map(t => t.set))], ALL = [...new Set(themes.map(t => t.cat))], CATS = ALL.filter(c => !isPhraseCat(c)), PCATS = ALL.filter(isPhraseCat)
/** 目前位置：[區塊, 單元] */
function where(site: Site, r: string, level: string): [string, string] {
  if (r === 'config') return ['config', 'config']
  if (r.startsWith('hard')) return ['hard', '']
  if (r === 'admin') return ['admin', '']
  if (site === 'main') {
    if (r.startsWith('lesson-')) return ['main', 'course-' + (itemOf(r.slice(7))?.course ?? level)]
    if (r.startsWith('course')) return ['main', 'course-' + (r.slice(7) || level)]
    return ['main', /^(quiz|review|practice|talk|check|exam)/.test(r) ? 'practice' : r === 'words' ? 'words' : r === 'plan' ? 'plan' : /^game/.test(r) ? 'game' : /^today/.test(r) ? 'today' : 'home']
  }
  const a = r.match(/^kq?-(\w+)/); if (a) return ['kana', kana.some(x => x.id === a[1]) ? a[1] : '']
  const y = r.match(/^y[pq]?-(\w+)/); if (y) return ['type', y[1].startsWith('w_') ? 'words' : y[1]]
  if (/^type(-|$)/.test(r)) return ['type', r.slice(5)]
  if (r === 'kana') return ['kana', '']
  const g = r.match(/^gq?-(\w+)/); if (g) return ['gram', g[1]]
  if (r === 'grammar') return ['gram', '']
  const t = r.match(/^(?:theme|learn|quiz)-(\w+)/), th = t && themes.find(x => x.id === t[1]); if (th) return [isPhraseCat(th.cat) ? 'phrase' : 'word', th.id]
  if (r === 'phrases') return ['phrase', '']
  if (/^(practice|quiz)/.test(r)) return ['drill', 'practice']
  return r.startsWith('review') ? ['drill', 'review'] : ['word', '']
}
/** 展開哪幾組：平常全部收起，只記住這次打開網站時自己點開的，換頁或換到另一站都維持原樣 */
const KEY = 'menu-open', readOpen = (): Record<string, boolean> => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') } catch { return {} } }
export function Menu({ site, route }: { site: Site; route: string }) {
  const s = useStore(), k = useK(), [sec, unit] = where(site, route, s.settings.level), [open, setOpen] = useState(readOpen), box = useRef<HTMLDivElement>(null)
  const flip = (id: string) => { const o = { ...open, [id]: !open[id] }; setOpen(o); try { sessionStorage.setItem(KEY, JSON.stringify(o)) } catch { /* 存不了就只留在這一頁 */ } }
  useEffect(() => { const el = box.current?.querySelector('[aria-current]'), p = box.current?.closest('.side,.usheet'); if (el && p) { const a = el.getBoundingClientRect(), b = p.getBoundingClientRect(); if (a.top < b.top + 60 || a.bottom > b.bottom - 20) p.scrollTop += a.top - b.top - b.height / 3 } }, [route])
  const to = (w: Site, h: string) => w === site ? '#' + h : (w === 'main' ? '../index.html#' : './kotoba/index.html#') + h
  const link = (w: Site, h: string, name: string, on: boolean, done = false, cls = '') => <a key={h} href={to(w, h)} className={cls} aria-current={on ? 'page' : undefined}><span>{name}</span>{done && <span className="ok" role="img" aria-label="已完成"><Icon n="check" /></span>}</a>
  const head = (id: string, name: string) => <button className={'mh' + (sec === id && unit !== 'home' ? ' cur' : '')} aria-expanded={!!open[id]} onClick={() => flip(id)}><span>{name}</span><Icon n={open[id] ? 'up' : 'down'} /></button>
  const all = (id: string, h: string) => link('kotoba', h, '單元總覽', sec === id && !unit)
  const topics = (c: string, id: string) => themes.filter(t => t.cat === c).map(t => t.ready ? link('kotoba', 'theme-' + t.id, t.zh, sec === id && unit === t.id, !!k.done[t.id]) : <span key={t.id} className="wait">{t.zh}（準備中）</span>)
  const fin = (c: string) => items.filter(i => i.course === c).every(i => s.done[i.id])
  return <div className="menu" ref={box}>
    <a className="mhome" href={to('main', 'home')} aria-current={sec === 'main' && unit === 'home' ? 'page' : undefined}><strong>日文日和</strong><span><Icon n="home" />首頁</span></a>
    {head('main', '軸線教程')}
    {open.main && <div className="mb">{link('main', 'today', '今天的 10 分鐘', sec === 'main' && unit === 'today')}{link('main', 'plan', '主線進度表', sec === 'main' && unit === 'plan')}{link('main', 'game', '闖關 24 級', sec === 'main' && unit === 'game')}<b>課程</b>{COURSES.map(c => link('main', 'course-' + c.id, c.name, sec === 'main' && unit === 'course-' + c.id, fin(c.id)))}<b>其他</b>{link('main', 'practice', '練習', sec === 'main' && unit === 'practice')}{link('main', 'words', '單字庫', sec === 'main' && unit === 'words')}</div>}
    {head('kana', '學五十音')}
    {open.kana && <div className="mb">{all('kana', 'kana')}{SETS.map(c => <div key={c}><b>{c}</b>{kana.filter(t => t.set === c).map(t => link('kotoba', 'k-' + t.id, t.zh, sec === 'kana' && unit === t.id, !!k.kdone[t.id]))}</div>)}</div>}
    {head('word', '基礎單字')}
    {open.word && <div className="mb">{all('word', 'home')}{CATS.map(c => <div key={c}><b>{c}</b>{topics(c, 'word')}</div>)}</div>}
    {head('gram', '基礎文法')}
    {open.gram && <div className="mb num">{all('gram', 'grammar')}{lessons.map((l, i) => link('kotoba', 'g-' + l.id, `${i + 1}　${l.zh}`, sec === 'gram' && unit === l.id, !!k.gram[l.id]))}</div>}
    {head('phrase', PHRASE)}
    {open.phrase && <div className="mb">{all('phrase', 'phrases')}{PCATS.map(c => <div key={c}><b>{groupName(c)}</b>{topics(c, 'phrase')}</div>)}</div>}
    {head('type', '日打學習')}
    {open.type && <div className="mb">{all('type', 'type')}{link('kotoba', 'type-map', '鍵盤對照表', sec === 'type' && unit === 'map')}{typing.map(u => link('kotoba', 'y-' + u.id, +u.id ? `${u.id}　${u.zh}` : u.zh, sec === 'type' && unit === u.id, !!k.tdone[u.id]))}{link('kotoba', 'type-words', '教材單字練習', sec === 'type' && unit === 'words')}</div>}
    <div className="mb flat"><b>單字與文法</b>{link('kotoba', 'practice', '練習', sec === 'drill' && unit === 'practice')}{link('kotoba', 'review', '複習', sec === 'drill' && unit === 'review')}</div>
    <div className="mb flat last">{link(site, 'hard', `不熟複習區${Object.keys(s.hard).length ? `（${Object.keys(s.hard).length}）` : ''}`, sec === 'hard')}<a href={site === 'main' ? './guide/index.html' : '../guide/index.html'}><span>本站使用介紹</span></a>{link('main', 'admin', '管理者用', sec === 'admin')}{link(site, 'config', '設定', sec === 'config')}</div>
  </div>
}
/** 手機上方列與單元選單 */
export function TopBar({ site, route, title }: { site: Site; route: string; title: string }) {
  const [on, setOn] = useState(false), ref = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null)
  useEffect(() => { setOn(false) }, [route])
  useEffect(() => {
    if (!on) return
    ref.current?.focus(); document.body.style.overflow = 'hidden'
    const e = (x: KeyboardEvent) => { if (x.key === 'Escape') { setOn(false); btn.current?.focus() } }; addEventListener('keydown', e)
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', e) }
  }, [on])
  return <><header className="topbar"><button ref={btn} aria-expanded={on} onClick={() => setOn(true)}><Icon n="menu" />單元</button><span>{title}</span>{(site === 'kotoba' || route !== 'home') && <a className="tohome" href={site === 'main' ? '#home' : '../index.html#home'}><Icon n="home" />首頁</a>}</header>
    {on && <div className="uback" onClick={() => setOn(false)}><div className="usheet" role="dialog" aria-modal="true" aria-label="選擇單元" tabIndex={-1} ref={ref} onClick={e => { e.stopPropagation(); if ((e.target as Element).closest('a')) setOn(false) }}><div className="uhead"><strong>選擇單元</strong><button className="ic" aria-label="關閉選單" onClick={() => { setOn(false); btn.current?.focus() }}><Icon n="close" /></button></div><Menu site={site} route={route} /></div></div>}</>
}
/** 每頁頁尾的版權聲明 */
export const Copyright = () => <footer className="copy"><p>© 2026 Eric・日文日和　版權所有</p><p>本站的教材編排、文字與插圖僅供個人學習。未經書面同意，請勿轉載、改作、散布或用於商業用途。日文語音由 VOICEVOX Nemo 產生。</p></footer>
