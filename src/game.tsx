/** 闖關：24 級，四個階段。題目從教材自動出，內容表在 src/content/game.txt。答錯的排進複習 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import raw from './content/game.txt?raw'
import { spoken, type Token } from './lib/content.ts'
import { parseGame, type Level, type Scene } from './lib/game.ts'
import { checkOrder, chunks, orderQ, type Question } from './lib/quiz.ts'
import { speak, stop } from './lib/speech.ts'
import { mark, useStore } from './lib/store.ts'
import { lessons, parsed, themes } from './kotoba/content.ts'
import { kanaOf, kata, make, others, rom, sayK, units } from './kotoba/kana.tsx'
import { LISTEN } from './kotoba/ask.ts'
import type { Word } from './kotoba/parse.ts'
import { Picture } from './kotoba/picture.tsx'
import { kAnswer, kanaAnswer } from './kotoba/store.ts'
import { askOf, LookFace, same, say, shuffle } from './kotoba/words.tsx'
import { sayGrade } from './sents.ts'
import { plan } from './stats.ts'
import { Talk } from './today.tsx'
import { App, Bar, Icon, Ruby, useApp, Next, Wrongs, type Miss } from './ui.tsx'

const game = parseGame(raw, parsed.lex), { tiers } = game; if (game.errors.length) console.warn(game.errors)
export const levels = tiers.flatMap(t => t.levels)
/** 星星只記在這台裝置，不算學習進度，也不進備份 */
const KEY = 'game24', load = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
const save = (n: number, v: number) => { const o = load(); if ((o[n] ?? 0) < v) try { localStorage.setItem(KEY, JSON.stringify({ ...o, [n]: v })) } catch { /* 無法儲存時照樣可以玩 */ } }
/** 每個階段的第一級永遠開放，已經會的人可以直接從後面開始；其他要先過前一級 */
const isOpen = (got: Record<string, number>, n: number) => tiers.some(t => t.levels[0].n === n) || got[n - 1] > 0
/** 失誤 1 次以內三顆星、3 次兩顆、5 次一顆，再多就要重新挑戰 */
const starsOf = (miss: number) => miss <= 1 ? 3 : miss <= 3 ? 2 : miss <= 5 ? 1 : 0

const mk = (t: Token[]) => t.map(x => x.markup).join(''), LIMIT = 45
const steps = (w: number) => plan.weeks[w - 1].days.flatMap(d => d.steps), unit = (id: string) => units.find(u => u.id === id)!
const weekWords = (w: number) => steps(w).flatMap(x => x.t === 'words' ? themes.find(t => t.id === x.id)!.words.slice(x.a - 1, x.b) : [])
/** 挑 n 個圖、讀音和中文都不一樣的字 */
const pick = (a: Word[], n: number, no: Word[] = []) => { const o: Word[] = []; for (const w of shuffle(a)) if (o.length < n && ![...o, ...no].some(x => same(x, w) || x.lemma.zh === w.lemma.zh)) o.push(w); return o }

