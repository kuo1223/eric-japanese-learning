import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '../style.css'
import './kotoba.css'
import mainLex from '../content/lexicon.txt?raw'
import ownLex from './lexicon.txt?raw'
import themeRaw from './themes.txt?raw'
import gramRaw from './grammar.txt?raw'
import { LISTEN, parseGrammar, parseThemes, type Pic, type Word } from './parse.ts'
import { GrammarHome, GrammarLesson, GrammarQuiz, setLessons } from './grammar.tsx'
import { KanaHome, KanaQuiz, KanaUnit } from './kana.tsx'
import { Picture } from './picture.tsx'
import { Copyright, Menu, TopBar } from '../menu.tsx'
import { empty, kAnswer, kDue, kError, kExport, kFinish, kget, kGrade, kInit, kParse, kset, kToday, useK, type KState } from './store.ts'
import { ttsToken, type Token } from '../lib/content.ts'
import { dayKey, init, setting, useStore } from '../lib/store.ts'
import { lineOf, listenClose, listenOpen, listenPause, listenPlay, listenTo, play, speak, stop, useListen, useSpeech } from '../lib/speech.ts'
import { App, Bar, Icon, lemmaToken, ListenOpts, ReadOpts, Ruby, Seg, Tokens, toRomaji, useApp, VoiceNotice, Voices, WordDock, WordPop, Zh } from '../ui.tsx'

const has = (i: string) => __PICS__.includes(i), parsed = parseThemes(mainLex, ownLex, themeRaw, has), gram = parseGrammar(gramRaw, parsed.lex, has)
if (parsed.errors.length + gram.errors.length) console.warn(parsed.errors, gram.errors)
const themes = parsed.themes.filter(t => t.ready), waiting = parsed.themes.filter(t => !t.ready); setLessons(gram.lessons)
const CATS = [...new Set(parsed.themes.map(t => t.cat))]
const words = themes.flatMap(t => t.words), byId = new Map(words.map(w => [w.id, w]))
const SOON = ['食物', '味道', '生活用品', '動物', '感受', '日常動作', '常用短句', '一年級漢字', '擬聲擬態語']
const shuffle = <T,>(a: T[]) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const tok = (w: Word) => lemmaToken(w.lemma), say = (w: Word) => speak(ttsToken(tok(w)))

const stat = (s: KState, ws: Word[]) => ws.filter(w => s.srs[w.id]).length

function Home() {
  const s = useK(), { go } = useApp(), d = kDue(s).length, t = kToday(s), last = themes.find(x => x.id === s.last && !s.done[x.id]) ?? themes.find(x => !s.done[x.id]) ?? themes[0]
  return <><div className="khero"><img src="./hero.webp" alt="木造小學與上學的孩子們" width="1200" height="800" /><div><h1>基礎單字</h1><p>看圖學日常單字</p></div></div>
    <div role="navigation" className="tlinks" aria-label="主題連結"><div><b>假名</b><p><a href="#kana">學五十音</a></p></div>{CATS.map(c => <div key={c}><b>{c}</b><p>{parsed.themes.filter(x => x.cat === c).map(x => x.ready ? <a key={x.id} href={'#theme-' + x.id} className={s.done[x.id] ? 'ok' : ''}>{x.zh}</a> : <span key={x.id}>{x.zh}（插圖準備中）</span>)}</p></div>)}<div><b>其他</b><p><a href="#grammar">基礎文法 12 課</a><a href="../index.html">日文日和</a></p></div></div>
    <div className="kstat"><div><b>{stat(s, words)}／{words.length}</b><span>學過的字</span></div><button onClick={() => go('review')}><b>{d}</b><span>待複習</span></button><div><b>{t.right}</b><span>今天答對</span></div></div>
    <button className="next" onClick={() => go('theme-' + last.id)}><span className="muted">{s.last === last.id ? '繼續上次' : '從這裡開始'}</span><strong lang="ja">{last.ja}</strong><span>{last.zh}</span></button>
    {CATS.map(c => <section key={c}><h2>{c}</h2><div className="tiles">{themes.filter(x => x.cat === c).map(x => <button className="tile" key={x.id} onClick={() => go('theme-' + x.id)}><Picture p={x.cover} /><span><strong lang="ja">{x.ja}</strong><span className="muted">{x.zh}｜{s.done[x.id] ? '已完成' : `${stat(s, x.words)}／${x.words.length}`}</span><Bar v={stat(s, x.words) / x.words.length} label={x.zh + '進度'} /></span></button>)}</div>{waiting.some(x => x.cat === c) && <p className="muted">{waiting.filter(x => x.cat === c).map(x => x.zh).join('、')}：插圖完成後就會出現。</p>}</section>)}
    <section><h2>之後可以加入</h2><ul className="soon">{SOON.map(x => <li key={x}>{x}</li>)}</ul></section></>
}

