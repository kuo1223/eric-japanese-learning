/** 合併的複習：日文日和的單字、基礎單字和不熟的假名排在同一疊，兩個網站都用這一頁 */
import { useEffect, useState } from 'react'
import { C, kanaLessons } from './lib/data.ts'
import { parts } from './lib/japanese.ts'
import { ttsToken } from './lib/content.ts'
import { bump, due, get, grade, mark, useStore, type State } from './lib/store.ts'
import { speak, stop } from './lib/speech.ts'
import { byId } from './kotoba/content.ts'
import { rom, sayK, weak } from './kotoba/kana.tsx'
import { kanaAnswer, kDue, kget, kGrade, useK, type KState } from './kotoba/store.ts'
import type { Word } from './kotoba/parse.ts'
import { askOf, WordFace } from './kotoba/words.tsx'
import { Picture } from './kotoba/picture.tsx'
import { Bar, Icon, lemmaToken, Ruby, useApp } from './ui.tsx'
import { HardBtn, HardLink } from './hard.tsx'
import { sentOf } from './sents.ts'

export interface Card { key: string; front: string; kana: string; zh: string; note: string; say: string; /** 熟一點以後改成看中文說日文 */ zhja?: boolean }
export function cardOf(k: string, s: State): Card | undefined {
  const id = k.slice(2), zhja = (s.srs[k]?.box ?? 0) >= 2
  if (k[0] === 's') { const x = sentOf(id); return x && { key: k, front: x.item.m, kana: '', zh: x.item.show, note: x.note, say: x.item.ja, zhja: true } }
  if (k[0] === 'w') { const l = C.lex.get(id); return l && { key: k, zhja, front: l.markup, kana: l.kana, zh: l.zh, note: l.note, say: l.say } }
  if (k[0] === 'k') { const x = kanaLessons.flatMap(l => l.rows.flat()).find(x => x?.k === id); return x ? { key: k, front: x.k, kana: '', zh: x.ro, note: '', say: x.k } : undefined }
  const c = s.custom.find(c => c.id === id); return c && { key: k, zhja: zhja && !!c.zh, front: c.ja, kana: c.kana, zh: c.zh, note: c.note, say: c.ja }
}

/** m 日文日和的卡、w 基礎單字的卡、k 不熟的假名。同一個字兩邊都到期時只出一張，作答兩邊都算 */
export interface Due { id: string; m?: Card; w?: Word; k?: string; /** 抽查：只看中文，不給圖 */ test?: boolean }
export function dueAll(s: State, k: KState): Due[] {
  const a: (Due & { at: number })[] = kDue(k).flatMap(i => { const w = byId.get(i); return w ? [{ id: 'K:' + i, w, at: k.srs[i].due }] : [] })
  for (const key of due(s)) { const m = cardOf(key, s); if (!m) continue; const x = key[0] === 'w' ? a.find(y => y.id === 'K:' + key.slice(2)) : undefined; if (x) x.m = m; else a.push({ id: key, m, at: s.srs[key].due }) }
  return [...weak(k).slice(0, 5).map(c => ({ id: 'kana:' + c, k: c })), ...a.sort((x, y) => x.at - y.at)]
}
export function Cards({ list, end }: { list: Due[]; end: (ok: number) => void }) {
  const [n, setN] = useState(0), [flip, setF] = useState(false), [ok, setOk] = useState(0), c = list[n], { go, flow } = useApp()
  useEffect(() => stop, [])
  if (!c) return null
  const say = () => c.k ? sayK(c.k) : speak(c.w ? ttsToken(lemmaToken(c.w.lemma)) : c.m!.say)
  const answer = (y: boolean) => {
    stop(); if (c.k) { kanaAnswer(c.k, y, false); mark('kana', y) } else mark(c.m?.key[0] === 's' ? 'talk' : 'word', y)
    /* 抽查時還沒到期的卡，答對不提前升級，免得打亂間隔 */
    const now = Date.now(), up = (at?: number) => !y || !c.test || (at ?? 0) <= now
    if (c.w && up(kget().srs[c.w.id]?.due)) kGrade(c.w.id, y); if (c.m && up(get().srs[c.m.key]?.due)) grade(c.m.key, y); else void bump({ review: 1 })
    const t = ok + (y ? 1 : 0); setOk(t); setF(false); setN(n + 1); if (n === list.length - 1) end(t)
  }
  return <><div className="row">{!flow && <button className="link back" onClick={() => go('home')}><Icon n="back" />離開</button>}<div className="grow"><Bar v={n / list.length} label="複習進度" /></div><span>{n + 1}／{list.length}</span></div>
    {!flip && (c.test || c.m?.zhja && !c.w) ? <div className="flash talk"><p className="muted">用日文說出來，再看答案</p><p className="sh-zh">{c.w ? c.w.lemma.zh : c.m!.zh}</p></div>
      : c.m?.key[0] === 's' ? <div className="flash talk"><p className="sh-zh">{c.m.zh}</p><p className={'f' + (c.m.front.length > 6 ? ' s' : '')}><Ruby m={c.m.front} /></p>{c.m.note && <p className="muted">{c.m.note}</p>}<div className="row wrap"><button onClick={say}><Icon n="play" fill />聽發音</button><HardBtn item={sentOf(c.m.front)!.item} /></div></div>
      : c.w ? <div className="kcard"><Picture p={c.w.pic} />{flip ? <WordFace w={c.w} /> : <><p className="pask">{askOf(c.w)}</p><p className="sh-zh">{c.w.lemma.zh}</p><p className="muted">用日文說出來，再看答案</p></>}</div>
      : <div className="flash"><p className="f" lang="ja">{c.k ?? (flip ? <Ruby m={c.m!.front} /> : parts(c.m!.front).map(p => p.text).join(''))}</p>{flip ? c.k ? <p className="sh-zh">{rom(c.k)}</p> : <><p lang="ja">{c.m!.kana}</p><p className="sh-zh">{c.m!.zh}</p>{c.m!.note && <p>{c.m!.note}</p>}</> : <p className="muted">{c.k ? '先說出讀音，再看答案' : '先說出讀音和意思，再看答案'}</p>}{flip && <button onClick={say}><Icon n="play" fill />聽發音</button>}</div>}
    {flip ? <div className="duo"><button onClick={() => answer(false)}>不記得</button><button className="main" onClick={() => answer(true)}>記得</button></div> : <button className="main wide" style={{ marginTop: 12 }} onClick={() => { setF(true); say() }}>看答案</button>}</>
}
export function ReviewAll() {
  const s = useStore(), k = useK(), { go } = useApp(), [list, setL] = useState(() => dueAll(get(), kget()).slice(0, 30)), [ok, setOk] = useState<number>(), left = dueAll(s, k).length
  if (list.length && ok === undefined) return <Cards list={list} end={setOk} />
  return <section className="result"><h1>{list.length ? '複習完成' : '目前沒有要複習的內容'}</h1><p>{list.length ? `${list.length} 張中記得 ${ok} 張。${left ? `還有 ${left} 張到期。` : ''}` : '學過的單字、句子和答錯的題目，到了該複習的日子就會出現在這裡。'}</p><div className="row wrap">{list.length > 0 && left > 0 && <button className="main" onClick={() => { setL(dueAll(get(), kget()).slice(0, 30)); setOk(undefined) }}>繼續複習</button>}<button onClick={() => go('home')}>回首頁</button></div><HardLink /></section>
}