/** 選擇題共用的格式：ops 第一個元素是 key，用來比對答案 */
interface Choice { ask: string; a: string; face: ReactNode; ops: { k: string; show: ReactNode; label?: string }[]; cls: string; hear: () => void; /** 先聽再選 */ first?: boolean; answer: (ok: boolean) => void; after: ReactNode }
function wordQs(ws: Word[], n: number, look = false): Choice[] {
  return pick(ws, n).map(w => {
    const near = pick(ws.filter(x => x.theme === w.theme), 3, [w]), ops = shuffle([w, ...near, ...pick(ws, 3 - near.length, [w, ...near])])
    return { ask: look ? askOf(w) : '聽到的是哪張圖？', a: w.id, face: look ? <div className="kq"><Picture p={w.pic} /></div> : LISTEN[w.theme] && <p className="muted">{LISTEN[w.theme]}</p>, cls: 'two', hear: () => say(w), first: !look,
      ops: ops.map((o, i) => look ? { k: o.id, show: <LookFace w={o} /> } : { k: o.id, show: <Picture p={o.pic} />, label: `第 ${i + 1} 張圖` }), answer: ok => { kAnswer(w.id, ok); mark(look ? 'word' : 'listen', ok) }, after: <><p className="q"><Ruby m={w.lemma.markup} /></p><p>{w.lemma.zh}</p></> }
  })
}
const kanaNote = (k: string) => { const i = kanaOf(units.find(u => u.kind !== 'alike' && kanaOf(u).some(x => x.k === k))!).find(x => x.k === k)!; return <><p className="q"><span lang="ja">{k}</span>　{rom(k)}</p>{i.word ? <p><span lang="ja">{i.word}</span>　{i.zh}</p> : <p>{i.zh}</p>}</> }
function kanaQs(id: string, kind: 'listen' | 'read', n: number): Choice[] {
  return make(id).slice(0, n).map(q => ({ ask: kind === 'read' ? '這個怎麼唸？' : '聽到的是哪一個？', a: q.k, face: kind === 'read' && <p className={'kface' + (q.k.length > 2 ? ' s' : '')} lang="ja">{q.k}</p>, cls: 'kk', hear: () => sayK(q.k), first: kind === 'listen', ops: q.ops.map(o => ({ k: o, show: <span lang={kind === 'read' ? 'en' : 'ja'} className={o.length > 2 ? 's' : ''}>{kind === 'read' ? rom(o) : o}</span> })), answer: ok => { kanaAnswer(q.k, ok); mark('kana', ok) }, after: kanaNote(q.k) }))
}
/** 拼字：聽例詞、看中文，選出正確的寫法。選項把其中一個假名換成容易看錯的 */
function spellQs(id: string, n: number): Choice[] {
  const u = unit(id), a = kanaOf(u).filter(i => u.kind === 'word' || i.word)
  return shuffle(a).slice(0, n).map(i => {
    const w = u.kind === 'word' ? i.k : i.word, ops = shuffle([w, ...others(i.k).map(o => u.kind === 'word' ? o : w.replace(i.k, o))])
    return { ask: '聽發音，選出正確的寫法', a: w, face: <p className="q">{i.zh}</p>, cls: 'col', hear: () => speak(w), first: true, ops: ops.map(o => ({ k: o, show: <span lang="ja">{o}</span> })), answer: ok => { kanaAnswer(i.k, ok); mark('kana', ok) }, after: <p className="q"><span lang="ja">{w}</span>　{rom(w)}</p> }
  })
}
interface Pair { k: string; l: ReactNode; r: ReactNode; hear: () => void; answer: (ok: boolean) => void }
const wordPairs = (ws: Word[]): Pair[] => pick(ws.filter(w => w.pic.num !== undefined || w.lemma.zh !== w.lemma.surface) /* 中文和日文寫法相同的不用配，數字改配阿拉伯數字 */, 5).map(w => ({ k: w.id, l: <Ruby m={w.lemma.markup} />, r: w.pic.num?.toLocaleString('en-US') ?? w.lemma.zh, hear: () => say(w), answer: ok => { kAnswer(w.id, ok); mark('word', ok) } }))
/** 平假名配羅馬字、片假名配平假名、促音長音的詞配中文 */
function kanaPairs(id: string): Pair[] {
  const u = unit(id), zh = new Map(kanaOf(u).map(i => [i.k, i.zh])), o: string[] = []; for (const q of make(id)) if (o.length < 5 && !o.some(x => rom(x) === rom(q.k))) o.push(q.k)
  const hira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
  return o.map(k => ({ k, l: k, r: u.kind === 'word' ? zh.get(k)! : id[0] === 't' ? <span lang="ja">{hira(k)}</span> : rom(k), hear: () => sayK(k), answer: ok => { kanaAnswer(k, ok); mark('kana', ok) } }))
}
type Order = Question & { strict: boolean }
/** 詞組不到三個的短句，改成一個詞一塊，而且順序要完全一樣 */
function orders(ws: number[]): Order[] {
  const ex = ws.flatMap(steps).filter(x => x.t === 'gram').flatMap(x => lessons.find(l => l.id === x.id)!.ex.map(e => ({ id: e.id, tokens: e.tokens, zh: e.zh }))).filter(e => !e.tokens.some(t => t.surface === '、') && e.tokens.filter(t => t.surface === '。').length === 1)
  return shuffle(ex).map(e => {
    const q = orderQ(e), k = e.tokens.filter(t => t.lemma).map(t => t.markup)
    return chunks(e.tokens).length >= 3 ? { ...q, strict: false } : { ...q, strict: true, answer: k.join('|'), options: shuffle(k) }
  }).filter(q => q.options!.length >= 3 && q.options!.length <= 6 && new Set(q.options).size === q.options!.length).slice(0, 2)
}

