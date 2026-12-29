/** 學五十音 教材解析 */
import { parsePic, type Pic } from './parse.ts'
export interface Kana { k: string; from: string; word: string; zh: string; pic?: Pic }
export interface Unit { id: string; set: string; zh: string; kind: 'char' | 'word' | 'alike'; tip: string; rows: { name: string; tip: string; items: Kana[] }[] }
export function parseKana(raw: string, has: (i: string) => boolean) {
  const units: Unit[] = [], errors: string[] = []; let U: Unit | undefined
  for (const l of raw.split('\n').map(x => x.trim())) {
    if (!l || l.startsWith('//')) continue
    const p = l.replace(/^[#-] /, '').split('|')
    if (l.startsWith('# ')) { if (p.length !== 5) errors.push('單元欄位不對：' + l); units.push(U = { id: p[0], set: p[1], zh: p[2], kind: p[3] as Unit['kind'], tip: p[4], rows: [] }); continue }
    if (!U) { errors.push('不在單元內：' + l); continue }
    if (l.startsWith('- ')) { U.rows.push({ name: p[0], tip: p[1] ?? '', items: [] }); continue }
    const R = U.rows.at(-1); if (!R) { errors.push('缺少行名：' + l); continue }
    if (U.kind === 'char') { if (!p[3]) errors.push('欄位不足：' + l); const pic = p[4] ? parsePic(p[4]) : undefined; if (pic?.img && !has(pic.img)) errors.push('缺圖：' + p[4]); R.items.push({ k: p[0], from: p[1], word: p[2] === '-' ? '' : p[2], zh: p[3], pic }) }
    else if (U.kind === 'word') { const g = p.map(x => { const [k, zh] = x.split('='); if (!zh) errors.push('缺中文：' + l); return { k, from: '', word: '', zh } }); if (g.length !== 2) errors.push('要兩個一組：' + l); R.items.push(...g) }
    else for (const k of p) R.items.push({ k, from: '', word: '', zh: '' })
  }
  const ch = new Set(units.filter(u => u.kind === 'char').flatMap(u => u.rows.flatMap(r => r.items.map(i => i.k))))
  for (const u of units) for (const r of u.rows) for (const i of r.items) { if (u.kind === 'alike' && !ch.has(i.k)) errors.push('查無假名：' + i.k); if (u.kind === 'char' && i.word && !new RegExp(i.k + '(?![ゃゅょャュョァィェォ])').test(i.word)) errors.push(`例詞沒有用到「${i.k}」：${i.word}`) }
  return { units, errors }
}