function Listen({ ws, name }: { ws: Word[]; name: string }) {
  const l = useListen(), g = useStore().settings, w = ws[l.i], n = ws.length, big = useRef<HTMLButtonElement>(null)
  useEffect(() => { scrollTo(0, 0); big.current?.focus({ preventScroll: true }); return listenClose }, [])
  if (!w) return null
  const msg = l.done ? '播放完畢' : !l.on ? '已暫停' : l.rep === 4 ? '中文' : l.rep === 5 ? '想一想，日文怎麼說？' : g.listen === 'zhja' ? '日文' : `第 ${l.rep || 1} 次，共 3 次`
  return <div className="lis"><div className="row"><button className="link back" onClick={listenClose}><Icon n="back" />結束</button><div className="grow"><Bar v={(l.i + 1) / n} label="連續聽進度" /></div><span>{l.i + 1}／{n}</span></div>
    <h1>連續聽：{name}</h1><div className="kcard"><Picture p={w.pic} /><p className="big" lang="ja" style={g.listen === 'zhja' && l.on && l.rep !== 1 ? { visibility: 'hidden' } : undefined}><Ruby m={w.lemma.markup} off={!g.ruby} /></p>{(g.zh || g.listen !== 'ja') && <p>{w.lemma.zh}</p>}<p className="muted">{msg}</p></div>
    {l.note && <p className="box" role="status">{l.note}</p>}
    <button ref={big} className="main wide lbig" onClick={() => l.on ? listenPause() : void listenPlay()}><Icon n={l.on ? 'pause' : 'play'} fill={!l.on} />{l.on ? '暫停' : l.done ? '再聽一次' : '繼續'}</button>
    <div className="duo"><button className="lnav" disabled={!l.i} onClick={() => listenTo(l.i - 1)}>上一個</button><button className="lnav" disabled={l.i === n - 1} onClick={() => listenTo(l.i + 1)}>下一個</button></div>
    <ListenOpts /><p className="muted">{l.awake ? '播放時螢幕會保持開啟。' : '這台裝置無法自動保持螢幕開啟，請先把自動鎖定時間調長。'}用手機聽時，鎖屏或切到其他 App 會暫停。</p></div>
}

function ThemePage({ id }: { id: string }) {
  const s = useK(), g = useStore().settings, { go, open, sel, toast } = useApp(), t = themes.find(x => x.id === id), lid = useListen().id
  useEffect(() => { if (t) kset({ last: id }) }, [id])
  if (!t) return <><h1>找不到這個主題</h1><button onClick={() => go('home')}>回首頁</button></>
  if (lid === id) return <Listen ws={t.words} name={t.zh} />
  const nx = themes[themes.indexOf(t) + 1]
  return <><button className="link back" onClick={() => go('home')}><Icon n="back" />全部主題</button><h1 lang="ja">{t.ja}</h1><p className="muted">{t.zh}｜{t.words.length} 個字</p><p className="box">{t.tip}</p>
    <div className="row wrap"><button className="main" onClick={() => go(`learn-${t.id}-0`)}>一張一張學</button><button onClick={() => go('quiz-' + t.id)}>練習</button>{LISTEN.has(t.id) && <button onClick={() => listenOpen(t.id, t.words.map(w => ({ ja: ttsToken(tok(w)), zh: w.lemma.zh })))}><Icon n="ear" />連續聽</button>}</div><ReadOpts />
    <div className="wg">{t.words.map(w => <button key={w.id} data-word className={'wc' + (sel?.lemma === w.lemma ? ' sel' : '')} onClick={e => open(tok(w), e.currentTarget)}><Picture p={w.pic} /><span className="ja t"><Ruby m={w.lemma.markup} off={!g.ruby} /></span>{g.romaji && <small>{toRomaji(w.lemma.kana)}</small>}{g.zh && <small>{w.lemma.zh}</small>}</button>)}</div>
    <div className="row wrap end"><button className={s.done[t.id] ? '' : 'main'} onClick={() => { kFinish(t.id, t.words.map(w => w.id)); toast('完成，明天開始安排複習') }}>{s.done[t.id] ? '再次完成' : '完成這個主題'}</button>{nx && <button onClick={() => go('theme-' + nx.id)}>下一個主題</button>}</div></>
}

