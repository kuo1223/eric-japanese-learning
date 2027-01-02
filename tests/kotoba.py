"""ことば小学校 端對端測試。用法同 e2e.py"""
import sys, json, re, pathlib
from playwright.sync_api import sync_playwright
URL, SHOT = sys.argv[1], sys.argv[2]
SRC = pathlib.Path(__file__).parent.parent / 'src/kotoba'  # 數量從教材算，新增教材不必改測試
BLK = [b.split('\n') for b in re.split(r'^# ', (SRC / 'themes.txt').read_text(encoding='utf8'), flags=re.M)[1:]]; TH = [b for b in BLK if '|常用短句' not in b[0]]
NT, NW = len(TH), sum(1 for b in TH for x in b[1:] if x.strip() and not x.startswith('//')); NG = len(re.findall(r'^# ', (SRC / 'grammar.txt').read_text(encoding='utf8'), re.M))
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
RD = """d=>new Promise(r=>{const o=indexedDB.open(d);o.onsuccess=()=>{const n=o.result.objectStoreNames[0];if(!n){r({});return}const s=o.result.transaction(n).objectStore(n),x={},k=s.getAllKeys(),v=s.getAll();v.onsuccess=()=>{k.result.forEach((a,i)=>x[a]=v.result[i]);o.result.close();r(x)}}})"""
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); g.on('response', lambda r: errs.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    go = lambda h: (g.evaluate(f"location.hash='{h}'"), g.wait_for_timeout(200)); k = lambda: g.evaluate(RD, 'kotoba-shogakko').get('all', {}); main = lambda: g.evaluate(RD, 'eric-japanese-learning')
    said = lambda: g.evaluate('L.splice(0).map(x=>x[0])'); shot = lambda f, full=False: g.screenshot(path=f'{SHOT}/k-{f}.png', full_page=full); btn = lambda x, e=True: g.get_by_role('button', name=x, exact=e)
    g.goto(URL); g.wait_for_selector('.hero'); g.locator('.pick').scroll_into_view_if_needed(); g.wait_for_timeout(300); shot('entry'); g.locator('.pick a', has_text='單字').click(); g.wait_for_selector('.khero'); ok('首頁可進入子站', 'kotoba' in g.url); g.wait_for_timeout(300); shot('home', True)
    clip = g.evaluate('''async()=>{for(const i of document.images){i.loading='eager'}await new Promise(r=>setTimeout(r,500));return [...document.querySelectorAll('.tile .pic img')].filter(i=>{const a=i.getBoundingClientRect(),b=i.closest('.pic').getBoundingClientRect();return !i.naturalWidth||a.top<b.top-1||a.bottom>b.bottom+1||a.left<b.left-1||a.right>b.right+1}).length}'''); ok('主題卡插圖完整顯示', clip == 0, clip); shot('home', True)
    miss = []
    for h in ['kana', 'k-h1', 'k-t6', 'k-x2', 'kq-h1', 'home', 'grammar', 'phrases', 'g-g1', 'gq-g1', 'theme-body', 'learn-body-0', 'quiz-all', 'practice', 'review', 'config']:
        go(h)
        if g.locator('.copy').count() != 1: miss.append(h)
    ok('每頁都有版權聲明', not miss, miss); go('home')
    ok(f'基礎單字 {NT} 個主題、{NW} 字，不含短句', g.locator('.tile').count() == NT and '招呼語' not in g.inner_text('main') and str(NW) in g.inner_text('.kstat'), g.inner_text('.kstat')); ok('文字主題連結分類', all(x in g.inner_text('.tlinks') for x in ['基礎', '時間', '生活', '漢字', '基礎文法', '星期', '季節天氣', '節日']) and g.locator('.tlinks a').count() == NT + 5 and '準備中' not in g.inner_text('.tlinks'))
    g.locator('.tlinks a', has_text='顏色').click(); g.wait_for_timeout(150); ok('點文字連結進入主題', 'theme-color' in g.url and 'いろ' in g.inner_text('h1')); go('home')
    m0 = json.dumps({a: v for a, v in main().items() if a not in ('settings', 'skill', 'days')}, sort_keys=True)
    go('phrases'); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(300); shot('phrases', True); ok('常用短句 16 個主題、210 句', g.locator('.tile').count() == 16 and '210 句' in g.inner_text('main') and all(x in g.inner_text('main') for x in ['日常', '社交', '交通', '機場', '吃和買', '住和玩', '雪場', '求助']))
    go('theme-greet'); ok('短句主題標示在短句區', g.locator('.bot [aria-current]').inner_text().strip() == '短句' and '12 句' in g.inner_text('main')); btn('下一個主題').click(); g.wait_for_timeout(150); ok('下一個主題留在短句區', 'theme-phrase' in g.url); btn('全部短句').click(); g.wait_for_timeout(150); ok('可回到全部短句', g.inner_text('h1') == '常用短句')
    go('learn-gas-3'); g.wait_for_timeout(150); ok('短句的助詞「は」唸 wa', 'konokurumawakeiyudesuka' in g.inner_text('.kcard') and said()[-1] == 'この車は軽油ですか')
    go('learn-conbini-11'); g.wait_for_timeout(150); x = g.locator('.extra details'); ok('短句卡有延伸閱讀，預設收起', x.count() >= 1 and x.first.get_attribute('open') is None and 'ひと' in x.first.locator('summary').inner_text()); x.first.locator('summary').click(); said(); x.first.locator('button').first.click(); g.wait_for_timeout(150); ok('延伸閱讀的例子可以聽', said()[-1] == '一つ'); shot('extra', True)
    for h, t in [('theme-conbini', '「一」為什麼'), ('g-g8', '「います」'), ('k-t6', '長音')]: go(h); g.wait_for_timeout(100); ok('單元頁有延伸閱讀 ' + h, t in g.inner_text('.extra')); shot('extra-' + h)
    ok('延伸閱讀不橫向捲動', g.evaluate("(document.querySelectorAll('.extra details').forEach(d=>d.open=true),document.documentElement.scrollWidth<=innerWidth)"))
    go('theme-sos'); ok('最後一個短句主題不接到單字', btn('下一個主題').count() == 0); go('home')
    # 每個主題：圖都載入、點字發音、小視窗在畫面內、不橫向捲動、無中文
    bad = []; cnt = 0
    for t in ['greet', 'num', 'bignum', 'lifenum', 'count', 'family', 'body', 'color', 'week', 'month', 'date', 'time', 'season', 'festival', 'food', 'taste', 'goods', 'animal', 'feel', 'act1', 'act2', 'phrase', 'office', 'social', 'airport', 'subway', 'rentcar', 'gas', 'restaurant', 'conbini', 'omiyage', 'drug', 'hotel', 'onsen', 'ski', 'sos', 'onoma', 'kan1', 'kan2', 'kan3']:
        go('theme-' + t); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(400); shot('t-' + t, True)
        if g.evaluate("[...document.images].some(i=>!i.complete||!i.naturalWidth)"): bad.append((t, '圖沒載入'))
        if g.evaluate('document.documentElement.scrollWidth') > 390: bad.append((t, '橫向捲動'))
        for i in range(g.locator('.wc').count()):
            g.keyboard.press('Escape'); said(); e = g.locator('.wc').nth(i); e.scroll_into_view_if_needed(); e.click(); g.wait_for_timeout(15); q = g.locator('.pop').bounding_box(); s = said(); cnt += 1
            if len(s) != 1 or not q or q['x'] < 0 or q['x'] + q['width'] > 390 or q['y'] < 0 or q['y'] + q['height'] > 844: bad.append((t, i, s, q))
        g.keyboard.press('Escape')
    ok(f'{cnt} 個字：圖片、發音、小視窗位置', cnt == 568 and not bad, bad[:5])
    go('theme-date'); ok('日期圖沒有被切到', g.evaluate("[...document.querySelectorAll('.cal')].every(c=>{const a=c.getBoundingClientRect(),b=c.closest('.pic').getBoundingClientRect();return a.top>=b.top-1&&a.bottom<=b.bottom+1})")); shot('t-date', True); ok('手機底部選單只有一行', g.locator('.bot').bounding_box()['height'] < 80)
    go('theme-body'); g.locator('.wc', has_text='歯').click(); g.wait_for_timeout(20); ok('「歯」送漢字給語音，避免唸成 wa', said()[-1] == '歯'); t = g.inner_text('.pop'); ok('小視窗預設無中文', 'は' in t and 'ha' in t and '牙齒' not in t, t); shot('pop')
    g.locator('.pop').get_by_role('button', name='中譯').click(); ok('按中譯才顯示', '牙齒' in g.inner_text('.pop')); g.locator('.pop').get_by_role('button', name='詳細').click(); g.wait_for_timeout(200); ok('詳細進入單字卡，可看例句', '磨きます' in g.eval_on_selector('.kcard', "e=>{const c=e.cloneNode(true);c.querySelectorAll('rt').forEach(x=>x.remove());return c.textContent}")); shot('card', True)
    said(); btn('播放例句').click(); g.wait_for_timeout(60); ok('例句播放', '磨きます' in said()[-1]); g.locator('.ex .tk').last.click(); g.wait_for_timeout(40); ok('例句可逐字點', g.locator('.pop').count() == 1); g.keyboard.press('Escape')
    go('theme-greet'); g.locator('.wc').nth(1).click(); g.wait_for_timeout(20); ok('こんにちは 的羅馬拼音為 konnichiwa', 'konnichiwa' in g.inner_text('.pop')); g.keyboard.press('Escape')
    btn('中譯').click(); g.wait_for_timeout(50); ok('全頁中譯可切換', '早安' in g.inner_text('.wg')); btn('中譯').click()
    btn('一張一張學').click(); g.wait_for_timeout(100)
    for _ in range(11): btn('下一張').click(); g.wait_for_timeout(30)
    ok('一張一張學可走到最後', btn('開始練習').count() == 1)
    go('theme-greet'); btn('完成這個主題').click(); g.wait_for_timeout(100); ok('完成主題後排入複習', len(k()['srs']) == 12 and 'greet' in k()['done'])
    # 練習
    dup = []
    for kd in ['listen', 'look', 'all', 'greet', 'num', 'bignum', 'lifenum', 'count', 'family', 'body', 'color', 'week', 'month', 'date', 'time', 'season', 'festival', 'food', 'taste', 'goods', 'animal', 'feel', 'act1', 'act2', 'phrase', 'office', 'social', 'airport', 'subway', 'rentcar', 'gas', 'restaurant', 'conbini', 'omiyage', 'drug', 'hotel', 'onsen', 'ski', 'sos', 'onoma', 'kan1', 'kan2', 'kan3']:
        go('quiz-' + kd); g.wait_for_timeout(100)
        for i in range(10):
            if g.locator('.result').count(): break
            if i == 0: shot('quiz-' + kd)
            if g.locator('.slot').count():  # 拼假名：隨便點一個就送出
                g.locator('.tiles2 button').first.click(); btn('拼好了').click(); g.wait_for_selector('.fb'); g.locator('.fb .main').click(); continue
            c = g.locator('.kops button').count()
            if c != 4: dup.append((kd, c))
            im = g.evaluate("[...document.querySelectorAll('.kops button')].map(b=>b.innerHTML)")
            if len(set(re.sub(r' data-k="[^"]*"', '', x) for x in im)) != 4: dup.append((kd, '選項重複'))
            g.locator('.kops button').first.click(); g.wait_for_selector('.fb')
            if i == 0 and kd == 'listen': shot('quiz-fb')
            g.locator('.fb .main').click()
        ok('練習可完成：' + kd, g.locator('.result').count() == 1)
    ok('每題 4 個選項且不重複', not dup, dup)
    for th, q in [('color', '左上角的色塊是什麼顏色'), ('count', '圖裡有幾')]: go(f'learn-{th}-1'); g.wait_for_timeout(100); ok('單字卡寫明問的是什麼：' + th, q in g.inner_text('.kcard'))
    ok('答錯進入複習', any(v['wrong'] > 0 and v['box'] == 0 for v in k()['srs'].values()))
    # 小測驗：每個基礎單字主題最後都有，六種題型隨機混合，全部答對要判對
    PLAY = """async()=>{const S=ms=>new Promise(r=>setTimeout(r,ms)),bad=[],seq=[],Q=s=>[...document.querySelectorAll(s)];for(let i=0;i<10;i++){
      for(let n=0;!document.querySelector('.ask')&&n<200;n++)await S(5);const d={...document.querySelector('.ask').dataset};seq.push(d.kind+' '+d.w);
      if(['listen','hear','build'].includes(d.kind)){for(let n=0;!L.length&&n<200;n++)await S(5);if(!L.length)bad.push(['沒有發音',d])}
      if(document.documentElement.scrollWidth>innerWidth)bad.push(['橫向捲動',d]);
      if(d.kind==='build'){for(const m of d.a.match(/.[ゃゅょャュョァィェォ]?/g)){Q('.tiles2 button:not(:disabled)').find(x=>x.textContent===m).click();await S(0)}Q('button').find(x=>x.textContent==='拼好了').click()}
      else{const o=Q('.kops button'),K=/[一-龥]/,leak=d.kind==='look'||d.kind==='read'?o.some(x=>K.test(x.textContent)):d.kind==='hear'?o.some(x=>x.querySelector('rt')||!K.test(x.textContent)):d.kind==='mean'&&K.test(document.querySelector('.kface').textContent);if(leak)bad.push(['選項露出答案',d,o.map(x=>x.textContent)]);if(o.length!==4||new Set(o.map(x=>d.kind==='listen'?x.innerHTML:x.textContent)).size!==4)bad.push(['選項',d,o.map(x=>x.textContent)]);o.find(x=>x.dataset.k===d.a).click()}
      for(let n=0;!document.querySelector('.fb')&&n<200;n++)await S(5);if(!document.querySelector('.fb').textContent.includes('答對了'))bad.push(['判定',d]);
      L.length=0;document.querySelector('.fb .main').click();await S(5)}
      return [bad,seq,document.querySelector('main').textContent.includes('全部答對')]}"""
    bad = []; kinds = {}; sets = []
    for t in [x[0].split('|')[0] for x in TH] + ['num']:
        go('theme-' + t); g.locator('.next.calm').click(); g.wait_for_selector('.ask'); e, seq, full = g.evaluate(PLAY)
        for x in seq: kinds[x.split()[0]] = kinds.get(x.split()[0], 0) + 1
        if e or len(set(seq)) != 10 or not full: bad.append((t, e, seq))
        if t == 'num': sets.append(seq)
    done = set(); go('quiz-goods')  # 每種題型留一張圖
    for _ in range(10):
        kd = g.get_attribute('.ask', 'data-kind')
        if kd not in done: done.add(kd); g.wait_for_timeout(100); shot('mini-' + kd)
        if kd == 'build': g.locator('.tiles2 button').first.click(); btn('拼好了').click()
        else: g.locator('.kops button').first.click()
        g.locator('.fb .main').click(); g.wait_for_timeout(30)
    ok('小測驗：每個主題 10 題不重複，答案都判對', not bad, bad[:4]); ok('小測驗有六種題型', len(kinds) == 6 and min(kinds.values()) > 10, kinds); ok('小測驗每次題目不同', sets[0] != sets[1])
    go('theme-family'); shot('mini-end', True); g.locator('.next.calm').click(); g.wait_for_selector('.ask')
    while not g.locator('.slot').count(): g.locator('.kops button').first.click(); g.locator('.fb .main').click(); g.wait_for_timeout(15)
    w = g.get_attribute('.ask', 'data-w'); n0 = k()['srs'].get(w, {}).get('wrong', 0); g.locator('.tiles2 button').first.click(); g.locator('.slot button').first.click(); ok('拼錯可以拿掉重來', g.locator('.slot button').count() == 0 and btn('拼好了').is_disabled())
    g.locator('.tiles2 button').first.click(); btn('拼好了').click(); g.wait_for_timeout(100); ok('拼錯顯示自己拼的，並排入複習', '你拼的是' in g.inner_text('.fb') and k()['srs'][w]['wrong'] == n0 + 1); shot('mini-fb-wrong')
    go('quiz-match'); shot('match')
    for i in range(5):
        g.locator('.match>div').first.locator('button').nth(i).click()
        for j in range(5):
            x = g.locator('.match>div').last.locator('button').nth(j)
            if 'gone' in (x.get_attribute('class') or ''): continue
            x.click(); g.wait_for_timeout(20)
            if g.locator('.result').count() or 'gone' in (g.locator('.match>div').first.locator('button').nth(i).get_attribute('class') or ''): break
            g.locator('.match>div').first.locator('button').nth(i).click()
        if g.locator('.result').count(): break
    ok('配對可完成', g.locator('.result').count() == 1)
    go('review'); shot('review'); ok('看圖複習有問題和中文', g.locator('.kcard .pask').count() == 1 and g.locator('.kcard .sh-zh').count() == 1); btn('看答案').click(); btn('記得').click(); g.wait_for_timeout(100); ok('複習卡推進', any(v['box'] >= 1 for v in k()['srs'].values()))
    ok('日文日和的進度完全沒變', json.dumps({a: v for a, v in main().items() if a not in ('settings', 'skill', 'days')}, sort_keys=True) == m0)
    # 文法
    surf = lambda x: ''.join(re.sub(r'\{(.*?)\|.*?\}', r'\1', w).split('/')[0].split('#')[0] for w in x.split())
    A = {}; EX = {}; cur = ''
    for l in open('src/kotoba/grammar.txt'):
        l = re.sub(r'\{(.*?)\|(.*?)\}', r'{\1¦\2}', l.strip()); p = [x.replace('¦', '|') for x in l[1:].split('|')]
        if l[:1] == '#': cur = p[0].strip()
        elif l[:1] == '?': A[(cur, p[3], surf(p[0].replace('＿', '＿ ')).split('＿')[0])] = surf(p[1])
        elif l[:1] == '-': EX[(cur, p[2])] = [surf(w) for w in p[1].split() if w not in '。、']
    NR = "e=>{const c=e.cloneNode(true);c.querySelectorAll('rt').forEach(x=>x.remove());return c.textContent}"
    go('grammar'); ok(f'文法 {NG} 課', g.locator('.les').count() == NG); shot('g-home', True); bad = []
    for i in range(1, NG + 1):
        go(f'g-g{i}'); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(150)
        if g.evaluate('document.documentElement.scrollWidth') > 390: bad.append((i, '橫向捲動'))
        if g.locator('.zh').count(): bad.append((i, '中文沒有預設關閉'))
        if i in (1, 5, 8, 9, 10): shot(f'g-{i}', True)
        said(); m = g.locator('.slotb').count(); g.locator('.slotb').nth(m - 1).click(); g.wait_for_timeout(40); w = g.locator('.slotb').nth(m - 1).evaluate(NR); s0 = said()
        if m < 3 or w not in g.locator('.drill').evaluate(NR) or len(s0) != 1: bad.append((i, '換單字', w, s0))
        btn('做 5 題練習').click(); g.wait_for_timeout(120)
        for q in range(5):
            if i == 1: shot(f'gq-{q}')
            if g.locator('.slot').count():
                zh = g.locator('.ask+p').inner_text()
                for w in EX[(f'g{i}', zh)]:
                    b0 = g.locator('.slot+.row button'); k0 = next(j for j in range(b0.count()) if b0.nth(j).evaluate(NR) == w); b0.nth(k0).click()
                btn('確認答案').click()
            else:
                o = g.locator('.ops button'); T = [o.nth(j).evaluate(NR) for j in range(o.count())]
                if g.inner_text('.ask').startswith('聽'): g.wait_for_timeout(60); a0 = said()[-1].replace('ふたつ', '二つ').replace('いちまい', '一枚'); k0 = next((j for j, x in enumerate(T) if x == a0), 0)
                else: zh = g.locator('.q+p').inner_text(); pre = g.locator('.q').evaluate(NR).split('（')[0]; k0 = T.index(A[(f'g{i}', zh, pre)])
                o.nth(k0).click()
            g.wait_for_selector('.fb')
            if '答對了' not in g.inner_text('.fb'): bad.append((i, q, g.inner_text('.fb')[:60]))
            g.locator('.fb .main').click(); g.wait_for_timeout(60)
        if '全部答對' not in g.inner_text('.result'): bad.append((i, g.inner_text('.result')))
    ok(f'{NG} 課內容、換單字、正確答案全數判對', not bad, bad[:6]); ok('文法進度已記錄', len(k().get('gram', {})) == NG)
    # 五十音
    R = {}; W = {}; un = ''; UN = []
    for l in open('src/kotoba/kana.txt'):
        l = l.strip()
        if l[:2] == '# ': un = l[2:].split('|'); UN.append(un); continue
        if not l or l[:2] in ('//', '- '): continue
    bad = []; rom = g.evaluate("0"); srs0 = json.dumps(k()['srs'], sort_keys=True); btns = 0
    go('kana'); ok('五十音首頁：未練過先建議測驗', '先測平假名' in g.inner_text('.next') and g.locator('.les').count() == 14); shot('kn-home', True); g.get_by_role('radio', name='片假名').click() if g.get_by_role('radio', name='片假名').count() else btn('片假名').click(); g.wait_for_timeout(50); ok('五十音表切換片假名', g.locator('.kn button').count() == 46 + 25 + 39, g.locator('.kn button').count())
    said(); g.locator('.kn button', has_text='ハ').first.click(); g.wait_for_timeout(20); ok('點表格直接發音', said() == ['ハ'])
    ROM = {}
    for u in UN:
        go('k-' + u[0]); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(60); shot('kn-' + u[0], True)
        bs = g.locator('.kn button, .kws button, .kal button'); c = bs.count(); btns += c
        for i in range(c):
            said(); bs.nth(i).click(); g.wait_for_timeout(8); s = said(); ch = bs.nth(i).locator('b').inner_text(); rm = bs.nth(i).locator('small').inner_text().split('　')[0]; ROM[ch] = rm
            hk = ''.join(chr(ord(x) + 96) if 'ぁ' <= x <= 'ゖ' else x for x in ch)
            if s != [ch if u[3] == 'word' else hk] or not re.match('^[a-z]+$', rm): bad.append((u[0], ch, s, rm))
            if u[3] == 'char' and (g.inner_text('.kbig') != ch or (g.locator('.kex .t').count() and g.locator('.kex mark').first.inner_text() != ch if g.locator('.kex mark').count() else g.locator('.kex .t').count())): bad.append((u[0], ch, '字卡'))
            if g.evaluate("[...document.querySelectorAll('.kex img')].some(i=>i.complete&&!i.naturalWidth)"): bad.append((u[0], ch, '缺圖'))
        if g.evaluate('document.documentElement.scrollWidth') > 390: bad.append((u[0], '橫向捲動'))
    ok(f'五十音 14 單元、{btns} 個按鈕發音與字卡', not bad, bad[:6]); ok('特殊讀音', [ROM[x] for x in ['し', 'ち', 'つ', 'ふ', 'を', 'じゃ', 'ファ', 'ティ', 'チョ']] == ['shi', 'chi', 'tsu', 'fu', 'o', 'ja', 'fa', 'ti', 'cho'], [ROM[x] for x in ['し', 'ち', 'つ', 'ふ', 'を', 'じゃ', 'ファ', 'ティ', 'チョ']])
    H = lambda s: ''.join(chr(ord(x) + 96) if 'ぁ' <= x <= 'ゖ' else x for x in s); bad = []
    for kd in [u[0] for u in UN] + ['hira', 'kata', 'pair']:
        said(); go('kq-' + kd); n0 = int(g.inner_text('.row>span').split('／')[1])
        for i in range(n0):
            o = g.locator('.kops button'); T = [o.nth(j).inner_text() for j in range(o.count())]; a = g.inner_text('.ask'); g.wait_for_timeout(5)
            if i < 2 and kd in ('h1', 'h6', 'pair'): shot(f'kq-{kd}-{i}')
            if len(T) != 4 or len(set(T)) != 4: bad.append((kd, '選項', T))
            if '怎麼唸' in a: w = ROM[g.inner_text('.kface')]; j = T.index(w)
            elif '對應' in a: j = T.index(H(g.inner_text('.kface')))
            else:
                w = said()[-1]; m = [x for x in range(4) if H(T[x]) == H(w)]; j = m[0]
                if len(m) != 1 or len({ROM[x].replace('wo', 'o') for x in T}) != 4: bad.append((kd, '同音選項', T))
            o.nth(j).click(); g.wait_for_selector('.fb')
            if '答對了' not in g.inner_text('.fb'): bad.append((kd, i, g.inner_text('.fb')))
            said(); g.locator('.fb .main').click(); g.wait_for_timeout(5)
        if '全部答對' not in g.inner_text('.result'): bad.append((kd, g.inner_text('.result')))
    ok('五十音 17 種測驗都能完成，正確答案全數判對', not bad, bad[:5]); ok('五十音單元完成紀錄', len(k()['kdone']) == 14 and all(x['best'] == 100 for x in k()['kdone'].values())); ok('五十音不影響單字複習', json.dumps(k()['srs'], sort_keys=True) == srs0)
    go('kq-x2'); wrong = 0
    while not g.locator('.result').count():
        a = g.inner_text('.ask'); o = g.locator('.kops button'); T = [o.nth(j).inner_text() for j in range(4)]; g.wait_for_timeout(8); w = ROM[g.inner_text('.kface')] if '怎麼唸' in a else said()[-1]; o.nth(next(j for j in range(4) if H(T[j]) != H(w))).click(); g.wait_for_selector('.fb.no'); wrong += 1
        if wrong == 1: shot('kq-no')
        g.locator('.fb .main').click(); g.wait_for_timeout(8)
    shot('kq-end', True); ok('答錯會列出並標為不熟', g.locator('.wrongs li').count() == wrong and sum(1 for x in k()['kana'].values() if x['w'] and not x['s']) == wrong)
    go('kana'); ok('可只練不熟的字', f'（{wrong}）' in g.inner_text('main')); shot('kn-after', True); g.get_by_role('button', name=re.compile('^只練不熟')).click(); g.wait_for_timeout(60); ok('不熟的字組成測驗', g.inner_text('.row>span').endswith(f'／{min(wrong, 10)}')); shot('kq-weak')
    go('g-g5'); btn('單元').click(); g.wait_for_timeout(100); ok('手機選單一開始全部收起', g.locator('.usheet .mh[aria-expanded=true]').count() == 0); g.locator('.usheet .mh').nth(3).click(); ok('手機單元選單開啟', g.locator('.usheet').count() == 1 and '這個、那個' in g.locator('.usheet [aria-current]').inner_text()); shot('sheet'); g.keyboard.press('Escape'); ok('Esc 可關閉選單', g.locator('.usheet').count() == 0); btn('單元').click(); g.locator('.usheet .mh').nth(2).click(); g.locator('.usheet').get_by_role('link', name='星期', exact=True).click(); g.wait_for_timeout(200); ok('手機從文法直接跳到單字', 'theme-week' in g.url and g.locator('.usheet').count() == 0 and g.inner_text('h1') == 'ようび')
    go('config')
    with g.expect_download() as d: btn('匯出 JSON 備份').click()
    f = d.value.path(); a = k(); btn('清除子站的學習進度').click(); btn('確定清除').click(); g.wait_for_timeout(100); ok('可清除子站進度', k()['srs'] == {})
    g.fill('#k-paste', json.dumps({'app': 'eric-japanese-learning'})); btn('讀取貼上的內容').click(); ok('拒絕日文日和的備份', '不是基礎單字的備份' in g.inner_text('main')); g.fill('#k-paste', '')
    g.set_input_files('#k-file', {'name': 'b.json', 'mimeType': 'application/json', 'buffer': open(f, 'rb').read()}); btn('還原並取代').click(); g.wait_for_timeout(150); ok('備份還原一致', k() == a)
    btn('下方固定視窗').click(); go('theme-color'); g.locator('.wc').first.click(); g.wait_for_timeout(50); ok('固定視窗適用子站', 'aka' in g.inner_text('.dock') and '紅色' not in g.inner_text('.dock')); shot('dock'); go('config'); btn('單字旁小視窗').click()
    g.reload(); g.wait_for_selector('h1'); ok('重新整理後進度保留', {**k(), 'last': ''} == {**a, 'last': ''})
    g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.wait_for_timeout(2500); cx.set_offline(True); g.goto(URL + 'kotoba/index.html#theme-body'); g.wait_for_selector('.wc'); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(500); ok('離線可用，圖片正常', g.evaluate("[...document.images].every(i=>i.naturalWidth)")); g.goto(URL + 'kotoba/'); ok('離線短網址可開', g.locator('.khero').count() == 1 or g.wait_for_selector('.khero') is not None); cx.set_offline(False)
    g.evaluate("location.hash='config'"); g.wait_for_timeout(150); g.get_by_role('link', name='回到日文日和').click(); g.wait_for_selector('.hero'); ok('可回到日文日和', True); ok('無程式或載入錯誤', not errs, errs[:5])
    dx = b.new_context(viewport={'width': 1280, 'height': 900}); dx.add_init_script(MOCK); g = dx.new_page(); g.goto(URL); g.wait_for_selector('.hero'); side = g.locator('.side'); lk = lambda x: side.get_by_role('link', name=x, exact=True)
    grp = lambda x: side.get_by_role('button', name=x, exact=True); home = side.locator('.mhome'); shot('d-main'); ok('選單一開始全部收起', side.locator('.mh').count() == 6 and side.locator('.mh[aria-expanded=true]').count() == 0 and lk('入門').count() == 0)
    ok('最上面是日文日和首頁', side.locator('a,button').first.inner_text().split() == ['日文日和', '首頁'] and home.get_attribute('aria-current') == 'page'); grp('學五十音').click(); ok('點標題文字會展開，不換頁', lk('單元總覽').count() == 1 and g.locator('.hero').count() == 1); grp('學五十音').click(); ok('再點一次會收起', lk('單元總覽').count() == 0); grp('軸線教程').click()
    ok('軸線教程可展開課程', all(lk(x).count() == 1 for x in ['今天的 10 分鐘', '入門', 'N5', 'N3', '專業', '單字庫'])); lk('旅遊').click(); g.wait_for_timeout(150); ok('選單直接切換課程程度', 'タクシー' in g.inner_text('main') and lk('旅遊').get_attribute('aria-current') == 'page')
    grp('基礎文法').click(); side.get_by_role('link', name=re.compile('^8')).click(); g.wait_for_timeout(600); ok('從日文日和直接跳到文法第 8 課', 'g-g8' in g.url and '第 8 課' in g.inner_text('main')); shot('d-gram')
    ok('換到另一站仍維持展開，並標示目前單元', side.locator('[aria-current]').count() == 1 and side.locator('[aria-current]').inner_text().startswith('8'))
    ok('五十音排在基礎單字前面', [x for x in g.locator('.side .mh').all_inner_texts()] == ['軸線教程', '學五十音', '基礎單字', '基礎文法', '常用短句', '日打學習']); grp('學五十音').click(); lk('容易看錯的片假名').click(); g.wait_for_timeout(200); ok('選單可直接到五十音單元', 'k-x2' in g.url and lk('容易看錯的片假名').get_attribute('aria-current') == 'page'); shot('d-kana'); g.evaluate("location.hash='g-g8'"); g.wait_for_timeout(200)
    grp('常用短句').click(); lk('辦公室').click(); g.wait_for_timeout(200); ok('選單可直接到短句主題', 'theme-office' in g.url and lk('辦公室').get_attribute('aria-current') == 'page'); shot('d-phrase'); g.evaluate("location.hash='g-g8'"); g.wait_for_timeout(200)
    side.get_by_role('link', name=re.compile('^3')).click(); g.wait_for_timeout(150); ok('文法課之間直接切換', '第 3 課' in g.inner_text('main'))
    grp('基礎單字').click(); lk('顏色').click(); g.wait_for_timeout(200); ok('從文法直接跳到單字主題', 'theme-color' in g.url and lk('顏色').get_attribute('aria-current') == 'page'); g.get_by_role('button', name='完成這個主題').click(); g.wait_for_timeout(100); ok('完成的單元在選單打勾', lk('顏色 已完成').count() == 1 or '已完成' in (side.locator('a[href="#theme-color"]').inner_html()))
    g.set_viewport_size({'width': 1280, 'height': 900})
    b0 = g.evaluate("[...document.querySelectorAll('.side a')].filter(a=>a.scrollWidth>a.clientWidth+1).length"); ok('選單文字沒有被切掉', b0 == 0, b0)
    lk('設定').click(); g.wait_for_timeout(100); ok('設定可從選單開啟', g.inner_text('h1') == '設定'); side.locator('a[href="#home"]').click(); g.wait_for_selector('.khero'); g.wait_for_timeout(400); shot('d-home'); g.evaluate("location.hash='theme-family'"); g.wait_for_timeout(500); g.locator('.wc').nth(2).click(); g.wait_for_timeout(50); shot('d-family'); dk = b.new_context(viewport={'width': 1280, 'height': 900}, color_scheme='dark'); dk.add_init_script(MOCK); g = dk.new_page(); g.goto(URL + 'kotoba/index.html#g-g12'); g.wait_for_selector('.gx'); g.evaluate("location.hash='grammar'"); g.wait_for_timeout(300); shot('d-dark'); b.close()
print(f'\n{n - len(fails)}/{n} 通過'); sys.exit(bool(fails))
