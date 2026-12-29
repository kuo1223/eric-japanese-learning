"""ことば小学校 端對端測試。用法同 e2e.py"""
import sys, json, re
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = """window.L=[];window.NOVOICE=false;(()=>{let q=0,cur;const s=speechSynthesis;
s.getVoices=()=>[{name:'Kyoko',lang:'ja-JP',voiceURI:'kyoko'},{name:'Otoya',lang:'ja-JP',voiceURI:'otoya'}];
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
s.speak=u=>{L.push([u.text,u.rate,u.voice&&u.voice.name]);if(NOVOICE){setTimeout(()=>u.onerror&&u.onerror({error:'synthesis-failed'}),5);return}const me=++q;cur=u;setTimeout(()=>{if(me!==q)return;u.onstart&&u.onstart();u.onboundary&&u.onboundary({charIndex:0})},5);setTimeout(()=>{if(me===q)u.onend&&u.onend()},window.DUR||40)};
s.cancel=()=>{q++;const u=cur;cur=null;if(u&&u.onerror)setTimeout(()=>u.onerror({error:'canceled'}),1)};
Object.defineProperty(s,'speaking',{get:()=>!!cur});})()"""
fails = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: fails.append(name)
RD = """d=>new Promise(r=>{const o=indexedDB.open(d);o.onsuccess=()=>{const n=o.result.objectStoreNames[0];if(!n){r({});return}const s=o.result.transaction(n).objectStore(n),x={},k=s.getAllKeys(),v=s.getAll();v.onsuccess=()=>{k.result.forEach((a,i)=>x[a]=v.result[i]);o.result.close();r(x)}}})"""
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); g.on('response', lambda r: errs.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(200)); k = lambda: g.evaluate(RD, 'kotoba-shogakko').get('all', {}); main = lambda: g.evaluate(RD, 'eric-japanese-learning')
    said = lambda: g.evaluate('L.splice(0).map(x=>x[0])'); shot = lambda f, full=False: g.screenshot(path=f'{SHOT}/k-{f}.png', full_page=full); btn = lambda x, e=True: g.get_by_role('button', name=x, exact=e)
    g.goto(URL); g.wait_for_selector('.hero'); g.locator('.kbox').scroll_into_view_if_needed(); g.wait_for_timeout(300); shot('entry'); g.locator('.kbox').click(); g.wait_for_selector('.khero'); ok('首頁可進入子站', 'kotoba' in g.url); g.wait_for_timeout(300); shot('home', True)
    clip = g.evaluate('''async()=>{for(const i of document.images){i.loading='eager'}await new Promise(r=>setTimeout(r,500));return [...document.querySelectorAll('.tile .pic img')].filter(i=>{const a=i.getBoundingClientRect(),b=i.closest('.pic').getBoundingClientRect();return !i.naturalWidth||a.top<b.top-1||a.bottom>b.bottom+1||a.left<b.left-1||a.right>b.right+1}).length}'''); ok('主題卡插圖完整顯示', clip == 0, clip); shot('home', True)
    ok('6 個主題、92 字', g.locator('.tile').count() == 6 and '92' in g.inner_text('.kstat'))
    m0 = json.dumps({a: v for a, v in main().items() if a != 'settings'}, sort_keys=True)
    # 每個主題：圖都載入、點字發音、小視窗在畫面內、不橫向捲動、無中文
    bad = []; cnt = 0
    for t in ['greet', 'num', 'count', 'family', 'body', 'color']:
        go('theme-' + t); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(400); shot('t-' + t, True)
        if g.evaluate("[...document.images].some(i=>!i.complete||!i.naturalWidth)"): bad.append((t, '圖沒載入'))
        if g.evaluate('document.documentElement.scrollWidth') > 390: bad.append((t, '橫向捲動'))
        for i in range(g.locator('.wc').count()):
            g.keyboard.press('Escape'); said(); e = g.locator('.wc').nth(i); e.scroll_into_view_if_needed(); e.click(); g.wait_for_timeout(15); q = g.locator('.pop').bounding_box(); s = said(); cnt += 1
            if len(s) != 1 or not q or q['x'] < 0 or q['x'] + q['width'] > 390 or q['y'] < 0 or q['y'] + q['height'] > 844: bad.append((t, i, s, q))
        g.keyboard.press('Escape')
    ok(f'{cnt} 個字：圖片、發音、小視窗位置', cnt == 92 and not bad, bad[:5])
    go('theme-body'); g.locator('.wc', has_text='歯').click(); g.wait_for_timeout(20); ok('「歯」送漢字給語音，避免唸成 wa', said()[-1] == '歯'); t = g.inner_text('.pop'); ok('小視窗預設無中文', 'は' in t and 'ha' in t and '牙齒' not in t, t); shot('pop')
    g.locator('.pop').get_by_role('button', name='中譯').click(); ok('按中譯才顯示', '牙齒' in g.inner_text('.pop')); g.locator('.pop').get_by_role('button', name='詳細').click(); g.wait_for_timeout(200); ok('詳細進入單字卡，可看例句', '磨きます' in g.eval_on_selector('.kcard', "e=>{const c=e.cloneNode(true);c.querySelectorAll('rt').forEach(x=>x.remove());return c.textContent}")); shot('card', True)
    said(); btn('播放例句').click(); g.wait_for_timeout(60); ok('例句播放', '磨きます' in said()[-1]); g.locator('.ex .tk').last.click(); g.wait_for_timeout(40); ok('例句可逐字點', g.locator('.pop').count() == 1); g.keyboard.press('Escape')
    go('theme-greet'); g.locator('.wc').nth(1).click(); g.wait_for_timeout(20); ok('こんにちは 的羅馬拼音為 konnichiwa', 'konnichiwa' in g.inner_text('.pop')); g.keyboard.press('Escape')
    btn('中譯').click(); g.wait_for_timeout(50); ok('全頁中譯可切換', '早安' in g.inner_text('.wg')); btn('中譯').click()
    btn('一張一張學').click(); g.wait_for_timeout(100)
    for _ in range(11): btn('下一張').click(); g.wait_for_timeout(30)
    ok('一張一張學可走到最後', btn('開始練習').count() == 1)
    go('theme-greet'); btn('完成這個主題').click(); g.wait_for_timeout(100); ok('完成主題後排入複習', len(k()['srs']) == 12 and 'greet' in k()['done'])
    # 練習
    dup = []
    for kd in ['listen', 'look', 'all', 'greet', 'num', 'count', 'family', 'body', 'color']:
        go('quiz-' + kd); g.wait_for_timeout(100)
        for i in range(10):
            if i == 0: shot('quiz-' + kd)
            c = g.locator('.kops button').count()
            if c != 4: dup.append((kd, c))
            im = g.evaluate("[...document.querySelectorAll('.kops button')].map(b=>b.innerHTML)")
            if len(set(im)) != 4: dup.append((kd, '選項重複'))
            g.locator('.kops button').first.click(); g.wait_for_selector('.fb')
            if i == 0 and kd == 'listen': shot('quiz-fb')
            g.locator('.fb .main').click()
        ok('練習可完成：' + kd, g.locator('.result').count() == 1)
    ok('每題 4 個選項且不重複', not dup, dup)
    ok('答錯進入複習', any(v['wrong'] > 0 and v['box'] == 0 for v in k()['srs'].values()))
    go('quiz-match'); shot('match')
    for i in range(5):
        g.locator('.match>div').first.locator('button').nth(i).click()
        for j in range(5):
            x = g.locator('.match>div').last.locator('button').nth(j)
            if 'gone' in (x.get_attribute('class') or ''): continue
            x.click(); g.wait_for_timeout(20)
            if g.locator('.result').count() or 'gone' in (g.locator('.match>div').first.locator('button').nth(i).get_attribute('class') or ''): break
            g.locator('.match>div').first.locator('button').nth(i).click()
        if g.locator('.result').count(): break
    ok('配對可完成', g.locator('.result').count() == 1)
    go('review'); shot('review'); btn('看答案').click(); btn('記得').click(); g.wait_for_timeout(100); ok('複習卡推進', any(v['box'] >= 1 for v in k()['srs'].values()))
    ok('日文日和的進度完全沒變', json.dumps({a: v for a, v in main().items() if a != 'settings'}, sort_keys=True) == m0)
    go('config')
    with g.expect_download() as d: btn('匯出 JSON 備份').click()
    f = d.value.path(); a = k(); btn('清除ことば小学校進度').click(); btn('確定清除').click(); g.wait_for_timeout(100); ok('可清除子站進度', k()['srs'] == {})
    g.fill('#k-paste', json.dumps({'app': 'eric-japanese-learning'})); btn('讀取貼上的內容').click(); ok('拒絕日文日和的備份', '不是ことば小学校的備份' in g.inner_text('main')); g.fill('#k-paste', '')
    g.set_input_files('#k-file', {'name': 'b.json', 'mimeType': 'application/json', 'buffer': open(f, 'rb').read()}); btn('還原並取代').click(); g.wait_for_timeout(150); ok('備份還原一致', k() == a)
    btn('下方固定視窗').click(); go('theme-color'); g.locator('.wc').first.click(); g.wait_for_timeout(50); ok('固定視窗適用子站', 'aka' in g.inner_text('.dock') and '紅色' not in g.inner_text('.dock')); shot('dock'); go('config'); btn('單字旁小視窗').click()
    g.reload(); g.wait_for_selector('h1'); ok('重新整理後進度保留', {**k(), 'last': ''} == {**a, 'last': ''})
    g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.wait_for_timeout(2500); cx.set_offline(True); g.goto(URL + 'kotoba/index.html#theme-body'); g.wait_for_selector('.wc'); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(500); ok('離線可用，圖片正常', g.evaluate("[...document.images].every(i=>i.naturalWidth)")); g.goto(URL + 'kotoba/'); ok('離線短網址可開', g.locator('.khero').count() == 1 or g.wait_for_selector('.khero') is not None); cx.set_offline(False)
    g.locator('nav a').click(); g.wait_for_selector('.hero'); ok('可回到日文日和', True); ok('無程式或載入錯誤', not errs, errs[:5])
    dx = b.new_context(viewport={'width': 1280, 'height': 900}); dx.add_init_script(MOCK); g = dx.new_page(); g.goto(URL); g.wait_for_selector('.hero'); a = g.get_by_role('button', name='設定').bounding_box(); c = g.locator('nav a.sub').bounding_box(); ok('電腦版入口在「設定」下方並留空', c['y'] - a['y'] - a['height'] > 80, [a, c]); shot('d-main'); g.locator('nav a.sub').click(); g.wait_for_selector('.khero'); g.wait_for_timeout(400); shot('d-home'); g.evaluate("location.hash='theme-family'"); g.wait_for_timeout(500); g.locator('.wc').nth(2).click(); g.wait_for_timeout(50); shot('d-family'); b.close()
print(f'\n{n - len(fails)}/{n} 通過'); sys.exit(bool(fails))
