/** 日打學習：鍵盤對照表、單元、練習、測驗。練習鍵盤自己把羅馬字變成假名，不需要先安裝日文輸入法 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import raw from './typing.txt?raw'
import { speak, stop } from '../lib/speech.ts'
import { C, COURSES } from '../lib/data.ts'
import type { Lemma } from '../lib/japanese.ts'
import { get, useStore, type State } from '../lib/store.ts'
import { Bar, Icon, Seg, useApp } from '../ui.tsx'
import { byId, isPhrase, themes } from './content.ts'
import { also, back, check, convert, enter, guide, hira, isKata, kata, keys, keysOf, none, press, text, why, type Typed } from './ime.ts'
import { chars, sayK } from './kana.tsx'
import { kget, kset, typeAnswer, typeFinish, useK, type KState } from './store.ts'
import { parseTyping, type TUnit, type TWord } from './typedata.ts'
import { shuffle } from './words.tsx'

export const units = parseTyping(raw).units
/** 教材單字：基礎單字的主題，加上日文日和的單字課、旅遊和專業情境裡的字。教材新增後自動出現 */
interface Group { id: string; zh: string; cat: string; words: TWord[] }
const toWords = (l: Lemma[]): TWord[] => [...new Map(l.filter(x => /^[ぁ-ゖァ-ヶー]+$/.test(x.kana)).map(x => [x.kana, { k: x.kana, ja: x.surface, zh: x.zh, say: x.say }] as const)).values()]
const scene = (c: string) => [...new Set(C.lessons.filter(l => l.course === c).flatMap(l => l.sentences.flatMap(s => s.tokens.map(t => t.lemma))))].filter((l): l is Lemma => !!l && !['p', 'aux', 'suf', 'conj'].includes(l.pos) && !l.id.includes('#') && l.id !== 'エリック')
const groups: Group[] = [...['pro', 'travel'].map(c => ({ id: 'w_' + c, zh: c === 'pro' ? '建材與施工' : '旅遊', cat: '情境用語', words: toWords(scene(c)) })), ...themes.map(t => ({ id: 'w_' + t.id, zh: t.zh, cat: isPhrase(t.id) ? t.cat : '基礎單字：' + t.cat, words: toWords(t.words.map(w => w.lemma)) })),
  ...C.lessons.filter(l => l.kind === 'words').map(l => ({ id: 'w_' + l.id, zh: l.zh, cat: `日文日和：${COURSES.find(c => c.id === l.course)!.name}單字`, words: toWords(l.extra.split(' ').map(w => C.lex.get(w)!)) }))].filter(g => g.words.length)
/** 兩個網站學過（已排進複習）的單字 */
const learned = (s: State, k: KState) => toWords([...Object.keys(k.srs).map(i => byId.get(i)?.lemma), ...Object.keys(s.srs).map(i => i.startsWith('w:') ? C.lex.get(i.slice(2)) : undefined)].filter(x => !!x))
const groupOf = (id: string): Group | undefined => id === 'w_mine' ? { id, zh: '我學過的單字', cat: '', words: learned(get(), kget()) } : id === 'w_all' ? { id, zh: '全部混合', cat: '', words: [...new Map(groups.flatMap(g => g.words.map(w => [w.k, w] as const))).values()] } : groups.find(g => g.id === id)
const all = new Map([...groups, ...units.filter(u => !u.real)].flatMap(u => u.words.map(w => [w.k, w] as const))), ROWS = ['qwertyuiop', 'asdfghjkl-', 'zxcvbnm'], SIGNS: Record<string, string> = { '-': 'ー', ',': '、', '.': '。', '/': '・', '[': '「', ']': '」' }
const weak = (s: KState) => [...all.keys()].filter(k => s.type[k]?.w && !s.type[k].s)
const same = (target: string, t: string) => [...t].map((c, i) => isKata(target[i] ?? target.slice(-1)) || target[i] === 'ー' && isKata(target) ? kata(c) : c).join('')
/** 作答紀錄的鍵：用真正輸入法打的分開記 */
const idOf = (w: TWord) => (w.real ? 'r:' : '') + (w.real ? w.ja : w.k)
/** 沒測過和答錯過的先出 */
const pickWords = (l: TWord[], n: number) => { const s = kget(), v = (w: TWord) => { const x = s.type[idOf(w)]; return !x ? 1 : !x.s ? 0 : x.s < 2 ? 2 : 3 }; return shuffle(shuffle(l).sort((a, b) => v(a) - v(b)).slice(0, n)) }
const label = (c: string) => c === '-' ? '減號鍵' : c.toUpperCase()

