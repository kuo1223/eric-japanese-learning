// 手機橫放的版面檢查。先 npm run build && npm run preview，再執行：NODE_PATH=$(npm root -g) node tests/landscape.mjs [截圖資料夾]
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright'), out = process.argv[2], base = 'http://localhost:4173/', bad = []
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), c = await b.newContext({ viewport: { width: 320, height: 693 }, isMobile: true, hasTouch: true, colorScheme: 'dark', serviceWorkers: 'block' }), p = await c.newPage(); p.setDefaultTimeout(8000)
p.on('pageerror', e => bad.push('程式錯誤：' + e.message))
const shot = n => out && p.screenshot({ path: `${out}/${n}.png` })
/* 播放畫面：每個主要區塊都在螢幕內，日文沒有被切掉 */
const look = (min) => p.evaluate(min => { const e = [], q = s => document.querySelector(s); for (const s of ['.lcard', '.lbig', '.lhard', '.lis .link', '.lcard>p.muted']) { const r = q(s).getBoundingClientRect(); if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) e.push(s + ' 超出螢幕') } const j = q('.lja'), t = j.firstElementChild, f = parseFloat(getComputedStyle(j).fontSize); if (t.offsetHeight > j.clientHeight || t.scrollWidth > j.clientWidth) e.push('日文被切掉'); if (f < min) e.push('日文太小 ' + f); return { f, e } }, min)
const size = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150) }
for (const [n, url, min] of [['星期', 'kotoba/index.html#theme-week', 60], ['文法', 'kotoba/index.html#g-g1', 28], ['課程', 'index.html#lesson-' + (process.env.LESSON ?? 'p1'), 24]]) {
  await p.goto('about:blank'); await size(320, 693); await p.goto(base + url); const btns = p.getByRole('button', { name: /^連續聽/ }); await btns.last().waitFor({ timeout: 8000 }); await btns.last().click(); await p.waitForSelector('.lis')
  const up = () => p.evaluate(() => { const j = document.querySelector('.lja'); return [getComputedStyle(j).fontSize, j.style.fontSize, getComputedStyle(document.querySelector('.lis')).position].join() }), a = await up()
  for (const [w, h] of [[693, 320], [932, 430]]) { await size(w, h); for (let i = 0; i < 6; i++) { const r = await look(min); console.log(n, w, i + 1, r.f); r.e.forEach(x => bad.push(`${n} ${w}x${h} 第 ${i + 1} 個：${x}`)); if (!i) await shot(`${n}-${w}`); const nx = p.getByRole('button', { name: '下一個' }); if (await nx.isDisabled()) break; await nx.click() } for (let i = 0; i < 6; i++) { const pv = p.getByRole('button', { name: '上一個' }); if (await pv.isDisabled()) break; await pv.click() } }
  await size(320, 693); if (await up() !== a) bad.push(`${n}：轉回直放沒有恢復 ${a} → ${await up()}`); await shot(`${n}-直放`)
}
await size(693, 320); for (const [n, u] of [['單字卡', 'kotoba/index.html#learn-week-4'], ['主題', 'kotoba/index.html#theme-week'], ['課程頁', 'index.html#lesson-w1']]) { await p.goto('about:blank'); await p.goto(base + u); await p.waitForSelector('main h1,.kcard'); await p.waitForTimeout(400); await shot(n); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(n + '：左右超出') }
await b.close(); console.log(bad.length ? bad.join('\n') : '全部通過'); process.exit(bad.length ? 1 : 0)
