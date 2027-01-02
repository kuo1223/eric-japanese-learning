/** 基礎文法：看圖、例句、換單字、5 題練習 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { PUNCT, spoken, type Token } from '../lib/content.ts'
import { mark, useStore } from '../lib/store.ts'
import { lineOf, play, speak, stop, useSpeech } from '../lib/speech.ts'
import { sentItem } from '../lib/listen.ts'
import { Bar, Icon, ListenBtns, ListenView, LoopBtn, ReadOpts, Ruby, Tokens, useApp, Zh, Next, Wrongs, type Miss } from '../ui.tsx'
import type { Lesson } from './parse.ts'
import { lessons } from './content.ts'
import { Extras } from '../extra.tsx'
import { addSents } from '../sents.ts'
import { Picture } from './picture.tsx'
import { gAnswer, gFinish, kget, kset, useK } from './store.ts'

const mk = (t: Token[]) => t.map(x => x.markup).join(''), say = (t: Token[]) => t.map(spoken).join('')
const shuffle = <T,>(a: T[]) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

export function GrammarHome() {
  const s = useK(), { go } = useApp(), g = useStore().settings, n = lessons.filter(l => s.gram[l.id]).length, nx = lessons.find(l => l.id === s.glast && !s.gram[l.id]) ?? lessons.find(l => !s.gram[l.id]) ?? lessons[0]
  return <><h1>基礎文法</h1><p>每課只學一個重點。先看圖和例句，再換單字，最後做 5 題。</p><div className="row"><div className="grow"><Bar v={n / lessons.length} label="文法完成率" /></div><span>{n}／{lessons.length}</span></div>
    <button className="next" onClick={() => go('g-' + nx.id)}><span className="muted">{s.glast === nx.id ? '繼續上次' : n ? '下一課' : '從這裡開始'}</span><strong><Ruby m={mk(nx.title)} off={!g.ruby} /></strong><span>{nx.zh}</span></button>
    <ol className="list">{lessons.map((l, i) => <li className="les" key={l.id}><button className="grow" onClick={() => go('g-' + l.id)}><span className={'dot' + (s.gram[l.id] ? ' ok' : '')}>{s.gram[l.id] ? <Icon n="check" /> : i + 1}</span><span><span className="t"><Ruby m={mk(l.title)} off={!g.ruby} /></span><span className="muted">{l.zh}{s.gram[l.id] ? `｜最佳 ${s.gram[l.id].best}／5` : ''}</span></span></button></li>)}</ol></>
}

/** 連續聽的內容：例句加上換單字的句子，重複的只留一次 */
export function heard(l: Lesson) {
  const d = l.drill!, a = [...l.ex.map(x => ({ item: sentItem(x.tokens, x.zh), pic: x.pic })), ...d.slots.map(x => ({ item: sentItem([...d.pre, x.token, ...d.post], d.zh.replace('＿', x.zh)), pic: x.pic }))]
  return a.filter((x, i) => a.findIndex(y => y.item.ja === x.item.ja) === i)
}
export function GrammarLesson({ id }: { id: string }) {
  const l = lessons.find(x => x.id === id), { go, flow } = useApp(), g = useStore().settings, sp = useSpeech(), [k, setK] = useState(0)
  useEffect(() => { if (l) kset({ glast: id }); return stop }, [id])
  if (!l) return <><h1>找不到這一課</h1><button onClick={() => go('grammar')}>回基礎文法</button></>
  const i = lessons.indexOf(l), d = l.drill!, sl = d.slots[k], full = [...d.pre, sl.token, ...d.post], cover = l.ex.find(x => x.pic)?.pic, nx = lessons[i + 1]
  const hear = heard(l)
  return <ListenView id={l.id} name={l.zh} items={hear.map(x => x.item)} pic={hear.every(x => x.pic) ? j => <Picture p={hear[j].pic!} /> : undefined}>{!flow && <button className="link back" onClick={() => go('grammar')}><Icon n="back" />基礎文法</button>}<p className="muted">第 {i + 1} 課｜{l.zh}</p><h1><Ruby m={mk(l.title)} off={!g.ruby} /></h1><p className="box">{l.tip}</p><div className="row wrap"><ListenBtns id={l.id} items={hear.map(x => x.item)} /></div><ReadOpts />
    {cover && <div className="gcover"><Picture p={cover} /></div>}
    <section><h2>例句</h2><div className="story">{l.ex.map(x => <div className={'gx' + (sp.key === x.id ? ' on' : '') + (x.pic ? '' : ' np')} key={x.id}>{x.pic && <Picture p={x.pic} />}<div><Tokens tokens={x.tokens} ruby={g.ruby} romaji={g.romaji} active={sp.key === x.id ? sp.tok : -1} /><div className="row"><button className="ic" aria-label={'播放例句：' + say(x.tokens)} onClick={() => play([lineOf(x.id, x.tokens)])}><Icon n="play" fill /></button><Zh text={x.zh}><LoopBtn line={lineOf(x.id, x.tokens)} /></Zh></div></div></div>)}</div>
      <button className="main" onClick={() => play(l.ex.map(x => lineOf(x.id, x.tokens)))}><Icon n="play" fill />播放全部例句</button></section>
    <section><h2>換單字</h2><p className="muted">點下面的字，句子會跟著換並唸出來。</p><div className="drill">{sl.pic && <Picture p={sl.pic} />}<Tokens tokens={full} ruby={g.ruby} romaji={g.romaji} active={sp.key === 'drill' && sp.tok >= 0 ? sp.tok : d.pre.length} /><Zh text={d.zh.replace('＿', sl.zh)}><LoopBtn line={lineOf('drill', full)} /></Zh></div>
      <div className="row wrap">{d.slots.map((x, j) => <button key={j} className="slotb" aria-pressed={j === k} onClick={() => { setK(j); play([lineOf('drill', [...d.pre, x.token, ...d.post])], { loop: sp.loop && sp.key === 'drill' }) }}><Ruby m={x.token.markup} off={!g.ruby} /></button>)}</div></section>
    <Extras key={'x-' + id} at={['g-' + id]} />
    <div className="row wrap end"><button className="main" onClick={() => go('gq-' + l.id)}>做 5 題練習</button>{!flow && nx && <button onClick={() => go('g-' + nx.id)}>下一課</button>}</div></ListenView>
}

