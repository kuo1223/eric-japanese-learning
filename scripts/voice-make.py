"""產生預錄日文。先開 VOICEVOX Nemo 引擎（Docker：voicevox/voicevox_nemo_engine，預設埠 50021），再執行：
node --experimental-strip-types scripts/voice-list.ts d11 | python scripts/voice-make.py http://127.0.0.1:50021
已有的音檔不重做。引擎的讀音和教材假名不同時，改用假名；還是不同就列出來，不產生。條款：使用時要標示「VOICEVOX Nemo」。"""
import hashlib, json, pathlib, re, subprocess, sys, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'public/voice'; LIST = ROOT / 'src/content/voice.json'; URL = sys.argv[1]
VOICES = {'b': (10005, 8.13), 'c': (10003, 6.86), 'ma': (10000, 8.15), 'mb': (10002, 8.66)}; PACE = 7  # 引擎聲線代號（女声1、女声4、男声2、男声3）、原本每秒幾拍；調成一樣的語速
op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def post(p, d=b''): return op.open(urllib.request.Request(URL + p, d, {'Content-Type': 'application/json'}, method='POST')).read()
def query(t, v): return json.loads(post(f'/audio_query?speaker={v}&text=' + urllib.parse.quote(t)))
def hira(s): return ''.join(chr(ord(c) - 96) if 'ァ' <= c <= 'ヶ' else c for c in s)
ROW = {c: v for v, r in {'a': 'あかさたなはまやらわがざだばぱゃぁ', 'i': 'いきしちにひみりぎじぢびぴぃ', 'u': 'うくすつぬふむゆるぐずづぶぷゅぅ', 'e': 'えけせてねへめれげぜでべぺぇ', 'o': 'おこそとのほもよろをごぞどぼぽょぉ'}.items() for c in r}
def norm(s):
    """只比讀音：長音、助詞は／へ／を 的寫法差異不算"""
    o = ''
    for c in re.sub(r'[^ぁ-ゖー]', '', hira(s)).replace('は', 'わ').replace('へ', 'え').replace('を', 'お').replace('づ', 'ず').replace('ぢ', 'じ'):
        v = ROW.get(o[-1:], '')
        o += {'a': 'あ', 'i': 'い', 'u': 'う', 'e': 'え', 'o': 'お'}.get(v, '') if c == 'ー' else 'え' if c == 'い' and v == 'e' else 'お' if c == 'う' and v == 'o' else c
    return o
def read(q): return ''.join(m['text'] for a in q['accent_phrases'] for m in a['moras'])
have = json.loads(LIST.read_text()) if LIST.exists() else {}; bad = []
for key, text, kana in json.load(sys.stdin):
    use = next((t for t in (text, key, kana) if norm(read(query(t, 10005))) == norm(kana)), None)
    if not use: bad.append((key, kana, read(query(text, 10005)))); continue
    have[key] = i = hashlib.sha1(('1' + key).encode()).hexdigest()[:10]
    for n, (v, pace) in VOICES.items():
        f = OUT / n / f'{i}.mp3'
        if f.exists(): continue
        f.parent.mkdir(parents=True, exist_ok=True); q = query(use, v); q.update(speedScale=PACE / pace, prePhonemeLength=.15, postPhonemeLength=.15)
        subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-ac', '1', '-b:a', '48k', str(f)], input=post(f'/synthesis?speaker={v}', json.dumps(q).encode()), check=True)
    print(key, '←' + use if use != key else '', q['kana'])
LIST.write_text(json.dumps(dict(sorted(have.items())), ensure_ascii=False, indent=0) + '\n'); print(len(have), '段'); [print('讀音不符，沒有產生：', *b) for b in bad]; sys.exit(bool(bad))
