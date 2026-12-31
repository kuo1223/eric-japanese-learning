/** 不熟複習區：聽到或看到不熟的字先收進來，練熟後自己移除。兩個網站共用，資料存在日文日和的資料庫 */
import { useEffect, useRef, useState } from 'react'
import { kanaOf } from './lib/japanese.ts'
import { hardItem, type LItem } from './lib/listen.ts'
import { readPhrase, type Token } from './lib/content.ts'
import { get, hardList, setHard, useStore } from './lib/store.ts'
import { play, stop, useListen, useSpeech } from './lib/speech.ts'
import { Bar, Icon, ListenBtns, ListenView, LoopBtn, ReadOpts, Ruby, toRomaji, useApp, Zh } from './ui.tsx'

/** 移除後可以復原，保留原本的加入時間 */
export function useDrop() { const { toast } = useApp(); return (x: LItem) => { const o = get().hard[x.m]; setHard(x); toast('已移出不熟複習區', () => setHard(x, o?.at ?? Date.now())) } }
/** 加入或移出不熟複習區 */
export function HardBtn({ item, cls = '', short }: { item: LItem; cls?: string; short?: boolean }) {
  const on = !!useStore().hard[item.m], { toast } = useApp(), drop = useDrop()
  return <button className={cls} aria-pressed={on} aria-label={on ? '已加不熟' : '加入不熟'} onClick={() => { if (on) drop(item); else { setHard(item, Date.now()); toast('已加入不熟複習區') } }}><Icon n={on ? 'check' : 'plus'} />{short ? '不熟' : on ? '已加不熟' : '加入不熟'}</button>
}
export const HardWord = ({ t, short }: { t: Token; short?: boolean }) => t.lemma ? <HardBtn item={hardItem(t)} short={short} /> : null
/** 首頁和練習頁的入口 */
export function HardLink() { const n = Object.keys(useStore().hard).length, { go } = useApp(); return <button className="hardl" onClick={() => go('hard')}><span><b>不熟複習區</b><span className="muted">{n ? '聽熟、記熟後就移除' : '聽到不熟的字，按「加入不熟」'}</span></span><b className="num">{n}</b></button> }

/** 整句短句的助詞「は」拼成 wa */
const roma = (m: string) => toRomaji(/(です|ます|ません)か?$/.test(m) ? readPhrase(m) : kanaOf(m))
export function HardPage() {
  const s = useStore(), g = s.settings, sp = useSpeech(), { go } = useApp(), drop = useDrop(), now = hardList(s), live = useListen().id.startsWith('hard/'), keep = useRef<LItem[]>(now)
  /* 連續聽途中移除字時，播放清單先不變，避免畫面和聲音對不上；播放程式會自己跳過 */
  if (!live) keep.current = now
  useEffect(() => stop, [])
  return <ListenView id="hard" name="不熟複習區" items={keep.current}><h1>不熟複習區</h1>
    {now.length ? <><p>{now.length} 個不熟的字詞。練熟了就按「熟了」移除。</p>
      <div className="row wrap"><button className="main" onClick={() => go('hard-cards')}>翻卡練習</button><ListenBtns id="hard" items={now} /></div><ReadOpts />
      <ul className="list">{now.map(x => { const on = sp.key === 'hard:' + x.m; return <li className="hrow" key={x.m}><button className="ic" aria-label={'播放 ' + x.m.replace(/\{([^|}]+)\|[^}]+\}/g, '$1')} onClick={() => on ? stop() : void play([{ key: 'hard:' + x.m, text: x.ja }])}><Icon n={on ? 'pause' : 'play'} fill={!on} /></button><div><span className="hja"><Ruby m={x.m} off={!g.ruby} /></span>{g.romaji && <small className="muted">{roma(x.m)}</small>}{x.show && <Zh text={x.show} />}</div><button onClick={() => drop(x)}><Icon n="check" />熟了</button></li> })}</ul></>
      : <><p>目前沒有不熟的字。</p><ul className="box hhow"><li><b>連續聽的時候</b>：按播放畫面的「加入不熟」。</li><li><b>看教材的時候</b>：點單字，再按小視窗的「加入不熟」。</li><li><b>練熟以後</b>：回到這裡按「熟了」，就會移除。</li></ul></>}</ListenView>
}
const mix = <T,>(a: T[]) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
export function HardCards() {
  const { go } = useApp(), left = Object.keys(useStore().hard).length, drop = useDrop(), [list, setL] = useState(() => mix(hardList(get()))), [i, setI] = useState(0), [flip, setF] = useState(false), [out, setO] = useState(0), x = list[i]
  const say = () => void play([{ key: 'hard', text: x.ja }])
  useEffect(() => { if (x) say(); return stop }, [x])
  if (!x) return <section className="result"><h1>{list.length ? '這一輪練完了' : '目前沒有不熟的字'}</h1>{list.length > 0 && <p>練了 {list.length} 個，其中 {out} 個已經熟了，還有 {left} 個不熟。</p>}<div className="row wrap">{left > 0 && <button className="main" onClick={() => { setL(mix(hardList(get()))); setI(0); setO(0); setF(false) }}>再練一輪</button>}<button onClick={() => go('hard')}>回不熟複習區</button></div></section>
  const next = () => { setF(false); setI(i + 1) }
  return <><div className="row"><button className="link back" onClick={() => go('hard')}><Icon n="back" />離開</button><div className="grow"><Bar v={i / list.length} label="翻卡進度" /></div><span>{i + 1}／{list.length}</span></div>
    <div className="flash"><p className={'f' + (x.n > 8 ? ' s' : '')}><Ruby m={x.m} off={!flip} /></p>{flip && <><p className="muted">{roma(x.m)}</p>{x.show && <p className="sh-zh">{x.show}</p>}</>}<div className="row wrap"><button onClick={say}><Icon n="play" fill />聽發音</button><LoopBtn line={{ key: 'hard', text: x.ja }} label="循環播放" /></div></div>
    {flip ? <div className="duo"><button onClick={next}>還不熟</button><button className="main" onClick={() => { drop(x); setO(out + 1); next() }}>熟了，移除</button></div> : <button className="main wide" onClick={() => { setF(true); say() }}>看答案</button>}</>
}
