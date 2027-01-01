/** 闖關「日本出差」：每週主線一關，五個小關卡，約三分鐘。題目只出那一週學過的內容，答錯的排進複習 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import raw from './content/game.txt?raw'
import { spoken, type Token } from './lib/content.ts'
import { parseGame, type Stage } from './lib/game.ts'
import { checkOrder, chunks, orderQ, type Question } from './lib/quiz.ts'
import { speak, stop } from './lib/speech.ts'
import { mark, useStore, type State } from './lib/store.ts'
import { lessons, parsed, themes } from './kotoba/content.ts'
import type { Word } from './kotoba/parse.ts'
import { Picture } from './kotoba/picture.tsx'
import { kAnswer } from './kotoba/store.ts'
import { same, say, shuffle } from './kotoba/words.tsx'
import { sayGrade } from './sents.ts'
import { plan } from './stats.ts'
import { Talk } from './today.tsx'
import { App, Bar, Icon, Ruby, useApp } from './ui.tsx'

const game = parseGame(raw, parsed.lex); if (game.errors.length) console.warn(game.errors)
export const stages = game.stages
/** 星星只記在這台裝置，不算學習進度，也不進備份 */
const KEY = 'game', load = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
const save = (n: number, v: number) => { const o = load(); if ((o[n] ?? 0) < v) try { localStorage.setItem(KEY, JSON.stringify({ ...o, [n]: v })) } catch { /* 無法儲存時照樣可以玩 */ } }
/** 那一週全部學完就解鎖；試玩版全部開放 */
const TRIAL = import.meta.env.MODE === 'trial'
export const isOpen = (s: State, n: number) => TRIAL || plan.weeks[n - 1].days.every(d => s.path.done[d.id])
const left = (s: State, n: number) => plan.weeks[n - 1].days.filter(d => !s.path.done[d.id]).length

const mk = (t: Token[]) => t.map(x => x.markup).join(''), LIMIT = 45
const steps = (n: number) => plan.weeks[n - 1].days.flatMap(d => d.steps)
const pool = (n: number) => { const o: Word[] = []; for (const x of steps(n)) if (x.t === 'words') o.push(...themes.find(t => t.id === x.id)!.words.slice(x.a - 1, x.b)); return o }
/** 挑 n 個圖、讀音和中文都不一樣的字 */
const pick = (a: Word[], n: number, no: Word[] = []) => { const o: Word[] = []; for (const w of shuffle(a)) if (o.length < n && ![...o, ...no].some(x => same(x, w) || x.lemma.zh === w.lemma.zh)) o.push(w); return o }
type Order = Question & { strict: boolean }
/** 詞組不到三個的短句，改成一個詞一塊，而且順序要完全一樣 */
function orders(n: number): Order[] {
  const ex = steps(n).filter(x => x.t === 'gram').flatMap(x => lessons.find(l => l.id === x.id)!.ex.map(e => ({ id: e.id, tokens: e.tokens, zh: e.zh }))).filter(e => !e.tokens.some(t => t.surface === '、') && e.tokens.filter(t => t.surface === '。').length === 1)
  return shuffle(ex).map(e => {
    const q = orderQ(e), k = e.tokens.filter(t => t.lemma).map(t => t.markup)
    return chunks(e.tokens).length >= 3 ? { ...q, strict: false } : { ...q, strict: true, answer: k.join('|'), options: shuffle(k) }
  }).filter(q => q.options!.length >= 3 && q.options!.length <= 6 && new Set(q.options).size === q.options!.length).slice(0, 2)
}

const Stars = ({ n }: { n: number }) => <span className="stars" role="img" aria-label={`${n} 顆星`}>{[1, 2, 3].map(i => <span key={i} className={i <= n ? 'on' : ''}>★</span>)}</span>

export function GamePage() {
  const s = useStore(), { go } = useApp(), got = load(), sum = Object.values(got).reduce((a, b) => a + b, 0)
  return <><button className="link back" onClick={() => go('home')}><Icon n="back" />首頁</button><h1>日本出差闖關</h1><p>每週的內容學完，就解鎖一關。一關約三分鐘，只考學過的。</p><p className="muted">目前 {sum}／{stages.length * 3} 顆星</p>
    <ol className="gmap">{stages.map(x => { const o = isOpen(s, x.n); return <li key={x.n}><button disabled={!o} onClick={() => go('game-' + x.n)}><Picture p={{ img: x.pic }} /><span><b>第 {x.n} 關　{x.zh}</b><span className="muted">{o ? plan.weeks[x.n - 1].zh : `再學 ${left(s, x.n)} 天解鎖`}</span>{o && <Stars n={got[x.n] ?? 0} />}</span></button></li> })}</ol></>
}