function WordFace({ w }: { w: Word }) {
  const sp = useSpeech(), g = useStore().settings
  return <><p className="big" lang="ja"><Ruby m={w.lemma.markup} off={!g.ruby} /></p><p className="muted"><span lang="ja">{w.lemma.kana}</span>　{toRomaji(w.lemma.kana)}</p><div className="row" style={{ justifyContent: 'center' }}><button className="main" onClick={() => say(w)}><Icon n="play" fill />聽發音</button></div>
    <Zh text={w.lemma.zh} />{w.lemma.note && <p className="box">{w.lemma.note}</p>}
    <div className="ex"><button className="ic" aria-label="播放例句" onClick={() => play([lineOf('k' + w.id, w.tokens)])}><Icon n="play" fill /></button><div><Tokens tokens={w.tokens} ruby={g.ruby} romaji={g.romaji} active={sp.key === 'k' + w.id ? sp.tok : -1} /><Zh text={w.zh} /></div></div></>
}
function Learn({ id, n }: { id: string; n: number }) {
  const t = themes.find(x => x.id === id), { go } = useApp(), w = t?.words[n]
  useEffect(() => { if (w) say(w) }, [w])
  if (!t || !w) return <ThemePage id={id} />
  const last = n === t.words.length - 1
  return <><div className="row"><button className="link back" onClick={() => go('theme-' + id)}><Icon n="back" />{t.zh}</button><div className="grow"><Bar v={(n + 1) / t.words.length} label="進度" /></div><span>{n + 1}／{t.words.length}</span></div>
    <div className="kcard"><Picture p={w.pic} /><WordFace w={w} /></div>
    <div className="duo"><button disabled={!n} onClick={() => go(`learn-${id}-${n - 1}`)}>上一張</button><button className="main" onClick={() => go(last ? 'quiz-' + id : `learn-${id}-${n + 1}`)}>{last ? '開始練習' : '下一張'}</button></div></>
}

