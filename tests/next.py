"""作答後停 3 秒自動下一題、結果頁列出錯題。用法同 e2e.py"""
import sys, re, os, time
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]; os.makedirs(SHOT, exist_ok=True)
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'kotoba.py'), encoding='utf8').read(), re.S)[1]
fails = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page(); g.set_default_timeout(9000); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
    def go(u): g.goto('about:blank'); g.goto(URL + u); g.wait_for_selector('.ask,.gintro,.trun')
    shot = lambda f: g.screenshot(path=f'{SHOT}/{f}.png', full_page=True)
    def answer():
        if g.locator('.tiles2').count(): g.locator('.tiles2 button').first.click(); g.get_by_role('button', name='拼好了').click()
        elif g.locator('.slot').count():
            while g.locator('.slot+.row button').count(): g.locator('.slot+.row button').first.click()
            g.locator('button', has_text=re.compile('確認答案|排好了')).click()
        elif g.locator('.kops,.ops,.gops').count(): g.locator('.kops button,.ops button,.gops button').first.click()
        elif g.locator('#kana-in').count(): g.fill('#kana-in', 'zzz'); g.get_by_role('button', name='確認').click()
        else: g.keyboard.type('ka'); g.keyboard.press('Enter')
        g.wait_for_selector('.fb')
    for name, u in [('基礎單字', 'kotoba/#quiz-num'), ('日文日和', '#quiz-lesson-w3'), ('基礎文法', 'kotoba/#gq-g1'), ('五十音', 'kotoba/#kq-h1'), ('日打', 'kotoba/#yq-x')]:
        go(u); answer(); t = time.time()
        if name == '基礎單字': g.wait_for_timeout(300); shot('count')
        g.wait_for_selector('.fb', state='detached'); d = time.time() - t; ok(f'{name}：約 3 秒後自動下一題', 2.5 < d < 4.6 and '2／' in g.inner_text('main'), d); ok(f'{name}：新題目在畫面最上面', g.evaluate('scrollY') == 0)
        wrong = 0
        if name != '日打':
            g.evaluate('window.DUR=5')
            while True:
                if g.locator('.result').count(): break
                answer(); g.locator('.fb .main').click(); g.wait_for_timeout(30)
            num = re.findall(r'\d+', g.inner_text('.result .num')); wrong = int(num[1]) - int(num[0]); ok(f'{name}：答錯的都列出來', g.locator('.wrongs li').count() == wrong, [num, g.locator('.wrongs li').count()])
            if name in ('基礎單字', '日文日和'): shot('end-' + ('k' if name == '基礎單字' else 'm'))
            if wrong: g.evaluate('L.length=0'); g.locator('.wrongs .ic').first.click(); g.wait_for_timeout(200); ok(f'{name}：錯題可以重聽', g.evaluate('L.length') == 1); ok(f'{name}：錯題不超出畫面', g.evaluate('document.documentElement.scrollWidth') <= 390)
    # 發音比 3 秒長就等它唸完；去設定再回來，題目還在
    go('kotoba/#quiz-num'); g.evaluate('window.DUR=4500'); answer(); g.wait_for_timeout(3600); ok('發音還沒唸完，先不跳', g.locator('.fb').count() == 1); g.wait_for_selector('.fb', state='detached'); ok('唸完就跳', '2／' in g.inner_text('main'))
    g.evaluate('window.DUR=40'); answer(); g.evaluate("location.hash='config'"); g.wait_for_timeout(4000); g.get_by_role('button', name='回到剛剛的畫面').click(); g.wait_for_timeout(100); ok('在設定頁時不會自己跳題', g.locator('.fb').count() == 1 and '2／' in g.inner_text('main'))
    # 闖關
    go('#game-1'); g.get_by_role('button', name='出發', exact=True).click(); g.wait_for_selector('.kops'); q = g.locator('.kops'); a = q.get_attribute('data-a'); q.locator(f'button:not([data-k="{a}"])').first.click(); g.wait_for_selector('.fb'); t = time.time(); g.wait_for_selector('.fb', state='detached'); d = time.time() - t; ok('闖關：約 3 秒後自動繼續', 2.5 < d < 4.6, d)
    ok('沒有錯誤訊息', not errs, errs[:3]); b.close()
print(f'\n{n - len(fails)}／{n} 通過', fails or ''); sys.exit(bool(fails))
