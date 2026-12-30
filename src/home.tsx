/** 歡迎頁，也是學習儀表板：今天做什麼、強項弱項、整體進度 */
import { useMemo } from 'react'
import { COURSES, readings } from './lib/data.ts'
import { dayKey, useStore } from './lib/store.ts'
import { lineOf, play, stop, useSpeech } from './lib/speech.ts'
import { useK } from './kotoba/store.ts'
import { HardLink } from './hard.tsx'
import { total, useReady } from './exam.tsx'
import { next } from './pages.tsx'
import { dueAll } from './review.tsx'
import { checkDue, dayAll, doneToday, known, need, nextDay, plan, resources, skills, streak, sum, totals } from './stats.ts'
import { Car, CarBtn, dayName, stepName } from './today.tsx'
import { Bar, Icon, useApp } from './ui.tsx'

const mins = (sec: number) => sec < 3600 ? `${Math.floor(sec / 60)} 分鐘` : `${Math.floor(sec / 3600)} 小時 ${Math.floor(sec % 3600 / 60)} 分`
const hello = (h = new Date().getHours()) => h >= 4 && h < 11 ? 'おはようございます' : h >= 11 && h < 18 ? 'こんにちは' : 'こんばんは'
const TONE = { good: '強項', ok: '穩定', weak: '弱項', '': '資料不足' }

