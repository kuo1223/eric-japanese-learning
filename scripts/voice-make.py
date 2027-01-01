"""產生預錄日文，放進 public/voice/。先開 VOICEVOX Nemo 引擎（Docker：voicevox/voicevox_nemo_engine，埠 50021），再執行：
node --experimental-strip-types scripts/voice-list.ts | python scripts/voice-make.py http://127.0.0.1:50021
引擎網址可以用逗號列好幾個；四核心開四個引擎、各加 --cpu_num_threads 1 最快，全站約兩小時。數量多時交給 GitHub Actions（.github/workflows/voice.yml）分 20 台做。只補還沒有的句子。引擎讀音和教材假名不同時，把讀錯的詞換成假名再試；都不行就列出來，不產生。使用時要標示「VOICEVOX Nemo」。
要重做某一句：在 index.txt 把它的代號改成七個 0，再執行一次（音檔包不能改內容，裝置會一直用下載過的）。
格式：index.txt 每行是一包，每 7 個字是一個音檔的代號。包 <聲音>/<行號>.bin：每個音檔長度（uint32，小端），接著是 MP3。"""
import array, itertools, json, os, pathlib, re, struct, subprocess, sys, threading, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'public/voice'; INDEX = OUT / 'index.txt'; URLS = sys.argv[1].split(','); WHO = threading.local(); TURN = itertools.count()
TMP = pathlib.Path(os.environ.get('VOICE_TMP', '/tmp/voice-clips')); LIMIT = float(os.environ.get('VOICE_SEC', 1e9)); T0 = time.time()
# 聲線代號（女声1、女声4、男声2、男声3）、原本每秒幾拍（調成一樣的語速 PACE）、音量調整（dB，調成一樣大聲）
VOICES = {'b': (10005, 8.13, 7.5), 'c': (10003, 6.86, 7.8), 'ma': (10000, 8.15, 6.7), 'mb': (10002, 8.66, 6.9)}; PACE = 7; SIZE = 24  # 一包幾個音檔
# 引擎高低音和 UniDic 不同、查證後改掉的詞：第幾拍後下降
ACCENT = {'三本': 1, '五十': 2, 'おやつ': 2, 'ぶどう': 3, 'そう': 1}
op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def post(p, d=b''):
    if not hasattr(WHO, 'u'): WHO.u = URLS[next(TURN) % len(URLS)]  # 每個執行緒固定用一個引擎
    return op.open(urllib.request.Request(WHO.u + p, d, {'Content-Type': 'application/json'}, method='POST')).read()
def query(t, v):
    q = json.loads(post(f'/audio_query?speaker={v}&text=' + urllib.parse.quote(t)))
    if t in ACCENT and len(q['accent_phrases']) == 1: q['accent_phrases'][0]['accent'] = ACCENT[t]; q['accent_phrases'] = json.loads(post(f'/mora_data?speaker={v}', json.dumps(q['accent_phrases']).encode()))
    return q
def hira(s): return ''.join(chr(ord(c) - 96) if 'ァ' <= c <= 'ヶ' else c for c in s)
ROW = {c: v for v, r in {'a': 'あかさたなはまやらわがざだばぱゃぁ', 'i': 'いきしちにひみりぎじぢびぴぃ', 'u': 'うくすつぬふむゆるぐずづぶぷゅぅ', 'e': 'えけせてねへめれげぜでべぺぇ', 'o': 'おこそとのほもよろをごぞどぼぽょぉ'}.items() for c in r}
def norm(s):
    """只比讀音：長音、助詞は／へ／を 的寫法差異不算"""
    o = ''
    for c in re.sub(r'[^ぁ-んー]', '', hira(s)).replace('は', 'わ').replace('へ', 'え').replace('を', 'お').replace('づ', 'ず').replace('ぢ', 'じ'):
        v = ROW.get(o[-1:], ''); o += {'a': 'あ', 'i': 'い', 'u': 'う', 'e': 'え', 'o': 'お'}.get(v, '') if c == 'ー' else 'え' if c == 'い' and v == 'e' else 'お' if c == 'う' and v == 'o' else c
    return o
def good(t, kana):
    q = query(t, 10005); m = [x for a in q['accent_phrases'] for x in a['moras']]
    return ''.join(f"{a['accent']}/{len(a['moras'])} " for a in q['accent_phrases']) if norm(''.join(x['text'] for x in m)) == norm(kana) else ''
