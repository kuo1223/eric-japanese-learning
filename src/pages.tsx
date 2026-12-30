import { useEffect, useMemo, useRef, useState } from 'react'
import { basic, C, COURSES, itemOf, items, kanaLessons, KIND, lessonOf, readings, segment, type Item } from './lib/data.ts'
import { addSrs, bump, dayKey, due, dropSrs, exportJson, familiar, fresh, get, grade, parseBackup, replaceAll, set, setting, storageError, streak, today, useStore, type Custom, type State } from './lib/store.ts'
import { answered } from './lib/store.ts'
import { build, checkOrder, shuffle, TYPES, type Question } from './lib/quiz.ts'
import { normKana, parts, type Lemma } from './lib/japanese.ts'
import { kanaItem, sentItem, wordItem } from './lib/listen.ts'
import { parseChangelog } from './lib/changelog.ts'
import changelog from './content/changelog.txt?raw'
import { lineOf, play, speak, stop, useSpeech, useVoices } from './lib/speech.ts'
import { Bar, Icon, lemmaToken, ListenBtns, ListenOpts, ListenView, PlayBar, Rate, ReadOpts, Ruby, Seg, SentenceRow, Tokens, useApp, Voices, Zh } from './ui.tsx'
import { HardLink } from './hard.tsx'

const mins = (sec: number) => sec < 3600 ? `${Math.floor(sec / 60)} 分鐘` : `${Math.floor(sec / 3600)} 小時 ${Math.floor(sec % 3600 / 60)} 分`
const total = (s: State, k: 'sec' | 'right' | 'review') => Object.values(s.days).reduce((a, d) => a + (d[k] ?? 0), 0)
const doneIn = (s: State, c?: string) => { const a = items.filter(i => !c || i.course === c); return [a.filter(i => s.done[i.id]).length, a.length] }

export const customLemmas = (s: State): Lemma[] => s.custom.filter(c => c.kind === 'word').map(c => ({ id: 'custom:' + c.id, markup: c.kana && c.kana !== c.ja ? `{${c.ja.replace(/[{}|]/g, '')}|${c.kana.replace(/[{}|]/g, '')}}` : c.ja, surface: c.ja, kana: c.kana || c.ja, pos: 'n', zh: c.zh, note: c.note, say: c.kana || c.ja }))

const Row = ({ i, extra }: { i: Item; extra?: React.ReactNode }) => { const s = useStore(), { go } = useApp(); return <li className="les"><button className="grow" onClick={() => go('lesson-' + i.id)}><span className={'dot' + (s.done[i.id] ? ' ok' : '')}>{s.done[i.id] ? <Icon n="check" /> : null}</span><span><span lang={i.kind === 'kana' ? undefined : 'ja'} className="t">{i.title}</span><span className="muted">{KIND[i.kind]}{i.zh && '｜' + i.zh}{s.done[i.id] ? '｜已完成' : ''}</span></span></button>{extra}</li> }

function next(s: State): Item {
  const l = s.last && !s.done[s.last] ? itemOf(s.last) : undefined
  return l ?? s.plan.map(itemOf).find(i => i && !s.done[i.id]) ?? items.filter(i => i.course === s.settings.level).find(i => !s.done[i.id]) ?? items.find(i => !s.done[i.id]) ?? items[0]
}
const tasks = (s: State) => { const t = today(s); return [
  { n: `學習 ${s.settings.goal} 分鐘`, v: t.sec / 60 / s.settings.goal, go: 'course' }, { n: '答對 10 題', v: t.right / 10, go: 'quiz-daily' }, { n: '複習 5 張或完成 1 課', v: Math.max(t.review / 5, t.lessons), go: due(s).length ? 'review' : 'course' }] }
const BADGES: [string, string, (s: State) => boolean][] = [
  ['第一步', '完成第一課', s => Object.keys(s.done).length > 0], ['五十音', '完成全部入門課程', s => { const [a, b] = doneIn(s, 'kana'); return a === b }], ['三日連續', '連續學習 3 天', s => streak(s) >= 3], ['一週連續', '連續學習 7 天', s => streak(s) >= 7],
  ['百題答對', '累計答對 100 題', s => total(s, 'right') >= 100], ['熟悉三十字', '30 個單字進入熟悉', s => familiar(s) >= 30], ['旅人', '完成 10 個旅遊情境', s => { const [a, b] = doneIn(s, 'travel'); return a === b }], ['現場達人', '完成 10 個室內設計情境', s => { const [a, b] = doneIn(s, 'pro'); return a === b }], ['讀書人', '讀完 20 篇短文', s => readings.every(r => s.done[r.id])]]