export function Home() {
  const s = useStore(), k = useK(), { go } = useApp(), t = dayAll(s, k), n = next(s), sp = useSpeech(), nx = nextDay(s), did = doneToday(s), st = streak(s, k), d = useMemo(() => dueAll(s, k).length, [s.srs, k.srs, k.kana, s.custom])
  const pool = readings.filter(r => r.course === (s.settings.level === 'kana' ? 'n5' : s.settings.level)), day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), list = pool.length ? pool : readings, r = list[day % list.length]
  const p = Math.min(1, t.sec / (s.settings.goal * 60)), on = sp.playing && sp.key.startsWith(r.id + '-'), half = nx && s.path.at === nx.id, chk = checkDue(s), ready = useReady()
  return <Car>
    <section className="hero"><div className="ring" style={{ '--p': p * 360 + 'deg' } as React.CSSProperties}><div><b>{Math.floor(t.sec / 60)}</b><span>／{s.settings.goal} 分鐘</span></div></div>
      <div><h1 lang="ja">{hello()}</h1><p>{did.length ? '今天的份完成了，辛苦了。' : nx ? `今天是${dayName(nx)}。` : '四週主線走完了。'}</p><p className="muted">{st ? `已連續學習 ${st} 天` : '今天學一分鐘就開始計算連續天數'}</p></div></section>
    {nx ? <button className={'next go' + (did.length ? ' calm' : '')} onClick={() => go('today')}><span className="muted">{did.length ? '想多學一點' : `第 ${nx.w} 週：${plan.weeks[nx.w - 1].zh}`}</span><strong>{did.length ? `先學${dayName(nx)}` : half ? '繼續今天的 10 分鐘' : '今天的 10 分鐘'}</strong><span>{[...(d ? [`複習 ${Math.min(d, 12)} 張`] : []), ...nx.steps.map(stepName), nx.mission ? '開口任務' : '開口說'].join('、')}</span></button>
      : <button className="next go" onClick={() => go('talk')}><span className="muted">主線完成</span><strong>練開口說</strong><span>從學過的句子出題</span></button>}
    <div className="duo"><button className="lg" onClick={() => go('today-quick')}><Icon n="practice" />3 分鐘複習{d ? `（${d}）` : ''}</button><CarBtn cls="lg" /></div>
    <section className="pick"><h2>自己選內容</h2><div>{[['./kotoba/index.html#kana', 'kana', '五十音'], ['./kotoba/index.html#home', 'kids', '單字'], ['./kotoba/index.html#grammar', 'course', '文法'], ['#course', 'practice', '會話短文']].map(([to, i, n]) => <a key={n} href={to}><Icon n={i} />{n}</a>)}</div></section>
    {chk && <button className="card chk" onClick={() => go('check')}><b>第 {chk.w.n} 週抽查</b><span>學完 {chk.days} 天了，用 10 題看看還記得多少</span></button>}
    {(() => { const l = s.tests.at(-1); return ready && !chk && (l ? Date.now() - l.at > 28 * 864e5 : !nx) && <button className="card chk" onClick={() => go('exam')}><b>階段測驗</b><span>{l ? '上次測驗滿四週了，再考一次看看進步多少' : '四週主線走完了，用 20 題看看學到多少'}</span></button> })()}
    <Resources /><Skills /><Progress />
    <section><h2>學習紀錄</h2><Stats /></section><HardLink />
    <section><h2>自由學習</h2><button className="next calm" onClick={() => go('lesson-' + n.id)}><span className="muted">{s.last === n.id ? '繼續上次課程' : '下一課'}｜{COURSES.find(c => c.id === n.course)!.name}</span><strong lang={n.kind === 'kana' ? undefined : 'ja'}>{n.title}</strong><span>{n.zh}</span></button>
      <div className="duo"><button className="card" onClick={() => go(d ? 'review' : 'words')}><b className="num">{d}</b><span>待複習{d ? '' : '，目前都完成了'}</span></button><button className="card" onClick={() => go(Object.keys(s.wrong).length ? 'quiz-wrong' : 'practice')}><b className="num">{Object.keys(s.wrong).length}</b><span>錯題重練</span></button></div></section>
    <section><h2>今日短文</h2><div className="today"><div><strong lang="ja">{r.title}</strong><p>{r.zh}</p><p lang="ja" className="muted">{r.sentences[0].text}</p></div><div className="row"><button className="main" onClick={() => on ? stop() : play(r.sentences.map(x => lineOf(x.id, x.tokens)))}><Icon n={on ? 'pause' : 'play'} fill={!on} />{on ? '停止' : '快速播放'}</button><button onClick={() => go('lesson-' + r.id)}>閱讀</button></div></div></section>
    <a className="kbox" href="./kotoba/index.html"><img src="./kotoba/hero.webp" alt="" width="1200" height="800" loading="lazy" /><span><strong>五十音・單字・文法</strong><span>看圖學日常日文</span></span></a>
  </Car>
}
function Resources() {
  return <section className="res"><h2>學習資源</h2><p>總單字量<b>{resources.words}</b>個</p>
    <dl>{resources.rest.map(x => <div key={x.name}><dt>{x.name}</dt><dd>{x.n}<small>{x.unit}</small></dd></div>)}</dl></section>
}
function Skills() {
  const s = useStore(), k = useK(), { go } = useApp(), a = skills(s, k), known = a.filter(x => x.tone), by = [...known].sort((x, y) => x.pct - y.pct), low = by[0]?.pct < 85 ? by[0] : undefined, top = by.at(-1)
  const open = (to: string) => { if (to.startsWith('kotoba:')) { stop(); location.href = './kotoba/index.html#' + to.slice(7) } else go(to) }
  return <section className="skills"><h2>強項和弱項</h2>
    {known.length ? <p className="box">{top!.tone === 'good' && <>最強的是<b>{top!.name}</b>。</>}{low ? <>目前要加強<b>{low.name}</b>：{low.tip}</> : '目前沒有明顯的弱項，照進度走就好。'}{low && <button onClick={() => open(low.to)}>{low.act}</button>}</p> : <p className="muted">每一項練滿 10 題，就會開始顯示強弱。</p>}
    <ul>{a.map(x => <li key={x.id}><span>{x.name}</span>{x.tone ? <Bar v={x.pct / 100} label={x.name + '答對率'} /> : <small className="muted">再練 {need(x)} 題</small>}<b>{x.tone ? x.pct + '%' : ''}</b><span className={'tone ' + x.tone}>{TONE[x.tone]}</span></li>)}</ul>{known.length > 0 && <p className="muted">看最近 50 題的答對率。85% 以上是強項，不到 70% 是弱項。</p>}</section>
}
function Progress() {
  const s = useStore(), k = useK(), { go } = useApp(), nx = nextDay(s)
  return <section><h2>整體進度</h2><div className="wk4">{plan.weeks.map(w => <div key={w.n} className={nx?.w === w.n ? 'cur' : ''}><span><b>第 {w.n} 週</b>　{w.zh}</span><span className="dots6" role="img" aria-label={`完成 ${w.days.filter(d => s.path.done[d.id]).length}／${w.days.length} 天`}>{w.days.map(d => <i key={d.id} className={s.path.done[d.id] ? 'ok' : d === nx ? 'now' : ''} />)}</span></div>)}</div>
    <ul className="prog">{totals(s, k).slice(1).map(x => <li key={x.name}><span>{x.name}</span><Bar v={x.v / x.of} label={x.name + '進度'} /><span>{x.v}／{x.of} {x.unit}</span></li>)}</ul><button onClick={() => go('plan')}>看完整進度表{s.tests.length > 0 && `（最近測驗 ${total(s.tests.at(-1)!)} 分）`}</button></section>
}
function Stats() {
  const s = useStore(), k = useK(), days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { d, sec: s.days[dayKey(d)]?.sec ?? 0 } }), max = Math.max(s.settings.goal * 60, ...days.map(x => x.sec))
  return <><dl className="stats"><div><dt>累積學習</dt><dd>{mins(sum(s, k, 'sec'))}</dd></div><div><dt>累計答對</dt><dd>{sum(s, k, 'right')} 題</dd></div><div><dt>熟悉單字</dt><dd>{known(s, k)} 個</dd></div><div><dt>連續學習</dt><dd>{streak(s, k)} 天</dd></div></dl>
    <div className="week" role="img" aria-label={'最近七天：' + days.map(x => `${x.d.getMonth() + 1}月${x.d.getDate()}日 ${Math.floor(x.sec / 60)} 分鐘`).join('、')}>{days.map((x, i) => <div key={i}><span>{x.sec ? Math.ceil(x.sec / 60) : ''}</span><i style={{ height: x.sec ? Math.max(4, x.sec / max * 70) : 2 }} /><small>{'日一二三四五六'[x.d.getDay()]}</small></div>)}</div><p className="muted">最近七天的學習分鐘數，五十音、單字和文法也算在內。單字連續答對三次複習，列為熟悉。</p></>
}
