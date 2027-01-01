/** 裝置語音合成。處理 iOS 聲線延遲載入、取消後殘留事件與啟動失敗。 */
import { useSyncExternalStore } from 'react'
import { get, setting } from './store.ts'
import { surfaceOf } from './japanese.ts'
import { spoken, ttsToken, type Token, type Who } from './content.ts'
import type { LItem } from './listen.ts'

/** surf：原文的寫法，用來分辨箸、橋這種假名相同的字；who：會話角色的聲音 */
export interface Say { surf?: string; who?: Who }
export interface Line extends Say { key: string; text: string; tokens?: Token[] }
/** notice：同一時間只有一則語音提示。open 展開、min 縮成圖示 */
export interface Sp { playing: boolean; key: string; tok: number; error: string; notice: 'open' | 'min'; waiting: boolean; /** 正在單句循環 */ loop: boolean }
let st: Sp = { playing: false, key: '', tok: -1, error: '', notice: 'open', waiting: false, loop: false }, gen = 0, hold: SpeechSynthesisUtterance | undefined, timer = 0
const subs = new Set<() => void>()
const up = (p: Partial<Sp>) => { st = { ...st, ...p }; subs.forEach(f => f()) }
export const useSpeech = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => st)
const syn = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis

let voices: SpeechSynthesisVoice[] = []; const vs = new Set<() => void>()
const loadV = () => { const v = syn?.getVoices().filter(v => /^ja([-_]|$)/i.test(v.lang)) ?? []; if (v.length !== voices.length || !v.length) { voices = v; vs.forEach(f => f()) } }
loadV(); syn?.addEventListener?.('voiceschanged', loadV); for (const t of [300, 1000, 3000]) setTimeout(loadV, t)
export const useVoices = () => useSyncExternalStore(f => { vs.add(f); return () => vs.delete(f) }, () => voices)
const pick = () => { if (!voices.length) loadV(); const w = get().settings.voice; return voices.find(v => v.voiceURI === w) ?? voices.find(v => /siri|enhanced|premium|natural/i.test(v.name + v.voiceURI)) ?? voices.find(v => /kyoko|otoya|google/i.test(v.name)) ?? voices[0] }

export const lineOf = (key: string, tokens: Token[], who?: Who): Line => ({ key, tokens, text: tokens.map(spoken).join(''), surf: tokens.map(t => t.surface).join(''), who })
export const lineOfItem = (key: string, x: LItem): Line => ({ key, text: x.ja, surf: surfaceOf(x.m), who: x.who })

export function stop() { gen++; clearTimeout(timer); cut?.(); if (syn && (syn.speaking || syn.pending || syn.paused)) syn.cancel(); if (st.loop) sleep(); if (st.playing) up({ playing: false, key: '', tok: -1, waiting: false, loop: false }); if (ls.on) upL({ on: false }) }
/** 離開畫面時，停掉那個畫面的單句循環 */
export const stopLoop = (key: string) => { if (st.loop && st.key === key) stop() }
export const minimize = () => up({ notice: 'min' })
export const expand = () => up({ notice: 'open' })
let last: [Line[], Opt] | undefined
export const retry = () => { if (last) void play(...last); else if (ls.id) void listenPlay() }

