/** 階段測驗：只考學過的內容，分單字、文法、聽力三部分。題目自編，中途不顯示對錯 */
import { useEffect, useMemo, useState } from 'react'
import type { Token } from './lib/content.ts'
import type { LItem } from './lib/listen.ts'
import { play, stop } from './lib/speech.ts'
import { get, mark, set, useStore, type Exam, type Skill } from './lib/store.ts'
import { byId, lessons, words } from './kotoba/content.ts'
import type { Word } from './kotoba/parse.ts'
import { kget, kGrade, useK } from './kotoba/store.ts'
import { shuffle } from './kotoba/words.tsx'
import { sayGrade } from './sents.ts'
import { learned } from './today.tsx'
import { Bar, Icon, Ruby, useApp } from './ui.tsx'

const PART = { word: '單字', gram: '文法', listen: '聽力' }
interface Q { part: keyof typeof PART; ask: string; q: string; ja?: boolean; say?: string; ops: string[]; opJa: boolean; ans: string; full: string; zh: string; why: string; word?: Word; sent?: LItem; go?: string }
const mk = (t: Token[]) => t.map(x => x.markup).join('')
/** 從同類中挑三個不會混淆的錯誤選項 */
const wrong = <T,>(x: T, pool: T[], keys: ((v: T) => string)[]) => { const out: T[] = []; for (const o of pool) if (out.length < 3 && ![x, ...out].some(y => keys.some(f => f(y) === f(o)))) out.push(o); return out }

function make(): Q[] {
  const k = kget(), ws = shuffle(Object.keys(k.srs).flatMap(i => byId.get(i) ?? [])).slice(0, 8), zh = (w: Word) => w.lemma.zh, kana = (w: Word) => w.lemma.kana, sf = (w: Word) => w.lemma.surface
  const a = ws.map((w, i): Q => {
    const ops = shuffle([w, ...wrong(w, [...shuffle(words.filter(x => x.theme === w.theme)), ...shuffle(words)], [zh, kana, sf])]), ja = i % 2 === 0
    return { part: 'word', ask: ja ? '這個字是什麼意思？' : '日文怎麼說？', q: ja ? w.lemma.markup : w.lemma.zh, ja, ops: ops.map(x => ja ? x.lemma.zh : x.lemma.markup), opJa: !ja, ans: ja ? w.lemma.zh : w.lemma.markup, full: w.lemma.markup, zh: w.lemma.zh, why: '', word: w }
  })
  const g = shuffle(lessons.filter(l => k.gram[l.id]).flatMap(l => l.fills.map(f => ({ l, f })))).slice(0, 6).map(({ l, f }): Q => ({ part: 'gram', ask: '空格要填哪一個？', q: mk(f.pre) + '（　）' + mk(f.post), ja: true, ops: shuffle([f.ans, ...f.others]).map(t => t.markup), opJa: true, ans: f.ans.markup, full: mk([...f.pre, f.ans, ...f.post]), zh: f.zh, why: f.why, go: l.id }))
  const all = learned(get(), k).sent.filter((x, i, b) => b.findIndex(y => y.m === x.m) === i), s = shuffle(all).slice(0, 6).map((x): Q => ({ part: 'listen', ask: '聽到的是什麼意思？', q: '', say: x.ja, ops: shuffle([x, ...wrong(x, shuffle(all), [v => v.show, v => v.ja])]).map(v => v.show), opJa: false, ans: x.show, full: x.m, zh: x.show, why: '', sent: x }))
  return [...a, ...g, ...s]
}
/** 單字、文法、聽力都學到一定的量才考得出來 */
export function useReady() { const s = useStore(), k = useK(); return useMemo(() => Object.keys(k.srs).filter(i => byId.has(i)).length >= 20 && Object.keys(k.gram).length >= 3 && learned(s, k).sent.length >= 10, [s.path, k.srs, k.gram]) }
export const total = (e: Exam) => Math.round(Object.values(e.part).reduce((a, x) => a + x[0], 0) / Object.values(e.part).reduce((a, x) => a + x[1], 0) * 100)
const date = (at: number) => { const d = new Date(at); return `${d.getMonth() + 1} 月 ${d.getDate()} 日` }

