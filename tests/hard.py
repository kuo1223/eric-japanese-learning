"""不熟複習區測試。用法同 e2e.py：python tests/hard.py http://localhost:8123/ 截圖資料夾"""
import sys, re, json, os
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'listen.py'), encoding='utf8').read(), re.S)[1]
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, permissions=['clipboard-read', 'clipboard-write']); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    btn = lambda x: g.get_by_role('button', name=x, exact=True); said = lambda: [x[0] for x in g.evaluate('L.splice(0)')]; shot = lambda f: g.screenshot(path=f'{SHOT}/h-{f}.png', full_page=True)
    wait = lambda c: g.wait_for_function('c=>L.length>=c', arg=c, timeout=30000); go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(200)); wide = lambda: g.evaluate('document.documentElement.scrollWidth')
    hard = lambda: json.loads(g.evaluate("""()=>new Promise(r=>{const o=indexedDB.open('eric-japanese-learning');o.onsuccess=()=>{const q=o.result.transaction('state').objectStore('state').get('hard');q.onsuccess=()=>{o.result.close();r(JSON.stringify(Object.keys(q.result??{})))}}})"""))
    K = URL + 'kotoba/index.html'; g.goto(K + '#hard'); g.wait_for_selector('.hhow'); ok('空的時候說明怎麼加入', '目前沒有不熟的字' in g.inner_text('main')); shot('empty')
    go('theme-num'); btn('連續聽').click(); wait(1); btn('加入不熟').click(); g.wait_for_timeout(150); ok('連續聽途中可加入，播放不中斷', len(hard()) == 1 and btn('暫停').count() == 1 and btn('已加不熟').get_attribute('aria-pressed') == 'true', hard()); shot('listen'); ok('播放畫面不橫向捲動', wide() <= 390)
    for _ in range(2): btn('下一個').click(); btn('加入不熟').click()
    btn('已加不熟').click(); g.wait_for_timeout(150); ok('再按一次可移出', len(hard()) == 2); btn('復原').click(); g.wait_for_timeout(150); ok('移出可復原', len(hard()) == 3); btn('結束').click()
    go('theme-greet'); g.locator('.wc').first.click(); g.wait_for_timeout(150); shot('pop'); q = g.locator('.pop').bounding_box(); ok('小視窗不超出畫面', q['x'] >= 0 and q['x'] + q['width'] <= 390 and wide() <= 390); btn('加入不熟').click(); g.wait_for_timeout(150); ok('點字小視窗可加入', len(hard()) == 4)
    go('learn-num-5'); btn('加入不熟').click(); g.wait_for_timeout(150); ok('單字卡可加入', len(hard()) == 5)
    go('home'); ok('首頁顯示數量', '5' in g.locator('.hardl').inner_text()); shot('khome'); go('practice'); ok('練習頁有入口', g.locator('.hardl').count() == 1)
    g.goto(URL + '#hard'); g.wait_for_selector('.hrow'); ok('日文日和看得到同一份清單', g.locator('.hrow').count() == 5); shot('list'); ok('清單不橫向捲動', wide() <= 390); said(); g.locator('.hrow .ic').last.click(); wait(1); ok('清單可播放，最早加入的在最後', said() == ['ゼロ'])
    g.locator('.hrow').first.get_by_role('button', name='熟了').click(); g.wait_for_timeout(150); ok('熟了就移除', len(hard()) == 4 and g.locator('.hrow').count() == 4); btn('復原').click(); g.wait_for_timeout(150); ok('復原後順序不變', len(hard()) == 5 and '6' not in g.locator('.hrow').last.inner_text())
    said(); btn('連續聽').click(); wait(1); first = said()[0]; btn('已加不熟').click(); g.wait_for_timeout(100); ok('途中移除，畫面和聲音不亂', '1／5' in g.inner_text('main')); btn('中文→日文').click(); btn('播完重播').click(); btn('下一個').click(); btn('下一個').click(); btn('下一個').click(); btn('下一個').click(); said(); wait(4); s = said(); ok('重播時跳過已移除的字', first not in s and '1／5' not in g.inner_text('main'), [first, s]); btn('日文三次').click(); btn('結束').click(); ok('結束後清單更新', g.locator('.hrow').count() == 4)
    btn('翻卡練習').click(); g.wait_for_timeout(200); ok('先看日文，不顯示中文', g.locator('.sh-zh').count() == 0); shot('card'); btn('看答案').click(); g.wait_for_timeout(100); shot('card2'); btn('熟了，移除').click(); g.wait_for_timeout(150); ok('翻卡移除', len(hard()) == 3)
    for _ in range(3): btn('看答案').click(); btn('還不熟').click()
    ok('還不熟的留著', len(hard()) == 3 and '其中 1 個已經熟了，還有 3 個不熟' in g.inner_text('main'), g.inner_text('main')); shot('cardend')
    go('lesson-d1'); t = g.locator('.sen .tk'); words = t.all_inner_texts(); i = next(i for i, x in enumerate(words) if '壁' in x); t.nth(i).click(); btn('加入不熟').click(); g.wait_for_timeout(150); ok('課文點字可加入', '{壁|かべ}' in hard(), hard()); btn('詳細').click(); g.wait_for_timeout(150); ok('詳細解說同步顯示', g.locator('.sheet').get_by_role('button', name='已加不熟').count() == 1); shot('sheet'); btn('關閉解說').click()
    go('lesson-p1'); btn('連續聽').first.click(); wait(1); btn('加入不熟').click(); g.wait_for_timeout(150); ok('句子可整句加入', len(hard()) == 5); btn('結束').click(); go('hard'); shot('sent'); ok('長句不橫向捲動', wide() <= 390)
    go('practice'); shot('practice'); go('home'); shot('home'); go('config'); btn('複製備份內容').click(); g.wait_for_timeout(150); bk = json.loads(g.evaluate('navigator.clipboard.readText()')); ok('備份包含不熟複習區', len(bk['data']['hard']) == 5)
    def restore(d): g.fill('#paste', json.dumps(d)); btn('讀取貼上的內容').click(); btn('還原並取代').click(); g.wait_for_timeout(200)
    old = json.loads(json.dumps(bk)); del old['data']['hard']; restore(old); ok('還原舊備份時保留現有的不熟複習區', len(hard()) == 5); one = json.loads(json.dumps(bk)); one['data']['hard'] = dict(list(one['data']['hard'].items())[:1]); restore(one); ok('還原新備份', len(hard()) == 1)
    one['data']['hard']['x'] = {'ja': 1}; g.fill('#paste', json.dumps(one)); btn('讀取貼上的內容').click(); ok('擋下損壞的備份', '備份內容不完整' in g.inner_text('main') and len(hard()) == 1)
    btn('下方固定視窗').click(); go('lesson-d1'); g.locator('.sen .tk').first.click(); g.wait_for_timeout(150); shot('dock'); q = g.locator('.dock').bounding_box(); ok('固定視窗放得下', all(q['y'] <= y['y'] and y['y'] + y['height'] <= q['y'] + q['height'] + 1 and y['x'] + y['width'] <= 390 for y in [x.bounding_box() for x in g.locator('.dock button').all()]))
    g.reload(); g.wait_for_timeout(500); ok('重新開啟後還在', len(hard()) == 1); ok('沒有程式錯誤', not errs, errs[:4])
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
