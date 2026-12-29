/** 裝置語音合成。處理 iOS 聲線延遲載入、取消後殘留事件與啟動失敗。 */
import { useSyncExternalStore } from 'react'
import { get } from './store.ts'
import { sayToken, spoken, type Token } from './content.ts'

export interface Line { key: string; text: string; tokens?: Token[] }
export interface Sp { playing: boolean; key: string; tok: number; error: string; waiting: boolean }
let st: Sp = { playing: false, key: '', tok: -1, error: '', waiting: false }, gen = 0, hold: SpeechSynthesisUtterance | undefined, timer = 0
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

export function stop() { gen++; clearTimeout(timer); if (syn && (syn.speaking || syn.pending || syn.paused)) syn.cancel(); if (st.playing || st.error) up({ playing: false, key: '', tok: -1, waiting: false, error: '' }) }

function utter(text: string, onWord?: (c: number) => void): Promise<boolean> {
  const g = gen
  return new Promise(ok => {
    if (!syn) { up({ playing: false, error: '這個瀏覽器不支援語音朗讀，請改用 Safari 或 Chrome。' }); return ok(false) }
    const u = hold = new SpeechSynthesisUtterance(text); let begun = false, over = false
    const end = (r: boolean) => { if (over) return; over = true; clearTimeout(w); ok(r && g === gen) }
    const fail = (m: string) => { if (g !== gen) return end(false); up({ playing: false, key: '', tok: -1, waiting: false, error: m }); end(false) }
    u.lang = 'ja-JP'; u.rate = get().settings.rate; const v = pick(); if (v) u.voice = v
    u.onstart = () => { begun = true; if (g === gen && st.error) up({ error: '' }) }
    u.onend = () => end(true)
    u.onerror = e => e.error === 'canceled' || e.error === 'interrupted' ? end(false) : fail(e.error === 'not-allowed' ? '瀏覽器擋下了播放，請再按一次播放。' : '沒有播出聲音。請到裝置設定確認已安裝日文語音，或在本 App 設定換一個聲線。')
    if (onWord) u.onboundary = e => { if (g === gen) onWord(e.charIndex) }
    const w = window.setTimeout(() => { if (!begun && !over) { syn.cancel(); fail('語音沒有啟動。請關閉靜音模式、調高音量，再按一次播放。') } }, 5000)
    if (syn.paused) syn.resume()
    syn.speak(u)
  })
}
const wait = (ms: number) => new Promise<void>(r => { timer = window.setTimeout(r, ms) })

export interface Opt { loop?: boolean; shadow?: boolean; words?: boolean; done?: () => void }
export async function play(lines: Line[], o: Opt = {}) {
  stop(); const g = gen; up({ playing: true, error: '', key: lines[0]?.key ?? '', tok: -1 })
  do {
    for (const l of lines) {
      if (g !== gen) return
      up({ key: l.key, tok: -1, waiting: false }); const t0 = Date.now()
      if (o.words && l.tokens) {
        for (let i = 0; i < l.tokens.length; i++) { const t = l.tokens[i]; if (!t.lemma) continue; up({ tok: i }); if (!await utter(sayToken(t))) return }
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
