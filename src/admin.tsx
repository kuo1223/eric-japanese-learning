/** 管理者用：輸入密碼後閱讀私人教材。離開這一頁就會再鎖上 */
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import sealed from './content/private.json'
import { C } from './lib/data.ts'
import { surfaceOf } from './lib/japanese.ts'
import { sentItem } from './lib/listen.ts'
import { parsePrivate, unseal } from './lib/private.ts'
import { stop } from './lib/speech.ts'
import { useStore } from './lib/store.ts'
import { Recite } from './recite.tsx'
import { ListenBtns, ListenView, PlayBar, ReadOpts, Ruby, Seg, SentenceRow } from './ui.tsx'

export function AdminPage() {
  const [text, setText] = useState('')
  useEffect(() => stop, [])
  return text ? <Private text={text} lock={() => { stop(); setText('') }} /> : <Pin done={setText} />
}
function Pin({ done }: { done: (text: string) => void }) {
  const [v, setV] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy || v.length < 4) return
    setBusy(true); const t = await unseal(sealed, v).catch(() => undefined); setBusy(false)
    if (t) done(t); else { setErr('密碼不對，請再試一次。'); setV('') }
  }
  return <><h1>管理者用</h1><p>請輸入四位數密碼。</p>
    <form className="form" onSubmit={submit}><label>密碼<input id="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus value={v} onChange={e => { setV(e.target.value.replace(/\D/g, '')); setErr('') }} /></label>
      {err && <p className="err" role="alert">{err}</p>}<button className="main wide" disabled={v.length < 4 || busy}>{busy ? '開啟中' : '進入'}</button></form></>
}
function Private({ text, lock }: { text: string; lock: () => void }) {
  const s = useStore(), d = useMemo(() => parsePrivate(text, C.lex), [text]), [tab, setTab] = useState<'read' | 'recite'>('read'), [mask, setM] = useState(false), [seen, setSeen] = useState<Record<string, 1>>({})
  const hear = d.sentences.map(x => sentItem(x.tokens, x.zh))
  return <ListenView id="priv" name={d.zh || surfaceOf(d.title)} items={hear}><h1><Ruby m={d.title} off={!s.settings.ruby} /></h1>{d.zh && <p className="muted">{d.zh}</p>}
    <Seg label="學習方式" value={tab} set={v => { stop(); setTab(v) }} items={[['read', '閱讀'], ['recite', '背誦']]} />
    {tab === 'recite' ? <><Recite list={d.sentences} /><ReadOpts only="kana" /></> : <>
    <div className="row wrap"><ListenBtns id="priv" items={hear} /></div>
    <ReadOpts><button aria-pressed={mask} onClick={() => { setM(!mask); setSeen({}) }}>聽力測驗</button></ReadOpts>
    <div className="story">{d.sentences.map(x => <SentenceRow key={x.id} s={x} mask={mask && !seen[x.id]} onMask={() => setSeen({ ...seen, [x.id]: 1 })} />)}</div>
    <PlayBar sentences={d.sentences.map(x => ({ key: x.id, tokens: x.tokens }))} /></>}
    <div className="row wrap end"><button onClick={lock}>鎖上</button></div></ListenView>
}
