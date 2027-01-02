/** 單字卡與看圖練習，基礎單字和「今天的 10 分鐘」共用 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Pic, Word } from './parse.ts'
import { byId, isPhrase, themes, words } from './content.ts'
import { alike, askCount, askTheme, LISTEN } from './ask.ts'
import { Picture } from './picture.tsx'
import { gAnswer, kAnswer, kFinish, kget } from './store.ts'
import { isKata } from './ime.ts'
import { mark, useStore } from '../lib/store.ts'
import { lineOf, play, useSpeech, speakToken } from '../lib/speech.ts'
import { Bar, Icon, lemmaToken, LoopBtn, Next, Ruby, Tokens, toRomaji, useApp, Wrongs, Zh, type Miss } from '../ui.tsx'
import { HardWord } from '../hard.tsx'
import { Extras } from '../extra.tsx'

export const shuffle = <T,>(a: T[]) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
export const tok = (w: Word) => lemmaToken(w.lemma), say = (w: Word) => speakToken(tok(w))

/** 看圖時要回答的問題，寫明問的是顏色、數量還是東西 */
export const askOf = (w: Word) => w.theme === 'count' ? askCount(w.id) : askTheme(themes.find(t => t.id === w.theme)!)

export function WordFace({ w }: { w: Word }) {
  const sp = useSpeech(), g = useStore().settings
  return <><p className="pask">{askOf(w)}</p><p className="big" lang="ja"><Ruby m={w.lemma.markup} off={!g.ruby} /></p><p className="muted"><span lang="ja">{w.lemma.kana}</span>　{toRomaji(w.lemma.say)}</p><div className="row" style={{ justifyContent: 'center' }}><button className="main" onClick={() => say(w)}><Icon n="play" fill />聽發音</button><HardWord t={tok(w)} /></div>
    <Zh text={w.lemma.zh} />{w.lemma.note && <p className="box">{w.lemma.note}</p>}
    <div className="ex"><button className="ic" aria-label="播放例句" onClick={() => play([lineOf('k' + w.id, w.tokens)])}><Icon n="play" fill /></button><div><Tokens tokens={w.tokens} ruby={g.ruby} romaji={g.romaji} active={sp.key === 'k' + w.id ? sp.tok : -1} /><Zh text={w.zh}><LoopBtn line={lineOf('k' + w.id, w.tokens)} /></Zh></div></div><Extras key={'x-' + w.id} at={[w.id]} /></>
}
/** listen 聽音選圖、look 看圖選字、hear 聽音選字、read 選讀音、mean 選意思、build 用假名拼字 */
type Kind = 'listen' | 'look' | 'hear' | 'read' | 'mean' | 'build'
/** 看圖選字的選項：單字只給假名，因為漢字一看就知道意思；短句照原本的寫法 */
export const LookFace = ({ w }: { w: Word }) => { const g = useStore().settings; return isPhrase(w.theme) ? <Ruby m={w.lemma.markup} off={!g.ruby} /> : <span lang="ja">{w.lemma.kana}</span> }
interface Q { kind: Kind; w: Word; ops: Word[]; pic: Pic; /** build：打散的假名，含一兩個用不到的 */ tiles?: string[] }
export const same = (a: Word, b: Word) => a.picKey.split(':').pop() === b.picKey.split(':').pop() && (a.pic.times ?? 1) === (b.pic.times ?? 1) || a.lemma.kana === b.lemma.kana || alike(a, b)
const alt = (w: Word): Pic => w.picKey.startsWith('02-') && Math.random() < .5 ? { img: w.picKey.replace('02-', '02b-') } : w.pic
function questions(pool: Word[], n: number): Q[] {
  return shuffle(pool).slice(0, n).map((w, i) => { const o: Word[] = []; for (const x of shuffle(words.filter(x => x.theme === w.theme))) if (o.length < 3 && x.id !== w.id && !same(x, w) && !o.some(y => same(x, y))) o.push(x); return { kind: i % 2 ? 'look' : 'listen', w, ops: shuffle([w, ...o]), pic: alt(w) } })
}
/* 小測驗：每個基礎單字主題最後的 10 題，六種題型隨機混合 */
/** 拗音算一格：きゃ、しょ */
const moras = (s: string) => s.match(/.[ゃゅょャュョァィェォ]?/g) ?? [], sound = (m: string) => m.replace('づ', 'ず').replace('ぢ', 'じ').replace('を', 'お')
/** 兩個字有沒有共同的中文意思，例如「辣的、鹹的」和「鹹的」 */
const gloss = (w: Word) => w.lemma.zh.replace(/（.*?）/g, '').split(/[、；]/), sameZh = (a: Word, b: Word) => gloss(a).some(x => gloss(b).includes(x))
/** 從同主題挑三個不會混淆的選項；不夠三個就不出這一題 */
function mix(kind: Kind, w: Word): Q | undefined {
  const all = words.filter(x => x.theme === w.theme && x.id !== w.id), { kana, surface } = w.lemma, q = { kind, w, pic: alt(w) }
  if (kind === 'build') {
    const m = moras(kana); if (m.length < 2 || m.length > 7) return
    const no = new Set(m.map(sound)), extra: string[] = []
    for (const x of shuffle(all.flatMap(x => moras(x.lemma.kana)).filter(x => isKata(x) === isKata(kana) && x !== 'ー'))) if (extra.length < (m.length > 4 ? 1 : 2) && !no.has(sound(x))) { no.add(sound(x)); extra.push(x) }
    let t = shuffle([...m, ...extra]); while (t.join('').startsWith(kana)) t = shuffle(t)
    return { ...q, ops: [], tiles: t }
  }
  /* 選項不能洩漏答案：聽音選字只看漢字，所以四個字露出的假名要一樣（甘い、辛い）；選讀音時，每個讀音都要符合看得到的假名 */
  const shape = (x: Word) => x.lemma.surface.replace(/[一-龥々]+/g, '＊'), fits = new RegExp('^' + shape(w).replace(/＊/g, '.+') + '$')
  if ((kind === 'hear' || kind === 'read') && !shape(w).includes('＊')) return
  const clash = (a: Word, b: Word) => same(a, b) || a.lemma.surface === b.lemma.surface || kind === 'mean' && sameZh(a, b), o: Word[] = []
  for (const x of shuffle(all)) if (o.length < 3 && (kind !== 'hear' || shape(x) === shape(w)) && (kind !== 'read' || fits.test(x.lemma.kana)) && !clash(x, w) && !o.some(y => clash(x, y))) o.push(x)
  return o.length < 3 ? undefined : { ...q, ops: shuffle([w, ...o]) }
}
/** 題型平均分配、順序隨機；字不夠 10 個時，同一個字換題型再考一次 */
function mixed(pool: Word[], n: number): Q[] {
  const out: Q[] = [], cnt: Record<Kind, number> = { listen: 0, look: 0, hear: 0, read: 0, mean: 0, build: 0 }
  while (out.length < n) {
    const a = shuffle(pool), from = out.length; if (a[0] === out.at(-1)?.w) a.push(a.shift()!)
    for (const w of a) {
      if (out.length === n) break
      for (const k of shuffle(Object.keys(cnt) as Kind[]).sort((x, y) => cnt[x] - cnt[y])) { const q = out.some(x => x.w === w && x.kind === k) ? undefined : mix(k, w); if (q) { out.push(q); cnt[k]++; break } }
    }
    if (out.length === from) break
  }
  return out
}
const ASKS: Record<Exclude<Kind, 'look'>, string> = { listen: '聽到的是哪張圖？', hear: '聽到的是哪個字？', read: '這個字怎麼唸？', mean: '這個字是什麼意思？', build: '聽發音，用假名拼出這個字' }, EARS: Kind[] = ['listen', 'hear', 'build']
function Build({ tiles, done, end }: { tiles: string[]; done: boolean; end: (s: string) => void }) {
  const [got, setG] = useState<number[]>([])
  return <><div className="slot" lang="ja" role="group" aria-label="你拼的字">{got.length ? got.map(x => <button key={x} disabled={done} onClick={() => setG(got.filter(y => y !== x))}>{tiles[x]}</button>) : <span className="muted" lang="zh-Hant">依序點下面的假名，點錯了再按一次拿掉</span>}</div>
    <div className="row wrap tiles2" lang="ja">{!done && tiles.map((t, x) => <button key={x} disabled={got.includes(x)} onClick={() => setG([...got, x])}>{t}</button>)}</div>{!done && <button className="main wide" disabled={!got.length} onClick={() => end(got.map(x => tiles[x]).join(''))}>拼好了</button>}</>
}
/** pool：只考這幾個字，用在「今天的 10 分鐘」 */
export function Quiz({ kind, pool: only }: { kind: string; pool?: Word[] }) {
  const { go, flow } = useApp(), [round, setR] = useState(0), t = themes.find(x => x.id === kind), pool = only ?? (t ? t.words : kind === 'wrong' ? words.filter(w => (kget().srs[w.id]?.wrong ?? 0) > 0) : words)
  const unit = t && !isPhrase(t.id), qs = useMemo(() => unit ? mixed(pool, 10) : questions(pool, 10).map(q => kind === 'listen' || kind === 'look' ? { ...q, kind: kind as Kind } : q), [kind, round])
  const [i, setI] = useState(0), [ans, setA] = useState(''), [ok, setOk] = useState(0), q = qs[i], [miss, setM] = useState<Miss[]>([]), back = t ? 'theme-' + t.id : 'practice'
  useEffect(() => { if (q && EARS.includes(q.kind)) say(q.w) }, [q])
  const again = () => { setI(0); setA(''); setOk(0); setM([]); setR(round + 1) }
  if (!qs.length) return <><h1>目前沒有答錯的字</h1><button onClick={() => go('practice')}>回練習</button></>
  if (!q) return <><section className="result"><h1>{ok === qs.length ? '全部答對' : unit ? '測驗完成' : '練習完成'}</h1><p className="num">{ok}／{qs.length}</p>{ok < qs.length && <p>答錯的字已排入複習。</p>}<div className="row wrap">{flow && <button className="main" onClick={flow}>繼續</button>}<button className={flow ? '' : 'main'} onClick={again}>{unit ? '換一份題目再測' : '再練一次'}</button>{!flow && t && <button onClick={() => { kFinish(t.id, t.words.map(w => w.id)); go(isPhrase(t.id) ? 'phrases' : 'home') }}>完成這個主題</button>}{!flow && <button onClick={() => go(back)}>結束</button>}</div></section><Wrongs list={miss} /></>
  /** 作答：選項是單字代號，拼字是拼出來的假名。同一個字第二次才答對，不取消前面答錯的複習 */
  const want = q.kind === 'build' ? q.w.lemma.kana : q.w.id, right = ans === want, ear = EARS.includes(q.kind)
  const title = q.kind === 'look' ? askOf(q.w) : ASKS[q.kind]
  /** 解說：fb 和結果頁共用 */
  const tell = (a: string) => { const o = byId.get(a); return <><p className="q"><Ruby m={q.w.lemma.markup} /></p><p>{toRomaji(q.w.lemma.say)}｜{q.w.lemma.zh}</p>{a !== want && (q.kind === 'build' ? <p>你拼的是：<span lang="ja">{a}</span></p> : o && <p>你選的是：<span lang="ja">{o.lemma.surface}{!isPhrase(o.theme) && o.lemma.kana !== o.lemma.surface && ` ${o.lemma.kana}`}</span>（{o.lemma.zh}）</p>)}</> }
  const pick = (a: string) => { if (ans) return; const y = a === want; setA(a); if (y) setOk(ok + 1); else setM([...miss, { ask: title, body: tell(a), say: () => say(q.w), pic: <Picture p={q.pic} /> }]); if (y && qs.slice(0, i).some(x => x.w === q.w)) gAnswer(true); else kAnswer(q.w.id, y); mark(ear ? 'listen' : 'word', y); say(q.w) }
  const face = (o: Word): ReactNode => q.kind === 'listen' ? <Picture p={o.id === q.w.id ? q.pic : o.pic} /> : q.kind === 'mean' ? o.lemma.zh : q.kind === 'read' ? <span lang="ja">{o.lemma.kana}</span> : q.kind === 'hear' ? <Ruby m={o.lemma.markup} off /> : <LookFace w={o} />
  return <><div className="row">{!flow && <button className="link back" onClick={() => go(back)}><Icon n="back" />離開</button>}<div className="grow"><Bar v={i / qs.length} label="練習進度" /></div><span>{i + 1}／{qs.length}</span></div>
    <h1 className="ask" data-kind={q.kind} data-a={want} data-w={q.w.id}>{title}</h1>{q.kind === 'listen' && LISTEN[q.w.theme] && <p className="muted">{LISTEN[q.w.theme]}</p>}
    {ear && <div className="row"><button className={q.kind === 'build' ? '' : 'main'} onClick={() => say(q.w)}><Icon n="play" fill />再聽一次</button></div>}{(q.kind === 'look' || q.kind === 'build') && <div className={'kq' + (q.kind === 'build' ? ' sm' : '')}><Picture p={q.pic} /></div>}{q.kind === 'build' && <p className="kzh">{q.w.lemma.zh}</p>}{(q.kind === 'read' || q.kind === 'mean') && <p className="kface s rb" lang="ja">{q.kind === 'read' ? q.w.lemma.surface : q.w.lemma.kana}</p>}
    {q.tiles ? <Build key={i} tiles={q.tiles} done={!!ans} end={pick} /> : <div className={'kops' + (q.kind === 'mean' || q.kind === 'read' ? ' kt' : '')} key={i}>{q.ops.map((o, k) => <button key={o.id} data-k={o.id} disabled={!!ans} aria-label={q.kind === 'listen' ? (ans ? o.lemma.zh : `第 ${k + 1} 張圖`) : undefined} className={ans ? o.id === q.w.id ? 'ok' : o.id === ans ? 'no' : '' : ''} onClick={() => pick(o.id)}>{face(o)}</button>)}</div>}
    {ans && <section className={'fb ' + (right ? 'ok' : 'no')} role="status"><h2>{right ? '答對了' : '答錯了'}</h2>{tell(ans)}<div className="row"><button onClick={() => say(q.w)}><Icon n="play" fill />播放</button><Next key={i} next={() => { setI(i + 1); setA('') }} label={i + 1 < qs.length ? '下一題' : '看結果'} /></div></section>}</>
}
