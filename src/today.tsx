/** 今天的 10 分鐘：複習 → 新內容 → 開口說。還有 3 分鐘版、開口練習、車上聽和主線進度表 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { C } from './lib/data.ts'
import { carList, sentItem, wordItem, type LItem } from './lib/listen.ts'
import type { PDay, Step } from './lib/plan.ts'
import { listenOpen, play, stop, useListen, lineOfItem } from './lib/speech.ts'
import { get, hardList, mark, set, useStore, type State } from './lib/store.ts'
import { byId, isPhrase, lessons, themes } from './kotoba/content.ts'
import { GrammarLesson, GrammarQuiz, heard } from './kotoba/grammar.tsx'
import { KanaQuiz, KanaUnit, units } from './kotoba/kana.tsx'
import type { Word } from './kotoba/parse.ts'
import { Picture } from './kotoba/picture.tsx'
import { kget, kLearn, useK, type KState } from './kotoba/store.ts'
import { Quiz, say, shuffle, WordFace } from './kotoba/words.tsx'
import { Scores } from './exam.tsx'
import { HardBtn } from './hard.tsx'
import { Lesson } from './pages.tsx'
import { cardOf, Cards, dueAll, type Due } from './review.tsx'
import { addSents, sayGrade, sentOf } from './sents.ts'
import { checkDue, days, dayOf, doneToday, nextDay, plan } from './stats.ts'
import { App, Bar, Icon, ListenView, LoopBtn, Ruby, useApp } from './ui.tsx'

const theme = (id: string) => themes.find(t => t.id === id)!, gram = (id: string) => lessons.find(l => l.id === id)!, lesson = (id: string) => C.lessons.find(l => l.id === id)!
const wordsOf = (x: Step) => theme(x.id).words.slice(x.a - 1, x.b)
export const stepName = (x: Step) => x.t === 'kana' ? (u => u.set === '易混淆' ? u.zh : u.set + ' ' + u.zh)(units.find(u => u.id === x.id)!) : x.t === 'gram' ? '文法：' + gram(x.id).zh : x.t === 'lesson' ? (lesson(x.id).kind === 'pattern' ? '句型：' : '會話：') + lesson(x.id).zh : `${isPhrase(x.id) ? '短句' : '單字'}：${theme(x.id).zh} ${x.b - x.a + 1} ${isPhrase(x.id) ? '句' : '個'}`
export const dayName = (d: PDay) => `第 ${d.w} 週第 ${d.n} 天`
const week = (d: PDay) => plan.weeks[d.w - 1]
const sents = (x: Step): LItem[] => x.t === 'gram' ? heard(gram(x.id)).map(y => y.item) : x.t === 'lesson' ? lesson(x.id).sentences.filter(s => s.speaker === '客' || s.speaker === '設計者').map(s => sentItem(s.tokens, s.zh, s.who)) : []

/** 開口說的句子：任務日說整週學過的，平常說當天的，再加上本週任務 */
function talkList(d: PDay): LItem[] {
  const w = week(d), i = w.days.indexOf(d)
  if (d.mission) { const all = w.days.flatMap(x => x.steps), talk = all.filter(x => x.t === 'lesson').flatMap(sents); return [...w.say, ...(talk.length ? talk : shuffle(all.flatMap(sents))).filter(x => !w.say.some(y => y.m === x.m)).slice(0, 6)] }
  const s = shuffle(d.steps.flatMap(sents)).slice(0, 4), o = s.length ? s : shuffle(d.steps.filter(x => x.t === 'words').flatMap(wordsOf)).slice(0, 4).map(x => wordItem(x.lemma))
  const back = o.length ? [] : shuffle(w.days.slice(0, i).flatMap(x => x.steps.flatMap(sents))).slice(0, 4)
  return [...o, ...back, ...(i >= 2 ? w.say : d.w > 1 ? plan.weeks[d.w - 2].say : []).slice(0, 1)]
}
export function Talk({ list, end }: { list: LItem[]; end: (smooth: number) => void }) {
  const [i, setI] = useState(0), [open, setO] = useState(false), [ok, setOk] = useState(0), x = list[i], hear = () => void play([lineOfItem('talk', x)])
  useEffect(() => stop, [])
  if (!x) return null
  const rate = (y: boolean) => { stop(); mark('talk', y); sayGrade(x.m, y); const n = ok + (y ? 1 : 0); setOk(n); setO(false); setI(i + 1); if (i === list.length - 1) end(n) }
  return <><div className="row"><div className="grow"><Bar v={i / list.length} label="開口說進度" /></div><span>{i + 1}／{list.length}</span></div>
    <div className="flash talk"><p className="muted">用日文說出這句</p>{x.pic && <div className={'scene' + (open ? ' sm' : '')}><Picture p={{ img: x.pic }} /></div>}<p className="sh-zh">{x.show}</p>{open && <><p className={'f' + (x.n > 5 ? ' s' : '')}><Ruby m={x.m} /></p><div className="row wrap"><button onClick={hear}><Icon n="play" fill />再聽一次</button><LoopBtn line={lineOfItem('talk', x)} /><HardBtn item={x} /></div></>}</div>
    {open ? <><p className="muted ctr">跟著再說一次，然後選剛才說得如何</p><div className="trio"><button onClick={() => rate(false)}>說不出來</button><button onClick={() => rate(false)}>有點卡</button><button className="main" onClick={() => rate(true)}>很順</button></div></> : <button className="main wide" onClick={() => { setO(true); hear() }}>說完了，聽答案</button>}</>
}
/** 隨時都能練的開口說：從學過的文法和任務句出題 */
export function TalkPage() {
  const { go } = useApp(), [round, setR] = useState(0), list = useMemo(() => shuffle(learned(get(), kget()).sent).slice(0, 8), [round]), [ok, setOk] = useState<number>()
  if (!list.length) return <section className="result"><h1>還沒有可以練的句子</h1><p>先學第一天的內容，就會有句子可以說。</p><button className="main" onClick={() => go('today')}>開始今天的 10 分鐘</button></section>
  if (ok === undefined) return <><button className="link back" onClick={() => go('home')}><Icon n="back" />離開</button><h1>開口說</h1><Talk key={round} list={list} end={setOk} /></>
  return <section className="result"><h1>練習完成</h1><p>{list.length} 句中有 {ok} 句說得很順。</p><div className="row wrap"><button className="main" onClick={() => { setR(round + 1); setOk(undefined) }}>再練一次</button><button onClick={() => go('home')}>回首頁</button></div></section>
}