export function Home() {
  const s = useStore(), { go } = useApp(), t = today(s), g = s.settings.goal * 60, n = next(s), d = due(s).length, sp = useSpeech()
  const pool = readings.filter(r => r.course === (s.settings.level === 'kana' ? 'n5' : s.settings.level)), day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), list = pool.length ? pool : readings, r = list[day % list.length]
  const p = Math.min(1, t.sec / g), on = sp.playing && sp.key.startsWith(r.id + '-')
  return <>
    <section className="hero"><div className="ring" style={{ '--p': p * 360 + 'deg' } as React.CSSProperties}><div><b>{Math.floor(t.sec / 60)}</b><span>／{s.settings.goal} 分鐘</span></div></div>
      <div><h1>{p >= 1 ? '今天的目標完成了' : t.sec ? '繼續今天的學習' : '開始今天的日文'}</h1><p className="muted">{streak(s) ? `已連續學習 ${streak(s)} 天` : '今天學一分鐘就開始計算連續天數'}</p></div></section>
    <button className="next" onClick={() => go('lesson-' + n.id)}><span className="muted">{s.last === n.id ? '繼續上次課程' : '下一課'}｜{COURSES.find(c => c.id === n.course)!.name}</span><strong lang={n.kind === 'kana' ? undefined : 'ja'}>{n.title}</strong><span>{n.zh}</span></button>
    <section className="duo"><button className="card" onClick={() => go(d ? 'review' : 'words')}><b className="num">{d}</b><span>待複習{d ? '，現在開始' : '，目前都完成了'}</span></button><button className="card" onClick={() => go(Object.keys(s.wrong).length ? 'quiz-wrong' : 'practice')}><b className="num">{Object.keys(s.wrong).length}</b><span>錯題重練</span></button></section><HardLink />
    <section><h2>今日短文</h2><div className="today"><div><strong lang="ja">{r.title}</strong><p>{r.zh}</p><p lang="ja" className="muted">{r.sentences[0].text}</p></div><div className="row"><button className="main" onClick={() => on ? stop() : play(r.sentences.map(x => lineOf(x.id, x.tokens)))}><Icon n={on ? 'pause' : 'play'} fill={!on} />{on ? '停止' : '快速播放'}</button><button onClick={() => go('lesson-' + r.id)}>閱讀</button></div></div></section>
    <a className="kbox" href="./kotoba/index.html"><img src="./kotoba/hero.webp" alt="" width="1200" height="800" loading="lazy" /><span><strong>五十音・單字・文法</strong><span>看圖學日常日文</span></span></a>
    <section><h2>每日任務</h2><ul className="tasks">{tasks(s).map(x => <li key={x.n}><button onClick={() => go(x.go)}><span>{x.n}</span><span>{x.v >= 1 ? '完成' : Math.floor(x.v * 100) + '%'}</span><Bar v={x.v} label={x.n} /></button></li>)}</ul></section>
    <section><h2>學習紀錄</h2><Stats /></section>
  </>
}
function Stats() {
  const s = useStore(), [a, b] = doneIn(s), days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { d, sec: s.days[dayKey(d)]?.sec ?? 0 } }), max = Math.max(s.settings.goal * 60, ...days.map(x => x.sec))
  return <><dl className="stats"><div><dt>累積學習</dt><dd>{mins(total(s, 'sec'))}</dd></div><div><dt>課程完成率</dt><dd>{Math.round(a / b * 100)}%</dd></div><div><dt>熟悉單字</dt><dd>{familiar(s)} 個</dd></div><div><dt>連續學習</dt><dd>{streak(s)} 天</dd></div></dl>
    <div className="week" role="img" aria-label={'最近七天：' + days.map(x => `${x.d.getMonth() + 1}月${x.d.getDate()}日 ${Math.floor(x.sec / 60)} 分鐘`).join('、')}>{days.map((x, i) => <div key={i}><span>{x.sec ? Math.ceil(x.sec / 60) : ''}</span><i style={{ height: x.sec ? Math.max(4, x.sec / max * 70) : 2 }} /><small>{'日一二三四五六'[x.d.getDay()]}</small></div>)}</div><p className="muted">最近七天的學習分鐘數。單字連續答對三次複習，列為熟悉。</p></>
}

export function Course() {
  const s = useStore(), c = s.settings.level, [edit, setE] = useState(false), cur = COURSES.find(x => x.id === c)!, [a, b] = doneIn(s, c), { toast } = useApp()
  const move = (i: number, d: number) => { const p = [...s.plan]; [p[i], p[i + d]] = [p[i + d], p[i]]; set({ plan: p }) }
  const plan = s.plan.map(itemOf).filter((x): x is Item => !!x)
  return <><h1>課程</h1><Seg label="選擇程度" value={c} set={v => { setting({ level: v }); history.replaceState(null, '', '#course-' + v); dispatchEvent(new HashChangeEvent('hashchange')) }} items={COURSES.map(x => [x.id, x.name])} />
    <p>{cur.desc}</p><div className="row"><div className="grow"><Bar v={a / b} label={cur.name + '完成率'} /></div><span>{a}／{b}</span></div>
    <ul className="list">{items.filter(i => i.course === c).map(i => <Row key={i.id} i={i} extra={<button className={s.plan.includes(i.id) ? 'on' : ''} aria-label={`${i.title}：${s.plan.includes(i.id) ? '移出' : '加入'}學習順序`} aria-pressed={s.plan.includes(i.id)} onClick={() => { const has = s.plan.includes(i.id); set({ plan: has ? s.plan.filter(x => x !== i.id) : [...s.plan, i.id] }); toast(has ? '已移出學習順序' : '已加入學習順序') }}>{s.plan.includes(i.id) ? '已排入' : '排入'}</button>} />)}</ul>
    <section><div className="row"><h2 className="grow">我的學習順序</h2>{plan.length > 0 && <button onClick={() => setE(!edit)}>{edit ? '完成' : '調整順序'}</button>}</div>
      {plan.length ? <ol className="list">{plan.map((i, n) => <Row key={i.id} i={i} extra={edit && <span className="row"><button className="ic" disabled={!n} aria-label={i.title + ' 上移'} onClick={() => move(n, -1)}><Icon n="up" /></button><button className="ic" disabled={n === plan.length - 1} aria-label={i.title + ' 下移'} onClick={() => move(n, 1)}><Icon n="down" /></button><button className="ic" aria-label={'移出 ' + i.title} onClick={() => set({ plan: s.plan.filter(x => x !== i.id) })}><Icon n="close" /></button></span>} />)}</ol> : <p className="muted">按課程右側的「排入」，首頁就會依你的順序帶出下一課。所有課程都可以直接開始，不需要先解鎖。</p>}</section></>
}

