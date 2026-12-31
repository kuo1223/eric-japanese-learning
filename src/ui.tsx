import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { parts, forms, POS, isVerb, type Lemma } from './lib/japanese.ts'
import type { Sentence, Token } from './lib/content.ts'
import { C } from './lib/data.ts'
import { addSrs, dropSrs, set, setting, useStore } from './lib/store.ts'
import { split, type LItem } from './lib/listen.ts'
import { expand, lineOf, listenClose, listenOpen, listenPause, listenPlay, listenTo, tryChime, tryZh, minimize, play, retry, speak, stop, stopLoop, useListen, useSpeech, useVoices, type Line } from './lib/speech.ts'
import { PUNCT, sayToken, ttsToken } from './lib/content.ts'
import { HardBtn, HardWord } from './hard.tsx'
import { SegBtn } from './seg.tsx'

export const Ruby = ({ m, off }: { m: string; off?: boolean }) => <span lang="ja">{parts(m).map((p, i) => p.ruby && !off ? <ruby key={i}>{p.text}<rt>{p.ruby}</rt></ruby> : p.text)}</span>

const ICON: Record<string, string> = {
  loop: 'M4 12V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 12v3a3 3 0 0 1-3 3H5M8 21l-3-3 3-3',
  chart: 'M4 20h16M7 20v-6M12 20V9M17 20V4', kids: 'M3 11 12 5l9 6M5 10v10h14V10M10 20v-5h4v5M12 5V2h4v2h-4', keys: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M18 10h.01M7 14h10', erase: 'M9 5h12v14H9l-6-7zM12 9l6 6M18 9l-6 6', kana: 'M5 7h13M11 4c-.5 5-.5 9 .5 14M16 10c-2 6-6 9-9 8-3-2 2-7 7-7 5 0 7 5 1 8', phrase: 'M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5', menu: 'M4 7h16M4 12h16M4 17h16', home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', course: 'M4 5h7a2 2 0 0 1 1 2v13a2 2 0 0 0-2-1H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-1h6z', practice: 'M5 4h10l4 4v12H5zM9 13l2 2 4-5', words: 'M4 6h16v13H4zM8 10h8M8 14h5M7 3h10',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', play: 'M8 5l11 7-11 7z', ear: 'M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H4zM17 14h3v6h-3z', pause: 'M8 5v14M16 5v14', plus: 'M12 5v14M5 12h14', star: 'M12 4l2.5 5.2 5.5.7-4 3.9 1 5.7-5-2.8-5 2.8 1-5.7-4-3.9 5.5-.7z', close: 'M6 6l12 12M18 6 6 18', back: 'M14 5l-7 7 7 7', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', check: 'M5 12l5 5 9-11', mute: 'M4 10v4h3l5 4V6L7 10zM16 10l5 5M21 10l-5 5',
}
export const Icon = ({ n, fill }: { n: string; fill?: boolean }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={ICON[n]} /></svg>

/* 全域操作：開啟單字、導覽、提示 */
interface Ctx { open: (t: Token, el?: HTMLElement) => void; go: (h: string) => void; toast: (m: string, undo?: () => void) => void; sel?: Token; /** 在「今天的 10 分鐘」裡：完成目前這一步 */ flow?: () => void }
export const App = createContext<Ctx>(null!)
export const useApp = () => useContext(App)
export const lemmaToken = (l: Lemma): Token => ({ markup: l.markup, surface: l.surface, kana: l.kana, lemma: l })

/** 可逐詞點擊的日文句子 */
export function Tokens({ tokens, ruby = true, romaji, active = -1 }: { tokens: Token[]; ruby?: boolean; romaji?: boolean; active?: number }) {
  const { open, sel } = useApp()
  const one = (t: Token, i: number) => t.lemma
    ? <button key={i} className={'tk' + (active === i ? ' now' : '') + (sel === t ? ' sel' : '')} data-word onClick={e => open(t, e.currentTarget)}><Ruby m={t.markup} off={!ruby} />{romaji && <small>{toRomaji(sayToken(t))}</small>}</button>
    : <span key={i} className="pn">{t.surface}</span>
  /* 標點和前一個詞綁在一起，避免出現在行首 */
  return <span className="toks" lang="ja">{tokens.map((t, i) => PUNCT.test(t.surface) && i ? null : tokens[i + 1] && PUNCT.test(tokens[i + 1].surface) ? <span className="grp" key={i}>{one(t, i)}{one(tokens[i + 1], i + 1)}</span> : one(t, i))}</span>
}

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const r = useRef<HTMLDivElement>(null)
  useEffect(() => { const prev = document.activeElement as HTMLElement | null; r.current?.focus({ preventScroll: true }); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); prev?.focus?.({ preventScroll: true }) } }, [])
  return <aside className="sheet" role="dialog" aria-label={title} tabIndex={-1} ref={r}>{children}</aside>
}