/** 鍵盤。lit 是下一個要按的鍵；order 是示範時依序要按的鍵 */
function Board({ lit, order = '', tap, enter: ok, full }: { lit?: string; order?: string; tap: (c: string) => void; enter?: string; full?: boolean }) {
  const key = (c: string) => { const n = [...order].flatMap((x, i) => x === c ? [i + 1] : []); return <button key={c} type="button" aria-label={label(c)} className={('aiueo'.includes(c) ? 'v' : SIGNS[c] ? 'sg' : '') + (lit === c ? ' lit' : '') + (n.length ? ' step' : '')} style={n.length ? { animationDelay: (n[0] - 1) * .35 + 's' } : undefined} onClick={e => { if (e.detail) e.currentTarget.blur(); tap(c) }}>{c === '-' ? '－' : c.toUpperCase()}{n.length > 0 && <i>{n.join('・')}</i>}</button> }
  return <div className="tkb" role="group" aria-label="練習鍵盤" key={order}>
    {ROWS.map((r, i) => <div key={r} className={'r' + i}>{[...r].map(key)}{i === 2 && !full && <button type="button" aria-label="刪除一個字" className={'wide2' + (lit === 'back' ? ' lit' : '')} onClick={e => { if (e.detail) e.currentTarget.blur(); tap('back') }}><Icon n="erase" /></button>}</div>)}
    {full && <div className="r3">{[...',./[]'].map(key)}</div>}{ok && <button type="button" className="main tgo" onClick={() => tap('enter')}>{ok}</button>}</div>
}

