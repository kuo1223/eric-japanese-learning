import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '../style.css'
import './kotoba.css'
import { groupName, type Theme, type Word } from './parse.ts'
import { byId, isPhrase, lessons, parsed, phrases, phraseThemes, themes, vocab, waiting, words, wordThemes } from './content.ts'
import { Quiz, same, say, shuffle, tok, WordFace } from './words.tsx'
import { GrammarHome, GrammarLesson, GrammarQuiz } from './grammar.tsx'
import { KanaHome, KanaQuiz, KanaUnit } from './kana.tsx'
import { TypeHome, TypeMap, TypePractice, TypeQuiz, TypeUnit, TypeWords } from './typing.tsx'
import { Picture } from './picture.tsx'
import { Copyright, Menu, TopBar } from '../menu.tsx'
import { empty, kAnswer, kError, kExport, kFinish, kget, kInit, kParse, kset, kToday, useK, type KState } from './store.ts'
import { type Token } from '../lib/content.ts'
import { wordItem } from '../lib/listen.ts'
import { dayKey, init, mark, setting, useStore } from '../lib/store.ts'
import { speak, stop, speakToken } from '../lib/speech.ts'
import { App, Bar, Icon, ListenBtns, ListenOpts, ListenView, ReadOpts, Ruby, Seg, toRomaji, useApp, VoiceNotice, Voices, WordDock, WordPop } from '../ui.tsx'
import { Extras } from '../extra.tsx'
import { HardCards, HardLink, HardPage } from '../hard.tsx'
import { dueAll, ReviewAll } from '../review.tsx'
import { useStudyTime } from '../lib/clock.ts'
import { Keep, useKeep } from '../keep.tsx'
import { boot } from '../lib/update.ts'
import { NewVersion, Version } from '../update.tsx'

const ALL = [...new Set(parsed.themes.map(t => t.cat))], CATS = [...new Set(wordThemes.map(t => t.cat))]
const stat = (s: KState, ws: Word[]) => ws.filter(w => s.srs[w.id]).length

/** 接著學：上次還沒完成的主題，沒有就從第一個還沒完成的開始 */
const nextOf = (s: KState, a: Theme[]) => a.find(x => x.id === s.last && !s.done[x.id]) ?? a.find(x => !s.done[x.id]) ?? a[0]
function Tile({ x }: { x: Theme }) {
  const s = useK(), { go } = useApp(), n = stat(s, x.words)
  return <button className="tile" onClick={() => go('theme-' + x.id)}><Picture p={x.cover} /><span><strong lang="ja">{x.ja}</strong><span className="muted">{x.zh}｜{s.done[x.id] ? '已完成' : `${n}／${x.words.length}`}</span><Bar v={n / x.words.length} label={x.zh + '進度'} /></span></button>
}
function NextTheme({ x }: { x: Theme }) {
  const s = useK(), { go } = useApp()
  return <button className="next" onClick={() => go('theme-' + x.id)}><span className="muted">{s.last === x.id ? '繼續上次' : '從這裡開始'}</span><strong lang="ja">{x.ja}</strong><span>{x.zh}</span></button>
}
/** 常用短句：整句背、依場合分 */
function Phrases() {
  const s = useK(), n = stat(s, phrases)
  return <><h1>常用短句</h1><p>依場合整句記，聽熟了就能直接說出口。</p><div className="row"><div className="grow"><Bar v={n / phrases.length} label="短句學習進度" /></div><span>{n}／{phrases.length} 句</span></div>
    <NextTheme x={nextOf(s, phraseThemes)} />{[...new Set(phraseThemes.map(x => x.cat))].map(c => <section key={c}><h2>{groupName(c)}</h2><div className="tiles">{phraseThemes.filter(x => x.cat === c).map(x => <Tile key={x.id} x={x} />)}</div></section>)}</>
}
function Home() {
  const s = useK(), { go } = useApp(), d = dueAll(useStore(), s).length, t = kToday(s)
  return <><div className="khero"><img src="./hero.webp" alt="木造小學與上學的孩子們" width="1200" height="800" /><div><h1>基礎單字</h1><p>看圖學日常單字</p></div></div>
    <div role="navigation" className="tlinks" aria-label="主題連結"><div><b>假名</b><p><a href="#kana">學五十音</a></p></div>{CATS.map(c => <div key={c}><b>{c}</b><p>{parsed.themes.filter(x => x.cat === c).map(x => x.ready ? <a key={x.id} href={'#theme-' + x.id} className={s.done[x.id] ? 'ok' : ''}>{x.zh}</a> : <span key={x.id}>{x.zh}（插圖準備中）</span>)}</p></div>)}<div><b>其他</b><p><a href="#grammar">基礎文法 {lessons.length} 課</a><a href="#phrases">常用短句</a><a href="#type">日打學習</a><a href="../index.html">日文日和</a></p></div></div>
    <div className="kstat"><div><b>{stat(s, vocab)}／{vocab.length}</b><span>學過的字</span></div><button onClick={() => go('review')}><b>{d}</b><span>待複習</span></button><div><b>{t.right}</b><span>今天答對</span></div></div><HardLink />
    <NextTheme x={nextOf(s, wordThemes)} />
    {CATS.map(c => <section key={c}><h2>{c}</h2><div className="tiles">{wordThemes.filter(x => x.cat === c).map(x => <Tile key={x.id} x={x} />)}</div>{waiting.some(x => x.cat === c) && <p className="muted">{waiting.filter(x => x.cat === c).map(x => x.zh).join('、')}：插圖完成後就會出現。</p>}</section>)}</>
}

