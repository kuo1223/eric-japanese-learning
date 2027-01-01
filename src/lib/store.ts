/** 學習資料：記憶體狀態 + IndexedDB。資料庫名稱獨立，不會碰到同網域的其他系統。 */
import { useSyncExternalStore } from 'react'
import type { Question } from './quiz.ts'
import type { LItem } from './listen.ts'

export interface Srs { box: number; due: number; right: number; wrong: number }
export interface Custom { id: string; kind: 'word' | 'sentence'; ja: string; kana: string; zh: string; note: string; cat: string; at: number }
export interface Day { sec: number; right: number; total: number; review: number; lessons: number }
export interface Settings { goal: number; theme: 'auto' | 'light' | 'dark'; size: number; voice: string; /** 預錄的日文聲音；沒選就用裝置朗讀 */ rec?: '' | 'b' | 'c' | 'ma' | 'mb'; rate: number; ruby: boolean; romaji: boolean; zh: boolean; panel: 'pop' | 'dock'; level: string; listen: 'ja' | 'jazh' | 'zhja'; listenLoop: boolean; zhVol: number; chime: boolean; /** 連續聽畫面的假名和中譯；沒選過時，假名跟閱讀設定，中譯看播放模式 */ listenRuby?: boolean; listenZh?: boolean }
export interface State {
  settings: Settings; done: Record<string, number>; last: string; plan: string[]
  srs: Record<string, Srs>; fav: Record<string, number>; wrong: Record<string, { q: Question; n: number; at: number }>
  custom: Custom[]; days: Record<string, Day>
  /** 不熟複習區：以日文標記為鍵，內容完整存下來，兩個網站都能直接使用 */
  hard: Record<string, LItem & { at: number }>
  /** 四週主線：完成的日子；at、step 是中斷時停在哪一天的哪一步 */
  path: { done: Record<string, number>; at?: string; step?: string }
  /** 各項能力最近 50 次的對錯，1 對 0 錯，新的在後面 */
  skill: Partial<Record<Skill, string>>
  /** 每週內容隔 7 天、30 天的抽查，鍵是「週-天數」，例如 1-7 */
  check: Record<string, { at: number; ok: number; n: number }>
  /** 階段測驗成績，新的在後面 */
  tests: Exam[]
}
/** part：每一部分的 [答對, 題數] */
export interface Exam { at: number; part: Record<string, [number, number]> }
export type Skill = 'kana' | 'word' | 'gram' | 'listen' | 'talk'
export const fresh = (): State => ({ settings: { goal: 10, theme: 'auto', size: 1, voice: '', rate: 1, ruby: true, romaji: false, zh: false, panel: 'pop', level: 'n5', listen: 'ja', listenLoop: true, zhVol: .6, chime: true }, done: {}, last: '', plan: [], srs: {}, fav: {}, wrong: {}, custom: [], days: {}, hard: {}, path: { done: {} }, skill: {}, check: {}, tests: [] })
const DB = 'eric-japanese-learning', ST = 'state', KEYS = Object.keys(fresh()) as (keyof State)[]
let state = fresh(), db: IDBDatabase | undefined
const subs = new Set<() => void>(); const emit = () => subs.forEach(f => f())
export let storageError = ''
const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(DB) : undefined