export function Lesson({ id }: { id: string }) {
  const s = useStore(), { go, open, toast } = useApp(), i = itemOf(id), l = lessonOf(id), k = kanaLessons.find(x => x.id === id), [mask, setM] = useState(false), [seen, setSeen] = useState<Record<string, 1>>({})
  useEffect(() => { if (i) set({ last: id }); setM(false); setSeen({}); return stop }, [id])
  if (!i) return <><h1>找不到這一課</h1><button onClick={() => go('course')}>回課程列表</button></>
  const same = items.filter(x => x.course === i.course), nx = same[same.indexOf(i) + 1], st = s.settings, words = l?.kind === 'words' ? l.extra.split(' ').map(w => C.lex.get(w)!) : []
  const finish = () => {
    if (!s.done[id]) bump({ lessons: 1 })
    set({ done: { ...s.done, [id]: Date.now() } })
    const add = words.length ? words.map(w => 'w:' + w.id) : k ? k.rows.flat().filter(x => !!x).map(x => 'k:' + x!.k) : []
    if (add.length) { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(4, 0, 0, 0); addSrs(add, +d) }
    toast(add.length ? '完成，明天開始安排複習' : '完成這一課')
  }
  const hearW = k ? k.rows.flat().filter(x => !!x).map(x => kanaItem(x!.k)) : words.map(wordItem), hearS = l ? l.sentences.map(x => sentItem(x.tokens, x.zh)) : [], name = i.zh || i.title
  return <ListenView id={id + '-w'} name={name} items={hearW}><ListenView id={id + '-s'} name={name} items={hearS}><button className="link back" onClick={() => go('course')}><Icon n="back" />{COURSES.find(c => c.id === i.course)!.name}課程</button>
    <h1 lang={k ? undefined : 'ja'}>{i.title}</h1><p className="muted">{KIND[i.kind]}{i.zh && '｜' + i.zh}</p><div className="row wrap">{hearW.length > 0 && <ListenBtns id={id + '-w'} items={hearW} label={k ? '連續聽' : '連續聽單字'} />}{hearS.length > 0 && <ListenBtns id={id + '-s'} items={hearS} label={words.length ? '連續聽例句' : '連續聽'} />}</div>
    {k && <><p>{k.note}點任何一格聽發音。</p><div className="kana">{k.rows.map((r, a) => <div key={a} style={{ gridTemplateColumns: `repeat(${r.length},minmax(0,1fr))` }}>{r.map((x, b) => x ? <button key={b} onClick={() => speak(x.k)}><span lang="ja">{x.k}</span><small>{x.ro}</small></button> : <i key={b} />)}</div>)}</div></>}
    {l && <>
      {l.kind === 'pattern' && <p className="box">{l.extra}</p>}
      {words.length > 0 && <div className="chips">{words.map(w => <button key={w.id} data-word onClick={e => open(lemmaToken(w), e.currentTarget)}><Ruby m={w.markup} off={!st.ruby} />{st.zh && <small>{w.zh.split(/[、；（]/)[0] || w.zh}</small>}</button>)}</div>}
      <ReadOpts><button aria-pressed={mask} onClick={() => { setM(!mask); setSeen({}) }}>聽力測驗</button></ReadOpts>
      <div className="story">{l.sentences.map(x => <SentenceRow key={x.id} s={x} mask={mask && !seen[x.id]} onMask={() => setSeen({ ...seen, [x.id]: 1 })} />)}</div></>}
    <div className="row wrap end"><button className={s.done[id] ? '' : 'main'} onClick={finish}>{s.done[id] ? '再次完成' : '完成這一課'}</button><button onClick={() => go('quiz-lesson-' + id)}>本課練習</button>{nx && <button onClick={() => go('lesson-' + nx.id)}>下一課</button>}</div>
    {l && <PlayBar key={id} sentences={l.sentences.map(x => ({ key: x.id, tokens: x.tokens }))} />}</ListenView></ListenView>
}