export function WordSheet({ t, close }: { t: Token; close: () => void }) {
  const s = useStore(), { toast } = useApp(), l = t.lemma!, key = 'w:' + l.id, custom = l.id.startsWith('custom:')
  const [k, setK] = useState(''), fs = forms(l), ex = C.examples.get(l.id)?.slice(0, 3) ?? [], sp = useSpeech()
  useEffect(() => { setK('') }, [t])
  const ks = [...new Set([...l.surface].filter(c => C.kanji.has(c)))]
  const seg = parts(l.markup), use = (c: string) => { const p = seg.find(p => p.text.includes(c)); return p?.ruby ? (p.text.length > 1 ? `「${p.text}」整組唸「${p.ruby}」，是特別讀法` : `在這個詞裡唸「${p.ruby}」`) : '' }
  const kinfo = k ? C.kanji.get(k) : undefined
  const same = k ? [...C.lex.values()].filter(x => x.id !== l.id && x.surface.includes(k)).slice(0, 5) : []
  const fav = !!s.fav[l.id], inSrs = !!s.srs[key]
  return <Sheet title={t.surface + ' 的解說'} close={close}>
    <div className="sh-top"><div><div className="sh-w"><Ruby m={t.markup} /></div><div className="muted"><span lang="ja">{t.kana}</span>　{toRomaji(sayToken(t))}</div></div>
      <div className="row"><button className="ic main" aria-label="播放發音" onClick={() => speak(ttsToken(t))}><Icon n="play" fill /></button><button className="ic" aria-label="關閉解說" onClick={close}><Icon n="close" /></button></div></div>
    <p className="sh-zh">{t.gloss ?? l.zh}</p>
    <p><span className="tag">{POS[l.pos] ?? l.pos}</span>{t.form && <>　這裡是<b>{t.form.name}</b></>}</p>
    {l.surface !== t.surface && <p>原形：<Ruby m={l.markup} />（<span lang="ja">{l.kana}</span>）</p>}
    {l.note && <p>{l.note}</p>}
    <div className="row wrap"><button aria-pressed={fav} className={fav ? 'on' : ''} onClick={() => { const f = { ...s.fav }; if (fav) delete f[l.id]; else f[l.id] = Date.now(); set({ fav: f }) }}><Icon n="star" fill={fav} />{fav ? '已收藏' : '收藏'}</button>
      {!custom && C.lex.has(l.id) && <button className={inSrs ? 'on' : ''} onClick={() => { if (inSrs) { const o = s.srs[key]; dropSrs(key); toast('已移出複習', () => set({ srs: { ...s.srs, [key]: o } })) } else { addSrs([key]); toast('已加入複習') } }}>{inSrs ? '已在複習' : '加入複習'}</button>}<HardWord t={t} /></div>
    {ks.length > 0 && <><h3>漢字</h3><div className="row wrap">{ks.map(c => <button key={c} className={'kj' + (k === c ? ' on' : '')} lang="ja" aria-expanded={k === c} onClick={() => setK(k === c ? '' : c)}>{c}</button>)}</div>
      {kinfo && <div className="box"><b>{kinfo.zh}</b>{kinfo.note && <>　台灣字形：{kinfo.note}</>}<br />{use(k)}{same.length > 0 && <p>同字詞彙：{same.map((x, i) => <span key={x.id}>{i > 0 && '、'}<Ruby m={x.markup} />（{x.zh.split(/[、；]/)[0]}）</span>)}</p>}</div>}</>}
    {ex.length > 0 && <><h3>例句</h3>{ex.map(e => <div className="ex" key={e.id}><button className="ic" aria-label={'播放例句：' + e.text} onClick={() => play([lineOf('ex' + e.id, e.tokens)])}><Icon n="play" fill /></button><div><Tokens tokens={e.tokens} ruby={s.settings.ruby} active={sp.key === 'ex' + e.id ? sp.tok : -1} /><Zh text={e.zh}><LoopBtn line={lineOf('ex' + e.id, e.tokens)} /></Zh></div></div>)}</>}
    {fs.length > 0 && <details open={isVerb(l.pos) && !!t.form}><summary>{isVerb(l.pos) ? '動詞變化' : '詞形變化'}</summary><table className="forms"><tbody>{fs.map(f => <tr key={f.name} className={f.surface === t.surface ? 'hit' : ''}><th scope="row">{f.name}</th><td><Ruby m={f.markup} /></td><td><button className="ic" aria-label={`播放${f.name}：${f.surface}`} onClick={() => speak(ttsToken({ markup: f.markup, surface: f.surface, kana: f.kana, lemma: l, form: f }))}><Icon n="play" fill /></button></td></tr>)}</tbody></table></details>}
  </Sheet>
}

