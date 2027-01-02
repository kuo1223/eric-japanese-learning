/** 學五十音：五十音表、單元、形近字、測驗 */
import { Extras } from '../extra.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import raw from './kana.txt?raw'
import { speak, stop } from '../lib/speech.ts'
import { kanaItem, plainItem } from '../lib/listen.ts'
import { Bar, Icon, ListenBtns, ListenView, Seg, toRomaji, useApp, Next, Wrongs, type Miss } from '../ui.tsx'
import { parseKana, type Kana, type Unit } from './kanadata.ts'
import { mark } from '../lib/store.ts'
import { Picture } from './picture.tsx'
import { kanaAnswer, kanaFinish, kget, kset, useK, type KState } from './store.ts'

export const { units } = parseKana(raw, () => true), kanaOf = (u: Unit) => u.rows.flatMap(r => r.items), chars = units.filter(u => u.kind === 'char'), byK = new Map(units.flatMap(u => u.kind === 'alike' ? [] : kanaOf(u).map(i => [i.k, { i, u }] as const)))
export const kata = (s: string) => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96)), hira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)), isKata = (s: string) => /[ァ-ヶ]/.test(s)
export const rom = (k: string) => toRomaji(k)
/** 單一假名一律送片假名，避免「は、へ」被當助詞唸成 wa、e */
export const sayK = (k: string) => speak(byK.get(k)?.u.kind === 'word' ? k : kata(k))
const shuffle = <T,>(a: T[]) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const LIKE = units.filter(u => u.kind === 'alike').flatMap(u => u.rows.map(r => r.items.map(i => i.k)))
const col = (k: string) => k.length > 1 ? undefined : k === 'ん' || k === 'ン' ? 1 : 'aiueo'.indexOf(rom(k).slice(-1)) + 1
type Lv = '' | 'weak' | 'mid' | 'good'
export const level = (s: KState, k: string): Lv => { const x = s.kana[k]; return !x ? '' : x.s >= 2 ? 'good' : x.w && !x.s ? 'weak' : 'mid' }
const NAME: Record<Lv, string> = { '': '', weak: '不熟', mid: '練習中', good: '已熟' }
export const weak = (s: KState) => [...byK.keys()].filter(k => level(s, k) === 'weak')

let showR = true
function useRoma() { const [r, set] = useState(showR); return [r, () => { showR = !r; set(!r) }] as const }
function Grid({ u, r, sel, tap }: { u: Unit; r: boolean; sel?: string; tap: (k: string) => void }) {
  const s = useK(), wide = u.rows[0].items[0].k.length > 1
  return <div className={'kn' + (wide ? ' y' : '')}>{u.rows.map(w => <div className="knr" key={w.name} role="group" aria-label={w.name}>{w.items.map(i => { const l = level(s, i.k); return <button key={i.k} lang="ja" className={l} aria-pressed={sel === undefined ? undefined : sel === i.k} aria-label={`${i.k} ${rom(i.k)}${l && '，' + NAME[l]}`} style={{ gridColumn: col(i.k) }} onClick={() => tap(i.k)}><b>{i.k}</b><small>{r ? rom(i.k) : '　'}</small></button> })}</div>)}</div>
}
const Legend = () => <p className="kleg"><span className="weak">不熟</span><span className="mid">練習中</span><span className="good">連對兩次</span></p>

