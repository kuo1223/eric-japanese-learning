"""歡迎頁、今天的 10 分鐘、車上聽、進度表。用法：python tests/today.py http://localhost:8123/ 截圖資料夾"""
import sys, json, re, os, time
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'e2e.py'), encoding='utf8').read(), re.S)[1]
fails = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: fails.append(name)
READ = """([db,st])=>new Promise(r=>{const o=indexedDB.open(db);o.onsuccess=()=>{const t=o.result.transaction(st).objectStore(st),x={},k=t.getAllKeys(),v=t.getAll();v.onsuccess=()=>{k.result.forEach((a,i)=>x[a]=v.result[i]);o.result.close();r(x)}}})"""
WRITE = """([db,st,o])=>new Promise(r=>{const q=indexedDB.open(db);q.onsuccess=()=>{const t=q.result.transaction(st,'readwrite');for(const k in o)t.objectStore(st).put(o[k],k);t.oncomplete=()=>{q.result.close();r()}}})"""
with sync_playwright() as p:
    b = p.chromium.launch()
    cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, timezone_id='Asia/Taipei')
    cx.add_init_script(MOCK); g = cx.new_page(); errs = []; g.set_default_timeout(6000)
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(200))
    main = lambda: g.evaluate(READ, ['eric-japanese-learning', 'state']); kot = lambda: g.evaluate(READ, ['kotoba-shogakko', 's'])['all']
    wide = lambda: g.evaluate('document.documentElement.scrollWidth')
    btn = lambda x, exact=True: g.get_by_role('button', name=x, exact=exact)
    shot = lambda f, full=True: g.screenshot(path=f'{SHOT}/{f}.png', full_page=full)
    g.goto(URL); g.wait_for_selector('.hero'); t = g.inner_text('main'); shot('home-new')
    ok('歡迎頁有今天的內容、強弱項、整體進度', all(x in t for x in ['第 1 週第 1 天', '今天的 10 分鐘', '強項和弱項', '整體進度', '再練 10 題', '第 4 週', '在建材行']), t)
    ok('歡迎頁不超出畫面', wide() == 390, wide())
    btn('車上聽').click(); g.wait_for_timeout(100); ok('還沒學過時，車上聽會說明', '先學一天' in g.inner_text('body'))
    g.locator('.next.go').click(); g.wait_for_timeout(200); ok('新使用者第一天沒有複習，直接學五十音', '複習' not in g.inner_text('.fsteps') and '五十音' in g.inner_text('.fsteps [aria-current]'), g.inner_text('.fsteps')); shot('today-kana')
    ok('流程裡不出現離開流程的按鈕', g.locator('.link.back').count() == 0)
    g.get_by_text('這個我會了，跳過').click(); g.wait_for_timeout(200); ok('下一步是單字卡', '1／6' in g.inner_text('main')); shot('today-word')
    for _ in range(5): btn('下一張').click()
    btn('練習一下').click(); g.wait_for_timeout(150)
    for i in range(6):
        g.locator('.kops button').first.click(); g.locator('.fb .main').click(); g.wait_for_timeout(40)
    g.get_by_text('繼續', exact=True).click(); g.wait_for_timeout(200)
    ok('單字排進複習', len(kot()['srs']) == 6, kot()['srs']); ok('最後一步是開口說', '用日文說出這句' in g.inner_text('main')); shot('today-talk')
    # 中途離開再回來
    btn('先停在這裡').click(); g.wait_for_timeout(200); ok('回首頁後顯示繼續', '繼續今天的 10 分鐘' in g.inner_text('main')); g.reload(); g.wait_for_selector('.hero'); g.locator('.next.go').click(); g.wait_for_timeout(200)
    if '複習' in g.inner_text('.fsteps [aria-current]'):
        while btn('看答案').count(): btn('看答案').click(); btn('記得').click(); g.wait_for_timeout(40)
        g.wait_for_timeout(200)
    ok('重新開啟後接著上次的步驟', '用日文說出這句' in g.inner_text('main'), g.inner_text('main')[:200])
    k = 0
    while btn('說完了，聽答案').count(): btn('說完了，聽答案').click(); (k == 0 and shot('today-talk2')); btn('很順' if k else '有點卡').click(); k += 1; g.wait_for_timeout(50)
    ok('當天完成', '第 1 週第 1 天完成' in g.inner_text('main') and '1-1' in main()['path']['done'], main()['path']); shot('today-done')
    ok('開口說記進強弱項', main()['skill']['talk'] == '0' + '1' * (k - 1), main()['skill'])
    btn('車上聽').click(); g.wait_for_timeout(400); ok('學完就能車上聽', '車上聽' in g.inner_text('main') and '每 4 分鐘一段' in g.inner_text('main'), g.inner_text('main')[:300]); shot('car'); go('home')
    btn('回首頁').click() if btn('回首頁').count() else None; go('home'); g.wait_for_timeout(200)
    t = g.inner_text('main'); ok('首頁改成今天完成', '今天的份完成了' in t and '先學第 1 週第 2 天' in t, t[:300])
    # 直接開每一天，確認都打得開而且跳得完
    for w in range(1, 5):
        for d in range(1, 7):
            go(f'today-{w}-{d}'); g.wait_for_timeout(80); m = 0
            while g.locator('.result').count() == 0 and m < 40:
                m += 1
                if g.get_by_text('這個我會了，跳過').count(): g.get_by_text('這個我會了，跳過').click()
                elif btn('看答案').count(): btn('看答案').click(); btn('記得').click()
                elif btn('說完了，聽答案').count(): btn('說完了，聽答案').click(); btn('很順').click()
                g.wait_for_timeout(25)
            if wide() != 390 or f'{w}-{d}' not in main()['path']['done']: ok(f'第 {w} 週第 {d} 天', False, [wide(), g.inner_text('main')[:200]])
    ok('24 天都能走完', len(main()['path']['done']) == 24, main()['path'])
    go('home'); t = g.inner_text('main'); ok('四週走完後改練開口說',  '練開口說' in t, t[:200])
    btn('車上聽').click(); g.wait_for_timeout(300); shot('car-full'); cnt = re.search(r'／\s*(\d+)', g.inner_text('main')); print('車上聽句數', cnt and cnt[1])
    m0 = main().get('settings', {}).get('listen', 'ja'); ok('車上聽不改變連續聽的設定', m0 == 'ja', m0)
    go('talk'); g.wait_for_timeout(200); ok('可單獨練開口說', '1／8' in g.inner_text('main'), g.inner_text('main')[:200])
    go('plan'); g.wait_for_timeout(200); shot('plan'); g.get_by_role('button', name='第 2 週第 3 天取消完成').click(); g.wait_for_timeout(200); ok('進度表可取消完成', '2-3' not in main()['path']['done']); ok('進度表不超出畫面', wide() == 390)
    # 強弱項與長期使用的樣子
    day = time.strftime('%Y-%m-%d', time.gmtime(time.time() + 8 * 3600)); old = {f'{w}-{d}': 1 for w in (1, 2) for d in range(1, 7)}
    g.goto('about:blank'); g.goto(URL + 'version.txt'); 
    g.evaluate(WRITE, ['eric-japanese-learning', 'state', {'path': {'done': old}, 'skill': {'kana': '1' * 45 + '0' * 5, 'word': '1' * 40 + '0' * 10, 'gram': '1' * 38 + '0' * 12, 'listen': '10' * 15, 'talk': '1101'}, 'days': {day: {'sec': 420, 'right': 12, 'total': 15, 'review': 3, 'lessons': 0}}}])
    g.goto(URL); g.wait_for_selector('.hero'); t = g.inner_text('.skills'); ok('強弱項判斷與建議', '最強的是五十音' in t.replace('\n', '') and '目前要加強聽力' in t.replace('\n', '') and '再練 6 題' in t, t); ok('主線接到第 3 週', '第 3 週第 1 天' in g.inner_text('.hero')); shot('home-mid')
    g.evaluate("document.documentElement.dataset.theme='dark'"); shot('home-dark')
    btn('練聽力').click(); g.wait_for_url('**/kotoba/**'); g.wait_for_timeout(500); ok('弱項按鈕打開聽力練習', '聽到的是哪張圖' in g.inner_text('main'), g.url)
    g.goto(URL + 'kotoba/index.html#review'); g.wait_for_timeout(500); ok('子站的複習是同一疊', btn('看答案').count() == 1 or '沒有要複習' in g.inner_text('main'), g.inner_text('main')[:200]); shot('k-review')
    for w in (320, 768, 1280):
        g.set_viewport_size({'width': w, 'height': 800}); g.goto(URL + '#home'); g.wait_for_timeout(300)
        for h in ('home', 'plan', 'today'): go(h); ok(f'{w}px {h} 不超出畫面', wide() <= w, wide()); shot(f'{h}-{w}')
    ok('沒有錯誤', not errs, errs[:5]); b.close()
print(f'{n - len(fails)}／{n} 通過', fails); sys.exit(bool(fails))
