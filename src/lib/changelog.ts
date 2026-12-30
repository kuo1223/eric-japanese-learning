/** 開發歷程：解析 src/content/changelog.txt，最新的在最前面 */
export type Release = { v: string; date: string; text: string }
export type Stage = { name: string; items: Release[] }

const num = (v: string) => v.split('.').reduce((a, x) => a * 1000 + +x, 0)

export function parseChangelog(txt: string) {
  const stages: Stage[] = [], errors: string[] = []
  let last: Release | undefined
  for (const line of txt.split('\n').map(x => x.trim())) {
    if (!line || line.startsWith('//')) continue
    if (line.startsWith('#')) { stages.push({ name: line.slice(1).trim(), items: [] }); continue }
    const [v, date, text] = line.split('|'), r = { v, date, text }
    if (!stages.length || !/^\d+\.\d+\.\d+$/.test(v) || !/^\d{4}-\d\d-\d\d$/.test(date ?? '') || !text) { errors.push('開發歷程格式不對：' + line); continue }
    if (last && (num(v) >= num(last.v) || date > last.date)) errors.push('開發歷程順序不對，最新的要在最上面：' + line)
    stages.at(-1)!.items.push(last = r)
  }
  for (const s of stages) if (!s.items.length) errors.push('開發歷程的階段沒有紀錄：' + s.name)
  return { stages, version: stages[0]?.items[0]?.v ?? '', errors }
}
