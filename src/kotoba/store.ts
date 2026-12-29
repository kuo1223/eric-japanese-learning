/** 基礎單字與基礎文法的進度。獨立資料庫，不影響日文日和；語音、字級等設定則共用 */
import { useSyncExternalStore } from 'react'
import { dayKey, dueIn, GAP } from '../lib/store.ts'
export interface Srs { box: number; due: number; right: number; wrong: number }
export interface KState { srs: Record<string, Srs>; done: Record<string, number>; days: Record<string, { right: number; total: number }>; last: string; gram: Record<string, { at: number; best: number }>; glast: string }
export const empty = (): KState => ({ srs: {}, done: {}, days: {}, last: '', gram: {}, glast: '' })
const DB = 'kotoba-shogakko'; let st = empty(), db: IDBDatabase | undefined; export let kError = ''
const subs = new Set<() => void>(), emit = () => subs.forEach(f => f())
export async function kInit() {
  try {
    db = await new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
    st = { ...empty(), ...await new Promise<object>((ok, no) => { const r = db!.transaction('s').objectStore('s').get('all'); r.onsuccess = () => ok(r.result ?? {}); r.onerror = () => no(r.error) }) }
  } catch { kError = '這個瀏覽器目前無法儲存進度，請關閉無痕模式。' }
}
export const kget = () => st
export function kset(p: Partial<KState>) {
  st = { ...st, ...p }; emit()
  try { const t = db?.transaction('s', 'readwrite'); t?.objectStore('s').put(st, 'all'); if (t) t.onerror = t.onabort = () => { kError = '剛才的進度沒有存成功，請先匯出備份。'; emit() } } catch { kError = '剛才的進度沒有存成功，請先匯出備份。'; emit() }
}
export const useK = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, kget)
export const kDue = (s: KState) => Object.keys(s.srs).filter(k => s.srs[k].due <= Date.now()).sort((a, b) => s.srs[a].due - s.srs[b].due)
export const kToday = (s: KState) => s.days[dayKey()] ?? { right: 0, total: 0 }
const next = (o: Srs | undefined, ok: boolean, now: boolean): Srs => { const x = o ?? { box: 0, due: 0, right: 0, wrong: 0 }; return ok ? { ...x, box: Math.min(x.box + 1, 6), due: dueIn(GAP[Math.min(x.box, 5)]), right: x.right + 1 } : { ...x, box: 0, due: now ? Date.now() : dueIn(1), wrong: x.wrong + 1 } }
export const kGrade = (id: string, ok: boolean) => kset({ srs: { ...st.srs, [id]: next(st.srs[id], ok, false) } })
/** 練習作答：答錯立即進複習；答對只推進已到期的卡 */
export function kAnswer(id: string, ok: boolean) {
  const t = kToday(st), o = st.srs[id], srs = { ...st.srs }
  if (!ok) srs[id] = next(o, false, true); else if (!o) srs[id] = { box: 0, due: dueIn(1), right: 1, wrong: 0 }; else if (o.due <= Date.now()) srs[id] = next(o, true, false)
  kset({ srs, days: { ...st.days, [dayKey()]: { right: t.right + (ok ? 1 : 0), total: t.total + 1 } } })
}
export function kFinish(theme: string, ids: string[]) { const srs = { ...st.srs }; for (const i of ids) srs[i] ??= { box: 0, due: dueIn(1), right: 0, wrong: 0 }; kset({ srs, done: { ...st.done, [theme]: Date.now() } }) }
/** 文法作答只計入今天的題數，不影響單字複習 */
export function gAnswer(ok: boolean) { const t = kToday(st); kset({ days: { ...st.days, [dayKey()]: { right: t.right + (ok ? 1 : 0), total: t.total + 1 } } }) }
export const gFinish = (id: string, best: number) => kset({ gram: { ...st.gram, [id]: { at: Date.now(), best: Math.max(best, st.gram[id]?.best ?? 0) } } })
export const kExport = () => JSON.stringify({ app: DB, version: 1, exportedAt: new Date().toISOString(), data: st }, null, 1)
export function kParse(t: string): KState {
  let j: any; try { j = JSON.parse(t) } catch { throw new Error('內容不是有效的備份。') }
  if (j?.app !== DB) throw new Error('這不是基礎單字的備份。')
  const d = j.data, o = (x: any) => x && typeof x === 'object' && !Array.isArray(x), n = Number.isFinite
  if (!o(d) || !o(d.srs) || !o(d.done) || !o(d.days) || !Object.values<any>(d.srs).every(v => o(v) && n(v.box) && n(v.due) && n(v.right) && n(v.wrong)) || !Object.values<any>(d.days).every(v => o(v) && n(v.right) && n(v.total))) throw new Error('備份內容不完整，沒有變更任何資料。')
  return { srs: d.srs, done: d.done, days: d.days, last: typeof d.last === 'string' ? d.last : '', gram: o(d.gram) && Object.values<any>(d.gram).every(v => o(v) && n(v.at) && n(v.best)) ? d.gram : {}, glast: typeof d.glast === 'string' ? d.glast : '' }
}