export function Practice() {
  const s = useStore(), { go } = useApp(), w = Object.keys(s.wrong).length, d = due(s).length
  return <><h1>練習</h1><button className="next" onClick={() => go('quiz-daily')}><span className="muted">每日綜合練習</span><strong>10 題混合題型</strong><span>聽力、單字、助詞、排列、情境</span></button>
    <section className="duo"><button className="card" disabled={!d} onClick={() => go('review')}><b className="num">{d}</b><span>複習到期單字</span></button><button className="card" disabled={!w} onClick={() => go('quiz-wrong')}><b className="num">{w}</b><span>錯題重練</span></button></section><HardLink />
    <section><h2>選擇題型</h2><ul className="list">{TYPES.map(t => <li className="les" key={t.id}><button className="grow" onClick={() => go(t.id === 'flash' ? 'review-all' : 'quiz-' + t.id)}><span><span className="t">{t.name}</span><span className="muted">{t.desc}</span></span></button></li>)}</ul></section>
    <section><h2>課程關卡</h2>{COURSES.map(c => { const [a, b] = doneIn(s, c.id); return <button className="stage" key={c.id} onClick={() => { go('course-' + c.id) }}><span>{c.name}</span><Bar v={a / b} label={c.name} /><span>{a === b ? '通關' : `${a}／${b}`}</span></button> })}</section>
    <section><h2>徽章</h2><ul className="badges">{BADGES.map(([n, d, f]) => { const ok = f(s); return <li key={n} className={ok ? 'got' : ''}><b>{n}</b><span>{d}</span><small>{ok ? '已取得' : '未取得'}</small></li> })}</ul></section></>
}

export function Quiz({ kind }: { kind: string }) {
  const s = useStore(), { go } = useApp(), [round, setR] = useState(0)
  const qs = useMemo<Question[]>(() => kind === 'wrong' ? shuffle(Object.values(get().wrong)).slice(0, 15).map(x => ({ ...x.q, options: x.q.options && shuffle(x.q.options) })) : build(kind), [kind, round])
  const [n, setN] = useState(0), [ans, setA] = useState<string | null>(null), [got, setG] = useState<number[]>([]), [txt, setT] = useState(''), [score, setS] = useState(0), nx = useRef<HTMLButtonElement>(null), q = qs[n]
  useEffect(() => { if (q && q.say && !q.ja && q.type === 'choice' && q.ask.startsWith('聽')) speak(q.say); return stop }, [q])
  useEffect(() => { if (ans !== null) nx.current?.focus() }, [ans])
  const back = kind.startsWith('lesson-') ? kind : 'practice', reset = () => { setN(0); setA(null); setG([]); setT(''); setS(0); setR(round + 1) }
  if (!qs.length) return <><h1>目前沒有題目</h1><p>答錯的題目會自動收進這裡。</p><button onClick={() => go('practice')}>回練習</button></>
  if (!q) return <section className="result"><h1>{score === qs.length ? '全部答對' : '練習完成'}</h1><p className="num">{score}／{qs.length}</p>{score < qs.length && <p>答錯的題目已收進錯題，相關單字也排入複習。</p>}<div className="row wrap"><button className="main" onClick={reset}>再練一次</button>{Object.keys(s.wrong).length > 0 && <button onClick={() => { if (kind === 'wrong') reset(); else go('quiz-wrong') }}>重練錯題</button>}<button onClick={() => go(back)}>結束</button></div></section>
  const verdict = q.type === 'order' ? (v: string) => checkOrder(q, v.split('|')) : (v: string) => (q.type === 'input' ? normKana(v) === normKana(q.answer) : v === q.answer) ? 'exact' : 'no'
  const submit = (v: string) => { if (ans !== null) return; const ok = verdict(v) !== 'no'; setA(v); if (ok) setS(score + 1); answered(q, ok); if (q.say) speak(q.say) }
  const res = ans === null ? '' : verdict(ans)
  return <><div className="row"><button className="link back" onClick={() => go(back)}><Icon n="back" />離開</button><div className="grow"><Bar v={n / qs.length} label="練習進度" /></div><span>{n + 1}／{qs.length}</span></div>
    <h1 className="ask">{q.ask}</h1>
    {q.ja && <p className="q" lang="ja"><Ruby m={q.ja} /></p>}
    {q.type === 'order' && <p>{q.zh}</p>}
    {q.say && q.ask.startsWith('聽') && <div className="row"><button className="main" onClick={() => speak(q.say!)}><Icon n="play" fill />再聽一次</button><Rate /></div>}
    
    {q.type === 'choice' && <div className="ops">{q.options!.map(o => <button key={o} disabled={ans !== null} className={ans !== null ? o === q.answer ? 'ok' : o === ans ? 'no' : '' : ''} onClick={() => submit(o)}>{q.optJa ? <Ruby m={o} off={q.id.startsWith('listen') && ans === null} /> : o}</button>)}</div>}
    {q.type === 'order' && <><div className="slot" aria-label="你的句子">{got.length ? got.map(i => <button key={i} disabled={ans !== null} onClick={() => setG(got.filter(x => x !== i))}><Ruby m={q.options![i]} /></button>) : <span className="muted">依序點下面的詞組</span>}</div><div className="row wrap">{q.options!.map((o, i) => !got.includes(i) && <button key={i} onClick={() => setG([...got, i])}><Ruby m={o} /></button>)}</div>{ans === null && <button className="main" disabled={got.length !== q.options!.length} onClick={() => submit(got.map(i => q.options![i]).join('|'))}>確認答案</button>}</>}
    {q.type === 'input' && <form className="row" onSubmit={e => { e.preventDefault(); if (txt.trim()) submit(txt) }}><input id="kana-in" lang="ja" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label="讀音" placeholder="例：かべ 或 kabe" value={txt} disabled={ans !== null} onChange={e => setT(e.target.value)} /><button className="main" disabled={!txt.trim() || ans !== null}>確認</button></form>}
    {ans !== null && <section className={'fb ' + (res === 'no' ? 'no' : 'ok')} role="status"><h2>{res === 'no' ? '答錯了' : res === 'ok' ? '這樣也通' : '答對了'}</h2>{res === 'no' && q.type === 'input' && <p>你輸入的是：<span lang="ja">{ans}</span></p>}{res === 'ok' && <p>語序可以調整，下面是最常見的說法。</p>}
      <p className="q" lang="ja"><Ruby m={q.reveal ?? q.answer} /></p><p>{q.zh}</p>{q.why && <p>{q.why}</p>}<div className="row">{q.say && <button onClick={() => speak(q.say!)}><Icon n="play" fill />播放</button>}<button ref={nx} className="main grow" onClick={() => { setN(n + 1); setA(null); setG([]); setT('') }}>{n + 1 < qs.length ? '下一題' : '看結果'}</button></div></section>}</>
}