/** 中文聲線：台灣優先，其次其他普通話；不選粵語 */
const pickZh = () => { const v = syn?.getVoices() ?? [], f = (r: RegExp) => v.find(x => r.test(x.lang)); return f(/^zh[-_](Hant[-_])?TW/i) ?? f(/^(zh|cmn)(?!.*(HK|MO))/i) }
/** zh：唸中文；hush：無聲暖機。這兩種唸不出來時不當成錯誤，由呼叫端決定 */
/** 最近一次用日文聲線出聲的時間。iPhone 停一陣子後再唸，開頭會由小變大 */
let warmAt = 0
/** iPhone 要先在點按當下用過一次裝置朗讀，之後才能自動朗讀。日文改放音檔後，按播放不會用到，所以要另外啟用 */
let spoke = false
function synth(text: string, onWord?: (c: number) => void, zh = false, hush = false): Promise<boolean> {
  const g = gen
  return new Promise(ok => {
    if (!syn) { up({ playing: false, error: '這個瀏覽器不支援語音朗讀，請改用 Safari 或 Chrome。' }); return ok(false) }
    const u = hold = new SpeechSynthesisUtterance(text); let begun = false, over = false, again = 0
    const end = (r: boolean) => { if (over) return; over = true; clearTimeout(w); clearTimeout(again); if (zh) warmAt = 0; else if (begun && (r || !hush)) warmAt = Date.now(); ok(r && g === gen) }
    const fail = (m: string) => { if (g !== gen || zh || hush) return end(false); if (st.loop) sleep(); up({ loop: false, playing: false, key: '', tok: -1, waiting: false, error: m }); end(false) }
    u.lang = zh ? 'zh-TW' : 'ja-JP'; u.rate = zh || hush ? 1 : get().settings.rate; u.volume = hush ? .01 : zh ? get().settings.zhVol : 1; const v = zh ? pickZh() : pick(); if (v) u.voice = v
    u.onstart = () => { begun = spoke = true; if (g === gen && st.error) up({ error: '', notice: 'open' }) }
    u.onend = () => end(true)
    u.onerror = e => e.error === 'canceled' || e.error === 'interrupted' ? end(false) : fail(e.error === 'not-allowed' ? '瀏覽器擋下了播放。' : voices.length ? '這次沒有播出聲音。' : '這台裝置沒有日文聲線，無法朗讀。')
    if (onWord) u.onboundary = e => { if (g === gen) onWord(e.charIndex) }
    const w = window.setTimeout(() => { if (!begun && !over) { syn.cancel(); fail(voices.length ? '語音沒有啟動。' : '這台裝置沒有日文聲線，無法朗讀。') } }, 4000)
    const h = hush ? window.setTimeout(() => { if (!begun && !over) { syn.cancel(); end(false) } }, 1200) : 0; if (h) clearTimeout(w)
    if (syn.paused) syn.resume()
    syn.speak(u)
    /* iPhone Safari 取消前一句後立刻播放，偶爾會吃掉新的一句：沒啟動就自動補送一次 */
    again = window.setTimeout(() => { if (!begun && !over && g === gen && !syn.speaking && !syn.pending) syn.speak(u) }, 700)
  })
}
/* ── 預錄的日文：在設定選了聲音、而且這一句有音檔時才用，其他照舊用裝置朗讀 ── */
const DIR = (typeof location !== 'undefined' && /\/kotoba\//.test(location.pathname) ? '../' : './') + 'voice/'
/** 目前用哪個聲音：沒選過是女聲 B，空字串是手機內建 */
export const voice = () => get().settings.rec ?? 'b'
const sayOf = (w: LItem): Say => ({ surf: surfaceOf(w.m), who: w.who })
/** 代號要和 scripts/voice-make.py 的 h() 一樣 */
const code = (s: string) => { let x = 0x811c9dc5; for (const b of new TextEncoder().encode(s)) x = Math.imul(x ^ b, 0x01000193) >>> 0; return x.toString(36).padStart(7, '0') }
/** 每個音檔在第幾包的第幾個 */
const index = new Map<string, [number, number]>()
const counts = new Map<number, number>()
let loaded = false
const ready$ = typeof location === 'undefined' ? Promise.resolve() : fetch(DIR + 'index.txt').then(r => r.ok ? r.text() : '').then(t => t.split('\n').forEach((l, n) => { counts.set(n, l.length / 7); for (let i = 0; i < l.length; i += 7) index.set(l.slice(i, i + 7), [n, i / 7]) })).catch(() => {}).finally(() => { loaded = true })
/** 剛開網頁時，清單可能還沒到，最多等 1.5 秒 */
const settle = () => loaded || !voice() ? undefined : Promise.race([ready$, new Promise(r => setTimeout(r, 1500))])
/** 這一句的預錄音檔：聲音/包/第幾個。沒有就是空的 */
function clip(t: string, x?: Say) {
  const s = voice(); if (!s) return ''
  const at = (x?.surf && index.get(code(t + '|' + x.surf))) || index.get(code(t)), v = !x?.who ? s : x.who !== 'f' ? x.who : s === 'c' ? 'c' : 'b'
  return at ? `${v}/${at[0]}/${at[1]}` : ''
}
/** 一包約 24 個音檔：開頭是每個音檔的長度，後面是 MP3 */
const packs = new Map<string, Promise<ArrayBuffer>>(), files = new Map<string, string>()
async function load(id: string) {
  const old = files.get(id); if (old) return old
  const [v, n, i] = id.split('/'), url = `${DIR}${v}/${n}.bin`
  let p = packs.get(url); if (!p) { p = fetch(url).then(r => { if (!r.ok) throw Error(url); return r.arrayBuffer() }); packs.set(url, p); p.catch(() => packs.delete(url)); if (packs.size > 40) packs.delete(packs.keys().next().value!) }
  const b = await p, d = new DataView(b)
  const count = counts.get(+n) ?? 0; let at = count * 4; for (let k = 0; k < +i; k++) at += d.getUint32(k * 4, true)
  const u = URL.createObjectURL(new Blob([b.slice(at, at + d.getUint32(+i * 4, true))], { type: 'audio/mpeg' })); files.set(id, u); return u
}
const ahead = (t?: string, x?: Say) => { const u = t && clip(t, x); if (u) load(u).catch(() => {}) }
let au: HTMLAudioElement | undefined, woke: Promise<void> | undefined, cut: (() => void) | undefined
/** iPhone 只允許在點按當下啟用音檔，所以一按播放就先播一段極短的無聲 */
function wake() {
  if (au || !voice()) return
  const n = 400, v = new Uint8Array(44 + n).fill(128), d = new DataView(v.buffer); [...'RIFF____WAVEfmt '].forEach((c, i) => { v[i] = c.charCodeAt(0) }); [...'data'].forEach((c, i) => { v[36 + i] = c.charCodeAt(0) })
  d.setUint32(4, 36 + n, true); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); d.setUint32(40, n, true)
  au = new Audio(URL.createObjectURL(new Blob([v], { type: 'audio/wav' }))); woke = au.play().catch(e => { if (e.name !== 'AbortError') au = undefined })
}
/** 音檔放不出來時要換裝置朗讀接手，所以也趁點按當下啟用；馬上取消，不會出聲 */
function unlock() { if (spoke || !syn || !voice() || !navigator.userActivation?.isActive) return; const u = new SpeechSynthesisUtterance('あ'); u.lang = 'ja-JP'; u.volume = .01; syn.speak(u); syn.cancel(); spoke = true }
/** 播一個音檔。放不出來（例如離線又沒下載過）回傳 null，由裝置朗讀接手 */
async function sound(id: string, len: number, onWord?: (c: number) => void): Promise<boolean | null> {
  const g = gen; let src = ''
  try { src = await Promise.race([load(id).then(async x => { await woke; return x }), new Promise<never>((_, no) => setTimeout(no, 5000))]) } catch { return null }
  if (g !== gen) return false
  return new Promise(ok => {
    const a = au ??= new Audio(); let over = false
    const end = (r: boolean | null) => { if (over) return; over = true; clearInterval(t); a.onended = a.onerror = null; cut = undefined; ok(r) }
    const t = onWord ? window.setInterval(() => { if (a.duration > .3 && !a.paused) onWord(Math.max(0, Math.min(.999, (a.currentTime - .15) / (a.duration - .3))) * len) }, 60) : 0
    cut = () => { a.pause(); end(false) }
    a.onended = () => end(true); a.onerror = () => end(null)
    a.src = src; a.defaultPlaybackRate = a.playbackRate = get().settings.rate; a.play().then(() => { if (st.error) up({ error: '', notice: 'open' }) }, () => end(null))
  })
}
/** 唸一段日文：有預錄就用預錄 */
function utter(text: string, x?: Say, onWord?: (c: number) => void): Promise<boolean> {
  const u = clip(text, x), g = gen; if (!u) return synth(text, onWord)
  return sound(u, text.length, onWord).then(r => g !== gen ? false : r ?? synth(text, onWord))
}
/** 單獨播放前，先用日文聲線無聲唸一個音，讓開頭清楚；剛唸過日文就不用再等 */
async function warm(l: Line) { if (!clip(l.text, l) && Date.now() - warmAt > 2000) await synth('あー', undefined, false, true) }
const wait = (ms: number) => new Promise<void>(r => { timer = window.setTimeout(r, ms) })

