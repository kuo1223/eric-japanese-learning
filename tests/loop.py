"""單句循環測試。用法同 e2e.py：python tests/loop.py http://localhost:8123/ 截圖資料夾"""
import sys, re, os
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'listen.py'), encoding='utf8').read(), re.S)[1]
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    btn = lambda x: g.get_by_role('button', name=x, exact=True); shot = lambda f: g.screenshot(path=f'{SHOT}/loop-{f}.png'); said = lambda: g.evaluate('L.splice(0)')
    go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(300)); wide = lambda: g.evaluate('document.documentElement.scrollWidth')
    wait = lambda c: g.wait_for_function('c=>L.length>=c', arg=c, timeout=30000)
    def loops(name, click, off=None):
        said(); click(); wait(3); s = said(); d = [y[4] - x[4] for x, y in zip(s, s[1:])]
        ok(name + '：同一句，間隔 3 秒', len({x[0] for x in s}) == 1 and all(2990 <= x < 3500 for x in d), [s, d]); ok(name + '：螢幕保持開啟', g.evaluate('WL') == 1, g.evaluate('WL')); ok(name + '：不橫向捲動', wide() <= 390)
        if off: off(); g.wait_for_timeout(100); said(); g.wait_for_timeout(3600); ok(name + '：停得下來', not said() and g.evaluate('WL') == 0)
    g.goto(URL + 'index.html#course'); g.wait_for_selector('.les'); ids = re.findall(r'^# (\S+?)\|.*\|(dialog|text|pattern|words)\|?', open(os.path.join(os.path.dirname(__file__), '../src/content/lessons.txt'), encoding='utf8').read(), re.M)
    for kind in ['dialog', 'words']:
        i = next((x for x, k in ids if k == kind), None)
        if not i: continue
        go('lesson-' + i); L = g.locator('.bar').get_by_role('button', name='單句循環'); loops('課程 ' + kind, L.click); shot(kind)
        said(); g.locator('.sen > .ic').nth(1).click(); wait(2); s = said(); ok('循環中點別句就換循環那一句', s[0][0] == s[1][0] and L.get_attribute('aria-pressed') == 'true', s)
        btn('下一句').click(); said(); wait(1); ok('下一句也接著循環', '第 3 句循環中' in g.inner_text('.bar'), g.inner_text('.bar')); btn('暫停').click(); g.wait_for_timeout(100); said(); g.wait_for_timeout(3600); ok('暫停就停止', not said() and L.get_attribute('aria-pressed') == 'false' and g.evaluate('WL') == 0)
        g.locator('.sen > .ic').first.click(); wait(1); g.wait_for_timeout(3600); ok('沒開循環時點一句只播一次', len(said()) == 1)
    L.click(); wait(1); go('home'); said(); g.wait_for_timeout(3600); ok('離開頁面就停止', not said() and g.evaluate('WL') == 0)
    g.goto(URL + 'kotoba/index.html#home'); g.wait_for_selector('h1'); go('grammar'); g.locator('.next').click(); g.wait_for_selector('.gx')
    X = g.locator('.gx .loopb').first; loops('文法例句', X.click, X.click); X.scroll_into_view_if_needed(); btn('中譯').first.click(); g.wait_for_timeout(100); X.click(); g.wait_for_timeout(200); shot('gram')
    D = g.locator('.drill .loopb'); D.click(); wait(1); said(); g.locator('.slotb').nth(1).click(); wait(2); s = said(); ok('換單字後循環新的句子', s[-1][0] == s[-2][0] and D.get_attribute('aria-pressed') == 'true', s); D.scroll_into_view_if_needed(); shot('drill')
    go('theme-greet'); g.locator('.wc').first.click(); g.locator('.pop').get_by_role('button', name='加入不熟').click(); g.locator('.pop').get_by_role('button', name='詳細').click(); g.wait_for_selector('.kcard'); W = g.locator('.kcard .loopb'); loops('單字卡例句', W.click, W.click); W.scroll_into_view_if_needed(); shot('card')
    go('hard-cards'); g.wait_for_timeout(800); H = btn('循環播放'); loops('不熟翻卡', H.click, H.click); shot('hard')
    g.goto(URL + 'index.html#home'); g.wait_for_selector('h1')
    g.evaluate("""()=>new Promise(r=>{const o=indexedDB.open('eric-japanese-learning');o.onsuccess=()=>{const t=o.result.transaction('state','readwrite');const d={};for(let w=1;w<5;w++)for(let i=1;i<7;i++)d[w+'-'+i]=Date.now();t.objectStore('state').put({done:d},'path');t.oncomplete=()=>{o.result.close();r()}}})""")
    g.reload(); g.wait_for_selector('h1'); go('talk'); btn('說完了，聽答案').click(); g.wait_for_timeout(500); loops('開口說', btn('單句循環').click); shot('talk'); btn('很順').click(); g.wait_for_timeout(100); said(); g.wait_for_timeout(3600); ok('換下一題就停止循環', not said() and g.evaluate('WL') == 0)
    ok('沒有程式錯誤', not errs, errs[:4])
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