interface Card { key: string; front: string; kana: string; zh: string; note: string; say: string }
function cardOf(k: string, s: State): Card | undefined {
  const id = k.slice(2)
  if (k[0] === 'w') { const l = C.lex.get(id); return l && { key: k, front: l.markup, kana: l.kana, zh: l.zh, note: l.note, say: l.say } }
  if (k[0] === 'k') { const x = kanaLessons.flatMap(l => l.rows.flat()).find(x => x?.k === id); return x ? { key: k, front: x.k, kana: '', zh: x.ro, note: '', say: x.k } : undefined }
  const c = s.custom.find(c => c.id === id); return c && { key: k, front: c.ja, kana: c.kana, zh: c.zh, note: c.note, say: c.ja }
}
export function Review({ all }: { all?: boolean }) {
  const { go } = useApp(), s = useStore(), [cards] = useState(() => { const d = due(get()).slice(0, 30); const ks = all ? shuffle(basic).slice(0, 15).map(l => 'w:' + l.id) : d; return ks.map(k => cardOf(k, get())).filter((c): c is Card => !!c) })
  const [n, setN] = useState(0), [flip, setF] = useState(false), [ok, setOk] = useState(0), c = cards[n]
  useEffect(() => stop, [])
  if (!c) return <section className="result"><h1>{cards.length ? '複習完成' : '目前沒有要複習的內容'}</h1>{cards.length ? <p>{cards.length} 張中記得 {ok} 張。{!all && due(s).length > 0 && `還有 ${due(s).length} 張到期。`}</p> : <p>完成單字課、答錯題目，或在單字解說按「加入複習」，就會出現在這裡。</p>}<div className="row wrap">{!all && cards.length > 0 && due(s).length > 0 && <button className="main" onClick={() => go('review-more')}>繼續複習</button>}<button onClick={() => go('practice')}>回練習</button></div></section>
  const mark = (y: boolean) => { stop(); grade(c.key, y); if (y) setOk(ok + 1); setF(false); setN(n + 1) }
  return <><div className="row"><button className="link back" onClick={() => go('practice')}><Icon n="back" />離開</button><div className="grow"><Bar v={n / cards.length} label="複習進度" /></div><span>{n + 1}／{cards.length}</span></div>
    <div className="flash"><p className="f" lang="ja">{flip ? <Ruby m={c.front} /> : parts(c.front).map(p => p.text).join('')}</p>{flip && <><p lang="ja">{c.kana}</p><p className="sh-zh">{c.zh}</p>{c.note && <p>{c.note}</p>}</>}<button onClick={() => speak(c.say)}><Icon n="play" fill />聽發音</button></div>
    {flip ? <div className="duo"><button onClick={() => mark(false)}>不記得</button><button className="main" onClick={() => mark(true)}>記得</button></div> : <button className="main wide" onClick={() => { setF(true); speak(c.say) }}>看答案</button>}</>
}