/* 對照表 */
const GROUPS: [string, (id: string) => boolean][] = [['清音', id => +id[1] < 4], ['濁音、半濁音', id => id[1] === '4'], ['拗音', id => id[1] === '5']]
const SPECIAL: [string, string, string][] = [['ん', 'nn', '後面接母音、や行、な行，或在詞尾時，一定要打兩個 n。'], ['っ', '重複子音', '「っか」打 kka。單獨打用 ltu 或 xtu。'], ['ゃ', 'lya', '小的ゃ、ゅ、ょ單獨打：lya、lyu、lyo。'], ['を', 'wo', '唸 o，但要打 wo。'], ['は', 'ha', '當助詞時唸 wa，仍然打 ha。'], ['へ', 'he', '當助詞時唸 e，仍然打 he。'], ['ー', '-', '片假名長音，用數字 0 右邊的減號鍵。'], ['、', ',', '逗號鍵。'], ['。', '.', '句號鍵。'], ['・', '/', '斜線鍵。'], ['「', '[', '左中括號鍵。'], ['」', ']', '右中括號鍵。']]
function MapBody() {
  const [by, setBy] = useState<'kana' | 'key'>('kana'), [set, setS] = useState<'平假名' | '片假名'>('平假名'), [k, setK] = useState('か'), [c, setC] = useState('k')
  const pick = (x: string) => { setK(x); sayK(x) }, list = useMemo(() => chars.filter(u => u.set === '平假名').flatMap(u => u.rows.flatMap(r => r.items.map(i => i.k))).flatMap(x => { const m = [keys(x), ...also(x)].find(y => y[0] === c); return m ? [[x, m]] : [] }), [c]), alt = also(k)
  return <><Seg label="查詢方式" value={by} set={setBy} items={[['kana', '從假名查按鍵'], ['key', '從鍵盤查假名']]} />
    {by === 'key' ? <><p className="muted">點一個鍵，看它開頭能打出哪些字。</p><Board full lit={c} tap={x => { setC(x); stop() }} /><div className="tlist" aria-live="polite"><h3>{label(c)}</h3>{SIGNS[c] ? <p>按一次就是「<b lang="ja">{SIGNS[c]}</b>」。</p> : list.length ? <div className="tcs">{list.map(([x, m]) => <button key={x} onClick={() => sayK(x)}><b lang="ja">{x}</b><small>{m}</small></button>)}</div> : <p>{'lx'.includes(c) ? <>放在前面，後面的字會變小：{c}ya 是「<span lang="ja">ゃ</span>」、{c}tu 是「<span lang="ja">っ</span>」、{c}a 是「<span lang="ja">ぁ</span>」。</> : c === 'v' ? <>用在外來語：vu 是「<span lang="ja">ヴ</span>」。</> : c === 'q' ? '日文打字用不到這個鍵。' : '用在其他拼法。'}</p>}</div></>
      : <><div className="tsel"><div className="row wrap"><b lang="ja" className="tbig">{k}</b><span className="tkeys">{[...keys(k)].map((x, i) => <kbd key={i}>{x}</kbd>)}</span>{alt.length > 0 && <span className="muted">也可以打 {alt.slice(0, 3).join('、')}</span>}</div><Board full order={keys(k)} tap={x => { setBy('key'); setC(x) }} /></div>
        <Seg label="假名種類" value={set} set={setS} items={[['平假名', '平假名'], ['片假名', '片假名']]} />
        {GROUPS.map(([n, f]) => <section key={n}><h3>{n}</h3>{chars.filter(u => u.set === set && f(u.id)).map(u => <Fragment key={u.id}>{u.rows.map(r => <div className={'tcs' + (r.items[0].k.length > 1 ? ' y' : '')} key={r.name}>{r.items.map(i => <button key={i.k} aria-pressed={k === i.k} style={{ gridColumn: i.k.length > 1 || /[んン]/.test(i.k) ? undefined : 'aiueo'.indexOf(keys(i.k).slice(-1)) + 1 }} onClick={() => pick(i.k)}><b lang="ja">{i.k}</b><small>{keys(i.k)}</small></button>)}</div>)}</Fragment>)}</section>)}
        <section><h3>特別的字和標點</h3><ul className="list tsp">{SPECIAL.map(([a, b, d]) => <li key={a}><b lang="ja">{a}</b><kbd>{b}</kbd><span>{d}</span></li>)}</ul></section></>}</>
}
export function TypeMap() {
  const { go } = useApp(); useEffect(() => stop, [])
  return <><button className="link back" onClick={() => go('type')}><Icon n="back" />日打學習</button><h1>鍵盤對照表</h1><p className="muted">點假名會發音，並在鍵盤上標出按鍵順序。</p><MapBody /></>
}
/** 練習途中打開，關掉後停在同一題 */
function MapBtn() {
  const [on, setOn] = useState(false), ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!on) return
    ref.current?.focus(); document.body.style.overflow = 'hidden'; const e = (x: KeyboardEvent) => { if (x.key === 'Escape') setOn(false) }; addEventListener('keydown', e)
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', e) }
  }, [on])
  return <><button type="button" onClick={e => { e.currentTarget.blur(); setOn(true) }}><Icon n="keys" />對照表</button>{on && <div className="uback tm" onClick={() => setOn(false)}><div className="usheet" role="dialog" aria-modal="true" aria-label="鍵盤對照表" tabIndex={-1} ref={ref} onClick={e => e.stopPropagation()}><div className="uhead"><strong>鍵盤對照表</strong><button type="button" className="ic" aria-label="關閉對照表" onClick={() => setOn(false)}><Icon n="close" /></button></div><MapBody /></div></div>}</>
}

