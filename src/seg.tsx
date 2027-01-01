/** 分段練習：長句切成小段，點哪一段就反覆唸哪一段，再往前後接回整句 */
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { sayToken, ttsToken, type Token, type Who } from './lib/content.ts'
import { chunks, moras, trim } from './lib/chunks.ts'
import { lineOf, play, stop, useSpeech } from './lib/speech.ts'
import { useStore } from './lib/store.ts'
import { Icon, Rate, Ruby, Sheet, toRomaji } from './ui.tsx'

const KEY = 'seg'
/** min：至少幾段才顯示按鈕，短句不需要拆 */
export function SegBtn({ tokens, who, min = 3, label = '分段練習', cls = 'segb' }: { tokens?: Token[]; who?: Who; min?: number; label?: string; cls?: string }) {
  const [open, setOpen] = useState(false), parts = useMemo(() => tokens ? chunks(tokens) : [], [tokens])
  if (parts.length < min) return null
  return <><button className={cls} aria-haspopup="dialog" onClick={() => { stop(); setOpen(true) }}>{label}</button>{open && createPortal(<SegSheet parts={parts} who={who} close={() => setOpen(false)} />, document.body)}</>
}
function SegSheet({ parts, who, close }: { parts: Token[][]; who?: Who; close: () => void }) {
  const g = useStore().settings, sp = useSpeech(), [[a, b], setR] = useState<[number, number]>([-1, -1]), n = parts.length, on = sp.playing && sp.key === KEY, sel = a < 0 ? [] : trim(parts.slice(a, b + 1).flat())
  useEffect(() => stop, [])
  const go = (x: number, y: number) => {
    const t = trim(parts.slice(x, y + 1).flat()); setR([x, y])
    void play([t.length === 1 ? { key: KEY, tokens: t, text: ttsToken(t[0]), surf: t[0].surface, who } : lineOf(KEY, t, who)], { loop: true })
  }
  const m = moras(sel)
  return <div className="segback" onClick={e => { if (e.target === e.currentTarget) close() }}><Sheet title="分段練習" close={close}>
    <div className="sh-top"><h2>分段練習</h2><button className="ic" aria-label="關閉分段練習" onClick={close}><Icon n="close" /></button></div>
    <div className="segs" lang="ja">{parts.map((p, i) => <button key={i} aria-pressed={i >= a && i <= b} onClick={() => go(i, i)}><Ruby m={p.map(t => t.markup).join('')} off={!g.ruby} /></button>)}</div>
    {a < 0 ? <p className="muted">點唸不順的那一段，會反覆唸給你聽，每次停 3 秒讓你跟著唸。</p> : <>
      <p className="mora" lang="ja">{m.join('・')}<span className="muted" lang="zh-Hant">{m.length} 拍</span></p>
      {g.romaji && <p className="muted">{sel.map(t => t.lemma ? toRomaji(sayToken(t)) : '').filter(Boolean).join(' ')}</p>}
      <div className="row"><button className="main grow" onClick={() => on ? stop() : go(a, b)}><Icon n={on ? 'pause' : 'play'} fill={!on} />{on ? '暫停' : '再練這段'}</button><Rate /></div>
      <div className="row segx"><button disabled={!a} onClick={() => go(a - 1, b)}>加前一段</button><button disabled={b === n - 1} onClick={() => go(a, b + 1)}>加後一段</button><button disabled={!a && b === n - 1} onClick={() => go(0, n - 1)}>整句</button></div>
      <p className="muted" role="status">{on && sp.waiting ? '換你跟著唸' : '這段唸順了，就加上前後段，慢慢接回整句。'}</p></>}
  </Sheet></div>
}
