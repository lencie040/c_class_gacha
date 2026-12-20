/* =========================================================
 * アキネイター：思い浮かべたキャラを質問で当てる
 *
 * 質問はキャラデータから自動で作る（グループ・タイプ・族・期・誕生日・名前の文字…）。
 * 各キャラに「それらしさ」の重みを持たせ、答えに合わないキャラの重みを下げていく。
 * 次の質問は、残っている候補をなるべく半分に分けられるものを選ぶ。
 * ========================================================= */
(function () {
  const CFG = window.GACHA_CONFIG;

  /* ---------- 文字のヘルパー ---------- */
  const hira = s => String(s || '').normalize('NFKC').replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  // 読み：「Bái Qīngyáo(ばい・ちんやお)」のような括弧書きは括弧の中を使う
  function yomiOf(c) {
    let y = String(c.yomi || '');
    const m = y.match(/[（(]([^)）]+)[)）]/);
    if (m && /[ぁ-んァ-ヶ]/.test(m[1])) y = m[1];
    return hira(y);
  }
  const kanaOnly = s => s.replace(/[^ぁ-んー]/g, '');
  const SMALL = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ', 'ゔ': 'う' };
  const ROWS = [['あ', 'あいうえお'], ['か', 'かきくけこ'], ['さ', 'さしすせそ'], ['た', 'たちつてと'], ['な', 'なにぬねの'], ['は', 'はひふへほ'], ['ま', 'まみむめも'], ['や', 'やゆよ'], ['ら', 'らりるれろ'], ['わ', 'わをん']];
  function rowOf(ch) {
    if (!ch) return null;
    ch = SMALL[ch] || ch.normalize('NFD')[0];
    for (const [r, s] of ROWS) if (s.includes(ch)) return r;
    return null;
  }
  const num = v => { const n = parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return Number.isFinite(n) ? n : null; };
  const monthOf = c => { const m = String(c.birthday || '').match(/(\d{1,2})\s*[月\/]/); return m ? +m[1] : null; };
  const termOf = c => { const m = String(c.term || '').match(/(\d+)/); return m ? +m[1] : null; };
  function debutYM(c) {
    const s = String(c.debut || '');
    let m = s.match(/^(\d{4})[\/\-.](\d{1,2})/);
    if (m) return [+m[1], +m[2]];
    m = s.match(/^(\d{2})[\/\-.](\d{1,2})[\/\-.]\d{1,2}$/);
    if (m) return [2000 + +m[1], +m[2]];
    return null;
  }
  const isFive = c => c.schema === 'five';
  const isRank = c => c.schema !== 'five';
  const RAR = CFG.rarities.map(r => r.key); // LR → N
  const rlv = k => RAR.length - 1 - RAR.indexOf(k); // N=0 … LR=5

  /* ---------- 質問を作る ----------
   * test(c) は true / false / null（データが無くて分からない）を返す */
  function buildQuestions(cards) {
    const Q = [];
    const add = (id, text, test, tag) => Q.push({ id, text, test, tag: tag || id.split(':')[0] });
    const count = (f) => { const m = new Map(); for (const c of cards) for (const v of [].concat(f(c) ?? [])) if (v != null && v !== '') m.set(v, (m.get(v) || 0) + 1); return m; };
    const srcs = [...new Map(cards.map(c => [c.src, c])).values()];

    // グループ
    if (srcs.length > 1) {
      for (const s of srcs) add('grp:' + s.src, `「${s.mark}」のキャラ？`, c => c.src === s.src, 'grp');
      const mine = srcs.filter(c => c.own || isRank(c)).map(c => c.mark);
      if (mine.length && mine.length < srcs.length) add('grp:friend', `リア友のオリキャラ？（${mine.join('・')}じゃない）`, c => !(c.own || isRank(c)), 'grp');
    }

    // レア度
    add('rar:LR', 'ガチャのレア度は LR？', c => c.rarity === 'LR', 'rar');
    add('rar:UR+', 'ガチャのレア度は UR 以上？', c => rlv(c.rarity) >= 4, 'rar');
    add('rar:SSR+', 'ガチャのレア度は SSR 以上？', c => rlv(c.rarity) >= 3, 'rar');
    add('rar:SR+', 'ガチャのレア度は SR 以上？', c => rlv(c.rarity) >= 2, 'rar');
    add('rar:R+', 'ガチャのレア度は R 以上？', c => rlv(c.rarity) >= 1, 'rar');

    // 名前の文字
    add('nm:kata', '名前にカタカナが入っている？', c => /[ァ-ヶ]/.test(c.name));
    add('nm:hira', '名前にひらがなが入っている？', c => /[ぁ-ん]/.test(c.name));
    add('nm:kanji', '名前に漢字が入っている？', c => /[\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{2ffff}]/u.test(c.name));
    add('nm:latin', '名前にアルファベットか数字が入っている？', c => /[A-Za-zＡ-Ｚａ-ｚ0-9０-９]/.test(c.name));
    add('nm:sei', '名前が「名字＋名前」になっている？', c => /\S[\s　]+\S/.test(c.name.trim()));
    add('nm:sym', '名前に記号（・★ー など以外の飾り）が入っている？', c => /[・★☆♪!！?？=＝&＆]/.test(c.name));
    for (const n of [3, 4, 5, 6, 8]) add('nm:len' + n, `名前の読みは${n}文字以下？`, c => { const y = kanaOnly(yomiOf(c)); return y ? y.length <= n : null; }, 'nmlen');
    for (const [r] of ROWS) {
      add('nm:row:' + r, `名前の読みは「${r}行」で始まる？`, c => { const y = kanaOnly(yomiOf(c)); return y ? rowOf(y[0]) === r : null; }, 'nmrow');
    }
    // 名字＋名前のキャラ：下の名前の読み
    for (const [r] of ROWS) {
      add('nm:given:' + r, `下の名前の読みは「${r}行」で始まる？`, c => {
        const p = yomiOf(c).trim().split(/[\s　]+/);
        if (p.length < 2) return isRank(c) ? false : null;
        const y = kanaOnly(p[p.length - 1]);
        return y ? rowOf(y[0]) === r : null;
      }, 'nmgiven');
    }
    // よくある名字（松本など）
    for (const [v, n] of count(c => isFive(c) ? c.name.trim().split(/[\s　]+/)[0] : null)) {
      if (n >= 4) add('nm:fam:' + v, `名字は「${v}」？`, c => isFive(c) ? c.name.trim().split(/[\s　]+/)[0] === v : false, 'nmfam');
    }
    // 名前の1文字目（全界軌跡の「超」「真」など）
    for (const [v, n] of count(c => isRank(c) ? c.name.charAt(0) : null)) {
      if (n >= 5 && !/[ぁ-んァ-ヶー]/.test(v)) add('nm:head:' + v, `名前が「${v}」で始まる？`, c => c.name.charAt(0) === v, 'nmhead');
    }

    // 誕生日
    add('bd:h1', '誕生日は1〜6月？', c => { const m = monthOf(c); return m ? m <= 6 : null; }, 'bd');
    const SEASON = [['春（3〜5月）', [3, 4, 5]], ['夏（6〜8月）', [6, 7, 8]], ['秋（9〜11月）', [9, 10, 11]], ['冬（12〜2月）', [12, 1, 2]]];
    for (const [t, ms] of SEASON) add('bd:s:' + t, `誕生日は${t}？`, c => { const m = monthOf(c); return m ? ms.includes(m) : null; }, 'bd');
    for (let m = 1; m <= 12; m++) add('bd:m' + m, `誕生日は${m}月？`, c => { const x = monthOf(c); return x ? x === m : null; }, 'bdm');

    // ランク（全界軌跡・天鳥界など、ランクがあるグループ）
    if (cards.some(c => c.rank > 0)) {
      const L = CFG.rankLabels;
      for (const r of [3, 4, 5, 6, 7, 8]) add('rk:' + r, `ランクは ${L[r]} 以上？`, c => c.rank > 0 ? c.rank >= r : false, 'rk');
    }

    // イラスト・色違い
    add('img', 'イラストが描かれている？', c => !!c.img);
    add('shiny', '色違い（[CC]）がいる？', c => isRank(c) ? !!c.shiny : false);

    /* --- 全界軌跡（種族値方式） --- */
    if (srcs.some(isRank)) {
      const rk = c => isRank(c);
      for (const [v, n] of count(c => rk(c) ? c.types : null)) if (n >= 5) add('ty:' + v, `タイプに「${v}」がある？`, c => rk(c) ? c.types.includes(v) : false, 'ty');
      add('ty:2', 'タイプが2つある？', c => rk(c) ? (c.types.length ? c.types.length >= 2 : null) : false, 'ty');
      const FAM = { 白: ['白'], 黒: ['黒', '灰'], 赤・桃: ['赤', '薄赤', '桃', '薄桃'], 青・水: ['水', '薄水', '青', '薄青', '青緑'], 黄・橙: ['黄', '薄黄', '濃黄', '橙', '薄橙'], 緑: ['緑', '黄緑', '濃緑', '薄黄緑', '青緑'], 紫: ['紫', '薄紫'], 茶: ['茶', '濃茶', '薄茶'] };
      for (const [k, list] of Object.entries(FAM)) add('col:' + k, `イメージカラーに${k}系の色がある？`, c => rk(c) ? (c.colors.length ? c.colors.some(x => list.includes(x)) : null) : false, 'col');
      add('col:rainbow', 'イメージカラーに虹色がある？', c => rk(c) ? (c.colors.length ? c.colors.includes('虹') : null) : false, 'col');
      const hasTribe = c => c.tribe && c.tribe !== '-';
      add('tr:any', '「族」に入っている？（クマノミ・レー・ぐだ など）', c => rk(c) ? (c.tribe ? hasTribe(c) : null) : false, 'tr');
      for (const [v, n] of count(c => rk(c) && hasTribe(c) ? c.tribe : null)) if (n >= 3) add('tr:' + v, `「${v}」族？`, c => rk(c) ? c.tribe === v : false, 'tr');
      const hasFac = c => c.faction && c.faction !== '-';
      add('fa:any', '勢力に入っている？', c => rk(c) ? hasFac(c) : false, 'fa');
      for (const [v, n] of count(c => rk(c) && hasFac(c) ? c.faction : null)) if (n >= 4) add('fa:' + v, `勢力は「${v}」？`, c => rk(c) ? c.faction === v : false, 'fa');
      for (const [v, n] of count(c => rk(c) ? c.worldGroup : null)) if (n >= 5) add('wg:' + v, `世界団は「${v}」？`, c => rk(c) ? (c.worldGroup ? c.worldGroup === v : null) : false, 'wg');
      for (const [v, n] of count(c => rk(c) ? c.worlds : null)) if (n >= 6) add('wl:' + v, `世界線に「${v}」がある？`, c => rk(c) ? (c.worlds.length ? c.worlds.includes(v) : null) : false, 'wl');
      add('wl:multi', '世界線が2つ以上ある？', c => rk(c) ? (c.worlds.length ? c.worlds.length >= 2 : null) : false, 'wl');
      add('db:s2', '初登場は S2（シーズン2）？', c => rk(c) ? (c.debut ? /^S2/.test(c.debut) : null) : false, 'db');
      for (const ch of ['1章', '2章', '3章']) add('db:s1' + ch, `初登場は S1 の${ch}？`, c => rk(c) ? (c.debut ? c.debut.replace(/\s/g, '') === 'S1-' + ch : null) : false, 'db');
      // 種族値
      const ST = ['H', 'A', 'B', 'C', 'D', 'S'];
      const SN = { H: 'H（体力）', A: 'A（攻撃）', B: 'B（防御）', C: 'C（特攻）', D: 'D（特防）', S: 'S（素早さ）' };
      const top = c => { let b = 'H'; for (const k of ST) if (c.stats[k] > c.stats[b]) b = k; return b; };
      const low = c => { let b = 'H'; for (const k of ST) if (c.stats[k] < c.stats[b]) b = k; return b; };
      for (const k of ST) add('st:top:' + k, `種族値でいちばん高いのは ${SN[k]}？`, c => rk(c) ? top(c) === k : false, 'sttop');
      for (const k of ST) add('st:low:' + k, `種族値でいちばん低いのは ${SN[k]}？`, c => rk(c) ? low(c) === k : false, 'stlow');
      for (const t of [450, 500, 550, 600, 700]) add('st:tot' + t, `合計種族値は ${t} 以上？`, c => rk(c) ? c.total >= t : false, 'sttot');
      add('mv:3', '専用技が3つある？', c => rk(c) ? (c.moves || []).length >= 3 : false, 'mv');
      add('dr', '夢特性がある？', c => rk(c) ? !!c.dream : false, 'mv');
    }

    /* --- 期（全界軌跡・松電・白鉄など） --- */
    const terms = [...new Set(cards.map(termOf).filter(x => x != null))].sort((a, b) => a - b);
    if (terms.length > 1) {
      for (const t of [1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 30]) if (t < terms[terms.length - 1]) add('tm:le' + t, `${t}期以前のキャラ？（期がある場合）`, c => { const x = termOf(c); return x == null ? null : x <= t; }, 'tm');
      for (const [v, n] of count(termOf)) if (n >= 6) add('tm:' + v, `${v}期のキャラ？`, c => { const x = termOf(c); return x == null ? null : x === v; }, 'tmx');
    }

    /* --- リア友（5ステータス方式） --- */
    if (srcs.some(isFive)) {
      const fv = isFive;
      for (const [v, n] of count(c => fv(c) ? c.team : null)) if (n >= 3) add('tmm:' + v, `所属は「${v}」？`, c => fv(c) ? (c.team ? c.team === v : null) : false, 'team');
      for (const p of ['INTs', '支社', '本部', '一交']) {
        const n = cards.filter(c => fv(c) && String(c.team || '').includes(p)).length;
        if (n >= 6) add('tmp:' + p, `所属に「${p}」が付く？`, c => fv(c) ? (c.team ? String(c.team).includes(p) : null) : false, 'team');
      }
      for (const [v, n] of count(c => fv(c) ? c.world : null)) if (n >= 5) add('wd:' + v, `世界は「${v}」？`, c => fv(c) ? (c.world ? c.world === v : null) : false, 'wd');
      add('lead', 'その期のリーダー？', c => fv(c) ? !!c.leader : false, 'lead');
      for (const h of [145, 150, 155, 160, 165, 170]) add('ht:' + h, `身長は ${h}cm 以上？`, c => Number.isFinite(c.height) && c.height > 0 ? c.height >= h : null, 'ht');
      for (const q of [90, 100, 110, 120, 140]) add('iq:' + q, `IQ は ${q} 以上？`, c => fv(c) ? (Number.isFinite(c.iq) ? c.iq >= q : null) : false, 'iq');
      const sNames = [...new Set(cards.filter(fv).flatMap(c => c.statNames || []))];
      const topS = c => c.statNames[c.five.indexOf(Math.max(...c.five))];
      const lowS = c => c.statNames[c.five.indexOf(Math.min(...c.five))];
      for (const s of sNames) add('fs:top:' + s, `能力値でいちばん高いのは「${s}」？`, c => fv(c) ? topS(c) === s : false, 'fstop');
      for (const s of sNames) add('fs:low:' + s, `能力値でいちばん低いのは「${s}」？`, c => fv(c) ? lowS(c) === s : false, 'fslow');
      for (const [v, n] of count(c => fv(c) && c.tags ? c.tags : null)) {
        const lb = (cards.find(c => c.tags && c.tags.includes(v)) || {}).tagLabel || 'タグ';
        if (n >= 3) add('tg:' + v, `${lb}に「${v}」がある？`, c => c.tags ? c.tags.includes(v) : false, 'tg');
      }
      const years = [...new Set(cards.map(debutYM).filter(Boolean).map(x => x[0]))].sort();
      for (const y of years) add('dy:' + y, `デビュー（登場）は ${y} 年？`, c => { const d = debutYM(c); return d ? d[0] === y : null; }, 'dy');
      for (const y of years) add('dh:' + y, `デビュー（登場）は ${y} 年の前半（1〜6月）？`, c => { const d = debutYM(c); return d ? d[0] === y && d[1] <= 6 : null; }, 'dy');
      for (const y of years) add('dl:' + y, `デビュー（登場）は ${y} 年の後半（7〜12月）？`, c => { const d = debutYM(c); return d ? d[0] === y && d[1] > 6 : null; }, 'dy');
    }

    // 質問ごとの答えを先に計算しておく
    for (const q of Q) q.v = cards.map(c => { try { const r = q.test(c); return r == null ? null : !!r; } catch (e) { return null; } });
    // 全員同じ答えになる質問は使わない
    return Q.filter(q => { const s = new Set(q.v.filter(x => x != null)); return s.size > 1; });
  }

  /* ---------- 推理 ---------- */
  // 答え: 1=はい 0.75=たぶんそう 0.5=わからない 0.25=たぶん違う 0=いいえ
  const ANSWERS = [
    { v: 1, label: 'はい' },
    { v: 0, label: 'いいえ' },
    { v: 0.5, label: 'わからない' },
    { v: 0.75, label: 'たぶんそう' },
    { v: 0.25, label: 'たぶん違う' },
  ];
  function likelihood(truth, a) {
    if (a === 0.5) return 1;
    if (truth == null) return 0.55;
    const want = a > 0.5;
    const sure = a === 1 || a === 0;
    if (truth === want) return 1;
    return sure ? 0.1 : 0.3;
  }
  const H2 = p => (p <= 0 || p >= 1) ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));

  function Engine(cards, opts = {}) {
    const all = buildQuestions(cards);
    const rnd = opts.random || Math.random;
    const g = {
      cards, questions: all, w: cards.map(() => 1), asked: [], rejected: new Set(), guesses: 0,
    };
    g.recompute = () => {
      g.w = cards.map((_, i) => g.rejected.has(i) ? 0 : 1);
      for (const { q, a } of g.asked) for (let i = 0; i < cards.length; i++) if (g.w[i]) g.w[i] *= likelihood(q.v[i], a);
    };
    g.ranking = (n = 5) => {
      const tot = g.w.reduce((a, b) => a + b, 0) || 1;
      return g.w.map((w, i) => ({ i, p: w / tot })).sort((a, b) => b.p - a.p).slice(0, n);
    };
    g.next = () => {
      const tot = g.w.reduce((a, b) => a + b, 0);
      if (!tot) return null;
      const askedIds = new Set(g.asked.map(x => x.q.id));
      // 同じ種類の質問が続きすぎないように
      const recentTags = g.asked.slice(-2).map(x => x.q.tag);
      // 全界軌跡とリア友がまだ混ざっているうちは、まずグループを聞く（種族値の質問などが急に来ないように）
      let rankW = 0;
      for (let i = 0; i < cards.length; i++) if (cards[i].schema !== 'five') rankW += g.w[i];
      const mixed = rankW / tot > 0.08 && rankW / tot < 0.92 && all.some(q => q.tag === 'grp' && !askedIds.has(q.id));
      const pick = onlyGrp => {
      const scored = [];
      for (const q of all) {
        if (askedIds.has(q.id)) continue;
        if (onlyGrp && q.tag !== 'grp') continue;
        let yes = 0, no = 0;
        for (let i = 0; i < cards.length; i++) {
          const w = g.w[i]; if (!w) continue;
          const t = q.v[i];
          if (t === true) yes += w; else if (t === false) no += w;
        }
        const known = yes + no;
        if (known <= 0) continue;
        const cover = known / tot;
        let s = H2(yes / known) * cover;
        if (recentTags.includes(q.tag)) s *= 0.8;
        if (s > 0.02) scored.push({ q, s });
      }
      return scored;
      };
      let scored = pick(mixed);
      if (!scored.length && mixed) scored = pick(false); // グループの質問で絞れなくなったら普通の質問へ
      if (!scored.length) return null;
      scored.sort((a, b) => b.s - a.s);
      // 上位から少しランダムに選ぶ（毎回同じ質問順にならないように）
      const top = scored.filter(x => x.s >= scored[0].s * 0.9).slice(0, 4);
      return top[Math.floor(rnd() * top.length)].q;
    };
    g.answer = (q, a) => {
      g.asked.push({ q, a });
      for (let i = 0; i < cards.length; i++) if (g.w[i]) g.w[i] *= likelihood(q.v[i], a);
    };
    g.undo = () => { const x = g.asked.pop(); g.recompute(); return x; };
    // 当てに行くか？
    g.shouldGuess = () => {
      const [a, b] = g.ranking(2);
      if (!a || a.p <= 0) return false;
      const n = g.asked.length;
      if (a.p >= 0.85) return true;
      if (n >= 18 && a.p >= 0.5 && a.p > (b ? b.p * 3 : 0)) return true;
      if (n >= 30 && a.p >= 0.25) return true;
      return false;
    };
    g.reject = i => { g.rejected.add(i); g.w[i] = 0; g.guesses++; };
    // 答えとデータが食い違った質問
    g.conflicts = i => g.asked.filter(({ q, a }) => a !== 0.5 && q.v[i] != null && q.v[i] !== (a > 0.5));
    return g;
  }

  window.AkiEngine = { Engine, buildQuestions, ANSWERS, yomiOf };

  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;

  /* =================== 画面 =================== */
  const { esc, cardHTML, FX, RARITY_COLORS } = window.Cards;
  const $ = s => document.querySelector(s);
  const KEY = 'ccgacha_aki_v1';
  const MAX_Q = 45;
  let rec = { plays: 0, wins: 0, best: null };
  try { rec = Object.assign(rec, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const saveRec = () => { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) {} };

  let CARDS = [], scope = 'all', G = null, curQ = null, guessI = -1, phase = 'start';
  const sfx = (k, ...a) => { try { window.SFX && SFX[k] && SFX[k](...a); } catch (e) {} };

  function pool() { return CARDS.filter(c => scope === 'all' || c.src === scope); }
  function groups() { const m = new Map(); for (const c of CARDS) if (!m.has(c.src)) m.set(c.src, c); return [...m.values()]; }

  function say(html, mood) {
    $('#akBubble').innerHTML = html;
    $('#akOrb').dataset.mood = mood || '';
    $('#akOrb b').textContent = { win: '★', sad: '…' }[mood] || '?';
    $('#akBubble').classList.remove('pop'); void $('#akBubble').offsetWidth; $('#akBubble').classList.add('pop');
  }
  function setBody(html) { $('#akBody').innerHTML = html; }

  function renderStart() {
    phase = 'start';
    const gs = groups();
    say(`キャラを<b>1人</b>思い浮かべてね。<br>質問に答えてくれたら、当ててみせるよ！`, 'idle');
    setBody(`
      <div class="ak-start">
        <label class="ak-scope">範囲 <select id="akSrc">
          <option value="all">全グループ（${CARDS.length}体）</option>
          ${gs.map(g => `<option value="${esc(g.src)}">${esc(g.mark)}（${CARDS.filter(c => c.src === g.src).length}体）</option>`).join('')}
        </select></label>
        <button class="btn ak-go" id="akGo" ${CARDS.length ? '' : 'disabled'}>${CARDS.length ? 'はじめる' : 'データを読み込み中…'}</button>
        <p class="ak-rec">${rec.plays ? `これまで ${rec.plays}回挑戦 · ${rec.wins}回当てた${rec.best ? ` · 最短 ${rec.best}問` : ''}` : 'ガチャに出てくる全キャラが対象です'}</p>
      </div>`);
    $('#akSrc').value = scope;
    $('#akSrc').onchange = e => { scope = e.target.value; };
    $('#akGo').onclick = start;
  }

  function start() {
    const cs = pool();
    if (!cs.length) return;
    G = Engine(cs);
    rec.plays++; saveRec();
    sfx('tap');
    ask();
  }

  function ask() {
    if (G.asked.length >= MAX_Q) return giveUp();
    if (G.shouldGuess()) return guess();
    curQ = G.next();
    if (!curQ) return G.ranking(1)[0].p > 0 ? guess() : giveUp();
    phase = 'ask';
    const n = G.asked.length + 1;
    say(`<small>質問 ${n}</small>${esc(curQ.text)}`, n > 12 ? 'think' : 'ask');
    setBody(`
      <div class="ak-ans">
        ${ANSWERS.map((a, i) => `<button class="ak-a a${i}" data-a="${a.v}">${a.label}</button>`).join('')}
      </div>
      <div class="ak-sub">
        <button class="link" id="akBack" ${G.asked.length ? '' : 'disabled'}>← ひとつ戻る</button>
        <span class="ak-meter" title="自信"><i style="width:${Math.round(G.ranking(1)[0].p * 100)}%"></i></span>
        <button class="link" id="akQuit">やめる</button>
      </div>`);
    for (const b of document.querySelectorAll('.ak-a')) b.onclick = () => { sfx('pop'); G.answer(curQ, +b.dataset.a); ask(); };
    $('#akBack').onclick = () => { if (!G.asked.length) return; G.undo(); sfx('slide'); ask(); };
    $('#akQuit').onclick = () => { if (confirm('やめて最初に戻りますか？')) renderStart(); };
  }

  function guess() {
    const top = G.ranking(1)[0];
    if (!top || top.p <= 0) return giveUp();
    guessI = top.i;
    const c = G.cards[guessI];
    phase = 'guess';
    sfx('charge');
    say(`ひらめいた！<br>思い浮かべているのは…`, 'think');
    setBody(`<div class="ak-guess"><div class="ak-card">${cardHTML(c)}</div>
      <p class="ak-name"><small>${esc(c.mark)} No.${esc(c.no)}</small><b>${esc(c.name)}</b>でしょ？</p>
      <div class="ak-ans two"><button class="ak-a a0" id="akYes">はい！</button><button class="ak-a a1" id="akNo">ちがう</button></div></div>`);
    setTimeout(() => sfx('reveal', 2), 250);
    $('#akYes').onclick = () => win(c);
    $('#akNo').onclick = () => {
      G.reject(guessI);
      sfx('slide');
      if (G.guesses >= 4 || G.asked.length >= MAX_Q) return giveUp();
      say('うーん、ちがったか…<br>もう少し質問させて！', 'sad');
      setTimeout(ask, 900);
    };
  }

  function win(c) {
    phase = 'end';
    const n = G.asked.length;
    rec.wins++;
    const best = !rec.best || n < rec.best;
    if (best) rec.best = n;
    saveRec();
    sfx('reveal', 4);
    FX.confetti(RARITY_COLORS.LR || ['#ffd23a', '#ff4f9a', '#4fd8ff'], 140);
    say(`やったー！ <b>${n}問</b>で当てたよ！${best ? '<br><em>最短記録！</em>' : ''}`, 'win');
    setBody(`<div class="ak-guess"><div class="ak-card">${cardHTML(c)}</div>
      <div class="ak-ans two"><button class="ak-a a0" id="akAgain">もう一回</button></div></div>`);
    $('#akAgain').onclick = renderStart;
  }

  function giveUp() {
    phase = 'end';
    sfx('open');
    say('まいった！ 降参…<br>だれを思い浮かべてたの？', 'sad');
    const cand = G.ranking(6).filter(x => x.p > 0.001).map(x => G.cards[x.i]);
    setBody(`<div class="ak-lose">
      ${cand.length ? `<p class="note">もしかしてこの中にいた？</p><div class="ak-cands">${cand.map(c => `<button class="ak-cand" data-id="${esc(c.id)}">${esc(c.name)}<small>${esc(c.mark)}</small></button>`).join('')}</div>` : ''}
      <input type="search" id="akWho" placeholder="名前を入れて教えて" autocomplete="off">
      <div class="ak-cands" id="akHits"></div>
      <div id="akWhy"></div>
      <div class="ak-ans two"><button class="ak-a a0" id="akAgain">もう一回</button></div></div>`);
    const show = id => {
      const i = G.cards.findIndex(c => c.id === id);
      if (i < 0) return;
      const c = G.cards[i];
      const bad = G.conflicts(i);
      $('#akWhy').innerHTML = `<div class="ak-why"><div class="ak-card sm">${cardHTML(c)}</div><div><p><b>${esc(c.name)}</b>だったのか！</p>
        ${bad.length ? `<p class="note">データと答えが食い違った質問：</p><ul>${bad.map(({ q, a }) => `<li>${esc(q.text)} → あなた「${a > 0.5 ? (a === 1 ? 'はい' : 'たぶんそう') : (a === 0 ? 'いいえ' : 'たぶん違う')}」／データ「${q.v[i] ? 'はい' : 'いいえ'}」</li>`).join('')}</ul>` : '<p class="note">答えはデータと合っていたよ。次は当てられるようにがんばる！</p>'}</div></div>`;
    };
    for (const b of document.querySelectorAll('.ak-cand')) b.onclick = () => show(b.dataset.id);
    const norm = s => hira(s).toLowerCase().replace(/[\s・]/g, '');
    $('#akWho').oninput = e => {
      const k = norm(e.target.value);
      const hits = k ? G.cards.filter(c => norm(c.name).includes(k) || norm(yomiOf(c)).includes(k)).slice(0, 8) : [];
      $('#akHits').innerHTML = hits.map(c => `<button class="ak-cand" data-id="${esc(c.id)}">${esc(c.name)}<small>${esc(c.mark)}</small></button>`).join('');
      for (const b of $('#akHits').querySelectorAll('.ak-cand')) b.onclick = () => show(b.dataset.id);
    };
    $('#akAgain').onclick = renderStart;
  }

  /* ---------- モード切り替え（言えるかな ⇄ アキネイター） ---------- */
  function setMode(m) {
    for (const b of document.querySelectorAll('.qm-btn')) b.classList.toggle('on', b.dataset.m === m);
    $('#qzMode').hidden = m !== 'quiz';
    $('#akMode').hidden = m !== 'aki';
    try { localStorage.setItem('ccgacha_qmode', m); } catch (e) {}
    if (m === 'aki' && phase === 'start') renderStart();
  }
  function init() {
    for (const b of document.querySelectorAll('.qm-btn')) b.onclick = () => { setMode(b.dataset.m); sfx('tap'); };
    let m = 'quiz';
    try { m = localStorage.getItem('ccgacha_qmode') || 'quiz'; } catch (e) {}
    setMode(m);
  }
  window.addEventListener('gacha:data', e => {
    CARDS = e.detail.cards || [];
    if (phase === 'start') renderStart();
  });
  function boot() {
    init();
    const cs = window.__gacha && window.__gacha.cards ? window.__gacha.cards() : [];
    if (cs.length) CARDS = cs;
    renderStart();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
