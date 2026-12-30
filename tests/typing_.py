"""日打學習測試。用法同 e2e.py"""
import sys, re, json
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = open('tests/kotoba.py').read().split('MOCK = """')[1].split('"""')[0]
RD = open('tests/kotoba.py').read().split('RD = """')[1].split('"""')[0]
fails = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: fails.append(name)
W = {}; cur = ''
for l in open('src/kotoba/typing.txt'):
    l = l.strip()
    if l[:2] == '# ': cur = l[2:].split('|')[0]
    elif l and l[:2] not in ('//', '* ', '! '): p = l.split('|'); W.setdefault(cur, {})[p[1]] = p
ZH = {p[2]: p[0] for u in W.values() for p in u.values()}
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def ctx(**k):
        cx = b.new_context(**k); cx.add_init_script(MOCK); g = cx.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); g.goto(URL + 'kotoba/index.html#type'); g.wait_for_selector('h1'); return g
    # 手機：只用畫面鍵盤
    g = ctx(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    go = lambda h, g=g: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(150)); shot = lambda f, g=g, full=False: g.screenshot(path=f'{SHOT}/y-{f}.png', full_page=full); db = lambda g=g: g.evaluate(RD, 'kotoba-shogakko').get('all', {})
    ok('首頁 8 個單元', g.locator('.les').count() == 8 and '從這裡開始' in g.inner_text('.next')); shot('home', full=True); bad = []
    for u in ['1', '2', '3', '4', '5', '6', '7', 'x']:
        go('y-' + u); shot('u' + u, full=True)
        if g.evaluate('document.documentElement.scrollWidth') > 390: bad.append(u)
    go('type-map'); shot('map', full=True); g.locator('.tcs button', has_text='kyo').first.click(); g.wait_for_timeout(700); ok('對照表標出按鍵順序', [x for x in g.locator('.tkb .step i').all_inner_texts()] == ['2', '3', '1'], g.locator('.tkb .step i').all_inner_texts()); shot('map2')
    if g.evaluate('document.documentElement.scrollWidth') > 390: bad.append('map')
    g.locator('.tkb button', has_text='K').first.click(); ok('從鍵盤反查', 'きゃ' in g.inner_text('.tlist') and 'kya' in g.inner_text('.tlist')); shot('key', full=True); ok('沒有橫向捲動', not bad, bad)
    key = lambda c: g.get_by_role('button', name='減號鍵' if c == '-' else c.upper(), exact=True).last.click()
    go('y-4'); go('yp-4'); shot('guide'); seen = set()
    for i in range(14):
        seen.add(g.inner_text('.ask'))
        if g.inner_text('.ask') == '聽音打字' and 'listen' not in seen: seen.add('listen'); shot('listen')
        if g.locator('.tguide').count() == 0: g.get_by_role('button', name='看提示').click()
        for _ in range(40):
            if g.locator('.fb').count(): break
            g.locator('.tkb .lit').click()
        if i == 0: shot('ok')
        g.locator('.fb .main').click(); g.wait_for_timeout(20)
    ok('照著亮起的鍵按，14 題都能完成', '練習完成' in g.inner_text('.result') and {'跟著提示打', '看字打', '聽音打字'} <= seen); ok('練習不計入測驗紀錄', not db().get('type'))
    # 電腦：實體鍵盤
    g = ctx(viewport={'width': 1280, 'height': 860}); go('y-4', g); shot('desk', g); ok('左側選單位置與單元', g.locator('.side .mh a').all_inner_texts()[1:3] == ['學五十音', '日打學習'] and '鍵盤對照表' in g.inner_text('.side') and '小的' not in g.inner_text('.side'))
    KE = {}
    def keysof(k):
        return KE[k]
    import subprocess
    KE.update(json.loads(subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '-e', "import('./src/kotoba/ime.ts').then(m=>console.log(JSON.stringify(Object.fromEntries(JSON.parse(process.argv[1]).map(k=>[k,m.keys(k)])))))", json.dumps(list(ZH.values()))], capture_output=True, text=True).stdout))
    word = lambda: ZH[g.locator('.tq .muted').inner_text().split('　', 1)[-1]]
    bad = []
    for u in ['1', '2', '3', '4', '5', '6', '7', 'x']:
        go('yq-' + u, g)
        for i in range(10):
            zh = g.locator('.tq .muted').inner_text(); k = next((p[0] for p in W[u].values() if zh.endswith(p[2])), None)
            if g.locator('.tkb .lit').count() or g.locator('.tguide').count(): bad.append((u, '測驗露出提示'))
            g.keyboard.type(KE[k]); g.keyboard.press('Enter'); g.wait_for_timeout(10)
            if '答對了' not in g.inner_text('.fb'): bad.append((u, k, g.inner_text('.fb')))
            g.keyboard.press('Enter'); g.wait_for_timeout(10)
        if '全部答對' not in g.inner_text('.result'): bad.append((u, g.inner_text('.result')))
    ok('8 個單元測驗，實體鍵盤全數答對', not bad, bad[:4]); ok('完成紀錄', len(db(g)['tdone']) == 8); go('type', g); shot('desk-home', g)
    # 錯誤說明、不熟、對照表
    go('yq-x', g); g.keyboard.type('zu'); g.keyboard.press('Enter'); g.wait_for_timeout(30); shot('bad', g); ok('打錯顯示按鍵與結果', 'zu' in g.inner_text('.fb.no') and 'ず' in g.inner_text('.fb.no')); g.keyboard.press('Enter'); go('type', g); ok('打錯的可單獨練', '（1）' in g.inner_text('.duo'))
    go('yp-1', g); g.keyboard.press('q'); g.wait_for_timeout(30); ok('練習時立刻說明', g.locator('.terr[role=alert]').count() == 1 and g.locator('.wide2.lit').count() == 1, g.inner_text('.trun')); shot('wrong', g); t0 = g.inner_text('.tw')
    g.locator('.trun').get_by_role('button', name='對照表').click(); g.wait_for_timeout(100); shot('sheet', g); g.keyboard.type('a'); g.keyboard.press('Escape'); g.wait_for_timeout(50); ok('看完對照表停在同一題', g.inner_text('.tw') == t0 and g.inner_text('.tin') == 'q')
    g.keyboard.press('Backspace'); ok('刪除鍵', g.inner_text('.tin') == ''); g.evaluate("dispatchEvent(new KeyboardEvent('keydown',{key:'ㄇ',code:'KeyA'}))"); g.wait_for_timeout(20); ok('中文輸入法開著也能打', g.inner_text('.tin') == 'あ' or g.locator('.fb').count() == 1, g.inner_text('.tin'))
    go('config', g); g.keyboard.type('k'); go('yp-1', g)
    go('config', g); d = db(g); g.evaluate("window.F=null;const o=URL.createObjectURL;URL.createObjectURL=f=>{f.text().then(t=>window.F=t);return o(f)};0"); g.get_by_role('button', name='匯出 JSON 備份').click(); g.wait_for_timeout(200); f = g.evaluate('F'); g.fill('#k-paste', f); g.get_by_role('button', name='讀取貼上的內容').click(); g.get_by_role('button', name='還原並取代').click(); g.wait_for_timeout(100); ok('備份還原保留日打進度', db(g)['tdone'] == d['tdone'] and db(g)['type'] == d['type'])
    ok('沒有錯誤訊息', not errs, errs[:3]); b.close()
print(f'{n - len(fails)}／{n} 通過', fails); sys.exit(bool(fails))
