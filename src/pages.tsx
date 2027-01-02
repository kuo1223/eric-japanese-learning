import { useEffect, useMemo, useRef, useState } from 'react'
import { Extras } from './extra.tsx'
import { basic, C, COURSES, itemOf, items, kanaLessons, KIND, lessonOf, readings, segment, toKata, type Item } from './lib/data.ts'
import { addSrs, bump, dayKey, due, dropSrs, exportJson, fresh, get, loadStars, parseBackup, replaceAll, set, setting, storageError, useStore, type Backup, type Custom, type State } from './lib/store.ts'
import { answered } from './lib/store.ts'
import { build, checkOrder, renew, shuffle, TYPES, type Question } from './lib/quiz.ts'
import { normKana, surfaceOf, type Lemma } from './lib/japanese.ts'
import { kanaItem, sentItem, wordItem } from './lib/listen.ts'
import { parseChangelog } from './lib/changelog.ts'
import { parseGroups } from './lib/groups.ts'
import { search } from './lib/search.ts'
import groupsRaw from './content/groups.txt?raw'
import changelog from './content/changelog.txt?raw'
import { listenOpen, speak, stop, useSpeech, useVoices } from './lib/speech.ts'
import { Bar, Icon, lemmaToken, ListenBtns, ListenOpts, ListenView, LoopBtn, PlayBar, Rate, ReadOpts, Ruby, Seg, SentenceRow, Tokens, useApp, Voices, Zh, Next, Wrongs, type Miss } from './ui.tsx'
import { Version } from './update.tsx'
import { HardLink } from './hard.tsx'
import { Scores } from './exam.tsx'
import { addSents } from './sents.ts'
import { cardOf, Cards, dueAll } from './review.tsx'
import { dayAll, known, plan, streak, sum } from './stats.ts'
import { useK, type KState } from './kotoba/store.ts'
import { themes } from './kotoba/content.ts'
import type { Pic } from './kotoba/parse.ts'
import { Picture } from './kotoba/picture.tsx'

export const doneIn = (s: State, c?: string) => { const a = items.filter(i => !c || i.course === c); return [a.filter(i => s.done[i.id]).length, a.length] }

export const customLemmas = (s: State): Lemma[] => s.custom.filter(c => c.kind === 'word').map(c => ({ id: 'custom:' + c.id, markup: c.kana && c.kana !== c.ja ? `{${c.ja.replace(/[{}|]/g, '')}|${c.kana.replace(/[{}|]/g, '')}}` : c.ja, surface: c.ja, kana: c.kana || c.ja, pos: 'n', zh: c.zh, note: c.note, say: c.kana || c.ja }))

/** 單字課的圖：整課的字都有插圖才顯示，避免有的有、有的沒有。「水、果物」在基礎單字沒有合適的圖，另外指定 */
const OWN: Record<string, Pic> = { 水: { img: '20-2' }, 果物: { img: 'fruit' } }, WPIC = new Map(themes.flatMap(t => t.words).filter(w => w.pic.img && !w.pic.note && !w.pic.tag).map(w => [w.id, w.pic]))
const wordPics = (ids: string[]) => { const a = ids.map(x => OWN[x] ?? WPIC.get(x)); return a.length && a.every(x => x) ? a as Pic[] : undefined }
/** 一課的情境圖，寫在 lessons.txt 課程標題的最後一欄，通常一張 */
const scenesOf = (id: string): Pic[] => lessonOf(id)?.pics.map(img => ({ img })) ?? []

const Row = ({ i, extra }: { i: Item; extra?: React.ReactNode }) => { const s = useStore(), { go } = useApp(), pic = scenesOf(i.id)[0]; return <li className="les"><button className="grow" onClick={() => go('lesson-' + i.id)}><span className={'dot' + (s.done[i.id] ? ' ok' : '')}>{s.done[i.id] ? <Icon n="check" /> : null}</span>{pic && <Picture p={pic} />}<span><span lang={i.kind === 'kana' ? undefined : 'ja'} className="t">{i.title}</span><span className="muted">{KIND[i.kind]}{i.zh && '｜' + i.zh}{s.done[i.id] ? '｜已完成' : ''}</span></span></button>{extra}</li> }

