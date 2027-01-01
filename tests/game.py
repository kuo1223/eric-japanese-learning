"""闖關 24 級：解鎖、每一級都能玩完、過關與沒過、畢業。用法同 e2e.py"""
import sys, re, os, json
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]; os.makedirs(SHOT, exist_ok=True)
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'e2e.py'), encoding='utf8').read(), re.S)[1]
N = len(re.findall(r'^# ', open('src/content/game.txt', encoding='utf8').read(), re.M))
fails = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: fails.append(name)
READ = """([db,st,k])=>new Promise(r=>{const o=indexedDB.open(db);o.onsuccess=()=>{const q=o.result.transaction(st).objectStore(st).get(k);q.onsuccess=()=>{o.result.close();r(q.result||{})}}})"""
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page(); g.set_default_timeout(6000); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    shot = lambda f: g.screenshot(path=f'{SHOT}/{f}.png', full_page=True); btn = lambda t: g.get_by_role('button', name=t, exact=True); stars = lambda: json.loads(g.evaluate("localStorage.getItem('game24')||'{}'"))
    g.goto(URL + '#practice'); g.get_by_role('button', name='闖關 24 級').click(); g.wait_for_selector('.gmap'); free = [i + 1 for i in range(N) if g.locator('.gmap button').nth(i).is_enabled()]
    ok('24 級，每階段第一級先開放', N == 24 and free == [1, 7, 13, 19], [N, free]); ok('一開始是見習生', '稱號：見習生' in g.inner_text('main')); shot('map-new')
    g.evaluate("location.hash='game-5'"); g.wait_for_timeout(100); ok('沒解鎖不能直接進入', '還沒解鎖' in g.inner_text('main'))
    def play(w, bad=False):
        """bad：選擇題全部故意答錯"""
        g.evaluate(f"location.hash='game-{w}'"); g.wait_for_selector('.gintro'); shot(f'g{w:02}-0'); btn('出發').click(); seen = set(); err = []; total = g.locator('.fsteps li').count()
        for _ in range(60):
            if g.locator('.result').count(): break
            if g.locator('.fb').count(): btn('繼續').click(); continue
            i = g.evaluate("[...document.querySelectorAll('.fsteps li')].findIndex(x=>x.getAttribute('aria-current'))")
            if i not in seen: seen.add(i); g.wait_for_timeout(40); shot(f'g{w:02}-{i + 1}')
            if g.evaluate('document.documentElement.scrollWidth') > 390: err.append(('超出寬度', i))
            r = g.evaluate("""bad=>{const C=e=>e.click(),q=s=>[...document.querySelectorAll(s)],o=document.querySelector('.kops,.gops');
              if(o){const k=q('.kops button,.gops button'),y=k.filter(x=>x.dataset.k===o.dataset.a),t=new Set(k.map(x=>x.textContent||x.innerHTML)).size;if(y.length!==1||k.length!==(o.className==='gops'?3:4)||o.className!=='kops two'&&t!==k.length)return '選項不對：'+k.map(x=>x.textContent);C(bad?k.find(x=>x!==y[0]):y[0]);return ''}
              return document.querySelector('.match')?'m':document.querySelector('.slot')?'s':'t'}""", bad)
            if r == 'm':
                ks = g.evaluate("[...document.querySelectorAll('.match>div:first-child button')].map(x=>x.dataset.k)"); err += [] if len(ks) == 5 else [('配對數', ks)]
                for k in ks: g.evaluate("k=>{const d=document.querySelectorAll('.match>div');[...d[0].children].find(x=>x.dataset.k===k).click()}", k); g.evaluate("k=>{const d=document.querySelectorAll('.match>div');[...d[1].children].find(x=>x.dataset.k===k).click()}", k)
            elif r == 's':
                for k in g.evaluate("document.querySelector('.slot').dataset.a.split('|')") if not re.search(r'\{', g.evaluate("document.querySelector('.slot').dataset.a")) else re.findall(r'(?:\{[^}]*\}|[^|{])+', g.evaluate("document.querySelector('.slot').dataset.a")): g.evaluate("k=>[...document.querySelectorAll('.slot+.row button')].find(x=>x.dataset.k===k).click()", k)
                btn('排好了').click()
            elif r == 't': btn('說完了，聽答案').click(); btn('很順').click()
            elif r: err.append(r); break
            g.wait_for_timeout(15)
        return g.inner_text('main'), seen == set(range(total)) and not err, err, g.locator('.result .stars .on').count()
    t, _, _, s = play(1, bad=True); ok('失誤太多不算過關，也不解鎖', '差一點點' in t and s == 0 and '1' not in stars(), t[:150]); shot('fail')
    g.evaluate("location.hash='game'"); g.wait_for_timeout(60); ok('沒過關，下一級仍上鎖', g.locator('.gmap button').nth(1).is_disabled())
    for w in range(1, N + 1):
        t, fine, err, s = play(w); ok(f'第 {w} 級能玩完，全對三顆星', fine and s == 3 and ('畢業了' if w == N else '過關') in t, [err, s, t[:200]])
        if w == 6: ok('走完階段得到稱號', '得到稱號：平假名達人' in t, t); shot('title')
    shot('end'); g.evaluate("location.hash='game'"); g.wait_for_selector('.gmap'); t = g.inner_text('main'); ok('全部星星與最後稱號', '稱號：出差達人' in t and '72／72' in t and '全部過關' in t, t[:200]); shot('map-full')
    srs = g.evaluate(READ, ['eric-japanese-learning', 'state', 'srs']); k = g.evaluate(READ, ['kotoba-shogakko', 's', 'all']); ok('假名、單字、句子都有紀錄', len(k.get('kana', {})) > 50 and len(k.get('srs', {})) > 50 and any(x.startswith('s:') for x in srs), [len(k.get('kana', {})), len(k.get('srs', {}))]); ok('沒有錯誤訊息', not errs, errs[:3])
    b.close()
print(f'\n{n - len(fails)}／{n} 通過', fails or ''); sys.exit(bool(fails))