function WordStep({ ws }: { ws: Word[] }) {
  const [i, setI] = useState(0), w = ws[i]
  useEffect(() => { if (w) say(w) }, [w])
  if (!w) return <Quiz kind="pool" pool={ws} />
  return <><div className="row"><div className="grow"><Bar v={(i + 1) / ws.length} label="單字進度" /></div><span>{i + 1}／{ws.length}</span></div><div className="kcard"><Picture p={w.pic} /><WordFace w={w} /></div>
    <div className="duo"><button disabled={!i} onClick={() => setI(i - 1)}>上一張</button><button className="main" onClick={() => setI(i + 1)}>{i === ws.length - 1 ? '練習一下' : '下一張'}</button></div></>
}
function StepView({ x, next }: { x: Step; next: () => void }) {
  const ctx = useApp(), [quiz, setQ] = useState(false)
  /* 教材頁原本的「做練習」「回到這一課」在這裡只切換畫面，不離開流程 */
  const go = (h: string) => { if (h === 'kq-' + x.id || h === 'gq-' + x.id) { stop(); setQ(true); scrollTo(0, 0) } else if (h === 'k-' + x.id || h === 'g-' + x.id) { stop(); setQ(false); scrollTo(0, 0) } else ctx.go(h) }
  return <App.Provider value={{ ...ctx, go, flow: next }}>{x.t === 'kana' ? quiz ? <KanaQuiz kind={x.id} /> : <KanaUnit id={x.id} /> : x.t === 'gram' ? quiz ? <GrammarQuiz id={x.id} /> : <GrammarLesson id={x.id} /> : x.t === 'lesson' ? <Lesson id={x.id} /> : <WordStep ws={wordsOf(x)} />}</App.Provider>
}

