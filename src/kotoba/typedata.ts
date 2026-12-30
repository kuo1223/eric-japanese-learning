/** 日打學習 教材解析與檢查 */
import { check, convert, guide, hira, keys, press, none } from './ime.ts'
export interface TWord { k: string; ja: string; zh: string; say?: string; /** 用裝置的日文輸入法打：可接受的寫法，第一個是主要寫法 */ real?: string[] }
export interface TUnit { id: string; zh: string; sub: string; tip: string; rules: { t: string; d: string; ex: string[] }[]; miss: { k: string; bad: string; why: string }[]; words: TWord[]; real: boolean; setup: { dev: string; t: string; steps: string[] }[] }
/** 每種打法從第幾單元開始教 */
const NEED: [RegExp, number, string][] = [[/[しちつふを]/, 2, '特殊清音'], [/[がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ]/, 3, '濁音'], [/ん/, 4, 'ん'], [/[ゃゅょ]/, 5, '拗音'], [/っ/, 6, '促音'], [/ー/, 7, '長音'], [/[ぁぃぅぇぉゔ]/, 9, '外來語']]
export function parseTyping(raw: string) {
  const units: TUnit[] = [], errors: string[] = []; let U: TUnit | undefined
  for (const l of raw.split('\n').map(x => x.trim())) {
    if (!l || l.startsWith('//')) continue
    const p = l.replace(/^[#*!=] /, '').split('|')
    if (l.startsWith('# ')) { if (p.length !== 4) errors.push('日打單元欄位不對：' + l); units.push(U = { id: p[0], zh: p[1], sub: p[2], tip: p[3], rules: [], miss: [], words: [], real: false, setup: [] }); continue }
    if (!U) { errors.push('日打：不在單元內：' + l); continue }
    if (l === '@ real') { U.real = true; continue }
    if (l.startsWith('= ')) { if (p.length < 3) errors.push('日打設定欄位不對：' + l); U.setup.push({ dev: p[0], t: p[1], steps: p.slice(2) }); continue }
    if (p.length !== 3 || p.some(x => !x)) errors.push('日打欄位不對：' + l)
    if (l.startsWith('* ')) U.rules.push({ t: p[0], d: p[1], ex: p[2].split(' ') }); else if (l.startsWith('! ')) U.miss.push({ k: p[0], bad: p[1], why: p[2] }); else { const w = p[1].split('='); U.words.push({ k: p[0], ja: w[0], zh: p[2], ...(U.real && { real: w }) }) }
  }
  return { units, errors }
}
export function checkTyping(units: TUnit[], kana: string[]) {
  const e: string[] = [], round = (k: string) => { try { if (convert(keys(k)) !== hira(k)) e.push(`日打打法不對：${k} → ${keys(k)} → ${convert(keys(k))}`); let t = none; for (const c of keys(k)) { const n = check(k, t); if (n.next !== c) { e.push(`日打提示不對：${k} 應按 ${c}，提示 ${n.next}`); break } t = press(t, c) } if (!check(k, t).done) e.push('日打沒有完成：' + k) } catch (x) { e.push((x as Error).message) } }
  kana.forEach(round)
  for (const u of units) {
    const n = +u.id || 7, seen = new Set<string>(); if (u.words.length < 16) e.push(`日打單元 ${u.id} 的字不到 16 個`)
    for (const w of u.words) { round(w.k); if (seen.has(w.k)) e.push(`日打字重複：${u.id} ${w.k}`); seen.add(w.k); for (const [r, at, name] of NEED) if (at > n && r.test(hira(w.k))) e.push(`日打單元 ${u.id} 的「${w.k}」用到還沒教的${name}`) }
    u.rules.flatMap(r => r.ex).forEach(round); u.miss.forEach(m => round(m.k))
  }
  /* 和真正輸入法一致的例子 */
  for (const [a, b] of [['konnichiwa', 'こんいちわ'], ['konnnichiha', 'こんにちは'], ['kinen', 'きねん'], ['kinnenn', 'きんえん'], ["kin'en", 'きんえん'], ['tenki', 'てんき'], ['honya', 'ほにゃ'], ['honnya', 'ほんや'], ['konnyaku', 'こんやく'], ['tokyo', 'ときょ'], ['matcha', 'まっちゃ'], ['maccha', 'まっちゃ'], ['ltu', 'っ'], ['pa-thi-', 'ぱーてぃー'], ['syasin', 'しゃしん'], ['jya', 'じゃ'], ['kta', 'kた'], ['nnn', 'んん']]) if (convert(a) !== b) e.push(`日打規則不對：${a} → ${convert(a)}，應為 ${b}`)
  return e
}
export { guide }
