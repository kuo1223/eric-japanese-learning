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
  const { parseGrammar, parseThemes } = await import('../src/kotoba/parse.ts'), { existsSync } = await import('node:fs')
  const k = (f: string) => readFileSync(new URL('../src/kotoba/' + f, import.meta.url), 'utf8'), has = (i: string) => existsSync(new URL(`../public/kotoba/${i}.webp`, import.meta.url))
  const t = parseThemes(r('lexicon.txt'), k('lexicon.txt'), k('themes.txt'), has), g = parseGrammar(k('grammar.txt'), t.lex, has), e = [...t.errors, ...g.errors], wait = [...new Set([...t.waiting, ...g.waiting])].sort()
  for (const l of c.lessons) if (((l.kind === 'dialog' || l.kind === 'text') && !l.pics.length) || l.pics.some(x => !has(x))) e.push(`課程缺情境圖：${l.id} ${l.pics}`)
  for (const x of wait) if (+x.slice(0, 2) < 12) e.push('缺圖：' + x)
  /* 同一個字只能屬於一個主題，否則進度會混在一起；圖示在同一主題內不能重複，否則看圖題沒有唯一答案 */
  const seen = new Map<string, string>(); for (const x of t.themes) { const ic = new Map<string, string>(); for (const w of x.words) { if (seen.has(w.id)) e.push(`單字重複：${w.id}（${seen.get(w.id)}、${x.id}）`); seen.set(w.id, x.id); if (w.pic.icon) { if (ic.has(w.picKey)) e.push(`圖示重複：${w.id}、${ic.get(w.picKey)}`); ic.set(w.picKey, w.id) } } }
  const { ALIKE, askCount, askTheme } = await import('../src/kotoba/ask.ts')
  for (const x of t.themes) for (const w of x.words) if (!(x.id === 'count' ? askCount(w.id) : askTheme(x))) e.push(`看圖題缺問題（src/kotoba/ask.ts）：${x.id} ${w.id}`)
  for (const i of ALIKE.flat()) if (!seen.has(i)) e.push('ask.ts 查無單字：' + i)
  const G1 = '一右雨円王音下火花貝学気九休玉金空月犬見五口校左三山子四糸字耳七車手十出女小上森人水正生青夕石赤千川先早草足村大男竹中虫町天田土二日入年白八百文木本名目立力林六', lack = [...G1].filter(k => ![...seen.keys()].some(i => i.includes(k))); if (lack.length) e.push('一年級漢字還沒收錄：' + lack.join(''))
  console.log('基礎單字', Object.fromEntries(t.themes.map(x => [x.zh + (x.ready ? '' : '（等插圖）'), x.words.length])), '合計', t.themes.reduce((a, x) => a + x.words.length, 0)); console.log('基礎文法', g.lessons.length, '課', g.lessons.reduce((a, l) => a + l.fills.length, 0), '題'); if (wait.length) console.log('等待插圖：', wait.join(' '))
  const { parseKana } = await import('../src/kotoba/kanadata.ts'), kn = parseKana(k('kana.txt'), has); e.push(...kn.errors); console.log('五十音', Object.fromEntries(kn.units.map(u => [u.set + ' ' + u.zh, u.rows.reduce((a, r) => a + r.items.length, 0)])))
  /* 連續聽：每段一輪不超過 4 分鐘 */
  const { kanaItem, LIMIT, loopSec, plainItem, sentItem, split, wordItem } = await import('../src/lib/listen.ts'), ka = new Map(kn.units.filter(u => u.kind === 'char').flatMap(u => u.rows.flatMap(r => r.items.map(i => [i.k, i] as const))))
  const sets = [...t.themes.map(x => [x.id, x.words.map(w => wordItem(w.lemma))] as const), ...g.lessons.map(l => [l.id, [...l.ex.map(x => sentItem(x.tokens, x.zh)), ...l.drill!.slots.map(s => sentItem([...l.drill!.pre, s.token, ...l.drill!.post], l.drill!.zh.replace('＿', s.zh)))]] as const),
    ...kn.units.map(u => [u.id, u.rows.flatMap(r => r.items).map(i => u.kind === 'word' ? plainItem(i.k, i.zh) : kanaItem(i.k, ka.get(i.k)!.word, ka.get(i.k)!.zh))] as const), ...c.lessons.flatMap(l => [[l.id, l.sentences.map(s => sentItem(s.tokens, s.zh))] as const, ...(l.kind === 'words' ? [[l.id + ' 單字', l.extra.split(' ').map(w => wordItem(c.lex.get(w)!))] as const] : [])])]
  let top = 0; for (const [id, x] of sets) { const a = split(x); if (a.length > 1) console.log('連續聽分段', id, a.map(y => Math.round(loopSec(y)) + ' 秒').join('、')); for (const y of a) { top = Math.max(top, loopSec(y)); if (loopSec(y) > LIMIT) e.push('連續聽超過 4 分鐘：' + id) } }
  console.log(`連續聽 ${sets.length} 組，最長一輪約 ${Math.round(top)} 秒`)
  const J = (a: { surface: string }[]) => a.map(x => x.surface).join(''), Kn = (a: { kana: string }[]) => a.map(x => x.kana).join('')
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ s: [...t.themes.flatMap(x => x.words.map(w => [J(w.tokens), Kn(w.tokens), w.id])), ...g.lessons.flatMap(l => [...l.ex.map(x => [J(x.tokens), Kn(x.tokens), x.id]), ...l.fills.map(f => { const a = [...f.pre, f.ans, ...f.post]; return [J(a), Kn(a), f.id] }), ...l.drill!.slots.map((s, i) => { const a = [...l.drill!.pre, s.token, ...l.drill!.post]; return [J(a), Kn(a), l.id + '~' + i] })])] }))
  /* 分段練習：不漏字，每一段開頭不能是助詞或助動詞 */
  const { chunks } = await import('../src/lib/chunks.ts'); let cut = 0
  for (const x of [...c.lessons.flatMap(l => l.sentences.map(s => s.tokens)), ...t.themes.flatMap(x => x.words.map(w => w.tokens)), ...g.lessons.flatMap(l => l.ex.map(x => x.tokens))]) {
    const a = chunks(x); if (a.length > 2) cut++
    if (a.flat().map(y => y.surface).join('') !== x.map(y => y.surface).join('')) e.push('分段漏字：' + x.map(y => y.surface).join(''))
    for (const p of a) if (['p', 'aux', 'suf'].includes(p.find(y => y.lemma)?.lemma?.pos ?? 'p')) e.push('分段開頭不對：' + a.map(q => q.map(y => y.surface).join('')).join('｜'))
  }
  console.log(`分段練習 ${cut} 句可以拆成三段以上`)
  /* 四週主線：每個代號都要存在，單字範圍不能超出主題 */
  const { parsePlan } = await import('../src/lib/plan.ts'), pl = parsePlan(r('plan.txt'), t.lex); e.push(...pl.errors)
  for (const x of pl.weeks.flatMap(w => w.say)) if (x.pic && !has(x.pic)) e.push(`主線缺情境圖：${x.ja} ${x.pic}`)
  for (const d of pl.weeks.flatMap(w => w.days)) for (const s of d.steps) {
    const th = t.themes.find(x => x.id === s.id)
    if (s.t === 'kana' ? !kn.units.some(u => u.id === s.id) : s.t === 'gram' ? !g.lessons.some(l => l.id === s.id) : s.t === 'lesson' ? !c.lessons.some(l => l.id === s.id) : !th?.ready || s.b > th.words.length) e.push(`主線 ${d.id} 找不到內容：${s.t}:${s.id}`)
  }
  for (const l of g.lessons) if (!pl.weeks.some(w => w.days.some(d => d.steps.some(s => s.t === 'gram' && s.id === l.id)))) e.push('主線沒有排到文法：' + l.id)
  /* 闖關：單元、主題、週次和情境圖都要存在 */
  const { parseGame } = await import('../src/lib/game.ts'), gm = parseGame(r('game.txt'), t.lex), lv = gm.tiers.flatMap(x => x.levels); e.push(...gm.errors)
  for (const x of lv) {
    if (x.pic && !has(x.pic)) e.push(`闖關缺情境圖：第 ${x.n} 級 ${x.pic}`)
    for (const id of x.ref) if (x.kind === 'kana' ? !kn.units.some(u => u.id === id) : x.kind === 'words' ? !t.themes.some(y => y.id === id && !y.cat.startsWith('常用短句')) : x.kind === 'trip' && !pl.weeks.some(w => w.n === +id)) e.push(`闖關找不到內容：第 ${x.n} 級 ${id}`)
  }
  console.log('闖關', lv.length, '級：' + gm.tiers.map(x => `${x.zh} ${x.levels.length}`).join('、'))
  console.log('每週主線', pl.weeks.map(w => `${w.zh} ${w.days.length} 天`).join('、'))
  console.log(e.length ? e.join('\n') : '子站檢查通過'); if (e.length) process.exitCode = 1
}
/* 開發歷程：每次更新版本都要有紀錄 */
{
  const { parseChangelog } = await import('../src/lib/changelog.ts'), h = parseChangelog(r('changelog.txt')), v = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
  if (h.version !== v) h.errors.push(`開發歷程缺少目前版本 ${v}，請在 src/content/changelog.txt 最上面加一筆重點`)
  console.log(h.errors.length ? h.errors.join('\n') : `開發歷程 ${h.stages.length} 個階段，最新 ${h.version}`); if (h.errors.length) process.exitCode = 1
}
/* 日打學習：打法要能打出原字，單元不能用到還沒教的打法 */
{
  const { parseTyping, checkTyping } = await import('../src/kotoba/typedata.ts'), { parseKana } = await import('../src/kotoba/kanadata.ts'), k = (f: string) => readFileSync(new URL('../src/kotoba/' + f, import.meta.url), 'utf8')
  const t = parseTyping(k('typing.txt')), e = [...t.errors, ...checkTyping(t.units, parseKana(k('kana.txt'), () => true).units.flatMap(u => u.rows.flatMap(r => r.items.map(i => i.k))))]
  console.log(e.length ? e.join('\n') : `日打學習 ${t.units.length} 個單元、${t.units.reduce((a, u) => a + u.words.length, 0)} 題`); if (e.length) process.exitCode = 1
}
/* 首頁的日語小常識：格式、讀音、長度，以及一輪內不重複 */
{
  const { parseTips, drawTip } = await import('../src/lib/tips.ts'), { tips, errors: e } = parseTips(r('tips.txt'))
  let seen: string[] = []; for (let i = 0; i < tips.length; i++) seen = drawTip(tips, seen).seen
  if (new Set(seen).size !== tips.length) e.push('小常識一輪內會重複')
  if (tips.length > 1 && drawTip(tips, seen).tip.m === seen.at(-1)) e.push('小常識換輪時連續出現同一則')
  console.log(e.length ? e.join('\n') : `日語小常識 ${tips.length} 則：` + [...new Set(tips.map(t => t.name))].map(n => `${n} ${tips.filter(t => t.name === n).length}`).join('、')); if (e.length) process.exitCode = 1
}
/* 延伸閱讀：標的單元、單字都要存在 */
{
  const { parseExtra, isUnit } = await import('../src/lib/extra.ts'), { parseGrammar, parseThemes } = await import('../src/kotoba/parse.ts'), { parseKana } = await import('../src/kotoba/kanadata.ts'), k = (f: string) => readFileSync(new URL('../src/kotoba/' + f, import.meta.url), 'utf8'), yes = () => true
  const { extras, errors: e } = parseExtra(r('extra.txt')), t = parseThemes(r('lexicon.txt'), k('lexicon.txt'), k('themes.txt'), yes), ws = t.themes.flatMap(x => x.words.map(w => w.id))
  const units = [...t.themes.map(x => 'theme-' + x.id), ...parseGrammar(k('grammar.txt'), t.lex, yes).lessons.map(l => 'g-' + l.id), ...c.lessons.map(l => 'lesson-' + l.id), ...parseKana(k('kana.txt'), yes).units.map(u => 'k-' + u.id)]
  for (const x of extras) for (const a of x.at) if (!(isUnit(a) ? units : ws).includes(a)) e.push(`延伸閱讀找不到「${a}」：${x.title}`)
  const on = new Set(extras.flatMap(x => x.at.map(a => isUnit(a) ? a : 'theme-' + t.themes.find(y => y.words.some(w => w.id === a))?.id)))
  console.log(e.length ? e.join('\n') : `延伸閱讀 ${extras.length} 則，出現在 ${on.size} 個單元。沒有的單元：` + units.filter(u => !on.has(u)).join(' ')); if (e.length) process.exitCode = 1
}
/* 首頁的日本冷門地名 */
{
  const { parsePlaces } = await import('../src/lib/places.ts'), { places, errors: e } = parsePlaces(r('places.txt'))
  console.log(e.length ? e.join('\n') : `日本冷門地名 ${places.length} 個：` + [...new Set(places.map(p => p.name))].map(n => `${n} ${places.filter(p => p.name === n).length}`).join('；')); if (e.length) process.exitCode = 1
}
/* 單字庫：每個字至少一個分類；用羅馬拼音、假名和寫法都要找得到自己 */
{
  const { parseGroups } = await import('../src/lib/groups.ts'), { search } = await import('../src/lib/search.ts'), { toRomaji } = await import('../src/lib/japanese.ts'), { groups, errors: e } = parseGroups(r('groups.txt'), c.lex), all = [...c.lex.values()]
  for (const l of all) for (const q of [l.surface, l.kana, toRomaji(l.kana), toRomaji(l.say)]) { const i = search(all, q).indexOf(l); if (i < 0 || i > 12) e.push(`單字庫用「${q}」找不到 ${l.id}（第 ${i + 1} 個）`) }
  for (const [q, id] of [['kohi', 'コーヒー'], ['koohii', 'コーヒー'], ['ko-hi-', 'コーヒー'], ['kyoto', '京都'], ['kyouto', '京都'], ['kyōto', '京都'], ['byoin', '病院'], ['kafe', 'カフェ'], ['mainiti', '毎日'], ['tabemasu', '食べる'], ['いきます', '行く'], ['ＫＡＢＥ', '壁'], ['kab', '壁'], ['牆', '壁'], ['shas', '写真'], ['tabemas', '食べる'], ['pan’ya', 'パン屋'], ['tenjo', '天井'], ['okii', '大きい'], ['wa', 'は']]) if (!search(all, q).slice(0, 12).some(l => l.id === id)) e.push(`單字庫用「${q}」找不到 ${id}`)
  console.log(e.length ? e.join('\n') : `單字庫分類 ${groups.length} 組：` + groups.map(g => `${g.name} ${g.ids.size}`).join('、')); if (e.length) process.exitCode = 1
}
