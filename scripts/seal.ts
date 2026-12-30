/** 把私人教材加密成 src/content/private.json。明文放在儲存庫外面：PIN=密碼 npm run seal -- 明文檔路徑 */
import { readFileSync, writeFileSync } from 'node:fs'
import { parseLexicon } from '../src/lib/content.ts'
import { parsePrivate, seal, unseal } from '../src/lib/private.ts'

const at = (p: string) => new URL('../src/content/' + p, import.meta.url), file = process.argv[2], pin = process.env.PIN ?? ''
if (!file || !/^\d{4}$/.test(pin)) { console.error('用法：PIN=四位數密碼 npm run seal -- 明文檔路徑'); process.exit(1) }
const text = readFileSync(file, 'utf8'), d = parsePrivate(text, parseLexicon(readFileSync(at('lexicon.txt'), 'utf8')))
if (d.errors.length || !d.sentences.length) { console.error('內容有問題，沒有寫入：', d.errors); process.exit(1) }
const s = await seal(text, pin)
if (await unseal(s, pin) !== text) throw new Error('加密後無法還原')
writeFileSync(at('private.json'), JSON.stringify(s) + '\n'); console.log(`已加密 ${d.sentences.length} 句`)
