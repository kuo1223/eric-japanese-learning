/** 裝置語音合成。處理 iOS 聲線延遲載入、取消後殘留事件與啟動失敗。 */
import { useSyncExternalStore } from 'react'
import { get } from './store.ts'
import { spoken, ttsToken, type Token } from './content.ts'

export interface Line { key: string; text: string; tokens?: Token[] }
/** notice：同一時間只有一則語音提示。open 展開、min 縮成圖示 */
export interface Sp { playing: boolean; key: string; tok: number; error: string; notice: 'open' | 'min'; waiting: boolean }
let st: Sp = { playing: false, key: '', tok: -1, error: '', notice: 'open', waiting: false }, gen = 0, hold: SpeechSynthesisUtterance | undefined, timer = 0
const subs = new Set<() => void>()
const up = (p: Partial<Sp>) => { st = { ...st, ...p }; subs.forEach(f => f()) }
export const useSpeech = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => st)
const syn = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis

let voices: SpeechSynthesisVoice[] = []; const vs = new Set<() => void>()
const loadV = () => { const v = syn?.getVoices().filter(v => /^ja([-_]|$)/i.test(v.lang)) ?? []; if (v.length !== voices.length || !v.length) { voices = v; vs.forEach(f => f()) } }
loadV(); syn?.addEventListener?.('voiceschanged', loadV); for (const t of [300, 1000, 3000]) setTimeout(loadV, t)
export const useVoices = () => useSyncExternalStore(f => { vs.add(f); return () => vs.delete(f) }, () => voices)
const pick = () => { if (!voices.length) loadV(); const w = get().settings.voice; return voices.find(v => v.voiceURI === w) ?? voices.find(v => /siri|enhanced|premium|natural/i.test(v.name + v.voiceURI)) ?? voices.find(v => /kyoko|otoya|google/i.test(v.name)) ?? voices[0] }

export const lineOf = (key: string, tokens: Token[]): Line => ({ key, tokens, text: tokens.map(spoken).join('') })

export function stop() { gen++; clearTimeout(timer); if (syn && (syn.speaking || syn.pending || syn.paused)) syn.cancel(); if (st.playing) up({ playing: false, key: '', tok: -1, waiting: false }) }
export const minimize = () => up({ notice: 'min' })
export const expand = () => up({ notice: 'open' })
let last: [Line[], Opt] | undefined
export const retry = () => { if (last) void play(...last) }

function utter(text: string, onWord?: (c: number) => void): Promise<boolean> {
  const g = gen
  return new Promise(ok => {
    if (!syn) { up({ playing: false, error: '這個瀏覽器不支援語音朗讀，請改用 Safari 或 Chrome。' }); return ok(false) }
    const u = hold = new SpeechSynthesisUtterance(text); let begun = false, over = false, again = 0
    const end = (r: boolean) => { if (over) return; over = true; clearTimeout(w); clearTimeout(again); ok(r && g === gen) }
    const fail = (m: string) => { if (g !== gen) return end(false); up({ playing: false, key: '', tok: -1, waiting: false, error: m }); end(false) }
    u.lang = 'ja-JP'; u.rate = get().settings.rate; const v = pick(); if (v) u.voice = v
    u.onstart = () => { begun = true; if (g === gen && st.error) up({ error: '', notice: 'open' }) }
    u.onend = () => end(true)
    u.onerror = e => e.error === 'canceled' || e.error === 'interrupted' ? end(false) : fail(e.error === 'not-allowed' ? '瀏覽器擋下了播放。' : voices.length ? '這次沒有播出聲音。' : '這台裝置沒有日文聲線，無法朗讀。')
    if (onWord) u.onboundary = e => { if (g === gen) onWord(e.charIndex) }
    const w = window.setTimeout(() => { if (!begun && !over) { syn.cancel(); fail(voices.length ? '語音沒有啟動。' : '這台裝置沒有日文聲線，無法朗讀。') } }, 4000)
    if (syn.paused) syn.resume()
    syn.speak(u)
    /* iPhone Safari 取消前一句後立刻播放，偶爾會吃掉新的一句：沒啟動就自動補送一次 */
    again = window.setTimeout(() => { if (!begun && !over && g === gen && !syn.speaking && !syn.pending) syn.speak(u) }, 700)
  })
}
const wait = (ms: number) => new Promise<void>(r => { timer = window.setTimeout(r, ms) })

export interface Opt { loop?: boolean; shadow?: boolean; words?: boolean; done?: () => void }
export async function play(lines: Line[], o: Opt = {}) {
  stop(); last = [lines, o]; const g = gen; up({ playing: true, key: lines[0]?.key ?? '', tok: -1 })
  do {
    for (const l of lines) {
      if (g !== gen) return
      up({ key: l.key, tok: -1, waiting: false }); const t0 = Date.now()
      if (o.words && l.tokens) {
        for (let i = 0; i < l.tokens.length; i++) { const t = l.tokens[i]; if (!t.lemma) continue; up({ tok: i }); if (!await utter(ttsToken(t))) return }
      } else {
        const at: number[] = []; let n = 0; for (const t of l.tokens ?? []) { at.push(n); n += spoken(t).length }
        if (!await utter(l.text, l.tokens && (c => { let i = at.length - 1; while (i > 0 && at[i] > c) i--; if (l.tokens![i]?.lemma) up({ tok: i }) }))) return
      }
      if (g !== gen) return
      if (o.shadow) { up({ waiting: true, tok: -1 }); await wait(Math.max(1500, (Date.now() - t0) * 1.3)) } else if (o.loop) await wait(500)
    }
  } while (o.loop && g === gen)
  if (g === gen) { up({ playing: false, key: '', tok: -1, waiting: false }); o.done?.() }
}
export const speak = (text: string, key = 'w') => void play([{ key, text }])
