/** 延伸閱讀：單字卡、短句卡和單元頁共用，預設收起 */
import raw from './content/extra.txt?raw'
import { parseExtra } from './lib/extra.ts'
import { parts } from './lib/japanese.ts'
import { play, stop, useSpeech } from './lib/speech.ts'
import { Icon, Ruby } from './ui.tsx'

const { extras, errors } = parseExtra(raw)
if (errors.length) console.warn(errors)
/** at：單元（theme-count、g-g1…）、單字或短句。主題頁會傳入裡面所有的字 */
export function Extras({ at }: { at: string[] }) {
  const sp = useSpeech(), a = extras.filter(x => x.at.some(y => at.includes(y)))
  if (!a.length) return null
  return <section className="extra" aria-label="延伸閱讀"><h2>延伸閱讀</h2>{a.map(x => <details key={x.id}><summary>{x.title}</summary>
    {x.text.map(t => <p key={t}>{parts(t).map((p, i) => p.ruby ? <ruby key={i} lang="ja">{p.text}<rt>{p.ruby}</rt></ruby> : p.text)}</p>)}
    <ul>{x.ex.map((e, i) => { const key = `${x.id}-${i}`, on = sp.playing && sp.key === key; return <li key={key}><button className="ic" aria-label={(on ? '停止：' : '播放：') + e.say} onClick={() => on ? stop() : void play([{ key, text: e.say }])}><Icon n={on ? 'pause' : 'play'} fill={!on} /></button><span><span className="xj"><Ruby m={e.m} /></span><span className="muted">{e.zh}</span></span></li> })}</ul></details>)}</section>
}
