# 2 × 1013 — 空と髪の気圧予報

標準気圧は 1013 hPa。このアプリは **髪の状態も hPa で表して**、空の気圧と足し合わせます。

```
空 1013 hPa ＋ 髪 1013 hPa ＝ 2026
```

空と髪の合計が 2026 以上なら満点。届かない分は、その日の天気と自分の髪質に合わせた対策で埋めます。
第2回 ShipLab Hackathon（テーマ「2026」）の作品です。

## できること

| 画面 | 内容 |
|---|---|
| 髪の登録 | カメラの前で頭を左右に振るだけで、正面・右・左のいちばんよく写った瞬間を裏で選んで写真にし、向きが合うと音と振動で知らせる（MediaPipe で顔の向きを読む）。YouCam API がくせの強さ（1〜4c）・広がり（0〜3）・長さ・髪の量を判定し、太さは髪の量から推し量る。進み具合はバーと一覧で見える |
| 予報 | Open-Meteo の気圧と湿度から、今日と明日の「空 ＋ 髪 ＝ 合計」とスコア、髪への対策を出す。髪の hPa に応じて「うねり注意報」「広がり警報」「髪爆発特別警報」を出し、空も低気圧の日は「髪台風 ◯ 号」と数える。合計が 2026 に届いた日は紙吹雪で祝い、カレンダーに記録して連続日数を数える。「対策をした」を押すと髪の hPa が上がり、2026 との差が縮む。キャスターが予報を読み上げ、カメラでは頭の上に今日の空（晴れ・雨・雷）を重ねる。背景には空と髪の 1013 hPa の等圧線が 2 本走り、2026 に届くと重なる。「空＋髪＝合計」はシェアカードの画像にして共有・保存でき、2026 に届いた日は金色になる。台風・梅雨・夕立・冬晴れのデモ天気もある。「明日の朝」では、明日の髪の hPa と髪の長さから直すのにかかる時間を見込み、いつもの起きる時間から何時に起きれば間に合うかを逆算する |
| ランキング | このサービスで参加した人どうしの今日の「空＋髪」の順位。ニックネームか匿名で参加でき、このサーバーの SQLite（data/board.sqlite）に入る。送るのはニックネームと空・髪の hPa だけで、参加をやめると記録も消える |
| 今夜の髪 | 夜に髪の広がりを選ぶか、写真で判定して記録する。朝の予報とのずれを次の予報に反映する。対策文がある記録は学習用に書き出せる |

## 使っているもの

- **Adaption** — 髪質と湿度に合う対策文を作るモデル。`/api/forecast` から OpenAI 互換の Chat Completions で呼ぶ。学習データは「計算式から網羅的に作ったデータ」「Invent a Dataset で作ったデータ」「『今夜の髪』の記録」の3つで、AutoScientist で学習する（[scripts/adaption](scripts/adaption)）
- **YouCam API**（Perfect Corp）— `hair-type-detection` と `hair-frizziness-detection` で髪質を判定する
- **Open-Meteo** — 日中（8〜20時）の海面気圧と相対湿度の平均
- Next.js 16（App Router）、React 19、TypeScript
- UI は Sketch で設計（[design/hpa1013x2.sketch](design/hpa1013x2.sketch)）。iOS 26 の Liquid Glass の考え方に合わせ、ガラスはタブバー・ツールバー・ボタン・シートなど浮いている操作部品だけに使い、内容のカードには使っていない

## 髪の hPa の計算式

「髪の hPa」は髪のまとまりを表すアプリ独自の指標です。空の標準気圧 1013 hPa を基準に、髪が広がるほど数値が下がります。計算には日中（8〜20時）の平均相対湿度を使います（[実装](lib/hpa.ts)）。

```
髪の hPa     = 四捨五入（1013 + 10 ×（1 − うねりやすさ）− 5 − 45 × 膨らみ + 予報の調整値）
うねりやすさ = 0.5 × くせの強さ / 8 + 0.5 × 普段の広がり / 3
湿気への反応 = (0.4 + 0.6 × うねりやすさ) × 太さの係数 × 長さの係数
湿度の影響   = (相対湿度［%］− 50) / 40　… 0〜1 に収める
膨らみ       = 湿気への反応 × 湿度の影響
対策の効果   = 四捨五入（45 × 膨らみ × 0.5）
実際の髪の hPa = 四捨五入（1013 + 10 ×（1 − うねりやすさ）− 5 − 15 × 夜の広がり（0〜3））
```

