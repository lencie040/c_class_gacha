# C組ガチャ

C組のオリキャラが当たる、TCGパック風のガチャです。GitHub Pages でそのまま動きます（ビルド不要）。

**サイト:** https://lencie040.github.io/c_class_gacha/

## 遊び方

- **1枚引く** は無料で何回でも引けます
- 被ったカードは自動で **pt** に交換されます
- **5連**（R以上1枚確定）は累計50pt、**10連**（SR以上1枚確定）は累計150ptで **解禁** されます。解禁でptは減らず、一度解禁したらずっと無料です
- **未所持キャラ確定**：30ptで、まだ持っていないキャラが必ず1枚出ます。**11連（300pt）** は未所持が11枚そろって出ます（レア度の出やすさは通常と同じ）
- **図鑑** タブで持っているカード、レア度ごとの達成率、総合達成率を確認できます
- **名前当て** タブ：番号だけをヒントに、キャラの名前を入力して何体言えるか挑戦（ひらがな・カタカナ・読みでもOK、グループ別にも遊べます）
- **名前当て → アキネイター**：キャラを1人思い浮かべて質問に答えると、そのキャラを当てます（質問はキャラデータから自動で作られます。当てられなかったときは、答えとデータが食い違った質問を表示）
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

| グループ | ステータス表記 | データの取得元 |
|---|---|---|
| 全界軌跡（lencie） | 種族値（H・A・B・C・D・S）＋ランク | [スプレッドシート](https://docs.google.com/spreadsheets/d/1v2nMhZftw4EIEVcpOMluSK8nlz62roy7OMkh23AyvE4/edit?gid=0)＋[oc_zukan/illust](https://github.com/lencie040/oc_zukan/tree/main/illust) |
| 風神姫プロダクション | 体力・パワー・ガード・コミュ力・学力＋IQ／総合評価 | [サイト](https://yumenyan.github.io/fuujinki/)が読んでいるデータ（GAS → スプレッドシート） |
| 松電キャラクターズ | 体力・パワー・ガード・コミュ力・学力＋IQ／合計能力値 | [サイト](https://maho0207.github.io/matsuden_characters/)が読んでいるデータ（GAS） |
| 白鉄ガールズ | 体力・パワー・ガード・コミュ力・学力＋IQ／評価値 | [サイト](https://shirotetsu-shiojima.github.io/shirotetsu-girls/)のCSV |
| Project:Polaris | 体力・パワー・カリスマ・行動力・頭脳／5ステ合計（IQなし） | [サイト](https://polaris.goyoota.workers.dev/#lineup)が読んでいる `cast.js`（ブラウザからは読めないので、GitHub Actions が3時間ごとに `data/polaris.json` へ保存） |
| 天鳥界（lencie） | 体力・攻撃力・防御力・コミュ力・素早さ・知能／合計＋ランク | [スプレッドシート](https://docs.google.com/spreadsheets/d/1jDMdhJKtdbUW_GXH8Ww3x46e2sl1Op1OxqmsD4X-dQQ/edit?gid=0)＋[oc_zukan/天鳥界](https://github.com/lencie040/oc_zukan/tree/main/%E5%A4%A9%E9%B3%A5%E7%95%8C) |

カードの表記はグループごとに変わります。リア友のキャラは各サイトと同じ「5ステータス＋IQ」で表示し、イラストも各サイトと同じ画像を使います。

### 全界軌跡（lencie）のキャラ
- **種族値（H〜S）が書かれていないキャラは出ません**（合計種族値が 0 のものも除外）
- **EV**（全界番号が `EV-` で始まる）と **覚醒**（`[覚醒]`）は出ません
- **`[CC]` は色違い** として扱います。元のキャラが出たとき、超低確率（初期値 1%）で色違いになります
- イラストは全界番号で自動的に探します（`0001.png` など）。色違いの絵（`0001[CC].png`）が無いときは、元の絵の色を変えて表示します

### 天鳥界（lencie）のキャラ
- **ランクでレア度を決めます**：E・D→N、C→R、B→SR、A・S→SSR、SS→UR、SSS→LR（`sources[].rankRarity` で変更可。ランクが空のキャラは合計の順位で決めます）
- イラストは [oc_zukan](https://github.com/lencie040/oc_zukan) の **`天鳥界` フォルダ** に **キャラID の名前**（`1.png` / `0001.png` など。キャラ名でもOK）で置くと自動で使われます。シートに「画像URL」列を作ってリンクを貼った場合はそちらが優先です
- 属性1・2 はカードのタグに、コスト・出身・スキル・専用武器は図鑑の詳細に出ます

### リア友のキャラ
- ランクが無いので、**グループ内の総合評価（合計能力値・評価値）の順位**でレア度を決めます
  （上位2%がLR、次の4%がUR、8%がSSR、20%がSR、30%がR、残りがN。`js/config.js` の `five.rarityShare` で変更可）
- 松電は各期のリーダーがSR以上確定。個別に変えたいキャラは `sources[].rarityOverride`（名前 → レア度）で指定できます
- 能力値（5ステータス・IQ）が書かれていないキャラは出ません

### データの更新
- サイトを開くたびに、各グループの最新データを取りに行きます
- 取れなかったときのために `data/<グループ>.json` にコピーを置いています。GitHub Actions（`.github/workflows/update-data.yml`）が 3 時間ごとに更新します。Actions タブの「キャラデータ更新」→「Run workflow」で今すぐ更新することもできます

## グループを追加する

`js/config.js` の `sources` に1つ足します。5ステータス方式なら例えばこう書きます。

```js
{
  id: 'newgroup',                 // かぶらない英数字
  owner: 'グループ名',
  mark: '短い名前',               // カードに出る
  color: '#7fd4ff',
  palette: ['#1e9bd7', '#8fdcf8', '#0c5f8a'], // カードの色
  enabled: true,
  schema: 'five',
  site: 'https://…',
  fetch: [{ format: 'csv', url: 'CSVのURL', check: '体力' }],
  columns: { no: '番号', name: '名前', total: '総合評価', img: '画像URL' }, // 列名が違うときだけ
  totalLabel: '総合評価',
  statMax: 1000,                  // バーの上限（'auto' で自動）
},
```

- `format` は `csv`（表）、`gas-table`（`{cols, rows}` 形式の JSON）、`gas-characters`（松電形式の JSON）、`polaris-cast`（Polaris の cast.js）に対応しています
- ステータス名が違うときは `stats: ['体力', …]`（6つ以上もOK）、IQが無いときは `iq: false` を書きます
- ランクの列があるなら `columns.rank` と `rankRarity: { E: 'N', … }` でランクからレア度を決められます
- イラストを GitHub のフォルダに置くなら `illust: { repo: 'ユーザー/リポジトリ', branch: 'main', path: 'フォルダ' }`（ファイル名は番号かキャラ名。フォルダがまだ無くてもエラーにはなりません）
- カードのタグは `tags: { label: '属性', cols: ['属性1', '属性2'] }`、図鑑の詳細に足したい項目は `details: [['見出し', '列名'], …]`
- 自分のオリキャラのグループには `own: true` を付けます（アキネイターの「リア友のオリキャラ？」の答えに使います）
- ブラウザから読めない（CORS）取得先は `browser: false` を付けると、GitHub Actions の保存データだけを使います
- スプレッドシートを使う場合は、共有設定を「リンクを知っている全員が閲覧可」にしてください
- 図鑑にはグループの絞り込みと、グループ別の達成率が出ます

## ファイル構成

```
index.html                 画面
css/style.css              デザイン・演出
js/config.js               設定（キャラ提供元・確率・pt）
js/data.js                 シート・イラストの取得
js/cards.js                カード描画・ホロ・パーティクル
js/sfx.js                  効果音（WebAudio で合成）
js/app.js                  ガチャ・開封演出・図鑑
js/quiz.js                 名前当て（言えるかな）
js/aki.js                  名前当て（アキネイター）
scripts/update-data.mjs    data/ を更新するスクリプト
```