/** 單句循環時，兩次之間停多久 */
const GAP = 3000
/** 停一下再唸同一句。暖機放在停頓裡做，實際間隔才不會變長 */
async function gap(ms: number, l: Line) {
  const g = gen, until = Date.now() + ms; up({ waiting: true, tok: -1 }); await wait(ms - 1400); if (g !== gen) return
  if (!clip(l.text, l)) await synth('あー', undefined, false, true); if (g !== gen) return
  await wait(Math.max(0, until - Date.now()))
}

export interface Opt { loop?: boolean; shadow?: boolean; words?: boolean; done?: () => void }
export async function play(lines: Line[], o: Opt = {}) {
  stop(); last = [lines, o]; const g = gen; wake(); unlock(); up({ playing: true, key: lines[0]?.key ?? '', tok: -1, loop: !!o.loop }); if (o.loop) void awake()
  do {
    for (const [n, l] of lines.entries()) {
      if (g !== gen) return
      ahead(l.text, l); ahead(lines[n + 1]?.text, lines[n + 1])
      up({ key: l.key, tok: -1, waiting: false }); await settle(); if (g !== gen) return; await warm(l); if (g !== gen) return
      const t0 = Date.now()
      if (o.words && l.tokens) {
        for (let i = 0; i < l.tokens.length; i++) { const t = l.tokens[i]; if (!t.lemma) continue; up({ tok: i }); if (!await utter(ttsToken(t), { surf: t.surface, who: l.who })) return }
      } else {
        const at: number[] = []; let n = 0; for (const t of l.tokens ?? []) { at.push(n); n += spoken(t).length }
        if (!await utter(l.text, l, l.tokens && (c => { let i = at.length - 1; while (i > 0 && at[i] > c) i--; if (l.tokens![i]?.lemma) up({ tok: i }) }))) return
      }
      if (g !== gen) return
      const own = Math.max(1500, (Date.now() - t0) * 1.3)
      if (o.loop) await gap(o.shadow ? Math.max(GAP, own) : GAP, l); else if (o.shadow) { up({ waiting: true, tok: -1 }); await wait(own) }
    }
  } while (o.loop && g === gen)
  if (g === gen) { up({ playing: false, key: '', tok: -1, waiting: false }); o.done?.() }
}
export const speak = (text: string, surf?: string) => void play([{ key: 'w', text, surf }])
/** 唸一個詞 */
export const speakToken = (t: Token) => speak(ttsToken(t), t.surface)