function openDb() {
  return new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('資料庫被佔用')) })
}
function readAll() {
  return new Promise<Partial<State>>((ok, no) => {
    const out: any = {}, t = db!.transaction(ST), s = t.objectStore(ST)
    for (const k of KEYS) { const r = s.get(k); r.onsuccess = () => { if (r.result !== undefined) out[k] = r.result } }
    t.oncomplete = () => ok(out); t.onerror = () => no(t.error)
  })
}
/** 補上新設定的預設值；舊版的閱讀模式（mode）轉成假名開關 */
const merge = (p: Partial<State>): State => {
  const f = fresh(), { mode, ...old } = (p.settings ?? {}) as Partial<Settings> & { mode?: string }
  return { ...f, ...p, settings: { ...f.settings, ...(mode && mode !== 'beginner' ? { ruby: false } : {}), ...old } }
}
export async function init() {
  try {
    db = await openDb(); state = merge(await readAll())
    db.onclose = () => { db = undefined }
    navigator.storage?.persist?.().catch(() => {})
    const again = async () => { if (db) { state = merge(await readAll()); emit() } }
    if (chan) chan.onmessage = again
    /* 從另一個網頁按「上一頁」回來時，畫面可能是暫存的舊資料 */
    addEventListener('pageshow', e => { if (e.persisted) void again() })
  } catch { storageError = '這個瀏覽器目前無法儲存資料，關閉後進度會消失。請關閉無痕模式，或改用 Safari、Chrome 開啟。' }
  emit()
}
async function persist(keys: (keyof State)[]) {
  try {
    db ??= await openDb()
    const t = db.transaction(ST, 'readwrite'); for (const k of keys) t.objectStore(ST).put(state[k], k)
    await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error) }); chan?.postMessage(1)
  } catch { storageError = '剛才的進度沒有存成功。請先到設定匯出備份，再重新開啟。'; emit() }
}
export const get = () => state
export function set(p: Partial<State>) { state = { ...state, ...p }; emit(); return persist(Object.keys(p) as (keyof State)[]) }
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, get)
export const setting = (p: Partial<Settings>) => set({ settings: { ...state.settings, ...p } })

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const zero: Day = { sec: 0, right: 0, total: 0, review: 0, lessons: 0 }
export const today = (s = state) => s.days[dayKey()] ?? zero
export function bump(p: Partial<Day>) { const d = { ...today() }; for (const k of Object.keys(p) as (keyof Day)[]) d[k] += p[k]!; return set({ days: { ...state.days, [dayKey()]: d } }) }
export const GAP = [1, 3, 7, 14, 30, 60], DAY = 864e5
/** 到期日以當地日期計算，明天的卡片明天凌晨 4 點就會出現 */
export const dueIn = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(4, 0, 0, 0); return +d }
export const due = (s: State, now = Date.now()) => Object.keys(s.srs).filter(k => s.srs[k].due <= now).sort((a, b) => s.srs[a].due - s.srs[b].due)
export const familiar = (s: State) => Object.entries(s.srs).filter(([k, v]) => k[0] !== 'k' && k[0] !== 's' && v.box >= 3).length
export function addSrs(keys: string[], when = Date.now()) { const srs = { ...state.srs }; for (const k of keys) if (!srs[k]) srs[k] = { box: 0, due: when, right: 0, wrong: 0 }; return set({ srs }) }
export function dropSrs(k: string) { const srs = { ...state.srs }; delete srs[k]; return set({ srs }) }
export const hardList = (s: State) => Object.values(s.hard).sort((a, b) => b.at - a.at)
/** 有 at 就加入不熟複習區，沒有就移除 */
export function setHard({ ja, zh, m, show, n }: LItem, at?: number) { const hard = { ...state.hard }; if (at) hard[m] = { ja, zh, m, show, n, at }; else delete hard[m]; return set({ hard }) }
export function grade(k: string, ok: boolean) {
  const o = state.srs[k] ?? { box: 0, due: 0, right: 0, wrong: 0 }
  const n = ok ? { ...o, box: Math.min(o.box + 1, 6), due: dueIn(GAP[Math.min(o.box, 5)]), right: o.right + 1 } : { ...o, box: 0, due: dueIn(1), wrong: o.wrong + 1 }
  set({ srs: { ...state.srs, [k]: n } }); return bump({ review: 1 })
}
/** 記下一次對錯，用來看強項和弱項 */
export function mark(k: Skill, ok: boolean) { return set({ skill: { ...state.skill, [k]: ((state.skill[k] ?? '') + (ok ? 1 : 0)).slice(-50) } }) }
const SKILL: Record<string, Skill> = { listen: 'listen', kana: 'kana', mean: 'word', input: 'word' }
export function answered(q: Question, ok: boolean) {
  bump({ total: 1, right: ok ? 1 : 0 }); mark(SKILL[q.id.split(':')[0]] ?? 'gram', ok)
  const wrong = { ...state.wrong }
  if (ok) delete wrong[q.id]; else wrong[q.id] = { q, n: (wrong[q.id]?.n ?? 0) + 1, at: Date.now() }
  const srs = { ...state.srs }
  if (!ok) for (const k of q.keys) srs[k] = { ...(srs[k] ?? { right: 0 }), box: 0, due: Date.now(), wrong: (srs[k]?.wrong ?? 0) + 1 }
  return set({ wrong, srs })
}

