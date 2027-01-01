"""預錄日文聲音測試。用法同 e2e.py：python tests/voice.py http://localhost:8123/ 截圖資料夾"""
import sys
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = """window.L=[];window.W=0;(()=>{let q=0,cur;const s=speechSynthesis;s.getVoices=()=>[{name:'Meijia',lang:'zh-TW'},{name:'Kyoko',lang:'ja-JP',voiceURI:'kyoko'}];
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
s.speak=u=>{if(u.volume<.1)W++;else L.push([u.text,u.lang,Date.now()]);const me=++q;cur=u;setTimeout(()=>{if(me!==q)return;u.onstart&&u.onstart();setTimeout(()=>{if(me!==q)return;cur=null;u.onend&&u.onend()},60)},5)};
s.cancel=()=>{q++;const u=cur;cur=null;if(u&&u.onerror)setTimeout(()=>u.onerror({error:'canceled'}),1)};Object.defineProperty(s,'speaking',{get:()=>!!cur});
/* 音檔由哪個網址來、什麼時候開始和結束 */
window.A=[];const f=fetch,M=new Map,O=URL.createObjectURL;window.fetch=async(u,...a)=>{const r=await f(u,...a),b=r.blob.bind(r);r.blob=async()=>{const x=await b();M.set(x,String(u));return x};return r};
const B=new Map;URL.createObjectURL=b=>{const u=O.call(URL,b);if(M.has(b))B.set(u,M.get(b));return u};
const P=HTMLMediaElement.prototype,p=P.play;P.play=function(){const u=B.get(this.src);if(u){const e={f:u,t:Date.now(),r:this.playbackRate,el:this};A.push(e);this.addEventListener('ended',()=>{e.end??=Date.now()},{once:true})}return p.call(this)}})()"""
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); cx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block'); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    btn = lambda x: g.get_by_role('button', name=x, exact=True); go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(250))
    files = lambda: g.evaluate('A.map(x=>x.f)'); said = lambda: g.evaluate('L.splice(0)'); clear = lambda: g.evaluate('A.length=L.length=W=0'); wait = lambda c: g.wait_for_function('c=>A.length>=c', arg=c, timeout=30000)
    heard = lambda: [x[0] for x in said() if x[1] == 'ja-JP']; playing = lambda: g.evaluate('A.some(x=>!x.el.paused)')
    g.goto(URL + '#lesson-d11'); first = g.locator('.sen .ic').first; first.click(); g.wait_for_timeout(400); ok('沒選過時照舊用手機內建朗讀', heard() == ['すみません。タイルはありますか。'] and not files())
    go('config'); S = g.get_by_role('group', name='日文聲音'); ok('設定有五個選項，預設手機內建', S.get_by_role('button').all_inner_texts() == ['女聲 B', '女聲 C', '男聲 A', '男聲 B', '手機內建'] and btn('手機內建').get_attribute('aria-pressed') == 'true'); ok('手機內建時可選裝置聲線', g.locator('#voice').count() == 1)
    for name, d in [('女聲 B', 'b'), ('女聲 C', 'c'), ('男聲 A', 'ma'), ('男聲 B', 'mb')]:
        clear(); btn(name).click(); wait(1); ok(f'選{name}就試聽那個聲音', f'voice/{d}/' in files()[0] and not heard(), files())
    ok('選了預錄就不顯示裝置聲線', g.locator('#voice').count() == 0); g.locator('#voice-sec').screenshot(path=f'{SHOT}/voice.png'); ok('版面不橫向捲動', g.evaluate('document.documentElement.scrollWidth') <= 390)
    btn('女聲 B').click(); g.wait_for_timeout(200); go('lesson-d11'); clear(); first.click(); wait(1); g.wait_for_timeout(500)
    ok('課文用預錄聲音，不暖機也不重複唸', len(files()) == 1 and '/b/' in files()[0] and not heard() and g.evaluate('W') == 0, files()); ok('唸到的字會標示', g.locator('.sen .on, .sen .now, .sen .act').count() > 0 or g.locator('.sen.on').count() > 0)
    first.click(); g.wait_for_timeout(150); ok('再按一次就停', not playing())
    clear(); btn('播放全文').click(); wait(3); x = g.evaluate('A.map(x=>[x.t,x.end])'); ok('播完一句才接下一句', all(a[1] and a[1] <= c[0] + 5 for a, c in zip(x, x[1:])), x); ok('全程用同一個播放器（iPhone 只放行點按時啟用的那一個）', g.evaluate('new Set(A.map(x=>x.el)).size') == 1); ok('全文都用預錄', not heard() and len(set(files())) == 3); btn('暫停').click(); g.wait_for_timeout(150); ok('暫停會停', not playing())
    clear(); btn('單句循環').click(); wait(2); x = g.evaluate('A.map(x=>[x.t,x.end])'); ok('單句循環間隔約三秒', 2900 <= x[1][0] - x[0][1] <= 3500, x); btn('單句循環').click()
    go('config'); g.get_by_role('group', name='播放速度').get_by_role('button', name='0.5×').click(); btn('日文三次＋中文').click(); go('lesson-d11'); clear(); first.click(); wait(1); ok('播放速度有效', g.evaluate('A[0].r') == .5); go('config'); btn('1.0×').click()
    go('lesson-d11'); clear(); g.get_by_role('button', name='連續聽').first.click(); wait(4); z = said(); ok('連續聽：日文三次用預錄，中文用手機', len(set(files()[:3])) == 1 and files()[3] != files()[0] and [x[1] for x in z] == ['zh-TW'], [files(), z]); btn('暫停').click(); g.wait_for_timeout(150); ok('連續聽暫停會停', not playing()); btn('結束').click()
    go('lesson-d1'); clear(); g.locator('.sen .ic').first.click(); g.wait_for_timeout(600); ok('沒有音檔的課照舊用手機朗讀', len(heard()) == 1 and not files()); g.evaluate('speechSynthesis.cancel()')
    g.route('**/voice/**', lambda r: r.abort()); go('lesson-d11'); clear(); g.locator('.sen .ic').last.click(); g.wait_for_timeout(600); last = heard(); ok('離線拿不到音檔時改用手機朗讀', len(last) == 1 or len(files()) == 1, [last, files()])
    g.reload(); g.wait_for_selector('.sen'); clear(); first.click(); g.wait_for_timeout(700); ok('重開後記住選擇，下載失敗就改用手機朗讀', heard() == ['すみません。タイルはありますか。'] and not g.locator('.vnote').count()); g.unroute('**/voice/**')
    g.goto(URL + 'kotoba/index.html#config'); g.wait_for_selector('#voice-sec'); clear(); btn('試聽').click(); wait(1); ok('基礎單字共用同一個設定和音檔', '/b/' in files()[0]); clear(); btn('手機內建').click(); g.wait_for_timeout(400); ok('可以改回手機內建', len(heard()) == 1 and not files())
    ok('沒有程式錯誤', not errs, errs)
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
