/** 基礎單字與基礎文法的教材，兩個網站共用 */
import mainLex from '../content/lexicon.txt?raw'
import ownLex from './lexicon.txt?raw'
import themeRaw from './themes.txt?raw'
import gramRaw from './grammar.txt?raw'
import { parseGrammar, parseThemes, isPhraseCat } from './parse.ts'

const has = (i: string) => __PICS__.includes(i), gram = (lex: Parameters<typeof parseGrammar>[1]) => parseGrammar(gramRaw, lex, has)
export const parsed = parseThemes(mainLex, ownLex, themeRaw, has)
const g = gram(parsed.lex)
if (parsed.errors.length + g.errors.length) console.warn(parsed.errors, g.errors)
export const themes = parsed.themes.filter(t => t.ready), waiting = parsed.themes.filter(t => !t.ready), lessons = g.lessons
export const words = themes.flatMap(t => t.words), byId = new Map(words.map(w => [w.id, w]))
/** 畫面上分成兩區：基礎單字、常用短句。進度和複習仍然共用 words */
export const isPhrase = (id: string) => phraseThemes.some(t => t.id === id), phraseThemes = themes.filter(t => isPhraseCat(t.cat)), wordThemes = themes.filter(t => !isPhraseCat(t.cat))
export const vocab = wordThemes.flatMap(t => t.words), phrases = phraseThemes.flatMap(t => t.words)
