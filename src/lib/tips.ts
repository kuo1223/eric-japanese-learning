/** 首頁的日語小常識：解析 src/content/tips.txt，並決定下一則 */
import { parts, surfaceOf } from './japanese.ts'
export interface Tip { cat: string; name: string; m: string; icon: string; zh: string; note: string; ja: string }

export function parseTips(txt: string) {
  const tips: Tip[] = [], errors: string[] = [], seen = new Set<string>(); let cat = '', name = ''
  for (const line of txt.split('\n').map(x => x.trim())) {
    if (!line || line.startsWith('//')) continue
    if (line.startsWith('#')) { [cat, name] = line.slice(1).trim().split('|'); if (!name) errors.push('小常識分類格式不對：' + line); continue }
    /* 標音裡也有「|」，先保護起來再切欄位 */
    const [m, icon, zh, note, say] = line.replace(/\{([^|{}]+)\|([^|{}]+)\}/g, '{$1\0$2}').split('|').map(x => x.replaceAll('\0', '|')), id = surfaceOf(m)
    if (!cat || !icon || !zh || !note) { errors.push('小常識格式不對：' + line); continue }
    if (parts(m).some(p => !p.ruby && /\p{Script=Han}/u.test(p.text))) errors.push('小常識有漢字沒標讀音：' + m)
    if (seen.has(id)) errors.push('小常識重複：' + id)
    if ([...note].length > 60) errors.push(`小常識說明太長（${[...note].length} 字）：${id}`)
    seen.add(id); tips.push({ cat, name, m, icon, zh, note, ja: say ?? id.replace(/^〜/, '') })
  }
  return { tips, errors }
}

/** 隨機抽一則還沒看過的；全部看過就重新開始，並避開剛剛那一則。seen 是看過的日文，最新的在最後 */
export function drawTip<T extends { m: string }>(tips: T[], seen: string[], rnd = Math.random): { tip: T; seen: string[] } {
  let left = tips.filter(t => !seen.includes(t.m))
  if (!left.length) { left = tips.filter(t => t.m !== seen.at(-1)); seen = [] }
  const tip = left[Math.floor(rnd() * left.length)]
  return { tip, seen: [...seen, tip.m] }
}
