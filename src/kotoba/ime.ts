/** 模擬日文輸入法的羅馬字輸入。規則和 Mac、Windows 的輸入法一致，所以打錯時出現的字也一樣。沒有介面相依 */
export const hira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
export const kata = (s: string) => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96))
export const isKata = (s: string) => /[ァ-ヶ]/.test(s)

/** 按鍵 → 假名。同一個假名的第一種打法是教材用的主要打法 */
const T = new Map<string, string>(), V = 'aiueo'
{
  const row = (c: string, k: string) => k.split(' ').forEach((x, i) => { if (x !== '_') T.set(c + V[i], x) }), many = (o: Record<string, string>) => { for (const [k, v] of Object.entries(o)) T.set(k, v) }
  row('', 'あ い う え お'); row('k', 'か き く け こ'); many({ sa: 'さ', shi: 'し', si: 'し', su: 'す', se: 'せ', so: 'そ', ta: 'た', chi: 'ち', ti: 'ち', tsu: 'つ', tu: 'つ', te: 'て', to: 'と' })
  row('n', 'な に ぬ ね の'); many({ ha: 'は', hi: 'ひ', fu: 'ふ', hu: 'ふ', he: 'へ', ho: 'ほ' }); row('m', 'ま み む め も'); row('y', 'や _ ゆ _ よ'); row('r', 'ら り る れ ろ'); many({ wa: 'わ', wo: 'を', nn: 'ん', "n'": 'ん', xn: 'ん' })
  row('g', 'が ぎ ぐ げ ご'); many({ za: 'ざ', ji: 'じ', zi: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ' }); row('d', 'だ ぢ づ で ど'); row('b', 'ば び ぶ べ ぼ'); row('p', 'ぱ ぴ ぷ ぺ ぽ')
  const y = (c: string, k: string) => row(c, `${k}ゃ ${k}ぃ ${k}ゅ ${k}ぇ ${k}ょ`)
  many({ sha: 'しゃ', shu: 'しゅ', she: 'しぇ', sho: 'しょ', cha: 'ちゃ', chu: 'ちゅ', che: 'ちぇ', cho: 'ちょ', ja: 'じゃ', ju: 'じゅ', je: 'じぇ', jo: 'じょ' })
  for (const [c, k] of ['kき', 'gぎ', 'nに', 'hひ', 'bび', 'pぴ', 'mみ', 'rり', 'sし', 'tち', 'cち', 'zじ', 'jじ', 'dぢ']) y(c + 'y', k)
  row('f', 'ふぁ ふぃ _ ふぇ ふぉ'); many({ wi: 'うぃ', we: 'うぇ', whi: 'うぃ', whe: 'うぇ', who: 'うぉ', vu: 'ゔ', va: 'ゔぁ', vi: 'ゔぃ', ve: 'ゔぇ', vo: 'ゔぉ', tsa: 'つぁ', tse: 'つぇ', tso: 'つぉ', twu: 'とぅ', dwu: 'どぅ' })
  row('th', 'てゃ てぃ てゅ てぇ てょ'); row('dh', 'でゃ でぃ でゅ でぇ でょ')
  for (const c of 'lx') { row(c, 'ぁ ぃ ぅ ぇ ぉ'); row(c + 'y', 'ゃ ぃ ゅ ぇ ょ'); T.set(c + 'tu', 'っ'); T.set(c + 'tsu', 'っ'); T.set(c + 'wa', 'ゎ') }
  many({ '-': 'ー', ',': '、', '.': '。', '/': '・', '[': '「', ']': '」' })
}
const PRE = new Set([...T.keys()].flatMap(k => Array.from({ length: k.length }, (_, i) => k.slice(0, i + 1)))), BY = new Map<string, string[]>()
for (const [k, v] of T) BY.set(v, [...(BY.get(v) ?? []), k])

/** 已經變成假名的部分（連同按了哪些鍵），以及還在等下一個鍵的字母 */
export interface Typed { bits: { k: string; keys: string }[]; pend: string }
export const none: Typed = { bits: [], pend: '' }
export const text = (t: Typed) => t.bits.map(b => b.k).join('')
export const keysOf = (t: Typed) => t.bits.map(b => b.keys).join('') + t.pend
const settle = (bits: Typed['bits'], p: string): Typed => {
  bits = [...bits]
  for (;;) {
    if (!p) break
    if (T.has(p)) { bits.push({ k: T.get(p)!, keys: p }); p = ''; break }
    if (PRE.has(p)) break
    if (p[0] === 'n' && p.length > 1) { bits.push({ k: 'ん', keys: 'n' }); p = p.slice(1) }
    else if (p[0] === p[1] && /[b-df-hj-mp-tv-z]/.test(p[0])) { bits.push({ k: 'っ', keys: p[0] }); p = p.slice(1) }
    else if (p.startsWith('tch')) { bits.push({ k: 'っ', keys: 't' }); p = p.slice(1) }
    else if (p === 'tc') break
    else { bits.push({ k: p[0], keys: p[0] }); p = p.slice(1) }
  }
  return { bits, pend: p }
}
export const press = (t: Typed, c: string): Typed => settle(t.bits, t.pend + c.toLowerCase())
export function back(t: Typed): Typed {
  if (t.pend) return { ...t, pend: t.pend.slice(0, -1) }
  const l = t.bits.at(-1); if (!l) return t
  return { bits: l.k.length > 1 ? [...t.bits.slice(0, -1), { k: l.k.slice(0, -1), keys: BY.get(l.k.slice(0, -1))?.[0] ?? '' }] : t.bits.slice(0, -1), pend: '' }
}
/** 按 Enter：最後剩一個 n 會變成「ん」 */
export const enter = (t: Typed): Typed => t.pend === 'n' ? { bits: [...t.bits, { k: 'ん', keys: 'n' }], pend: '' } : t
export const typeAll = (s: string) => [...s].reduce(press, none)
export const convert = (s: string) => { const t = enter(typeAll(s)); return text(t) + t.pend }

/** 開頭這個音有哪些打法：[假名, 打法]。能一起打的（きゃ）排在分開打的前面 */
function first(h: string): [string, string[]][] {
  const out: [string, string[]][] = [], two = BY.get(h.slice(0, 2)); if (h.length > 1 && two) out.push([h.slice(0, 2), two])
  if (h[0] === 'っ' && h[1]) for (const [k, o] of first(h.slice(1))) { const d = o.filter(x => /^[^aiueon]/.test(x) && /^[a-z]/.test(x)); if (d.length) out.push(['っ' + k, d.flatMap(x => x.startsWith('ch') ? [x[0] + x, 't' + x] : [x[0] + x])]) }
  const one = BY.get(h[0]); if (one) out.push([h[0], one]); return out
}
/** 主要打法，一個音一組 */
export function guide(s: string): { k: string; keys: string }[] {
  const out: { k: string; keys: string }[] = []; let h = hira(s)
  while (h) { const f = first(h)[0]; if (!f) throw new Error('沒有打法：' + h[0]); const src = [...s].slice([...s].length - [...h].length); out.push({ k: src.slice(0, f[0].length).join(''), keys: f[1][0] }); h = h.slice(f[0].length) }
  return out
}
export const keys = (s: string) => guide(s).map(x => x.keys).join('')
/** 其他打法，給對照表用 */
export const also = (k: string) => (BY.get(hira(k)) ?? []).slice(1)
/** 到目前為止對不對，以及下一個該按的鍵；打錯時 next 是 undefined */
export function check(s: string, t: Typed): { good: boolean; done: boolean; next?: string } {
  const h = hira(s), got = text(t); if (!h.startsWith(got)) return { good: false, done: false }
  const rest = h.slice(got.length); if (!rest) return { good: !t.pend, done: !t.pend }
  for (const [, o] of first(rest)) for (const k of o) if (k.startsWith(t.pend) && k.length > t.pend.length) return { good: true, done: false, next: k[t.pend.length] }
  /* 一個 n 接其他子音也會變成「ん」，要等下一個鍵才知道 */
  return { good: false, done: false }
}

const DAKU = ['かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ', 'ただ', 'ちぢ', 'つづ', 'てで', 'とど', 'はばぱ', 'ひびぴ', 'ふぶぷ', 'へべぺ', 'ほぼぽ']
/** 打錯的原因，用初學者看得懂的話說明 */
export function why(s: string, got: string): string {
  const h = hira(s), g = hira(got), d = [...h].findIndex((c, i) => c !== g[i]); if (d < 0) return '後面多打了字。'
  const a = h[d], b = g[d], p = h[d - 1], one = (k: string) => BY.get(k)?.[0] ?? '', pair = (x: string, y: string) => a === x && b === y
  if (a === 'ん') return '「ん」要打 nn。只按一個 n，會和後面的字黏在一起。'
  if (p === 'ん' && 'なにぬねの'.includes(a)) return `「ん」用掉兩個 n，後面的「${a}」還要自己的 n，總共要按三次 n。`
  if (a === 'っ') return '小的「っ」要把後面的子音多按一次。'
  if (b === 'っ') return '子音按了兩次，所以多出小的「っ」。'
  if ('ゃゅょ'.includes(a)) return `小的「${a}」要和前面一起打：「${p}${a}」是 ${one(p + a)}。`
  if (h[d + 1] && 'ゃゅょ'.includes(h[d + 1])) return `「${a}${h[d + 1]}」要一起打：${one(a + h[d + 1])}。`
  if (a === 'ー') return '片假名的長音「ー」按減號鍵。'
  if (b === 'ー') return '平假名的長音不用減號鍵，照寫的字打。'
  if (pair('づ', 'ず')) return '「ず」和「づ」同音，但「づ」要打 du。'
  if (pair('ぢ', 'じ')) return '「じ」和「ぢ」同音，但「ぢ」要打 di。'
  if (pair('ず', 'づ')) return '「ず」打 zu，du 是「づ」。'
  if (pair('じ', 'ぢ')) return '「じ」打 ji，di 是「ぢ」。'
  if (pair('を', 'お')) return '助詞「を」唸 o，但要打 wo。'
  if (pair('は', 'わ')) return '這裡的「は」唸 wa，但要打 ha。'
  if (pair('へ', 'え')) return '助詞「へ」唸 e，但要打 he。'
  if (a === 'う' && p && /[ouぉょゅおこそとのほもよろごぞどぼぽをうくすつぬふむゆるぐずづぶぷ]/.test(p)) return '這裡的長音寫「う」，要打 u。'
  if (a === 'い' && p && /[えけせてねへめれげぜでべぺ]/.test(p)) return '這裡的長音寫「い」，要打 i。'
  if (b && /[a-z]/.test(b)) return `字母「${b}」拼不成假名。`
  if (b && DAKU.some(x => x.includes(a) && x.includes(b))) return `「${a}」和「${b}」差在有沒有點或圈，「${a}」打 ${one(a)}。`
  if (!b) return `接下來是「${a}」，打 ${one(a)}。`
  return `這裡應該是「${a}」，打 ${one(a)}。`
}