/** 重複唸同一句，每次之間停 3 秒；再按一次停止。長句旁邊會多一個「分段練習」 */
export function LoopBtn({ line, label = '單句循環' }: { line: Line; label?: string }) {
  const sp = useSpeech(), on = sp.loop && sp.key === line.key
  useEffect(() => () => stopLoop(line.key), [line.key])
  return <><button className="loopb" aria-pressed={on} onClick={() => on ? stop() : void play([line], { loop: true })}><Icon n="loop" />{label}</button><SegBtn tokens={line.tokens} /></>
}

export function PlayBar({ sentences }: { sentences: { key: string; tokens: Token[] }[] }) {
  const sp = useSpeech(), [words, setW] = useState(false), [shadow, setS] = useState(false), at = useRef(0)
  const i = sentences.findIndex(x => x.key === sp.key); if (i >= 0) at.current = i
  const mine = sp.playing && i >= 0, n = sentences.length, loop = mine && sp.loop
  const start = (from: number) => play(sentences.slice(from).map(x => lineOf(x.key, x.tokens)), { words, shadow, done: () => { at.current = 0 } })
  const one = (n: number, lp = loop) => { at.current = n; void play([lineOf(sentences[n].key, sentences[n].tokens)], { words, shadow, loop: lp }) }
  return <div className="bar">
    {loop ? <p role="status">第 {at.current + 1} 句循環中{sp.waiting && '，換你跟著唸'}</p> : sp.waiting && <p role="status">換你跟著唸</p>}
    <div className="row"><button className="main grow" onClick={() => mine ? stop() : start(at.current)}><Icon n={mine ? 'pause' : 'play'} fill={!mine} />{mine ? '暫停' : at.current ? '繼續播放' : '播放全文'}</button>
      <button className="ic" aria-label="上一句" onClick={() => one(Math.max(0, at.current - 1))}><Icon n="up" /></button><button className="ic" aria-label="下一句" onClick={() => one(Math.min(n - 1, at.current + 1))}><Icon n="down" /></button>
      <Rate /></div>
    <div className="row opts"><button aria-pressed={words} onClick={() => { stop(); setW(!words) }}>逐字</button><button aria-pressed={shadow} onClick={() => { stop(); setS(!shadow) }}>跟讀停頓</button><button aria-pressed={loop} onClick={() => loop ? stop() : one(at.current, true)}>單句循環</button><SegBtn key={sentences[at.current]?.key} tokens={sentences[at.current]?.tokens} min={2} cls="" /></div>
  </div>
}
export const Rate = () => { const r = useStore().settings.rate, a = [.5, .75, 1]; return <button aria-label={`播放速度 ${r}，按下切換`} onClick={() => setting({ rate: a[(a.indexOf(r) + 1) % 3] })}>{r === 1 ? '1.0' : r}×</button> }
export const Voices = () => { const s = useStore(), v = useVoices(); return v.length ? <select id="voice" value={s.settings.voice} onChange={e => { setting({ voice: e.target.value }); speak('こんにちは。今日はいい天気です。') }}><option value="">自動選擇</option>{v.map(x => <option key={x.voiceURI} value={x.voiceURI}>{x.name}</option>)}</select> : <p className="muted">目前沒有偵測到日文聲線。iPhone 請到「設定 → 輔助使用 → 朗讀內容 → 聲音 → 日文」下載。</p> }

