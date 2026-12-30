# Eric Japanese Learning｜日文日和

個人日文學習 PWA。React、TypeScript、Vite，沒有後端，也不需要付費服務。

## 開發

```bash
npm ci
npm run dev      # 本機開發
npm run check    # 檢查教材
npm run build    # 檢查教材、型別並建置到 dist
```

## 部署到 GitHub Pages

1. 建立獨立的公開儲存庫 `eric-japanese-learning`，把這個資料夾推送到 `main`。
2. 到 Settings → Pages，Source 選 **GitHub Actions**。
3. 之後每次推送到 `main` 都會自動檢查、建置並部署。

網址是 `https://<帳號>.github.io/eric-japanese-learning/`。這個 App 使用獨立的資料庫名稱、快取名稱和 Service Worker 範圍，不會更動同帳號的 `quotation` 儲存庫或它的資料。

## 加入 iPhone 主畫面

1. 用 Safari 開啟網址，點「分享」→「加入主畫面」。
2. 從主畫面開啟一次並保持連線，載入完成後即可離線使用。
3. 主畫面 App 和 Safari 的進度可能分開儲存，請固定從主畫面開啟。

## 閱讀設定

假名、羅馬字、中譯是三個獨立開關，中譯預設關閉。點單字會直接發音，解說可在設定選「單字旁小視窗」或「下方固定視窗」。

## 新增教材

一般單字和例句直接在 App 的「單字庫 → 我的教材」新增。要增加內建課程，修改 `src/content/`：

| 檔案 | 內容 |
|---|---|
| `lexicon.txt` | 字典 |
| `lessons.txt` | 課程、會話、短文 |
| `particles.txt` | 助詞填空 |
| `kanji.txt` | 漢字字義 |

字典每行一個詞，漢字後面標讀音：

```
{壁|かべ}|n|牆壁|補充說明（可省略）
```

詞性代號：`n` 名詞、`pn` 代名詞、`v5` 五段動詞、`v1` 一段動詞、`vs` する動詞、`ai` い形容詞、`an` な形容詞、`adv` 副詞、`p` 助詞、`conj` 接續詞、`num` 數量、`exp` 慣用表達、`ren` 連體詞。同形不同義用 `#` 區分，例如 `と#引用`。動詞變化會自動產生。

課程以 `#` 開頭，接著每行一句。詞之間空一格，變化形寫成「變化形/原形」：

```
# d11|pro|床を張る|地板施工|dialog
設計者> この 床 は 木材 です 。|這個地板是木材。
職人> 図面 を 確認します/確認する 。|我確認圖面。
?想說「這是木材」，應該怎麼說？|これ は 木材 です 。|これ は 水 です 。|これ は 本 です 。|「木材」是木材。
```

- 欄位依序是課程代號、分類、日文標題、中文標題、類型。
- 分類：`n5`、`n4`、`n3`、`travel`、`pro`。類型：`words`、`pattern`、`dialog`、`text`。
- 情境題第一個選項是正確答案，畫面會自動打亂。
- 讀音依上下文改變時直接標在句中，例如 `{何|なん}/何`。
- 已發布的課程代號不要更改，否則舊進度會對不上。

存檔後執行 `npm run check`，查不到的詞、漏標的讀音、無法判斷的變化都會列出來。

## 子站：基礎單字、基礎文法

`kotoba/` 是獨立的看圖單字網頁，網址是 `…/eric-japanese-learning/kotoba/`。進度存在自己的資料庫 `kotoba-shogakko`，備份也分開；語音、字級和顯示方式與日文日和共用。