export function TypeHome() {
  const s = useK(), { go } = useApp(), w = weak(s), core = units.filter(u => u.id !== 'x'), nx = core.find(u => u.id === s.tlast && !s.tdone[u.id]) ?? core.find(u => !s.tdone[u.id]), seen = !!s.tlast
  return <><h1>日打學習</h1><p>用羅馬字打日文。單元 1 到 7 和 9 直接用電腦鍵盤或畫面上的鍵盤練，不用安裝或切換輸入法；單元 8 和 10 改用真正的日文輸入法。</p>
    {nx ? <button className="next" onClick={() => go('y-' + nx.id)}><span className="muted">{s.tlast === nx.id ? '繼續上次' : seen ? '下一個單元' : '從這裡開始'}</span><strong>{nx.id}　{nx.zh}</strong><span>{nx.sub}</span></button> : <button className="next" onClick={() => go('yq-x')}><span className="muted">單元都完成了</span><strong>易錯練習</strong><span>最容易打錯的字，再測 10 題</span></button>}
    <div className="duo"><button className="lg" onClick={() => go('type-map')}><Icon n="keys" />鍵盤對照表</button><button className="lg" disabled={!w.length} onClick={() => go('yq-weak')}>只練打錯的{w.length ? `（${w.length}）` : ''}</button></div>
    <button className="card tcard" onClick={() => go('type-words')}><b>教材單字練習</b><span>用基礎單字、建材與施工、旅遊的單字練打字</span></button>
    <section><h2>單元</h2><ul className="list">{units.map(u => { const d = s.tdone[u.id]; return <li className="les" key={u.id}><button className="grow" onClick={() => go('y-' + u.id)}><span className={'dot' + (d ? ' ok' : '')}>{d ? <Icon n="check" /> : u.id === 'x' ? '！' : u.id}</span><span><span className="t">{u.zh}</span><span className="muted">{u.sub}{d ? `｜最佳 ${d.best}%` : ''}</span></span></button></li> })}</ul></section></>
}

export function TypeUnit({ id }: { id: string }) {
  const { go } = useApp(), u = units.find(x => x.id === id), [sel, setSel] = useState('')
  useEffect(() => { if (u) kset({ tlast: id }); return stop }, [id])
  if (!u) return <><h1>找不到這個單元</h1><button onClick={() => go('type')}>回日打學習</button></>
  const nx = units[units.indexOf(u) + 1]
  return <><button className="link back" onClick={() => go('type')}><Icon n="back" />日打學習</button><p className="muted">{u.id === 'x' ? '複習' : `單元 ${u.id}`}</p><h1>{u.zh}</h1><p className="box">{u.tip}</p>
    <div className="row wrap"><button className="main" onClick={() => go('yp-' + id)}>開始練習</button><button onClick={() => go('yq-' + id)}>測驗 10 題</button><MapBtn /></div>
    {u.setup.length > 0 && <Setup u={u} />}
    {u.rules.map(r => <section key={r.t}><h2>{r.t}</h2><p>{r.d}</p><div className="tex">{r.ex.map(k => <button key={k} aria-pressed={sel === r.t + k} onClick={() => { setSel(r.t + k); sayK(k) }}><b lang="ja">{k}</b><span className="tkeys">{guide(k).map((g, i) => <kbd key={i}>{g.keys}</kbd>)}</span></button>)}</div>{sel.startsWith(r.t) && <Board order={keys(sel.slice(r.t.length))} tap={() => {}} full />}</section>)}
    {u.miss.length > 0 && <section><h2>容易打錯</h2><ul className="list tmiss">{u.miss.map(m => <li key={m.k + m.bad}><h3 lang="ja">{m.k}</h3><p className="bad"><span>打錯</span><kbd>{m.bad}</kbd><b lang="ja">{same(m.k, convert(m.bad))}</b></p><p className="good"><span>正確</span><kbd>{keys(m.k)}</kbd><b lang="ja">{m.k}</b></p><p>{m.why}</p></li>)}</ul></section>}
    <div className="row wrap end"><button className="main" onClick={() => go('yp-' + id)}>開始練習</button>{nx && <button onClick={() => go('y-' + nx.id)}>下一個單元</button>}</div></>
}

