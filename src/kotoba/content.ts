/** 基礎單字與基礎文法的教材，兩個網站共用 */
import mainLex from '../content/lexicon.txt?raw'
import ownLex from './lexicon.txt?raw'
import themeRaw from './themes.txt?raw'
import gramRaw from './grammar.txt?raw'
import { parseGrammar, parseThemes } from './parse.ts'

const has = (i: string) => __PICS__.includes(i), gram = (lex: Parameters<typeof parseGrammar>[1]) => parseGrammar(gramRaw, lex, has)
export const parsed = parseThemes(mainLex, ownLex, themeRaw, has)
const g = gram(parsed.lex)
if (parsed.errors.length + g.errors.length) console.warn(parsed.errors, g.errors)
export const themes = parsed.themes.filter(t => t.ready), waiting = parsed.themes.filter(t => !t.ready), lessons = g.lessons
export const words = themes.flatMap(t => t.words), byId = new Map(words.map(w => [w.id, w]))
