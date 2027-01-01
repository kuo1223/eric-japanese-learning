"""端對端測試。先建置並以 http 伺服器提供 dist，語音引擎以模擬物件取代。
用法：python tests/e2e.py http://localhost:8123/eric-japanese-learning/ 截圖資料夾"""
import sys, json, re
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
MOCK = """window.L=[];window.NOVOICE=false;(()=>{let q=0,cur;const s=speechSynthesis;
s.getVoices=()=>[{name:'Kyoko',lang:'ja-JP',voiceURI:'kyoko'},{name:'Otoya',lang:'ja-JP',voiceURI:'otoya'}];
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
window.W=0;s.speak=u=>{const hush=u.volume<.1;if(hush)W++;else L.push([u.text,u.rate,u.voice&&u.voice.name]);if(NOVOICE){setTimeout(()=>u.onerror&&u.onerror({error:'synthesis-failed'}),5);return}const me=++q;cur=u;setTimeout(()=>{if(me!==q)return;u.onstart&&u.onstart();u.onboundary&&u.onboundary({charIndex:0})},hush?0:5);setTimeout(()=>{if(me===q)u.onend&&u.onend()},hush?1:window.DUR||40)};
s.cancel=()=>{q++;const u=cur;cur=null;if(u&&u.onerror)setTimeout(()=>u.onerror({error:'canceled'}),1)};
Object.defineProperty(s,'speaking',{get:()=>!!cur});})()"""
fails = []; n = 0
def ok(name, c, info=''):
    global n; n += 1; print(('通過 ' if c else '失敗 ') + name, '' if c else info)
    if not c: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch()
    cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(150))
    st = lambda: json.loads(g.evaluate("""()=>new Promise(r=>{const o=indexedDB.open('eric-japanese-learning');o.onsuccess=()=>{const t=o.result.transaction('state').objectStore('state'),x={},k=t.getAllKeys(),v=t.getAll();v.onsuccess=()=>{k.result.forEach((a,i)=>x[a]=v.result[i]);o.result.close();r(JSON.stringify(x))}}})"""))
    said = lambda: g.evaluate('L.splice(0).map(x=>x[0])')
    shot = lambda f, full=False: g.screenshot(path=f'{SHOT}/{f}.png', full_page=full)
    g.goto(URL); g.wait_for_selector('.hero'); shot('home')
    # 閱讀與點字
    go('lesson-d1'); g.wait_for_selector('.sen'); shot('reader')
    g.locator('.sen').first.locator('.tk', has_text='壁').evaluate("e => e.scrollIntoView({ block: 'center' })"); g.locator('.sen').first.locator('.tk', has_text='壁').click(); g.wait_for_timeout(60); ok('點單字直接發音', said() == ['かべ']); t = g.inner_text('.pop'); ok('小視窗預設有日文、假名、羅馬字、播放、關閉、詳細，沒有中文', all(x in t for x in ['壁', 'かべ', 'kabe', '中譯', '詳細']) and '牆壁' not in t and g.locator('.pop .ic').count() == 2, t)
    w = g.locator('.tk.sel').bounding_box(); q = g.locator('.pop').bounding_box(); ok('小視窗在單字正下方且不超出畫面', 0 <= q['y'] - w['y'] - w['height'] < 20 and q['x'] >= 0 and q['x'] + q['width'] <= 390, [w, q]); shot('pop'); g.locator('.pop').get_by_role('button', name='中譯').click(); ok('小視窗按中譯才展開', '牆壁' in g.inner_text('.pop')); shot('pop-zh')
    g.get_by_role('button', name='關閉', exact=True).click(); ok('小視窗可關閉', g.locator('.pop').count() == 0)
    ok('中譯預設關閉', g.locator('.zh').count() == 0); g.locator('.sen .zhb').nth(1).click(); ok('逐句中譯只展開指定句子', g.locator('.zh').count() == 1 and g.locator('.sen').nth(1).locator('.zh').inner_text() == '是什麼樣的木頭？'); g.locator('.sen .zhb').nth(1).click()
    g.locator('.sen').first.locator('.tk', has_text='壁').click(); g.get_by_role('button', name='詳細').click(); t = g.inner_text('.sheet')
    ok('點「壁」顯示讀音、中文、詞性、例句', all(x in t for x in ['かべ', '牆壁', '名詞', '例句', '收藏']), t); shot('word')
    g.locator('.kj').first.click(); ok('漢字可看字義與詞中讀音', '在這個詞裡唸「かべ」' in g.inner_text('.sheet'))
    g.locator('.sheet .main').click(); g.wait_for_timeout(60); ok('單字播放', said()[-1:] == ['かべ'])
    g.get_by_role('button', name='收藏', exact=True).click(); g.get_by_role('button', name='加入複習').click(); g.wait_for_timeout(100)
    s = st(); ok('收藏與複習寫入 IndexedDB', '壁' in s['fav'] and 'w:壁' in s['srs'])
    g.get_by_role('button', name='關閉解說').click(); g.locator('.sen').first.locator('.tk', has_text='仕').click(); g.locator('.pop').get_by_role('button', name='中譯').click(); t = g.inner_text('.pop'); ok('點「仕上げ」', 'しあげ' in t and '飾面、收尾、完成' in t); g.keyboard.press('Escape'); ok('Esc 關閉解說', g.locator('.pop').count() == 0)
    g.locator('.tk', has_text='使').first.click(); g.get_by_role('button', name='詳細').click(); t = g.inner_text('.sheet'); ok('變化形顯示原形與動詞變化', '使う' in g.eval_on_selector('.sheet', "e=>{const c=e.cloneNode(true);c.querySelectorAll('rt').forEach(x=>x.remove());return c.textContent}") and 'て形' in t); r = g.locator('.sheet .forms tr'); said(); r.filter(has_text='ます形・禮貌').locator('.ic').click(); g.wait_for_timeout(60); a = said(); r.filter(has_text='て形').first.locator('.ic').click(); g.wait_for_timeout(60); a += said(); ok('每個變化都能單獨播放', a == ['つかいます', 'つかって'] and r.locator('.ic').count() == r.count(), a); r.nth(2).scroll_into_view_if_needed(); shot('verb'); g.keyboard.press('Escape')
    # 播放
    said(); g.get_by_role('button', name='播放全文').click(); g.wait_for_timeout(700); a = said(); ok('全文播放依序 5 句', len(a) == 5, a)
    g.get_by_role('button', name=re.compile('播放：')).nth(1).click(); g.wait_for_timeout(100); a = said(); ok('逐句播放', a == ['どんな木ですか。'], a)
    g.get_by_role('button', name='逐字', exact=True).click(); g.get_by_role('button', name='下一句').click(); g.wait_for_timeout(900); a = said(); ok('逐字播放逐詞唸', len(a) > 4 and a[0] == 'オーク', a)
    g.get_by_role('button', name='逐字', exact=True).click()
    g.get_by_role('button', name='單句循環').click(); g.wait_for_timeout(4500); a = said(); ok('單句循環重複同一句', len(a) >= 2 and len(set(a)) == 1, a); g.get_by_role('button', name='單句循環').click(); g.wait_for_timeout(700); said(); g.wait_for_timeout(3500); ok('關閉循環後停止', said() == [])
    g.get_by_role('button', name='跟讀停頓').click(); g.get_by_role('button', name=re.compile('^(播放全文|繼續播放)$')).click(); g.wait_for_timeout(300); ok('跟讀停頓提示', '換你跟著唸' in g.inner_text('.bar')); g.get_by_role('button', name='暫停', exact=True).click(); g.get_by_role('button', name='跟讀停頓').click()
    g.get_by_role('button', name=re.compile('播放速度')).click(); g.evaluate('L.length=0'); g.get_by_role('button', name=re.compile('播放：')).first.click(); g.wait_for_timeout(100); ok('切換倍速生效', g.evaluate('L[0][1]') == 0.5, g.evaluate('L'))
    ok('優先日文聲線', g.evaluate('L[0][2]') == 'Kyoko')
    g.evaluate('NOVOICE=true'); g.get_by_role('button', name=re.compile('播放：')).first.click(); g.wait_for_timeout(100); ok('播放失敗有一則提示，含重試與語音設定', g.locator('.vnote').count() == 1 and all(x in g.inner_text('.vnote') for x in ['沒有播出聲音', '重試', '語音設定'])); shot('notice')
    y0 = g.locator('.sen').first.bounding_box()['y']
    g.get_by_role('button', name='收起提示').click(); ok('提示可縮成圖示', g.locator('.vnote').count() == 0 and g.locator('.vmin').count() == 1)
    for w in ['オーク', '床', '木']:
        g.keyboard.press('Escape'); g.locator('.tk', has_text=w).first.click(); g.wait_for_timeout(60)
    ok('連續點字失敗不再重複彈出', g.locator('.vnote').count() == 0 and g.locator('.vmin').count() == 1 and g.locator('.err').count() == 0); g.keyboard.press('Escape')
    g.locator('.vmin').click(); g.evaluate('NOVOICE=false'); g.get_by_role('button', name='重試').click(); g.wait_for_timeout(80); ok('重試成功後提示消失', g.locator('.vnote,.vmin').count() == 0)
    g.evaluate('NOVOICE=true'); g.locator('.sen .ic').first.click(); g.wait_for_timeout(60); g.get_by_role('button', name='語音設定').click(); g.wait_for_timeout(200); ok('可前往語音設定', '#config' in g.url and g.locator('#voice-sec').bounding_box()['y'] < 300); g.evaluate('NOVOICE=false'); g.get_by_role('button', name='試聽').click(); g.wait_for_timeout(60); go('lesson-d1')
    # 模式
    tg = lambda n: g.locator('.opts').first.get_by_role('button', name=n, exact=True).click()
    ok('假名預設開啟', g.locator('.sen rt').count() > 0); tg('假名'); ok('假名可關閉', g.locator('.sen rt').count() == 0); tg('假名')
    tg('羅馬字'); ok('羅馬字可開啟', g.locator('.tk small').count() > 0); tg('羅馬字'); tg('中譯'); g.wait_for_timeout(100); ok('全頁中譯可開啟', g.locator('.zh').count() == 5, g.locator('.zh').count()); tg('中譯')
    # 每個位置的小視窗都要完整可見
    out = []
    for i in range(g.locator('.sen .tk').count()):
        g.keyboard.press('Escape'); e = g.locator('.sen .tk').nth(i); e.scroll_into_view_if_needed(); e.click(); g.locator('.pop').get_by_role('button', name='中譯').click(); g.wait_for_timeout(20); q = g.locator('.pop').bounding_box()
        if q['x'] < 0 or q['x'] + q['width'] > 390 or q['y'] < 0 or q['y'] + q['height'] > 844: out.append((i, q))
    ok('所有單字的小視窗都在畫面內', not out, out); g.keyboard.press('Escape')
    # 下方固定視窗
    go('config'); g.get_by_role('button', name='下方固定視窗').click(); go('lesson-d1'); g.locator('.tk', has_text='壁').first.click(); g.wait_for_timeout(60); t = g.inner_text('.dock'); ok('固定視窗預設無中文', 'kabe' in t and '牆壁' not in t and g.locator('.pop').count() == 0, t); shot('dock')
    g.locator('.dock').get_by_role('button', name='中譯').click(); ok('固定視窗按中譯才顯示', '牆壁' in g.inner_text('.dock'))
    g.evaluate('NOVOICE=true'); g.locator('.tk', has_text='オーク').first.click(); g.wait_for_timeout(60); g.locator('.dock').get_by_role('button', name='中譯').click(); ok('沒有語音時「オーク」仍顯示橡木', '橡木' in g.inner_text('.dock'), g.inner_text('.dock')); shot('dock-oak'); g.evaluate('NOVOICE=false')
    bad = []; seen = set()
    for l in ['w%d' % i for i in range(1, 11)] + ['t%d' % i for i in range(1, 11)] + ['d%d' % i for i in range(1, 11)] + ['r%d' % i for i in range(1, 21)]:
        go('lesson-' + l)
        for x in g.evaluate('''async()=>{const o=[];for(const e of document.querySelectorAll('.sen .tk')){e.click();await new Promise(r=>setTimeout(r,0));const b=[...document.querySelectorAll('.dock button')].find(b=>b.textContent==='中譯');b.click();await new Promise(r=>setTimeout(r,0));const p=document.querySelector('.dock .gl'),d=document.querySelector('.dock').getBoundingClientRect(),q=p.getBoundingClientRect(),h=document.querySelector('.dock .hd');o.push([document.querySelector('.dock b').textContent,p.textContent,p.scrollHeight<=p.clientHeight+1&&q.top>=d.top&&q.bottom<=d.bottom&&q.height>10,h.scrollWidth<=h.clientWidth+1])}return o}'''):
            seen.add(x[0])
            if not x[1] or not x[2]: bad.append(x)
            elif not x[3]: bad.append(x)
    ok(f'固定視窗：{len(seen)} 種詞形的中譯都完整顯示', not bad and len(seen) > 400, bad[:8]); go('config'); g.get_by_role('button', name='單字旁小視窗').click(); go('lesson-d1')
    g.get_by_role('button', name='聽力測驗').click(); ok('聽力遮蔽文字', g.locator('.mask').count() == 5); g.locator('.mask').first.click(); ok('點擊揭示', g.locator('.mask').count() == 4)
    miss = []
    for h in ['home', 'course', 'lesson-r1', 'practice', 'quiz-daily', 'review', 'words', 'config']:
        go(h)
        if g.locator('.copy').count() != 1: miss.append(h)
    ok('每頁都有版權聲明', not miss, miss)
    # 所有課程可開啟、所有詞可點
    ids = g.evaluate("fetch('.').then(()=>0)") or None
    bad = []
    for l in [f'{c}{i}' for c, k in [('w', 10), ('p', 20), ('t', 10), ('d', 10), ('r', 20), ('hira', 5), ('kata', 5)] for i in range(1, k + 1)]:
        go('lesson-' + l)
        if not g.get_by_role('button', name=re.compile('完成這一課|再次完成')).count(): bad.append(l)
        un = g.evaluate("[...document.querySelectorAll('.sen .pn')].map(e=>e.textContent).filter(x=>!/^[。、]+$/.test(x))")
        if un: bad.append((l, un))
        if g.evaluate('document.documentElement.scrollWidth') > 390: bad.append((l, '橫向捲動'))
    ok('80 課全部可開啟，所有詞可點，無橫向捲動', not bad, bad)
    # 單字課完成 → 複習
    go('lesson-w1'); shot('wordlesson', True); g.get_by_role('button', name='完成這一課').click(); g.wait_for_timeout(100); s = st(); ok('完成課程後加入複習', 'w1' in s['done'] and 'w:私' in s['srs'])
    go('lesson-hira1'); shot('kana'); go('course'); shot('course')
    g.get_by_role('button', name=re.compile('加入學習順序')).nth(2).click(); g.get_by_role('button', name=re.compile('加入學習順序')).nth(4).click(); g.wait_for_timeout(100); a = st()['plan']; g.get_by_role('button', name='調整順序').click(); g.get_by_role('button', name=re.compile('下移')).first.click(); g.wait_for_timeout(100); ok('自訂學習順序可調整', st()['plan'] == a[::-1], [a, st()['plan']])
    # 練習：每題型答完
    def answer(right=True):
        q = g.inner_text('.ask')
        if g.locator('.ops').count(): g.locator('.ops button').first.click()
        elif g.locator('.slot').count():
            while g.locator('.slot+.row button').count(): g.locator('.slot+.row button').first.click()
            g.get_by_role('button', name='確認答案').click()
        else: g.fill('#kana-in', 'zzz'); g.get_by_role('button', name='確認').click()
        g.wait_for_selector('.fb')
    leak = []
    for k in ['listen', 'particle', 'scene', 'input', 'kana', 'order', 'daily', 'lesson-w3', 'lesson-t1', 'lesson-r1', 'lesson-hira5']:
        go('quiz-' + k); g.wait_for_timeout(100); m = 0; first = True
        while g.locator('.ask').count() and m < 20:
            a, t = g.inner_text('.ask'), g.locator('.ops button').all_inner_texts()
            if a == '聽到的是哪一個？' and (len({re.sub('[一-龥々]+', '＊', x) for x in t}) != 1 or not re.search('[一-龥]', t[0])) or a == '這個詞是什麼意思？' and re.search('[一-龥]', g.inner_text('.q')): leak.append((k, t))
            answer()
            if first: shot('quiz-' + k); first = False
            if '看結果' in g.inner_text('.fb'): g.locator('.fb .main').click(); break
            g.locator('.fb .main').click(); m += 1
        ok('題型可完成：' + k, g.locator('.result').count() == 1)
    ok('選項不露出答案', not leak, leak[:3]); s = st(); w0 = len(s['wrong']); ok('答錯進入錯題與複習', w0 > 5 and any(v['wrong'] > 0 for v in s['srs'].values()), w0)
    # 正確答案路徑
    go('quiz-input'); g.wait_for_timeout(80); ja = g.inner_text('.q'); kana = {l.split('|')[0]: l for l in open('src/content/lexicon.txt')}
    mk = next(k for k in kana if re.sub(r'\{(.*?)\|.*?\}', r'\1', k.split('#')[0]) == ja) if False else None
    lex = {}
    for l in open('src/content/lexicon.txt'):
        m = re.match(r'((?:\{[^}]*\}|[^|{])+)\|', l)
        if m: lex.setdefault(re.sub(r'\{(.*?)\|(.*?)\}', r'\1', m[1]), re.sub(r'\{(.*?)\|(.*?)\}', r'\2', m[1]))
    g.fill('#kana-in', lex[ja]); g.get_by_role('button', name='確認').click(); ok('正確讀音判對', '答對了' in g.inner_text('.fb'))
    go('quiz-wrong'); g.wait_for_selector('.ask'); ok('錯題重練可開始', True)
    # 複習卡
    go('review'); g.get_by_role('button', name='看答案').click(); shot('review'); g.get_by_role('button', name='記得', exact=True).click(); g.wait_for_timeout(100); ok('複習卡推進', any(v['box'] == 1 for v in st()['srs'].values()))
    # 自訂教材
    go('words'); shot('words'); g.fill('#find', '牆'); ok('單字搜尋（中文）', '壁' in g.inner_text('.list')); g.locator('.les .grow').first.click(); ok('單字庫點字開小視窗', 'kabe' in g.inner_text('.pop')); shot('words-pop'); g.keyboard.press('Escape'); g.fill('#find', 'kabe'); ok('單字搜尋（羅馬字）', '壁' in g.inner_text('.list'))
    g.fill('#find', 'Kyoto'); ok('單字搜尋（省略長音）', '京' in g.locator('.list .t').first.inner_text()); g.fill('#find', 'tabemasu'); ok('單字搜尋（ます形）', '食' in g.locator('.list .t').first.inner_text())
    g.fill('#find', ''); cnt = lambda: int(g.locator('p.muted.grow').inner_text().split()[0]); total = cnt(); g.locator('.gpick').click(); shot('words-groups', True); g.locator('.gbox button', has_text='建材工法').click(); a = cnt(); ok('分類會篩選並收起', 0 < a < total and g.locator('.gbox').count() == 0 and '建材工法' in g.inner_text('.gpick')); g.wait_for_timeout(100); ok('選完分類回到最上面', g.evaluate('scrollY') == 0); shot('words-cat')
    g.fill('#find', 'kabe'); ok('分類內搜尋', '壁' in g.locator('.list .t').first.inner_text()); g.locator('.gpick').click(); g.locator('.gbox button', has_text='房屋空間').click(); ok('同一個字可在多個分類', '壁' in g.locator('.list .t').first.inner_text())
    g.fill('#find', 'densha'); ok('分類內找不到時提示', '沒有符合' in g.inner_text('main')); g.get_by_role('button', name='看全部').click(); ok('可改看全部分類', '電' in g.locator('.list .t').first.inner_text() and '全部' in g.inner_text('.gpick')); g.fill('#find', '')
    g.locator('.gpick').click(); g.locator('.gbox button', has_text='人物稱呼').click(); c = cnt(); P = g.get_by_role('button', name='連續播放'); ok('預設全選整個分類', P.inner_text().split()[-2:] == [str(c), '個'] and g.get_by_role('button', name='全選', exact=True).get_attribute('aria-pressed') == 'true', P.inner_text()); shot('words-play')
    said(); P.click(); g.wait_for_selector('.lis'); g.wait_for_timeout(900); t = g.inner_text('.lis'); ok('整個分類一次播完不分段', f'1／{c}' in t and '人物稱呼' in t and 'わたし' in said()[:1], t); g.get_by_role('button', name='結束', exact=True).click(); ok('結束後回到同一個分類', '人物稱呼' in g.inner_text('.gpick') and cnt() == c)
    g.get_by_role('button', name='自選', exact=True).click(); ok('自選一開始沒有勾選', P.is_disabled()); g.get_by_role('checkbox').nth(2).click(); g.get_by_role('checkbox').nth(0).click(); ok('勾選不會開小視窗', g.locator('.pop').count() == 0 and '2 個' in P.inner_text()); g.fill('#find', 'sensei'); g.get_by_role('checkbox').first.click(); g.fill('#find', ''); ok('搜尋時保留勾選', '3 個' in P.inner_text()); shot('words-pick')
    P.click(); g.wait_for_selector('.lis'); w = []
    for i in range(3): w.append(re.sub(r'\s', '', g.locator('.lja').evaluate("e=>{const c=e.cloneNode(true);c.querySelectorAll('rt').forEach(x=>x.remove());return c.textContent}"))); i < 2 and g.get_by_role('button', name='下一個', exact=True).click()
    ok('只播勾選的字，照清單順序', w == ['私', '友達', '先生'] and '3／3' in g.inner_text('.lis'), w); g.get_by_role('button', name='結束', exact=True).click(); ok('結束後勾選還在', '3 個' in P.inner_text()); g.get_by_role('button', name='清除').click(); ok('可以清除勾選', P.is_disabled()); g.get_by_role('button', name='全選', exact=True).click(); said()
    g.get_by_role('button', name='我的教材').click(); g.fill('#c-ja', '巾木'); g.fill('#c-kana', 'はばき'); g.fill('#c-zh', '踢腳板'); g.get_by_role('button', name='室內設計', exact=True).click(); g.get_by_role('button', name='新增', exact=True).click()
    g.get_by_role('button', name='例句', exact=True).click(); g.fill('#c-ja', '白い巾木を使います。'); g.fill('#c-zh', '使用白色踢腳板。'); g.get_by_role('button', name='新增', exact=True).click(); g.wait_for_timeout(100); shot('mine', True)
    g.locator('.mine .tk', has_text='巾木').click(); ok('自訂例句可點字，且認得自訂單字', 'habaki' in g.inner_text('.pop')); g.keyboard.press('Escape')
    g.get_by_role('button', name='加入複習').first.click(); g.wait_for_timeout(100); ok('自訂教材加入複習', any(k.startswith('c:') for k in st()['srs']))
    g.get_by_role('button', name='刪除').first.click(); g.get_by_role('button', name='復原').click(); g.wait_for_timeout(100); ok('刪除可復原', len(st()['custom']) == 2)
    # 備份還原
    go('config'); lg = g.locator('#log-sec'); ok('開發歷程：最新階段展開，其他收合', lg.locator('details').count() >= 4 and lg.locator('details[open]').count() == 1 and lg.locator('details').first.get_attribute('open') is not None)
    ok('開發歷程第一筆就是目前版本', '版本 ' + lg.locator('.log b').first.inner_text()[1:] + '｜' in g.inner_text('body')); lg.locator('summary').last.click(); ok('可展開最早的紀錄', lg.get_by_text('V1.0.0').is_visible()); lg.locator('summary').last.click()
    go('config'); shot('config', True)
    S = lambda: json.loads(g.evaluate("localStorage.getItem('game24')||'{}'")); setS = lambda o: g.evaluate('o=>localStorage.setItem("game24",JSON.stringify(o))', o); setS({'1': 3, '2': 2})
    with g.expect_download() as d: g.get_by_role('button', name='匯出 JSON 備份').click()
    f = d.value.path(); before = st(); J = json.load(open(f)); ok('匯出備份檔', J['data']['custom'] == before['custom'])
    g.get_by_role('button', name='清除全部學習資料').click(); g.get_by_role('button', name='確定清除').click(); g.wait_for_timeout(200); ok('清除資料', st()['custom'] == [])
    g.fill('#paste', '{"app":"x"}'); g.get_by_role('button', name='讀取貼上的內容').click(); ok('拒絕錯誤備份', '不是本 App 的備份檔' in g.inner_text('main')); g.fill('#paste', '')
    setS({'1': 1}); g.set_input_files('#backup-file', {'name': 'b.json', 'mimeType': 'application/json', 'buffer': open(f, 'rb').read()}); g.get_by_role('button', name='還原並取代').click(); g.wait_for_timeout(300); a = st(); ok('還原後完全一致', all(a[k] == before[k] for k in ['custom', 'srs', 'fav', 'done', 'wrong', 'plan', 'settings']), '')
    ok('闖關星星一起還原', J['stars'] == {'1': 3, '2': 2} == S() and 'stars' not in st(), S()); g.get_by_role('button', name='復原').click(); g.wait_for_timeout(200); ok('復原還原時星星也回到原樣', S() == {'1': 1}, S())
    bad = json.loads(open(f).read()); bad['stars'] = {'1': 9}; g.fill('#paste', json.dumps(bad)); g.get_by_role('button', name='讀取貼上的內容').click(); ok('擋下損壞的星星', '備份內容不完整' in g.inner_text('main') and S() == {'1': 1})
    old = json.loads(open(f).read()); del old['stars']; old['data']['settings'] = {'goal': 15, 'theme': 'auto', 'size': 1, 'voice': '', 'rate': 1, 'romaji': False, 'mode': 'challenge', 'level': 'n5'}
    g.fill('#paste', json.dumps(old)); g.get_by_role('button', name='讀取貼上的內容').click(); g.get_by_role('button', name='還原並取代').click(); g.wait_for_timeout(300); x = st()['settings']; ok('舊版備份可還原並轉換設定', x['goal'] == 15 and x['ruby'] is False and x['zh'] is False and 'mode' not in x, x)
    ok('舊備份保留現有星星', S() == {'1': 1}, S())
    # 深色
    g.get_by_role('button', name='深色').click(); go('home'); shot('home-dark', True); go('config'); g.get_by_role('button', name='跟隨系統').click()
    # 關閉後保留、離線
    g.wait_for_timeout(500); g.close(); g = cx.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.goto(URL); g.wait_for_selector('.hero'); s = st(); ok('關閉網頁後進度保留', 'w1' in s['done'] and len(s['custom']) == 2)
    g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.wait_for_timeout(1500); cx.set_offline(True); g.reload(); g.wait_for_selector('.hero'); go('lesson-r20'); ok('離線重新載入並開啟課程', g.locator('.sen').count() == 5); go('lesson-d5'); ok('離線可開啟沒看過的課程', g.locator('.sen').count() == 5); cx.set_offline(False)
    m = g.evaluate("fetch('manifest.webmanifest').then(r=>r.json())"); ok('PWA 資訊清單', m['display'] == 'standalone' and len(m['icons']) == 3 and g.evaluate("Promise.all([...document.querySelectorAll('link[rel=icon],link[rel=apple-touch-icon]')].map(l=>l.href).concat(%s).map(u=>fetch(u).then(r=>r.ok&&r.headers.get('content-type')==='image/png'))).then(a=>a.every(Boolean))" % json.dumps([i['src'] for i in m['icons']])))
    ok('無程式錯誤', not errs, errs)
    # 桌面
    dx = b.new_context(viewport={'width': 1280, 'height': 800}); dx.add_init_script(MOCK); g = dx.new_page(); g.goto(URL + '#lesson-r12'); g.wait_for_selector('.sen'); g.locator('.tk', has_text='照').first.click(); shot('desktop'); g.get_by_role('button', name='詳細').click(); shot('desktop-detail'); g.keyboard.press('Escape'); g.evaluate("location.hash='config'"); g.get_by_role('button', name='下方固定視窗').click(); g.evaluate("location.hash='words'"); g.wait_for_timeout(200); g.locator('.les .grow').nth(2).click(); shot('desktop-dock'); ok('桌面版無橫向捲動', g.evaluate('document.documentElement.scrollWidth') <= 1280); b.close()
print(f'\n{n - len(fails)}/{n} 通過'); sys.exit(bool(fails))