/** 答完才出現的說明和下一題 */
function After({ ok, children, next }: { ok: boolean; children: ReactNode; next: () => void }) {
  const ref = useRef<HTMLButtonElement>(null); useEffect(() => ref.current?.focus(), [])
  return <section className={'fb ' + (ok ? 'ok' : 'no')} role="status"><h2>{ok ? '答對了' : '再記一次'}</h2>{children}<button ref={ref} className="main wide" onClick={next}>繼續</button></section>
}
type Part = { miss: () => void; end: () => void }

function Listen({ ws, miss, end }: Part & { ws: Word[] }) {
  const qs = useMemo(() => pick(ws, 4).map(w => ({ w, ops: shuffle([w, ...pick(ws, 3, [w])]) })), []), [i, setI] = useState(0), [a, setA] = useState(''), q = qs[i]
  useEffect(() => { say(q.w) }, [i])
  const tap = (w: Word) => { if (a) return; const y = w.id === q.w.id; setA(w.id); kAnswer(q.w.id, y); mark('listen', y); if (!y) miss(); say(q.w) }
  return <><h2 className="ask">聽到的是哪張圖？<small className="muted">{i + 1}／{qs.length}</small></h2><button onClick={() => say(q.w)}><Icon n="play" fill />再聽一次</button>
    <div className="kops two" key={i}>{q.ops.map((o, k) => <button key={o.id} disabled={!!a} aria-label={a ? o.lemma.zh : `第 ${k + 1} 張圖`} className={a ? o.id === q.w.id ? 'ok' : o.id === a ? 'no' : '' : ''} onClick={() => tap(o)}><Picture p={o.pic} /></button>)}</div>
    {a && <After ok={a === q.w.id} next={() => { setA(''); if (i + 1 < qs.length) setI(i + 1); else end() }}><p className="q"><Ruby m={q.w.lemma.markup} /></p><p>{q.w.lemma.zh}</p></After>}</>
}
function Match({ ws, miss, end }: Part & { ws: Word[] }) {
  const [L, R] = useMemo(() => { const o = pick(ws.filter(w => w.lemma.zh !== w.lemma.surface), 5) /* 十＝十 這種不用配 */; return [o, shuffle(o)] }, []), [a, setA] = useState(''), [b, setB] = useState(''), [gone, setG] = useState<string[]>([]), [bad, setBad] = useState<string[]>([]), [t, setT] = useState(LIMIT), fin = gone.length === L.length, late = useRef(false), ruby = useStore().settings.ruby
  useEffect(() => { if (fin) return; const h = setInterval(() => setT(x => Math.max(0, x - 1)), 1000); return () => clearInterval(h) }, [fin])
  useEffect(() => { if (!t && !fin && !late.current) { late.current = true; miss() } }, [t])
  const both = (x: string, y: string) => { if (!x || !y) return; setA(''); setB(''); const ok = x === y; kAnswer(x, ok); mark('word', ok); if (ok) { say(L.find(w => w.id === x)!); setG(g => [...g, x]) } else { miss(); setBad([x, y]); setTimeout(() => setBad([]), 700) } }
  const c = (id: string, p: string, k: number) => gone.includes(id) ? 'gone' : p === id ? 'pick' : bad[k] === id ? 'bad' : ''
  return <><h2 className="ask">日文和中文配成一對<small className="muted">{t ? `剩 ${t} 秒` : '時間到，慢慢配完就好'}</small></h2><Bar v={t / LIMIT} label="剩餘時間" />
    <div className="match txt"><div>{L.map(w => <button key={w.id} lang="ja" aria-pressed={a === w.id} className={c(w.id, a, 0)} onClick={() => { setA(w.id); both(w.id, b) }}><Ruby m={w.lemma.markup} off={!ruby} /></button>)}</div><div>{R.map(w => <button key={w.id} aria-pressed={b === w.id} className={c(w.id, b, 1)} onClick={() => { setB(w.id); both(a, w.id) }}>{w.lemma.zh}</button>)}</div></div>
    {fin && <After ok next={end}><p>{late.current ? '全部配完了。' : `全部配完，還剩 ${t} 秒。`}</p></After>}</>
}
function Build({ qs, miss, end }: Part & { qs: Order[] }) {
  const [i, setI] = useState(0), [got, setG] = useState<number[]>([]), [ans, setA] = useState<boolean>(), q = qs[i], all = q.options!
  const submit = () => { const g = got.map(x => all[x]), y = q.strict ? g.join('|') === q.answer : checkOrder(q, g) !== 'no'; setA(y); mark('gram', y); sayGrade(q.reveal!, y); if (!y) miss(); speak(q.say!) }
  return <><h2 className="ask">排成一句話<small className="muted">{i + 1}／{qs.length}</small></h2><p>{q.zh}</p>
    <div className="slot" aria-label="你的句子">{got.length ? got.map(x => <button key={x} disabled={ans !== undefined} onClick={() => setG(got.filter(y => y !== x))}><Ruby m={all[x]} /></button>) : <span className="muted">依序點下面的詞</span>}</div><div className="row wrap">{all.map((o, x) => !got.includes(x) && <button key={x} onClick={() => setG([...got, x])}><Ruby m={o} /></button>)}</div>
    {ans === undefined ? <button className="main wide" disabled={got.length !== all.length} onClick={submit}>排好了</button> : <After ok={ans} next={() => { setG([]); setA(undefined); if (i + 1 < qs.length) setI(i + 1); else end() }}><p className="q"><Ruby m={q.reveal!} /></p>{!ans && <p>{q.why}</p>}</After>}</>
}
function Act({ st, miss, end }: Part & { st: Stage }) {
  const qs = useMemo(() => shuffle(st.scenes).slice(0, 2).map(x => ({ ...x, ops: shuffle(x.options) })), []), [i, setI] = useState(0), [a, setA] = useState<Token[]>(), q = qs[i], ok = q.options[0]
  const tap = (o: Token[]) => { if (a) return; setA(o); mark('talk', o === ok); if (o !== ok) miss(); speak(ok.map(spoken).join('')) }
  return <><h2 className="ask">這時候該怎麼說？<small className="muted">{i + 1}／{qs.length}</small></h2><div className="gscene"><Picture p={{ img: st.pic }} /><p>{q.q}</p></div>
    <div className="gops" key={i}>{q.ops.map(o => <button key={mk(o)} lang="ja" disabled={!!a} className={a ? o === ok ? 'ok' : o === a ? 'no' : '' : ''} onClick={() => tap(o)}><Ruby m={mk(o)} /></button>)}</div>
    {a && <After ok={a === ok} next={() => { setA(undefined); if (i + 1 < qs.length) setI(i + 1); else end() }}><p>{q.why}</p></After>}</>
}