export const Seg = <T extends string | number>({ value, set, items, label }: { value: T; set: (v: T) => void; items: [T, string][]; label: string }) => <div className="seg" role="group" aria-label={label}>{items.map(([v, n]) => <button key={v} aria-pressed={v === value} onClick={() => set(v)}>{n}</button>)}</div>
/** 連續聽的設定，設定頁和播放畫面共用；more 是只放在設定頁的項目 */
export function ListenOpts({ more }: { more?: boolean }) {
  const s = useStore().settings
  return <><Seg label="連續聽的內容" value={s.listen} set={v => setting({ listen: v })} items={[['ja', '日文三次'], ['jazh', '日文三次＋中文'], ['zhja', '中文→日文']]} />{s.listen === 'zhja' && <p className="muted">先唸一次中文，停三秒讓你想，再唸一次日文。</p>}<Seg label="播完之後" value={s.listenLoop ? 1 : 0} set={v => setting({ listenLoop: !!v })} items={[[1, '播完重播'], [0, '播完停止']]} />{more && <><h3>中文音量</h3><Seg label="中文音量" value={s.zhVol} set={v => { setting({ zhVol: v }); tryZh() }} items={[[1, '原音'], [.6, '小一點'], [.35, '更小']]} /><p className="muted">日文已經是最大音量。把中文調小，再用手機音量鍵整體調大，兩種聲音就會比較接近。</p><h3>提示音</h3><Seg label="提示音" value={s.chime ? 1 : 0} set={v => { setting({ chime: !!v }); if (v) tryChime() }} items={[[1, '開'], [0, '關']]} /><p className="muted">每個新的字唸日文前，先輕輕響一聲，讓你準備聽。</p></>}</>
}
/** 開始連續聽。內容太長會自動分成幾段，每段一輪在 4 分鐘內 */
export function ListenBtns({ id, items, label = '連續聽' }: { id: string; items: LItem[]; label?: string }) {
  const a = split(items); return <>{a.map((x, i) => <button key={i} onClick={() => listenOpen(`${id}/${i}`, x)}><Icon n="ear" />{label}{a.length > 1 && ` ${i + 1}`}</button>)}</>
}
/** 連續聽開始後，用播放畫面取代原本的內容 */
/** whole：不分段，一次播完整份清單 */
export function ListenView({ id, name, items, pic, whole, children }: { id: string; name: string; items: LItem[]; pic?: (i: number) => ReactNode; whole?: boolean; children: ReactNode }) {
  const [own, part] = useListen().id.split('/'); if (own !== id) return <>{children}</>
  const a = whole ? [items] : split(items), p = +part, x = a[p]; return x ? <Listen items={x} name={name + (a.length > 1 ? ` ${p + 1}` : '')} pic={pic && (i => pic(a.slice(0, p).flat().length + i))} /> : <>{children}</>
}
/** 手機橫放：和 style.css 最後一段的條件相同 */
const WIDE = '(orientation:landscape) and (max-height:500px)'
/** 手機橫放時，把日文放大到剛好填滿空間。先試排成一行，太小才換行 */
function useFit(dep: string) {
  const r = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    const p = r.current, t = p?.firstElementChild as HTMLElement | null; if (!p || !t) return
    const fit = () => {
      p.style.fontSize = t.style.whiteSpace = ''; if (!matchMedia(WIDE).matches || !p.clientHeight) return
      const max = (ws: string) => { t.style.whiteSpace = ws; let a = 16, b = 200; while (b - a > 1) { const m = (a + b) >> 1; p.style.fontSize = m + 'px'; if (t.offsetHeight <= p.clientHeight && t.scrollWidth <= p.clientWidth) a = m; else b = m } return a }
      const one = max('nowrap'), many = one < 48 ? max('normal') : 0, best = Math.max(one, many)
      t.style.whiteSpace = one >= many ? 'nowrap' : 'normal'; p.style.fontSize = best + 'px'
    }
    fit(); const o = new ResizeObserver(fit); o.observe(p); return () => o.disconnect()
  }, [dep])
  return r
}
function Listen({ items, name, pic }: { items: LItem[]; name: string; pic?: (i: number) => ReactNode }) {
  const l = useListen(), g = useStore().settings, w = items[l.i], n = items.length, big = useRef<HTMLButtonElement>(null), mode = w?.mode ?? g.listen, rev = mode === 'zhja' && !!w?.zh, ja = useFit(`${w?.m}|${g.ruby}`)
  useEffect(() => { scrollTo(0, 0); big.current?.focus({ preventScroll: true }); return listenClose }, [])
  if (!w) return null
  const msg = l.done ? '播放完畢' : !l.on ? '已暫停' : l.rep === 4 ? '中文' : l.rep === 5 ? '想一想，日文怎麼說？' : mode === 'zhja' ? '日文' : `第 ${l.rep || 1} 次，共 3 次`
  return <div className="lis"><div className="row"><button className="link back" onClick={listenClose}><Icon n="back" />結束</button><div className="grow"><Bar v={(l.i + 1) / n} label="連續聽進度" /></div><span>{l.i + 1}／{n}</span></div>
    <h1>連續聽：{name}</h1><div className="lcard">{pic?.(l.i)}<p ref={ja} className={'lja' + (w.n > 8 ? ' s' : '')} lang="ja" style={rev && l.on && l.rep !== 1 ? { visibility: 'hidden' } : undefined}><Ruby m={w.m} off={!g.ruby} /></p>{(g.zh || mode !== 'ja') && w.show && <p>{w.show}</p>}<p className="muted">{msg}</p></div>
    {l.note && <p className="box" role="status">{l.note}</p>}
    <button ref={big} className="main wide lbig" onClick={() => l.on ? listenPause() : void listenPlay()}><Icon n={l.on ? 'pause' : 'play'} fill={!l.on} />{l.on ? '暫停' : l.done ? '再聽一次' : '繼續'}</button>
    <div className="duo"><button className="lnav" disabled={!l.i} onClick={() => listenTo(l.i - 1)}>上一個</button><button className="lnav" disabled={l.i === n - 1} onClick={() => listenTo(l.i + 1)}>下一個</button></div>
    <HardBtn item={w} cls="wide lnav lhard" />
    {w.mode ? <p className="box">每 4 分鐘一段，先聽日文三次，再換成「中文→日文」，趁停頓默念或說出日文。</p> : <ListenOpts />}<p className="muted">{l.awake ? '播放時螢幕會保持開啟。' : '這台裝置無法自動保持螢幕開啟，請先把自動鎖定時間調長。'}用手機聽時，鎖屏或切到其他 App 會暫停。中文音量和提示音在「設定」調整。</p></div>
}
export const Bar = ({ v, label }: { v: number; label: string }) => <div className="pg" role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: Math.min(100, v * 100) + '%' }} /></div>