const CATS = ['上課筆記', '旅遊', '室內設計', '施工']
const blank = { kind: 'word' as const, ja: '', kana: '', zh: '', note: '', cat: '上課筆記' }
export function Words() {
  const s = useStore(), { open, go } = useApp(), [tab, setTab] = useState<'all' | 'fav' | 'srs' | 'mine'>('all'), [f, setF] = useState(''), [n, setN] = useState(60), mine = useMemo(() => customLemmas(s), [s.custom])
  const all = [...mine, ...C.lex.values()], q = f.trim().toLowerCase(), k = normKana(q)
  const base = tab === 'fav' ? all.filter(l => s.fav[l.id]) : tab === 'srs' ? [...C.lex.values()].filter(l => s.srs['w:' + l.id]) : all
  const hit = base.filter(l => !q || l.surface.toLowerCase().includes(q) || l.zh.toLowerCase().includes(q) || normKana(l.kana).includes(k))
  const when = (d: number) => d <= Date.now() ? '現在可複習' : `${new Date(d).getMonth() + 1}/${new Date(d).getDate()} 複習`
  return <><h1>單字庫</h1><Seg label="單字庫分類" value={tab} set={v => { setTab(v); setN(60) }} items={[['all', '全部'], ['fav', '收藏'], ['srs', '複習'], ['mine', '我的教材']]} />
    {tab === 'mine' ? <Mine /> : <><input id="find" type="search" aria-label="搜尋單字" placeholder="搜尋日文、讀音或中文" value={f} onChange={e => { setF(e.target.value); setN(60) }} />
      {tab === 'srs' && due(s).length > 0 && <button className="main" onClick={() => go('review')}>複習到期的 {due(s).length} 張</button>}
      <div className="row"><p className="muted grow">{hit.length} 個詞</p><ReadOpts only="zh" /></div>
      {hit.length ? <ul className="list">{hit.slice(0, n).map(l => <li className="les" key={l.id}><button className="grow" data-word onClick={e => open(lemmaToken(l), e.currentTarget)}><span><span className="t"><Ruby m={l.markup} /></span><span className="muted">{s.settings.zh && l.zh}{s.settings.zh && tab === 'srs' && '｜'}{tab === 'srs' && when(s.srs['w:' + l.id].due)}</span></span></button><button className="ic" aria-label={'播放 ' + l.surface} onClick={() => speak(l.say)}><Icon n="play" fill /></button></li>)}</ul> : <p>{tab === 'fav' && !q ? '還沒有收藏。閱讀時點單字，再按「收藏」。' : tab === 'srs' && !q ? '還沒有複習單字。完成單字課後會自動加入。' : '找不到符合的單字。可以到「我的教材」自行新增。'}</p>}
      {hit.length > n && <button onClick={() => setN(n + 100)}>顯示更多</button>}</>}</>
}
function Mine() {
  const s = useStore(), { toast } = useApp(), [d, setD] = useState<Omit<Custom, 'id' | 'at'>>(blank), [ed, setEd] = useState(''), [show, setShow] = useState(!s.custom.length), [cat, setCat] = useState(''), lem = useMemo(() => customLemmas(s), [s.custom]), top = useRef<HTMLFormElement>(null)
  const cats = [...new Set([...CATS, ...s.custom.map(c => c.cat)])], list = s.custom.filter(c => !cat || c.cat === cat)
  const up = (p: Partial<typeof d>) => setD({ ...d, ...p })
  const save = (e: React.FormEvent) => { e.preventDefault(); const v = { ...d, ja: d.ja.trim(), kana: d.kana.trim(), zh: d.zh.trim(), note: d.note.trim(), cat: d.cat.trim() || '未分類' }; if (!v.ja || !v.zh) return
    set({ custom: ed ? s.custom.map(c => c.id === ed ? { ...c, ...v } : c) : [{ ...v, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now() }, ...s.custom] }); toast(ed ? '已更新' : '已新增'); setD({ ...blank, kind: d.kind as 'word', cat: v.cat }); if (ed) { setEd(''); setShow(false) } }
  const del = (c: Custom) => { const o = get(), srs = { ...o.srs }, fav = { ...o.fav }; delete srs['c:' + c.id]; delete fav['custom:' + c.id]; set({ custom: o.custom.filter(x => x.id !== c.id), srs, fav }); if (ed === c.id) { setEd(''); setD(blank) }; toast('已刪除「' + c.ja + '」', () => { const n = get(); set({ custom: [c, ...n.custom], srs: o.srs['c:' + c.id] ? { ...n.srs, ['c:' + c.id]: o.srs['c:' + c.id] } : n.srs, fav: o.fav['custom:' + c.id] ? { ...n.fav, ['custom:' + c.id]: 1 } : n.fav }) }) }
  return <>{show ? <form className="form" onSubmit={save} ref={top}><h2>{ed ? '編輯教材' : '新增教材'}</h2>
    <Seg label="類型" value={d.kind} set={v => up({ kind: v as 'word' })} items={[['word', '單字'], ['sentence', '例句']]} />
    <label>日文<input id="c-ja" lang="ja" required value={d.ja} onChange={e => up({ ja: e.target.value })} placeholder={d.kind === 'word' ? '例：巾木' : '例：この壁は白いです。'} /></label>
    <label>讀音（假名）<input id="c-kana" lang="ja" value={d.kana} onChange={e => up({ kana: e.target.value })} placeholder={d.kind === 'word' ? '例：はばき' : '可留空'} /></label>
    <label>中文解釋<input id="c-zh" required value={d.zh} onChange={e => up({ zh: e.target.value })} placeholder={d.kind === 'word' ? '例：踢腳板' : '例：這面牆是白色的。'} /></label>
    <label>分類（可輸入新分類）<input id="c-cat" list="cats" value={d.cat} onChange={e => up({ cat: e.target.value })} /><datalist id="cats">{cats.map(c => <option key={c} value={c} />)}</datalist></label>
    <div className="row wrap">{cats.map(c => <button type="button" key={c} aria-pressed={d.cat === c} onClick={() => up({ cat: c })}>{c}</button>)}</div>
    <label>筆記<textarea id="c-note" rows={2} value={d.note} onChange={e => up({ note: e.target.value })} /></label>
    <div className="row"><button className="main grow">{ed ? '儲存變更' : '新增'}</button><button type="button" onClick={() => { setShow(false); setEd(''); setD(blank) }}>取消</button></div></form> : <button className="main" onClick={() => setShow(true)}>新增教材</button>}
    {s.custom.length > 0 && <div className="row wrap" role="group" aria-label="篩選分類"><button aria-pressed={!cat} onClick={() => setCat('')}>全部</button>{[...new Set(s.custom.map(c => c.cat))].map(c => <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}</div>}
    
    {list.length ? <ul className="list">{list.map(c => { const l = lem.find(x => x.id === 'custom:' + c.id), fav = !!s.fav['custom:' + c.id], r = !!s.srs['c:' + c.id]; return <li key={c.id} className="mine"><div>{l ? <span className="t"><Ruby m={l.markup} /></span> : <><Tokens tokens={segment(c.ja, lem)} ruby={s.settings.ruby} romaji={s.settings.romaji} />{c.kana && <p lang="ja" className="muted">{c.kana}</p>}</>}<Zh text={c.zh} />{c.note && <p className="muted">{c.note}</p>}<span className="tag">{c.cat}</span></div>
      <div className="row wrap"><button className="ic main" aria-label={'播放 ' + c.ja} onClick={() => speak(c.kind === 'word' && c.kana ? c.kana : c.ja)}><Icon n="play" fill /></button><button className={'ic' + (fav ? ' on' : '')} aria-pressed={fav} aria-label={'收藏 ' + c.ja} onClick={() => { const f = { ...s.fav }; if (fav) delete f['custom:' + c.id]; else f['custom:' + c.id] = Date.now(); set({ fav: f }) }}><Icon n="star" fill={fav} /></button><button className={r ? 'on' : ''} onClick={() => { if (r) dropSrs('c:' + c.id); else addSrs(['c:' + c.id]) }}>{r ? '已在複習' : '加入複習'}</button><button onClick={() => { setD({ kind: c.kind, ja: c.ja, kana: c.kana, zh: c.zh, note: c.note, cat: c.cat }); setEd(c.id); setShow(true); scrollTo(0, 0) }}>編輯</button><button onClick={() => del(c)}>刪除</button></div></li> })}</ul> : !show && <p>還沒有自己的教材。</p>}
    <p className="muted">例句會用內建字典自動拆解，點字解說僅供參考；沒有收錄的詞不能點，可以先把它新增成單字。</p></>
}

const LOG = parseChangelog(changelog)
const Changelog = () => <section id="log-sec"><h2>開發歷程</h2>{LOG.stages.map((g, i) => { const a = g.items.at(-1)!.date, b = g.items[0].date, d = (x: string) => x.slice(5).replace('-', '/'); return <details key={g.name} open={!i}><summary>{g.name}<span className="muted">{a.slice(0, 4)}/{d(a)}{a !== b && '－' + d(b)}</span></summary><ul className="log">{g.items.map(r => <li key={r.v}><b>V{r.v}</b><span className="muted">{d(r.date)}</span><p>{r.text}</p></li>)}</ul></details> })}</section>

export function Settings({ applyUpdate }: { applyUpdate?: () => void }) {
  const s = useStore(), x = s.settings, { toast } = useApp(), file = useRef<HTMLInputElement>(null), [pend, setP] = useState<State | null>(null), [err, setErr] = useState(''), [paste, setPaste] = useState(''), [wipe, setW] = useState(false), voices = useVoices(), sp = useSpeech(), framed = self !== top
  const read = (t: string) => { try { setP(parseBackup(t)); setErr('') } catch (e) { setP(null); setErr((e as Error).message) } }
  const out = async () => { const name = `日文學習備份-${dayKey()}.json`, f = new File([exportJson()], name, { type: 'application/json' })
    try { if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return } } catch (e) { if ((e as Error).name === 'AbortError') return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('已送出備份檔下載') }
  const swap = (n: State, m: string) => { const o = get(); stop(); replaceAll(n); setP(null); setPaste(''); setW(false); toast(m, () => replaceAll(o)) }
  return <><h1>設定</h1>{applyUpdate && <div className="box"><p>有新版本可用，更新不會影響學習進度。</p><button className="main" onClick={applyUpdate}>立即更新</button></div>}
    <section><h2>學習</h2><h3>每日目標</h3><Seg label="每日目標" value={x.goal} set={v => setting({ goal: v })} items={[[5, '5 分'], [10, '10 分'], [15, '15 分'], [30, '30 分']]} /><h3>目前程度</h3><Seg label="目前程度" value={x.level} set={v => setting({ level: v })} items={COURSES.map(c => [c.id, c.name])} /><p className="muted">影響首頁推薦的下一課與今日短文。</p></section>
    <section id="voice-sec"><h2>語音</h2><p className={sp.error || !voices.length ? 'err' : 'box'} role="status">{sp.error || (voices.length ? `已找到 ${voices.length} 個日文聲線，可以播放。` : '還沒有偵測到日文聲線。')}</p><label htmlFor="voice">日文聲線</label><Voices /><h3>播放速度</h3><Seg label="播放速度" value={x.rate} set={v => setting({ rate: v })} items={[[.5, '0.5×'], [.75, '0.75×'], [1, '1.0×']]} /><button onClick={() => speak('この壁の仕上げは木材です。')}><Icon n="play" fill />試聽</button><p className="muted">iPhone 沒有聲音時：確認側邊靜音開關已關閉、音量已調高，並暫停其他正在播放的 App，再按一次試聽。</p></section>
    <section><h2>連續聽</h2><ListenOpts more /><p className="muted">不看畫面時用。每個單元都有「連續聽」，播放速度沿用上面的設定。</p></section>
    <section><h2>閱讀</h2><h3>點單字時的解說</h3><Seg label="點單字時的解說" value={x.panel} set={v => setting({ panel: v })} items={[['pop', '單字旁小視窗'], ['dock', '下方固定視窗']]} /><p className="muted">兩種都會直接發音。固定視窗預設不顯示中文，按「中譯」才出現。</p><h3>預設顯示</h3><ReadOpts /></section>
    <section><h2>顯示</h2><h3>外觀</h3><Seg label="外觀" value={x.theme} set={v => setting({ theme: v })} items={[['auto', '跟隨系統'], ['light', '淺色'], ['dark', '深色']]} /><h3>日文字級</h3><Seg label="日文字級" value={x.size} set={v => setting({ size: v })} items={[[.88, '小'], [1, '中'], [1.18, '大'], [1.36, '特大']]} /><p className="sample"><Ruby m="この{壁|かべ}の{仕|し}{上|あ}げは{木|もく}{材|ざい}です。" /></p></section>
    <section><h2>備份與還原</h2><p>進度只存在這台裝置的瀏覽器。建議每週匯出一次，換手機或在 Mac 使用時再匯入。</p>{storageError && <p className="err" role="alert">{storageError}</p>}
      <div className="row wrap">{!framed && <button className="main" onClick={out}>匯出 JSON 備份</button>}<button onClick={async () => { try { await navigator.clipboard.writeText(exportJson()); toast('備份內容已複製') } catch { setErr('無法複製，請改用匯出檔案。') } }}>複製備份內容</button><button onClick={() => file.current?.click()}>選擇備份檔</button></div>
      <input ref={file} id="backup-file" type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(await f.text()) }} />
      {framed && <p className="muted">這是試用預覽，不能下載檔案，請用「複製備份內容」。</p>}
      <label>或貼上備份內容<textarea id="paste" rows={3} value={paste} onChange={e => setPaste(e.target.value)} /></label>{paste.trim() && <button onClick={() => read(paste)}>讀取貼上的內容</button>}
      {err && <p className="err" role="alert">{err}</p>}
      {pend && <div className="box"><p>備份內有 {Object.keys(pend.done).length} 課完成、{Object.keys(pend.srs).length} 張複習卡、{pend.custom.length} 筆自訂教材。還原會取代這台裝置目前的資料。</p><div className="row"><button className="main" onClick={() => swap(pend, '已還原備份')}>還原並取代</button><button onClick={() => setP(null)}>取消</button></div></div>}</section>
    <section><h2>加入 iPhone 主畫面</h2><ol><li>用 Safari 開啟正式網址。</li><li>點「分享」，選「加入主畫面」。</li><li>從主畫面開啟一次並保持連線，等畫面載入完成後即可離線使用。</li></ol><p className="muted">主畫面 App 和 Safari 的進度可能分開儲存，建議固定從主畫面開啟。</p></section>
    <section><h2>其他學習網頁</h2><div className="row wrap"><a className="btn" href="./kotoba/index.html"><Icon n="kids" />基礎單字</a><a className="btn" href="./kotoba/index.html#grammar"><Icon n="course" />基礎文法</a></div></section>
    <section><h2>清除資料</h2>{wipe ? <div className="box"><p>會清除這台裝置的進度、收藏、錯題、不熟複習區和自訂教材。</p><div className="row"><button className="danger" onClick={() => swap(fresh(), '已清除全部資料')}>確定清除</button><button onClick={() => setW(false)}>取消</button></div></div> : <button onClick={() => setW(true)}>清除全部學習資料</button>}</section>
    <Changelog />
    <p className="muted">版本 {LOG.version}｜{C.lex.size} 個詞條、{C.lessons.reduce((a, l) => a + l.sentences.length, 0)} 句原創教材</p></>
}