- `src/kotoba/themes.txt`：主題、單字、圖片、例句。`# 代號|日文|中文|封面|提示` `# …|類別` 決定首頁文字連結的分組。接著每行 `單字|圖|例句|中文`。
- `src/kotoba/lexicon.txt`：子站新增的字，格式同主字典。日文日和已有的字直接使用，不用重複。
- `src/kotoba/grammar.txt`：基礎文法 12 課。檔案開頭有格式說明，每課至少 3 個例句、1 個換字句、3 題填空。
- 缺少插圖的主題會先隱藏，把圖放進 `public/kotoba/` 再建置就會自動出現。
- `public/kotoba/`：插圖，480×480 的 webp，白底，檔名是「張號-格號」。
- 圖的寫法：`01-1` 插圖、`n5` 數字、`x3:08-1` 同一張重複 3 個、`c#d8432f:09-1` 色塊加插圖、`w1:12-1` 星期、`m4` 月份、`d7` 日期、`t3:30` 時鐘、`am`／`pm` 上午下午、`e🛒:980円` 圖示加文字。

`npm run check` 會一起檢查查不到的字、缺圖和缺中文。

## 學五十音

教材在 `src/kotoba/kana.txt`（格式寫在檔案開頭），畫面在 `kana.tsx`。進度存在子站資料庫的 `kana`、`kdone`，不影響單字複習。

## 連續聽

不看畫面時用：設定可選日文三次、日文三次加中文一次，或先唸中文、停三秒再唸日文。使用裝置語音（`src/lib/speech.ts` 的 `listenPlay`），所以 iPhone 鎖屏或切到其他 App 會暫停。單獨播放也一樣，距離上次唸日文超過兩秒才暖機。每個新的詞唸日文前，會先用日文聲線無聲暖機，再響一聲提示音，避免 iPhone 剛切換聲線時第一句太小聲。每個單元都有，內容由 `src/lib/listen.ts` 從教材產生，新增教材後會自動出現。一輪以 4 分鐘為上限，太長會自動分段，`npm run check` 會檢查。

## 不熟複習區

聽到或看到不熟的字詞，按「加入不熟」收進來，練熟後按「熟了」移除，不會自動加入或移除。畫面在 `src/hard.tsx`，兩個網站共用，網址都是 `#hard`。資料存在日文日和資料庫的 `hard`，以日文標記為鍵，並存下朗讀文字和中文，所以不必查字典就能顯示。在這一區連續聽時，途中移除的字會在下一輪跳過。

## 開發歷程

設定頁的「開發歷程」和版本號來自 `src/content/changelog.txt`。每次上線都要更新 `package.json` 的版本，並在這個檔案最上面加一筆重點，一兩句就好；沒加的話 `npm run check` 會擋下，不會部署。

## 全站選單

`src/menu.tsx` 是兩個網站共用的選單（桌面在左側，手機按「單元」開啟）。單元名稱由 `vite.config.ts` 從 `themes.txt`、`grammar.txt` 產生，新增教材後會自動出現。

## 測試

`tests/e2e.py` 使用 Playwright 和模擬語音：

```bash
npm run build && npx vite preview --port 8123
python tests/e2e.py http://localhost:8123/ 截圖資料夾
python tests/kotoba.py http://localhost:8123/ 截圖資料夾
python tests/hard.py http://localhost:8123/ 截圖資料夾
```

## 已知限制

- 發音使用裝置內建語音，音質與可用聲線依裝置而異。
- iPhone 與 Mac 的進度各自儲存，請用設定裡的備份移轉。
- 自訂例句以內建字典自動拆解，讀音僅供參考。

## 擴充點

- 同步與登入：`src/lib/store.ts` 的 `persist`、`replaceAll`。
- 真人錄音：`src/lib/speech.ts` 的 `utter`，可依句子代號改播音檔。
- 教材匯入：`src/lib/content.ts` 的 `parseContent`。
- AI 對話與發音評估需要額外服務，第一版沒有包含。

## 版權

© 2026 Eric・日文日和，版權所有。

這個儲存庫公開只是為了部署網站，沒有授權任何人使用。未經書面同意，請勿複製、改作、散布教材、插圖與程式，或用於商業用途。