/* 練習與測驗 */
type Mode = 'guide' | 'read' | 'listen'
interface Item { w: TWord; mode: Mode }
const ASK = { guide: '跟著提示打', read: '看字打', listen: '聽音打字' }
/** 練習：打對自動判定，打錯立刻說明。測驗：按 Enter 才對答案，中途不提示 */
function Run({ items, quiz, exit, end }: { items: Item[]; quiz: boolean; exit: () => void; end: (bad: TWord[]) => void }) {
  const [i, setI] = useState(0), [t, setT] = useState<Typed>(none), [res, setR] = useState<'' | 'ok' | 'no'>(''), [hint, setH] = useState(false), [bad, setB] = useState<TWord[]>([]), box = useRef<HTMLDivElement>(null), q = items[i], w = q.w, st = check(w.k, t), got = text(t), wrong = !quiz && !res && !st.good && !!keysOf(t), show = q.mode === 'guide' || hint
  const say = () => speak(w.say ?? w.ja)
  useEffect(() => { if (q.mode === 'listen') say(); return stop }, [i])
  const next = () => { if (i + 1 === items.length) { end(bad); return } setI(i + 1); setT(none); setR(''); setH(false) }
  const judge = (x: Typed) => { const y = text(x) === hira(w.k) && !x.pend; setT(x); setR(y ? 'ok' : 'no'); if (quiz) typeAnswer(w.k, y); if (!y) setB([...bad, w]); say() }
  const tap = (c: string) => {
    if (c === 'enter') { if (res) next(); else if (keysOf(t)) { const x = enter(t); if (quiz) judge(x); else if (check(w.k, x).done) judge(x); else setT(x) } return }
    if (res) return
    const x = c === 'back' ? back(t) : got.length > w.k.length + 6 ? t : press(t, c); if (!quiz && check(w.k, x).done) judge(x); else setT(x)
  }
  const live = useRef(tap); live.current = tap
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || !box.current?.offsetParent || document.querySelector('.uback') || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return
      if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') { if (e.repeat || el.closest?.('a,button') && !el.closest('.tgo')) return; e.preventDefault(); live.current('enter'); return }
      if (e.key === 'Backspace' || e.code === 'Backspace') { e.preventDefault(); live.current('back'); return }
      /* 中文輸入法開著時 key 不是英文字母，改用按鍵位置判斷 */
      const c = /^[a-zA-Z,./'[\]-]$/.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : ({ Minus: '-', Quote: "'", Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']' } as Record<string, string>)[e.code]
      if (c && !e.repeat) { e.preventDefault(); live.current(c) }
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [])
  const g = guide(w.k); let n = 0
  return <div ref={box} className="trun"><div className="row"><button className="link back" onClick={exit}><Icon n="back" />離開</button><div className="grow"><Bar v={i / items.length} label="練習進度" /></div><span>{i + 1}／{items.length}</span></div>
    <h1 className="ask">{ASK[q.mode]}</h1>
    <div className="tq">{q.mode === 'listen' && !res && !hint ? <p className="tw hid">？</p> : <p className={'tw' + (w.k.length > 6 ? ' s' : '')} lang="ja">{w.k}</p>}<p className="muted">{w.ja !== w.k && (q.mode !== 'listen' || res || hint) && <span lang="ja">{w.ja}　</span>}{w.zh}</p>
      {show && !res && <p className="tguide" aria-label="打法提示">{g.map((x, j) => { const on = got.length >= (n += x.k.length); return <span key={j} className={on ? 'ok' : ''}><b lang="ja">{x.k}</b><kbd>{x.keys}</kbd></span> })}</p>}</div>
    <div className={'tin' + (wrong ? ' no' : res ? ' ' + res : '')} lang="ja" role="status" aria-label="打出來的字">{same(w.k, got)}<u>{t.pend}</u>{!res && <i />}</div>
    {!res && <>{wrong ? <p className="terr" role="alert">{got ? why(w.k, got) : `第一個字是「${g[0].k}」，打 ${g[0].keys}。`}按刪除鍵改一下。</p> : <p className="terr muted">{quiz ? '打完按 Enter 或「確認」。' : show ? '照著亮起的鍵按。' : '想不起來可以看提示。'}</p>}
      <div className="row wrap topt"><button onClick={e => { e.currentTarget.blur(); say() }}><Icon n="play" fill />{q.mode === 'listen' ? '再聽一次' : '播放'}</button>{!quiz && q.mode !== 'guide' && !hint && <button onClick={e => { e.currentTarget.blur(); setH(true) }}>看提示</button>}<MapBtn /></div>
      <Board lit={!quiz && show ? wrong ? 'back' : st.next : undefined} tap={tap} enter={quiz ? '確認' : undefined} /></>}
    {res && <section className={'fb ' + res} role="status"><h2>{res === 'ok' ? '答對了' : '答錯了'}</h2>{res === 'no' && <p>你按的是 <kbd>{keysOf(t)}</kbd>，會出現「<span lang="ja">{same(w.k, got)}{t.pend}</span>」。{why(w.k, got + t.pend)}</p>}
      <p className="tguide">{g.map((x, j) => <span key={j}><b lang="ja">{x.k}</b><kbd>{x.keys}</kbd></span>)}</p>{res === 'ok' && t.bits.at(-1)?.keys === 'n' && <p>這次一個 n 就出現「ん」。平常詞尾打 nn 比較保險。</p>}
      <div className="row"><button onClick={e => { e.currentTarget.blur(); say() }}><Icon n="play" fill />播放</button><button className="main grow tgo" onClick={next}>{i + 1 < items.length ? '下一題' : '看結果'}</button></div></section>}</div>
}