function ThemePage({ id }: { id: string }) {
  const s = useK(), g = useStore().settings, { go, open, sel, toast } = useApp(), t = themes.find(x => x.id === id)
  useEffect(() => { if (t) kset({ last: id }) }, [id])
  if (!t) return <><h1>找不到這個主題</h1><button onClick={() => go('home')}>回首頁</button></>
  const ph = isPhrase(id), group = ph ? phraseThemes : wordThemes, nx = group[group.indexOf(t) + 1]
  return <ListenView id={t.id} name={t.zh} items={t.words.map(w => wordItem(w.lemma))} pic={i => <Picture p={t.words[i].pic} />}><button className="link back" onClick={() => go(ph ? 'phrases' : 'home')}><Icon n="back" />{ph ? '全部短句' : '全部主題'}</button><h1 lang="ja">{t.ja}</h1><p className="muted">{t.zh}｜{t.words.length} {ph ? '句' : '個字'}</p><p className="box">{t.tip}</p>
    <div className="row wrap"><button className="main" onClick={() => go(`learn-${t.id}-0`)}>一張一張學</button><button onClick={() => go('quiz-' + t.id)}>{ph ? '練習' : '小測驗'}</button><ListenBtns id={t.id} items={t.words.map(w => wordItem(w.lemma))} /></div><ReadOpts />
    <div className="wg">{t.words.map(w => <button key={w.id} data-word className={'wc' + (sel?.lemma === w.lemma ? ' sel' : '')} onClick={e => open(tok(w), e.currentTarget)}><Picture p={w.pic} /><span className="ja t"><Ruby m={w.lemma.markup} off={!g.ruby} /></span>{g.romaji && <small>{toRomaji(w.lemma.say)}</small>}{g.zh && <small>{w.lemma.zh}</small>}</button>)}</div>
    <Extras at={['theme-' + t.id, ...t.words.map(w => w.id)]} />
    {!ph && <button className="next calm" onClick={() => go('quiz-' + t.id)}><span className="muted">學完了，測測看</span><strong>小測驗 10 題</strong><span>聽音、選字、讀音、意思、拼假名，每次題目都不一樣</span></button>}
    <div className="row wrap end"><button className={s.done[t.id] ? '' : 'main'} onClick={() => { kFinish(t.id, t.words.map(w => w.id)); toast('完成，明天開始安排複習') }}>{s.done[t.id] ? '再次完成' : '完成這個主題'}</button>{nx && <button onClick={() => go('theme-' + nx.id)}>下一個主題</button>}</div></ListenView>
}

function Learn({ id, n }: { id: string; n: number }) {
  const t = themes.find(x => x.id === id), { go } = useApp(), w = t?.words[n]
  useEffect(() => { if (w) say(w) }, [w])
  if (!t || !w) return <ThemePage id={id} />
  const last = n === t.words.length - 1
  return <><div className="row"><button className="link back" onClick={() => go('theme-' + id)}><Icon n="back" />{t.zh}</button><div className="grow"><Bar v={(n + 1) / t.words.length} label="進度" /></div><span>{n + 1}／{t.words.length}</span></div>
    <div className="kcard"><Picture p={w.pic} /><WordFace w={w} /></div>
    <div className="duo"><button disabled={!n} onClick={() => go(`learn-${id}-${n - 1}`)}>上一張</button><button className="main" onClick={() => go(last ? 'quiz-' + id : `learn-${id}-${n + 1}`)}>{last ? isPhrase(id) ? '開始練習' : '開始小測驗' : '下一張'}</button></div></>
}