export function KanaHome() {
  const s = useK(), { go } = useApp(), [set, setS] = useState<'平假名' | '片假名'>(s.klast.startsWith('t') ? '片假名' : '平假名'), [r, tog] = useRoma(), w = weak(s), seen = !!Object.keys(s.kana).length, nx = units.find(u => u.id === s.klast && !s.kdone[u.id]) ?? units.find(u => !s.kdone[u.id]) ?? units[0]
  return <><h1>學五十音</h1><p>已經會一部分的話，先做測驗找出不熟的字，再從那些單元開始。</p>
    <button className="next" onClick={() => go(seen ? 'k-' + nx.id : 'kq-hira')}><span className="muted">{seen ? s.klast === nx.id ? '繼續上次' : '下一個單元' : '從這裡開始'}</span><strong>{seen ? `${nx.set}　${nx.zh}` : '先測平假名'}</strong><span>{seen ? kanaOf(nx).length + (nx.kind === 'word' ? ' 個詞' : ' 個假名') : '20 題，看字選讀音、聽音選字'}</span></button>
    <section><h2>練習</h2><div className="row wrap">{seen && <button onClick={() => go('kq-hira')}>測平假名</button>}<button onClick={() => go('kq-kata')}>測片假名</button><button onClick={() => go('kq-pair')}>平假、片假對照</button><button disabled={!w.length} className={w.length ? 'main' : ''} onClick={() => go('kq-weak')}>只練不熟的字{w.length ? `（${w.length}）` : ''}</button><button onClick={() => go('type')}>日打學習</button></div></section>
    {[...new Set(units.map(u => u.set))].map(c => <section key={c}><h2>{c}</h2><ul className="list">{units.filter(u => u.set === c).map(u => { const d = s.kdone[u.id]; return <li className="les" key={u.id}><button className="grow" onClick={() => go('k-' + u.id)}><span className={'dot' + (d ? ' ok' : '')}>{d ? <Icon n="check" /> : u.id.slice(1)}</span><span><span className="t">{u.zh}</span><span className="muted">{kanaOf(u).length} 個{u.kind === 'word' ? '詞' : '假名'}{d ? `｜最佳 ${d.best}%` : ''}</span></span></button></li> })}</ul></section>)}
    <section><h2>五十音表</h2><Seg label="假名種類" value={set} set={setS} items={[['平假名', '平假名'], ['片假名', '片假名']]} /><div className="row wrap opts"><button aria-pressed={r} onClick={tog}>羅馬字</button></div><Legend />{chars.filter(u => u.set === set).map(u => <div key={u.id}><h3>{u.zh}</h3><Grid u={u} r={r} tap={sayK} /></div>)}</section></>
}

export function KanaUnit({ id }: { id: string }) {
  const s = useK(), { go, flow } = useApp(), u = units.find(x => x.id === id), [k, setK] = useState(u ? kanaOf(u)[0].k : ''), [r, tog] = useRoma()
  useEffect(() => { if (u) kset({ klast: id }); return stop }, [id])
  if (!u) return <><h1>找不到這個單元</h1><button onClick={() => go('kana')}>回學五十音</button></>
  const list = kanaOf(u), n = list.findIndex(x => x.k === k), c = list[n], nx = units[units.indexOf(u) + 1], tap = (x: string) => { setK(x); sayK(x) }, other = u.kind === 'char' ? isKata(c.k) ? hira(c.k) : kata(c.k) : ''
  const src = u.kind === 'alike' ? list.map(x => byK.get(x.k)!.i) : list, hear = src.map(x => u.kind === 'word' ? plainItem(x.k, x.zh) : kanaItem(x.k, x.word, x.zh))
  return <ListenView id={u.id} name={u.zh} items={hear}>{!flow && <button className="link back" onClick={() => go('kana')}><Icon n="back" />學五十音</button>}<p className="muted">{u.set}</p><h1>{u.zh}</h1><p className="box">{u.tip}</p><div className="row wrap"><ListenBtns id={u.id} items={hear} /></div>
    {u.kind === 'char' && <div className={'kcd' + (c.pic ? '' : ' np')}><button className="kbig" lang="ja" aria-label={'播放 ' + c.k} onClick={() => sayK(c.k)}>{c.k}</button><div className="kinf"><b>{rom(c.k)}</b><span>{isKata(c.k) ? '平假名' : '片假名'}　<span lang="ja">{other}</span></span><span>{c.from.length > 1 ? '組成' : '字源'}　{c.from}</span></div>
      {c.word ? <div className="kex">{c.pic && <Picture p={c.pic} />}<button className="ic" aria-label={'播放例詞 ' + c.word} onClick={() => speak(c.word)}><Icon n="play" fill /></button><div><span lang="ja" className="t">{c.word.split(new RegExp(`(${c.k}(?![ゃゅょャュョァィェォ]))`)).map((x, i) => x === c.k ? <mark key={i}>{x}</mark> : x)}</span><span className="muted">{rom(c.word)}　{c.zh}</span></div></div> : <p className="kex muted">{c.zh}</p>}
      <div className="duo"><button disabled={!n} onClick={() => tap(list[n - 1].k)}>上一個</button><button disabled={n === list.length - 1} onClick={() => tap(list[n + 1].k)}>下一個</button></div></div>}
    <div className="row wrap opts"><button aria-pressed={r} onClick={tog}>羅馬字</button></div>
    {u.kind === 'char' ? <><Grid u={u} r={r} sel={k} tap={tap} /><Legend /></> : u.kind === 'word'
      ? u.rows.map(w => <section key={w.name}><h2>{w.name}</h2><div className="kws">{w.items.map(i => <button key={i.k} className={level(s, i.k)} onClick={() => sayK(i.k)}><b lang="ja">{i.k}</b><small>{r ? rom(i.k) + '　' : ''}{i.zh}</small></button>)}</div></section>)
      : u.rows.map(w => <section className="kal" key={w.name}><div className="row wrap">{w.items.map(i => <button key={i.k} lang="ja" className={level(s, i.k)} aria-label={`${i.k} ${rom(i.k)}`} onClick={() => sayK(i.k)}><b>{i.k}</b><small>{r ? rom(i.k) : '　'}</small></button>)}</div><p>{w.tip}</p></section>)}
    <Extras key={'x-' + id} at={['k-' + id]} />
    <div className="row wrap end"><button className="main" onClick={() => go('kq-' + id)}>做 10 題練習</button>{!flow && nx && <button onClick={() => go('k-' + nx.id)}>下一個單元</button>}</div></ListenView>
}