/* ── 連續聽：不看畫面也能練習。每個詞唸三次日文，可再加一次中文 ── */
/** i 第幾個詞、rep 第幾次（4 是中文、5 是停下來想）、note 要告訴使用者的狀況 */
export interface Ls { id: string; i: number; rep: number; on: boolean; done: boolean; note: string; awake: boolean }
const idle: Ls = { id: '', i: 0, rep: 0, on: false, done: false, note: '', awake: true }
let ls = idle, list: LItem[] = []
const lsubs = new Set<() => void>()
const upL = (p: Partial<Ls>) => { ls = { ...ls, ...p }; lsubs.forEach(f => f()) }
export const useListen = () => useSyncExternalStore(f => { lsubs.add(f); return () => lsubs.delete(f) }, () => ls)

/* 分頁在背景時，瀏覽器會把一般計時器拖慢到一分鐘一次，所以改由 Worker 計時 */
let clock: Worker | undefined, tid = 0; const ticks = new Map<number, () => void>()
try { clock = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' }))); clock.onmessage = e => { ticks.get(e.data)?.(); ticks.delete(e.data) }; clock.onerror = () => { clock = undefined; ticks.forEach(f => f()); ticks.clear() } } catch { clock = undefined }
const rest = (ms: number) => new Promise<void>(r => { if (clock) { ticks.set(++tid, r); clock.postMessage([tid, ms]) } else setTimeout(r, ms) })

/* 播放時不讓螢幕自動關閉 */
let lock: WakeLockSentinel | undefined
async function awake() {
  if (lock && !lock.released) return
  try { const l = await navigator.wakeLock.request('screen'); if ((ls.on || st.loop) && (!lock || lock.released)) { lock = l; upL({ awake: true }) } else void l.release() } catch { if (ls.on && !document.hidden) upL({ awake: false }) }
}
const sleep = () => { void lock?.release().catch(() => {}); lock = undefined }
const IOS = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (st.loop && !document.hidden) void awake()
  if (!ls.on) return
  if (!document.hidden) void awake(); else if (IOS) { listenPause(); upL({ note: '剛才鎖屏或切到其他 App，播放已暫停。按「繼續」接著聽。' }) }
})