export function next(s: State): Item {
  const l = s.last && !s.done[s.last] ? itemOf(s.last) : undefined
  return l ?? s.plan.map(itemOf).find(i => i && !s.done[i.id]) ?? items.filter(i => i.course === s.settings.level).find(i => !s.done[i.id]) ?? items.find(i => !s.done[i.id]) ?? items[0]
}
const tasks = (s: State, k: KState) => { const t = dayAll(s, k); return [
  { n: `學習 ${s.settings.goal} 分鐘`, v: t.sec / 60 / s.settings.goal, go: 'today' }, { n: '答對 10 題', v: t.right / 10, go: 'quiz-daily' }, { n: '複習 5 張或完成 1 課', v: Math.max(t.review / 5, t.lessons), go: dueAll(s, k).length ? 'review' : 'course' }] }
const BADGES: [string, string, (s: State, k: KState) => boolean][] = [
  ['四週主線', '走完前四週主線', s => plan.weeks.slice(0, 4).every(w => w.days.every(d => s.path.done[d.id]))], ['第一步', '完成第一課', s => Object.keys(s.done).length > 0], ['五十音', '完成全部入門課程', s => { const [a, b] = doneIn(s, 'kana'); return a === b }], ['三日連續', '連續學習 3 天', (s, k) => streak(s, k) >= 3], ['一週連續', '連續學習 7 天', (s, k) => streak(s, k) >= 7],
  ['百題答對', '累計答對 100 題', (s, k) => sum(s, k, 'right') >= 100], ['熟悉三十字', '30 個單字進入熟悉', (s, k) => known(s, k) >= 30], ['旅人', '完成 10 個旅遊情境', s => { const [a, b] = doneIn(s, 'travel'); return a === b }], ['現場達人', '完成全部室內設計情境', s => { const [a, b] = doneIn(s, 'pro'); return a === b }], ['讀書人', '讀完 20 篇短文', s => readings.every(r => s.done[r.id])]]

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
  const s = useStore(), { go, open, toast, flow } = useApp(), i = itemOf(id), l = lessonOf(id), k = kanaLessons.find(x => x.id === id), [mask, setM] = useState(false), [seen, setSeen] = useState<Record<string, 1>>({})
  useEffect(() => { if (i) set({ last: id }); setM(false); setSeen({}); return stop }, [id])
  if (!i) return <><h1>找不到這一課</h1><button onClick={() => go('course')}>回課程列表</button></>
  const same = items.filter(x => x.course === i.course), nx = same[same.indexOf(i) + 1], st = s.settings, words = l?.kind === 'words' ? l.extra.split(' ').map(w => C.lex.get(w)!) : []
  const finish = () => {
    if (!s.done[id]) bump({ lessons: 1 })
    set({ done: { ...s.done, [id]: Date.now() } })
    const add = words.length ? words.map(w => 'w:' + w.id) : k ? k.rows.flat().filter(x => !!x).map(x => 'k:' + x!.k) : []
    if (add.length) { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(4, 0, 0, 0); addSrs(add, +d) }
    if (flow) return flow()
    const sen = l && !s.done[id] ? l.sentences.filter(x => l.sentences.every(y => y.speaker !== '客') || x.speaker === '客').map(x => sentItem(x.tokens, x.zh, x.who)) : []; addSents(sen)
    toast(add.length || sen.length ? '完成，明天開始安排複習' : '完成這一課')
  }
  const hearW = k ? k.rows.flat().filter(x => !!x).map(x => kanaItem(x!.k)) : words.map(wordItem), hearS = l ? l.sentences.map(x => sentItem(x.tokens, x.zh, x.who)) : [], name = i.zh || i.title, scenes = scenesOf(id), pics = l?.kind === 'words' ? wordPics(l.extra.split(' ')) : undefined
  return <ListenView id={id + '-w'} name={name} items={hearW}><ListenView id={id + '-s'} name={name} items={hearS}>{!flow && <button className="link back" onClick={() => go('course')}><Icon n="back" />{COURSES.find(c => c.id === i.course)!.name}課程</button>}
    <h1 lang={k ? undefined : 'ja'}>{i.title}</h1><p className="muted">{KIND[i.kind]}{i.zh && '｜' + i.zh}</p>{scenes.length > 0 && <div className={'scene' + (scenes.length > 1 ? ' many' : '')}>{scenes.map(p => <Picture key={p.img} p={p} alt={i.zh} />)}</div>}<div className="row wrap">{hearW.length > 0 && <ListenBtns id={id + '-w'} items={hearW} label={k ? '連續聽' : '連續聽單字'} />}{hearS.length > 0 && <ListenBtns id={id + '-s'} items={hearS} label={words.length ? '連續聽例句' : '連續聽'} />}</div>
    {k && <><p>{k.note}點任何一格聽發音。</p><div className="kana">{k.rows.map((r, a) => <div key={a} style={{ gridTemplateColumns: `repeat(${r.length},minmax(0,1fr))` }}>{r.map((x, b) => x ? <button key={b} onClick={() => speak(toKata(x.k))}><span lang="ja">{x.k}</span><small>{x.ro}</small></button> : <i key={b} />)}</div>)}</div></>}
    {l && <>
      {l.kind === 'pattern' && <p className="box">{l.extra}</p>}
      {words.length > 0 && <div className={'chips' + (pics ? ' wp' : '')}>{words.map((w, n) => <button key={w.id} data-word onClick={e => open(lemmaToken(w), e.currentTarget)}>{pics && <Picture p={pics[n]} />}<Ruby m={w.markup} off={!st.ruby} />{st.zh && <small>{w.zh.split(/[、；（]/)[0] || w.zh}</small>}</button>)}</div>}
      <ReadOpts><button aria-pressed={mask} onClick={() => { setM(!mask); setSeen({}) }}>聽力測驗</button></ReadOpts>
      <div className="story">{l.sentences.map(x => <SentenceRow key={x.id} s={x} mask={mask && !seen[x.id]} onMask={() => setSeen({ ...seen, [x.id]: 1 })} />)}</div></>}
    <Extras key={'x-' + id} at={['lesson-' + id]} />
    <div className="row wrap end"><button className={s.done[id] && !flow ? '' : 'main'} onClick={finish}>{flow ? '讀完了，繼續' : s.done[id] ? '再次完成' : '完成這一課'}</button>{!flow && <button onClick={() => go('quiz-lesson-' + id)}>本課練習</button>}{!flow && nx && <button onClick={() => go('lesson-' + nx.id)}>下一課</button>}</div>
    {l && <PlayBar key={id} sentences={l.sentences.map(x => ({ key: x.id, tokens: x.tokens, who: x.who }))} />}</ListenView></ListenView>
}