/* 練習 */
function Match() {
  const { go } = useApp(), [r, setR] = useState(0), g = useStore().settings, [L, W] = useMemo(() => { const o: Word[] = []; for (const w of shuffle(words)) if (o.length < 5 && !o.some(x => same(x, w))) o.push(w); return [o, shuffle(o)] }, [r])
  const [a, setA] = useState(''), [b, setB] = useState(''), [gone, setG] = useState<string[]>([]), [bad, setBad] = useState<string[]>([]), [miss, setM] = useState(0)
  const go2 = (x: string, y: string) => { if (!x || !y) return; if (x === y) { kAnswer(x, true); mark('word', true); say(byId.get(x)!); setG([...gone, x]); setA(''); setB('') } else { kAnswer(x, false); mark('word', false); setM(miss + 1); setBad([x, y]); setA(''); setB(''); setTimeout(() => setBad([]), 700) } }
  if (gone.length === L.length) return <section className="result"><h1>配對完成</h1><p>{miss ? `配錯 ${miss} 次，相關的字已排入複習。` : '一次都沒有配錯。'}</p><div className="row wrap"><button className="main" onClick={() => { setG([]); setM(0); setR(r + 1) }}>再玩一次</button><button onClick={() => go('practice')}>結束</button></div></section>
  const c = (id: string, p: string, k: number) => (gone.includes(id) ? 'gone' : p === id ? 'pick' : bad[k] === id ? 'bad' : '')
  return <><button className="link back" onClick={() => go('practice')}><Icon n="back" />離開</button><h1 className="ask">把圖和字配成一對</h1><div className="match"><div>{L.map((w, i) => <button key={w.id} aria-label={`第 ${i + 1} 張圖`} aria-pressed={a === w.id} className={c(w.id, a, 0)} onClick={() => { setA(w.id); go2(w.id, b) }}><Picture p={w.pic} /></button>)}</div><div>{W.map(w => <button key={w.id} aria-pressed={b === w.id} className={c(w.id, b, 1)} onClick={() => { setB(w.id); say(w); go2(a, w.id) }}><Ruby m={w.lemma.markup} off={!g.ruby} /></button>)}</div></div></>
}
function Practice() {
  const s = useK(), { go } = useApp(), d = dueAll(useStore(), s).length, wr = words.filter(w => (s.srs[w.id]?.wrong ?? 0) > 0).length
  return <><h1>練習</h1><button className="next" onClick={() => go('quiz-all')}><span className="muted">綜合練習</span><strong>10 題混合主題</strong><span>聽音選圖、看圖選字</span></button><section className="duo"><button className="card" disabled={!d} onClick={() => go('review')}><b className="num">{d}</b><span>待複習</span></button><button className="card" disabled={!wr} onClick={() => go('quiz-wrong')}><b className="num">{wr}</b><span>答錯過的字</span></button></section><HardLink />
    <section><h2>選擇題型</h2><ul className="list">{[['listen', '聽音選圖', '聽發音，選出正確的圖'], ['look', '看圖選字', '看圖，選出正確的日文'], ['match', '圖字配對', '把 5 組圖和字配起來']].map(([k, n, x]) => <li className="les" key={k}><button className="grow" onClick={() => go('quiz-' + k)}><span><span className="t">{n}</span><span className="muted">{x}</span></span></button></li>)}</ul></section>
    <section><h2>依主題練習</h2>{ALL.map(c => <div key={c}><h3>{c}</h3><div className="row wrap">{themes.filter(t => t.cat === c).map(t => <button key={t.id} onClick={() => go('quiz-' + t.id)}>{t.zh}</button>)}</div></div>)}</section></>
}
function Config() {
  const g = useStore().settings, { toast } = useApp(), [txt, setT] = useState(''), [pend, setP] = useState<KState | null>(null), [err, setE] = useState(''), [wipe, setW] = useState(false), file = useRef<HTMLInputElement>(null)
  const read = (t: string) => { try { setP(kParse(t)); setE('') } catch (e) { setP(null); setE((e as Error).message) } }
  const swap = (n: KState, m: string) => { const o = kget(); kset(n); setP(null); setT(''); setW(false); toast(m, () => kset(o)) }
  const out = async () => { const f = new File([kExport()], `基礎單字備份-${dayKey()}.json`, { type: 'application/json' }); try { if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return } } catch (e) { if ((e as Error).name === 'AbortError') return } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); toast('已送出備份檔下載') }
  return <><h1>設定</h1><Version /><a className="btn" href="../index.html"><Icon n="back" />回到日文日和</a><p className="muted">語音、字級和顯示方式與日文日和共用；學習進度分開儲存。</p>
    <section id="voice-sec"><h2>語音</h2><h3>日文聲音</h3><Voices /><h3>播放速度</h3><Seg label="播放速度" value={g.rate} set={v => setting({ rate: v })} items={[[.5, '0.5×'], [.75, '0.75×'], [1, '1.0×']]} /><button onClick={() => speak('おはようございます。')}><Icon n="play" fill />試聽</button></section>
    <section><h2>連續聽</h2><ListenOpts more /><p className="muted">不看畫面時用。每個單元都有「連續聽」，播放速度沿用上面的設定。</p></section>
    <section><h2>顯示</h2><ReadOpts /><h3>點字時的解說</h3><Seg label="點字時的解說" value={g.panel} set={v => setting({ panel: v })} items={[['pop', '單字旁小視窗'], ['dock', '下方固定視窗']]} /><h3>日文字級</h3><Seg label="日文字級" value={g.size} set={v => setting({ size: v })} items={[[.88, '小'], [1, '中'], [1.18, '大'], [1.36, '特大']]} /></section>
    <section><h2>備份與還原</h2><p>這裡備份五十音、日打學習、基礎單字、基礎文法和常用短句的進度，和日文日和的備份分開。每週主線、強弱項和不熟複習區存在日文日和的備份裡。</p><div className="row wrap"><button className="main" onClick={out}>匯出 JSON 備份</button><button onClick={() => file.current?.click()}>選擇備份檔</button></div><input ref={file} id="k-file" type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(await f.text()) }} /><label>或貼上備份內容<textarea id="k-paste" rows={3} value={txt} onChange={e => setT(e.target.value)} /></label>{txt.trim() && <button onClick={() => read(txt)}>讀取貼上的內容</button>}{err && <p className="err" role="alert">{err}</p>}{pend && <div className="box"><p>備份內有 {Object.keys(pend.srs).length} 個學過的字。還原會取代目前進度。</p><div className="row"><button className="main" onClick={() => swap(pend, '已還原備份')}>還原並取代</button><button onClick={() => setP(null)}>取消</button></div></div>}</section>
    <section><h2>清除進度</h2>{wipe ? <div className="box"><p>清除五十音、日打學習、基礎單字、基礎文法和常用短句的進度，不影響日文日和。</p><div className="row"><button className="danger" onClick={() => swap(empty(), '已清除進度')}>確定清除</button><button onClick={() => setW(false)}>取消</button></div></div> : <button onClick={() => setW(true)}>清除子站的學習進度</button>}</section></>
}