def pick(key, parts, kana):
    """挑一個讀音正確、漢字留得最多的寫法，高低音才會準"""
    full = ''.join(p[0] for p in parts); diff = [i for i, p in enumerate(parts) if p[0] != p[1] and p[1]]
    def tries():
        yield full
        for n in (1, 2, 3):
            for c in itertools.combinations(diff, n): yield ''.join(p[i in c] for i, p in enumerate(parts))
        yield key; yield kana
    for t in itertools.islice(dict.fromkeys(tries()), 90):
        t = re.sub(r'あげ(?=[てたなれよらま])', '上げ', t)  # 假名的「あげる」引擎會唸錯高低音
        a = good(t, kana)
        if a: return t, a
def h(s):
    x = 0x811c9dc5
    for b in s.encode(): x = (x ^ b) * 0x01000193 & 0xffffffff
    o = ''
    while x: x, d = divmod(x, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[d] + o
    return o.rjust(7, '0')
lines = INDEX.read_text().split('\n') if INDEX.exists() else []; have = {l[i:i + 7] for l in lines for i in range(0, len(l), 7)}; OUT.mkdir(parents=True, exist_ok=True)
def plan(row):
    """一個鍵通常一個音檔；寫法不同、高低音也不同時（箸、橋），其他寫法另存成「鍵|寫法」"""
    key, vs, kana = row; out = []; bad = []; seen = {}
    if h(key) in have and all(h(key + '|' + ''.join(p[0] for p in v)) in have for v in vs[1:]): return out, bad
    for v in vs:
        s = ''.join(p[0] for p in v); u = pick(key, v, kana)
        if not u: bad.append((key, s, kana)); continue
        if u[1] in seen: continue
        k = key + '|' + s if seen else key; seen[u[1]] = k; out.append((k, u[0]))
    return out, bad
with ThreadPoolExecutor(6) as ex: res = list(ex.map(plan, json.load(sys.stdin)))
jobs = [x for o, _ in res for x in o if h(x[0]) not in have]; bad = [b for _, x in res for b in x]
ids = [h(k) for k, _ in jobs]; assert len(set(ids)) == len(ids), '代號重複'
for b in bad: print('讀音不符，沒有產生：', *b)
if os.environ.get('VOICE_PLAN'): pathlib.Path(os.environ['VOICE_PLAN']).write_text(json.dumps(jobs, ensure_ascii=False, indent=0)); print(len(jobs), '個要產生'); sys.exit()
shard, of = map(int, os.environ.get('VOICE_SHARD', '0/1').split('/'))  # 分給好幾台機器時，只做其中一份
def make(j):
    (key, text), v = j; f = TMP / v / (h(key) + '.mp3')
    if f.exists() or time.time() - T0 > LIMIT: return f.exists()
    f.parent.mkdir(parents=True, exist_ok=True); sid, pace, db = VOICES[v]; q = query(text, sid); q.update(speedScale=PACE / pace, prePhonemeLength=.12, postPhonemeLength=.12)
    t = f.with_suffix('.tmp'); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'wav', '-i', '-', '-af', f"volume={db}dB,alimiter=limit=0.84:level=0", '-ar', '24000', '-ac', '1', '-b:a', '32k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', str(t)], input=post(f'/synthesis?speaker={sid}', json.dumps(q).encode()), check=True); t.rename(f); return True
work = [(j, v) for i, j in enumerate(jobs) if i % of == shard for v in VOICES]
with ThreadPoolExecutor(max(4, len(URLS))) as ex: done = sum(ex.map(make, work))
print(f'{done}/{len(work)} 個音檔，{time.time() - T0:.0f} 秒')
if done < len(work): sys.exit('還沒做完，再執行一次會接著做')
if of > 1 or not jobs: sys.exit()
if lines and not lines[-1]: lines.pop()
for n in range(0, len(ids), SIZE):
    p = ids[n:n + SIZE]
    for v in VOICES:
        d = [(TMP / v / (i + '.mp3')).read_bytes() for i in p]; (OUT / v).mkdir(exist_ok=True); (OUT / v / f'{len(lines)}.bin').write_bytes(struct.pack(f'<{len(d)}I', *map(len, d)) + b''.join(d))
    lines.append(''.join(p))
INDEX.write_text('\n'.join(lines) + '\n'); print(len(lines), '包'); sys.exit(bool(bad))
