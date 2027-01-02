/** 列出會唸到的日文，給 scripts/voice-make.py 產生預錄音檔：node --experimental-strip-types scripts/voice-list.ts
 * 輸出每一項：[程式送去唸的文字（音檔的鍵）, [[[寫法, 假名], …], …], 假名]。同一個鍵有好幾種寫法時（箸、橋都送「はし」）全部列出。 */
import { readFileSync } from 'node:fs'
import { parseContent, parseTokens, spoken, ttsToken, type Token } from '../src/lib/content.ts'
import { chunks, trim } from '../src/lib/chunks.ts'
import { forms, kanaOf, surfaceOf, type Lemma } from '../src/lib/japanese.ts'
import { kanaItem } from '../src/lib/listen.ts'
import { parseExtra, spokenOf } from '../src/lib/extra.ts'
import { parsePlan } from '../src/lib/plan.ts'
import { parsePlaces } from '../src/lib/places.ts'
import { parseTips } from '../src/lib/tips.ts'
import { parseGrammar, parseThemes } from '../src/kotoba/parse.ts'
import { parseKana } from '../src/kotoba/kanadata.ts'
import { parseTyping } from '../src/kotoba/typedata.ts'
const pairs = (m: string) => m.split(/(\{[^}]+\})/).filter(Boolean).map(x => { const y = /^\{([^|]+)\|([^}]+)\}$/.exec(x); return y ? [y[1], y[2]] : [x, x] })
const r = (f: string) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'), out = new Map<string, { t: Map<string, string[][]>; k: string }>()
/** 五十音和日打的例詞只有假名，語音引擎不知道是哪個詞，高低音會錯，所以補上漢字 */
const KANJI = Object.fromEntries('けさ今朝 たべもの食べ物 のみもの飲み物 ざっし雑誌 つづく続く どうぶつ動物 はっぱ葉っぱ さんぽ散歩 おきゃくさんお客さん いしゃ医者 しゅくだい宿題 しょくじ食事 ちゅうい注意 ぎゅうにゅう牛乳 にょうぼう女房 ひょう表 みゃく脈 みょうじ名字 りゃく略 りゅうがく留学 ぎゃく逆 ぎゅうにく牛肉 にんぎょう人形 かこ過去 さか坂 さっか作家 おっと夫 まて待て まって待って きて来て きって切手 ゆうき勇気 へいや平野 こうこう高校 もも桃 はっぴょう発表 あめ雨 いす椅子 えんぴつ鉛筆 かさ傘 きいろ黄色 くち口 こども子供 さくら桜 しろ白 すずしい涼しい せなか背中 そら空 ちち父 つき月 てがみ手紙 とけい時計 なつ夏 にじ虹 いぬ犬 ねこ猫 はな花 ひざ膝 ふゆ冬 へや部屋 ほん本 まど窓 みみ耳 むらさき紫 めがね眼鏡 やま山 ゆき雪 よる夜 からだ体 くるま車 はれ晴れ ろく六 わたし私 がっこう学校 どうぐ道具 げんき元気 ごはんご飯 みず水 かぜ風 ぞう象 でんわ電話 ゆび指 かべ壁 ぼうし帽子 きゅう九 きょう今日 おちゃお茶 ひゃく百 りょこう旅行 じゅう十 じょうず上手 さんびゃく三百 びょういん病院 ろっぴゃく六百 おと音'.split(' ').map(x => { const i = [...x].findIndex(c => /\p{Script=Han}/u.test(c)), a = [...x]; for (let n = 1; n < a.length; n++) { const k = a.slice(0, n).join(''), w = a.slice(n).join(''); if (/^[ぁ-んー]+$/.test(k) && n <= i && same(k, w)) return [k, w] } throw Error(x) }))
function same(k: string, w: string) { return new RegExp('^' + w.replace(/\p{Script=Han}+/gu, '.+') + '$').test(k) }
const plain = (k: string) => KANJI[k] ?? k
const add = (key: string, a: string[][], kana: string) => { a = a.filter(x => x[0]); if (!/[ぁ-んァ-ヶ一-龠々]/.test(key)) return; const o = out.get(key) ?? { t: new Map(), k: kana }, n = a.map(x => x[0]).join(''); out.set(key, o); if (!o.t.has(n)) o.t.set(n, a) }
const word = (t: Token) => { if (t.lemma) add(ttsToken(t), [[t.surface, t.kana]], t.kana) }
const lemma = (l: Lemma) => { const t = { markup: l.markup, surface: l.surface, kana: l.kana, lemma: l }; word(t); add(l.say, [[l.surface, l.kana]], l.kana) }
const line = (a: Token[]) => add(a.map(spoken).join(''), a.map(t => [t.surface, t.kana]), a.map(t => t.kana).join(''))
/** 句子：整句和每個詞；分段練習的每一種接法放後面 */
const later: Token[][] = []
const sent = (a: Token[], seg = true) => {
  line(a); a.forEach(word); if (seg) later.push(a)
}
const segs = (a: Token[]) => {
  const p = chunks(a); if (p.length > 1) for (let x = 0; x < p.length; x++) for (let y = x; y < p.length; y++) { const t = trim(p.slice(x, y + 1).flat()); if (t.length === 1) word(t[0]); else line(t) }
}
const c = parseContent(r('content/lexicon.txt'), r('content/lessons.txt'), r('content/kanji.txt')), yes = () => true
const th = parseThemes(r('content/lexicon.txt'), r('kotoba/lexicon.txt'), r('kotoba/themes.txt'), yes), g = parseGrammar(r('kotoba/grammar.txt'), th.lex, yes), kn = parseKana(r('kotoba/kana.txt'), yes)
for (const u of kn.units) for (const i of u.rows.flatMap(x => x.items)) { const k = kanaItem(i.k).ja; add(u.kind === 'word' ? i.k : k, u.kind === 'word' ? [[plain(i.k), i.k]] : [[k, i.k]], i.k); if (i.word) { add(i.word, [[plain(i.word), i.word]], i.word); add(kanaItem(i.k, i.word).ja, [[k, i.k], ['。', ''], [plain(i.word), i.word]], i.k + i.word) } }
for (const l of c.lessons) { for (const s of l.sentences) sent(s.tokens); for (const o of l.choice?.options ?? []) sent(o, false) }
for (const x of r('content/particles.txt').split('\n').filter(l => l.trim() && !l.startsWith('//'))) { const [q, a] = x.split('|'), [pre, post] = q.split('＿'), T = (s: string) => s.trim() ? parseTokens(s, c.lex, []) : []; sent([...T(pre), ...T(a), ...T(post)], false) }
for (const x of th.themes) for (const w of x.words) { sent(w.tokens); lemma(w.lemma) }
for (const l of g.lessons) { for (const x of l.ex) sent(x.tokens); for (const f of l.fills) sent([...f.pre, f.ans, ...f.post], false); for (const s of l.drill!.slots) sent([...l.drill!.pre, s.token, ...l.drill!.post]) }
for (const w of parsePlan(r('content/plan.txt'), th.lex).weeks) for (const x of w.say) add(x.ja, pairs(x.m), kanaOf(x.m))
for (const u of parseTyping(r('kotoba/typing.txt')).units) for (const w of u.words) { const s = w.say ?? w.ja, k = /^[ぁ-んー]+$/.test(s) ? s : w.k; add(s, [[plain(w.ja), k]], k); add(w.ja, [[plain(w.ja), k]], k) }
for (const t of parseTips(r('content/tips.txt')).tips) add(t.ja, pairs(t.m.replace(/^〜/, '')), kanaOf(t.m).replace(/^〜/, ''))
for (const p of parsePlaces(r('content/places.txt')).places) add(p.kana, [[p.m, p.kana]], p.kana)
for (const x of parseExtra(r('content/extra.txt')).extras.flatMap(x => x.ex)) { const m = spokenOf(x.m), same = x.say === surfaceOf(m); add(x.say, same ? pairs(m) : [[x.say, x.say]], same ? kanaOf(m) : x.say) }
/* 設定頁的試聽句 */
for (const [k, n] of [['この壁の仕上げは木材です。', 'このかべのしあげはもくざいです。'], ['おはようございます。', 'おはようございます。'], ['こんにちは。今日はいい天気です。', 'こんにちは。きょうはいいてんきです。']]) add(k, [[k, n]], n)
for (const a of later) segs(a)
/* 字典裡其餘的字和動詞變化，只有點開解說才會唸到 */
for (const l of [...c.lex.values(), ...th.lex.values()]) lemma(l)
for (const l of [...c.lex.values(), ...th.lex.values()]) { for (const f of forms(l)) word({ markup: f.markup, surface: f.surface, kana: f.kana, lemma: l, form: f }) }
console.log(JSON.stringify([...out].map(([k, v]) => [k, [...v.t.values()], v.k])))
