# C組ガチャ

C組のオリキャラが当たる、TCGパック風のガチャです。GitHub Pages でそのまま動きます（ビルド不要）。

**サイト:** https://lencie040.github.io/c_class_gacha/

## 遊び方

- **1枚引く** は無料で何回でも引けます
- 被ったカードは自動で **pt** に交換されます
- pt を使うと **5連**（R以上1枚確定）・**10連**（SR以上1枚確定）が引けます
- **図鑑** タブで持っているカード、レア度ごとの達成率、総合達成率を確認できます
- 記録はブラウザに保存されます。「その他 → 記録の引き継ぎ」で別の端末に移せます

## レア度

| レア度 | ランク |
|---|---|
| LR | 11（ZZZ） |
| UR | 10（ZZ） |
| SSR | 9（Z） |
| SR | 7・8（SS・SSS） |
| R | 5・6（A・S） |
| N | 1〜4（E・D・C・B） |

各レア度の確率は「該当キャラ数 × 1体あたりの重み」から自動で計算されます。重みは `js/config.js` の `rarities[].weight` で変更できます。

## ガチャに出るキャラ

- データは [スプレッドシート](https://docs.google.com/spreadsheets/d/1v2nMhZftw4EIEVcpOMluSK8nlz62roy7OMkh23AyvE4/edit?gid=0) から自動取得します
- **種族値（H〜S）が書かれていないキャラは出ません**（合計種族値が 0 のものも除外）
- **EV**（全界番号が `EV-` で始まる）と **覚醒**（`[覚醒]`）は出ません
- **`[CC]` は色違い** として扱います。元のキャラが出たとき、超低確率（初期値 1%）で色違いになります
- イラストは [oc_zukan/illust](https://github.com/lencie040/oc_zukan/tree/main/illust) から全界番号で自動的に探します（`0001.png` など）。色違いの絵（`0001[CC].png`）が無いときは、元の絵の色を変えて表示します

### データの更新

- サイトを開くたびに、スプレッドシートとイラスト一覧の最新を取りに行きます
- 取れなかったときのために、`data/` にコピーを置いています。GitHub Actions（`.github/workflows/update-data.yml`）が 3 時間ごとに更新します。Actions タブの「キャラデータ更新」→「Run workflow」で今すぐ更新することもできます

## C組の友達のオリキャラを追加する

`js/config.js` の `sources` に1つ足すだけです。

```js
{
  id: 'friend1',            // かぶらない英数字
  owner: '○○',             // 表示名
  color: '#7fd4ff',         // オーナーの色
  enabled: true,
  sheet: { id: 'スプレッドシートのID', gid: '0' },
  illust: { repo: 'ユーザー名/リポジトリ名', branch: 'main', path: 'illust' },
  columns: { name: 'キャラクター名' }, // 列名が違うときだけ
},
```

- スプレッドシートは共有設定を「リンクを知っている全員が閲覧可」にしてください
- ランク列は、セルの中の数字部分を読みます（`ランク7` のような書き方でもOK）
- オーナーが2人以上になると、図鑑にオーナー絞り込みとオーナー別の達成率が出ます

## ファイル構成

```
index.html                 画面
css/style.css              デザイン・演出
js/config.js               設定（キャラ提供元・確率・pt）
js/data.js                 シート・イラストの取得
js/cards.js                カード描画・ホロ・パーティクル
js/sfx.js                  効果音（WebAudio で合成）
js/app.js                  ガチャ・開封演出・図鑑
scripts/update-data.mjs    data/ を更新するスクリプト
```