export function Practice() {
  const s = useStore(), k = useK(), { go } = useApp(), w = Object.keys(s.wrong).length, d = dueAll(s, k).length
  return <><h1>練習</h1><button className="next" onClick={() => go('quiz-daily')}><span className="muted">每日綜合練習</span><strong>10 題混合題型</strong><span>聽力、單字、助詞、排列、情境</span></button>
    <button className="card chk" onClick={() => go('game')}><b>闖關 24 級</b><span>從五十音、基礎單字，一路玩到日本出差</span></button>
    <section className="duo"><button className="card" disabled={!d} onClick={() => go('review')}><b className="num">{d}</b><span>待複習</span></button><button className="card" disabled={!w} onClick={() => go('quiz-wrong')}><b className="num">{w}</b><span>錯題重練</span></button></section><HardLink />
    <section><h2>每日任務</h2><ul className="tasks">{tasks(s, k).map(x => <li key={x.n}><button onClick={() => go(x.go)}><span>{x.n}</span><span>{x.v >= 1 ? '完成' : Math.floor(x.v * 100) + '%'}</span><Bar v={x.v} label={x.n} /></button></li>)}</ul></section>
    <Scores />
    <section><h2>選擇題型</h2><ul className="list">{TYPES.map(t => <li className="les" key={t.id}><button className="grow" onClick={() => go(t.id === 'flash' ? 'review-all' : 'quiz-' + t.id)}><span><span className="t">{t.name}</span><span className="muted">{t.desc}</span></span></button></li>)}</ul></section>
    <section><h2>課程關卡</h2>{COURSES.map(c => { const [a, b] = doneIn(s, c.id); return <button className="stage" key={c.id} onClick={() => { go('course-' + c.id) }}><span>{c.name}</span><Bar v={a / b} label={c.name} /><span>{a === b ? '通關' : `${a}／${b}`}</span></button> })}</section>
    <section><h2>徽章</h2><ul className="badges">{BADGES.map(([n, d, f]) => { const ok = f(s, k); return <li key={n} className={ok ? 'got' : ''}><b>{n}</b><span>{d}</span><small>{ok ? '已取得' : '未取得'}</small></li> })}</ul></section></>
}