const Stars = ({ n }: { n: number }) => <span className="stars" role="img" aria-label={`${n} 顆星`}>{[1, 2, 3].map(i => <span key={i} className={i <= n ? 'on' : ''}>★</span>)}</span>
const glyph = (id: string) => id === 'h6' ? 'っ' : id === 't6' ? 'ー' : kanaOf(unit(id))[0].k
const Cover = ({ x }: { x: Level }) => x.kind === 'kana' ? <span className="pic"><b lang="ja" className={glyph(x.ref[0]).length > 1 ? 'two' : ''}>{glyph(x.ref[0])}</b></span> : <Picture p={{ img: x.pic }} />

export function GamePage() {
  const { go } = useApp(), got = load(), sum = levels.reduce((a, x) => a + (got[x.n] ?? 0), 0), title = tiers.filter(t => t.levels.every(x => got[x.n] > 0)).at(-1)?.title, last = Math.max(0, ...levels.filter(x => got[x.n] > 0).map(x => x.n)), nx = levels.find(x => x.n > last && !got[x.n]) ?? levels.find(x => !got[x.n])
  return <><button className="link back" onClick={() => go('home')}><Icon n="back" />首頁</button><h1>闖關</h1><p className="muted">稱號：{title ?? '見習生'}　{sum}／{levels.length * 3} 顆星</p>
    {nx ? <button className="next" onClick={() => go('game-' + nx.n)}><span className="muted">接下來</span><strong>第 {nx.n} 級　{nx.zh}</strong><span>{nx.intro}</span></button> : <p className="box">24 級全部過關。可以回頭把每一級都拿到三顆星。</p>}
    <p>過關就解鎖下一級。已經會的，可以直接從後面的階段開始。</p>
    {tiers.map(t => <section key={t.zh} className="gtier"><h2>{t.zh}<small className="muted">第 {t.levels[0].n}–{t.levels.at(-1)!.n} 級</small></h2><p className="muted">{t.desc}</p>
      <ol className="gmap">{t.levels.map(x => { const o = isOpen(got, x.n); return <li key={x.n}><button disabled={!o} aria-label={`第 ${x.n} 級 ${x.zh}${o ? '' : '，還沒解鎖'}`} onClick={() => go('game-' + x.n)}><Cover x={x} /><b>{x.n}　{x.zh}</b>{o ? <Stars n={got[x.n] ?? 0} /> : <small className="muted">未解鎖</small>}</button></li> })}</ol></section>)}</>
}

/** 答完才出現的說明和下一題 */
function After({ ok, children, next }: { ok: boolean; children: ReactNode; next: () => void }) {
  return <section className={'fb ' + (ok ? 'ok' : 'no')} role="status"><h2>{ok ? '答對了' : '再記一次'}</h2>{children}<Next next={next} label="繼續" cls="wide" /></section>
}
type Part = { miss: (m?: Miss) => void; end: () => void }

