/** 教材檢查：npm run check */
import { readFileSync, writeFileSync } from 'node:fs'
import { parseContent } from '../src/lib/content.ts'
const r = (f: string) => readFileSync(new URL('../src/content/' + f, import.meta.url), 'utf8')
const c = parseContent(r('lexicon.txt'), r('lessons.txt'), r('kanji.txt'))
const used = new Set([...c.lex.values()].flatMap(l => [...l.surface.matchAll(/\p{Script=Han}/gu)].map(m => m[0])))
for (const k of used) if (!c.kanji.has(k) && k !== '々') c.errors.push('缺少漢字說明：' + k)
const n = (f: (l: (typeof c.lessons)[0]) => boolean) => c.lessons.filter(f).length
console.log({ 字典: c.lex.size, 基礎單字: new Set(c.lessons.filter(l => l.kind === 'words').flatMap(l => l.extra.split(' '))).size, 句型: n(l => l.kind === 'pattern'), 旅遊情境: n(l => l.course === 'travel'), 專業情境: n(l => l.course === 'pro'), 短文: n(l => l.kind === 'text'), 句子: c.lessons.reduce((a, l) => a + l.sentences.length, 0), 漢字: used.size })
const unused = [...c.lex.keys()].filter(k => !c.examples.has(k)); if (unused.length) console.log('沒有例句的單字：', unused.join(' '))
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ s: c.lessons.flatMap(l => l.sentences.map(s => [s.text, s.kana, s.id])), l: [...c.lex.values()].map(l => [l.surface, l.kana]) }))
const missing = c.errors.filter(e => e.startsWith('缺少漢字')).map(e => e.slice(-1)).join('')
if (missing) console.log('缺漢字：' + missing)
const e = c.errors.filter(e => !e.startsWith('缺少漢字'))
console.log(c.errors.length ? e.join('\n') + `\n共 ${c.errors.length} 個問題` : '教材檢查通過'); process.exitCode = c.errors.length ? 1 : 0
{
  const { parseThemes } = await import('../src/kotoba/parse.ts'), { existsSync } = await import('node:fs')
  const k = (f: string) => readFileSync(new URL('../src/kotoba/' + f, import.meta.url), 'utf8'), t = parseThemes(r('lexicon.txt'), k('lexicon.txt'), k('themes.txt'))
  for (const w of t.themes.flatMap(x => x.words)) if (w.pic.img && !existsSync(new URL(`../public/kotoba/${w.pic.img}.webp`, import.meta.url))) t.errors.push('缺圖：' + w.pic.img)
  console.log('ことば小学校', Object.fromEntries(t.themes.map(x => [x.zh, x.words.length])), '合計', t.themes.reduce((a, x) => a + x.words.length, 0), t.errors.length ? t.errors.join('\n') : '檢查通過')
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ s: t.themes.flatMap(x => x.words.map(w => [w.tokens.map(a => a.surface).join(''), w.tokens.map(a => a.kana).join(''), w.id])) }))
  if (t.errors.length) process.exitCode = 1
}
