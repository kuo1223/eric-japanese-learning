/** 延伸閱讀：解析 src/content/extra.txt，格式寫在檔案開頭 */
import { parts, surfaceOf } from './japanese.ts'
export interface Extra { id: string; title: string; at: string[]; text: string[]; ex: { m: string; zh: string; say: string }[] }
/** 單元的寫法和網址相同，其餘都是單字或短句 */
export const isUnit = (x: string) => /^(theme|g|lesson|k)-/.test(x)

/** 「買う → 買って」唸的時候，箭頭當成停頓 */
export const spokenOf = (m: string) => m.replace(' → ', '、')

export function parseExtra(txt: string) {
  const extras: Extra[] = [], errors: string[] = []; let E: Extra | undefined
  const bare = (m: string) => parts(m).some(p => !p.ruby && /\p{Script=Han}/u.test(p.text))
  for (const line of txt.split('\n').map(x => x.trim())) {
    if (!line || line.startsWith('//')) continue
    /* 標音裡也有「|」，先保護起來再切欄位 */
    const p = line.replace(/\{([^|{}]+)\|([^|{}]+)\}/g, '{$1\0$2}').split('|').map(x => x.replaceAll('\0', '|').trim())
    if (line.startsWith('# ')) { E = { id: 'x' + (extras.length + 1), title: p[0].slice(2), at: (p[1] ?? '').split(' ').filter(Boolean), text: [], ex: [] }; if (!E.at.length) errors.push('延伸閱讀沒寫出現的地方：' + line); if (extras.some(x => x.title === E!.title)) errors.push('延伸閱讀標題重複：' + line); extras.push(E); continue }
    if (!E) { errors.push('延伸閱讀格式不對：' + line); continue }
    if (!line.startsWith('- ')) { if ([...surfaceOf(line)].length > 125) errors.push(`延伸閱讀太長（${[...surfaceOf(line)].length} 字）：${line}`); E.text.push(line); continue }
    const m = p[0].slice(2); if (!p[1]) errors.push('延伸閱讀缺中文：' + line); if (bare(m)) errors.push('延伸閱讀有漢字沒標讀音：' + m)
    E.ex.push({ m, zh: p[1], say: p[2] || surfaceOf(spokenOf(m)) })
  }
  for (const x of extras) if (!x.text.length || x.text.length > 2 || x.ex.length < 2 || x.ex.length > 5) errors.push('延伸閱讀段落或例子的數量不對：' + x.title)
  return { extras, errors }
}