/** 闖關星星：存在 localStorage，不在資料庫裡；備份時另外放在 stars */
export type Stars = Record<string, number>
export type Backup = State & { stars?: Stars }
const STARS = 'game24'
export const loadStars = (): Stars => { try { const o = JSON.parse(localStorage.getItem(STARS) ?? '{}'); return obj(o) ? o : {} } catch { return {} } }
export const saveStars = (o: Stars) => { try { localStorage.setItem(STARS, JSON.stringify(o)) } catch { /* 無法儲存時照樣可以玩 */ } }

export const exportJson = () => JSON.stringify({ app: DB, version: 1, exportedAt: new Date().toISOString(), data: state, stars: loadStars() }, null, 1)
const obj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x)
export function parseBackup(text: string): Backup {
  let j: any; try { j = JSON.parse(text) } catch { throw new Error('檔案不是有效的 JSON，請確認選到正確的備份檔。') }
  if (j?.app !== DB || !obj(j.data)) throw new Error('這不是本 App 的備份檔。')
  if (j.version > 1) throw new Error('備份來自較新版本，請先更新 App。')
  const d = j.data, str = (x: unknown) => typeof x === 'string', num = (x: unknown) => typeof x === 'number' && isFinite(x as number)
  const all = (o: unknown, f: (v: any) => boolean) => obj(o) && Object.values(o).every(f)
  const good = obj(d.settings) && str(d.last) && all(d.done, num) && all(d.fav, num) && Array.isArray(d.plan) && d.plan.every(str)
    && all(d.srs, v => obj(v) && num(v.box) && num(v.due)) && all(d.days, v => obj(v) && num(v.sec) && num(v.total))
    && all(d.wrong, v => obj(v) && obj(v.q) && str(v.q.id) && Array.isArray(v.q.keys)) && Array.isArray(d.custom) && d.custom.every((c: any) => obj(c) && ['id', 'ja', 'kana', 'zh', 'note', 'cat', 'kind'].every(k => str(c[k])))
  const hard = d.hard === undefined || all(d.hard, v => obj(v) && ['ja', 'zh', 'm', 'show'].every(k => str(v[k])) && num(v.n) && num(v.at))
  const path = d.path === undefined || obj(d.path) && all(d.path.done, num), skill = d.skill === undefined || all(d.skill, v => str(v) && /^[01]*$/.test(v))
  const check = d.check === undefined || all(d.check, v => obj(v) && num(v.at) && num(v.ok) && num(v.n))
  const tests = d.tests === undefined || Array.isArray(d.tests) && d.tests.every((v: any) => obj(v) && num(v.at) && obj(v.part) && Object.keys(v.part).length > 0 && all(v.part, x => Array.isArray(x) && num(x[0]) && num(x[1]) && x[1] > 0))
  const stars = j.stars === undefined || obj(j.stars) && Object.entries(j.stars).every(([k, v]) => /^\d+$/.test(k) && [1, 2, 3].includes(v as number))
  if (!stars || !good || !hard || !path || !skill || !check || !tests) throw new Error('備份內容不完整，沒有變更任何資料。')
  /* 舊備份沒有不熟複習區、主線、強弱項、抽查、測驗和闖關星星，還原時保留這台裝置現有的 */
  return { ...merge({ ...Object.fromEntries(KEYS.map(k => [k, d[k]])), hard: d.hard ?? state.hard, path: d.path ?? state.path, skill: d.skill ?? state.skill, check: d.check ?? state.check, tests: d.tests ?? state.tests }), ...(j.stars && { stars: j.stars }) }
}
export async function replaceAll({ stars, ...s }: Backup) { if (stars) saveStars(stars); state = s; emit(); await persist(KEYS) }
