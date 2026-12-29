"""舊版使用者直接開啟子站的升級測試。
用法：python tests/upgrade.py 網站根資料夾 http://localhost:8123/eric-japanese-learning/ 新版dist 舊版dist..."""
import sys, subprocess
from playwright.sync_api import sync_playwright
ROOT, URL, NEW, OLD = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
put = lambda d: subprocess.run(f'rm -rf {ROOT}; cp -r {d} {ROOT}', shell=True, check=True)
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch()
    for o in OLD:
        for path in ['kotoba/', 'kotoba/index.html#theme-greet']:
            put(o); c = b.new_context(); m = c.new_page(); m.goto(URL); m.wait_for_selector('.hero'); m.evaluate('navigator.serviceWorker.ready.then(()=>1)'); m.wait_for_timeout(1200); m.reload(); m.wait_for_selector('.hero')
            put(NEW); g = c.new_page(); g.goto(URL + path)
            try: g.wait_for_selector('.khero,.wc', timeout=15000); r = '通過'
            except Exception: r = '失敗：' + g.inner_text('body')[:40]; bad += 1
            print(o, path, r); c.close()
sys.exit(bad)