空と髪の合計が 2026 以上なら 100 点です。足りない分は 1 hPa につき 1 点引き、最低を 0 点とします。「対策をした」を選んだ日は、対策の効果を足した予報と「今夜の髪」の記録を比べます。

## 計算の根拠

- [花王の解説（美的）](https://www.biteki.com/hair/trouble/574055)では、相対湿度が約 50% を超えるとうねりが出やすくなると説明しています。
- [Journal of the Society of Cosmetic Chemists](https://library.scconline.org/v033n02/37) では、化学処理をしていない髪の体積が相対湿度 65% で約 9%、85% で約 17〜18% 増えると報告されています。
- [Manich ら（2010年）](https://www.sciencedirect.com/science/article/pii/S0040603110000912) は、相対湿度 95% で髪の吸湿量が約 26% に達することを報告しています。これは吸収した水分の量で、体積の増加率とは異なります。
- [SPring-8 の研究報告](https://support.spring8.or.jp/report/Report_JSR/PDF_JSR_29A/2017A1592.pdf) によると、くせ毛では水分の吸い方に偏りがあり、髪の形がゆがみます。

これらを参考に、湿度の影響を 50% 以下で 0、90% 以上で 1 とし、その間を直線で近似します。たとえば湿度 70% なら 0.5 です。上限の 90% と直線近似はアプリで置いた仮定です。「膨らみ」は予報用の指数で、実測した体積の増加率ではありません。

気圧が髪に直接作用することを示す研究は、上記の資料では確認できません。気圧は空の hPa と髪台風の判定に使い、髪の計算からは除いています。学習済みモデルの入力形式に合わせて `pressure_hpa` と計算値 `reference_hair_hpa` を送りますが、表示する髪の数値は計算式で決め、モデルからは対策文を使います。

太さ・長さ・くせの強さにかける係数の大きさ、hPa への換算、対策で約半分を抑えられるという想定は、研究で確かめられた値ではなくアプリ独自の目安です。「今夜の髪」で記録するたびに、実際の髪と予報の差の 30% を次の予報の調整値に加えます。係数自体は固定し、予報のずれを本人の記録で調整します。

予報 API はサーバーのプロセスごとに、同じ IP からのリクエストを 10 分間に 20 回まで受け付けます。公開時は直前のプロキシで接続元 IP の転送ヘッダーを設定してください。転送情報がない場合は共通の枠を使います。上限に達しても計算式と定型文で予報を表示します。

## 動かす

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

http://localhost:3000 を開きます。API キーがなくても、髪質を手で選び、計算式と定型文で予報を見られます。外部の天気を取得できないときは、予報画面右上の雲のボタンから「デモ：冬晴れ」を選ぶと、2026 の達成演出を試せます。

| 環境変数 | 説明 |
|---|---|
| `YOUCAM_API_KEY` | YouCam API のキー。あると写真で髪質を判定できる |
| `ADAPTION_API_KEY` | Adaption の API キー。設定するとモデルが対策文を作ります |
| `ADAPTION_MODEL` | 呼び出すモデル。ホストモデルの id（例 `glm-5.2`）か、学習済みモデルを載せた `stack:<slug>` |

### iPhone で試す

iPhone の Safari は https でないとカメラを使わせないので、自己署名証明書の入り口を立てます（Mac と iPhone は同じ Wi-Fi）。

```bash
mkdir -p scripts/cert && openssl req -x509 -newkey rsa:2048 -nodes -days 30 -keyout scripts/cert/key.pem -out scripts/cert/cert.pem -subj "/CN=hpa1013x2 dev" -addext "subjectAltName=DNS:localhost,IP:$(ipconfig getifaddr en0)"
```

```bash
npm run phone
```

表示された `https://<Mac の IP>:3443` を iPhone で開き、警告が出たら「詳細を表示 → この Web サイトを閲覧」で進みます（`npm run dev` も動かしておく）。

テストと型チェック:

```bash
npm test
```

```bash
npm run typecheck
```

### ホーム画面に追加する

Safari の「共有 → ホーム画面に追加」で、アプリとして開けます（PWA。アイコンは `scripts/make-icons.sh` で作る）。

## Adaption で学習する

```bash
node --experimental-strip-types scripts/adaption/make-dataset.ts 1500
```

```bash
python3 -m venv scripts/adaption/.venv && scripts/adaption/.venv/bin/pip install adaption
```

```bash
scripts/adaption/.venv/bin/python scripts/adaption/train.py upload scripts/adaption/out/hair-hpa-grid.csv
```

計算式の定型文のまま学習すると、元のモデルとほぼ互角（勝率 0.52）でした。そこで Adapt で対策文を髪質・太さ・長さに合わせた具体的な文に書き直し（品質の評価 B → A）、壊れた行を除いてから学習します。これで勝率は 0.81 になり、目標の 0.7 を超えました（2 回目で到達）。

```bash
scripts/adaption/.venv/bin/python scripts/adaption/train.py adapt <dataset_id>
```

```bash
scripts/adaption/.venv/bin/python scripts/adaption/train.py export-adapted <adapt が返した dataset_id>
```

```bash
scripts/adaption/.venv/bin/python scripts/adaption/train.py upload scripts/adaption/out/hair-hpa-adapted.csv
```

```bash
scripts/adaption/.venv/bin/python scripts/adaption/train.py run <dataset_id>
```

`invent` で Invent a Dataset のデータを、`upload <「今夜の髪」で書き出した .jsonl>` で実際の記録を足せます。手順の全体は [scripts/adaption/train.py](scripts/adaption/train.py) の先頭にあります。

### 学習済みモデルで対策文を作る

Adaption は学習済みモデルを API で動かさないので、Mac（Apple シリコン）で MLX を使って動かします。手順は [scripts/local-model/merge.py](scripts/local-model/merge.py) の先頭にあります（元モデル 19GB をダウンロードし、学習した LoRA を足し込んで 8bit に変換）。

```bash
scripts/local-model/serve.sh
```

`.env.local` に `HAIR_MODEL_URL=http://127.0.0.1:8088/v1` を書くと、対策文はまずこのモデルで作ります。利用できない場合は Adaption の glm-5.2、次に定型文の順で試します。

## ファイル

```
app/
  page.tsx            今日の予報
  setup/page.tsx      髪の登録（予報画面の右下の ＋ から）
  check/page.tsx      今夜の髪
  api/forecast        髪の計算と対策文の作成（モデル → 定型文）
  api/hair/analyze    YouCam で髪質判定
  api/weather         Open-Meteo / デモ天気
components/           タブバー、メーター、シート、ナビの見出しなど
lib/
  hpa.ts              計算式（テストあり）
  adaption.ts         Adaption の呼び出しとモデルへの入力形式
  youcam.ts           YouCam の呼び出し
  weather.ts          天気とデモ天気
  store.ts            端末内の保存（localStorage）
  wake.ts             明日の髪から起きる時間を逆算（テストあり）
scripts/adaption/     学習データ作成と AutoScientist
design/               Sketch のデザイン
```

## 出典とライセンス

| 使っているもの | ライセンス・利用条件 |
|---|---|
| [Open-Meteo](https://open-meteo.com/) の気象データ | CC BY 4.0（Weather data by Open-Meteo.com） |
| [Qwen/Qwen3.5-9B](https://huggingface.co/Qwen/Qwen3.5-9B)（学習済みモデルのベース） | Apache-2.0 |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) と Face Landmarker のモデル | Apache-2.0 |
| [Next.js](https://github.com/vercel/next.js)、[React](https://github.com/facebook/react) | MIT |
| YouCam API（Perfect Corp）、Adaption | 各サービスの利用規約 |

警報の色は気象庁の注意報・警報・特別警報の色分けを参考にしています。アイコンは自作の SVG です。

髪質と記録は端末の localStorage にだけ保存します。写真は YouCam での判定にだけ使い、アプリ側では保存しません。
