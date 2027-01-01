"""一次跑完全部操作測試：自動開預覽伺服器、平行執行，失敗的單獨重跑一次。先 npm run build，再執行：
python tests/run.py [測試名稱...]
環境變數 CHROME 可指定 Chromium 的路徑。紀錄在 test-logs/。「管理者用」要密碼、換版要兩份 dist，所以不在這裡。"""
import os, pathlib, runpy, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = pathlib.Path(__file__).resolve().parent.parent; LOG = ROOT / 'test-logs'; PORT = 8123; URL = f'http://localhost:{PORT}/'
if sys.argv[1:2] == ['--one']:  # 子程序：套用 CHROME 後執行單一測試
    from playwright.sync_api import BrowserType
    old = BrowserType.launch
    if os.environ.get('CHROME'): BrowserType.launch = lambda s, **k: old(s, executable_path=os.environ['CHROME'], **k)
    if sys.argv[2] != 'tests/voice.py':  # 其他測試用模擬的裝置朗讀來核對，所以當成沒有預錄音檔
        from playwright.sync_api import Browser
        new = Browser.new_context
        def quiet(b, **k): c = new(b, **k); c.route('**/voice/index.txt', lambda r: r.fulfill(body='')); return c
        Browser.new_context = quiet
    sys.argv = sys.argv[2:]; sys.path[0] = str(ROOT / 'tests'); runpy.run_path(sys.argv[0], run_name='__main__'); sys.exit()
ALL = [('kotoba',), ('listen_all', 'kotoba'), ('listen_all', 'main'), ('loop',), ('e2e',), ('listen',), ('today',), ('typing_',), ('hard',), ('keep',), ('seg',), ('home',), ('next',), ('voice',)]
ALL += [(f.stem,) for f in sorted((ROOT / 'tests').glob('game*.py'))]
want = sys.argv[1:]; jobs = [j for j in ALL if not want or j[0] in want]; LOG.mkdir(exist_ok=True)
def one(j):
    n = '-'.join(j); t = time.time(); (LOG / n).mkdir(exist_ok=True)
    with open(LOG / f'{n}.txt', 'w') as f:
        try: c = subprocess.run([sys.executable, __file__, '--one', f'tests/{j[0]}.py', URL, str(LOG / n), *j[1:]], cwd=ROOT, stdout=f, stderr=subprocess.STDOUT, timeout=420).returncode
        except subprocess.TimeoutExpired: c = '逾時'
    print('通過' if c == 0 else f'失敗（{c}）', n, f'{time.time() - t:.0f} 秒', flush=True); return c == 0
srv = subprocess.Popen(['npx', 'vite', 'preview', '--port', str(PORT), '--strictPort'], cwd=ROOT, stdout=subprocess.DEVNULL, start_new_session=True)
try:
    for _ in range(60):
        try: urllib.request.urlopen(URL); break
        except OSError: time.sleep(.5)
    with ThreadPoolExecutor(int(os.environ.get('JOBS', 4))) as ex: res = list(ex.map(one, jobs))
    redo = [j for j, r in zip(jobs, res) if not r]
    if redo: print('單獨重跑：', ' '.join('-'.join(j) for j in redo), flush=True)
    bad = [j for j in redo if not one(j)]
finally: os.killpg(srv.pid, 15)
print('全部通過' if not bad else '沒有通過：' + ' '.join('-'.join(j) for j in bad)); sys.exit(bool(bad))
