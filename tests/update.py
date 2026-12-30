"""換版測試。用法：python tests/update.py 舊版dist 新版dist 截圖資料夾（兩份都要有 src/lib/update.ts，版本號不同）"""
import sys, os, shutil, tempfile, threading, functools, http.server
from playwright.sync_api import sync_playwright
OLD, NEW, SHOT = sys.argv[1:4]; ROOT = tempfile.mkdtemp(); PORT = 8177; URL = f'http://localhost:{PORT}/app/'; bad = []; n = 0
def put(d): shutil.rmtree(ROOT + '/app', ignore_errors=True); shutil.copytree(d, ROOT + '/app')
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('localhost', PORT), functools.partial(H, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch()
    for site, home in [('', '.hero'), ('kotoba/index.html', '.khero')]:
        put(OLD); cx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); g = cx.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e))); t = site[:6] or '主站'
        btn = lambda x: g.get_by_role('button', name=x, exact=True); ver = lambda: g.locator('.ver b').inner_text(); go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(250))
        front = lambda: g.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        g.goto(URL + site); g.wait_for_selector(home); g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.wait_for_timeout(800); ok(t + '：第一次安裝不會說有新版', btn('立即更新').count() == 0)
        g.reload(); g.wait_for_selector(home); go('config'); v1 = ver(); btn('檢查更新').click(); g.get_by_text('已經是最新版。').wait_for(); ok(t + '：沒有新版時說明', True); g.screenshot(path=f'{SHOT}/u-latest-{t}.png')
        cx.set_offline(True); srv_off = True; put(NEW); os.rename(ROOT + '/app/sw.js', ROOT + '/app/sw.off'); btn('檢查更新').click(); g.get_by_text('現在檢查不到').wait_for(); ok(t + '：連不上時說明', True); os.rename(ROOT + '/app/sw.off', ROOT + '/app/sw.js'); cx.set_offline(False)
        # 回到前景自動發現，學習途中不重新載入
        go('lesson-r1' if not site else 'theme-num'); g.evaluate('window.STAY=1'); g.clock.install(); g.clock.fast_forward(70000); front(); g.wait_for_timeout(2500); ok(t + '：學習途中不會重新載入', g.evaluate('window.STAY') == 1)
        go('config'); btn('立即更新').wait_for(); ok(t + '：回到前景就發現新版', ver() == v1); g.screenshot(path=f'{SHOT}/u-ready-{t}.png'); go('home'); ok(t + '：首頁也有提示', btn('立即更新').count() == 1); go('lesson-r1' if not site else 'theme-num'); go('config')
        btn('立即更新').click(); g.wait_for_function('!window.STAY'); g.locator('.ver b').wait_for(); ok(t + '：按下後換成新版', ver() != v1, ver()); btn('回到剛剛的畫面').click(); g.wait_for_timeout(300); ok(t + '：更新後能回到原本那一課', 'lesson-r1' in g.url or 'theme-num' in g.url)
        ok(t + '：沒有錯誤', not errs, errs[:3]); cx.close()
        # 已下載但沒按更新：下次開啟直接是新版
        put(OLD); cx = b.new_context(); keep = cx.new_page(); keep.goto(URL + 'version-none') ; g = cx.new_page(); g.goto(URL + site); g.wait_for_selector(home); g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.reload(); g.wait_for_selector(home); g.evaluate("localStorage.x=1"); put(NEW)
        g.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update())'); btn = lambda x: g.get_by_role('button', name=x, exact=True); btn('立即更新').wait_for(); g.evaluate('sessionStorage.clear()'); g.reload(); g.wait_for_timeout(1500); g.wait_for_selector(home); g.evaluate("location.hash='config'"); g.locator('.ver b').wait_for(); ok(t + '：重新開啟時自動換上新版', g.locator('.ver b').inner_text() != v1); cx.close()
print(f'\n{n - len(bad)}/{n} 通過'); shutil.rmtree(ROOT); sys.exit(bool(bad))
