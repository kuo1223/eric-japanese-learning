/** 管理者用的私人教材：內容只存在使用者的裝置，不在這個公開儲存庫。這裡只有解析格式和密碼比對 */
import { parseLexicon, parseTokens, type Sentence } from './content.ts'
import { POS, type Lemma } from './japanese.ts'

/** 以 | 分欄，略過注音標記裡的 | */
const cols = (s: string) => s.replace(/\{([^|}]+)\|([^}]+)\}/g, '{$1¦$2}').split('|').map(x => x.replace(/¦/g, '|').trim())
const isWord = (s: string) => { const c = cols(s); return c.length > 2 && c[1].replace(/!$/, '') in POS }
export interface PrivateDoc { title: string; zh: string; sentences: Sentence[]; errors: string[] }
/** 內容碼格式：第一行「# 日文標題|中文標題」；「+ 」開頭是補充字典，格式同 lexicon.txt；其餘每行「日文|中文」，寫法同 lessons.txt。
 * 從預覽畫面複製時，行首的「# 」「+ 」可能不見或變成清單符號，所以第一行一律當標題，字典行看第二欄是不是詞性 */
export function parsePrivate(raw: string, base: Map<string, Lemma>): PrivateDoc {
  const errors: string[] = [], out: PrivateDoc = { title: '', zh: '', sentences: [], errors }
  const lines = raw.split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('```')).map(x => x.replace(/^[+＋•●◦▪‣·*\-–]\s*/, '')).filter(Boolean), head = lines.shift() ?? ''
  if (isWord(head) || !cols(head)[1]) { errors.push('找不到開頭的標題，可能沒有複製到第一行。'); return out }
  ;[out.title, out.zh = ''] = cols(head.replace(/^[#＃]+/, ''))
  /* 主字典日後可能收錄同一個字，所以重複時以補充字典為準，不算錯 */
  const lex = new Map([...base, ...parseLexicon(lines.filter(isWord).join('\n'), errors)])
  for (const line of lines) {
    if (isWord(line)) continue
    const p = cols(line)
    if (!p[0] || !p[1]) { errors.push('缺少日文或中文：' + line); continue }
    try {
      const tokens = parseTokens(p[0], lex, errors)
      out.sentences.push({ id: `priv-${out.sentences.length + 1}`, tokens, text: tokens.map(t => t.surface).join(''), kana: tokens.map(t => t.kana).join(''), zh: p[1], lesson: 'priv' })
    } catch (e) { errors.push((e as Error).message) }
  }
  if (!out.sentences.length) errors.push('內容碼裡沒有句子。')
  return out
}
/** 密碼只存雜湊值。四位數只能擋隨手翻看，真正的保護是內容不上網 */
export async function pinHash(pin: string, salt: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin))
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('')
}
export const newSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('')
