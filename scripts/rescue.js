// 舊版離線程式會用舊首頁頂替子站，並到 kotoba/assets/ 找舊程式檔。這段放在那個位置：換上新版後重新載入。
(async () => {
  const p = document.querySelector('#root p'); if (p) p.textContent = '正在更新到新版，請稍候…'
  const wait = ms => new Promise(r => setTimeout(r, ms))
  const manual = () => { if (p) p.textContent = '自動更新沒有完成。請關閉所有日文日和分頁，再重新開啟。' }
  try {
    let n = 0; try { n = +(sessionStorage.getItem('rescue') || 0); sessionStorage.setItem('rescue', n + 1) } catch {}
    if (n > 2) return manual()
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return location.reload()
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload())
    if (!reg.waiting) await reg.update().catch(() => {})
    for (let i = 0; i < 120 && !reg.waiting; i++) await wait(250)
    if (!reg.waiting) return manual()
    reg.waiting.postMessage({ type: 'SKIP_WAITING' }); await wait(5000); location.reload()
  } catch { manual() }
})()