const NAMES = ['聽音', '配對', '組句', '應對', '魔王']
export function GamePlay({ n }: { n: number }) {
  const s = useStore(), ctx = useApp(), { go } = ctx, st = stages.find(x => x.n === n), [round, setR] = useState(0)
  if (!st || !isOpen(s, n)) return <section className="result"><h1>這一關還沒解鎖</h1><p>先把那一週的內容學完，就能來挑戰。</p><div className="row wrap"><button className="main" onClick={() => go('today')}>學今天的 10 分鐘</button><button onClick={() => go('game')}>看所有關卡</button></div></section>
  return <App.Provider value={{ ...ctx, flow: undefined }}><Play key={round} st={st} again={() => setR(round + 1)} /></App.Provider>
}
function Play({ st, again }: { st: Stage; again: () => void }) {
  const { go } = useApp(), [at, setAt] = useState(-1), [miss, setM] = useState(0), ws = useMemo(() => pool(st.n), []), qs = useMemo(() => orders(st.n), []), say = plan.weeks[st.n - 1].say
  useEffect(() => stop, [])
  const end = () => { stop(); scrollTo(0, 0); setAt(x => x + 1) }, p: Part = { miss: () => setM(x => x + 1), end }, stars = miss <= 1 ? 3 : miss <= 4 ? 2 : 1, done = at === NAMES.length, has = stages.some(x => x.n === st.n + 1)
  useEffect(() => { if (done) save(st.n, stars) }, [done])
  if (at < 0) return <section className="gintro"><button className="link back" onClick={() => go('game')}><Icon n="back" />所有關卡</button><Picture p={{ img: st.pic }} /><h1>第 {st.n} 關　{st.zh}</h1><p>{st.intro}</p><ol>{NAMES.map(x => <li key={x}>{x}</li>)}</ol><button className="main wide lg" onClick={end}>出發</button></section>
  if (done) return <section className="result"><h1>過關</h1><Stars n={stars} /><p>{miss ? `失誤 ${miss} 次。答錯的字句會排進複習。` : '一次都沒有失誤，太厲害了。'}</p>{stars < 3 && <p className="muted">失誤 1 次以內就有三顆星。</p>}<div className="row wrap"><button className="main" onClick={() => go('game')}>{has ? '看下一關' : '看所有關卡'}</button><button onClick={again}>再玩一次</button></div></section>
  return <><div className="row fhead"><div className="grow"><strong>第 {st.n} 關　{st.zh}</strong></div><button onClick={() => go('game')}>離開</button></div><ol className="fsteps" aria-label="關卡進度">{NAMES.map((x, i) => <li key={x} className={i < at ? 'ok' : ''} aria-current={i === at ? 'step' : undefined}>{x}</li>)}</ol>
    {at === 0 ? <Listen ws={ws} {...p} /> : at === 1 ? <Match ws={ws} {...p} /> : at === 2 ? <Build qs={qs} {...p} /> : at === 3 ? <Act st={st} {...p} /> : <><h2 className="ask">不看日文，自己說出來</h2><Talk list={say} end={ok => { if (ok < say.length) p.miss(); end() }} /></>}</>
}
