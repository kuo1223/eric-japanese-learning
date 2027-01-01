/** 單字庫的分類：解析 src/content/groups.txt。同一個字可以在多組 */
import type { Lemma } from './japanese.ts'
export interface Group { id: string; name: string; kind: string; ids: Set<string> }

export function parseGroups(txt: string, lex: Map<string, Lemma>) {
  const groups: Group[] = [], errors: string[] = [], all = [...lex.values()]; let g: Group | undefined
  for (const line of txt.split('\n').map(x => x.trim())) {
    if (!line || line.startsWith('//')) continue
    if (line.startsWith('#')) { const [id, name, kind] = line.slice(1).trim().split('|'); if (!kind || groups.some(x => x.id === id)) errors.push('單字庫分類格式不對或代號重複：' + line); groups.push(g = { id, name, kind, ids: new Set() }); continue }
    for (const w of line.split(/\s+/)) {
      if (!g) errors.push('單字庫分類缺少標題：' + w)
      else if (w[0] === '@') { const a = all.filter(l => l.pos === w.slice(1)); if (!a.length) errors.push('單字庫分類沒有這個詞性：' + w); a.forEach(l => g!.ids.add(l.id)) }
      else if (!lex.has(w)) errors.push(`單字庫分類「${g.name}」查無單字：${w}`)
      else g.ids.add(w)
    }
  }
  const lost = all.filter(l => !groups.some(x => x.ids.has(l.id))).map(l => l.id)
  if (lost.length) errors.push('還沒有分類的單字，請加進 src/content/groups.txt：' + lost.join(' '))
  return { groups, errors }
}