/* 練習 */
interface Q { kind: 'listen' | 'look'; w: Word; ops: Word[]; pic: Pic }
const same = (a: Word, b: Word) => a.picKey.split(':').pop() === b.picKey.split(':').pop() && a.pic.times === b.pic.times || a.lemma.kana === b.lemma.kana
const alt = (w: Word): Pic => w.picKey.startsWith('02-') && Math.random() < .5 ? { img: w.picKey.replace('02-', '02b-') } : w.pic
function questions(pool: Word[], n: number): Q[] {
  return shuffle(pool).slice(0, n).map((w, i) => { const o: Word[] = []; for (const x of shuffle(words.filter(x => x.theme === w.theme))) if (o.length < 3 && x.id !== w.id && !same(x, w) && !o.some(y => same(x, y))) o.push(x); return { kind: i % 2 ? 'look' : 'listen', w, ops: shuffle([w, ...o]), pic: alt(w) } })
}
function Quiz({ kind }: { kind: string }) {
  const { go } = useApp(), [round, setR] = useState(0), t = themes.find(x => x.id === kind), mode = kind === 'match' ? 'match' : 'q'
  const pool = t ? t.words : kind === 'wrong' ? words.filter(w => (kget().srs[w.id]?.wrong ?? 0) > 0) : words
  const qs = useMemo(() => questions(pool, 10).map(q => kind === 'listen' || kind === 'look' ? { ...q, kind: kind as Q['kind'] } : q), [kind, round])
  const [i, setI] = useState(0), [ans, setA] = useState(''), [ok, setOk] = useState(0), q = qs[i], g = useStore().settings, nx = useRef<HTMLButtonElement>(null), back = t ? 'theme-' + t.id : 'practice'
  useEffect(() => { if (mode === 'q' && q?.kind === 'listen') say(q.w) }, [q]); useEffect(() => { if (ans) nx.current?.focus({ preventScroll: false }) }, [ans])
  const again = () => { setI(0); setA(''); setOk(0); setR(round + 1) }
  if (mode === 'match') return <Match />
  if (!qs.length) return <><h1>目前沒有答錯的字</h1><button onClick={() => go('practice')}>回練習</button></>
  if (!q) return <section className="result"><h1>{ok === qs.length ? '全部答對' : '練習完成'}</h1><p className="num">{ok}／{qs.length}</p>{ok < qs.length && <p>答錯的字已排入複習。</p>}<div className="row wrap"><button className="main" onClick={again}>再練一次</button>{t && <button onClick={() => { kFinish(t.id, t.words.map(w => w.id)); go('home') }}>完成這個主題</button>}<button onClick={() => go(back)}>結束</button></div></section>
  const pick = (w: Word) => { if (ans) return; const y = w.id === q.w.id; setA(w.id); if (y) setOk(ok + 1); kAnswer(q.w.id, y); say(q.w) }
  return <><div className="row"><button className="link back" onClick={() => go(back)}><Icon n="back" />離開</button><div className="grow"><Bar v={i / qs.length} label="練習進度" /></div><span>{i + 1}／{qs.length}</span></div>
    <h1 className="ask">{q.kind === 'listen' ? '聽到的是哪張圖？' : '這張圖是哪個字？'}</h1>
    {q.kind === 'listen' ? <div className="row"><button className="main" onClick={() => say(q.w)}><Icon n="play" fill />再聽一次</button></div> : <div className="kq"><Picture p={q.pic} /></div>}
    <div className="kops" key={i}>{q.ops.map((o, k) => <button key={o.id} disabled={!!ans} aria-label={q.kind === 'listen' ? (ans ? o.lemma.zh : `第 ${k + 1} 張圖`) : undefined} className={ans ? o.id === q.w.id ? 'ok' : o.id === ans ? 'no' : '' : ''} onClick={() => pick(o)}>{q.kind === 'listen' ? <Picture p={o.id === q.w.id ? q.pic : o.pic} /> : <Ruby m={o.lemma.markup} off={!g.ruby} />}</button>)}</div>
    {ans && <section className={'fb ' + (ans === q.w.id ? 'ok' : 'no')} role="status"><h2>{ans === q.w.id ? '答對了' : '答錯了'}</h2><p className="q"><Ruby m={q.w.lemma.markup} /></p><p>{toRomaji(q.w.lemma.kana)}｜{q.w.lemma.zh}</p>{ans !== q.w.id && <p>你選的是：<span lang="ja">{byId.get(ans)!.lemma.surface}</span>（{byId.get(ans)!.lemma.zh}）</p>}<div className="row"><button onClick={() => say(q.w)}><Icon n="play" fill />播放</button><button ref={nx} className="main grow" onClick={() => { setI(i + 1); setA('') }}>{i + 1 < qs.length ? '下一題' : '看結果'}</button></div></section>}</>
}
function Match() {
  const { go } = useApp(), [r, setR] = useState(0), g = useStore().settings, [L, W] = useMemo(() => { const o: Word[] = []; for (const w of shuffle(words)) if (o.length < 5 && !o.some(x => same(x, w))) o.push(w); return [o, shuffle(o)] }, [r])
  const [a, setA] = useState(''), [b, setB] = useState(''), [gone, setG] = useState<string[]>([]), [bad, setBad] = useState<string[]>([]), [miss, setM] = useState(0)
  const go2 = (x: string, y: string) => { if (!x || !y) return; if (x === y) { kAnswer(x, true); say(byId.get(x)!); setG([...gone, x]); setA(''); setB('') } else { kAnswer(x, false); setM(miss + 1); setBad([x, y]); setA(''); setB(''); setTimeout(() => setBad([]), 700) } }
  if (gone.length === L.length) return <section className="result"><h1>配對完成</h1><p>{miss ? `配錯 ${miss} 次，相關的字已排入複習。` : '一次都沒有配錯。'}</p><div className="row wrap"><button className="main" onClick={() => { setG([]); setM(0); setR(r + 1) }}>再玩一次</button><button onClick={() => go('practice')}>結束</button></div></section>
  const c = (id: string, p: string, k: number) => (gone.includes(id) ? 'gone' : p === id ? 'pick' : bad[k] === id ? 'bad' : '')
  return <><button className="link back" onClick={() => go('practice')}><Icon n="back" />離開</button><h1 className="ask">把圖和字配成一對</h1><div className="match"><div>{L.map((w, i) => <button key={w.id} aria-label={`第 ${i + 1} 張圖`} aria-pressed={a === w.id} className={c(w.id, a, 0)} onClick={() => { setA(w.id); go2(w.id, b) }}><Picture p={w.pic} /></button>)}</div><div>{W.map(w => <button key={w.id} aria-pressed={b === w.id} className={c(w.id, b, 1)} onClick={() => { setB(w.id); say(w); go2(a, w.id) }}><Ruby m={w.lemma.markup} off={!g.ruby} /></button>)}</div></div></>
}
function Practice() {
  const s = useK(), { go } = useApp(), d = kDue(s).length, wr = words.filter(w => (s.srs[w.id]?.wrong ?? 0) > 0).length
  return <><h1>練習</h1><button className="next" onClick={() => go('quiz-all')}><span className="muted">綜合練習</span><strong>10 題混合主題</strong><span>聽音選圖、看圖選字</span></button><section className="duo"><button className="card" disabled={!d} onClick={() => go('review')}><b className="num">{d}</b><span>待複習</span></button><button className="card" disabled={!wr} onClick={() => go('quiz-wrong')}><b className="num">{wr}</b><span>答錯過的字</span></button></section>
    <section><h2>選擇題型</h2><ul className="list">{[['listen', '聽音選圖', '聽發音，選出正確的圖'], ['look', '看圖選字', '看圖，選出正確的日文'], ['match', '圖字配對', '把 5 組圖和字配起來']].map(([k, n, x]) => <li className="les" key={k}><button className="grow" onClick={() => go('quiz-' + k)}><span><span className="t">{n}</span><span className="muted">{x}</span></span></button></li>)}</ul></section>
    <section><h2>依主題練習</h2>{CATS.map(c => <div key={c}><h3>{c}</h3><div className="row wrap">{themes.filter(t => t.cat === c).map(t => <button key={t.id} onClick={() => go('quiz-' + t.id)}>{t.zh}</button>)}</div></div>)}</section></>
}
function Review() {
  const { go } = useApp(), s = useK(), [list] = useState(() => kDue(kget()).map(k => byId.get(k)).filter((w): w is Word => !!w).slice(0, 20)), [i, setI] = useState(0), [f, setF] = useState(false), [ok, setOk] = useState(0), w = list[i]
  if (!w) return <section className="result"><h1>{list.length ? '複習完成' : '目前沒有要複習的字'}</h1><p>{list.length ? `${list.length} 張中記得 ${ok} 張。` : '完成主題或答錯題目後，會自動排進這裡。'}</p><div className="row wrap">{list.length > 0 && kDue(s).length > 0 && <button className="main" onClick={() => go('review-2')}>繼續複習</button>}<button onClick={() => go('home')}>回首頁</button></div></section>
  const mark = (y: boolean) => { kGrade(w.id, y); if (y) setOk(ok + 1); setF(false); setI(i + 1) }
  return <><div className="row"><button className="link back" onClick={() => go('home')}><Icon n="back" />離開</button><div className="grow"><Bar v={i / list.length} label="複習進度" /></div><span>{i + 1}／{list.length}</span></div>
    <div className="kcard"><Picture p={w.pic} />{f ? <WordFace w={w} /> : <p className="muted">先看圖說出日文，再看答案</p>}</div>{f ? <div className="duo"><button onClick={() => mark(false)}>不記得</button><button className="main" onClick={() => mark(true)}>記得</button></div> : <button className="main wide" style={{ marginTop: 12 }} onClick={() => { setF(true); say(w) }}>看答案</button>}</>
}
function Config() {
  const g = useStore().settings, { toast } = useApp(), [txt, setT] = useState(''), [pend, setP] = useState<KState | null>(null), [err, setE] = useState(''), [wipe, setW] = useState(false), file = useRef<HTMLInputElement>(null)
  const read = (t: string) => { try { setP(kParse(t)); setE('') } catch (e) { setP(null); setE((e as Error).message) } }
  const swap = (n: KState, m: string) => { const o = kget(); kset(n); setP(null); setT(''); setW(false); toast(m, () => kset(o)) }
  const out = async () => { const f = new File([kExport()], `基礎單字備份-${dayKey()}.json`, { type: 'application/json' }); try { if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return } } catch (e) { if ((e as Error).name === 'AbortError') return } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); toast('已送出備份檔下載') }
  return <><h1>設定</h1><a className="btn" href="../index.html"><Icon n="back" />回到日文日和</a><p className="muted">語音、字級和顯示方式與日文日和共用；學習進度分開儲存。</p>
    <section id="voice-sec"><h2>語音</h2><label htmlFor="voice">日文聲線</label><Voices /><h3>播放速度</h3><Seg label="播放速度" value={g.rate} set={v => setting({ rate: v })} items={[[.5, '0.5×'], [.75, '0.75×'], [1, '1.0×']]} /><button onClick={() => speak('おはようございます。')}><Icon n="play" fill />試聽</button></section>
    <section><h2>連續聽</h2><ListenOpts /><p className="muted">不看畫面時用。目前開放「基礎單字」的數字、大數字、生活數字，播放速度沿用上面的設定。</p></section>
    <section><h2>顯示</h2><ReadOpts /><h3>點字時的解說</h3><Seg label="點字時的解說" value={g.panel} set={v => setting({ panel: v })} items={[['pop', '單字旁小視窗'], ['dock', '下方固定視窗']]} /><h3>日文字級</h3><Seg label="日文字級" value={g.size} set={v => setting({ size: v })} items={[[.88, '小'], [1, '中'], [1.18, '大'], [1.36, '特大']]} /></section>
    <section><h2>備份與還原</h2><p>這裡備份五十音、基礎單字和基礎文法的進度，和日文日和的備份分開。</p><div className="row wrap"><button className="main" onClick={out}>匯出 JSON 備份</button><button onClick={() => file.current?.click()}>選擇備份檔</button></div><input ref={file} id="k-file" type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(await f.text()) }} /><label>或貼上備份內容<textarea id="k-paste" rows={3} value={txt} onChange={e => setT(e.target.value)} /></label>{txt.trim() && <button onClick={() => read(txt)}>讀取貼上的內容</button>}{err && <p className="err" role="alert">{err}</p>}{pend && <div className="box"><p>備份內有 {Object.keys(pend.srs).length} 個學過的字。還原會取代目前進度。</p><div className="row"><button className="main" onClick={() => swap(pend, '已還原備份')}>還原並取代</button><button onClick={() => setP(null)}>取消</button></div></div>}</section>
    <section><h2>清除進度</h2>{wipe ? <div className="box"><p>清除五十音、基礎單字和基礎文法的進度，不影響日文日和。</p><div className="row"><button className="danger" onClick={() => swap(empty(), '已清除進度')}>確定清除</button><button onClick={() => setW(false)}>取消</button></div></div> : <button onClick={() => setW(true)}>清除子站的學習進度</button>}</section></>
}

