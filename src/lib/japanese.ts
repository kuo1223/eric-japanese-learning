/** 日文處理：注音標記、動詞與形容詞變化、詞形說明。沒有介面相依，可單獨測試。 */
export type Pos = string
export interface Lemma { id: string; markup: string; surface: string; kana: string; pos: Pos; zh: string; note: string; say: string; /** 一律送假名給語音，避免多音字唸錯 */ kanaSay?: boolean }
export interface Form { name: string; surface: string; kana: string }

const RUBY = /\{([^|{}]+)\|([^|{}]+)\}/g
export const surfaceOf = (m: string) => m.replace(RUBY, '$1')
export const kanaOf = (m: string) => m.replace(RUBY, '$2')
export interface Part { text: string; ruby?: string }
export function parts(m: string): Part[] {
  const out: Part[] = []; let last = 0
  for (const x of m.matchAll(RUBY)) {
    if (x.index! > last) out.push({ text: m.slice(last, x.index) })
    out.push({ text: x[1], ruby: x[2] }); last = x.index! + x[0].length
  }
  if (last < m.length) out.push({ text: m.slice(last) })
  return out
}
export const POS: Record<string, string> = {
  n: '名詞', pn: '代名詞・疑問詞', v5: '動詞（五段／第一類）', v1: '動詞（一段／第二類）', vs: '動詞（する／第三類）', v: '動詞（する／第三類）', vk: '動詞（来る／第三類）',
  ai: 'い形容詞', an: 'な形容詞', adv: '副詞', p: '助詞', aux: '助動詞', conj: '接續詞', num: '數量詞', exp: '慣用表達', suf: '接尾詞', ren: '連體詞',
}
export const isVerb = (p: Pos) => p[0] === 'v'

const ROW: Record<string, string> = { う: 'わいうえお', く: 'かきくけこ', ぐ: 'がぎぐげご', す: 'さしすせそ', つ: 'たちつてと', ぬ: 'なにぬねの', ぶ: 'ばびぶべぼ', む: 'まみむめも', る: 'らりるれろ' }
const TE: Record<string, [string, string]> = { う: ['って', 'った'], つ: ['って', 'った'], る: ['って', 'った'], む: ['んで', 'んだ'], ぶ: ['んで', 'んだ'], ぬ: ['んで', 'んだ'], く: ['いて', 'いた'], ぐ: ['いで', 'いだ'], す: ['して', 'した'] }

/** 以標記字串運算，漢字讀音會一起保留。回傳 [名稱, 標記] */
function build(m: string, pos: Pos): [string, string][] {
  const end = m.slice(-1), st = m.slice(0, -1)
  if (isVerb(pos)) {
    let i: string, a: string, te: string, ta: string, ba: string, pot: string, vol: string, nai: string
    if (pos === 'v1') { i = a = st; te = st + 'て'; ta = st + 'た'; ba = st + 'れば'; pot = st + 'られる'; vol = st + 'よう' }
    else if (pos === 'vs' || pos === 'v') { const b = m.slice(0, -2); i = a = b + 'し'; te = b + 'して'; ta = b + 'した'; ba = b + 'すれば'; pot = b + 'できる'; vol = b + 'しよう' }
    else if (pos === 'vk') { i = '{来|き}'; a = '{来|こ}'; te = i + 'て'; ta = i + 'た'; ba = '{来|く}れば'; pot = a + 'られる'; vol = a + 'よう' }
    else {
      const r = ROW[end]; if (!r) throw new Error('五段動詞字尾錯誤：' + m)
      i = st + r[1]; a = st + r[0]; ba = st + r[3] + 'ば'; pot = st + r[3] + 'る'; vol = st + r[4] + 'う'
      const t = surfaceOf(m) === '行く' ? ['って', 'った'] : TE[end]; te = st + t[0]; ta = st + t[1]
    }
    nai = surfaceOf(m) === 'ある' ? '' : a
    const potStem = pot.slice(0, -1)
    const f: [string, string][] = [
      ['辭書形（原形）', m], ['ます形・禮貌', i + 'ます'], ['禮貌過去', i + 'ました'], ['禮貌否定', i + 'ません'], ['禮貌過去否定', i + 'ませんでした'], ['禮貌提議（……吧）', i + 'ましょう'],
      ['て形', te], ['た形・過去', ta], ['ない形・否定', nai + 'ない'], ['過去否定', nai + 'なかった'], ['否定中止（因為不……）', nai + 'なくて'], ['否定（不……就、不……而）', nai + 'ないで'], ['否定條件（不……的話）', nai + 'なければ'],
      ['願望（想……）', i + 'たい'], ['連用形（ます形去掉ます）', i], ['條件形 ば（如果……）', ba], ['條件形 たら（如果、之後）', ta + 'ら'], ['意向形（打算……）', vol],
    ]
    if (!['いる', 'ある', 'できる'].includes(surfaceOf(m))) f.push(['可能形（能夠……）', pot], ['可能形・禮貌', potStem + 'ます'], ['可能形・禮貌否定', potStem + 'ません'])
    return f
  }
  if (pos === 'ai') {
    const s = surfaceOf(m) === 'いい' ? 'よ' : st
    return [['原形', m], ['過去', s + 'かった'], ['否定', s + 'くない'], ['過去否定', s + 'くなかった'], ['て形（連接）', s + 'くて'], ['副詞形（……地、變得……）', s + 'く'], ['條件形（如果……）', s + 'ければ']]
  }
  if (pos === 'an') return [['基本', m], ['禮貌', m + 'です'], ['過去・禮貌', m + 'でした'], ['否定・禮貌', m + 'ではありません'], ['連接', m + 'で'], ['修飾名詞', surfaceOf(m) === '同じ' ? m : m + 'な'], ['副詞形', m + 'に']]
  if (surfaceOf(m) === 'です') return [['現在・禮貌', 'です'], ['過去・禮貌', 'でした'], ['否定・禮貌', 'ではありません'], ['普通形', 'だ'], ['普通過去', 'だった'], ['連接形', 'で'], ['推測', 'でしょう']]
  return []
}
export interface MForm extends Form { markup: string }
const cache = new Map<string, MForm[]>()
export function forms(l: Pick<Lemma, 'markup' | 'pos'>): MForm[] {
  const k = l.markup + l.pos; let r = cache.get(k)
  if (!r) { r = build(l.markup, l.pos).map(([name, markup]) => ({ name, markup, surface: surfaceOf(markup), kana: kanaOf(markup) })); cache.set(k, r) }
  return r
}
export const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))

