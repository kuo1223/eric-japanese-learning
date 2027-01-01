/** 將純文字教材轉成程式資料。 */
import { forms, kanaOf, surfaceOf, type Lemma, type MForm } from './japanese.ts'

export interface Token { markup: string; surface: string; kana: string; lemma?: Lemma; gloss?: string; form?: MForm }
export interface Sentence { id: string; tokens: Token[]; text: string; kana: string; zh: string; speaker?: string; /** 會話角色的聲音 */ who?: Who; lesson: string }
/** 會話角色的聲音，依插圖決定：f 女生（跟著設定的女聲）；男生固定，主角（客人、設計師）用男聲 B，其他男生用男聲 A */
export type Who = 'f' | 'ma' | 'mb'
export interface Choice { q: string; options: Token[][]; why: string }
export interface Lesson { id: string; course: string; title: string; zh: string; kind: string; extra: string; /** 情境圖的張號，例如 39-1 */ pics: string[]; sentences: Sentence[]; choice?: Choice }
export interface Kanji { c: string; zh: string; note: string }
export interface Content { lex: Map<string, Lemma>; lessons: Lesson[]; kanji: Map<string, Kanji>; examples: Map<string, Sentence[]>; errors: string[] }

const SAY: Record<string, string> = { は: 'わ', へ: 'え', を: 'お' }
export const PUNCT = /^[。、！？「」・,.!?\s]+$/

/** 整句短句裡的助詞「は」唸 wa：漢字以外、不在句首句尾的「は」都算，「はぐれる」這類動詞除外 */
export const readPhrase = (markup: string) => markup.replace(/\{[^|}]+\|([^}]+)\}|(?<=.)は(?=.)(?!ぐれ)/g, (_, k) => k ?? 'わ')

export function parseLexicon(raw: string, errors: string[] = []) {
  const lex = new Map<string, Lemma>()
  for (const line of raw.split('\n')) {
    if (!line.trim() || line.startsWith('//')) continue
    const p = line.replace(/\{([^|}]+)\|([^}]+)\}/g, '{$1¦$2}').split('|').map(x => x.replace(/¦/g, '|').trim())
    const [m0, tag] = p[0].split('#'), surface = surfaceOf(m0), id = tag ? surface + '#' + tag : surface
    if (lex.has(id)) errors.push('字典重複：' + id)
    if (/\p{Script=Han}/u.test(m0.replace(/\{[^}]+\}/g, ''))) errors.push('字典漏標讀音：' + id)
    const kana = kanaOf(m0), kanaSay = p[1]?.endsWith('!') || undefined; if (kanaSay) p[1] = p[1].slice(0, -1)
    lex.set(id, { id, markup: m0, surface, kana, pos: p[1], zh: p[2], note: p[3] ?? '', say: p[1] === 'p' ? SAY[kana] ?? kana : p[1] === 'exp' ? readPhrase(m0) : kana, kanaSay })
  }
  return lex
}

export function parseTokens(src: string, lex: Map<string, Lemma>, errors: string[] = []): Token[] {
  return src.trim().split(/\s+/).map(w => {
    const p = w.replace(/\{([^|}]+)\|([^}]+)\}/g, '{$1¦$2}').split('/').map(x => x.replace(/¦/g, '|'))
    if (PUNCT.test(w)) return { markup: w, surface: w, kana: w }
    const surface = surfaceOf(p[0].split('#')[0]), id = p[1] || (p[0].includes('{') ? surface : p[0]), lemma = lex.get(id)
    if (!lemma) { errors.push(`字典查無「${id}」：${src}`); return { markup: p[0], surface, kana: kanaOf(p[0]) } }
    const fs = forms(lemma), explicit = p[0].includes('{')
    const form = fs.find(f => f.surface === surface && (!explicit || f.kana === kanaOf(p[0])))
    const markup = explicit ? p[0] : surface === lemma.surface ? lemma.markup : form?.markup
    if (!markup) { errors.push(`無法判斷變化「${w}」：${src}`); return { markup: surface, surface, kana: surface, lemma } }
    return { markup, surface, kana: kanaOf(markup), lemma, gloss: p[2], form: form && form.surface !== lemma.surface ? form : undefined }
  })
}

