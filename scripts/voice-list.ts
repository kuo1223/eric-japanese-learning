/** 列出課程裡所有會唸到的日文，給 scripts/voice-make.py 產生預錄音檔：node --experimental-strip-types scripts/voice-list.ts d11 …
 * 輸出每一項：[程式送去唸的文字（音檔的鍵）, 原文, 假名] */
import { readFileSync } from 'node:fs'
import { parseContent, spoken, ttsToken, type Token } from '../src/lib/content.ts'
import { chunks, trim } from '../src/lib/chunks.ts'
const r = (f: string) => readFileSync(new URL('../src/content/' + f, import.meta.url), 'utf8'), c = parseContent(r('lexicon.txt'), r('lessons.txt'), r('kanji.txt')), out = new Map<string, string[]>()
const word = (t: Token) => { if (t.lemma && !out.has(ttsToken(t))) out.set(ttsToken(t), [t.surface, t.kana]) }
const line = (a: Token[]) => { const k = a.map(spoken).join(''); if (k && !out.has(k)) out.set(k, [a.map(t => t.surface).join(''), a.map(t => t.kana).join('')]) }
for (const id of process.argv.slice(2)) {
  const l = c.lessons.find(x => x.id === id); if (!l) throw Error('沒有這一課：' + id)
  for (const s of l.sentences) {
    line(s.tokens); for (const t of s.tokens) { word(t); if (t.lemma) word({ ...t.lemma, lemma: t.lemma, form: undefined } as unknown as Token) }
    const p = chunks(s.tokens); for (let a = 0; a < p.length; a++) for (let b = a; b < p.length; b++) { const t = trim(p.slice(a, b + 1).flat()); if (t.length === 1) word(t[0]); else line(t) }
  }
}
/* 設定頁的試聽句 */
for (const [k, n] of [['この壁の仕上げは木材です。', 'このかべのしあげはもくざいです。'], ['おはようございます。', 'おはようございます。'], ['こんにちは。今日はいい天気です。', 'こんにちは。きょうはいいてんきです。']]) out.set(k, [k, n])
console.log(JSON.stringify([...out].map(([k, v]) => [k, ...v]), null, 0))