/** 語音偶爾會唸到一半沒有回報結束：等 15 秒就往下唸，不讓播放卡住 */
const once = (p: Promise<boolean>) => { const g = gen; let over = false; return Promise.race([p, rest(15000).then(() => { if (g === gen && !over) { syn?.cancel(); cut?.() } return true })]).finally(() => { over = true }) }
/* 提示音：溫和的低音木琴聲。用音檔播放，靜音開關打開時也聽得到；iPhone 不能用程式調音檔音量，所以大小直接做在波形裡 */
const CHIME = 620
let bell: HTMLAudioElement | undefined, ready: Promise<void> | undefined
function chimeUrl() {
  const R = 22050, n = R * .6 | 0, v = new DataView(new ArrayBuffer(44 + n * 2)), str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) { const t = i / R, w = 2 * Math.PI * 392 * t, env = Math.min(1, t / .03) * Math.exp(-t * 6) * Math.min(1, (n - i) / (R * .08)); v.setInt16(44 + i * 2, 32767 * .3 * env * (Math.sin(w) + .12 * Math.sin(2 * w)), true) }
  return URL.createObjectURL(new Blob([v], { type: 'audio/wav' }))
}
/** 瀏覽器只允許在點按當下啟用音檔，所以開始播放時先靜音啟用一次 */
function prime() {
  if (ready || !get().settings.chime) return
  try { const b = bell ??= new Audio(chimeUrl()); b.muted = true; ready = b.play().then(() => { b.pause(); b.muted = false }, () => { b.muted = false; ready = undefined }) } catch { ready = undefined }
}
async function ring() {
  if (!get().settings.chime) return
  await Promise.race([ready, rest(500)]); if (!bell) return
  try { bell.muted = false; bell.currentTime = 0; bell.play().catch(() => {}) } catch { return }
  await rest(CHIME)
}
/** 設定頁試聽 */
export function tryChime() { stop(); prime(); void ring() }
export function tryZh() { stop(); void synth('這是中文的音量', undefined, true) }
/** 新的詞唸第一句前：先用日文聲線無聲唸一個音，讓手機完成聲線切換，再響提示音 */
async function lead(w: LItem, until = 0) {
  const g = gen; if (!clip(w.ja, sayOf(w))) await Promise.race([synth('あ', undefined, false, true), rest(1500)]); if (g !== gen) return
  const left = until - (get().settings.chime ? CHIME : 0) - Date.now(); if (left > 0) { await rest(left); if (g !== gen) return }
  await ring()
}

export function listenOpen(id: string, items: LItem[]) { list = items; ls = { ...idle, id }; void listenPlay() }
export function listenPause() { stop(); sleep() }
export function listenClose() { listenPause(); upL(idle) }
/** 跳到第 i 個詞；原本在播就接著播 */
export function listenTo(i: number) { const on = ls.on; upL({ i, rep: 0, done: false }); if (on) void listenPlay() }
/** 換播放方式：正在播就從這個詞重新開始，馬上聽得到差別 */
export function listenMode(v: 'ja' | 'jazh' | 'zhja') { if (v === get().settings.listen) return; setting({ listen: v }); if (ls.on) { upL({ rep: 0 }); void listenPlay() } }
/** 在不熟複習區連續聽時，已經移除的字不再播 */
const live = (w: LItem) => !ls.id.startsWith('hard/') || !!get().hard[w.m]
export async function listenPlay() {
  stop(); last = undefined; const g = gen; prime(); wake(); upL({ on: true, note: '', ...(ls.done && { i: 0, done: false }) }); up({ error: '' }); void awake()
  /* 要趁點按當下就呼叫，不能等前面的工作做完 */
  const first = !spoke && voice() ? synth('一', undefined, true, true) : undefined
  await settle(); await first; if (g !== gen) return
  const off = () => { if (g === gen) { upL({ on: false }); sleep() } }
  for (;;) {
    const w = list[ls.i]; if (!w) return off()
    ahead(w.ja, sayOf(w)); const nextUp = list[ls.i + 1]; if (nextUp) ahead(nextUp.ja, sayOf(nextUp))
    const mode = w.mode ?? get().settings.listen
    const chinese = async () => { upL({ rep: 4 }); const y = await once(synth(w.zh, undefined, true)); if (g === gen) upL({ note: y ? '' : '這台裝置唸不出中文，這次先略過。' }) }
    let until = 0
    if (mode === 'zhja' && w.zh) { await chinese(); if (g !== gen) return; upL({ rep: 5 }); until = Date.now() + 3000; await rest(1700); if (g !== gen) return }
    await lead(w, until); if (g !== gen) return
    for (let rep = 1; rep <= (mode === 'zhja' ? 1 : 3); rep++) {
      upL({ rep }); const t0 = Date.now(); if (!await once(utter(w.ja, sayOf(w)))) return off()
      await rest(Math.max(1200, (Date.now() - t0) * 1.2)); if (g !== gen) return
    }
    if (mode === 'jazh' && w.zh) { await chinese(); if (g !== gen) return; await rest(1200); if (g !== gen) return }
    const nx = list.findIndex((x, j) => j > ls.i && live(x))
    if (nx > 0) upL({ i: nx, rep: 0 })
    else if (get().settings.listenLoop && list.some(live)) { await rest(1000); if (g !== gen) return; upL({ i: Math.max(0, list.findIndex(live)), rep: 0 }) }
    else { upL({ done: true }); return off() }
  }
}
