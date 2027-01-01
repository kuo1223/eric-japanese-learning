/** 連續聽的內容：把各種教材整理成同一種格式，並確保一輪不超過 4 分鐘 */
import { spoken, ttsToken, type Token, type Who } from './content.ts'
import type { Lemma } from './japanese.ts'

/** ja 送去唸的日文、zh 送去唸的中文（空的就不唸）、m 畫面上的日文、show 畫面上的中文、n 拍數 */
export interface LItem { ja: string; zh: string; m: string; show: string; n: number; /** 會話角色的聲音 */ who?: Who; /** 開口說的情境圖 */ pic?: string; /** 固定用這個模式播，不看設定 */ mode?: 'ja' | 'zhja' }
export const LIMIT = 240
/** 括號裡的說明改成聽得順的說法：（自己的）爸爸 → 自己的爸爸；你好（白天）→ 你好，白天 */
export const sayZh = (s: string) => s.replace(/^（([^）]*)）/, '$1').replace(/（([^）]*)）/g, '，$1').replace(/[／;；]/g, '，')
const beat = (kana: string) => kana.replace(/[ゃゅょャュョァィェォ。、！？「」\s]/g, '').length
const make = (ja: string, zh: string, m: string, kana: string): LItem => ({ ja, zh: sayZh(zh), m, show: zh, n: beat(kana) })
export const wordItem = (l: Lemma): LItem => make(ttsToken({ markup: l.markup, surface: l.surface, kana: l.kana, lemma: l }), l.zh, l.markup, l.kana)
/** 收進不熟複習區的字：變化形收原形；讀音和字典不同的照原樣收 */
export const hardItem = (t: Token): LItem => t.form || t.kana === t.lemma!.kana ? wordItem(t.lemma!) : make(ttsToken(t), t.gloss ?? t.lemma!.zh, t.markup, t.kana)
export const sentItem = (t: Token[], zh: string, who?: Who): LItem => ({ ...make(t.map(spoken).join(''), zh, t.map(x => x.markup).join(''), t.map(x => x.kana).join('')), ...(who && { who }) })
const kata = (s: string) => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96))
/** 單一假名送片假名，避免「は、へ」被當助詞；有例詞就接著唸例詞 */
export const kanaItem = (k: string, word = '', zh = ''): LItem => make(kata(k) + (word && '。' + word), word && zh, word ? `${k}　${word}` : k, k + word)
export const plainItem = (ja: string, zh: string): LItem => make(ja, zh, ja, ja)

/** 三種模式中最久的一種，一輪大約幾秒（1.0× 速度，每秒約 6.5 拍；head 是暖機和提示音） */
export function loopSec(items: LItem[]) {
  const head = 1.2, say = (n: number) => n / 6.5 + .3, gap = (j: number) => Math.max(1.2, j * 1.2), sum = (f: (j: number, z: number) => number) => items.reduce((a, x) => a + head + f(say(x.n), x.zh ? say(x.zh.length * 1.6) : 0), 0)
  return Math.max(sum((j, z) => 3 * (j + gap(j)) + (z && z + 1.2)), sum((j, z) => (z && z + 3) + j + gap(j)))
}
/** 太長就平均分段，每段都在 4 分鐘內 */
export function split(items: LItem[]): LItem[][] {
  for (let k = 1; ; k++) { const n = Math.ceil(items.length / k), a = Array.from({ length: k }, (_, i) => items.slice(i * n, i * n + n)).filter(x => x.length); if (n <= 1 || a.every(x => loopSec(x) <= LIMIT)) return a }
}
/** 車上聽：每段約 4 分鐘，先播日文三次，再播中文→日文，最長約 30 分鐘 */
export function carList(items: LItem[], max = 1800): LItem[] {
  const out: LItem[] = []; let t = 0
  for (const x of split(items.filter((y, i) => y.zh && items.findIndex(z => z.m === y.m) === i))) { const d = loopSec(x) * 2; if (out.length && t + d > max) break; t += d; out.push(...x.map(y => ({ ...y, mode: 'ja' as const })), ...x.map(y => ({ ...y, mode: 'zhja' as const }))) }
  return out
}
