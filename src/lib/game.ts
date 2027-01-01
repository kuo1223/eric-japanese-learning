/** 闖關場景的解析。教材在 src/content/game.txt */
import { parseTokens, type Token } from './content.ts'
import type { Lemma } from './japanese.ts'

export interface Scene { q: string; options: Token[][]; why: string }
export interface Stage { n: number; zh: string; pic: string; intro: string; scenes: Scene[] }
export function parseGame(raw: string, lex: Map<string, Lemma>) {
  const stages: Stage[] = [], errors: string[] = []
  for (const l of raw.split('\n').map(x => x.trim())) {
    if (!l || l.startsWith('//')) continue
    const p = l.slice(1).trim().split('|').map(x => x.trim()), S = stages.at(-1)
    if (l[0] === '#') stages.push({ n: +p[0], zh: p[1], pic: p[2], intro: p[3] ?? '', scenes: [] })
    else if (l[0] === '?' && S) { if (p.length !== 5 || !p[4]) errors.push('闖關：要有三個選項和解析：' + l); S.scenes.push({ q: p[0], options: p.slice(1, 4).map(x => parseTokens(x, lex, errors)), why: p[4] }) }
    else errors.push('闖關：看不懂：' + l)
  }
  for (const s of stages) if (s.scenes.length < 2 || !s.intro) errors.push('闖關：內容不足：第 ' + s.n + ' 關')
  return { stages, errors }
}
