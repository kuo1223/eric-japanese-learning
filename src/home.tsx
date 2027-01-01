/** 歡迎頁，也是學習儀表板：今天做什麼、日語小常識、日本冷門地名，其他資訊摺疊起來，想看再點開 */
import { useMemo, type ReactNode } from 'react'
import { readings } from './lib/data.ts'
import { dayKey, useStore } from './lib/store.ts'
import { lineOf, play, stop, useSpeech } from './lib/speech.ts'
import { useK } from './kotoba/store.ts'
import { PlaceCard, TipCard } from './tips.tsx'
import { phraseThemes, themes, wordThemes } from './kotoba/content.ts'
import { units } from './kotoba/kana.tsx'
import { Picture } from './kotoba/picture.tsx'
import type { PDay } from './lib/plan.ts'
import { total, useReady } from './exam.tsx'
import { next } from './pages.tsx'
import { dueAll } from './review.tsx'
import { checkDue, dayAll, doneToday, known, need, nextDay, plan, resources, skills, streak, sum, totals } from './stats.ts'
import { Car, CarBtn, dayName, stepName } from './today.tsx'
import { Bar, Icon, useApp } from './ui.tsx'

const mins = (sec: number) => sec < 3600 ? `${Math.floor(sec / 60)} 分鐘` : `${Math.floor(sec / 3600)} 小時 ${Math.floor(sec % 3600 / 60)} 分`
const hello = (h = new Date().getHours()) => h >= 4 && h < 11 ? 'おはようございます' : h >= 11 && h < 18 ? 'こんにちは' : 'こんばんは'
const TONE = { good: '強項', ok: '穩定', weak: '弱項', '': '資料不足' }

const cover = wordThemes.find(t => t.id === 'food')!.cover, phraseCover = phraseThemes[0].cover
/** 摺疊區：平常只看到名稱和一句摘要，點開才顯示內容 */
function Fold({ icon, name, hint, children }: { icon: string; name: string; hint: string; children: ReactNode }) {
  return <details className="fold"><summary><Icon n={icon} /><b>{name}</b><span className="muted">{hint}</span></summary><div>{children}</div></details>
}
/** 今天會學到的東西，先用圖看一眼：有單字就放插圖，沒有就放假名 */
function Peek({ d }: { d: PDay }) {
  const w = d.steps.filter(x => x.t === 'words').flatMap(x => themes.find(t => t.id === x.id)!.words.slice(x.a - 1, x.b)).slice(0, 4)
  const c = w.length ? [] : d.steps.filter(x => x.t === 'kana').flatMap(x => units.find(u => u.id === x.id)!.rows.flatMap(y => y.items)).slice(0, 4)
  return w.length + c.length ? <span className="peek" aria-hidden="true">{w.map(x => <Picture key={x.id} p={x.pic} />)}{c.map(x => <span className="pic" key={x.k}><b lang="ja">{x.k}</b></span>)}</span> : null
}

