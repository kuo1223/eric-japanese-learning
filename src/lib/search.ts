/** 單字庫搜尋：寫法、假名、羅馬拼音、中文都可以，最接近的排前面 */
import { forms, normKana, toRomaji, type Lemma } from './japanese.ts'

const V = ['あかさたなはまやらわがざだばぱゃぁ', 'いきしちにひみりぎじびぴぃ', 'うくすつぬふむゆるぐずぶぷゅぅ', 'えけせてねへめれげぜでべぺぇ', 'おこそとのほもよろごぞどぼぽょぉ']
const vowel = (c?: string) => c ? V.findIndex(x => x.includes(c)) : -1
/** 統一寫法：「ー」改成母音，同音的假名合併 */
const plain = (s: string) => [...normKana(s)].reduce((o, c) => o + (c === 'ー' ? 'あいうえお'[vowel(o.at(-1))] ?? '' : ({ ぢ: 'じ', づ: 'ず', を: 'お' } as Record<string, string>)[c] ?? c), '')
/** 去掉長音，讓 kyoto、kohi 也找得到「京都」「コーヒー」 */
const short = (s: string) => [...s].reduce((o, c) => { const a = vowel(o.at(-1)), b = 'あいうえお'.indexOf(c); return b >= 0 && (a === b || a === 4 && b === 2) ? o : o + c }, '')

const memo = new WeakMap<Lemma, { full: string[]; short: string[]; forms: string[]; ro: string[] }>()
function keys(l: Lemma) {
  let k = memo.get(l)
  if (!k) { const full = [...new Set([l.kana, l.say].map(plain))]; memo.set(l, k = { full, short: full.map(short), ro: [l.kana, l.say].map(toRomaji), forms: forms(l).flatMap(f => [f.surface, plain(f.kana)]) }) }
  return k
}

export function search(list: Lemma[], query: string): Lemma[] {
  const q = query.normalize('NFKC').trim().toLowerCase().replace(/[āâīîūûēêōô]/g, c => 'aaiiuueeoo'['āâīîūûēêōô'.indexOf(c)]).replace(/[’‘`]/g, "'")
  if (!q) return list
  const latin = /^[a-z' -]+$/.test(q), typed = q.replace(/[' -]/g, ''), kana = (s: string) => /^[ぁ-ゖ]+$/.test(s) ? s : ''
  const run = (k0: string) => {
    const k1 = k0 && short(k0)
    const rank = (l: Lemma) => {
      const s = l.surface.toLowerCase(), zh = l.zh.toLowerCase(), k = keys(l)
      if (s === q || k0 && k.full.includes(k0) || latin && k.ro.includes(typed)) return 0
      if (k1 && k.short.includes(k1) || zh.split(/[、；，（）]/).includes(q)) return 1
      if (s.startsWith(q) || latin && typed && k.ro.some(x => x.startsWith(typed)) || k0 && [...k.full, ...k.short].some(x => x.startsWith(k0))) return 2
      if (k1.length > 2 && k.short.some(x => x.startsWith(k1))) return 3
      if (s.includes(q) || zh.includes(q) || k0 && [...k.full, ...k.short].some(x => x.includes(k0))) return 4
      /* 變化形：打「食べます」也找得到「食べる」 */
      if (k.forms.some(f => f === q || q.length > 1 && f.startsWith(q) || k0.length > 2 && f.startsWith(k0))) return 5
      return -1
    }
    return list.map(l => [rank(l), l] as const).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]).map(x => x[1])
  }
  const k = plain(latin ? q.replace(/m(?=[bp])/g, 'n') : q), hit = run(kana(k)), part = kana(k.replace(/[a-z]+$/, ''))
  /* 羅馬字還沒打完（例如 tabemas），先用已經拼成假名的部分找 */
  return hit.length || !part || part === k ? hit : run(part)
}