/** 中譯：依全頁開關顯示，也可以單獨開關 */
export function Zh({ text, children }: { text: string; children?: ReactNode }) {
  const g = useStore().settings.zh, [own, setOwn] = useState<boolean | null>(null), on = own ?? g
  useEffect(() => { setOwn(null) }, [g, text])
  return <div className="zhl"><button className="zhb" aria-pressed={on} onClick={() => setOwn(!on)}>中譯</button>{children}{on && <p className="zh">{text}</p>}</div>
}
/** 閱讀顯示開關 */
export function ReadOpts({ children, only }: { children?: ReactNode; only?: 'zh' | 'kana' }) {
  const s = useStore().settings
  return <div className="row wrap opts" role="group" aria-label="顯示內容">{only !== 'zh' && <><button aria-pressed={s.ruby} onClick={() => setting({ ruby: !s.ruby })}>假名</button><button aria-pressed={s.romaji} onClick={() => setting({ romaji: !s.romaji })}>羅馬字</button></>}{only !== 'kana' && <button aria-pressed={s.zh} onClick={() => setting({ zh: !s.zh })}>{only ? '顯示中譯' : '中譯'}</button>}{children}</div>
}

const glossOf = (t: Token) => t.gloss ?? t.lemma!.zh
/** 日文、假名、羅馬拼音；純假名的詞不重複列讀音 */
const WordHead = ({ t }: { t: Token }) => <><b lang="ja">{t.surface}</b><span className="muted">{t.kana !== t.surface && <><span lang="ja">{t.kana}</span>　</>}{toRomaji(sayToken(t))}</span></>
/** 單字旁的小視窗，跟著頁面捲動 */
export function WordPop({ t, el, detail, close }: { t: Token; el: HTMLElement; detail?: () => void; close: () => void }) {
  const r = useRef<HTMLDivElement>(null), [p, setP] = useState({ left: 0, top: 0, up: false, tip: 0 }), g = useStore().settings.zh, [zh, setZh] = useState(g)
  useLayoutEffect(() => { setZh(g) }, [t, el, g])
  useLayoutEffect(() => {
    const place = () => {
      if (!el.isConnected) return close()
      const a = (el.querySelector('ruby,.t') ?? el).getBoundingClientRect(), box = el.getBoundingClientRect(), w = r.current!.offsetWidth, h = r.current!.offsetHeight, m = 12
      const wide = innerWidth >= 900, floor = Math.min(innerHeight, document.querySelector('.bar')?.getBoundingClientRect().top ?? innerHeight, wide ? innerHeight : document.querySelector('.bot')!.getBoundingClientRect().top)
      const mid = el.classList.contains('tk') ? box.left + box.width / 2 : a.left + a.width / 2, left = Math.max(wide ? 246 : m, Math.min(mid - w / 2, document.documentElement.clientWidth - w - m))
      const up = box.bottom + h + 14 > floor && box.top - h - 14 > 0
      setP({ left, top: scrollY + (up ? box.top - h - 10 : box.bottom + 10), up, tip: Math.max(16, Math.min(mid - left, w - 16)) })
    }
    place(); addEventListener('resize', place); return () => removeEventListener('resize', place)
  }, [t, el, zh])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }, c = (e: MouseEvent) => { const x = e.target as Element; if (!r.current?.contains(x) && !x.closest('[data-word]')) close() }
    addEventListener('keydown', k); document.addEventListener('click', c); return () => { removeEventListener('keydown', k); document.removeEventListener('click', c) }
  }, [])
  return <div className={'pop' + (p.up ? ' up' : '')} ref={r} role="dialog" aria-label={t.surface + ' 的解說'} style={{ left: p.left, top: p.top, '--tip': p.tip + 'px' } as React.CSSProperties}>
    <div className="row"><div className="grow"><WordHead t={t} /></div><button className="ic main" aria-label="播放發音" onClick={() => speak(ttsToken(t))}><Icon n="play" fill /></button><button className="ic" aria-label="關閉" onClick={close}><Icon n="close" /></button></div>
    <div className="row acts"><button aria-expanded={zh} aria-pressed={zh} onClick={() => setZh(!zh)}>中譯</button>{detail && <button onClick={detail}>詳細</button>}<HardWord t={t} /></div>
    {zh && <p className="gl">{glossOf(t)}</p>}
  </div>
}
/** 下方固定視窗。中譯有自己的固定位置，不和其他訊息共用 */
export function WordDock({ t, detail }: { t?: Token; detail?: () => void }) {
  const g = useStore().settings.zh, [zh, setZh] = useState(g); useLayoutEffect(() => { setZh(g) }, [t, g])
  return <aside className="dock" aria-label="單字解說">{t ? <><div className="row"><div className="hd grow"><WordHead t={t} /></div><HardWord t={t} short /></div>
    <div className="row"><button className="ic main" aria-label="播放發音" onClick={() => speak(ttsToken(t))}><Icon n="play" fill /></button><button aria-expanded={zh} aria-pressed={zh} onClick={() => setZh(!zh)}>中譯</button><p className="gl grow" aria-live="polite">{zh && glossOf(t)}</p>{detail && <button onClick={detail}>詳細</button>}</div></> : <p className="muted">點任何單字，讀音會顯示在這裡</p>}</aside>
}
/** 全 App 唯一的語音提示：先顯示一次，之後縮成圖示，不佔閱讀空間 */
export function VoiceNotice({ settings }: { settings: () => void }) {
  const sp = useSpeech(), open = !!sp.error && sp.notice === 'open'
  useEffect(() => { if (open) { const i = setTimeout(minimize, 8000); return () => clearTimeout(i) } }, [open])
  if (!sp.error) return null
  if (!open) return <button className="vmin" aria-label="語音沒有播放，查看說明" onClick={expand}><Icon n="mute" /></button>
  return <div className="vnote" role="alert"><span className="grow">{sp.error}</span><button onClick={retry}>重試</button><button onClick={() => { minimize(); settings() }}>語音設定</button><button className="ic" aria-label="收起提示" onClick={minimize}><Icon n="close" /></button></div>
}

