/** 首頁的日語小常識：每次進首頁換一則，也可以自己換 */
import { useEffect, useMemo, useState } from 'react'
import raw from './content/tips.txt?raw'
import { kanaOf } from './lib/japanese.ts'
import { play, stop, useSpeech } from './lib/speech.ts'
import { drawTip, parseTips } from './lib/tips.ts'
import { HardBtn } from './hard.tsx'
import { Icon, Ruby } from './ui.tsx'

const { tips, errors } = parseTips(raw), KEY = 'tips-seen', AWAY = 5 * 6e4
if (errors.length) console.warn(errors)
/* 只記看過哪些，不屬於學習進度，所以不放進資料庫和備份 */
const load = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
let seen = load()
const draw = () => { const r = drawTip(tips, seen); seen = r.seen; try { localStorage.setItem(KEY, JSON.stringify(seen)) } catch { /* 無痕模式存不了，不影響使用 */ } return r.tip }

export function TipCard() {
  const [t, setT] = useState(draw), sp = useSpeech(), on = sp.playing && sp.key === 'tip'
  const item = useMemo(() => ({ ja: t.ja, zh: t.zh, m: t.m, show: t.zh, n: kanaOf(t.m).length }), [t])
  /* 手機 App 常常只是切到背景，離開一陣子再回來也算重新進入首頁 */
  useEffect(() => { let at = 0; const f = () => { if (document.visibilityState === 'hidden') at = Date.now(); else if (at && Date.now() - at > AWAY) setT(draw()) }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])
  return <section className={'tip ' + t.cat}><h2>日語小常識<span>{t.name}</span></h2>
    <div className="tipb"><span className="tipi" aria-hidden="true">{t.icon}</span><div><p className="tipj"><Ruby m={t.m} /></p><p className="tipz">{t.zh}</p></div></div><p className="tipn">{t.note}</p>
    <div className="row wrap"><button onClick={() => on ? stop() : void play([{ key: 'tip', text: t.ja }])}><Icon n={on ? 'pause' : 'play'} fill={!on} />{on ? '停止' : '聽發音'}</button><HardBtn item={item} /><button onClick={() => { if (on) stop(); setT(draw()) }}>換一則</button></div></section>
}
