/** 學習時間：畫面開啟，且 90 秒內有操作、正在播放或連續聽才累計。兩個網站都算 */
import { useEffect, useRef } from 'react'
import { bump } from './store.ts'
import { useListen, useSpeech } from './speech.ts'
export function useStudyTime() {
  const sp = useSpeech(), l = useListen(), act = useRef(Date.now()), on = useRef(false); on.current = sp.playing || l.on
  useEffect(() => {
    const a = () => { act.current = Date.now() }; for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, a, { passive: true })
    const i = setInterval(() => { if (document.visibilityState === 'visible' && (on.current || Date.now() - act.current < 9e4)) bump({ sec: 10 }) }, 1e4)
    return () => { clearInterval(i); for (const e of ['pointerdown', 'keydown', 'scroll']) removeEventListener(e, a) }
  }, [])
}
