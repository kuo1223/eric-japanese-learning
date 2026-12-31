/** 圖：插圖、重複數量、數字、色塊、星期、月份、日期、時鐘 */
import type { Pic } from './parse.ts'
const HAS = new Set(__PICS__)
/* 首頁也會用到這些圖，路徑依目前在哪個網頁決定 */
const DIR = /\/kotoba(\/|$)/.test(location.pathname) ? './' : './kotoba/'
const Img = ({ i, alt }: { i: string; alt: string }) => <img src={`${DIR}${i}.webp`} alt={alt} width="480" height="480" loading="lazy" />
function Clock({ h, m }: { h: number; m: number }) {
  const at = (deg: number, r: number) => [50 + r * Math.sin(deg * Math.PI / 180), 50 - r * Math.cos(deg * Math.PI / 180)], [hx, hy] = at(h % 12 * 30 + m / 2, 21), [mx, my] = at(m * 6, 32)
  return <svg viewBox="0 0 100 100" className="fit" aria-hidden="true"><circle cx="50" cy="50" r="47" fill="#fffdf6" stroke="#3b3a37" strokeWidth="3" />{Array.from({ length: 12 }, (_, i) => { const [x, y] = at((i + 1) * 30, 38); return <text key={i} x={x} y={y + 3.4} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#3b3a37">{i + 1}</text> })}<g stroke="#3b3a37" strokeLinecap="round"><line x1="50" y1="50" x2={mx} y2={my} strokeWidth="2.6" /><line x1="50" y1="50" x2={hx} y2={hy} strokeWidth="5" stroke="#d2452f" /></g><circle cx="50" cy="50" r="3.4" fill="#3b3a37" /></svg>
}
const Cal = ({ head, big, day }: { head: string; big: string; day?: number }) => <span className="cal"><i>{head}</i><b>{big}</b>{day && <span className="cg">{Array.from({ length: 31 }, (_, i) => <u key={i} className={i + 1 === day ? 'on' : ''} />)}</span>}</span>
const Half = ({ pm }: { pm: boolean }) => <svg viewBox="0 0 100 100" className="fit" aria-hidden="true"><path d="M8 66A42 42 0 0 1 92 66" fill="none" stroke="#d9d2c2" strokeWidth="5" strokeDasharray="2 7" strokeLinecap="round" /><path d={pm ? 'M50 24A42 42 0 0 1 92 66' : 'M8 66A42 42 0 0 1 50 24'} fill="none" stroke="#f0a02c" strokeWidth="6" strokeLinecap="round" /><circle cx={pm ? 80 : 20} cy="36" r="9" fill="#f6c02f" /><line x1="4" x2="96" y1="70" y2="70" stroke="#3b3a37" strokeWidth="2.5" /><g fontSize="9" fontWeight="600" fill="#3b3a37" textAnchor="middle"><text x="50" y="17">12:00</text><text x="50" y="88">{pm ? '12:00 到 24:00' : '0:00 到 12:00'}</text></g></svg>
const WD = '日一二三四五六'
export function Picture({ p, alt = '' }: { p: Pic; alt?: string }) {
  const box = (c: React.ReactNode, a: string, k = '') => <span className={'pic' + k} role="img" aria-label={alt || a}>{c}</span>
  if (p.tag) return box(<><Img i={p.img!} alt="" /><b className="ptag">{p.tag}</b></>, p.tag, ' tg')
  if (p.num !== undefined) return box(<span className="nm"><b>{p.num.toLocaleString('en-US')}</b>{p.num <= 10 && <span className="dots">{Array.from({ length: p.num }, (_, i) => <i key={i} />)}</span>}</span>, String(p.num))
  if (p.label) return box(<span className={'nm ico' + (/\d/.test(p.label) ? '' : ' lg')}><i>{p.icon}</i><b>{p.label}</b></span>, p.label)
  if (p.icon) return box(<span className="emo">{p.icon}</span>, '圖示')
  if (p.month) return box(<Cal head={p.month + '月'} big={String(p.month)} />, p.month + ' 月')
  if (p.day) return box(<Cal head="日期" big={String(p.day)} day={p.day} />, p.day + ' 號')
  if (p.clock) return box(<Clock h={p.clock[0]} m={p.clock[1]} />, `${p.clock[0]} 點${p.clock[1] ? '半' : ''}`)
  if (p.half) return box(<Half pm={p.half === 'pm'} />, p.half === 'pm' ? '下午' : '上午')
  if (p.week !== undefined) return p.img && HAS.has(p.img) && HAS.has('12-1') ? <span className="pic t1"><Img i={p.img} alt={alt || '週' + WD[p.week]} /><span className="wk">週{WD[p.week]}</span></span> : box(<span className="cal"><i>星期</i><b>週{WD[p.week]}</b><span className="cg w">{Array.from({ length: 7 }, (_, i) => <u key={i} className={i === p.week ? 'on' : ''} />)}</span></span>, '週' + WD[p.week])
  return <span className={'pic t' + (p.times ?? 1) + (p.note ? ' cp' : '')}>{Array.from({ length: p.times ?? 1 }, (_, i) => <Img key={i} i={p.img!} alt={i ? '' : alt} />)}{p.color && <span className="sw" style={{ background: p.color }} />}{p.note && <span className="cap">{p.note}</span>}</span>
}