export function Quiz({ kind }: { kind: string }) {
  const s = useStore(), { go } = useApp(), [round, setR] = useState(0)
  const qs = useMemo<Question[]>(() => kind === 'wrong' ? shuffle(Object.values(get().wrong)).slice(0, 15).map(x => renew(x.q)) : build(kind), [kind, round])
  const [n, setN] = useState(0), [ans, setA] = useState<string | null>(null), [got, setG] = useState<number[]>([]), [txt, setT] = useState(''), [score, setS] = useState(0), [miss, setM] = useState<Miss[]>([]), q = qs[n]
  useEffect(() => { if (q && q.say && !q.ja && q.type === 'choice' && q.ask.startsWith('聽')) speak(q.say, q.reveal && surfaceOf(q.reveal)); return stop }, [q])
  const back = kind.startsWith('lesson-') ? kind : 'practice', reset = () => { setN(0); setA(null); setG([]); setT(''); setS(0); setM([]); setR(round + 1) }
  if (!qs.length) return <><h1>目前沒有題目</h1><p>答錯的題目會自動收進這裡。</p><button onClick={() => go('practice')}>回練習</button></>
  if (!q) return <><section className="result"><h1>{score === qs.length ? '全部答對' : '練習完成'}</h1><p className="num">{score}／{qs.length}</p>{score < qs.length && <p>答錯的題目已收進錯題，相關單字也排入複習。</p>}<div className="row wrap"><button className="main" onClick={reset}>再練一次</button>{Object.keys(s.wrong).length > 0 && <button onClick={() => { if (kind === 'wrong') reset(); else go('quiz-wrong') }}>重練錯題</button>}<button onClick={() => go(back)}>結束</button></div></section><Wrongs list={miss} /></>
  const verdict = q.type === 'order' ? (v: string) => checkOrder(q, v.split('|')) : (v: string) => (q.type === 'input' ? normKana(v) === normKana(q.answer) : v === q.answer) ? 'exact' : 'no'
 const hear = () => speak(q.say!, q.reveal && surfaceOf(q.reveal)), tell = <><p className="q" lang="ja"><Ruby m={q.reveal ?? q.answer} /></p><p>{q.zh}</p>{q.why && <p>{q.why}</p>}</>
  const submit = (v: string) => { if (ans !== null) return; const ok = verdict(v) !== 'no'; setA(v); if (ok) setS(score + 1); else setM([...miss, { ask: q.ask, body: tell, say: q.say ? hear : undefined, mine: q.type === 'input' ? <span lang="ja">{v}</span> : q.type === 'order' ? <Ruby m={v.replaceAll('|', '')} /> : q.optJa ? <Ruby m={v} /> : v }]); answered(q, ok); if (q.say) hear() }
  const res = ans === null ? '' : verdict(ans)
  return <><div className="row"><button className="link back" onClick={() => go(back)}><Icon n="back" />離開</button><div className="grow"><Bar v={n / qs.length} label="練習進度" /></div><span>{n + 1}／{qs.length}</span></div>
    <h1 className="ask">{q.ask}</h1>
    {q.ja && <p className="q" lang="ja"><Ruby m={q.ja} /></p>}
    {q.type === 'order' && <p>{q.zh}</p>}
    {q.say && q.ask.startsWith('聽') && <div className="row"><button className="main" onClick={() => speak(q.say!, q.reveal && surfaceOf(q.reveal))}><Icon n="play" fill />再聽一次</button><Rate /></div>}
    
    {q.type === 'choice' && <div className="ops">{q.options!.map(o => <button key={o} disabled={ans !== null} className={ans !== null ? o === q.answer ? 'ok' : o === ans ? 'no' : '' : ''} onClick={() => submit(o)}>{q.optJa ? <Ruby m={o} off={q.id.startsWith('listen') && ans === null} /> : o}</button>)}</div>}
    {q.type === 'order' && <><div className="slot" aria-label="你的句子">{got.length ? got.map(i => <button key={i} disabled={ans !== null} onClick={() => setG(got.filter(x => x !== i))}><Ruby m={q.options![i]} /></button>) : <span className="muted">依序點下面的詞組</span>}</div><div className="row wrap">{q.options!.map((o, i) => !got.includes(i) && <button key={i} onClick={() => setG([...got, i])}><Ruby m={o} /></button>)}</div>{ans === null && <button className="main" disabled={got.length !== q.options!.length} onClick={() => submit(got.map(i => q.options![i]).join('|'))}>確認答案</button>}</>}
    {q.type === 'input' && <form className="row" onSubmit={e => { e.preventDefault(); if (txt.trim()) submit(txt) }}><input id="kana-in" lang="ja" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label="讀音" placeholder="例：かべ 或 kabe" value={txt} disabled={ans !== null} onChange={e => setT(e.target.value)} /><button className="main" disabled={!txt.trim() || ans !== null}>確認</button></form>}
    {ans !== null && <section className={'fb ' + (res === 'no' ? 'no' : 'ok')} role="status"><h2>{res === 'no' ? '答錯了' : res === 'ok' ? '這樣也通' : '答對了'}</h2>{res === 'no' && q.type === 'input' && <p>你輸入的是：<span lang="ja">{ans}</span></p>}{res === 'ok' && <p>語序可以調整，下面是最常見的說法。</p>}
      {tell}<div className="row">{q.say && <button onClick={() => speak(q.say!, q.reveal && surfaceOf(q.reveal))}><Icon n="play" fill />播放</button>}<Next key={n} next={() => { setN(n + 1); setA(null); setG([]); setT('') }} label={n + 1 < qs.length ? '下一題' : '看結果'} /></div></section>}</>
}