/** quick：3 分鐘版，只複習 */
export function Today({ id, quick }: { id?: string; quick?: boolean }) {
  const s = useStore(), k = useK(), ctx = useApp(), { go } = ctx, [d] = useState(() => (id ? dayOf(id) : undefined) ?? nextDay(get()) ?? days.at(-1)!)
  const [due] = useState<Due[]>(() => dueAll(get(), kget()).slice(0, 12)), [talk] = useState(() => talkList(d))
  const all = useMemo(() => quick ? ['r'] : [...(due.length ? ['r'] : []), ...d.steps.map((_, i) => String(i)), 't'], [])
  /* 上次中斷在哪一步，複習完就從那一步接著學 */
  const [skip] = useState(() => !quick && get().path.at === d.id ? all.indexOf(get().path.step ?? '') : -1), [at, setAt] = useState(() => due.length || quick ? 0 : Math.max(0, skip)), cur = all[at]
  const [note, setNote] = useState('')
  useEffect(() => { scrollTo(0, 0); if (!quick && cur && cur !== 'r') set({ path: { ...get().path, at: d.id, step: cur } }) }, [at])
  const next = (jump?: boolean) => {
    stop(); const x = d.steps[+cur]
    if (cur !== 'r' && x?.t === 'words') kLearn(wordsOf(x).map(w => w.id), x.id, theme(x.id).words.map(w => w.id))
    if (cur !== 'r' && (x?.t === 'gram' || x?.t === 'lesson')) addSents(sents(x))
    const n = cur === 'r' && skip > at ? skip : at + 1
    if (n >= all.length && !quick) set({ path: { done: { ...get().path.done, [d.id]: Date.now() } } })
    if (jump) scrollTo(0, 0); setAt(n)
  }
  const label = (c: string) => c === 'r' ? '複習' : c === 't' ? d.mission ? '開口任務' : '開口說' : ({ kana: '五十音', gram: '文法', words: isPhrase(d.steps[+c].id) ? '短句' : '單字', lesson: C.lessons.find(l => l.id === d.steps[+c].id)?.kind === 'pattern' ? '句型' : '會話', talk: '' })[d.steps[+c].t]
  if (quick && !due.length) return <Car><section className="result"><h1>今天沒有到期的內容</h1><p>可以放著聽一輪，或學新的內容。</p><div className="row wrap"><button className="main" onClick={() => go('today')}>學新的</button><CarBtn /><button onClick={() => go('home')}>回首頁</button></div></section></Car>
  if (!cur) { const nx = nextDay(s), left = dueAll(s, k).length; return <Car><section className="result"><h1>{quick ? '複習完成' : `${dayName(d)}完成`}</h1>{note && <p>{note}</p>}{!quick && <ul className="did">{d.steps.map((x, i) => <li key={i}><Icon n="check" />{stepName(x)}</li>)}</ul>}<p>{quick ? left ? `還有 ${left} 張到期，有空再練。` : '到期的都複習完了。' : nx ? `接下來是${dayName(nx)}。明天會先複習今天的單字和句子。` : '主線全部走完了。'}</p>
    <div className="row wrap"><button className="main" onClick={() => go('home')}>回首頁</button><CarBtn />{!quick && nx && <button onClick={() => go('today-' + nx.id)}>還有力氣，學下一天</button>}</div></section></Car> }
  return <><div className="row fhead"><div className="grow"><strong>{quick ? '3 分鐘複習' : dayName(d)}</strong>{!quick && <span className="muted">{week(d).zh}</span>}</div><button onClick={() => go('home')}>先停，回首頁</button></div>
    {all.length > 1 && <ol className="fsteps" aria-label="今天的步驟">{all.map((c, i) => <li key={c} className={i < at ? 'ok' : ''} aria-current={i === at ? 'step' : undefined}>{label(c)}</li>)}</ol>}
    <div key={cur}>{cur === 'r' ? <App.Provider value={{ ...ctx, flow: () => next() }}><Cards list={due} end={n => { setNote(`複習 ${due.length} 張，記得 ${n} 張。`); next() }} /></App.Provider>
      : cur === 't' ? <>{d.mission && <p className="box">這週的開口任務：不看稿，把學過的句子說出來。</p>}<Talk list={talk} end={n => { setNote(`開口說 ${talk.length} 句，${n} 句很順。`); next() }} /></>
        : <><StepView x={d.steps[+cur]} next={() => next(true)} /><p className="ctr"><button className="link" onClick={() => next(true)}>這個我會了，跳過</button></p></>}</div></>
}