function Pick({ qs, miss, end }: Part & { qs: Choice[] }) {
  const [i, setI] = useState(0), [a, setA] = useState(''), q = qs[i]
  useEffect(() => { if (q.first) q.hear() }, [i])
  const tap = (k: string) => { if (a) return; const y = k === q.a; setA(k); q.answer(y); if (!y) { const o = q.ops.find(x => x.k === k)!; miss({ ask: q.ask, body: q.after, mine: o.label ? undefined : o.show, say: q.hear }) } q.hear() }
  return <><h2 className="ask">{q.ask}<small className="muted">{i + 1}／{qs.length}</small></h2>{q.first && <button onClick={q.hear}><Icon n="play" fill />再聽一次</button>}{q.face}
    <div className={'kops ' + q.cls} key={i} data-a={q.a}>{q.ops.map(o => <button key={o.k} data-k={o.k} disabled={!!a} aria-label={o.label} className={a ? o.k === q.a ? 'ok' : o.k === a ? 'no' : '' : ''} onClick={() => tap(o.k)}>{o.show}</button>)}</div>
    {a && <After ok={a === q.a} next={() => { setA(''); if (i + 1 < qs.length) setI(i + 1); else end() }}>{q.after}</After>}</>
}
function Match({ ps, miss, end }: Part & { ps: Pair[] }) {
  const R = useMemo(() => shuffle(ps), []), [a, setA] = useState(''), [b, setB] = useState(''), [gone, setG] = useState<string[]>([]), [bad, setBad] = useState<string[]>([]), [t, setT] = useState(LIMIT), fin = gone.length === ps.length, late = useRef(false)
  useEffect(() => { if (fin) return; const h = setInterval(() => setT(x => Math.max(0, x - 1)), 1000); return () => clearInterval(h) }, [fin])
  useEffect(() => { if (!t && !fin && !late.current) { late.current = true; miss() } }, [t])
  const both = (x: string, y: string) => { if (!x || !y) return; setA(''); setB(''); const ok = x === y, p = ps.find(w => w.k === x)!; p.answer(ok); if (ok) { p.hear(); setG(g => [...g, x]) } else { miss({ ask: '左右配成一對', body: <p className="q">{p.l}　{p.r}</p>, say: p.hear, k: 'm:' + x }); setBad([x, y]); setTimeout(() => setBad([]), 700) } }
  const c = (id: string, p: string, k: number) => gone.includes(id) ? 'gone' : p === id ? 'pick' : bad[k] === id ? 'bad' : ''
  return <><h2 className="ask">左右配成一對<small className="muted">{t ? `剩 ${t} 秒` : '時間到，慢慢配完就好'}</small></h2><Bar v={t / LIMIT} label="剩餘時間" />
    <div className="match txt"><div>{ps.map(w => <button key={w.k} data-k={w.k} lang="ja" aria-pressed={a === w.k} className={c(w.k, a, 0)} onClick={() => { setA(w.k); both(w.k, b) }}>{w.l}</button>)}</div><div>{R.map(w => <button key={w.k} data-k={w.k} aria-pressed={b === w.k} className={c(w.k, b, 1)} onClick={() => { setB(w.k); both(a, w.k) }}>{w.r}</button>)}</div></div>
    {fin && <After ok next={end}><p>{late.current ? '全部配完了。' : `全部配完，還剩 ${t} 秒。`}</p></After>}</>
}
function Build({ qs, miss, end }: Part & { qs: Order[] }) {
  const [i, setI] = useState(0), [got, setG] = useState<number[]>([]), [ans, setA] = useState<boolean>(), q = qs[i], all = q.options!
  const submit = () => { const g = got.map(x => all[x]), y = q.strict ? g.join('|') === q.answer : checkOrder(q, g) !== 'no'; setA(y); mark('gram', y); sayGrade(q.reveal!, y); if (!y) miss({ ask: '排成一句話', body: <><p className="q"><Ruby m={q.reveal!} /></p><p>{q.zh}</p><p>{q.why}</p></>, mine: <Ruby m={g.join('')} />, say: () => speak(q.say!) }); speak(q.say!) }
  return <><h2 className="ask">排成一句話<small className="muted">{i + 1}／{qs.length}</small></h2><p>{q.zh}</p>
    <div className="slot" aria-label="你的句子" data-a={q.answer}>{got.length ? got.map(x => <button key={x} disabled={ans !== undefined} onClick={() => setG(got.filter(y => y !== x))}><Ruby m={all[x]} /></button>) : <span className="muted">依序點下面的詞</span>}</div><div className="row wrap">{all.map((o, x) => !got.includes(x) && <button key={x} data-k={o} onClick={() => setG([...got, x])}><Ruby m={o} /></button>)}</div>
    {ans === undefined ? <button className="main wide" disabled={got.length !== all.length} onClick={submit}>排好了</button> : <After ok={ans} next={() => { setG([]); setA(undefined); if (i + 1 < qs.length) setI(i + 1); else end() }}><p className="q"><Ruby m={q.reveal!} /></p>{!ans && <p>{q.why}</p>}</After>}</>
}
type Act = Scene & { pic: string }
function Acts({ list, miss, end }: Part & { list: Act[] }) {
  const qs = useMemo(() => list.map(x => ({ ...x, ops: shuffle(x.options) })), []), [i, setI] = useState(0), [a, setA] = useState<Token[]>(), q = qs[i], ok = q.options[0]
  const tap = (o: Token[]) => { if (a) return; setA(o); mark('talk', o === ok); if (o !== ok) miss({ ask: q.q, body: <><p className="q"><Ruby m={mk(ok)} /></p><p>{q.why}</p></>, mine: <Ruby m={mk(o)} />, say: () => speak(ok.map(spoken).join('')) }); speak(ok.map(spoken).join('')) }
  return <><h2 className="ask">這時候該怎麼說？<small className="muted">{i + 1}／{qs.length}</small></h2><div className="gscene"><Picture p={{ img: q.pic }} /><p>{q.q}</p></div>
    <div className="gops" key={i} data-a={mk(ok)}>{q.ops.map(o => <button key={mk(o)} data-k={mk(o)} lang="ja" disabled={!!a} className={a ? o === ok ? 'ok' : o === a ? 'no' : '' : ''} onClick={() => tap(o)}><Ruby m={mk(o)} /></button>)}</div>
    {a && <After ok={a === ok} next={() => { setA(undefined); if (i + 1 < qs.length) setI(i + 1); else end() }}><p>{q.why}</p></After>}</>
}

