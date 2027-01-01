/** 首頁的日本冷門地名：解析 src/content/places.txt。輪放方式和小常識共用 drawTip */
export interface Place { area: string; name: string; m: string; kana: string; icon: string; at: string; note: string }

export function parsePlaces(txt: string) {
  const places: Place[] = [], errors: string[] = [], seen = new Set<string>(); let area = '', name = ''
  for (const line of txt.split('\n').map(x => x.trim())) {
    if (!line || line.startsWith('//')) continue
    if (line.startsWith('#')) { [area, name] = line.slice(1).trim().split('|'); if (!name) errors.push('地名分區格式不對：' + line); continue }
    const f = line.split('|'), [m, kana, icon, at, note] = f
    if (!area || f.length !== 5 || f.some(x => !x)) { errors.push('地名格式不對：' + line); continue }
    if (!/^[ぁ-んー]+$/.test(kana)) errors.push('地名讀音要用平假名：' + m)
    if (!/^(北海道|東京都|..府|..縣|...縣)/.test(at)) errors.push('地名位置要從都道府縣寫起：' + m)
    if (seen.has(m)) errors.push('地名重複：' + m)
    if ([...note].length > 62) errors.push(`地名說明太長（${[...note].length} 字）：${m}`)
    seen.add(m); places.push({ area, name, m, kana, icon, at, note })
  }
  return { places, errors }
}