/** 單字翻卡：隨機 15 張，不管到期日 */
export function Flash() {
  const { go } = useApp(), [round, setR] = useState(0), list = useMemo(() => shuffle(basic).slice(0, 15).map(l => ({ id: 'w:' + l.id, m: cardOf('w:' + l.id, get())! })), [round]), [ok, setOk] = useState<number>()
  if (ok === undefined) return <Cards key={round} list={list} end={setOk} />
  return <section className="result"><h1>練習完成</h1><p>{list.length} 張中記得 {ok} 張。</p><div className="row wrap"><button className="main" onClick={() => { setR(round + 1); setOk(undefined) }}>再練一次</button><button onClick={() => go('practice')}>回練習</button></div></section>
}

const CATS = ['上課筆記', '旅遊', '室內設計', '施工']
/** 分類選單：內建分類加上「我的教材」裡的分類，名稱相近的併在一起 */
const GROUPS = parseGroups(groupsRaw, C.lex).groups, MINE: Record<string, string> = { 旅遊: 'trip', 室內設計: 'mat', 施工: 'site' }
const blank = { kind: 'word' as const, ja: '', kana: '', zh: '', note: '', cat: '上課筆記' }
export function Words() {
  const s = useStore(), { open, go } = useApp(), [tab, setTab] = useState<'all' | 'fav' | 'srs' | 'mine'>('all'), [f, setF] = useState(''), [n, setN] = useState(60), [cat, setCat] = useState(''), [pick, setPick] = useState(false), [own, setOwn] = useState(false), [sel, setSel] = useState<Record<string, 1>>({}), mine = useMemo(() => customLemmas(s), [s.custom])
  const groups = useMemo(() => { const g = GROUPS.map(x => ({ ...x, ids: new Set(x.ids) })); for (const c of s.custom) if (c.kind === 'word') { const id = MINE[c.cat] ?? 'my:' + c.cat; let x = g.find(y => y.id === id || y.name === c.cat); if (!x) g.push(x = { id, name: c.cat, kind: '我的教材', ids: new Set() }); x.ids.add('custom:' + c.id) } return g }, [s.custom])
  const base = useMemo(() => { const all = [...mine, ...C.lex.values()]; return tab === 'fav' ? all.filter(l => s.fav[l.id]) : tab === 'srs' ? [...C.lex.values()].filter(l => s.srs['w:' + l.id]) : all }, [mine, tab, s.fav, s.srs])
  const q = f.trim(), cur = groups.find(g => g.id === cat), found = useMemo(() => search(base, q), [base, q]), hit = cur ? found.filter(l => cur.ids.has(l.id)) : found
  /* 連續播放：全選是畫面上列出的字，自選是勾選的字。勾選在搜尋時保留，換分類就重新選 */
  const chosen = own ? base.filter(l => sel[l.id]) : hit, flip = (id: string) => { const x = { ...sel }; if (x[id]) delete x[id]; else x[id] = 1; setSel(x) }
  const playBtn = <button className="main grow" disabled={!chosen.length} onClick={() => listenOpen('words/0', chosen.map(wordItem))}><Icon n="ear" />連續播放{chosen.length > 0 && ` ${chosen.length} 個`}</button>
  const choose = (id: string) => { setSel({}); setCat(id); setPick(false); setN(60); scrollTo(0, 0) }
  const when = (d: number) => d <= Date.now() ? '現在可複習' : `${new Date(d).getMonth() + 1}/${new Date(d).getDate()} 複習`
  return <ListenView id="words" name={own ? '自選單字' : cur?.name ?? '單字庫'} items={chosen.map(wordItem)} whole><h1>單字庫</h1><Seg label="單字庫分類" value={tab} set={v => { setTab(v); setSel({}); setN(60) }} items={[['all', '全部'], ['fav', '收藏'], ['srs', '複習'], ['mine', '我的教材']]} />
    {tab === 'mine' ? <Mine /> : <><input id="find" type="search" aria-label="搜尋單字" placeholder="搜尋日文、羅馬拼音或中文" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} value={f} onChange={e => { setF(e.target.value); setN(60) }} />
      <button className={'gpick' + (cur ? ' on' : '')} aria-expanded={pick} onClick={() => setPick(!pick)}><span>分類：<b>{cur?.name ?? '全部'}</b></span><Icon n={pick ? 'up' : 'down'} /></button>
      {pick && <div className="gbox"><button aria-pressed={!cur} onClick={() => choose('')}>全部 <small>{base.length}</small></button>{[...new Set(groups.map(g => g.kind))].map(k => <div key={k} role="group" aria-label={k}><h3>{k}</h3><div className="row wrap">{groups.filter(g => g.kind === k).map(g => { const c = base.filter(l => g.ids.has(l.id)).length; return <button key={g.id} disabled={!c} aria-pressed={g.id === cat} onClick={() => choose(g.id)}>{g.name} <small>{c}</small></button> })}</div></div>)}<p className="muted">同一個字可能出現在好幾個分類。</p></div>}
      {tab === 'srs' && due(s).length > 0 && <button className="main" onClick={() => go('review')}>複習到期的 {due(s).length} 張</button>}
      <div className="row"><p className="muted grow">{hit.length} 個詞</p><ReadOpts only="zh" /></div>
      {hit.length > 0 && <div className="row wplay"><Seg label="要聽哪些單字" value={own ? 1 : 0} set={v => setOwn(!!v)} items={[[0, '全選'], [1, '自選']]} />{own ? <span className="muted">勾選要聽的字</span> : playBtn}</div>}
      {hit.length ? <ul className="list">{hit.slice(0, n).map(l => <li className="les" key={l.id}><button className="grow" data-word={own ? undefined : true} role={own ? 'checkbox' : undefined} aria-checked={own ? !!sel[l.id] : undefined} onClick={e => own ? flip(l.id) : open(lemmaToken(l), e.currentTarget)}>{own && <span className={'dot' + (sel[l.id] ? ' ok' : '')}>{sel[l.id] ? <Icon n="check" /> : null}</span>}<span><span className="t"><Ruby m={l.markup} /></span><span className="muted">{s.settings.zh && l.zh}{s.settings.zh && tab === 'srs' && '｜'}{tab === 'srs' && when(s.srs['w:' + l.id].due)}</span></span></button><button className="ic" aria-label={'播放 ' + l.surface} onClick={() => speak(l.say, l.surface)}><Icon n="play" fill /></button></li>)}</ul> : <p>{cur && base.length ? `「${cur.name}」裡沒有符合的單字。` : tab === 'fav' && !q ? '還沒有收藏。閱讀時點單字，再按「收藏」。' : tab === 'srs' && !q ? '還沒有複習單字。完成單字課後會自動加入。' : '找不到符合的單字。可以到「我的教材」自行新增。'}</p>}
      {hit.length > n && <button onClick={() => setN(n + 100)}>顯示更多</button>}
      {cur && q && found.length > hit.length && <button onClick={() => choose('')}>在全部分類找到 {found.length} 個，看全部</button>}
      {own && <div className="bar"><div className="row"><button disabled={!chosen.length} onClick={() => setSel({})}>清除</button>{playBtn}</div></div>}</>}</ListenView>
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
      <div className="row wrap"><button className="ic main" aria-label={'播放 ' + c.ja} onClick={() => speak(c.kind === 'word' && c.kana ? c.kana : c.ja)}><Icon n="play" fill /></button>{c.kind !== 'word' && <LoopBtn line={{ key: 'mine:' + c.id, text: c.ja }} />}<button className={'ic' + (fav ? ' on' : '')} aria-pressed={fav} aria-label={'收藏 ' + c.ja} onClick={() => { const f = { ...s.fav }; if (fav) delete f['custom:' + c.id]; else f['custom:' + c.id] = Date.now(); set({ fav: f }) }}><Icon n="star" fill={fav} /></button><button className={r ? 'on' : ''} onClick={() => { if (r) dropSrs('c:' + c.id); else addSrs(['c:' + c.id]) }}>{r ? '已在複習' : '加入複習'}</button><button onClick={() => { setD({ kind: c.kind, ja: c.ja, kana: c.kana, zh: c.zh, note: c.note, cat: c.cat }); setEd(c.id); setShow(true); scrollTo(0, 0) }}>編輯</button><button onClick={() => del(c)}>刪除</button></div></li> })}</ul> : !show && <p>還沒有自己的教材。</p>}
    <p className="muted">例句會用內建字典自動拆解，點字解說僅供參考；沒有收錄的詞不能點，可以先把它新增成單字。</p></>
}