/** 輸入法的設定步驟，預設顯示目前的裝置 */
function Setup({ u }: { u: TUnit }) {
  const devs = [...new Set(u.setup.map(x => x.dev))], a = navigator.userAgent, [d, setD] = useState(/iPhone|iPad/.test(a) ? 'iPhone' : /Windows/.test(a) ? 'Windows' : 'Mac')
  return <section><h2>先準備日文輸入法</h2><p className="muted">選單名稱可能因系統版本略有不同。</p><Seg label="裝置" value={d} set={setD} items={devs.map(x => [x, x] as [string, string])} />{u.setup.filter(x => x.dev === d).map(x => <div key={x.t}><h3>{x.t}</h3><ol className="tsteps">{x.steps.map(y => <li key={y}>{y}</li>)}</ol></div>)}</section>
}
const norm = (s: string) => s.normalize('NFKC').replace(/\s/g, '')
function realWhy(w: TWord, v: string): string {
  const n = norm(v), m = w.real![0]
  if (!n) return '還沒打字。'
  if (/[a-z]/i.test(n)) return '出現英文字母，表示還沒切換到日文輸入法，或有字母沒拼完。'
  if (/[\u3105-\u312f]/.test(n)) return '出現注音，要先切換到日文輸入法。'
  if (w.real!.some(x => norm(x) === n + '。')) return '只差最後的句號「。」，按句號鍵。'
  if (hira(n) === hira(norm(w.k)) && n !== m) return /\p{Script=Han}/u.test(m) ? `讀音打對了，還要變換成「${m}」。` : `讀音打對了，但這裡要寫成「${m}」，注意平假名和片假名。`
  const i = [...m].findIndex((c, j) => c !== n[j])
  if (i < 0) return '後面多打了字。'
  return `從「${m.slice(i, i + 3)}」開始不一樣。${/\p{Script=Han}/u.test(n) ? '可能選到別的同音字，或讀音打錯了。' : '檢查讀音有沒有打對。'}`
}
/** 用裝置的日文輸入法作答。練習時寫對就自動過關；測驗按「確認」才對答案 */
function RealRun({ items, quiz, exit, end }: { items: Item[]; quiz: boolean; exit: () => void; end: (bad: TWord[]) => void }) {
  const [i, setI] = useState(0), [v, setV] = useState(''), [res, setR] = useState<'' | 'ok' | 'no'>(''), [msg, setM] = useState(''), [hint, setH] = useState(false), [bad, setB] = useState<TWord[]>([]), comp = useRef(false), inp = useRef<HTMLInputElement>(null), nx = useRef<HTMLButtonElement>(null)
  const w = items[i].w, say = () => speak(w.ja), good = (x: string) => w.real!.some(y => norm(y) === norm(x)), show = items[i].mode === 'guide' || hint
  useEffect(() => { inp.current?.focus(); return stop }, [i]); useEffect(() => { if (res) nx.current?.focus() }, [res])
  const judge = (x: string) => { const y = good(x); setR(y ? 'ok' : 'no'); setM(''); if (quiz) typeAnswer(idOf(w), y); if (!y) setB([...bad, w]); say() }
  const look = (x: string) => { if (!quiz && !res && good(x)) judge(x) }
  const next = () => { if (i + 1 === items.length) { end(bad); return } setI(i + 1); setV(''); setR(''); setM(''); setH(false) }
  const g = <p className="tguide">{guide(w.k).map((x, j) => <span key={j}><b lang="ja">{x.k}</b><kbd>{x.keys}</kbd></span>)}</p>
  return <div className="trun"><div className="row"><button className="link back" onClick={exit}><Icon n="back" />離開</button><div className="grow"><Bar v={i / items.length} label="練習進度" /></div><span>{i + 1}／{items.length}</span></div>
    <h1 className="ask">用日文輸入法打出來</h1><div className="tq"><p className={'tw' + (w.ja.length > 6 ? ' s' : '')} lang="ja">{w.ja}</p><p className="muted">{w.k !== w.ja && <span lang="ja">{w.k}　</span>}{w.zh}</p>{show && !res && g}</div>
    <form id="ime-f" onSubmit={e => { e.preventDefault(); if (res || comp.current || !v.trim()) return; if (quiz || good(v)) judge(v); else setM(realWhy(w, v)) }}><input ref={inp} id="ime-in" className="treal" lang="ja" aria-label="用日文輸入法作答" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={v} readOnly={!!res}
      onChange={e => { setV(e.target.value); setM(''); if (!comp.current) look(e.target.value) }} onCompositionStart={() => { comp.current = true }} onCompositionEnd={e => { comp.current = false; setV(e.currentTarget.value); look(e.currentTarget.value) }} /></form>
      {/* 對照表裡有很多按鈕，放在表單外才不會誤送出 */}
      {!res && <><p className={'terr' + (msg ? '' : ' muted')} role={msg ? 'alert' : undefined}>{msg || (/[a-z]$/i.test(v) && !comp.current ? '還沒切換到日文輸入法。' : quiz ? '變換並確定後，按「確認」。' : '打讀音，變換後確定。寫對會自動過關。')}</p>
        <div className="row wrap topt"><button type="button" onClick={say}><Icon n="play" fill />播放</button>{!quiz && !show && <button type="button" onClick={() => setH(true)}>看提示</button>}<MapBtn /><button form="ime-f" className="main" disabled={!v.trim()}>確認</button></div></>}
    {res && <section className={'fb ' + res} role="status"><h2>{res === 'ok' ? '答對了' : '答錯了'}</h2>{res === 'no' && <p>{realWhy(w, v)}正確寫法是「<span lang="ja">{w.ja}</span>」。</p>}{g}<div className="row"><button onClick={say}><Icon n="play" fill />播放</button><button ref={nx} className="main grow" onClick={next}>{i + 1 < items.length ? '下一題' : '看結果'}</button></div></section>}</div>
}

