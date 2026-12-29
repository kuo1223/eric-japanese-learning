// 子站在下一層資料夾，安裝資訊檔要往上一層找；同時更新離線快取的版本雜湊
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const f = 'dist/kotoba/index.html', a = readFileSync(f, 'utf8'), b = a.replace('href="./manifest.webmanifest"', 'href="../manifest.webmanifest"')
if (a === b) throw new Error('找不到子站的 manifest 連結')
writeFileSync(f, b)
const sw = readFileSync('dist/sw.js', 'utf8'), rev = createHash('md5').update(b).digest('hex'), n = sw.replace(/(\{url:"kotoba\/index\.html",revision:")[^"]+|(revision:")[^"]+(",url:"kotoba\/index\.html")/, (m, p, q, r) => p ? p + rev : q + rev + r)
if (n === sw) throw new Error('離線快取清單沒有子站')
writeFileSync('dist/sw.js', n)

// 正式站 1.0.0、1.1.0、1.1.1 的首頁程式檔名（取自部署紀錄；後三個是本機測試用）：舊版使用者直接開子站時會到這裡找
mkdirSync('dist/kotoba/assets', { recursive: true })
for (const h of ['index-C8KUngMH', 'index-BZzZyZGt', 'index-DvDSv_2q', ...(process.env.CI ? [] : ['index-CgqdOSmZ', 'index-DJFxjJjf', 'index-my4bb0Ar'])]) writeFileSync(`dist/kotoba/assets/${h}.js`, readFileSync('scripts/rescue.js'))