interface Q { kind: 'fill' | 'order' | 'listen'; ask: string; pre: string; post: string; ops: string[]; ans: string; full: string; say: string; zh: string; why: string }
function make(l: Lesson): Q[] {
  const f: Q[] = l.fills.map(x => ({ kind: 'fill', ask: '空格要填哪一個？', pre: mk(x.pre), post: mk(x.post), ops: shuffle([x.ans, ...x.others].map(t => t.markup)), ans: x.ans.markup, full: mk([...x.pre, x.ans, ...x.post]), say: say([...x.pre, x.ans, ...x.post]), zh: x.zh, why: x.why }))
  const o = shuffle(l.ex.filter(x => x.tokens.filter(t => !PUNCT.test(t.surface)).length <= 7 && !x.tokens.some(t => t.surface === '、')))[0] ?? l.ex[0], a = o.tokens.filter(t => !PUNCT.test(t.surface)).map(t => t.markup)
  let m = shuffle(a); if (m.join('|') === a.join('|')) m = [...m.slice(1), m[0]]
  const e = shuffle(l.ex)[0], ls = shuffle([e, ...shuffle(l.ex.filter(x => x !== e)).slice(0, 2)])
  return [f[0], { kind: 'listen', ask: '聽到的是哪一句？', pre: '', post: '', ops: ls.map(x => mk(x.tokens)), ans: mk(e.tokens), full: mk(e.tokens), say: say(e.tokens), zh: e.zh, why: '' }, f[1], { kind: 'order', ask: '排成正確的句子', pre: '', post: '', ops: m, ans: a.join('|'), full: mk(o.tokens), say: say(o.tokens), zh: o.zh, why: l.tip }, f[2]]
}
export function GrammarQuiz({ id }: { id: string }) {
  const l = lessons.find(x => x.id === id), { go, flow } = useApp(), g = useStore().settings, [round, setR] = useState(0), qs = useMemo(() => l ? make(l) : [], [id, round]), [i, setI] = useState(0), [ans, setA] = useState<string | null>(null), [got, setG] = useState<number[]>([]), [ok, setOk] = useState(0), [miss, setM] = useState<Miss[]>([]), q = qs[i], off = !g.ruby
  useEffect(() => { if (q?.kind === 'listen') speak(q.say); return stop }, [q])
  if (!l) return <><h1>找不到這一課</h1><button onClick={() => go('grammar')}>回基礎文法</button></>
  if (!q) { const n = lessons[lessons.indexOf(l) + 1]; return <><section className="result"><h1>{ok === qs.length ? '全部答對' : '練習完成'}</h1><p className="num">{ok}／{qs.length}</p><p>{ok >= 4 ? '這一課已完成。' : '答對 4 題以上才算完成，再練一次吧。'}</p><div className="row wrap">{flow ? <button className="main" onClick={flow}>繼續</button> : ok >= 4 && n && <button className="main" onClick={() => go('g-' + n.id)}>下一課</button>}<button className={flow || ok >= 4 ? '' : 'main'} onClick={() => { setI(0); setA(null); setG([]); setOk(0); setM([]); setR(round + 1) }}>再練一次</button><button onClick={() => go('g-' + l.id)}>回到這一課</button></div></section><Wrongs list={miss} /></> }
  const tell = <><p className="q"><Ruby m={q.full} /></p><p>{q.zh}</p>{q.why && <p>{q.why}</p>}</>
  const submit = (v: string) => { if (ans !== null) return; const y = v === q.ans; setA(v); if (!y) setM([...miss, { ask: q.ask, body: tell, mine: <Ruby m={v.replaceAll('|', '')} />, say: () => speak(q.say) }]); const n = ok + (y ? 1 : 0); setOk(n); gAnswer(y); mark(q.kind === 'listen' ? 'listen' : 'gram', y); speak(q.say); if (i === qs.length - 1 && (n >= 4 || kget().gram[l.id])) { if (!kget().gram[l.id]) addSents(heard(l).map(x => x.item)); gFinish(l.id, n) } }
  return <><div className="row"><button className="link back" onClick={() => go('g-' + l.id)}><Icon n="back" />離開</button><div className="grow"><Bar v={i / qs.length} label="練習進度" /></div><span>{i + 1}／{qs.length}</span></div><h1 className="ask">{q.ask}</h1>
    {q.kind === 'fill' && <p className="q"><Ruby m={q.pre} off={off} />（　）<Ruby m={q.post} off={off} /></p>}{q.kind !== 'listen' && <p>{q.zh}</p>}
    {q.kind === 'listen' && <div className="row"><button className="main" onClick={() => speak(q.say)}><Icon n="play" fill />再聽一次</button></div>}
    {q.kind !== 'order' ? <div className="ops">{q.ops.map(o => <button key={o} disabled={ans !== null} className={ans !== null ? o === q.ans ? 'ok' : o === ans ? 'no' : '' : ''} onClick={() => submit(o)}><Ruby m={o} off={off} /></button>)}</div>
      : <><div className="slot" aria-label="你的句子">{got.length ? got.map(x => <button key={x} disabled={ans !== null} onClick={() => setG(got.filter(y => y !== x))}><Ruby m={q.ops[x]} off={off} /></button>) : <span className="muted">依序點下面的字</span>}</div><div className="row wrap">{q.ops.map((o, x) => !got.includes(x) && <button key={x} onClick={() => setG([...got, x])}><Ruby m={o} off={off} /></button>)}</div>{ans === null && <button className="main" disabled={got.length !== q.ops.length} onClick={() => submit(got.map(x => q.ops[x]).join('|'))}>確認答案</button>}</>}
    {ans !== null && <section className={'fb ' + (ans === q.ans ? 'ok' : 'no')} role="status"><h2>{ans === q.ans ? '答對了' : '答錯了'}</h2>{tell}<div className="row"><button onClick={() => speak(q.say)}><Icon n="play" fill />播放</button><Next key={i} next={() => { setI(i + 1); setA(null); setG([]) }} label={i + 1 < qs.length ? '下一題' : '看結果'} /></div></section>}</>
}
