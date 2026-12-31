"""分段練習測試。用法同 e2e.py：python tests/seg.py http://localhost:8123/ 截圖資料夾"""
import sys, re, os
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'listen.py'), encoding='utf8').read(), re.S)[1]
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, color_scheme='dark'); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    said = lambda: g.evaluate('L.splice(0)'); wait = lambda c: g.wait_for_function('c=>L.length>=c', arg=c, timeout=30000); S = g.locator('.segback'); B = lambda x: S.get_by_role('button', name=x, exact=True)
    wide = lambda: g.evaluate('document.documentElement.scrollWidth')
    lessons = re.findall(r'^# (\S+?)\|.*\|text', open(os.path.join(os.path.dirname(__file__), '../src/content/lessons.txt'), encoding='utf8').read(), re.M)
    g.goto(URL + 'index.html#lesson-' + lessons[-1]); g.wait_for_selector('.sen'); g.screenshot(path=f'{SHOT}/seg-page.png'); ok('頁面不橫向捲動', wide() <= 390, wide())
    ok('播放列四個按鈕同一行', len({round(x['y']) for x in [e.bounding_box() for e in g.locator('.bar .opts button').all()]}) == 1)
    r = g.locator('.sen:has(.segb)').first; r.locator('.segb').click(); g.wait_for_timeout(200); said(); P = S.locator('.segs button'); k = P.count(); ok('長句拆成多段', k >= 3, k); g.screenshot(path=f'{SHOT}/seg-open.png')
    P.nth(1).click(); wait(3); s = said(); d = [y[4] - x[4] for x, y in zip(s, s[1:])]; one = s[0][0]
    ok('只反覆唸選的那一段，間隔 3 秒', len({x[0] for x in s}) == 1 and all(2990 <= x < 3500 for x in d), [s, d]); g.screenshot(path=f'{SHOT}/seg-one.png')
    B('加前一段').click(); wait(1); two = said()[-1][0]; ok('加前一段', two.endswith(one) and len(two) > len(one), [one, two]); B('加後一段').click(); wait(1); ok('加後一段', said()[-1][0].startswith(two)); g.screenshot(path=f'{SHOT}/seg-three.png')
    B('整句').click(); wait(1); said(); ok('整句全部選取', S.locator('.segs [aria-pressed=true]').count() == k and B('加前一段').is_disabled() and B('加後一段').is_disabled())
    B('暫停').click(); g.wait_for_timeout(100); said(); g.wait_for_timeout(3600); ok('暫停就停止', not said()); B('再練這段').click(); wait(1); ok('不橫向捲動', wide() <= 390)
    B('關閉分段練習').click(); g.wait_for_timeout(100); said(); g.wait_for_timeout(3600); ok('關閉就停止', S.count() == 0 and not said() and g.evaluate('WL') == 0)
    L = g.locator('.bar').get_by_role('button', name='單句循環'); g.locator('.sen > .ic').nth(1).click(); wait(1); g.locator('.bar').get_by_role('button', name='分段練習').click(); ok('播放列開的是目前這一句', S.count() == 1); g.keyboard.press('Escape'); g.wait_for_timeout(100); ok('Esc 可以關閉', S.count() == 0)
    L.click(); wait(1); g.locator('.bar').get_by_role('button', name='分段練習').click(); g.wait_for_timeout(100); said(); g.wait_for_timeout(3600); ok('打開時先停下原本的循環', not said()); g.mouse.click(200, 30); g.wait_for_timeout(100); ok('點外面可以關閉', S.count() == 0)
    ok('沒有程式錯誤', not errs, errs[:4])
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