const LOG = parseChangelog(changelog)
const Changelog = () => <section id="log-sec"><h2>開發歷程</h2>{LOG.stages.map((g, i) => { const a = g.items.at(-1)!.date, b = g.items[0].date, d = (x: string) => x.slice(5).replace('-', '/'); return <details key={g.name} open={!i}><summary>{g.name}<span className="muted">{a.slice(0, 4)}/{d(a)}{a !== b && '－' + d(b)}</span></summary><ul className="log">{g.items.map(r => <li key={r.v}><b>V{r.v}</b><span className="muted">{d(r.date)}</span><p>{r.text}</p></li>)}</ul></details> })}</section>

export function Settings() {
  const s = useStore(), x = s.settings, { toast } = useApp(), file = useRef<HTMLInputElement>(null), [pend, setP] = useState<Backup | null>(null), [err, setErr] = useState(''), [paste, setPaste] = useState(''), [wipe, setW] = useState(false), voices = useVoices(), sp = useSpeech(), framed = self !== top
  const read = (t: string) => { try { setP(parseBackup(t)); setErr('') } catch (e) { setP(null); setErr((e as Error).message) } }
  const out = async () => { const name = `日文學習備份-${dayKey()}.json`, f = new File([exportJson()], name, { type: 'application/json' })
    try { if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return } } catch (e) { if ((e as Error).name === 'AbortError') return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('已送出備份檔下載') }
  const swap = (n: Backup, m: string) => { const o = { ...get(), stars: loadStars() }; stop(); replaceAll(n); setP(null); setPaste(''); setW(false); toast(m, () => replaceAll(o)) }
  return <><h1>設定</h1><Version />
    <section><h2>學習</h2><h3>每日目標</h3><Seg label="每日目標" value={x.goal} set={v => setting({ goal: v })} items={[[5, '5 分'], [10, '10 分'], [15, '15 分'], [30, '30 分']]} /><h3>目前程度</h3><Seg label="目前程度" value={x.level} set={v => setting({ level: v })} items={COURSES.map(c => [c.id, c.name])} /><p className="muted">影響首頁推薦的下一課與今日短文。</p></section>
    <section id="voice-sec"><h2>語音</h2><p className={sp.error || !voices.length ? 'err' : 'box'} role="status">{sp.error || (voices.length ? `已找到 ${voices.length} 個日文聲線，可以播放。` : '還沒有偵測到日文聲線。')}</p><h3>日文聲音</h3><Voices /><h3>播放速度</h3><Seg label="播放速度" value={x.rate} set={v => setting({ rate: v })} items={[[.5, '0.5×'], [.75, '0.75×'], [1, '1.0×']]} /><button onClick={() => speak('この壁の仕上げは木材です。')}><Icon n="play" fill />試聽</button><p className="muted">iPhone 沒有聲音時：確認側邊靜音開關已關閉、音量已調高，並暫停其他正在播放的 App，再按一次試聽。</p></section>
    <section><h2>連續聽</h2><ListenOpts more /><p className="muted">不看畫面時用。每個單元都有「連續聽」，播放速度沿用上面的設定。</p></section>
    <section><h2>閱讀</h2><h3>點單字時的解說</h3><Seg label="點單字時的解說" value={x.panel} set={v => setting({ panel: v })} items={[['pop', '單字旁小視窗'], ['dock', '下方固定視窗']]} /><p className="muted">兩種都會直接發音。固定視窗預設不顯示中文，按「中譯」才出現。</p><h3>預設顯示</h3><ReadOpts /></section>
    <section><h2>顯示</h2><h3>外觀</h3><Seg label="外觀" value={x.theme} set={v => setting({ theme: v })} items={[['auto', '跟隨系統'], ['light', '淺色'], ['dark', '深色']]} /><h3>日文字級</h3><Seg label="日文字級" value={x.size} set={v => setting({ size: v })} items={[[.88, '小'], [1, '中'], [1.18, '大'], [1.36, '特大']]} /><p className="sample"><Ruby m="この{壁|かべ}の{仕|し}{上|あ}げは{木|もく}{材|ざい}です。" /></p></section>
    <section><h2>備份與還原</h2><p>進度只存在這台裝置的瀏覽器。建議每週匯出一次，換手機或在 Mac 使用時再匯入。</p>{storageError && <p className="err" role="alert">{storageError}</p>}
      <div className="row wrap">{!framed && <button className="main" onClick={out}>匯出 JSON 備份</button>}<button onClick={async () => { try { await navigator.clipboard.writeText(exportJson()); toast('備份內容已複製') } catch { setErr('無法複製，請改用匯出檔案。') } }}>複製備份內容</button><button onClick={() => file.current?.click()}>選擇備份檔</button></div>
      <input ref={file} id="backup-file" type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(await f.text()) }} />
      {framed && <p className="muted">這是試用預覽，不能下載檔案，請用「複製備份內容」。</p>}
      <label>或貼上備份內容<textarea id="paste" rows={3} value={paste} onChange={e => setPaste(e.target.value)} /></label>{paste.trim() && <button onClick={() => read(paste)}>讀取貼上的內容</button>}
      {err && <p className="err" role="alert">{err}</p>}
      {pend && <div className="box"><p>備份內有 {Object.keys(pend.done).length} 課完成、{Object.keys(pend.srs).length} 張複習卡、{pend.custom.length} 筆自訂教材{pend.stars && `、闖關 ${Object.values(pend.stars).reduce((a, b) => a + b, 0)} 顆星`}。還原會取代這台裝置目前的資料。</p><div className="row"><button className="main" onClick={() => swap(pend, '已還原備份')}>還原並取代</button><button onClick={() => setP(null)}>取消</button></div></div>}</section>
    <section><h2>加入 iPhone 主畫面</h2><ol><li>用 Safari 開啟正式網址。</li><li>點「分享」，選「加入主畫面」。</li><li>從主畫面開啟一次並保持連線，等畫面載入完成後即可離線使用。</li></ol><p className="muted">主畫面 App 和 Safari 的進度可能分開儲存，建議固定從主畫面開啟。</p></section>
    <section><h2>其他學習網頁</h2><div className="row wrap"><a className="btn" href="./kotoba/index.html"><Icon n="kids" />基礎單字</a><a className="btn" href="./kotoba/index.html#grammar"><Icon n="course" />基礎文法</a><a className="btn" href="./kotoba/index.html#phrases"><Icon n="phrase" />常用短句</a></div></section>
    <section><h2>清除資料</h2>{wipe ? <div className="box"><p>會清除這台裝置的進度、收藏、錯題、不熟複習區和自訂教材。</p><div className="row"><button className="danger" onClick={() => swap(fresh(), '已清除全部資料')}>確定清除</button><button onClick={() => setW(false)}>取消</button></div></div> : <button onClick={() => setW(true)}>清除全部學習資料</button>}</section>
    <Changelog />
    <p className="muted">版本 {LOG.version}｜{C.lex.size} 個詞條、{C.lessons.reduce((a, l) => a + l.sentences.length, 0)} 句原創教材</p></>
}
