/* =========================================================
 * C組ガチャ 設定ファイル
 * ここを書き換えるだけでキャラ提供元（オーナー）や確率を変えられます。
 * ========================================================= */
window.GACHA_CONFIG = {
  siteName: 'C組ガチャ',

  /* ---------------------------------------------------------
   * キャラの提供元（id はかぶらない英数字）
   *
   * schema: 'rank' … 種族値(H〜S)＋ランク方式（lencie）
   *         'five' … 5ステータス(体力/パワー/ガード/コミュ力/学力)＋IQ方式
   * fetch:  上から順に試すデータの取得先
   *         format: 'csv'（表）/ 'gas-table'（{cols,rows}形式のJSON）/ 'gas-characters'（松電形式のJSON）
   *         check:  取れたデータにこの文字が含まれていればOK
   * --------------------------------------------------------- */
  sources: [
    {
      id: 'lencie',
      owner: 'lencie',
      mark: '全界軌跡',
      color: '#ffb84d',
      enabled: true,
      schema: 'rank',
      fetch: [
        { format: 'csv', url: 'https://docs.google.com/spreadsheets/d/1v2nMhZftw4EIEVcpOMluSK8nlz62roy7OMkh23AyvE4/export?format=csv&gid=0', check: 'キャラ名' },
        { format: 'csv', url: 'https://docs.google.com/spreadsheets/d/1v2nMhZftw4EIEVcpOMluSK8nlz62roy7OMkh23AyvE4/gviz/tq?tqx=out:csv&gid=0', check: 'キャラ名' },
      ],
      site: 'https://github.com/lencie040/oc_zukan',
      illust: { repo: 'lencie040/oc_zukan', branch: 'main', path: 'illust' },
      // columns: { rank: 'ランク' },
    },
    {
      id: 'fuujinki',
      owner: '風神姫プロダクション',
      mark: '風神姫',
      color: '#ff6b5b',
      palette: ['#c42a2a', '#ffe1b0', '#7a1212'],
      enabled: true,
      schema: 'five',
      site: 'https://yumenyan.github.io/fuujinki/',
      fetch: [
        { format: 'gas-table', url: 'https://script.google.com/macros/s/AKfycbwbUREC8MZQpa3jHPXjopJknCl5gavFWtt1wAM3b9pIZQh-FoZCMwKWM_5CZAbNySza/exec', check: '体力' },
        { format: 'csv', url: 'https://docs.google.com/spreadsheets/d/15fVT-K3g7K1IDpASC_C2K1BPl1ilwPi69aRV5ZWJORA/gviz/tq?tqx=out:csv&sheet=%E3%83%A1%E3%83%B3%E3%83%90%E3%83%BC%E4%B8%80%E8%A6%A7', check: '体力' },
      ],
      columns: {
        no: '出席番号', name: '名前', yomi: '読み', team: '所属', world: '世界', debut: '登場時期',
        birthday: '誕生日', height: '身長', iq: 'IQ', total: '総合評価', img: '画像URL', quote: 'ひとこと', desc: 'キャラ説明',
      },
      totalLabel: '総合評価',
      statMax: 1000,
    },
    {
      id: 'matsuden',
      owner: '松電キャラクターズ',
      mark: '松電',
      color: '#4fc3ff',
      palette: ['#1e9bd7', '#8fdcf8', '#0c5f8a'],
      enabled: true,
      schema: 'five',
      site: 'https://maho0207.github.io/matsuden_characters/',
      fetch: [
        { format: 'gas-characters', url: 'https://script.google.com/macros/s/AKfycbwvtpoyiNdCUSyqyXbm3hGMj5KECri2NzqnrWJmNaYe5546KXWUCPDTg7p2BEB9y6uy6Q/exec', check: 'characters' },
      ],
      totalLabel: '合計能力値',
      statMax: 'auto',
      leaderRarity: 'SR',   // 各期のリーダーはこのレア度以上
      rarityOverride: { '松本 友花': 'LR', '松本 舞咲': 'LR', '岩原 綾花': 'SR', '松本 春実': 'SSR' }, // 名前で個別指定
    },
    {
      id: 'shirotetsu',
      owner: '白鉄ガールズ',
      mark: '白鉄',
      color: '#ff6bf0',
      palette: ['#ff4fe0', '#e3b6ff', '#9600cc'],
      enabled: true,
      schema: 'five',
      site: 'https://shirotetsu-shiojima.github.io/shirotetsu-girls/',
      fetch: [
        { format: 'csv', url: 'https://shirotetsu-shiojima.github.io/shirotetsu-girls/%E7%99%BD%E9%89%84%E3%82%AC%E3%83%BC%E3%83%AB%E3%82%BA%E3%83%87%E3%83%BC%E3%82%BF%20-%20%E3%83%A1%E3%83%B3%E3%83%90%E3%83%BC%E4%B8%80%E8%A6%A7.csv', check: '体力' },
        { format: 'csv', url: 'https://raw.githubusercontent.com/shirotetsu-shiojima/shirotetsu-girls/main/%E7%99%BD%E9%89%84%E3%82%AC%E3%83%BC%E3%83%AB%E3%82%BA%E3%83%87%E3%83%BC%E3%82%BF%20-%20%E3%83%A1%E3%83%B3%E3%83%90%E3%83%BC%E4%B8%80%E8%A6%A7.csv', check: '体力' },
      ],
      columns: {
        no: '番号', name: '名前', yomi: '読み', team: '出所', term: '期', world: '世界', debut: '活動開始',
        birthday: '誕生日', height: ['身長', '新帳'], iq: 'IQ', total: '評価値', img: '画像URL',
      },
      totalLabel: '評価値',
      statMax: 10000,
    },
    {
      id: 'polaris',
      owner: 'Project:Polaris',
      mark: 'Polaris',
      color: '#8f86ff',
      palette: ['#5d52ff', '#c9c4ff', '#2a2390'],
      enabled: true,
      schema: 'five',
      site: 'https://polaris.goyoota.workers.dev/#lineup',
      // サイトが読んでいる cast.js。ブラウザからは直接読めない（CORS）ので、GitHub Actions が data/polaris.json に保存したものを使う
      fetch: [
        { format: 'polaris-cast', url: 'https://polaris.goyoota.workers.dev/cast.js', check: 'PolarisRoster', browser: false },
      ],
      stats: ['体力', 'パワー', 'カリスマ', '行動力', '頭脳'],
      iq: false,
      totalLabel: '5ステ合計',
      statMax: 100,
    },
    {
      id: 'tenchokai',
      owner: '天鳥界',
      mark: '天鳥界',
      color: '#46d39a',
      palette: ['#1fae7a', '#b8f5d8', '#0b6146'],
      enabled: true,
      own: true,            // lencie 自身のオリキャラ（アキネイターの「リア友？」で使う）
      schema: 'five',
      fetch: [
        { format: 'csv', url: 'https://docs.google.com/spreadsheets/d/1jDMdhJKtdbUW_GXH8Ww3x46e2sl1Op1OxqmsD4X-dQQ/export?format=csv&gid=0', check: 'キャラID' },
        { format: 'csv', url: 'https://docs.google.com/spreadsheets/d/1jDMdhJKtdbUW_GXH8Ww3x46e2sl1Op1OxqmsD4X-dQQ/gviz/tq?tqx=out:csv&gid=0', check: 'キャラID' },
      ],
      // イラスト：oc_zukan リポジトリの「天鳥界」フォルダに「キャラID.png」（1.png / 0001.png など）で置く。
      // シートに「画像URL」列を作ってリンクを貼ってもOK（そっちが優先）
      illust: { repo: 'lencie040/oc_zukan', branch: 'main', path: '天鳥界' },
      columns: { no: 'キャラID', name: 'キャラ名', yomi: 'キャラ読み', rank: 'ランク', team: '国', world: '世界線', total: '合計', img: '画像URL' },
      stats: ['体力', '攻撃力', '防御力', 'コミュ力', '素早さ', '知能'],
      iq: false,
      totalLabel: '合計',
      statMax: 150,
      // ランク → レア度（ランクが空のキャラは合計の順位で決める）
      rankRarity: { E: 'N', D: 'N', C: 'R', B: 'SR', A: 'SSR', S: 'SSR', SS: 'UR', SSS: 'LR' },
      tags: { label: '属性', cols: ['属性1', '属性2'] },   // カードに出すタグ
      details: [                                            // 詳細画面に出す項目 [見出し, 列名（複数可）, つなぎ文字]
        ['コスト', 'コスト'],
        ['出身', ['惑星', '星系', '銀河'], ' / '],
        ['アクティブスキル', 'アクティブスキル'],
        ['パッシブスキル', 'パッシブスキル'],
        ['スペシャルスキル', 'スペシャルスキル'],
        ['専用武器', '専用武器'],
      ],
    },
  ],

  /* 5ステータス方式の共通設定 */
  five: {
    stats: ['体力', 'パワー', 'ガード', 'コミュ力', '学力'],
    columns: {
      no: '番号', name: '名前', yomi: '読み', team: '所属', term: '期', world: '世界', debut: '登場',
      birthday: '誕生日', height: '身長', iq: 'IQ', total: '総合評価', img: '画像URL', quote: 'ひとこと', desc: '説明',
    },
    /* ランクが無いので、各グループ内の総合評価の順位でレア度を決める（上位から割合） */
    rarityShare: { LR: 0.02, UR: 0.04, SSR: 0.08, SR: 0.20, R: 0.30, N: 0.36 },
  },

  /* 種族値方式（lencie）の列名（各 source の columns で個別に上書き可） */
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

  /* ---------------------------------------------------------
   * ガチャの種類
   *  unlock:    累計獲得ptがこの値に届くと解禁（ptは減らない・一度解禁したらずっと無料）
   *  cost:      引くたびに消費するpt
   *  guarantee: このレア度以上1枚確定
   *  newOnly:   まだ持っていないキャラが必ず出る
   * --------------------------------------------------------- */
  pulls: [
    { id: 'single', n: 1,  label: '1枚引く' },
    { id: 'five',   n: 5,  label: '5連',  unlock: 50,  guarantee: 'R' },
    { id: 'ten',    n: 10, label: '10連', unlock: 150, guarantee: 'SR' },
    { id: 'newcard', n: 1, label: '未所持キャラ確定', cost: 30, newOnly: true },
    { id: 'new10', n: 11, label: '未所持キャラ確定11連', cost: 300, newOnly: true },
  ],
};
