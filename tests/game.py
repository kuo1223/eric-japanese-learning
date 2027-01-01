"""闖關：解鎖條件、每一關都能玩完、星星與複習。用法同 e2e.py"""
import sys, re, os, json, time
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]; os.makedirs(SHOT, exist_ok=True)
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'e2e.py'), encoding='utf8').read(), re.S)[1]
WEEKS = len(re.findall(r'^# ', open('src/content/game.txt', encoding='utf8').read(), re.M))
fails = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: fails.append(name)
WRITE = """([db,st,o])=>new Promise(r=>{const q=indexedDB.open(db);q.onsuccess=()=>{const t=q.result.transaction(st,'readwrite');for(const[k,v]of Object.entries(o))t.objectStore(st).put(v,k);t.oncomplete=()=>{q.result.close();r()}}})"""
READ = """()=>new Promise(r=>{const o=indexedDB.open('eric-japanese-learning');o.onsuccess=()=>{const q=o.result.transaction('state').objectStore('state').get('srs');q.onsuccess=()=>{o.result.close();r(q.result||{})}}})"""
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page(); g.set_default_timeout(6000); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    shot = lambda f: g.screenshot(path=f'{SHOT}/{f}.png', full_page=True); btn = lambda t: g.get_by_role('button', name=t, exact=True)
    wide = lambda: g.evaluate('document.documentElement.scrollWidth')
    g.goto(URL + '#game'); g.wait_for_selector('.gmap'); ok('一開始全部上鎖，並說明還差幾天', g.locator('.gmap button:disabled').count() == WEEKS and '再學 6 天解鎖' in g.inner_text('.gmap'))
    g.evaluate("location.hash='game-1'"); g.wait_for_timeout(100); ok('沒解鎖不能直接進入', '還沒解鎖' in g.inner_text('main'))
    at = int(time.time() * 1000); g.goto('about:blank'); g.goto(URL + 'version.txt'); g.evaluate(WRITE, ['eric-japanese-learning', 'state', {'path': {'done': {f'{w}-{d}': at for w in range(1, WEEKS + 1) for d in range(1, 7)}}}])
    g.goto(URL + '#game'); g.wait_for_selector('.gmap'); g.wait_for_timeout(300); ok('學完就解鎖', g.locator('.gmap button:disabled').count() == 0); shot('game-map')
    def play(w):
        g.evaluate(f"location.hash='game-{w}'"); g.wait_for_selector('.gintro'); shot(f'g{w}-0'); btn('出發').click(); seen = []; miss = 0; asks = []
        for _ in range(60):
            if g.locator('.result').count(): break
            if g.locator('.fb').count(): btn('繼續').click(); continue
            i = g.evaluate("[...document.querySelectorAll('.fsteps li')].findIndex(x=>x.getAttribute('aria-current'))")
            if i not in seen: seen.append(i); g.wait_for_timeout(60); shot(f'g{w}-{i + 1}')
            if wide() > 390: asks.append(('超出寬度', i))
            if i in (0, 3):
                k = '.kops button' if i == 0 else '.gops button'; c = g.locator(k).count(); asks += [('選項數', i, c)] if c != (4 if i == 0 else 3) else []
                g.locator(k).nth(0).click(); g.wait_for_selector('.fb'); miss += g.locator('.fb.no').count(); asks += [] if g.locator(k + '.ok').count() == 1 else [('沒有標出答案', i)]
            elif i == 1:
                for j in range(5):
                    for r in range(5):
                        L, R = g.locator('.match>div').nth(0).locator('button').nth(j), g.locator('.match>div').nth(1).locator('button').nth(r)
                        if 'gone' in (L.get_attribute('class') or ''): break
                        if 'gone' in (R.get_attribute('class') or ''): continue
                        L.click(); R.click(); g.wait_for_timeout(15); miss += 0 if 'gone' in (L.get_attribute('class') or '') else 1
            elif i == 2:
                while g.locator('.slot+.row button').count(): g.locator('.slot+.row button').first.click()
                btn('排好了').click(); g.wait_for_selector('.fb'); miss += g.locator('.fb.no').count()
            else: btn('說完了，聽答案').click(); btn('很順').click(); g.wait_for_timeout(20)
        t = g.inner_text('main'); star = g.locator('.stars .on').count(); want = 3 if miss <= 1 else 2 if miss <= 4 else 1
        ok(f'第 {w} 關五個關卡都能玩完', seen == [0, 1, 2, 3, 4] and '過關' in t and not asks, [seen, asks, t[:150]]); ok(f'第 {w} 關星星數符合失誤', star == want, [star, miss]); shot(f'g{w}-9'); return star
    got = [play(w) for w in range(1, WEEKS + 1)]
    g.evaluate("location.hash='game'"); g.wait_for_selector('.gmap'); ok('星星記在關卡上', f'目前 {sum(got)}／' in g.inner_text('main'), [got, g.inner_text('main')[:120]])
    ok('組句子和開口說排進複習', len([k for k in g.evaluate(READ) if k.startswith('s:')]) >= WEEKS); ok('沒有錯誤訊息', not errs, errs[:3])
    b.close()
print(f'\n{n - len(fails)}／{n} 通過', fails or ''); sys.exit(bool(fails))