const NAV = [['kana', '五十音', 'kana'], ['home', '單字', 'kids'], ['grammar', '文法', 'course'], ['phrases', '短句', 'phrase'], ['practice', '練習', 'practice'], ['review', '複習', 'words'], ['config', '設定', 'settings']] as const
const read = () => location.hash.slice(1) || 'home'
function Main() {
  const g = useStore().settings; useK(); useStudyTime()
  const [r, setR] = useState(read), [w, setW] = useState<{ t: Token; el?: HTMLElement }>(), [msg, setMsg] = useState<{ m: string; undo?: () => void }>(), tm = useRef(0), kp = useKeep('kotoba', r)
  const go = useCallback((h: string) => { kp.leave(h); stop(); setW(undefined); location.hash = h; setR(h) }, []), open = useCallback((t: Token, el?: HTMLElement) => { speakToken(t); setW({ t, el }) }, [])
  const toast = useCallback((m: string, undo?: () => void) => { clearTimeout(tm.current); setMsg({ m, undo }); tm.current = window.setTimeout(() => setMsg(undefined), undo ? 7000 : 2500) }, [])
  useEffect(() => { const f = () => { kp.leave(read()); stop(); setW(undefined); setR(read()) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { const d = document.documentElement; if (g.theme === 'auto') delete d.dataset.mode; else d.dataset.mode = g.theme; d.style.setProperty('--ja', String(g.size)) }, [g.theme, g.size])
  const dock = g.panel === 'dock' && /^(theme|learn|g)-/.test(r); useEffect(() => { document.documentElement.classList.toggle('docked', dock) }, [dock])
  const here = w && words.find(x => x.lemma === w.t.lemma), detail = here && !r.startsWith('learn-') ? () => go(`learn-${here.theme}-${themes.find(t => t.id === here.theme)!.words.indexOf(here)}`) : undefined
  const p = kp.page, m = p.match(/^learn-(\w+)-(\d+)$/), tab = /^(type|y[pq]?-)/.test(r) ? 'type' : /^kq?-/.test(r) ? 'kana' : r.startsWith('g') ? 'grammar' : r.startsWith('quiz') ? 'practice' : /^(review|hard)/.test(r) ? 'review' : NAV.some(n => n[0] === r) ? r : isPhrase(r.match(/^(?:theme|learn)-(\w+)/)?.[1] ?? '') ? 'phrases' : 'home'
  let page: ReactNode = <Home />
  if (!p) page = null; else if (m) page = <Learn key={p} id={m[1]} n={+m[2]} />; else if (p.startsWith('theme-')) page = <ThemePage key={p} id={p.slice(6)} />; else if (p === 'quiz-match') page = <Match />; else if (p.startsWith('quiz-')) page = <Quiz key={p} kind={p.slice(5)} />; else if (p.startsWith('review')) page = <ReviewAll key={p} />; else if (p === 'phrases') page = <Phrases />; else if (p === 'grammar') page = <GrammarHome />; else if (p.startsWith('g-')) page = <GrammarLesson key={p} id={p.slice(2)} />; else if (p.startsWith('gq-')) page = <GrammarQuiz key={p} id={p.slice(3)} />; else if (p === 'kana') page = <KanaHome />; else if (p.startsWith('k-')) page = <KanaUnit key={p} id={p.slice(2)} />; else if (p.startsWith('kq-')) page = <KanaQuiz key={p} kind={p.slice(3)} />; else if (p === 'type') page = <TypeHome />; else if (p === 'type-words') page = <TypeWords />; else if (p === 'type-map') page = <TypeMap />; else if (p.startsWith('y-')) page = <TypeUnit key={p} id={p.slice(2)} />; else if (p.startsWith('yp-')) page = <TypePractice key={p} id={p.slice(3)} />; else if (p.startsWith('yq-')) page = <TypeQuiz key={p} kind={p.slice(3)} />; else if (p === 'hard') page = <HardPage />; else if (p === 'hard-cards') page = <HardCards />; else if (p === 'practice') page = <Practice />
  return <App.Provider value={{ open, go, toast, sel: w?.t }}>
    <nav className="side" aria-label="全站選單"><Menu site="kotoba" route={r} /></nav><TopBar site="kotoba" route={r} title={tab === 'type' ? '日打學習' : tab === 'kana' ? '學五十音' : tab === 'grammar' ? '基礎文法' : tab === 'phrases' ? '常用短句' : '基礎單字'} />
    <nav className="bot" aria-label="主選單">{NAV.map(([h, n, i]) => <button key={h} aria-current={tab === h ? 'page' : undefined} onClick={() => go(h)}><Icon n={i} />{n}</button>)}</nav>
    <main>{kError && <p className="err" role="alert">{kError}</p>}{r === 'home' && <NewVersion />}<Keep page={page} config={r === 'config' && <Config />} back={kp.back ? () => go(kp.back!) : undefined} /><Copyright /></main>
    {dock && <WordDock t={w?.t} detail={detail} />}{w?.el && !dock && <WordPop t={w.t} el={w.el} detail={detail} close={() => setW(undefined)} />}
    <VoiceNotice settings={() => { go('config'); setTimeout(() => document.getElementById('voice-sec')?.scrollIntoView(), 80) }} />
    {msg && <div className="toast" role="status">{msg.m}{msg.undo && <button onClick={() => { msg.undo!(); setMsg(undefined) }}>復原</button>}</div>}
  </App.Provider>
}
boot('../').then(() => Promise.all([init(), kInit()])).then(() => createRoot(document.getElementById('root')!).render(<StrictMode><Main /></StrictMode>))
