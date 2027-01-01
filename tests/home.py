"""首頁：主要操作、摺疊區、日語小常識、日本冷門地名。用法：python tests/home.py http://localhost:8123/ 截圖資料夾"""
import sys, re, os, json
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]; os.makedirs(SHOT, exist_ok=True)
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'e2e.py'), encoding='utf8').read(), re.S)[1]
fails = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(w=390, h=844, dark=False):
        cx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, color_scheme='dark' if dark else 'light', timezone_id='Asia/Taipei'); cx.add_init_script(MOCK); g = cx.new_page(); g.set_default_timeout(6000)
        g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') else None); g.goto(URL); g.wait_for_selector('.tip'); return g
    g = page(); shot = lambda f, full=True: g.screenshot(path=f'{SHOT}/{f}.png', full_page=full); btn = lambda x: g.get_by_role('button', name=x, exact=True)
    go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(200)); tip = lambda: g.inner_text('.tipj')
    shot('home-top', False); shot('home-all')
    ok('統計預設都收起來', g.locator('.fold').count() == 6 and g.locator('.fold[open]').count() == 0 and not g.locator('.res').is_visible())
    ok('今天的 10 分鐘有圖', g.locator('.peek .pic').count() == 4)
    ok('小常識在第一個畫面就看得到', g.locator('.tipj').bounding_box()['y'] < 844 - 62, g.locator('.tipj').bounding_box())
    for i in range(6): g.locator('.fold summary').nth(i).click()
    ok('點開才顯示', g.locator('.res').is_visible() and g.locator('.wk4').is_visible() and g.locator('.stats').is_visible()); shot('home-open')
    ok('打開後不超出畫面', g.evaluate('document.documentElement.scrollWidth') == 390)
    a = tip(); go('practice'); go('home'); ok('再進首頁換一則，摺疊恢復收起', tip() != a and g.locator('.fold[open]').count() == 0)
    a = tip(); go('config'); btn('回到剛剛的畫面').click(); g.wait_for_timeout(150); ok('從設定返回仍是同一則', tip() == a)
    total = len(re.findall(r'^[^/#\n].*\|', open(os.path.join(os.path.dirname(__file__), '../src/content/tips.txt'), encoding='utf8').read(), re.M))
    left = total - len(json.loads(g.evaluate("localStorage.getItem('tips-seen')"))); got = []; over = []
    for i in range(left):
        btn('換一則').click(); got.append(tip())
        if g.evaluate('document.documentElement.scrollWidth') > 390: over.append(tip())
    ok('一輪內不重複', len(set(got)) == left, [left, len(set(got))]); ok('每一則都不超出畫面', not over, over); last = tip(); btn('換一則').click(); ok('看完一輪重新開始', tip() != last)
    btn('加入不熟').click(); g.wait_for_timeout(150); ok('小常識可加入不熟，首頁數字更新', '1 個字詞' in g.inner_text('.quick'), g.inner_text('.quick')); go('hard'); ok('不熟複習區看得到', g.locator('.hrow').count() == 1); shot('home-hard'); go('home')
    g.locator('.quick button').first.click(); g.wait_for_timeout(200); ok('第一格打開課程', '#lesson-' in g.url); go('home'); ok('學過後變成繼續上次', '繼續上次' in g.inner_text('.quick'), g.inner_text('.quick'))
    g.evaluate('L.length=0'); btn('聽發音').click(); g.wait_for_timeout(300); ok('可以聽發音', g.evaluate('L.length') == 1, g.evaluate('L'))
    place = lambda: g.inner_text('.plm'); rows = [x.split('|') for x in open(os.path.join(os.path.dirname(__file__), '../src/content/places.txt'), encoding='utf8').read().split('\n') if x and x[0] not in '/#']; info = {x[0]: x for x in rows}
    ok('冷門地名有漢字、假名、位置、特別之處', (lambda x: g.inner_text('.plk') == x[1] and x[3] in g.inner_text('.pla') and g.inner_text('.place .tipn') == x[4])(info[place()]))
    left = len(rows) - len(json.loads(g.evaluate("localStorage.getItem('places-seen')"))); got = []; over = []; before = tip()
    for i in range(left):
        btn('換一個').click(); got.append(place())
        if g.evaluate('document.documentElement.scrollWidth') > 390: over.append(place())
    ok('地名一輪內不重複，也不超出畫面', len(rows) == 50 and len(set(got)) == left and not over, [len(rows), left, len(set(got)), over]); ok('換地名不會動到小常識', tip() == before)
    a = place(); go('practice'); go('home'); ok('再進首頁換一個地名', place() != a)
    g.evaluate('L.length=0'); btn('聽地名').click(); g.wait_for_timeout(300); ok('聽地名唸的是假名', info[place()][1] in json.dumps(g.evaluate('L'), ensure_ascii=False), g.evaluate('L')); g.locator('.place').screenshot(path=f'{SHOT}/place.png')
    for w in (320, 768, 1280):
        g = page(w, 900); ok(f'{w}px 不超出畫面', g.evaluate('document.documentElement.scrollWidth') <= w); g.screenshot(path=f'{SHOT}/home-w{w}.png')
    g = page(dark=True); g.screenshot(path=f'{SHOT}/home-dk.png', full_page=True)
    ok('沒有錯誤', not errs, errs[:5]); b.close()
print(f'{n - len(fails)}／{n} 通過', fails); sys.exit(bool(fails))
