/** ことば小学校 教材解析 */
import { parseLexicon, parseTokens, type Token } from '../lib/content.ts'
import type { Lemma } from '../lib/japanese.ts'
export interface Pic { num?: number; img?: string; times?: number; color?: string }
export interface Word { id: string; theme: string; lemma: Lemma; pic: Pic; picKey: string; tokens: Token[]; zh: string }
export interface Theme { id: string; ja: string; zh: string; cover: Pic; tip: string; words: Word[] }
export function parsePic(s: string): Pic {
  let m: RegExpMatchArray | null
  if ((m = s.match(/^n(\d+)$/))) return { num: +m[1] }
  if ((m = s.match(/^x(\d):(.+)$/))) return { times: +m[1], img: m[2] }
  if ((m = s.match(/^c(#\w{6}):(.+)$/))) return { color: m[1], img: m[2] }
  return { img: s }
}
export function parseThemes(mainLex: string, ownLex: string, raw: string) {
  const errors: string[] = [], lex = parseLexicon(mainLex + '\n' + ownLex, errors), themes: Theme[] = []; let T: Theme | undefined
  for (const line of raw.split('\n').map(l => l.trim())) {
    if (!line || line.startsWith('//')) continue
    const p = line.replace(/\{([^|}]+)\|([^}]+)\}/g, '{$1¦$2}').split('|').map(x => x.replace(/¦/g, '|').trim())
    if (line.startsWith('# ')) { T = { id: p[0].slice(2), ja: p[1], zh: p[2], cover: parsePic(p[3]), tip: p[4], words: [] }; themes.push(T); continue }
    const lemma = lex.get(p[0]); if (!lemma || !T) { errors.push('查無單字：' + line); continue }
    const tokens = parseTokens(p[2], lex, errors); if (!p[3]) errors.push('缺中文：' + line)
    T.words.push({ id: p[0], theme: T.id, lemma, pic: parsePic(p[1]), picKey: p[1], tokens, zh: p[3] })
  }
  return { lex, themes, errors }
}
