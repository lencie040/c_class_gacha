/* =========================================================
 * C組ガチャ 設定ファイル
 * ここを書き換えるだけでキャラ提供元（オーナー）や確率を変えられます。
 * ========================================================= */
window.GACHA_CONFIG = {
  siteName: 'C組ガチャ',

  /* ---------------------------------------------------------
   * キャラの提供元。C組のリア友のオリキャラを追加するときは
   * この配列に1つ足すだけでOK（id はかぶらない英数字に）。
   * 列名がこのシートと違う場合は columns で上書きできます。
   * --------------------------------------------------------- */
  sources: [
    {
      id: 'lencie',
      owner: 'lencie',
      color: '#ffb84d',
      enabled: true,
      sheet: { id: '1v2nMhZftw4EIEVcpOMluSK8nlz62roy7OMkh23AyvE4', gid: '0' },
      illust: { repo: 'lencie040/oc_zukan', branch: 'main', path: 'illust' },
      // columns: { rank: 'ランク' },
    },
    // {
    //   id: 'friend1',
    //   owner: '○○',
    //   color: '#7fd4ff',
    //   enabled: true,
    //   sheet: { id: 'スプレッドシートのID', gid: '0' },
    //   illust: { repo: 'ユーザー名/リポジトリ名', branch: 'main', path: 'illust' },
    //   columns: { name: 'キャラクター名' },
    // },
  ],

  /* シートの列名（各 source の columns で個別に上書き可） */
  columns: {
    name: 'キャラ名',
    yomi: 'キャラ名読み',
    no: '全界番号',
    rank: '最大ランク(並び替え用)',
    H: 'H', A: 'A', B: 'B', C: 'C', D: 'D', S: 'S',
    total: '合計種族値',
    type: 'タイプ',
    color1: 'カラー1', color2: 'カラー2', color3: 'カラー3',
    kanji: '漢字',
    tribe: '族',
    faction: '勢力',
    birthday: '誕生日',
    worldGroup: '世界団',
    world1: '世界線1', world2: '世界線2', world3: '世界線3',
    debut: '初登場',
    term: '期',
    trait1: '通常特性1', trait2: '通常特性2', dream: '夢特性',
    move1: '専用技1', move2: '専用技2', move3: '専用技3',
  },

  /* ガチャに出さない全界番号（正規表現）。EV・覚醒など */
  excludeNo: [/^EV/i, /\[覚醒\]/],

  /* 色違い：全界番号の末尾がこれのキャラは「色違い」扱い */
  shinySuffix: '[CC]',
  /* 色違いを持つキャラが出たとき、色違いになる確率 */
  shinyRate: 1 / 100,

  /* ランク数字 → 表記 */
  rankLabels: ['', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'Z', 'ZZ', 'ZZZ'],

  /* ---------------------------------------------------------
   * レア度。weight は「1体あたりの出やすさ」。
   * 各レア度の確率 ＝ 該当キャラ数 × weight ÷ 全体 で自動計算されます。
   * dupPt は被ったときにもらえるpt。
   * --------------------------------------------------------- */
  rarities: [
    { key: 'LR',  name: 'LEGEND RARE',        min: 11, max: 999, weight: 4,   dupPt: 200 },
    { key: 'UR',  name: 'ULTRA RARE',         min: 10, max: 10,  weight: 5,   dupPt: 80 },
    { key: 'SSR', name: 'SUPER SPECIAL RARE', min: 9,  max: 9,   weight: 8,   dupPt: 30 },
    { key: 'SR',  name: 'SUPER RARE',         min: 7,  max: 8,   weight: 15,  dupPt: 10 },
    { key: 'R',   name: 'RARE',               min: 5,  max: 6,   weight: 40,  dupPt: 3 },
    { key: 'N',   name: 'NORMAL',             min: 1,  max: 4,   weight: 100, dupPt: 1 },
  ],
  /* 色違いが被ったときは dupPt × この倍率 */
  shinyDupMultiplier: 5,

  /* ガチャの種類。guarantee は「このレア度以上1枚確定」 */
  pulls: [
    { n: 1,  cost: 0,  label: '1枚引く' },
    { n: 5,  cost: 20, label: '5連', guarantee: 'R' },
    { n: 10, cost: 35, label: '10連', guarantee: 'SR' },
  ],
};