export function Home() {
  const s = useStore(), k = useK(), { go } = useApp(), t = dayAll(s, k), n = next(s), sp = useSpeech(), nx = nextDay(s), did = doneToday(s), st = streak(s, k), d = useMemo(() => dueAll(s, k).length, [s.srs, k.srs, k.kana, s.custom])
  const pool = readings.filter(r => r.course === (s.settings.level === 'kana' ? 'n5' : s.settings.level)), day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), list = pool.length ? pool : readings, r = list[day % list.length]
  const p = Math.min(1, t.sec / (s.settings.goal * 60)), on = sp.playing && sp.key.startsWith(r.id + '-'), half = nx && s.path.at === nx.id, chk = checkDue(s), ready = useReady(), hard = Object.keys(s.hard).length, wrong = Object.keys(s.wrong).length
  const rank = skills(s, k).filter(x => x.tone).sort((x, y) => x.pct - y.pct), low = rank[0]?.pct < 85 ? rank[0] : undefined, best = rank.at(-1)
  return <Car>
    <section className="hero"><div className="ring" style={{ '--p': p * 360 + 'deg' } as React.CSSProperties}><div><b>{Math.floor(t.sec / 60)}</b><span>／{s.settings.goal} 分鐘</span></div></div>
      <div><h1 lang="ja">{hello()}</h1><p>{did.length ? '今天的份完成了，辛苦了。' : nx ? `今天是${dayName(nx)}。` : '主線走完了。'}</p><p className="muted">{st ? `已連續學習 ${st} 天` : '今天學一分鐘就開始計算連續天數'}</p></div></section>
    {nx ? <button className={'next go' + (did.length ? ' calm' : '')} onClick={() => go('today')}><span className="muted">{did.length ? '想多學一點' : `第 ${nx.w} 週：${plan.weeks[nx.w - 1].zh}`}</span><strong>{did.length ? `先學${dayName(nx)}` : half ? '繼續今天的 10 分鐘' : '今天的 10 分鐘'}</strong><span>{[...(d ? [`複習 ${Math.min(d, 12)} 張`] : []), ...nx.steps.map(stepName), nx.mission ? '開口任務' : '開口說'].join('、')}</span><Peek d={nx} /></button>
      : <button className="next go" onClick={() => go('talk')}><span className="muted">主線完成</span><strong>練開口說</strong><span>從學過的句子出題</span></button>}
    <div className="quick"><button onClick={() => go('lesson-' + n.id)}><Icon n="course" /><b>{s.last === n.id ? '繼續上次' : '下一課'}</b><small>{n.zh}</small></button><button onClick={() => go('hard')}><Icon n="star" /><b>複習不熟</b><small>{hard ? `${hard} 個字詞` : '目前沒有'}</small></button><CarBtn tile /></div>
    {chk && <button className="card chk" onClick={() => go('check')}><b>第 {chk.w.n} 週抽查</b><span>學完 {chk.days} 天了，用 10 題看看還記得多少</span></button>}
    {(() => { const l = s.tests.at(-1); return ready && !chk && (l ? Date.now() - l.at > 28 * 864e5 : !nx) && <button className="card chk" onClick={() => go('exam')}><b>階段測驗</b><span>{l ? '上次測驗滿四週了，再考一次看看進步多少' : '主線走完了，用 20 題看看學到多少'}</span></button> })()}
    <TipCard />
    <PlaceCard />
    <section className="pick"><h2>自己選內容</h2><div>{[['./kotoba/index.html#kana', '五十音', <span className="pic"><b lang="ja">あ</b></span>], ['./kotoba/index.html#home', '單字', <Picture p={cover} />], ['./kotoba/index.html#grammar', '文法', <span className="pic"><b lang="ja">です</b></span>], ['./kotoba/index.html#phrases', '短句', <Picture p={phraseCover} />], ['#course', '會話短文', <Picture p={{ img: '40-6' }} />]].map(([to, n, pic]) => <a key={n as string} href={to as string}>{pic}{n}</a>)}</div></section>
    <a className="guidel" href="./guide/index.html"><Icon n="course" /><b>本站使用介紹</b><span className="muted">第一次來，先看這裡</span></a>
    <section className="folds">
      <Fold icon="practice" name="更多練習" hint={d ? `${d} 張待複習` : '複習都完成了'}><div className="duo"><button className="card" onClick={() => go('today-quick')}><b className="num">{d}</b><span>3 分鐘複習</span></button><button className="card" onClick={() => go(wrong ? 'quiz-wrong' : 'practice')}><b className="num">{wrong}</b><span>錯題重練</span></button></div></Fold>
      <Fold icon="chart" name="整體進度" hint={nx ? dayName(nx) : '主線已走完'}><Progress /></Fold>
      <Fold icon="star" name="強項和弱項" hint={low ? `加強${low.name}` : best ? `最強${best.name}` : '練滿 10 題後顯示'}><Skills /></Fold>
      <Fold icon="check" name="學習紀錄" hint={`累積 ${mins(sum(s, k, 'sec'))}`}><Stats /></Fold>
      <Fold icon="play" name="今日短文" hint={r.zh}><div className="today"><div><strong lang="ja">{r.title}</strong><p>{r.zh}</p><p lang="ja" className="muted">{r.sentences[0].text}</p></div><div className="row"><button className="main" onClick={() => on ? stop() : play(r.sentences.map(x => lineOf(x.id, x.tokens, x.who)))}><Icon n={on ? 'pause' : 'play'} fill={!on} />{on ? '停止' : '快速播放'}</button><button onClick={() => go('lesson-' + r.id)}>閱讀</button></div></div></Fold>
      <Fold icon="words" name="學習資源" hint={`${resources.words} 個單字`}><Resources /></Fold>
    </section>
  </Car>
}
function Resources() {
  return <div className="res"><p>總單字量<b>{resources.words}</b>個</p>
    <dl>{resources.rest.map(x => <div key={x.name}><dt>{x.name}</dt><dd>{x.n}<small>{x.unit}</small></dd></div>)}</dl></div>
}
function Skills() {
  const s = useStore(), k = useK(), { go } = useApp(), a = skills(s, k), known = a.filter(x => x.tone), by = [...known].sort((x, y) => x.pct - y.pct), low = by[0]?.pct < 85 ? by[0] : undefined, top = by.at(-1)
  const open = (to: string) => { if (to.startsWith('kotoba:')) { stop(); location.href = './kotoba/index.html#' + to.slice(7) } else go(to) }
  return <div className="skills">
    {known.length ? <p className="box">{top!.tone === 'good' && <>最強的是<b>{top!.name}</b>。</>}{low ? <>目前要加強<b>{low.name}</b>：{low.tip}</> : '目前沒有明顯的弱項，照進度走就好。'}{low && <button onClick={() => open(low.to)}>{low.act}</button>}</p> : <p className="muted">每一項練滿 10 題，就會開始顯示強弱。</p>}
    <ul>{a.map(x => <li key={x.id}><span>{x.name}</span>{x.tone ? <Bar v={x.pct / 100} label={x.name + '答對率'} /> : <small className="muted">再練 {need(x)} 題</small>}<b>{x.tone ? x.pct + '%' : ''}</b><span className={'tone ' + x.tone}>{TONE[x.tone]}</span></li>)}</ul>{known.length > 0 && <p className="muted">看最近 50 題的答對率。85% 以上是強項，不到 70% 是弱項。</p>}</div>
}
function Progress() {
  const s = useStore(), k = useK(), { go } = useApp(), nx = nextDay(s)
  return <><div className="wk4">{plan.weeks.map(w => <div key={w.n} className={nx?.w === w.n ? 'cur' : ''}><span><b>第 {w.n} 週</b>　{w.zh}</span><span className="dots6" role="img" aria-label={`完成 ${w.days.filter(d => s.path.done[d.id]).length}／${w.days.length} 天`}>{w.days.map(d => <i key={d.id} className={s.path.done[d.id] ? 'ok' : d === nx ? 'now' : ''} />)}</span></div>)}</div>
    <ul className="prog">{totals(s, k).slice(1).map(x => <li key={x.name}><span>{x.name}</span><Bar v={x.v / x.of} label={x.name + '進度'} /><span>{x.v}／{x.of} {x.unit}</span></li>)}</ul><button onClick={() => go('plan')}>看完整進度表{s.tests.length > 0 && `（最近測驗 ${total(s.tests.at(-1)!)} 分）`}</button></>
}
function Stats() {
  const s = useStore(), k = useK(), days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { d, sec: s.days[dayKey(d)]?.sec ?? 0 } }), max = Math.max(s.settings.goal * 60, ...days.map(x => x.sec))
  return <><dl className="stats"><div><dt>累積學習</dt><dd>{mins(sum(s, k, 'sec'))}</dd></div><div><dt>累計答對</dt><dd>{sum(s, k, 'right')} 題</dd></div><div><dt>熟悉單字</dt><dd>{known(s, k)} 個</dd></div><div><dt>連續學習</dt><dd>{streak(s, k)} 天</dd></div></dl>
    <div className="week" role="img" aria-label={'最近七天：' + days.map(x => `${x.d.getMonth() + 1}月${x.d.getDate()}日 ${Math.floor(x.sec / 60)} 分鐘`).join('、')}>{days.map((x, i) => <div key={i}><span>{x.sec ? Math.ceil(x.sec / 60) : ''}</span><i style={{ height: x.sec ? Math.max(4, x.sec / max * 70) : 2 }} /><small>{'日一二三四五六'[x.d.getDay()]}</small></div>)}</div><p className="muted">最近七天的學習分鐘數，五十音、單字和文法也算在內。單字連續答對三次複習，列為熟悉。</p></>
}
