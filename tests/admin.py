"""管理者用測試，內容是假的範例。用法同 e2e.py：python tests/admin.py http://localhost:8123/ 截圖資料夾"""
import sys, re, json, os
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'listen.py'), encoding='utf8').read(), re.S)[1]
CODE = '''# テストの{文章|ぶんしょう}|測試文章
+ {試|ため}し{書|が}き|n!|試寫|只在補充字典裡的字
これ は 試し書き です 。|這是試寫。
私 は 七時 に 起きます/起きる 。|我七點起床。
この 部屋 が 好き です 。|我喜歡這個房間。'''
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, permissions=['clipboard-read', 'clipboard-write']); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    btn = lambda x: g.get_by_role('button', name=x, exact=True); shot = lambda f: g.screenshot(path=f'{SHOT}/a-{f}.png', full_page=True); txt = lambda: g.inner_text('main')
    go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(200)); wide = lambda: g.evaluate('document.documentElement.scrollWidth'); said = lambda: [x[0] for x in g.evaluate('L.splice(0)')]
    def pin(v, name): g.fill('#pin', v); btn(name).click(); g.wait_for_timeout(200)
    for site in ['', 'kotoba/index.html']:
        g.goto(URL + site); btn('單元').click(); a = g.locator('.usheet .last a').all_inner_texts(); ok('選單在設定上方 ' + (site or '首頁'), a[-2:] == ['管理者用', '設定'], a); shot('menu')
        g.locator('.usheet a', has_text='管理者用').click(); g.wait_for_selector('#pin'); ok('連到管理者用', '#admin' in g.url)
    shot('first'); pin('0000', '設定並進入'); ok('設定後要求內容碼', '放入內容' in txt()); shot('paste')
    g.fill('#priv-text', '隨便的字'); btn('儲存').click(); ok('擋下錯的內容碼', '沒有儲存' in txt()); shot('err'); g.fill('#priv-text', re.sub(r'\+ .*\n', '', CODE)); btn('儲存').click(); g.locator('.err summary').click(); ok('指出字典沒有的字', '試し書き' in txt())
    g.fill('#priv-text', CODE); btn('儲存').click(); g.wait_for_timeout(200); ok('顯示三句', g.locator('.sen').count() == 3); shot('read'); ok('不橫向捲動', wide() <= 390)
    for name, code in [('少了 # 和 +', re.sub(r'(?m)^[#+] ', '', CODE)), ('+ 變成圓點', re.sub(r'(?m)^\+ ', '•\t', CODE)), ('+ 變成減號', re.sub(r'(?m)^\+ ', '- ', CODE).replace('\n', '\r\n\r\n'))]:
        btn('更換內容').click(); g.fill('#priv-text', code); btn('儲存').click(); g.wait_for_timeout(200); ok('也能儲存：' + name, g.locator('.sen').count() == 3 and g.locator('h1 ruby').count() == 1 and '#' not in g.inner_text('h1'), txt()[:200])
    said(); btn('播放全文').click(); g.wait_for_function('L.length>=3', timeout=30000); a = said(); ok('播放全文', len(a) >= 3); ok('指定照假名發音', 'ためしがき' in ''.join(a), a); g.wait_for_timeout(300)
    if btn('暫停').count(): btn('暫停').click()
    said(); g.locator('.sen > .ic').nth(1).click(); g.wait_for_function('L.length>=1'); ok('播放整句', '起きます' in ''.join(said())); btn('羅馬字').click(); ok('羅馬字', 'tameshigaki' in txt(), txt()); btn('羅馬字').click()
    g.locator('.sen .tk', has_text='試').click(); g.wait_for_timeout(200); ok('小視窗', g.locator('.pop').count() == 1); shot('pop'); btn('加入不熟').click(); btn('詳細').click(); g.wait_for_timeout(200); ok('補充的字有詳細解說', '試寫' in g.locator('.sheet').inner_text()); btn('關閉解說').click()
    btn('連續聽').click(); g.wait_for_timeout(300); ok('連續聽', '連續聽：測試文章' in txt(), txt()[:200]); btn('結束').click()
    go('config'); btn('回到剛剛的畫面').click(); g.wait_for_timeout(200); ok('從設定回來不用重輸', g.locator('.sen').count() == 3)
    go('hard'); ok('加入不熟', g.locator('.hrow').count() == 1); go('admin'); ok('離開後鎖上', g.locator('#pin').count() == 1 and '私' not in txt())
    pin('1111', '進入'); ok('密碼錯誤進不去', '密碼不對' in txt() and g.locator('.sen').count() == 0); shot('lock'); pin('0000', '進入'); ok('密碼正確', g.locator('.sen').count() == 3)
    go('config'); btn('複製備份內容').click(); g.wait_for_timeout(200); bk = json.loads(g.evaluate('navigator.clipboard.readText()'))
    def restore(d): go('config'); g.fill('#paste', json.dumps(d)); btn('讀取貼上的內容').click(); btn('還原並取代').click(); g.wait_for_timeout(200)
    go('home'); go('admin'); btn('忘記密碼').click(); btn('清除並重新設定').click(); g.wait_for_timeout(200); ok('忘記密碼會清除', btn('設定並進入').count() == 1)
    restore(bk); go('home'); go('admin'); pin('0000', '進入'); ok('還原備份', g.locator('.sen').count() == 3); old = json.loads(json.dumps(bk)); del old['data']['priv']; restore(old); go('home'); go('admin'); pin('0000', '進入'); ok('舊備份保留內容', g.locator('.sen').count() == 3)
    g.reload(); g.wait_for_selector('#pin'); pin('0000', '進入'); ok('重新開啟後還在', g.locator('.sen').count() == 3); ok('沒有程式錯誤', not errs, errs[:4])
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
