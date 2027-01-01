/** 首頁的日語小常識和日本冷門地名：每次進首頁換一則，也可以自己換 */
import { useEffect, useMemo, useState } from 'react'
import raw from './content/tips.txt?raw'
import rawPlaces from './content/places.txt?raw'
import { kanaOf } from './lib/japanese.ts'
import { play, stop, useSpeech } from './lib/speech.ts'
import { parsePlaces } from './lib/places.ts'
import { drawTip, parseTips } from './lib/tips.ts'
import { HardBtn } from './hard.tsx'
import { Icon, Ruby } from './ui.tsx'

const A = parseTips(raw), B = parsePlaces(rawPlaces), AWAY = 5 * 6e4
if (A.errors.length + B.errors.length) console.warn(A.errors, B.errors)
/* 只記看過哪些，不屬於學習進度，所以不放進資料庫和備份 */
function deck<T extends { m: string }>(all: T[], key: string) {
  let seen: string[] = []
  try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); if (Array.isArray(v)) seen = v } catch { /* 讀不到就從頭開始 */ }
  return () => { const r = drawTip(all, seen); seen = r.seen; try { localStorage.setItem(key, JSON.stringify(seen)) } catch { /* 無痕模式存不了，不影響使用 */ } return r.tip }
}
const drawT = deck(A.tips, 'tips-seen'), drawP = deck(B.places, 'places-seen')
/** 抽一則。手機 App 常常只是切到背景，離開一陣子再回來也算重新進入首頁 */
function useDraw<T>(draw: () => T) {
  const [t, setT] = useState(draw), next = () => setT(draw())
  useEffect(() => { let at = 0; const f = () => { if (document.visibilityState === 'hidden') at = Date.now(); else if (at && Date.now() - at > AWAY) setT(draw()) }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])
  return [t, next] as const
}

export function TipCard() {
  const [t, next] = useDraw(drawT), sp = useSpeech(), on = sp.playing && sp.key === 'tip'
  const item = useMemo(() => ({ ja: t.ja, zh: t.zh, m: t.m, show: t.zh, n: kanaOf(t.m).length }), [t])
  return <section className={'tip ' + t.cat}><h2>日語小常識<span>{t.name}</span></h2>
    <div className="tipb"><span className="tipi" aria-hidden="true">{t.icon}</span><div><p className="tipj"><Ruby m={t.m} /></p><p className="tipz">{t.zh}</p></div></div><p className="tipn">{t.note}</p>
    <div className="row wrap"><button onClick={() => on ? stop() : void play([{ key: 'tip', text: t.ja }])}><Icon n={on ? 'pause' : 'play'} fill={!on} />{on ? '停止' : '聽發音'}</button><HardBtn item={item} /><button onClick={() => { if (on) stop(); next() }}>換一則</button></div></section>
}
/** 地名多半不照一般讀法，所以漢字、假名分開寫，發音也送假名去唸 */
export function PlaceCard() {
  const [t, next] = useDraw(drawP), sp = useSpeech(), on = sp.playing && sp.key === 'place'
  return <section className="tip place"><h2>日本冷門地名<span>{t.name}</span></h2>
    <div className="tipb"><span className="tipi" aria-hidden="true">{t.icon}</span><div><p className="plm" lang="ja">{t.m}</p><p className="plk" lang="ja">{t.kana}</p></div></div><p className="pla">位置：{t.at}</p><p className="tipn">{t.note}</p>
    <div className="row wrap"><button onClick={() => on ? stop() : void play([{ key: 'place', text: t.kana }])}><Icon n={on ? 'pause' : 'play'} fill={!on} />{on ? '停止' : '聽地名'}</button><button onClick={() => { if (on) stop(); next() }}>換一個</button></div></section>
}