const RM: Record<string, string> = {}
{
  const v = 'aiueo', add = (c: string, k: string) => [...k].forEach((x, i) => { if (x !== ' ') RM[c + v[i]] = x })
  add('', 'あいうえお'); add('k', 'かきくけこ'); add('s', 'さしすせそ'); add('t', 'たちつてと'); add('n', 'なにぬねの'); add('h', 'はひふへほ'); add('m', 'まみむめも'); add('y', 'や ゆ よ'); add('r', 'らりるれろ'); add('w', 'わ   を')
  add('g', 'がぎぐげご'); add('z', 'ざじずぜぞ'); add('d', 'だぢづでど'); add('b', 'ばびぶべぼ'); add('p', 'ぱぴぷぺぽ')
  Object.assign(RM, { shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ', ji: 'じ', sha: 'しゃ', shu: 'しゅ', sho: 'しょ', cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', ja: 'じゃ', ju: 'じゅ', jo: 'じょ', '-': 'ー', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', she: 'しぇ', che: 'ちぇ', je: 'じぇ', wi: 'うぃ', we: 'うぇ', thi: 'てぃ', dhi: 'でぃ' })
  for (const [c, k] of Object.entries({ k: 'き', g: 'ぎ', n: 'に', h: 'ひ', b: 'び', p: 'ぴ', m: 'み', r: 'り', s: 'し', t: 'ち', z: 'じ' })) for (const [a, y] of [['a', 'ゃ'], ['u', 'ゅ'], ['o', 'ょ']]) RM[c + 'y' + a] = k + y
}
/** 羅馬字轉平假名，供沒有日文鍵盤時作答。 */
export function romajiToHira(s: string): string {
  s = s.toLowerCase(); let out = ''
  for (let i = 0; i < s.length;) {
    if (s[i] === s[i + 1] && /[bcdfghjklmpqrstvwxyz]/.test(s[i])) { out += 'っ'; i++; continue }
    if (s[i] === 't' && s[i + 1] === 'c' && s[i + 2] === 'h') { out += 'っ'; i++; continue }
    if (s[i] === 'n' && (s[i + 1] === "'" || !/[aiueoy]/.test(s[i + 1] || 'x'))) { out += 'ん'; i += s[i + 1] === "'" ? 2 : s[i + 1] === 'n' && !/[aiueoy]/.test(s[i + 2] || 'x') ? 2 : 1; continue }
    const n = [3, 2, 1].find(n => RM[s.slice(i, i + n)])
    if (n) { out += RM[s.slice(i, i + n)]; i += n } else out += s[i++]
  }
  return out
}
export const normKana = (s: string) => toHira(romajiToHira(s.normalize('NFKC').replace(/[\s。、・]/g, '')))

/* 假名轉羅馬字（平文式） */
const RT: Record<string, string> = {}
'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ぁa ぃi ぅu ぇe ぉo'.split(' ').forEach(x => { RT[x[0]] = x.slice(1) })
export function toRomaji(k: string) {
  k = k.replace(/^こん(にち|ばん)は$/, 'こん$1わ')
  const h = k.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)); let o = '', dbl = false
  for (let i = 0; i < h.length; i++) {
    const c = h[i], n = h[i + 1]
    if (c === 'っ') { dbl = true; continue }
    if (c === 'ー') { o += o.slice(-1); continue }
    let r = RT[c] ?? c
    if (n && 'ゃゅょ'.includes(n)) { const y = { ゃ: 'a', ゅ: 'u', ょ: 'o' }[n]!; r = /^(sh|ch|j)/.test(r) ? r.slice(0, -1) + y : r.slice(0, -1) + 'y' + y; i++ }
    else if (n && 'ぁぃぇぉ'.includes(n) && r.length > 1) { r = r.slice(0, -1) + RT[n]; i++ }
    if (dbl) { r = (r.startsWith('ch') ? 't' : r[0]) + r; dbl = false }
    o += r
  }
  return o
}