/** 進度表和首頁用的成績列表 */
export function Scores() {
  const s = useStore(), { go } = useApp(), ready = useReady(), a = [...s.tests].reverse()
  return <section className="exam"><h2>階段測驗</h2>{a.length ? <ol className="list">{a.slice(0, 12).map((e, i) => <li key={e.at}><span>{date(e.at)}<small className="muted">{Object.entries(e.part).map(([p, [r, n]]) => `${PART[p as Q['part']]} ${r}／${n}`).join('　')}</small></span><b className="num">{total(e)}</b>{a[i + 1] && <span className="muted">{(d => d > 0 ? `進步 ${d}` : d < 0 ? `退步 ${-d}` : '持平')(total(e) - total(a[i + 1]))}</span>}</li>)}</ol> : <p>20 題，約 8 分鐘，只考學過的內容。建議每四週考一次。</p>}
    {ready ? <button className={a.length ? '' : 'main'} onClick={() => go('exam')}>{a.length ? '再考一次' : '開始測驗'}</button> : <p className="muted">學過 20 個單字、3 課文法後就能考，大約是第 1 週結束時。</p>}</section>
}
export function ExamPage() {
  const { go } = useApp(), ready = useReady(), [qs] = useState(() => ready ? make() : []), [on, setOn] = useState(false), [i, setI] = useState(0), [got, setG] = useState<string[]>([]), [left, setL] = useState(2), [res, setR] = useState<Exam>(), q = qs[i]
  const hear = () => { setL(n => n - 1); void play([{ key: 'exam', text: q.say! }]) }
  useEffect(() => { setL(2); return stop }, [i])
  if (!ready) return <><button className="link back" onClick={() => go('home')}><Icon n="back" />首頁</button><h1>階段測驗</h1><p>目前學過的內容還不夠出題。學過 20 個單字、3 課文法後再來考。</p><button className="main" onClick={() => go('today')}>今天的 10 分鐘</button></>
  if (!on) return <><button className="link back" onClick={() => go('home')}><Icon n="back" />首頁</button><h1>階段測驗</h1><p>共 {qs.length} 題，分單字、文法、聽力，約 8 分鐘。只考你學過的內容，考完才會看到對錯。</p><p className="muted">題目是本站自編的，用來看自己的進步，不等於 JLPT 的正式成績。</p><button className="main wide" onClick={() => setOn(true)}>開始</button></>
  const pick = (v: string) => {
    stop(); const a = [...got, v]; setG(a); setI(i + 1); scrollTo(0, 0)
    if (a.length < qs.length) return
    const part: Exam['part'] = {}
    qs.forEach((x, n) => {
      const ok = a[n] === x.ans, p = part[x.part] ??= [0, 0]; p[1]++; if (ok) p[0]++; void mark(x.part as Skill, ok)
      if (!ok) { if (x.word) kGrade(x.word.id, false); if (x.sent) sayGrade(x.sent.m, false) }
    })
    const e: Exam = { at: Date.now(), part }; setR(e); void set({ tests: [...get().tests, e] })
  }
  if (res) {
    const t = total(res), bad = qs.map((x, n) => ({ x, v: got[n] })).filter(({ x, v }) => v !== x.ans), low = Object.entries(res.part).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0]
    return <><section className="result"><h1>測驗完成</h1><p className="num">{t} 分</p><p>{t >= 80 ? '基礎很穩，可以往下一階段走。' : t >= 60 ? '大致掌握了，把答錯的補起來再往下走。' : '先別急著學新的，這週以複習為主。'}{t < 100 && `最需要加強的是${PART[low[0] as Q['part']]}。`}</p></section>
      <ul className="prog">{Object.entries(res.part).map(([p, [r, n]]) => <li key={p}><span>{PART[p as Q['part']]}</span><Bar v={r / n} label={PART[p as Q['part']]} /><span>{r}／{n}</span></li>)}</ul>
      {bad.length > 0 && <section><h2>答錯的題目</h2><p className="muted">單字和句子已經排進明天的複習。</p><ul className="list wrongs">{bad.map(({ x, v }) => <li key={x.part + x.full}><div className="grow"><span className="hja"><Ruby m={x.full} /></span><p>{x.zh}</p><p className="muted">你選了：{x.opJa ? <Ruby m={v} /> : v}</p>{x.why && <p className="muted">{x.why}</p>}</div>{x.go && <a href={'./kotoba/index.html#g-' + x.go}>看文法</a>}</li>)}</ul></section>}
      <div className="row wrap end"><button className="main" onClick={() => go('home')}>回首頁</button><button onClick={() => go('plan')}>看成績紀錄</button></div></>
  }
  if (!q) return null
  return <><div className="row"><div className="grow"><Bar v={i / qs.length} label="測驗進度" /></div><span>{i + 1}／{qs.length}</span></div><p className="muted">{PART[q.part]}</p><h1 className="ask">{q.ask}</h1>
    {q.say ? <><button className="main" disabled={left < 1} onClick={hear}><Icon n="play" fill />{left === 2 ? '播放' : left ? '再聽一次' : '已播放兩次'}</button></> : <p className="q">{q.ja ? <Ruby m={q.q} /> : q.q}</p>}{q.part === 'gram' && <p>{q.zh}</p>}
    <div className="ops" key={i}>{q.ops.map(o => <button key={o} onClick={() => pick(o)}>{q.opJa ? <Ruby m={o} /> : o}</button>)}</div><p className="ctr"><button className="link" onClick={() => pick('不知道')}>不知道</button></p></>
}