const NAV = [['kana', '五十音', 'kana'], ['home', '基礎單字', 'kids'], ['grammar', '基礎文法', 'course'], ['practice', '練習', 'practice'], ['review', '複習', 'words'], ['config', '設定', 'settings']] as const
const read = () => location.hash.slice(1) || 'home'
function Main() {
  const g = useStore().settings; useK()
  const [r, setR] = useState(read), [w, setW] = useState<{ t: Token; el?: HTMLElement }>(), [msg, setMsg] = useState<{ m: string; undo?: () => void }>(), tm = useRef(0)
  const go = useCallback((h: string) => { stop(); setW(undefined); location.hash = h; setR(h) }, []), open = useCallback((t: Token, el?: HTMLElement) => { speak(ttsToken(t)); setW({ t, el }) }, [])
  const toast = useCallback((m: string, undo?: () => void) => { clearTimeout(tm.current); setMsg({ m, undo }); tm.current = window.setTimeout(() => setMsg(undefined), undo ? 7000 : 2500) }, [])
  useEffect(() => { const f = () => { stop(); setW(undefined); setR(read()) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { scrollTo(0, 0) }, [r])
  useEffect(() => { const d = document.documentElement; if (g.theme === 'auto') delete d.dataset.mode; else d.dataset.mode = g.theme; d.style.setProperty('--ja', String(g.size)) }, [g.theme, g.size])
  const dock = g.panel === 'dock' && /^(theme|learn|g)-/.test(r); useEffect(() => { document.documentElement.classList.toggle('docked', dock) }, [dock])
  const here = w && words.find(x => x.lemma === w.t.lemma), detail = here && !r.startsWith('learn-') ? () => go(`learn-${here.theme}-${themes.find(t => t.id === here.theme)!.words.indexOf(here)}`) : undefined
  const m = r.match(/^learn-(\w+)-(\d+)$/), tab = /^kq?-/.test(r) ? 'kana' : r.startsWith('g') ? 'grammar' : r.startsWith('quiz') ? 'practice' : r.startsWith('review') ? 'review' : NAV.some(n => n[0] === r) ? r : 'home'
  let page: ReactNode = <Home />
  if (m) page = <Learn key={r} id={m[1]} n={+m[2]} />; else if (r.startsWith('theme-')) page = <ThemePage key={r} id={r.slice(6)} />; else if (r.startsWith('quiz-')) page = <Quiz key={r} kind={r.slice(5)} />; else if (r.startsWith('review')) page = <Review key={r} />; else if (r === 'grammar') page = <GrammarHome />; else if (r.startsWith('g-')) page = <GrammarLesson key={r} id={r.slice(2)} />; else if (r.startsWith('gq-')) page = <GrammarQuiz key={r} id={r.slice(3)} />; else if (r === 'kana') page = <KanaHome />; else if (r.startsWith('k-')) page = <KanaUnit key={r} id={r.slice(2)} />; else if (r.startsWith('kq-')) page = <KanaQuiz key={r} kind={r.slice(3)} />; else if (r === 'practice') page = <Practice />; else if (r === 'config') page = <Config />
  return <App.Provider value={{ open, go, toast, sel: w?.t }}>
    <nav className="side" aria-label="全站選單"><Menu site="kotoba" route={r} /></nav><TopBar site="kotoba" route={r} title={tab === 'kana' ? '學五十音' : tab === 'grammar' ? '基礎文法' : '基礎單字'} />
    <nav className="bot" aria-label="主選單">{NAV.map(([h, n, i]) => <button key={h} aria-current={tab === h ? 'page' : undefined} onClick={() => go(h)}><Icon n={i} />{n}</button>)}</nav>
    <main>{kError && <p className="err" role="alert">{kError}</p>}{page}<Copyright /></main>
    {dock && <WordDock t={w?.t} detail={detail} />}{w?.el && !dock && <WordPop t={w.t} el={w.el} detail={detail} close={() => setW(undefined)} />}
    <VoiceNotice settings={() => { go('config'); setTimeout(() => document.getElementById('voice-sec')?.scrollIntoView(), 80) }} />
    {msg && <div className="toast" role="status">{msg.m}{msg.undo && <button onClick={() => { msg.undo!(); setMsg(undefined) }}>復原</button>}</div>}
  </App.Provider>
}
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {})
Promise.all([init(), kInit()]).then(() => createRoot(document.getElementById('root')!).render(<StrictMode><Main /></StrictMode>))
