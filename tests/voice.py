"""預錄日文聲音測試，用真正的音檔。用法同 e2e.py：python tests/voice.py http://localhost:8123/ 截圖資料夾"""
import base64, hashlib, pathlib, struct, sys
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]; DIR = pathlib.Path(__file__).resolve().parent.parent / 'public/voice'
def code(s):
    x = 0x811c9dc5
    for b in s.encode(): x = (x ^ b) * 0x01000193 & 0xffffffff
    o = ''
    while x: x, d = divmod(x, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[d] + o
    return o.rjust(7, '0')
WHICH = {}; ROWS = [[l[i:i + 7] for i in range(0, len(l), 7)] for l in (DIR / 'index.txt').read_text().split()]
def learn(v, *keys):  # 只讀用得到的包：音檔內容 → (聲音, 代號)
    for n, r in enumerate(ROWS):
        if not {code(k) for k in keys} & set(r): continue
        b = (DIR / v / f'{n}.bin').read_bytes(); L = struct.unpack_from(f'<{len(r)}I', b); at = 4 * len(r)
        for c, m in zip(r, L): WHICH[hashlib.sha1(b[at:at + m]).hexdigest()] = (v, c); at += m
        assert at == len(b), '音檔包長度不對'
MOCK = """window.L=[];window.W=0;(()=>{let q=0,cur;const s=speechSynthesis;s.getVoices=()=>[{name:'Meijia',lang:'zh-TW'},{name:'Kyoko',lang:'ja-JP',voiceURI:'kyoko'}];
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
let tap=0,free=0;addEventListener('click',()=>{tap=1;setTimeout(()=>{tap=0})},true); /* 和 iPhone 一樣：沒在點按當下用過朗讀，之後呼叫都沒有反應 */
s.speak=u=>{if(tap)free=1;else if(!free)return;if(u.volume<.1)W++;else L.push([u.text,u.lang]);const me=++q;cur=u;setTimeout(()=>{if(me!==q)return;u.onstart&&u.onstart();setTimeout(()=>{if(me!==q)return;cur=null;u.onend&&u.onend()},60)},5)};
s.cancel=()=>{q++;const u=cur;cur=null;if(u&&u.onerror)setTimeout(()=>u.onerror({error:'canceled'}),1)};Object.defineProperty(s,'speaking',{get:()=>!!cur});
window.A=[];const M=new Set,O=URL.createObjectURL;URL.createObjectURL=b=>{const u=O.call(URL,b);if(b.type=='audio/mpeg')M.add(u);return u};
const P=HTMLMediaElement.prototype,p=P.play;P.play=function(){if(M.has(this.src)){const e={u:this.src,t:Date.now(),r:this.playbackRate,el:this};A.push(e);this.addEventListener('ended',()=>{e.end??=Date.now()},{once:true})}return p.call(this)}})()"""
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
S1, S2, S3 = 'すみません。タイルはありますか。', 'はい、こちらです。', '明るい色はありますか。'
D5 = ('この壁は塗装ですか。', 'いいえ、壁紙です。')
for v in ('b', 'c', 'ma', 'mb'): learn(v, S1, S2, S3, 'こんにちは。今日はいい天気です。', 'おはようございます。', 'はし', 'はし|箸', *D5)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); cx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block'); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    btn = lambda x: g.get_by_role('button', name=x, exact=True); go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(250))
    def files():
        return [WHICH.get(hashlib.sha1(base64.b64decode(x)).hexdigest(), ('?', '?')) for x in g.evaluate("Promise.all(A.map(async x=>btoa(String.fromCharCode(...new Uint8Array(await(await fetch(x.u)).arrayBuffer())))))")]
    is_ = lambda got, *want: got[:len(want)] == [(v, code(k)) for v, k in want]
    said = lambda: [x[0] for x in g.evaluate('L.splice(0)') if x[1] == 'ja-JP']; clear = lambda: g.evaluate('A.length=L.length=W=0'); wait = lambda c: g.wait_for_function('c=>A.length>=c', arg=c, timeout=30000)
    playing = lambda: g.evaluate('A.some(x=>!x.el.paused)'); sen = lambda i: g.locator('.sen .ic').nth(i)
    g.goto(URL + '#lesson-d11'); g.wait_for_selector('.sen'); sen(1).click(); wait(1); ok('沒選過時用女聲 B，不暖機也不用手機朗讀', is_(files(), ('b', S2)) and not said() and g.evaluate('W') <= 1, files())
    sen(0).click(); wait(2); clear(); btn('暫停').click(); clear(); btn('播放全文').click(); wait(3); x = g.evaluate('A.map(x=>[x.t,x.end])'); ok('客人男聲、店員女聲輪流', is_(files(), ('mb', S1), ('b', S2), ('mb', S3)) and not said(), files()); ok('播完一句才接下一句', all(a[1] and a[1] <= c[0] + 5 for a, c in zip(x, x[1:])), x)
    ok('全程用同一個播放器（iPhone 只放行點按時啟用的那一個）', g.evaluate('new Set(A.map(x=>x.el)).size') == 1); g.wait_for_timeout(300); ok('唸到的字會標示', g.locator('.sen.on').count() > 0); btn('暫停').click(); g.wait_for_timeout(150); ok('暫停會停', not playing())
    go('config'); S = g.get_by_role('group', name='日文聲音'); ok('設定有五個選項，預設女聲 B', S.get_by_role('button').all_inner_texts() == ['女聲 B', '女聲 C', '男聲 A', '男聲 B', '手機內建'] and btn('女聲 B').get_attribute('aria-pressed') == 'true' and g.locator('#voice').count() == 0)
    for name, d in [('女聲 C', 'c'), ('男聲 A', 'ma'), ('男聲 B', 'mb')]:
        clear(); btn(name).click(); wait(1); ok(f'選{name}就試聽那個聲音', is_(files(), (d, 'こんにちは。今日はいい天気です。')) and not said(), files())
    g.locator('#voice-sec').screenshot(path=f'{SHOT}/voice.png'); ok('版面不橫向捲動', g.evaluate('document.documentElement.scrollWidth') <= 390)
    go('lesson-d11'); clear(); sen(1).click(); wait(1); ok('選男聲時，店員仍是女聲', is_(files(), ('b', S2)), files())
    go('config'); btn('女聲 C').click(); g.wait_for_timeout(200); go('lesson-d11'); clear(); sen(0).click(); wait(1); btn('暫停').click(); clear(); btn('播放全文').click(); wait(2); ok('換女聲只影響女生，男生不變', is_(files(), ('mb', S1), ('c', S2)), files()); btn('暫停').click()
    clear(); btn('單句循環').click(); wait(2); x = g.evaluate('A.map(x=>[x.t,x.end])'); ok('單句循環間隔約三秒', 2900 <= x[1][0] - x[0][1] <= 3600, x); btn('單句循環').click()
    clear(); btn('連續聽').first.click(); wait(4); z = files(); ok('連續聽也分男女聲', is_(z, *[('mb', S1)] * 3, ('c', S2)) and not said(), z); btn('暫停').click(); g.wait_for_timeout(150); ok('連續聽暫停會停', not playing()); btn('結束').click()
    g.goto(URL + '?z#lesson-d11'); g.wait_for_selector('.sen'); btn('連續聽').first.click(); wait(1); g.wait_for_timeout(200); H = g.evaluate('A.length'); btn('日文三次＋中文').click(); g.wait_for_function("h=>A.length>=h+3&&L.some(x=>x[1]=='zh-TW')", arg=H, timeout=25000); ok('播放中改成日文三次＋中文，這個詞就有中文（iPhone 規則）', g.evaluate('A.length') == H + 3, g.evaluate('[A.length,L]'))
    clear(); btn('中文→日文').click(); g.wait_for_timeout(400); ok('換播放方式馬上生效', g.evaluate('L.length') == 1 and '想一想' in g.inner_text('.lis') or '中文' in g.inner_text('.lcard'), g.evaluate('L')); M = g.get_by_role('group', name='連續聽的內容'); ok('播放方式三個選項都在畫面內', M.evaluate('e=>e.scrollWidth<=e.clientWidth')); g.screenshot(path=f'{SHOT}/listen.png', full_page=True); btn('日文三次').click(); btn('結束').click()
    go('config'); g.get_by_role('group', name='播放速度').get_by_role('button', name='0.5×').click(); go('lesson-d11'); clear(); sen(0).click(); wait(1); ok('播放速度有效', g.evaluate('A[0].r') == .5); go('config'); btn('1.0×').click()
    go('lesson-d5'); clear(); sen(0).click(); wait(1); sen(1).click(); wait(2); z = files(); ok('兩位都是男生時用男聲 A、B 區分', is_(z, ('ma', D5[0]), ('mb', D5[1])), z)
    for page, w, k in (('kotoba/index.html#theme-goods', '箸', 'はし|箸'), ('#words', '橋', 'はし')):
        g.goto(URL + page); g.wait_for_selector('main')
        if page == '#words': g.locator('main input').first.fill(w)
        clear(); g.locator('[data-word]', has_text=w).first.click(); g.wait_for_timeout(200)
        if not g.evaluate('A.length'): btn('播放發音').click()
        wait(1); ok(f'「{w}」唸自己的高低音', is_(files(), ('c', k)), files())
    g.route('**/voice/**/*.bin', lambda r: r.abort()); g.goto(URL + '?x#lesson-d11'); g.wait_for_selector('.sen'); clear(); sen(0).click(); g.wait_for_timeout(700); ok('音檔下載失敗就改用手機朗讀', said() == [S1] and not g.locator('.vnote').count()); g.unroute('**/voice/**/*.bin')
    g.goto(URL + 'kotoba/index.html#config'); g.wait_for_selector('#voice-sec'); clear(); btn('試聽').click(); wait(1); ok('基礎單字共用同一個設定和音檔', is_(files(), ('c', 'おはようございます。')), files())
    clear(); btn('手機內建').click(); g.wait_for_timeout(400); ok('可以改回手機內建', len(said()) == 1 and not files() and g.locator('#voice').count() == 1); g.goto(URL + '#lesson-d11'); g.wait_for_selector('.sen'); clear(); btn('播放全文').click(); g.wait_for_timeout(700); ok('手機內建時會話全部用手機朗讀', len(said()) >= 2 and not files())
    ok('沒有程式錯誤', not errs, errs); cx.close()
    cx = b.new_context(); g = cx.new_page(); g.goto(URL + '#lesson-d11'); g.wait_for_selector('.sen'); g.evaluate('navigator.serviceWorker.ready'); g.reload(); g.wait_for_function('navigator.serviceWorker.controller', timeout=60000); g.wait_for_selector('.sen')
    g.locator('.sen .ic').first.click(); g.wait_for_timeout(1500); ok('聽過的音檔會留在裝置上', g.evaluate("caches.open('eric-japanese-learning-voice').then(c=>c.keys()).then(k=>k.length)") >= 1); ok('音檔清單離線也有', g.evaluate("caches.match(new URL('voice/index.txt',location.href).href,{ignoreSearch:true}).then(r=>!!r)"))
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
