"""連續聽測試。用法同 e2e.py：python tests/listen.py http://localhost:8123/ 截圖資料夾"""
import sys, re, json, pathlib
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
VER = json.loads((pathlib.Path(__file__).parent.parent / 'package.json').read_text())['version']
MOCK = """window.L=[];window.ZH=true;window.WL=0;window.MUTE=false;(()=>{let q=0,cur;const s=speechSynthesis;
s.getVoices=()=>[{name:'Sinji',lang:'zh-HK'},{name:'Tingting',lang:'zh-CN'},{name:'Meijia',lang:'zh-TW'},{name:'Kyoko',lang:'ja-JP',voiceURI:'kyoko'}];
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
window.W=[];window.V=[];window.C=[];{const P=HTMLMediaElement.prototype,p=P.play;P.play=function(){if(!this.muted)C.push(Date.now());return p.call(this)}}
s.speak=u=>{if(u.volume<.1)W.push([u.text,u.lang,Date.now()]);else V.push([u.lang,u.volume]);u.volume<.1||L.push([u.text,u.lang,u.voice&&u.voice.name,u.rate,Date.now()]);if(MUTE||(!ZH&&u.lang=='zh-TW')){setTimeout(()=>u.onerror({error:'synthesis-failed'}),5);return}const me=++q;cur=u;setTimeout(()=>{if(me===q)u.onstart&&u.onstart()},5);setTimeout(()=>{if(me===q){cur=null;u.onend&&u.onend()}},40)};
s.cancel=()=>{q++;const u=cur;cur=null;if(u&&u.onerror)setTimeout(()=>u.onerror({error:'canceled'}),1)};
Object.defineProperty(s,'speaking',{get:()=>!!cur});
Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{WL++;return{released:false,release:async function(){if(!this.released){this.released=true;WL--}}}}}});
let hid=false;Object.defineProperty(document,'hidden',{get:()=>hid});window.HIDE=h=>{hid=h;document.dispatchEvent(new Event('visibilitychange'))}})()"""
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, user_agent=UA); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    btn = lambda x: g.get_by_role('button', name=x, exact=True); said = lambda: g.evaluate('L.splice(0)'); shot = lambda f: g.screenshot(path=f'{SHOT}/l-{f}.png', full_page=True)
    wait = lambda c, t=30000: g.wait_for_function('c=>L.length>=c', arg=c, timeout=t); go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(200))
    g.goto(URL + 'kotoba/index.html#theme-greet'); g.wait_for_selector('.wc')
    go('theme-num'); shot('theme'); btn('連續聽').click(); wait(4); s = said()
    ok('每個詞唸三次再換下一個，預設沒有中文', [x[0] for x in s] == ['ゼロ'] * 3 + ['いち'], s); ok('每次之間留跟讀時間', all(b[4] - a[4] >= 1200 for a, b in zip(s, s[1:])), s); ok('播放時保持螢幕開啟', g.evaluate('WL') == 1); shot('ja')
    ok('版面不橫向捲動', g.evaluate('document.documentElement.scrollWidth') <= 390)
    btn('暫停').click(); said(); g.wait_for_timeout(1800); ok('暫停後停止並釋放螢幕', not said() and g.evaluate('WL') == 0 and '已暫停' in g.inner_text('main'))
    btn('日文三次＋中文').click(); btn('下一個').click(); g.wait_for_timeout(200); ok('暫停時換詞不會自己播', not said()); btn('繼續').click(); wait(5); s = said()
    ok('日文三次後唸一次中文', [x[0] for x in s] == ['に'] * 3 + ['二', 'さん'], s); ok('中文使用台灣聲線', s[3][1:4] == ['zh-TW', 'Meijia', 1], s[3]); shot('jazh')
    Z = lambda: g.locator('.lcard>p').count() == 3; R = lambda: g.locator('.lja rt').count() > 0; ok('預設顯示假名，唸中文時顯示中譯', R() and Z()); btn('假名').click(); btn('中譯').click(); ok('假名和中譯都關掉只剩漢字', not R() and not Z() and g.inner_text('.lja').strip() == '三', g.inner_text('.lcard')); shot('kanji'); btn('中譯').click(); ok('可以只開中譯', Z() and not R()); btn('假名').click(); ok('可以再打開假名', R())
    btn('下一個').click(); g.wait_for_timeout(900); s = said(); ok('播放中換詞會接著播', s and s[-1][0] == 'よん', s)
    g.evaluate('HIDE(true)'); g.wait_for_timeout(1800); said(); g.wait_for_timeout(1500); ok('iPhone 鎖屏時暫停', not said()); g.evaluate('HIDE(false)'); g.wait_for_timeout(100); ok('回來後說明原因', '播放已暫停' in g.inner_text('main')); shot('hidden'); btn('繼續').click(); wait(1); ok('可從同一個詞接著聽', said()[0][0] == 'よん')
    g.evaluate('ZH=false'); wait(4); s = said(); ok('沒有中文聲線時略過並繼續', [x[0] for x in s] == ['よん', 'よん', '四', 'ご'], s)
    g.evaluate('ZH=true'); btn('日文三次').click()
    while btn('下一個').is_enabled(): btn('下一個').click()
    g.wait_for_timeout(50); said(); wait(4); s = said(); ok('最後一個詞播完從頭重播', [x[0] for x in s][-1] == 'ゼロ' and '1／14' in g.inner_text('main'), s)
    btn('播完停止').click()
    while btn('下一個').is_enabled(): btn('下一個').click()
    g.get_by_role('button', name='再聽一次').wait_for(timeout=15000); ok('可設定播完停止', '播放完畢' in g.inner_text('main') and g.evaluate('WL') == 0); said(); btn('再聽一次').click(); wait(1); ok('再聽一次從第一個開始', said()[0][0] == 'ゼロ')
    btn('結束').click(); g.wait_for_timeout(200); said(); g.wait_for_timeout(1600); ok('結束後回到主題並停止', g.locator('.wc').count() == 14 and not said())
    btn('連續聽').click(); wait(1); go('home'); said(); g.wait_for_timeout(1600); ok('離開頁面就停止', not said() and g.evaluate('WL') == 0)
    go('theme-num'); btn('連續聽').click(); wait(1); btn('中文→日文').click(); btn('下一個').click(); g.wait_for_timeout(60); said(); btn('下一個').click(); g.wait_for_timeout(700); shot('zhja'); ok('想的時候不顯示日文', '想一想' in g.inner_text('main') and g.locator('.lis .lja').is_hidden()); wait(3); s = said()
    ok('先中文一次，停三秒，再日文一次，再往下', [x[:2] for x in s] == [['二', 'zh-TW'], ['に', 'ja-JP'], ['三', 'zh-TW']] and 3000 <= s[1][4] - s[0][4] < 3600, s); btn('日文三次').click(); btn('結束').click()
    go('theme-bignum'); shot('big'); btn('連續聽').click()
    for _ in range(11): btn('下一個').click()
    g.wait_for_timeout(900); s = said(); ok('大數字送漢字給語音', s[-1][0] == '二千五百四十三', s); shot('2543'); btn('結束').click(); go('theme-lifenum'); shot('life'); btn('連續聽').click(); wait(1); ok('生活數字可連續聽', said()[0][0] == '九百八十円'); shot('980'); ok('長數字不橫向捲動', g.evaluate('document.documentElement.scrollWidth') <= 390); btn('結束').click()
    go('theme-num'); g.evaluate('MUTE=true'); btn('連續聽').click(); g.locator('.vnote').wait_for(); ok('發音失敗時提示', btn('繼續').count() == 1); g.evaluate('MUTE=false'); said(); btn('重試').click(); wait(2); ok('重試後接著播', btn('暫停').count() == 1)
    go('home'); go('theme-num'); g.evaluate('W.length=C.length=V.length=0'); said(); btn('連續聽').click(); wait(4); s = said(); w, c, v = g.evaluate('[W,C,V]')
    ok('每個新字先暖機、再響提示音、再唸日文', len(w) == len(c) == 2 and all(a[2] < b < d[4] and 550 <= d[4] - b < 900 for a, b, d in zip(w, c, [s[0], s[3]])) and w[0][:2] == ['あ', 'ja-JP'], [w, c, s]); btn('日文三次＋中文').click(); wait(6); btn('結束').click(); v = g.evaluate('V'); ok('中文預設調低，日文維持最大', ['zh-TW', .6] in v and all(x[1] == 1 for x in v if x[0] == 'ja-JP'), v)
    go('home'); go('theme-lifenum'); g.wait_for_timeout(2100); g.evaluate('W.length=C.length=0'); said(); g.locator('.wc').nth(1).click(); wait(1); g.wait_for_timeout(80); w, s = g.evaluate('W'), said(); ok('點字發音前先無聲暖機，沒有提示音', len(w) == 1 and s[0][0] == '千二百八十円' and w[0][2] < s[0][4] and not g.evaluate('C.length'), [w, s])
    P = g.locator('.pop .ic').first; P.click(); wait(1); ok('剛唸過就直接播，不用等', g.evaluate('W.length') == 1); said(); g.wait_for_timeout(2200); P.click(); wait(1); ok('停一陣子後按小卡播放會再暖機', g.evaluate('W.length') == 2 and said()[0][0] == '千二百八十円')
    g.wait_for_timeout(2200); g.evaluate('W.length=0'); P.click(); P.click(); wait(1); g.wait_for_timeout(150); s = said(); ok('連按兩下只播一次', len(s) == 1, s); g.keyboard.press('Escape')
    go('config'); g.get_by_role('group', name='提示音').get_by_role('button', name='關').click(); btn('更小').click(); g.wait_for_timeout(100); shot('config'); g.evaluate('C.length=W.length=V.length=0'); go('theme-num'); said(); btn('連續聽').click(); wait(4); g.wait_for_timeout(100); ok('提示音可關閉，暖機保留', not g.evaluate('C.length') and g.evaluate('W.length') == 1, g.evaluate('[C,W]')); btn('結束').click()
    go('config'); btn('日文三次').click(); ok('設定頁記住選擇', btn('日文三次').get_attribute('aria-pressed') == 'true' and btn('播完停止').get_attribute('aria-pressed') == 'true'); btn('日文三次＋中文').click(); g.wait_for_timeout(200); g.goto(URL + '#config'); g.wait_for_selector('#voice-sec'); ok('與日文日和的設定共用', btn('日文三次＋中文').get_attribute('aria-pressed') == 'true' and VER in g.inner_text('main')); ok('沒有程式錯誤', not errs, errs[:4])
    cx.close(); cx = b.new_context(viewport={'width': 1280, 'height': 900}, color_scheme='dark'); cx.add_init_script(MOCK); g = cx.new_page(); g.goto(URL + 'kotoba/index.html#theme-num'); g.wait_for_selector('.wc'); btn('連續聽').click(); wait(1); g.evaluate('HIDE(true)'); said(); wait(2); ok('電腦切到其他視窗仍繼續播', True); shot('desk')
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
