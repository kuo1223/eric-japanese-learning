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
  const { LISTEN, parseGrammar, parseThemes } = await import('../src/kotoba/parse.ts'), { existsSync } = await import('node:fs')
  const k = (f: string) => readFileSync(new URL('../src/kotoba/' + f, import.meta.url), 'utf8'), has = (i: string) => existsSync(new URL(`../public/kotoba/${i}.webp`, import.meta.url))
  const t = parseThemes(r('lexicon.txt'), k('lexicon.txt'), k('themes.txt'), has), g = parseGrammar(k('grammar.txt'), t.lex, has), e = [...t.errors, ...g.errors], wait = [...new Set([...t.waiting, ...g.waiting])].sort()
  for (const x of wait) if (+x.slice(0, 2) < 12) e.push('缺圖：' + x)
  console.log('基礎單字', Object.fromEntries(t.themes.map(x => [x.zh + (x.ready ? '' : '（等插圖）'), x.words.length])), '合計', t.themes.reduce((a, x) => a + x.words.length, 0)); console.log('基礎文法', g.lessons.length, '課', g.lessons.reduce((a, l) => a + l.fills.length, 0), '題'); if (wait.length) console.log('等待插圖：', wait.join(' '))
  const { parseKana } = await import('../src/kotoba/kanadata.ts'), kn = parseKana(k('kana.txt'), has); e.push(...kn.errors); console.log('五十音', Object.fromEntries(kn.units.map(u => [u.set + ' ' + u.zh, u.rows.reduce((a, r) => a + r.items.length, 0)])))
  /* 連續聽一輪的時間：每秒約 6.5 拍，加上每次之間的空檔 */
  for (const x of t.themes.filter(x => LISTEN.has(x.id))) {
    const say = (n: number) => n / 6.5 + .3, sum = (f: (j: number, z: number) => number) => Math.round(x.words.reduce((a, w) => a + f(say(w.lemma.kana.replace(/[ゃゅょャュョ]/g, '').length), say(w.lemma.zh.length * 1.6)), 0)), ja = (j: number) => 3 * (j + Math.max(1.2, j * 1.2))
    const v = [sum(ja), sum((j, z) => ja(j) + z + 1.2), sum((j, z) => z + 3 + j + Math.max(1.2, j * 1.2))]; console.log('連續聽一輪（秒）', x.zh, v.join('／')); if (Math.max(...v) > 240) e.push('連續聽超過 4 分鐘：' + x.zh)
  }
  const J = (a: { surface: string }[]) => a.map(x => x.surface).join(''), Kn = (a: { kana: string }[]) => a.map(x => x.kana).join('')
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ s: [...t.themes.flatMap(x => x.words.map(w => [J(w.tokens), Kn(w.tokens), w.id])), ...g.lessons.flatMap(l => [...l.ex.map(x => [J(x.tokens), Kn(x.tokens), x.id]), ...l.fills.map(f => { const a = [...f.pre, f.ans, ...f.post]; return [J(a), Kn(a), f.id] }), ...l.drill!.slots.map((s, i) => { const a = [...l.drill!.pre, s.token, ...l.drill!.post]; return [J(a), Kn(a), l.id + '~' + i] })])] }))
  console.log(e.length ? e.join('\n') : '子站檢查通過'); if (e.length) process.exitCode = 1
}
