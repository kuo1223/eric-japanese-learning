/** 單字卡與看圖練習，基礎單字和「今天的 10 分鐘」共用 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Pic, Word } from './parse.ts'
import { byId, isPhrase, themes, words } from './content.ts'
import { alike, askCount, askTheme, LISTEN } from './ask.ts'
import { Picture } from './picture.tsx'
import { kAnswer, kFinish, kget } from './store.ts'
import { ttsToken } from '../lib/content.ts'
import { mark, useStore } from '../lib/store.ts'
import { lineOf, play, speak, useSpeech } from '../lib/speech.ts'
import { Bar, Icon, lemmaToken, LoopBtn, Ruby, Tokens, toRomaji, useApp, Zh } from '../ui.tsx'
import { HardWord } from '../hard.tsx'

export const shuffle = <T,>(a: T[]) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
export const tok = (w: Word) => lemmaToken(w.lemma), say = (w: Word) => speak(ttsToken(tok(w)))

/** 看圖時要回答的問題，寫明問的是顏色、數量還是東西 */
export const askOf = (w: Word) => w.theme === 'count' ? askCount(w.id) : askTheme(themes.find(t => t.id === w.theme)!)

export function WordFace({ w }: { w: Word }) {
  const sp = useSpeech(), g = useStore().settings
  return <><p className="pask">{askOf(w)}</p><p className="big" lang="ja"><Ruby m={w.lemma.markup} off={!g.ruby} /></p><p className="muted"><span lang="ja">{w.lemma.kana}</span>　{toRomaji(w.lemma.say)}</p><div className="row" style={{ justifyContent: 'center' }}><button className="main" onClick={() => say(w)}><Icon n="play" fill />聽發音</button><HardWord t={tok(w)} /></div>
    <Zh text={w.lemma.zh} />{w.lemma.note && <p className="box">{w.lemma.note}</p>}
    <div className="ex"><button className="ic" aria-label="播放例句" onClick={() => play([lineOf('k' + w.id, w.tokens)])}><Icon n="play" fill /></button><div><Tokens tokens={w.tokens} ruby={g.ruby} romaji={g.romaji} active={sp.key === 'k' + w.id ? sp.tok : -1} /><Zh text={w.zh}><LoopBtn line={lineOf('k' + w.id, w.tokens)} /></Zh></div></div></>
}
interface Q { kind: 'listen' | 'look'; w: Word; ops: Word[]; pic: Pic }
export const same = (a: Word, b: Word) => a.picKey.split(':').pop() === b.picKey.split(':').pop() && (a.pic.times ?? 1) === (b.pic.times ?? 1) || a.lemma.kana === b.lemma.kana || alike(a, b)
const alt = (w: Word): Pic => w.picKey.startsWith('02-') && Math.random() < .5 ? { img: w.picKey.replace('02-', '02b-') } : w.pic
function questions(pool: Word[], n: number): Q[] {
  return shuffle(pool).slice(0, n).map((w, i) => { const o: Word[] = []; for (const x of shuffle(words.filter(x => x.theme === w.theme))) if (o.length < 3 && x.id !== w.id && !same(x, w) && !o.some(y => same(x, y))) o.push(x); return { kind: i % 2 ? 'look' : 'listen', w, ops: shuffle([w, ...o]), pic: alt(w) } })
}
/** pool：只考這幾個字，用在「今天的 10 分鐘」 */
export function Quiz({ kind, pool: only }: { kind: string; pool?: Word[] }) {
  const { go, flow } = useApp(), [round, setR] = useState(0), t = themes.find(x => x.id === kind), pool = only ?? (t ? t.words : kind === 'wrong' ? words.filter(w => (kget().srs[w.id]?.wrong ?? 0) > 0) : words)
  const qs = useMemo(() => questions(pool, 10).map(q => kind === 'listen' || kind === 'look' ? { ...q, kind: kind as Q['kind'] } : q), [kind, round])
  const [i, setI] = useState(0), [ans, setA] = useState(''), [ok, setOk] = useState(0), q = qs[i], g = useStore().settings, nx = useRef<HTMLButtonElement>(null), back = t ? 'theme-' + t.id : 'practice'
  useEffect(() => { if (q?.kind === 'listen') say(q.w) }, [q]); useEffect(() => { if (ans) nx.current?.focus({ preventScroll: false }) }, [ans])
  const again = () => { setI(0); setA(''); setOk(0); setR(round + 1) }
  if (!qs.length) return <><h1>目前沒有答錯的字</h1><button onClick={() => go('practice')}>回練習</button></>
  if (!q) return <section className="result"><h1>{ok === qs.length ? '全部答對' : '練習完成'}</h1><p className="num">{ok}／{qs.length}</p>{ok < qs.length && <p>答錯的字已排入複習。</p>}<div className="row wrap">{flow && <button className="main" onClick={flow}>繼續</button>}<button className={flow ? '' : 'main'} onClick={again}>再練一次</button>{!flow && t && <button onClick={() => { kFinish(t.id, t.words.map(w => w.id)); go(isPhrase(t.id) ? 'phrases' : 'home') }}>完成這個主題</button>}{!flow && <button onClick={() => go(back)}>結束</button>}</div></section>
  const pick = (w: Word) => { if (ans) return; const y = w.id === q.w.id; setA(w.id); if (y) setOk(ok + 1); kAnswer(q.w.id, y); mark(q.kind === 'listen' ? 'listen' : 'word', y); say(q.w) }
  return <><div className="row">{!flow && <button className="link back" onClick={() => go(back)}><Icon n="back" />離開</button>}<div className="grow"><Bar v={i / qs.length} label="練習進度" /></div><span>{i + 1}／{qs.length}</span></div>
    <h1 className="ask">{q.kind === 'listen' ? '聽到的是哪張圖？' : askOf(q.w)}</h1>{q.kind === 'listen' && LISTEN[q.w.theme] && <p className="muted">{LISTEN[q.w.theme]}</p>}
    {q.kind === 'listen' ? <div className="row"><button className="main" onClick={() => say(q.w)}><Icon n="play" fill />再聽一次</button></div> : <div className="kq"><Picture p={q.pic} /></div>}
    <div className="kops" key={i}>{q.ops.map((o, k) => <button key={o.id} disabled={!!ans} aria-label={q.kind === 'listen' ? (ans ? o.lemma.zh : `第 ${k + 1} 張圖`) : undefined} className={ans ? o.id === q.w.id ? 'ok' : o.id === ans ? 'no' : '' : ''} onClick={() => pick(o)}>{q.kind === 'listen' ? <Picture p={o.id === q.w.id ? q.pic : o.pic} /> : <Ruby m={o.lemma.markup} off={!g.ruby} />}</button>)}</div>
    {ans && <section className={'fb ' + (ans === q.w.id ? 'ok' : 'no')} role="status"><h2>{ans === q.w.id ? '答對了' : '答錯了'}</h2><p className="q"><Ruby m={q.w.lemma.markup} /></p><p>{toRomaji(q.w.lemma.say)}｜{q.w.lemma.zh}</p>{ans !== q.w.id && <p>你選的是：<span lang="ja">{byId.get(ans)!.lemma.surface}</span>（{byId.get(ans)!.lemma.zh}）</p>}<div className="row"><button onClick={() => say(q.w)}><Icon n="play" fill />播放</button><button ref={nx} className="main grow" onClick={() => { setI(i + 1); setA('') }}>{i + 1 < qs.length ? '下一題' : '看結果'}</button></div></section>}</>
}
