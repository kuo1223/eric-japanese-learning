/** 更新的畫面：設定頁最上面的版本列，和首頁的新版提示 */
import { apply, check, useUpdate } from './lib/update.ts'

const SAY = { off: '', idle: '', checking: '正在檢查…', load: '正在下載新版，請稍候…', ready: '新版已經準備好，更新不會影響學習進度。', latest: '已經是最新版。', error: '現在檢查不到，請確認網路後再試一次。' }
export function Version() {
  const u = useUpdate()
  return <div className="box ver"><div><b>目前版本 V{__VERSION__}</b><p role="status">{SAY[u]}</p></div>{u === 'ready' ? <button className="main" onClick={() => void apply()}>立即更新</button> : u !== 'off' && <button disabled={u === 'checking' || u === 'load'} onClick={() => void check(true)}>檢查更新</button>}</div>
}
export function NewVersion() {
  return useUpdate() === 'ready' ? <div className="box ver"><p>有新版本，更新不會影響學習進度。</p><button className="main" onClick={() => void apply()}>立即更新</button></div> : null
}
