/** 管理者用：輸入密碼後閱讀私人教材。內容和密碼只存在這台裝置，離開這一頁就會再鎖上 */
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { C } from './lib/data.ts'
import { surfaceOf } from './lib/japanese.ts'
import { sentItem } from './lib/listen.ts'
import { newSalt, parsePrivate, pinHash } from './lib/private.ts'
import { stop } from './lib/speech.ts'
import { get, set, useStore } from './lib/store.ts'
import { ListenBtns, ListenView, PlayBar, ReadOpts, Ruby, SentenceRow, useApp } from './ui.tsx'

export function AdminPage() {
  const has = !!useStore().priv.pin, [open, setOpen] = useState(false)
  useEffect(() => stop, [])
  return open && has ? <Private lock={() => setOpen(false)} /> : <Pin key={String(has)} first={!has} done={() => setOpen(true)} />
}
function Pin({ first, done }: { first: boolean; done: () => void }) {
  const { toast } = useApp(), [v, setV] = useState(''), [err, setErr] = useState(''), [wipe, setWipe] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!/^\d{4}$/.test(v)) return setErr('請輸入四位數字。')
    const p = get().priv
    if (first) { const salt = newSalt(); await set({ priv: { ...p, salt, pin: await pinHash(v, salt) } }); return done() }
    if (await pinHash(v, p.salt) === p.pin) done(); else { setErr('密碼不對，請再試一次。'); setV('') }
  }
  return <><h1>管理者用</h1><p>{first ? '第一次在這台裝置使用，請設定四位數密碼。' : '請輸入四位數密碼。'}</p>
    <form className="form" onSubmit={submit}><label>{first ? '設定密碼' : '密碼'}<input id="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus value={v} onChange={e => { setV(e.target.value.replace(/\D/g, '')); setErr('') }} /></label>
      {err && <p className="err" role="alert">{err}</p>}<button className="main wide" disabled={v.length < 4}>{first ? '設定並進入' : '進入'}</button></form>
    {!first && (wipe ? <div className="box"><p>密碼無法找回。重新設定會清除這台裝置上的私人教材，之後要再貼一次內容碼。</p><div className="row"><button onClick={() => { const o = get().priv; void set({ priv: { pin: '', salt: '', text: '' } }); toast('已清除', () => set({ priv: o })) }}>清除並重新設定</button><button onClick={() => setWipe(false)}>取消</button></div></div> : <button className="link" onClick={() => setWipe(true)}>忘記密碼</button>)}</>
}
function Private({ lock }: { lock: () => void }) {
  const s = useStore(), text = s.priv.text, d = useMemo(() => text ? parsePrivate(text, C.lex) : undefined, [text]), [edit, setEdit] = useState(false), [mask, setM] = useState(false), [seen, setSeen] = useState<Record<string, 1>>({})
  if (!d || edit) return <Paste close={d && (() => setEdit(false))} lock={lock} />
  const hear = d.sentences.map(x => sentItem(x.tokens, x.zh))
  return <ListenView id="priv" name={d.zh || surfaceOf(d.title)} items={hear}><h1><Ruby m={d.title} off={!s.settings.ruby} /></h1>{d.zh && <p className="muted">{d.zh}</p>}
    <div className="row wrap"><ListenBtns id="priv" items={hear} /></div>
    <ReadOpts><button aria-pressed={mask} onClick={() => { setM(!mask); setSeen({}) }}>聽力測驗</button></ReadOpts>
    <div className="story">{d.sentences.map(x => <SentenceRow key={x.id} s={x} mask={mask && !seen[x.id]} onMask={() => setSeen({ ...seen, [x.id]: 1 })} />)}</div>
    <div className="row wrap end"><button onClick={() => { stop(); setEdit(true) }}>更換內容</button><button onClick={lock}>鎖上</button></div>
    <PlayBar sentences={d.sentences.map(x => ({ key: x.id, tokens: x.tokens }))} /></ListenView>
}
function Paste({ close, lock }: { close?: () => void; lock: () => void }) {
  const { toast } = useApp(), [v, setV] = useState(''), [err, setErr] = useState<string[]>([])
  const save = () => { const d = parsePrivate(v, C.lex); if (d.errors.length) return setErr(d.errors); void set({ priv: { ...get().priv, text: v.trim() } }); toast('已存在這台裝置'); close?.() }
  return <><h1>{close ? '更換內容' : '放入內容'}</h1><p>把整段內容碼貼到下面。內容只存在這台裝置，不會上傳到網站。</p>
    <label>內容碼<textarea id="priv-text" rows={8} autoCapitalize="off" autoCorrect="off" spellCheck={false} value={v} onChange={e => { setV(e.target.value); setErr([]) }} /></label>
    {err.length > 0 && <div className="err" role="alert">沒有儲存。貼上的文字可能不完整，請從第一行到最後一行全部複製，再貼一次。<details><summary>有問題的地方（{err.length}）</summary>{err.slice(0, 5).map((x, i) => <p key={i}>{x}</p>)}</details></div>}
    <div className="row wrap"><button className="main" disabled={!v.trim()} onClick={save}>儲存</button>{close ? <button onClick={close}>取消</button> : <button onClick={lock}>鎖上</button>}</div></>
}
