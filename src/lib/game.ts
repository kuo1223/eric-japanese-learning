/** 闖關的解析。教材在 src/content/game.txt */
import { parseTokens, type Token } from './content.ts'
import type { Lemma } from './japanese.ts'

export interface Scene { q: string; options: Token[][]; why: string }
/** ref：五十音單元、單字主題或第幾週，依 kind 而定 */
export interface Level { n: number; kind: 'kana' | 'words' | 'trip' | 'final'; ref: string[]; zh: string; pic: string; intro: string; scenes: Scene[] }
export interface Tier { zh: string; title: string; desc: string; levels: Level[] }
export const PER = 6
export function parseGame(raw: string, lex: Map<string, Lemma>) {
  const tiers: Tier[] = [], errors: string[] = []; let n = 0
  for (const l of raw.split('\n').map(x => x.trim())) {
    if (!l || l.startsWith('//')) continue
    const p = l.slice(1).trim().split('|').map(x => x.trim()), T = tiers.at(-1), L = T?.levels.at(-1)
    if (l[0] === '=') { if (p.length !== 3) errors.push('闖關：階段欄位不對：' + l); tiers.push({ zh: p[0], title: p[1], desc: p[2] ?? '', levels: [] }) }
    else if (l[0] === '#' && T) {
      const kind = p[0] as Level['kind'], k = kind === 'kana'
      if (!['kana', 'words', 'trip', 'final'].includes(kind) || p.length !== (k ? 4 : 5)) errors.push('闖關：級數欄位不對：' + l)
      T.levels.push({ n: ++n, kind, ref: p[1].split(' '), zh: p[2], pic: k ? '' : p[3], intro: p[k ? 3 : 4] ?? '', scenes: [] })
    } else if (l[0] === '?' && L?.kind === 'trip') { if (p.length !== 5 || !p[4]) errors.push('闖關：要有三個選項和解析：' + l); L.scenes.push({ q: p[0], options: p.slice(1, 4).map(x => parseTokens(x, lex, errors)), why: p[4] }) }
    else errors.push('闖關：看不懂：' + l)
  }
  for (const t of tiers) { if (t.levels.length !== PER) errors.push(`闖關：「${t.zh}」要剛好 ${PER} 級`); for (const x of t.levels) if (x.kind === 'trip' && x.scenes.length < 2) errors.push('闖關：應對題不足：第 ' + x.n + ' 級') }
  return { tiers, errors }
}
