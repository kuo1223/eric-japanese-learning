/** 管理者用的私人教材。儲存庫是公開的，所以內容用密碼加密後才放進 src/content/private.json。
 * 四位數密碼只能避免別人隨手看到，擋不住有心破解的人，機密資料不要放在這裡 */
import { parseLexicon, parseTokens, type Sentence } from './content.ts'
import type { Lemma } from './japanese.ts'

export interface PrivateDoc { title: string; zh: string; sentences: Sentence[]; errors: string[] }
/** 以 | 分欄，略過注音標記裡的 | */
const cols = (s: string) => s.replace(/\{([^|}]+)\|([^}]+)\}/g, '{$1¦$2}').split('|').map(x => x.replace(/¦/g, '|').trim())
/** 格式：第一行「# 日文標題|中文標題」；「+ 」開頭是補充字典，格式同 lexicon.txt；其餘每行「日文|中文」，寫法同 lessons.txt */
export function parsePrivate(raw: string, base: Map<string, Lemma>): PrivateDoc {
  const errors: string[] = [], lines = raw.split('\n').map(x => x.trim()).filter(Boolean), [title, zh = ''] = cols((lines.shift() ?? '').replace(/^#/, ''))
  /* 主字典日後可能收錄同一個字，所以重複時以補充字典為準，不算錯 */
  const lex = new Map([...base, ...parseLexicon(lines.filter(x => x[0] === '+').map(x => x.slice(1).trim()).join('\n'), errors)])
  const sentences = lines.filter(x => x[0] !== '+').map((line, i): Sentence => {
    const [ja, zh] = cols(line), tokens = parseTokens(ja, lex, errors); if (!zh) errors.push('缺少中文：' + line)
    return { id: `priv-${i + 1}`, tokens, text: tokens.map(t => t.surface).join(''), kana: tokens.map(t => t.kana).join(''), zh: zh ?? '', lesson: 'priv' }
  })
  return { title, zh, sentences, errors }
}

export interface Sealed { n: number; salt: string; iv: string; data: string }
const b64 = (b: Uint8Array) => btoa(Array.from(b, x => String.fromCharCode(x)).join('')), raw = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
async function key(pin: string, salt: Uint8Array<ArrayBuffer>, n: number) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: n }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export async function seal(text: string, pin: string, n = 600_000): Promise<Sealed> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
  return { n, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pin, salt, n), new TextEncoder().encode(text)))) }
}
/** 密碼不對時回傳 undefined */
export async function unseal(s: Sealed, pin: string) {
  const k = await key(pin, raw(s.salt), s.n)
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw(s.iv) }, k, raw(s.data))) } catch { return undefined }
}