export function TypeWords() {
  const s = useK(), m = useStore(), { go } = useApp(), mine = learned(m, s).length, core = units.filter(u => u.id !== 'x' && !s.tdone[u.id]).length
  const row = (id: string, zh: string, sub: string, off = false) => { const d = s.tdone[id]; return <li className="twr" key={id}><span className={'dot' + (d ? ' ok' : '')}>{d && <Icon n="check" />}</span><span className="grow"><span className="t">{zh}</span><span className="muted">{sub}{d ? `｜最佳 ${d.best}%` : ''}</span></span><button disabled={off} aria-label={zh + '：練習'} onClick={() => go('yp-' + id)}>練習</button><button disabled={off} aria-label={zh + '：測驗'} onClick={() => go('yq-' + id)}>測驗</button></li> }
  return <><button className="link back" onClick={() => go('type')}><Icon n="back" />日打學習</button><h1>教材單字練習</h1><p>用網站教材裡的單字練打字。練習一次最多 14 個字，測驗 10 題，還沒測過和打錯過的字會先出現。</p>{core > 0 && <p className="box">還有 {core} 個打字單元沒完成。遇到不會打的字，練習時可以看提示或對照表。</p>}
    <ul className="list">{row('w_mine', '我學過的單字', mine ? `${mine} 個，兩個網站學過的都算` : '學過單字後就會出現', !mine)}{row('w_all', '全部混合', `${groupOf('w_all')!.words.length} 個`)}</ul>
    {[...new Set(groups.map(g => g.cat))].map(c => <section key={c}><h2>{c}</h2><ul className="list">{groups.filter(g => g.cat === c).map(g => row(g.id, g.zh, g.words.length + ' 個'))}</ul></section>)}</>
}
export function TypePractice({ id }: { id: string }) {
  const { go } = useApp(), u = units.find(x => x.id === id) ?? groupOf(id), [round, setN] = useState(0), [done, setD] = useState(false), home = id.startsWith('w_') ? 'type-words' : 'y-' + id
  const items = useMemo(() => { const l = pickWords(u?.words ?? [], u?.words[0]?.real ? 10 : 14); return l.map((w, i): Item => ({ w, mode: i < l.length * 5 / 14 ? 'guide' : i < l.length * 10 / 14 ? 'read' : 'listen' })) }, [id, round])
  if (!items.length) return <><h1>這裡還沒有單字</h1><button onClick={() => go(home)}>返回</button></>
  if (done) return <section className="result"><h1>練習完成</h1><p>這一輪都打完了，可以用測驗確認記住多少。</p><div className="row wrap"><button className="main" onClick={() => go('yq-' + id)}>測驗</button><button onClick={() => { setN(round + 1); setD(false) }}>再練一次</button><button onClick={() => go(home)}>{id.startsWith('w_') ? '回單字列表' : '回單元說明'}</button></div></section>
  const R = 'real' in u! && u.real ? RealRun : Run
  return <R key={round} items={items} quiz={false} exit={() => go(home)} end={() => setD(true)} />
}
export function TypeQuiz({ kind }: { kind: string }) {
  const { go } = useApp(), u = units.find(x => x.id === kind), g = u ?? groupOf(kind), [round, setN] = useState(0), [bad, setB] = useState<TWord[]>()
  const items = useMemo(() => pickWords(g ? g.words : weak(kget()).map(k => all.get(k)!), 10).map((w, i): Item => ({ w, mode: i % 2 ? 'listen' : 'read' })), [kind, round])
  const home = u ? 'y-' + u.id : g ? 'type-words' : 'type'
  if (!items.length) return <><h1>{g ? '這裡還沒有單字' : '目前沒有打錯的字'}</h1><button onClick={() => go(home)}>返回</button></>
  const R = u?.real ? RealRun : Run
  if (!bad) return <R key={round} items={items} quiz exit={() => go(home)} end={b => { setB(b); const p = Math.round((items.length - b.length) / items.length * 100); if (g && p >= 80) typeFinish(kind, p) }} />
  const ok = items.length - bad.length, pass = ok / items.length >= .8, nx = u && units[units.indexOf(u) + 1]
  return <section className="result"><h1>{bad.length ? '測驗完成' : '全部答對'}</h1><p className="num">{ok}／{items.length}</p>{g && <p>{pass ? '這個單元已完成。' : '答對八成才算完成，再練一次吧。'}</p>}
    {bad.length > 0 && <><p>打錯的字，點了可以聽：</p><div className="tex mid">{bad.map(w => <button key={w.k} onClick={() => speak(w.say ?? w.ja)}><b lang="ja">{w.real ? w.ja : w.k}</b><span className="tkeys"><kbd>{keys(w.k)}</kbd></span></button>)}</div></>}
    <div className="row wrap">{pass && nx && <button className="main" onClick={() => go('y-' + nx.id)}>下一個單元</button>}<button className={pass && nx ? '' : 'main'} onClick={() => { setN(round + 1); setB(undefined) }}>再測一次</button><button onClick={() => go(home)}>結束</button></div></section>
}