type Round = [string, (p: Part) => ReactNode]
/** 每一級有哪些小關，題目在開始時就決定好 */
function rounds(x: Level): Round[] {
  const r = (name: string, f: (p: Part) => ReactNode): Round => [name, f], id = x.ref[0]
  const P = (name: string, qs: Choice[]) => r(name, p => <Pick key={name} qs={qs} {...p} />), M = (ps: Pair[]) => r('配對', p => <Match ps={ps} {...p} />), B = (qs: Order[]) => r('組句', p => <Build qs={qs} {...p} />), A = (l: Act[]) => r('應對', p => <Acts list={l} {...p} />)
  const S = (list: (typeof plan.weeks)[0]['say']) => r('魔王', p => <><h2 className="ask">不看日文，自己說出來</h2><Talk list={list} end={ok => { if (ok < list.length) p.miss(); p.end() }} /></>), acts = (l: Level[]) => shuffle(l.flatMap(y => y.scenes.map(z => ({ ...z, pic: y.pic }))))
  if (x.kind === 'kana') return [P('聽音', kanaQs(id, 'listen', 5)), P('認讀', kanaQs(id, 'read', 5)), M(kanaPairs(id)), P('拼字', spellQs(id, 3))]
  if (x.kind === 'words') { const ws = x.ref.flatMap(y => themes.find(t => t.id === y)!.words); return [P('聽音', wordQs(ws, 5)), P('看圖', wordQs(ws, 5, true)), M(wordPairs(ws))] }
  if (x.kind === 'trip') { const ws = weekWords(+id); return [P('聽音', wordQs(ws, 4)), M(wordPairs(ws)), B(orders([+id])), A(acts([x]).slice(0, 2)), S(plan.weeks[+id - 1].say)] }
  const ks = levels.filter(y => y.kind === 'kana'), ws = levels.filter(y => y.kind === 'words').flatMap(y => y.ref).flatMap(y => themes.find(t => t.id === y)!.words), trips = levels.filter(y => y.kind === 'trip'), w = trips.map(y => +y.ref[0])
  return [P('假名', shuffle(ks).slice(0, 4).flatMap((y, i) => kanaQs(y.ref[0], i % 2 ? 'read' : 'listen', 1))), P('單字', [...wordQs(ws, 2), ...wordQs(ws, 2, true)]), M(wordPairs(ws)), B(orders(w)), A(acts(trips).slice(0, 3)), S(shuffle(w.flatMap(n => plan.weeks[n - 1].say)).slice(0, 2))]
}
/** 出發前先看一眼、點來聽 */
function Preview({ x }: { x: Level }) {
  const ruby = useStore().settings.ruby
  if (x.kind === 'kana') return <div className="gpre" aria-label="這一級的內容">{kanaOf(unit(x.ref[0])).filter(i => i.word || unit(x.ref[0]).kind === 'word').map(i => <button key={i.k} lang="ja" onClick={() => sayK(i.k)}><b>{i.k}</b><small>{rom(i.k)}</small></button>)}</div>
  const ws = x.kind === 'words' ? x.ref.flatMap(y => themes.find(t => t.id === y)!.words) : x.kind === 'trip' ? weekWords(+x.ref[0]) : []
  return ws.length ? <div className="gpre w" aria-label="這一級的內容">{ws.map(w => <button key={w.id} onClick={() => say(w)}><b lang="ja"><Ruby m={w.lemma.markup} off={!ruby} /></b><small>{w.lemma.zh}</small></button>)}</div> : null
}
export function GamePlay({ n }: { n: number }) {
  const ctx = useApp(), { go } = ctx, x = levels.find(y => y.n === n), [round, setR] = useState(0)
  if (!x || !isOpen(load(), n)) return <section className="result"><h1>這一級還沒解鎖</h1><p>先過前一級，就能來挑戰。</p><button className="main" onClick={() => go('game')}>看所有級數</button></section>
  return <App.Provider value={{ ...ctx, flow: undefined }}><Play key={round} x={x} again={() => setR(round + 1)} /></App.Provider>
}
function Play({ x, again }: { x: Level; again: () => void }) {
  const { go } = useApp(), [at, setAt] = useState(-1), [miss, setM] = useState(0), [list, setL] = useState<Miss[]>([]), rs = useMemo(() => rounds(x), []), stars = starsOf(miss), done = at === rs.length, tier = tiers.find(t => t.levels.includes(x))!, nx = levels.find(y => y.n === x.n + 1)
  useEffect(() => stop, []); useEffect(() => { if (done && stars) save(x.n, stars) }, [done])
  const end = () => { stop(); scrollTo(0, 0); setAt(i => i + 1) }, p: Part = { miss: m => { setM(i => i + 1); if (m) setL(a => m.k && a.some(x => x.k === m.k) ? a : [...a, m]) }, end }, name = `第 ${x.n} 級　${x.zh}`
  if (at < 0) return <section className="gintro"><button className="link back" onClick={() => go('game')}><Icon n="back" />所有級數</button><h1>{name}</h1>{x.pic && <Picture p={{ img: x.pic }} />}<p>{x.intro}</p><ol>{rs.map(([r]) => <li key={r}>{r}</li>)}</ol><button className="main wide lg" onClick={end}>出發</button>{x.kind !== 'final' && <details className="fold"><summary><Icon n="ear" /><b>先複習一下</b><span className="muted">點了可以聽</span></summary><div><Preview x={x} /></div></details>}</section>
  if (done) return <><section className="result"><h1>{!stars ? '差一點點' : nx ? '過關' : '畢業了'}</h1><Stars n={stars} /><p>{miss ? `失誤 ${miss} 次。答錯的會排進複習。` : '一次都沒有失誤，太厲害了。'}</p>{stars && tier.levels.every(y => y === x || load()[y.n] > 0) ? <p className="box">得到稱號：<b>{tier.title}</b></p> : null}{stars < 3 && <p className="muted">{stars ? '失誤 1 次以內有三顆星。' : '失誤 5 次以內就過關。先複習一下再來挑戰。'}</p>}
    <div className="row wrap">{stars && nx ? <button className="main" onClick={() => go('game-' + nx.n)}>下一級</button> : null}<button className={stars && nx ? '' : 'main'} onClick={again}>再玩一次</button><button onClick={() => go('game')}>看所有級數</button></div></section><Wrongs list={list} /></>
  return <><div className="row fhead"><div className="grow"><strong>{name}</strong></div><button onClick={() => go('game')}>離開</button></div><ol className="fsteps" aria-label="關卡進度">{rs.map(([r], i) => <li key={r} className={i < at ? 'ok' : ''} aria-current={i === at ? 'step' : undefined}>{r}</li>)}</ol><div key={at}>{rs[at][1](p)}</div></>
}
