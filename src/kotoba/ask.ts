/** 看圖題要問什麼，以及哪些圖不能同時當選項。圖裡常有好幾樣東西（穿褲子的男孩、藍色的褲子），所以一定要寫明問的是哪一樣 */
import { isPhraseCat, type Word } from './parse.ts'

/** 主題代號 → 問題。新增主題時要一起加，npm run check 會檢查 */
const ASK: Record<string, string> = {
  num: '這個數字怎麼說？', bignum: '這個數字怎麼說？', lifenum: '圖上寫的數字怎麼說？', family: '這是誰？', body: '標出顏色的是身體的哪個部位？', color: '左上角的色塊是什麼顏色？',
  week: '這是星期幾？', month: '這是幾月？', date: '這是幾號？', time: '這是什麼時間？', season: '這是什麼季節或天氣？', festival: '這是什麼節日？',
  food: '這是什麼食物或飲料？', taste: '這是什麼味道或觸感？', goods: '這是什麼東西？', animal: '這是什麼動物？', feel: '圖裡的人是什麼感受？', act1: '圖裡的人在做什麼？', act2: '圖裡的人在做什麼？',
  work: '這是上班會用到的哪個詞？', town: '這是什麼地方？', ride: '這是什麼交通工具？', tool: '這是什麼工具或用品？', onoma: '這個聲音或樣子怎麼形容？', kan1: '這是自然裡的什麼？', kan2: '這張圖要表達的是什麼？', kan3: '這張圖要表達的是什麼？'
}
const COUNT: Record<string, string> = { つ: '圖裡有幾顆蘋果？', 人: '圖裡有幾個人？', 本: '圖裡有幾支鉛筆？', 枚: '圖裡有幾張紙？', 匹: '圖裡有幾隻貓？', 冊: '圖裡有幾本書？' }
export const askTheme = (t: { id: string; cat: string }) => isPhraseCat(t.cat) ? '這個時候會說哪一句？' : ASK[t.id]
export const askCount = (id: string) => COUNT[id.at(-1)!]
/** 聽音選圖的補充：只有看錯重點就會選錯的主題才寫 */
export const LISTEN: Record<string, string> = { color: '看左上角的色塊，不是看東西。', count: '看數量，不是看東西。', body: '看標出顏色的部位。' }

/** 看圖分不出來的字：同一行的字不會同時出現在同一題，也不會出現在同一次配對 */
export const ALIKE = `
人 男 男の子 一人 体 弟
人 女 女の子 妹
人 子供 男の子 女の子 友達 二人 赤ちゃん
人 先生 王様 名前 文字 音
うれしい 楽しい わくわく にこにこ 好き 安心する どきどき
悲しい 寂しい がっかり つまらない 困る 心配する
怒る いらいら 嫌い
疲れる 眠い 休む
寝る ぐっすり 眠い
夏 暑い
冬 寒い 雪
春 暖かい
秋 涼しい
晴れ 空 日 天気
熱い お茶
濃い コーヒー
冷たい コップ 水
食べる おいしい
飲む コーヒー お茶 コップ
やわらかい ふわふわ
硬い 石 ざらざら
つるつる ぴかぴか
お金 円
行く 歩く 帰る
会議 同僚 友達
仕事 会社 残業
締め切り 時計
スーパー コンビニ
電車 地下鉄 新幹線 駅
タクシー 車
飛行機 空港
自転車 バイク
公園 木 林 森
ヘルメット 帽子
`.trim().split('\n').map(l => l.split(' '))
export const alike = (a: Word, b: Word) => ALIKE.some(g => g.includes(a.id) && g.includes(b.id))
