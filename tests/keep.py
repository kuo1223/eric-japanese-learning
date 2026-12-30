"""從設定返回原本位置的測試。用法同 e2e.py：python tests/keep.py http://localhost:8123/ 截圖資料夾"""
import sys, re, os
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = re.search(r'MOCK = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'listen.py'), encoding='utf8').read(), re.S)[1]
bad = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: bad.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    K = URL + 'kotoba/index.html'; btn = lambda x: g.get_by_role('button', name=x, exact=True); go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(250)); y = lambda: g.evaluate('scrollY'); txt = lambda: g.inner_text('main')
    said = lambda: [x[0] for x in g.evaluate('L.splice(0)')]; wait = lambda c: g.wait_for_function('c=>L.length>=c', arg=c, timeout=30000)
    def visit(): g.locator('.bot').get_by_role('button', name='設定').click(); g.wait_for_timeout(250)
    def back(): btn('回到剛剛的畫面').click(); g.wait_for_timeout(300)
    def scroll(v): g.evaluate(f'scrollTo(0,{v})'); g.wait_for_timeout(100); return y()
    g.goto(URL + '#config'); g.wait_for_selector('#voice-sec'); ok('直接開設定時沒有返回按鈕', btn('回到剛剛的畫面').count() == 0)

    go('lesson-r1'); ok('換課從頂端開始', y() == 0); btn('聽力測驗').click(); g.locator('.mask').first.click(); at = scroll(500); masks = g.locator('.mask').count(); visit()
    ok('設定從頂端開始，只看得到設定', y() == 0 and g.locator('h1:visible').all_inner_texts() == ['設定'], [y(), g.locator('h1:visible').all_inner_texts()]); g.screenshot(path=f'{SHOT}/k-config.png')
    btn('特大').click(); btn('中').click(); scroll(1500); ok('捲到下面仍看得到返回按鈕', btn('回到剛剛的畫面').is_visible()); back()
    ok('課文回到原本捲動位置', at > 300 and abs(y() - at) < 3 and 'lesson-r1' in g.url, [at, y()]); ok('聽力測驗的狀態還在', g.locator('.mask').count() == masks > 0)
    scroll(300); go('config'); g.go_back(); g.wait_for_timeout(300); ok('用瀏覽器返回也一樣', abs(y() - 300) < 3, y())
    said(); btn('播放全文').click(); wait(3); btn('暫停').click(); old = said(); visit(); g.locator('#voice-sec').get_by_role('button', name='試聽').click(); g.wait_for_timeout(300); back(); ok('播放全文可從中間繼續', btn('繼續播放').count() == 1); said(); btn('繼續播放').click(); wait(2); s = said(); btn('暫停').click(); ok('從剛剛那一句接著播，不是第一句', len(old) >= 3 and s[0] == old[-1] != old[0], [old, s])

    go('quiz-daily'); g.wait_for_timeout(200)
    asked = txt(); visit(); back(); ok('練習題目不變', txt() == asked)

    btns = lambda: g.get_by_role('button', name=re.compile('^連續聽'))
    go('lesson-d1'); btns().first.click(); btn('下一個').click(); btn('下一個').click(); g.wait_for_timeout(200); ok('連續聽到第 3 個', '3／' in txt()); visit(); g.wait_for_timeout(600); said(); g.wait_for_timeout(1500); ok('進設定後暫停播放', said() == []); btn('中文→日文').click(); btn('試聽').click(); g.wait_for_timeout(300); back()
    ok('連續聽停在第 3 個', '3／' in txt() and btn('繼續').count() == 1, txt()[:80]); g.screenshot(path=f'{SHOT}/k-listen.png'); said(); btn('繼續').click(); wait(1); ok('可以接著播', len(said()) > 0 and '3／' in txt()); btn('結束').click()

    go('today'); g.get_by_text('這個我會了，跳過').click(); btn('下一張').click(); btn('下一張').click(); g.wait_for_timeout(200); t = txt(); visit(); back(); ok('今天的 10 分鐘停在同一步、同一張', txt() == t and '3／6' in t, [t[:80], txt()[:80]])
    go('course-n4'); at = scroll(400); visit(); back(); ok('課程列表位置不變', abs(y() - at) < 3 and at > 0, [at, y()])
    visit(); g.get_by_role('group', name='目前程度').get_by_role('button').first.click(); lv = g.get_by_role('group', name='目前程度').locator('[aria-pressed=true]').inner_text(); back(); ok('改了程度就看新程度', g.get_by_role('group', name='選擇程度').locator('[aria-pressed=true]').inner_text() == lv)
    go('lesson-r1'); at = scroll(400); visit(); g.reload(); g.wait_for_selector('#voice-sec'); back(); ok('在設定更新重新載入後仍能回去', 'lesson-r1' in g.url and abs(y() - at) < 3, [g.url, at, y()])
    visit(); g.locator('.bot').get_by_role('button', name='首頁').click(); g.wait_for_timeout(250); ok('從設定去別頁照常從頂端開始', y() == 0 and g.locator('.hero').count() == 1)

    g.goto(K + '#theme-num'); g.wait_for_selector('.wc'); btns().first.click(); btn('下一個').click(); g.wait_for_timeout(200); visit(); ok('子站設定有返回按鈕', btn('回到剛剛的畫面').count() == 1); back(); ok('子站連續聽停在第 2 個', '2／' in txt(), txt()[:80]); btn('結束').click()
    at = scroll(350); visit(); back(); ok('子站單字頁位置不變', abs(y() - at) < 3 and at > 0, [at, y()])
    go('learn-num-5'); said(); visit(); g.wait_for_timeout(800); said(); back(); g.wait_for_timeout(800); ok('單字卡停在同一張，不會重唸', '6／' in txt() and said() == [])
    go('gq-g1'); btns_ = g.locator('.ops button').first; btns_.click(); btn('下一題').click(); g.wait_for_timeout(200); t = txt(); visit(); back(); ok('文法練習停在同一題', txt() == t and '2／5' in t)
    go('k-h1'); g.wait_for_timeout(200); g.locator('.knr button').nth(3).click(); g.wait_for_timeout(200); t = txt(); visit(); back(); ok('五十音停在同一個字', txt() == t)
    ok('沒有程式錯誤', not errs, errs[:4])
print(f'\n{n - len(bad)}/{n} 通過'); sys.exit(bool(bad))
