"""逐一檢查每個單元的連續聽：每個項目的朗讀內容與版面。
用法：python tests/listen_all.py http://localhost:8123/ 截圖資料夾 main|kotoba"""
import sys, re, pathlib
from playwright.sync_api import sync_playwright
URL, SHOT, SITE = sys.argv[1], sys.argv[2], sys.argv[3]
MOCK = """window.L=[];window.ZH=true;window.WL=0;window.MUTE=false;(()=>{let q=0,cur;const s=speechSynthesis;
s.getVoices=()=>[{name:'Sinji',lang:'zh-HK'},{name:'Tingting',lang:'zh-CN'},{name:'Meijia',lang:'zh-TW'},{name:'Kyoko',lang:'ja-JP',voiceURI:'kyoko'}];
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
window.W=[];window.V=[];window.C=[];{const P=HTMLMediaElement.prototype,p=P.play;P.play=function(){if(!this.muted)C.push(Date.now());return p.call(this)}}
s.speak=u=>{if(u.volume<.1)W.push([u.text,u.lang,Date.now()]);else V.push([u.lang,u.volume]);u.volume<.1||L.push([u.text,u.lang,u.voice&&u.voice.name,u.rate,Date.now()]);if(MUTE||(!ZH&&u.lang=='zh-TW')){setTimeout(()=>u.onerror({error:'synthesis-failed'}),5);return}const me=++q;cur=u;setTimeout(()=>{if(me===q)u.onstart&&u.onstart()},2);setTimeout(()=>{if(me===q){cur=null;u.onend&&u.onend()}},8)};
s.cancel=()=>{q++;const u=cur;cur=null;if(u&&u.onerror)setTimeout(()=>u.onerror({error:'canceled'}),1)};
Object.defineProperty(s,'speaking',{get:()=>!!cur});
Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{WL++;return{released:false,release:async function(){if(!this.released){this.released=true;WL--}}}}}});
let hid=false;Object.defineProperty(document,'hidden',{get:()=>hid});window.HIDE=h=>{hid=h;document.dispatchEvent(new Event('visibilitychange'))}})()"""
bad = []; units = total = 0
THEMES = re.findall(r'^# (\w+)\|', (pathlib.Path(__file__).parent.parent / 'src/kotoba/themes.txt').read_text(encoding='utf8'), re.M)  # 從教材算，新增主題會自動納入
SHOTS = {'g-g8', 'k-h1', 'k-t5', 'k-x1', 'k-t6', 'theme-count', 'lesson-w1', 'lesson-r15', 'lesson-hira1', 'lesson-t1'}
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); cx.add_init_script(MOCK); g = cx.new_page()
    g.on('pageerror', lambda e: bad.append(('程式錯誤', str(e))))
    if SITE == 'main':
        g.goto(URL); g.wait_for_selector('.hero'); hs = []
        for c in ['kana', 'n5', 'n4', 'n3', 'travel', 'pro']:
            g.evaluate(f"location.hash='course-{c}'"); g.wait_for_timeout(120); n = g.locator('main .les button.grow').count()
            for i in range(n):
                g.locator('main .les button.grow').nth(i).click(); g.wait_for_timeout(30); h = g.evaluate('location.hash.slice(1)'); hs.append(h); g.evaluate(f"location.hash='course-{c}'"); g.wait_for_timeout(60)
    else:
        g.goto(URL + 'kotoba/index.html'); g.wait_for_selector('.khero'); hs = [f'theme-{m}' for m in THEMES]
        for h in ['grammar', 'kana']:
            g.evaluate(f"location.hash='{h}'"); g.wait_for_timeout(150)
            hs += [('g-g%d' if h == 'grammar' else '%d') % (i + 1) for i in range(g.locator('.les').count())] if h == 'grammar' else [f'k-h{i}' for i in range(1, 7)] + [f'k-t{i}' for i in range(1, 7)] + ['k-x1', 'k-x2']
    hs = list(dict.fromkeys(hs)); want = 81 if SITE == 'main' else len(THEMES) + len(re.findall(r'^# ', (pathlib.Path(__file__).parent.parent / 'src/kotoba/grammar.txt').read_text(encoding='utf8'), re.M)) + 14
    if len(hs) != want: bad.append(('單元數', len(hs), want))
    g.evaluate("location.hash='config'"); g.wait_for_timeout(200); g.get_by_role('group', name='提示音').get_by_role('button', name='關').click(); g.wait_for_timeout(200)
    for h in hs:
        g.evaluate(f"location.hash='{h}'"); g.wait_for_timeout(60); B = g.get_by_role('button', name=re.compile('^連續聽')); n = B.count(); units += 1
        if not n: bad.append((h, '沒有按鍵')); continue
        for j in range(n):
            g.evaluate('L.length=0'); B.nth(j).click(); g.wait_for_selector('.lis'); m = int(g.inner_text('.lis .row>span').split('／')[1])
            r = g.evaluate("""async m=>{const S=()=>new Promise(r=>setTimeout(r,12)),o=[];for(let i=0;i<m;i++){for(let k=0;k<60&&!L.length;k++)await S();const c=document.querySelector('.lcard');o.push([L.length?L[L.length-1][0]:'',document.documentElement.scrollWidth>390||c.scrollWidth>c.clientWidth+1,document.querySelector('.lbig').getBoundingClientRect().bottom,c.innerText]);L.length=0;const x=[...document.querySelectorAll('.lnav')][1];if(i<m-1)x.click()}return o}""", m)
            total += m
            for i, x in enumerate(r):
                if not x[0] or re.search('[{}|＿]|undefined', x[0] + x[3]): bad.append((h, j, i, '朗讀內容', x))
                if x[1]: bad.append((h, j, i, '超出寬度', x))
                if x[2] > 780: bad.append((h, j, i, '暫停鍵被擋住', x[2]))
            if h in SHOTS: g.screenshot(path=f'{SHOT}/a-{h}-{j}.png')
            g.get_by_role('button', name='結束', exact=True).click(); g.wait_for_timeout(20)
print(f'{SITE}：{units} 個單元、{total} 個項目，{len(bad)} 個問題'); [print(x) for x in bad[:15]]; sys.exit(bool(bad))