/** 學過的內容：句子和單字，越不熟的排越前面 */
export function learned(s: State, k: KState) {
  const fin = days.filter(d => s.path.done[d.id]), steps = fin.flatMap(d => d.steps), gs = new Set([...Object.keys(k.gram), ...steps.filter(x => x.t === 'gram').map(x => x.id)])
  const say = plan.weeks.filter(w => fin.some(d => d.w === w.n && (d.n >= 3 || d.mission))).flatMap(w => w.say)
  const sent = [...say, ...steps.filter(x => x.t === 'lesson').flatMap(x => lesson(x.id).sentences.map(y => sentItem(y.tokens, y.zh))), ...lessons.filter(l => gs.has(l.id)).reverse().flatMap(l => heard(l).map(y => y.item))]
  const box = [...Object.entries(k.srs).flatMap(([i, v]) => { const w = byId.get(i); return w ? [{ x: wordItem(w.lemma), b: v.box }] : [] }), ...Object.entries(s.srs).flatMap(([i, v]) => { const l = i[0] === 'w' ? C.lex.get(i.slice(2)) : undefined; return l && l.pos !== 'p' ? [{ x: wordItem(l), b: v.box }] : [] })]
  const box2 = (x: LItem) => s.srs['s:' + x.m]?.box ?? 1
  return { sent: sent.sort((a, b) => box2(a) - box2(b)), word: box.sort((a, b) => a.b - b.b).map(y => y.x) }
}
function carItems(s: State, k: KState) {
  const { sent, word } = learned(s, k), mix: LItem[] = hardList(s).map(({ ja, zh, m, show, n }) => ({ ja, zh, m, show, n }))
  /* 句子和單字穿插，才不會整段都是單字 */
  for (let i = 0; i < Math.max(sent.length, Math.ceil(word.length / 2)); i++) mix.push(...sent.slice(i, i + 1), ...word.slice(i * 2, i * 2 + 2))
  return carList(mix)
}
/** 包住有「車上聽」按鈕的頁面，播放時換成播放畫面 */
export function Car({ children }: { children: ReactNode }) {
  const s = useStore(), k = useK(), on = useListen().id.startsWith('car/'), now = useMemo(() => carItems(s, k), [s.hard, s.srs, s.path, k.srs, k.gram]), keep = useRef(now)
  if (!on) keep.current = now
  return <ListenView id="car" name="車上聽" items={keep.current} whole>{children}</ListenView>
}
export function CarBtn({ cls = '', tile }: { cls?: string; tile?: boolean }) {
  const s = useStore(), k = useK(), { toast } = useApp()
  return <button className={cls} onClick={() => { const a = carItems(s, k); if (a.length) listenOpen('car/0', a); else toast('先學一天的內容，就有東西可以聽') }}><Icon n="ear" />{tile ? <><b>車上聽</b><small>不用看畫面</small></> : '車上聽'}</button>
}