export function SentenceRow({ s, mask, onMask }: { s: Sentence; mask: boolean; onMask?: () => void }) {
  const st = useStore().settings, sp = useSpeech(), on = sp.key === s.id, r = useRef<HTMLDivElement>(null)
  useEffect(() => { if (on && r.current) { const b = r.current.getBoundingClientRect(); if (b.top < 60 || b.bottom > innerHeight - (st.panel === 'dock' ? 370 : 230)) r.current.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }) } }, [on])
  return <div className={'sen' + (on ? ' on' : '')} ref={r}>
    <button className="ic" aria-label={mask ? '播放這一句' : '播放：' + s.text} onClick={() => on ? stop() : play([lineOf(s.id, s.tokens)], { loop: sp.loop })}><Icon n={on ? 'pause' : 'play'} fill={!on} /></button>
    <div>{s.speaker && <span className="tag">{s.speaker}</span>}
      {mask ? <button className="mask" onClick={onMask}>文字已遮蔽，聽完點這裡顯示</button> : <><Tokens tokens={s.tokens} ruby={st.ruby} romaji={st.romaji} active={on ? sp.tok : -1} /><Zh text={s.zh}><SegBtn tokens={s.tokens} /></Zh></>}</div></div>
}

/* 假名轉羅馬字（平文式） */
const RT: Record<string, string> = {}
'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ぁa ぃi ぅu ぇe ぉo'.split(' ').forEach(x => { RT[x[0]] = x.slice(1) })
export function toRomaji(k: string) {
  k = k.replace(/^こん(にち|ばん)は$/, 'こん$1わ')
  const h = k.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)); let o = '', dbl = false
  for (let i = 0; i < h.length; i++) {
    const c = h[i], n = h[i + 1]
    if (c === 'っ') { dbl = true; continue }
    if (c === 'ー') { o += o.slice(-1); continue }
    let r = RT[c] ?? c
    if (n && 'ゃゅょ'.includes(n)) { const y = { ゃ: 'a', ゅ: 'u', ょ: 'o' }[n]!; r = /^(sh|ch|j)/.test(r) ? r.slice(0, -1) + y : r.slice(0, -1) + 'y' + y; i++ }
    else if (n && 'ぁぃぇぉ'.includes(n) && r.length > 1) { r = r.slice(0, -1) + RT[n]; i++ }
    if (dbl) { r = (r.startsWith('ch') ? 't' : r[0]) + r; dbl = false }
    o += r
  }
  return o
}
