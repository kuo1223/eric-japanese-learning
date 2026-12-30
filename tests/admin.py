"""管理者用測試。密碼用環境變數提供，不寫在這裡：PIN=密碼 python tests/admin.py http://localhost:8123/ 截圖資料夾"""
import sys, re, os
from playwright.sync_api import sync_playwright
URL, SHOT, PIN = sys.argv[1], sys.argv[2], os.environ['PIN']
WRONG = '0000' if PIN != '0000' else '1111'
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'listen.py'), encoding='utf8').read(), re.S)[1]
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    btn = lambda x: g.get_by_role('button', name=x, exact=True); shot = lambda f: g.screenshot(path=f'{SHOT}/a-{f}.png', full_page=True); txt = lambda: g.inner_text('main')
    go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(200)); wide = lambda: g.evaluate('document.documentElement.scrollWidth'); said = lambda: [x[0] for x in g.evaluate('L.splice(0)')]
    def pin(v): g.fill('#pin', v); btn('進入').click(); g.wait_for_selector('.sen, .err', timeout=20000)
    for site in ['', 'kotoba/index.html']:
        g.goto(URL + site); btn('單元').click(); a = g.locator('.usheet .last a').all_inner_texts(); ok('選單在設定上方 ' + (site or '首頁'), a[-2:] == ['管理者用', '設定'], a)
        g.locator('.usheet a', has_text='管理者用').click(); g.wait_for_selector('#pin'); ok('連到管理者用', '#admin' in g.url)
    # 舊版在裝置上設定過密碼但沒有內容，也要能直接用
    g.evaluate("""()=>new Promise(r=>{const o=indexedDB.open('eric-japanese-learning');o.onsuccess=()=>{const t=o.result.transaction('state','readwrite');t.objectStore('state').put({pin:'x',salt:'y',text:''},'priv');t.oncomplete=()=>{o.result.close();r()}}})""")
    g.reload(); g.wait_for_selector('#pin'); shot('lock'); pin(WRONG); ok('密碼錯誤進不去', '密碼不對' in txt() and g.locator('.sen').count() == 0)
    pin(PIN); c = g.locator('.sen').count(); ok('輸入密碼直接看到內容', c > 0 and g.locator('h1 ruby').count() > 0); shot('read'); ok('不橫向捲動', wide() <= 390)
    ok('每個詞都能點', g.locator('.sen .toks > span:not(.grp):not(.pn)').count() == 0)
    said(); btn('播放全文').click(); g.wait_for_function('n=>L.length>=n', arg=c, timeout=60000); a = said(); ok('播放全文', len(a) >= c, len(a)); g.wait_for_timeout(300)
    if btn('暫停').count(): btn('暫停').click()
    said(); g.locator('.sen > .ic').nth(1).click(); g.wait_for_function('L.length>=1'); ok('播放整句', len(said()) == 1)
    btn('羅馬字').click(); ok('羅馬字', g.locator('.sen .tk small').count() == g.locator('.sen .tk').count()); btn('羅馬字').click()
    g.locator('.sen .tk').first.click(); g.wait_for_timeout(200); ok('小視窗', g.locator('.pop').count() == 1); shot('pop'); btn('加入不熟').click(); btn('詳細').click(); g.wait_for_timeout(200); ok('詳細解說', g.locator('.sheet .sh-zh').inner_text() != ''); btn('關閉解說').click()
    g.get_by_role('button', name=re.compile('^連續聽')).first.click(); g.wait_for_timeout(300); ok('連續聽', g.locator('.lis').count() == 1); btn('結束').click()
    btn('背誦').click(); left = lambda: int(re.search(r'還有 (\d+) 句', txt())[1]); shot('rec1'); ok('背誦第一關', left() == c and '＿' in txt() and g.locator('.rec .tk').count() == 0); said()
    btn('說完了，看答案').click(); g.wait_for_function('L.length>=1'); g.wait_for_timeout(200); ok('看答案會播放並顯示整句', g.locator('.rec .tk').count() > 0); shot('rec2'); ok('背誦不橫向捲動', wide() <= 390)
    btn('還不熟').click(); ok('還不熟的會再考', left() == c and '第 2 句' in txt()); btn('說完了，看答案').click(); btn('說對了').click(); ok('說對了就減少', left() == c - 1)
    go('home'); go('admin'); pin(PIN); btn('背誦').click(); ok('中斷後接著練', left() == c - 1 and '第 3 句' in txt())
    while btn('說完了，看答案').count(): btn('說完了，看答案').click(); btn('說對了').click()
    ok('過關並列出不熟', '其中 1 句' in txt()); shot('rec3'); btn('下一關：看中文').click(); ok('第二關只看中文', '＿' not in txt() and left() == c); btn('接上一句').click(); ok('第三關從第一句開始', '從第一句開始' in txt()); btn('說完了，看答案').click(); btn('說對了').click(); ok('第三關提示上一句', '上一句' in txt()); shot('rec4'); btn('閱讀').click(); ok('回到閱讀', g.locator('.sen').count() == c)
    go('config'); btn('回到剛剛的畫面').click(); g.wait_for_timeout(200); ok('從設定回來不用重輸', g.locator('.sen').count() == c)
    go('hard'); ok('加入不熟', g.locator('.hrow').count() == 1); go('admin'); ok('離開後鎖上', g.locator('#pin').count() == 1 and g.locator('.sen').count() == 0)
    pin(PIN); btn('鎖上').click(); ok('可以手動鎖上', g.locator('#pin').count() == 1); ok('沒有程式錯誤', not errs, errs[:4])
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