/** 抽查：隔 7 天、30 天，從整週學過的單字和句子各抽 5 題，只看中文說日文 */
export function Check() {
  const { go } = useApp(), [c] = useState(() => checkDue(get())), [ok, setOk] = useState<number>()
  const list = useMemo<Due[]>(() => {
    if (!c) return []
    const x = c.w.days.flatMap(d => d.steps), ws = shuffle(x.filter(y => y.t === 'words').flatMap(wordsOf)), ss = shuffle([...c.w.say, ...x.flatMap(sents)].filter((y, i, a) => sentOf(y.m) && a.findIndex(z => z.m === y.m) === i)).slice(0, 5)
    return shuffle([...ss.map(y => ({ id: 's:' + y.m, m: cardOf('s:' + y.m, get()), test: true })), ...ws.slice(0, 10 - ss.length).map(w => ({ id: 'K:' + w.id, w, test: true }))])
  }, [])
  if (!c) return <section className="result"><h1>目前沒有抽查</h1><p>每週的內容學完後，隔 7 天和 30 天會各抽查一次。</p><button onClick={() => go('home')}>回首頁</button></section>
  if (ok === undefined) return <><h1>第 {c.w.n} 週抽查</h1><p>學完已經 {c.days} 天，看看還記得多少。</p><Cards list={list} end={n => { setOk(n); void set({ check: { ...get().check, [c.id]: { at: Date.now(), ok: n, n: list.length } } }) }} /></>
  return <section className="result"><h1>第 {c.w.n} 週還記得</h1><p className="num">{ok}／{list.length}</p><p>{ok / list.length >= .8 ? '記得很牢，照進度往下走。' : ok / list.length >= .6 ? '大致記得。忘記的已經排進明天的複習。' : '忘了不少，這幾天先多做 3 分鐘複習，再學新的。'}</p><div className="row wrap"><button className="main" onClick={() => go('home')}>回首頁</button><button onClick={() => go('plan')}>看進度表</button></div></section>
}

/** 主線進度表：每一天都能直接打開，也能自行標記 */
export function PlanPage() {
  const s = useStore(), { go, toast } = useApp(), nx = nextDay(s), today = doneToday(s)
  const flip = (d: PDay) => { const o = s.path, done = { ...o.done }; if (done[d.id]) delete done[d.id]; else done[d.id] = 1 /* 自行標記的不算今天完成 */; set({ path: { ...o, done } }); toast(done[d.id] ? '已標記完成' : '已取消完成', () => set({ path: o })) }
  return <><button className="link back" onClick={() => go('home')}><Icon n="back" />首頁</button><h1>主線進度表</h1><p>{today.length ? `今天完成了 ${today.length} 天的份。` : ''}{nx ? `接下來是${dayName(nx)}。` : '主線全部走完了。'}沒有學的日子不用補，從下一天接著就好。</p>
    {plan.weeks.map(w => <section key={w.n}><h2>第 {w.n} 週：{w.zh}</h2><p className="muted">{w.book}</p><p>開口任務：{w.say.map(x => <span key={x.m} className="pm"><Ruby m={x.m} off={!s.settings.ruby} />（{x.show}）</span>)}</p>{[7, 30].map(n => { const c = s.check[w.n + '-' + n]; return c && <p key={n}>{n} 天後抽查：還記得 {c.ok}／{c.n}</p> })}
      <ul className="list">{w.days.map(d => { const ok = !!s.path.done[d.id]; return <li className="les" key={d.id}><button className="grow" aria-current={nx === d ? 'step' : undefined} onClick={() => go('today-' + d.id)}><span className={'dot' + (ok ? ' ok' : '')}>{ok ? <Icon n="check" /> : d.n}</span><span><span className="t2">{[...d.steps.map(stepName), ...(d.mission ? ['開口任務'] : [])].join('、')}</span>{nx === d && <span className="muted">接下來學這一天</span>}</span></button><button aria-pressed={ok} aria-label={`${dayName(d)}${ok ? '取消完成' : '標記完成'}`} onClick={() => flip(d)}>{ok ? '取消' : '標記'}</button></li> })}</ul></section>)}
    <Scores /><section><h2>主線之後</h2><dl className="after">{plan.after.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section></>
}
