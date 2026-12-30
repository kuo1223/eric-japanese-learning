/** 新版更新，兩個網站共用。只在剛開啟、畫面還沒出來時自動換版；使用途中只提示，由使用者決定何時更新 */
import { useSyncExternalStore } from 'react'

/** off 這個環境沒有離線功能；load 正在下載新版 */
type Up = 'off' | 'idle' | 'checking' | 'load' | 'ready' | 'latest' | 'error'
const on = import.meta.env.PROD && import.meta.env.MODE !== 'single' && 'serviceWorker' in navigator
let st: Up = on ? 'idle' : 'off', reg: ServiceWorkerRegistration | undefined, root = './', at = 0, busy = false
const subs = new Set<() => void>(), up = (n: Up) => { st = n; subs.forEach(f => f()) }
export const useUpdate = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => st)
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/** 換上等待中的新版，啟用後才算完成 */
const activate = (w: ServiceWorker) => Promise.race([new Promise<boolean>(ok => { w.addEventListener('statechange', () => { if (w.state === 'activated') ok(true) }); w.postMessage({ type: 'SKIP_WAITING' }) }), wait(4000).then(() => false)])

function watch(w: ServiceWorker | null) {
  if (!w) return
  if (reg!.active && st !== 'ready') up('load')
  /* 第一次安裝沒有舊版，不算更新 */
  const old = !!reg!.active
  w.addEventListener('statechange', () => { if (w.state === 'installed' && old) up('ready'); else if (w.state === 'redundant' && st === 'load') up('error') })
}
/** 檢查新版。自動檢查一分鐘最多一次；手動（now）立刻檢查並顯示結果 */
export async function check(now = false) {
  if (!on || busy || st === 'load' || st === 'ready' || !now && Date.now() - at < 6e4) return
  busy = true; at = Date.now(); if (now) up('checking')
  try {
    if (!reg) { const r = await navigator.serviceWorker.register(root + 'sw.js', { scope: root }); reg = r; r.addEventListener('updatefound', () => watch(r.installing)); if (r.waiting && r.active) up('ready'); else watch(r.installing) }
    await Promise.race([reg.update(), wait(15000).then(() => { throw new Error('timeout') })])
    if (reg.waiting && reg.active) up('ready'); else if (!reg.installing && (st as Up) !== 'load') up('latest')
  } catch { if (now) up('error') }
  busy = false
}
/** 立即更新：學習資料在資料庫裡，不受影響 */
export async function apply() { if (reg?.waiting) await activate(reg.waiting); location.reload() }

/** 畫面出來之前呼叫。上次已經下載好的新版直接換上；最多等 4 秒，而且一分鐘內不重複，避免一直重新載入 */
export async function boot(base: string) {
  root = base; if (!on) return
  try {
    const w = (await Promise.race([navigator.serviceWorker.getRegistration(), wait(1500)]))?.waiting, last = +(sessionStorage.getItem('swap') ?? 0)
    if (w && Date.now() - last > 6e4) { sessionStorage.setItem('swap', String(Date.now())); if (await activate(w)) { location.reload(); await new Promise(() => {}) } }
  } catch { /* 照常開啟目前的版本 */ }
  void check()
  const f = () => { if (document.visibilityState === 'visible') void check() }
  document.addEventListener('visibilitychange', f); addEventListener('pageshow', f); addEventListener('online', f)
}