export function parseContent(lexRaw: string, lessonRaw: string, kanjiRaw: string): Content {
  const errors: string[] = [], lex = parseLexicon(lexRaw, errors), lessons: Lesson[] = [], kanji = new Map<string, Kanji>(), examples = new Map<string, Sentence[]>()
  let L: Lesson | undefined
  for (const raw of lessonRaw.split('\n')) {
    const line = raw.trim(); if (!line || line.startsWith('//')) continue
    const p = line.replace(/\{([^|}]+)\|([^}]+)\}/g, '{$1¦$2}').split('|').map(x => x.replace(/¦/g, '|').trim())
    if (line[0] === '#') { L = { id: p[0].slice(1).trim(), course: p[1], title: p[2], zh: p[3], kind: p[4], extra: p[5] ?? '', pics: (p[4] === 'dialog' || p[4] === 'text' ? p[5] : p[6])?.split(' ').filter(Boolean) ?? [], sentences: [] }; lessons.push(L); continue }
    if (!L) { errors.push('句子不屬於任何課程：' + line); continue }
    if (line[0] === '?') { L.choice = { q: p[0].slice(1), options: p.slice(1, -1).map(o => parseTokens(o, lex, errors)), why: p[p.length - 1] }; continue }
    const sp = p[0].match(/^([^\s>♀]+)(♀?)>\s+/), tokens = parseTokens(sp ? p[0].slice(sp[0].length) : p[0], lex, errors)
    if (!p[1]) errors.push('缺少中文：' + line)
    const s: Sentence = { id: `${L.id}-${L.sentences.length + 1}`, tokens, text: tokens.map(t => t.surface).join(''), kana: tokens.map(t => t.kana).join(''), zh: p[1] ?? '', speaker: sp?.[1], ...(sp && { who: sp[2] ? 'f' : sp[1] === '客' || sp[1] === '設計者' ? 'mb' : 'ma' }), lesson: L.id }
    L.sentences.push(s)
    for (const id of new Set(tokens.map(t => t.lemma?.id))) if (id) (examples.get(id) ?? examples.set(id, []).get(id)!).push(s)
  }
  for (const line of kanjiRaw.split('\n')) { if (!line.trim() || line.startsWith('//')) continue; const [c, zh, note] = line.trim().split('|'); kanji.set(c, { c, zh, note: note ?? '' }) }
  for (const l of examples.values()) l.sort((a, b) => a.text.length - b.text.length)
  for (const l of lessons) if (l.kind === 'words') for (const w of l.extra.split(' ')) { if (!lex.has(w)) errors.push('單字課查無：' + w); else if (!l.sentences.some(s => s.tokens.some(t => t.lemma?.id === w))) errors.push(`單字「${w}」在 ${l.id} 沒有例句`) }
  return { lex, lessons, kanji, examples, errors }
}
/** 單詞在文章中的朗讀文字 */
export const sayToken = (t: Token) => t.lemma && t.surface === t.lemma.surface && t.kana === t.lemma.kana ? t.lemma.say : t.kana

/** 語音引擎容易唸錯的寫法，改送假名 */
const FORCE = new Set(['十分', '明日', '一日', '梁', '七時', '九時', '辛く', '二日目', '何分', '数', '後', '日', '施主', '下地', '仕上げ', '今日', '辛い', '年'])
/** 大一點的數字送漢字，語音會當成一個數來唸，語調比一長串假名自然 */
const BIG = /^[一二三四五六七八九十百千万]{2,}$|^[一二三四五六七八九十百千万]{3,}円$/
export const spoken = (t: Token) => BIG.test(t.surface) ? t.surface : FORCE.has(t.surface) || t.lemma?.kanaSay || t.lemma?.pos === 'num' ? t.lemma?.kanaSay ? sayToken(t) : t.kana : t.surface
/** 句中有助詞「は」的短句，整串假名容易唸錯，改送原文 */
const PHR = (t: Token) => t.lemma?.pos === 'exp' && !t.lemma.kanaSay && t.surface === t.lemma.surface && t.lemma.say !== t.lemma.kana
/** 單獨唸一個詞。只有一個假名的名詞（歯、手、目）改送漢字，避免「は」被唸成 wa */
export const ttsToken = (t: Token) => BIG.test(t.surface) || PHR(t) || t.kana.length === 1 && t.lemma?.pos === 'n' && !t.lemma.kanaSay && !FORCE.has(t.surface) ? t.surface : sayToken(t)
