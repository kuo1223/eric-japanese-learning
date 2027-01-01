/** 背誦練習：三關提示越來越少。先自己說出來再看答案，還不熟的會排到最後再考一次 */
import { useEffect, useState } from 'react'
import { PUNCT, type Sentence } from './lib/content.ts'
import { sentItem } from './lib/listen.ts'
import { lineOf, play, stop, useSpeech } from './lib/speech.ts'
import { useStore } from './lib/store.ts'
import { HardBtn } from './hard.tsx'
import { Bar, Icon, LoopBtn, Ruby, Seg, Tokens } from './ui.tsx'

const LV: [number, string, string][] = [[0, '看開頭', '看第一個詞和中文，說出整句。'], [1, '看中文', '只看中文，說出日文。'], [2, '接上一句', '只看上一句，接著說出下一句。']]
/** 只記關卡和句子編號，下次打開從中斷的地方繼續 */
interface Pos { lv: number; left: number[]; miss: number[] }
const KEY = 'priv-recite', first = (lv: number, n: number): Pos => ({ lv, left: Array.from({ length: n }, (_, i) => i), miss: [] })
function load(n: number): Pos {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null'), ok = (a: unknown) => Array.isArray(a) && a.every(i => Number.isInteger(i) && i >= 0 && i < n)
    if (p && LV[p.lv] && ok(p.left) && ok(p.miss) && p.n === n) return { lv: p.lv, left: p.left, miss: p.miss }
  } catch { /* 存不了就從頭開始 */ }
  return first(0, n)
}
/** 第一個詞照常顯示，其餘換成底線；整句只有一個詞時只給第一個假名 */
function Lead({ s, off }: { s: Sentence; off: boolean }) {
  const k = s.tokens.findIndex(t => t.lemma)
  if (s.tokens.filter(t => t.lemma).length < 2) return <span lang="ja">{s.kana[0]}＿＿＿</span>
  return <span lang="ja">{s.tokens.map((t, i) => i <= k ? <Ruby key={i} m={t.markup} off={off} /> : PUNCT.test(t.surface) ? t.surface : '＿'.repeat(Math.min(3, t.surface.length)) + ' ')}</span>
}
export function Recite({ list }: { list: Sentence[] }) {
  const g = useStore().settings, sp = useSpeech(), n = list.length, [p, setP] = useState(() => load(n)), [show, setShow] = useState(false), i = p.left[0], s = list[i], prev = list[i - 1]
  const put = (x: Pos) => { stop(); setShow(false); setP(x); try { localStorage.setItem(KEY, JSON.stringify({ ...x, n })) } catch { /* 無痕模式存不了，不影響使用 */ } }
  const say = (x: Sentence) => play([lineOf(x.id, x.tokens, x.who)])
  useEffect(() => stop, [])
  const tabs = <><Seg label="背誦關卡" value={p.lv} set={v => put(first(v, n))} items={LV.map(([v, name]) => [v, name])} /><p className="muted">{LV[p.lv][2]}</p></>
  if (!s) return <>{tabs}<section className="result"><h2>這一關全部說出來了</h2>{p.miss.length > 0 && <p>其中 {p.miss.length} 句第一次還不熟，可以單獨再練。</p>}
    <div className="row wrap">{p.lv < 2 && <button className="main" onClick={() => put(first(p.lv + 1, n))}>下一關：{LV[p.lv + 1][1]}</button>}{p.miss.length > 0 && <button onClick={() => put({ lv: p.lv, left: [...p.miss].sort((a, b) => a - b), miss: [] })}>只練不熟的</button>}<button onClick={() => put(first(p.lv, n))}>這一關再練一次</button></div></section></>
  const rest = p.left.slice(1)
  return <>{tabs}<div className="row"><div className="grow"><Bar v={1 - p.left.length / n} label="背誦進度" /></div><span>還有 {p.left.length} 句</span></div>
    <div className="flash rec"><p className="muted">第 {i + 1} 句</p>
      {show ? <><div className="f s"><Tokens tokens={s.tokens} ruby={g.ruby} romaji={g.romaji} active={sp.key === s.id ? sp.tok : -1} /></div><p>{s.zh}</p></>
        : p.lv === 2 ? prev ? <><p className="muted">上一句</p><p className="f s"><Ruby m={prev.tokens.map(t => t.markup).join('')} off={!g.ruby} /></p><button onClick={() => say(prev)}><Icon n="play" fill />聽上一句</button></> : <p className="sh-zh">從第一句開始說</p>
          : <>{p.lv === 0 && <p className="f s"><Lead s={s} off={!g.ruby} /></p>}<p className="sh-zh">{s.zh}</p></>}
      {show && <div className="row wrap"><button onClick={() => say(s)}><Icon n="play" fill />再聽一次</button><LoopBtn line={lineOf(s.id, s.tokens, s.who)} /><HardBtn item={sentItem(s.tokens, s.zh, s.who)} /></div>}</div>
    {show ? <div className="duo"><button className="lnav" onClick={() => put({ ...p, left: [...rest, i], miss: p.miss.includes(i) ? p.miss : [...p.miss, i] })}>還不熟</button><button className="main lnav" onClick={() => put({ ...p, left: rest })}>說對了</button></div> : <button className="main wide lnav" onClick={() => { setShow(true); say(s) }}>說完了，看答案</button>}</>
}
