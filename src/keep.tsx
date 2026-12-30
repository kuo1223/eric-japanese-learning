/** 進設定時保留原本的畫面：只是藏起來，不卸載，所以題號、播到第幾句、捲動位置都還在。兩個網站共用 */
import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './ui.tsx'

/** 重新載入（例如在設定按「立即更新」）後，至少還能回到同一頁、同一個捲動位置 */
const load = (k: string): { r: string; y: number } | undefined => { try { const v = JSON.parse(sessionStorage.getItem(k) ?? 'null'); return typeof v?.r === 'string' && typeof v.y === 'number' ? v : undefined } catch { return undefined } }

/** r 目前網址。回傳要顯示（或藏著）的頁面、可以回去的頁面，以及換頁前要呼叫的 leave */
export function useKeep(site: string, r: string) {
  const key = 'back-' + site, from = useRef(load(key)), alive = useRef(''), now = useRef(r), cfg = r === 'config'
  if (!cfg) alive.current = r
  useEffect(() => { history.scrollRestoration = 'manual' }, [])
  useEffect(() => {
    const back = now.current === 'config' && from.current?.r === r ? from.current.y : 0
    now.current = r; scrollTo(0, back)
  }, [r])
  /** 畫面還沒換之前記下位置；go 和 hashchange 會各呼叫一次，只有第一次有效 */
  const leave = useCallback((to: string) => {
    if (to !== 'config' || now.current === 'config') return
    from.current = { r: now.current, y: scrollY }; try { sessionStorage.setItem(key, JSON.stringify(from.current)) } catch { /* 無痕模式存不了，不影響使用 */ }
  }, [])
  return { page: alive.current, back: cfg ? from.current?.r : undefined, leave }
}
/** 學習頁和設定頁疊放；設定頁下方固定顯示返回按鈕 */
export function Keep({ page, config, back }: { page: ReactNode; config: ReactNode; back?: () => void }) {
  return <>{config && <div>{config}{back && <div className="bar"><button className="main wide" onClick={back}><Icon n="back" />回到剛剛的畫面</button></div>}</div>}<div hidden={!!config}>{page}</div></>
}