/* 測驗 */
interface Q { kind: 'read' | 'listen' | 'pair'; k: string; ops: string[] }
/** 不熟的先出，再來是沒練過的 */
const order = (s: KState, p: string[]) => { const v: Record<Lv, number> = { weak: 0, '': 1, mid: 2, good: 3 }; return shuffle(p).sort((a, b) => v[level(s, a)] - v[level(s, b)]) }
export function others(k: string): string[] {
  const { u } = byK.get(k)!, list = kanaOf(u).map(i => i.k), row = u.rows.find(r => r.items.some(i => i.k === k))!.items.map(i => i.k), i = row.indexOf(k)
  const first = u.kind === 'word' ? [row[i % 2 ? i - 1 : i + 1], ...shuffle(row)] : [...shuffle(LIKE.filter(g => g.includes(k)).flat()), ...shuffle(row).slice(0, 2)]
  const o: string[] = []; for (const x of [...first, ...shuffle(list)]) if (o.length < 3 && x !== k && rom(x) !== rom(k) && !o.some(y => rom(x) === rom(y))) o.push(x); return o
}
export function make(kind: string): Q[] {
  const s = kget(), u = units.find(x => x.id === kind), base = (c: string) => chars.filter(x => x.id[0] === c && +x.id[1] < 4).flatMap(kanaOf).map(i => i.k)
  const used = (k: string) => !['ヲ', 'ヂ', 'ヅ'].includes(k) && (byK.get(k)!.i.word !== '' || byK.get(k)!.u.kind === 'word')
  const pool = u ? [...new Set(kanaOf(u).map(i => i.k))] : kind === 'kata' ? base('t') : kind === 'weak' ? weak(s) : base('h'), n = u ? 10 : kind === 'hira' || kind === 'kata' ? 20 : 10
  return shuffle(order(s, pool.filter(k => kind === 'weak' || used(k))).slice(0, n)).map((k, i) => { const t = kind === 'pair' ? 'pair' : i % 2 ? 'listen' : 'read'; return { kind: t, k, ops: shuffle([k, ...others(k)]) } })
}
export function KanaQuiz({ kind }: { kind: string }) {
  const { go, flow } = useApp(), u = units.find(x => x.id === kind), [round, setR] = useState(0), qs = useMemo(() => make(kind), [kind, round]), [i, setI] = useState(0), [ans, setA] = useState(''), [bad, setB] = useState<string[]>([]), q = qs[i], [miss, setM] = useState<Miss[]>([]), back = u ? 'k-' + u.id : 'kana', ok = qs.length - bad.length, pct = qs.length ? Math.round(ok / qs.length * 100) : 0
  useEffect(() => { if (q?.kind === 'listen') sayK(q.k); return stop }, [q])
  if (!qs.length) return <><h1>目前沒有不熟的字</h1><button onClick={() => go('kana')}>回學五十音</button></>
  if (!q) { const n = u && units[units.indexOf(u) + 1], pass = pct >= 80; return <><section className="result"><h1>{ok === qs.length ? '全部答對' : '練習完成'}</h1><p className="num">{ok}／{qs.length}</p>{u && <p>{pass ? '這個單元已完成。' : '答對八成才算完成，再練一次吧。'}</p>}
    <div className="row wrap">{flow ? <button className="main" onClick={flow}>繼續</button> : u && pass && n && <button className="main" onClick={() => go('k-' + n.id)}>下一個單元</button>}<button className={flow || u && pass && n ? '' : 'main'} onClick={() => { setI(0); setA(''); setB([]); setM([]); setR(round + 1) }}>再練一次</button>{!flow && <button onClick={() => go(back)}>結束</button>}</div></section><Wrongs list={miss} /></> }
  const face = (k: string) => q.kind === 'read' ? rom(k) : q.kind === 'pair' ? kata(k) : k
  const title = q.kind === 'read' ? '這個怎麼唸？' : q.kind === 'pair' ? '對應的片假名是哪個？' : '聽到的是哪一個？'
  const tell = (ans: string) => <><p className="q"><span lang="ja">{q.k}{q.kind === 'pair' ? '　' + kata(q.k) : ''}</span>　{rom(q.k)}{byK.get(q.k)!.u.kind === 'word' ? '　' + byK.get(q.k)!.i.zh : ''}</p>{ans !== q.k && <p>你選的是：<span lang="ja">{q.kind === 'pair' ? kata(ans) : ans}</span>（{rom(ans)}）</p>}{ans !== q.k && <Diff a={q.kind === 'pair' ? kata(q.k) : q.k} b={q.kind === 'pair' ? kata(ans) : ans} />}</>
  const pick = (k: string) => { if (ans) return; setA(k); const y = k === q.k; kanaAnswer(q.k, y); mark('kana', y); if (q.kind === 'pair') kanaAnswer(kata(q.k), y, false); const b = y ? bad : [...bad, q.k]; if (!y) { setB(b); setM([...miss, { ask: title, body: tell(k), say: () => sayK(q.k) }]) } if (u && i === qs.length - 1) { const p = Math.round((qs.length - b.length) / qs.length * 100); if (p >= 80) kanaFinish(u.id, p) } sayK(q.k) }
  return <><div className="row"><button className="link back" onClick={() => go(back)}><Icon n="back" />離開</button><div className="grow"><Bar v={i / qs.length} label="練習進度" /></div><span>{i + 1}／{qs.length}</span></div>
    <h1 className="ask">{title}</h1>
    {q.kind === 'listen' ? <div className="row"><button className="main" onClick={() => sayK(q.k)}><Icon n="play" fill />再聽一次</button></div> : <p className={'kface' + (q.k.length > 2 ? ' s' : '')} lang="ja">{q.k}</p>}
    <div className="kops kk" key={i}>{q.ops.map(o => <button key={o} lang={q.kind === 'read' ? 'en' : 'ja'} disabled={!!ans} className={(ans ? o === q.k ? 'ok' : o === ans ? 'no' : '' : '') + (q.k.length > 2 ? ' s' : '')} onClick={() => pick(o)}>{face(o)}</button>)}</div>
    {ans && <section className={'fb ' + (ans === q.k ? 'ok' : 'no')} role="status"><h2>{ans === q.k ? '答對了' : '答錯了'}</h2>{tell(ans)}<div className="row"><button onClick={() => sayK(q.k)}><Icon n="play" fill />播放</button><Next key={i} next={() => { setI(i + 1); setA('') }} label={i + 1 < qs.length ? '下一題' : '看結果'} /></div></section>}</>
}
/** 答錯又剛好是形近字，就顯示分辨方法 */
function Diff({ a, b }: { a: string; b: string }) { const r = units.filter(u => u.kind === 'alike').flatMap(u => u.rows).find(r => r.items.some(i => i.k === a) && r.items.some(i => i.k === b)); return r ? <p>{r.tip}</p> : null }
