// 子站在下一層資料夾，安裝資訊檔要往上一層找；同時更新離線快取的版本雜湊
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const f = 'dist/kotoba/index.html', a = readFileSync(f, 'utf8'), b = a.replace('href="./manifest.webmanifest"', 'href="../manifest.webmanifest"')
if (a === b) throw new Error('找不到子站的 manifest 連結')
writeFileSync(f, b)
const sw = readFileSync('dist/sw.js', 'utf8'), rev = createHash('md5').update(b).digest('hex'), n = sw.replace(/(\{url:"kotoba\/index\.html",revision:")[^"]+|(revision:")[^"]+(",url:"kotoba\/index\.html")/, (m, p, q, r) => p ? p + rev : q + rev + r)
if (n === sw) throw new Error('離線快取清單沒有子站')
writeFileSync('dist/sw.js', n)
