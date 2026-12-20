/* =========================================================
 * データ取得
 *  - lencie：スプレッドシート（CSV）＋ oc_zukan のイラスト一覧
 *  - リア友：各サイトが読んでいるデータ（GAS の JSON / CSV）
 * 1) まず手元の保存データ or 同梱スナップショットで即表示
 * 2) 裏で最新データを取りに行き、取れたら差し替え
 * ========================================================= */
(function () {
  const CFG = window.GACHA_CONFIG;
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 容量超過などは無視 */ } },
  };

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    const rows = [];
    let row = [], f = '', q = false;
    text = String(text).replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { f += '"'; i++; } else q = false;
        } else f += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(f); rows.push(row); row = []; f = '';
      } else f += ch;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function tableToObjects(head, rows) {
    head = head.map(h => String(h ?? '').trim());
    return rows.map(r => {
      const o = {};
      head.forEach((h, i) => { if (h && !(h in o)) o[h] = String(r[i] ?? '').trim(); });
      return o;
    });
  }
  /* 取得した文字列 → 行オブジェクトの配列（列名: 値） */
  function rowsFrom(format, text) {
    if (format === 'csv') {
      const rows = parseCSV(text);
      return tableToObjects(rows[0] || [], rows.slice(1));
    }
    if (format === 'polaris-cast') {
      // Project:Polaris の cast.js（window.PolarisRoster=[...]）
      const a = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
      return a.map(c => {
        const o = {
          '番号': c.no, '名前': c.name, '読み': c.kana, '誕生日': c.birth, '身長': String(c.height || '').replace(/cm$/i, ''),
          '画像URL': c.art ? new URL(c.art, 'https://polaris.goyoota.workers.dev/').href : '', 'ひとこと': c.quote, '説明': c.bio,
          '色': c.color, 'テーマソング': c.track,
        };
        (Array.isArray(c.stats) ? c.stats : []).forEach((v, i) => { o['@stat' + i] = v; });
        for (const k in o) o[k] = String(o[k] ?? '').trim();
        return o;
      });
    }
    const j = JSON.parse(text);
    if (format === 'gas-table') {
      const t = (j.data && j.data.members) || j.members || j;
      return tableToObjects(t.cols || [], t.rows || []);
    }
    if (format === 'gas-characters') {
      const names = CFG.five.stats;
      const leaders = new Set((j.generations || []).filter(g => g.leader).map(g => g.ki + '|' + g.leader));
      return (j.characters || []).map(c => {
        const o = {
          '番号': c.no, '期': c.ki != null && c.ki !== '' ? c.ki + '期' : '', '所属': c.team, '名前': c.name, '読み': c.yomi,
          '登場': c.added, '誕生日': c.month ? `${c.month}月${c.day}日` : '', '身長': c.height,
          'リーダー': leaders.has(c.ki + '|' + c.name) ? '1' : '', 'IQ': c.iq, '合計能力値': c.total, '画像URL': c.image, 'ひとこと': c.hitokoto, '説明': c.description,
        };
        names.forEach((n, i) => { o[n] = Array.isArray(c.stats) ? c.stats[i] : ''; });
        for (const k in o) o[k] = String(o[k] ?? '').trim();
        return o;
      });
    }
    throw new Error('未対応の形式: ' + format);
  }

  /* ---------- 取得 ---------- */
  function withTimeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  }
  async function fetchSource(src) {
    let lastErr;
    const list = (src.fetch || []).filter(f => f.browser !== false); // browser:false はGitHub Actionsだけで取得（CORSで読めないもの）
    if (!list.length) { const e = new Error('snapshot-only'); e.snapshotOnly = true; throw e; }
    for (const f of list) {
      try {
        const r = await withTimeout(fetch(f.url, { cache: 'no-store' }), 20000);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const text = await r.text();
        if (f.check && !text.includes(f.check)) throw new Error('形式が違います');
        rowsFrom(f.format, text); // 読めるか確認
        return { format: f.format, text };
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('取得先がありません');
  }
  async function fetchIllustList(src) {
    const il = src.illust;
    if (!il) return [];
    const u = `https://api.github.com/repos/${il.repo}/contents/${encPath(il.path)}?ref=${encodeURIComponent(il.branch || 'main')}`;
    const r = await withTimeout(fetch(u, { headers: { Accept: 'application/vnd.github+json' } }), 15000);
    if (r.status === 404) return []; // フォルダがまだ無い
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (!Array.isArray(j)) throw new Error('形式エラー');
    return j.filter(x => x.type === 'file').map(x => x.name);
  }
  async function fetchSnapshot(src) {
    try {
      const r = await fetch('data/' + src.id + '.json?t=' + Math.floor(Date.now() / 36e5));
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; }
  }

  /* ---------- 画像URL ---------- */
  const EXT_PRI = { png: 0, webp: 1, jpg: 2, jpeg: 2, gif: 3, svg: 4 };
  function illustMap(names) {
    const best = new Map();
    for (const n of names || []) {
      const m = n.match(/^(.+)\.([a-z0-9]+)$/i);
      if (!m) continue;
      const ext = m[2].toLowerCase();
      if (!(ext in EXT_PRI)) continue;
      const key = m[1];
      if (/_\d+$/.test(key)) continue; // 0001_2 などの差分は使わない
      const cur = best.get(key);
      if (!cur || EXT_PRI[ext] < cur.p) best.set(key, { n, p: EXT_PRI[ext] });
    }
    return best;
  }
  function encPath(p) { return String(p || '').replace(/^\/|\/$/g, '').split('/').map(encodeURIComponent).join('/'); }
  function illustUrl(src, file) {
    const il = src.illust;
    const path = il.path ? encPath(il.path) + '/' : '';
    return `https://raw.githubusercontent.com/${il.repo}/${il.branch || 'main'}/${path}${encodeURIComponent(file)}`;
  }
  /* シートに書かれた画像URLを、そのまま表示できる形に（各サイトと同じ変換） */
  function imgUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    const hl = u.match(/^=?\s*(?:HYPERLINK|IMAGE)\(\s*"([^"]+)"/i); if (hl) u = hl[1];
    let m = u.match(/^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+?)(?:\?.*)?$/i);
    if (m) return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`;
    m = u.match(/(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=|thumbnail\?(?:.*&)?id=)|googleusercontent\.com\/d\/)([\w-]{10,})/i);
    if (m) return `https://lh3.googleusercontent.com/d/${m[1]}=w720`;
    if (/^https?:\/\/(?:www\.)?dropbox\.com\//i.test(u)) return u.replace(/([?&])dl=0/, '$1raw=1');
    return /^https?:\/\//i.test(u) ? u : '';
  }

  /* ---------- カード化 ---------- */
  const num = v => {
    const s = String(v ?? '').normalize('NFKC').replace(/,/g, '').trim();
    if (s === '' || s === '-') return NaN;
    return Number(s);
  };
  const rankNum = v => {
    const m = String(v ?? '').normalize('NFKC').match(/\d+/);
    return m ? parseInt(m[0], 10) : NaN;
  };
  function rarityOf(rank) {
    const r = CFG.rarities.find(x => rank >= x.min && rank <= x.max);
    return r ? r.key : null;
  }
  const STAT_KEYS = ['H', 'A', 'B', 'C', 'D', 'S'];
  const srcBase = src => ({ src: src.id, owner: src.owner, mark: src.mark || src.owner, ownerColor: src.color, palette: src.palette || null, schema: src.schema || 'rank', own: !!src.own });

  /* ===== 種族値＋ランク方式（lencie） ===== */
  function rankRowToCard(src, cols, row, ilMap) {
    const g = k => (row[cols[k]] || '').trim();
    const stats = {};
    for (const k of STAT_KEYS) stats[k] = num(g(k));
    let total = num(g('total'));
    if (!Number.isFinite(total)) total = STAT_KEYS.reduce((a, k) => a + (stats[k] || 0), 0);
    const no = g('no');
    const rank = rankNum(g('rank'));
    const il = ilMap.get(no);
    return Object.assign(srcBase(src), {
      id: src.id + ':' + no,
      no,
      name: g('name'),
      yomi: g('yomi'),
      rank,
      rankLabel: CFG.rankLabels[rank] || (rank > 0 ? String(rank) : '?'),
      rarity: rarityOf(rank),
      stats, total,
      hasStats: STAT_KEYS.every(k => Number.isFinite(stats[k])) && total > 0,
      types: g('type').split(/[／\/・,、]/).map(s => s.trim()).filter(Boolean),
      colors: [g('color1'), g('color2'), g('color3')].filter(Boolean),
      kanji: g('kanji'),
      tribe: g('tribe'), faction: g('faction'), birthday: g('birthday'),
      worldGroup: g('worldGroup'),
      worlds: [g('world1'), g('world2'), g('world3')].filter(Boolean),
      debut: g('debut'), term: g('term'),
      traits: [g('trait1'), g('trait2')].filter(Boolean),
      dream: g('dream'),
      moves: [g('move1'), g('move2'), g('move3')].filter(Boolean),
      img: il ? illustUrl(src, il.n) : null,
    });
  }

  function buildRankSource(src, rows, illust) {
    const cols = Object.assign({}, CFG.columns, src.columns || {});
    const ilMap = illustMap(illust);
    const sfx = CFG.shinySuffix || '[CC]';
    const cards = [], shinyRows = new Map();
    const stat = { rows: 0, noStats: 0, excluded: 0, noRank: 0 };
    for (const row of rows) {
      const name = (row[cols.name] || '').trim(), no = (row[cols.no] || '').trim();
      if (!name || !no) continue;
      stat.rows++;
      if ((CFG.excludeNo || []).some(re => re.test(no))) { stat.excluded++; continue; }
      if (no.endsWith(sfx)) { shinyRows.set(no.slice(0, -sfx.length), row); continue; }
      const c = rankRowToCard(src, cols, row, ilMap);
      if (!c.hasStats) { stat.noStats++; continue; }
      if (!c.rarity) { stat.noRank++; continue; }
      cards.push(c);
    }
    // 色違い：元キャラにくっつける
    let shinies = 0;
    for (const c of cards) {
      const row = shinyRows.get(c.no);
      if (!row) continue;
      const s = rankRowToCard(src, cols, row, ilMap);
      const sh = Object.assign({}, c);
      for (const k of ['name', 'yomi', 'kanji', 'tribe', 'faction', 'debut']) if (s[k]) sh[k] = s[k];
      for (const k of ['colors', 'types', 'traits', 'moves', 'worlds']) if (s[k].length) sh[k] = s[k];
      sh.name = sh.name.split(sfx).join('').trim() || c.name;
      if (s.hasStats) { sh.stats = s.stats; sh.total = s.total; }
      if (s.dream) sh.dream = s.dream;
      sh.id = s.id;
      sh.no = s.no;
      sh.isShiny = true;
      sh.baseId = c.id;
      sh.img = s.img || c.img;
      sh.imgTinted = !s.img && !!c.img; // 色違い絵が無いときは元絵を色変えして使う
      c.shiny = sh;
      shinies++;
    }
    stat.cards = cards.length;
    stat.shinies = shinies;
    stat.illust = cards.filter(c => c.img).length;
    return { cards, stat };
  }

  /* ===== 5ステータス＋IQ方式（リア友） ===== */
  function buildFiveSource(src, rows, illust) {
    const F = CFG.five;
    const cols = Object.assign({}, F.columns, src.columns || {});
    const pick = (row, key) => {
      const c = cols[key];
      if (!c) return '';
      for (const k of [].concat(c)) { const v = row[k]; if (v != null && String(v).trim() !== '') return String(v).trim(); }
      return '';
    };
    const stat = { rows: 0, noStats: 0, excluded: 0, noRank: 0, shinies: 0 };
    const cards = [];
    const seen = new Set();
    // イラスト置き場（GitHub のフォルダ）：ファイル名は 番号（1 / 01 / 001 / 0001）かキャラ名
    const ilMap = src.illust ? illustMap(illust) : null;
    const ilFind = (no, name) => {
      if (!ilMap) return null;
      const keys = [no, name];
      if (/^\d+$/.test(no)) for (const w of [2, 3, 4]) keys.push(no.padStart(w, '0'));
      for (const k of keys) { const f = ilMap.get(k); if (f) return illustUrl(src, f.n); }
      return null;
    };
    const L = CFG.rankLabels;
    const cell = (row, c) => [].concat(c || []).map(k => String(row[k] ?? '').trim()).filter(x => x && x !== '-');
    for (const row of rows) {
      const name = pick(row, 'name');
      if (!name) continue;
      stat.rows++;
      const names = src.stats || F.stats;
      const vals = names.map((n, i) => num(row[n] != null && row[n] !== '' ? row[n] : row['@stat' + i]));
      const useIq = src.iq !== false;
      const iq = useIq ? num(pick(row, 'iq')) : null;
      if (!vals.every(Number.isFinite) || (useIq && !Number.isFinite(iq))) { stat.noStats++; continue; }
      const sum5 = vals.reduce((a, b) => a + b, 0);
      let total = num(pick(row, 'total'));
      if (!Number.isFinite(total)) total = useIq ? sum5 * iq / 100 : sum5;
      let no = pick(row, 'no') || String(stat.rows);
      while (seen.has(no)) no += '_';
      seen.add(no);
      const parts = name.split(/[\s　]+/);
      const term = pick(row, 'term');
      const rankName = String(pick(row, 'rank')).normalize('NFKC').trim().toUpperCase();
      const rank = L.indexOf(rankName);
      cards.push(Object.assign(srcBase(src), {
        id: src.id + ':' + no,
        no,
        name,
        yomi: pick(row, 'yomi').replace(/　/g, ' '),
        five: vals,
        statNames: names,
        iq, sum5, total,
        totalLabel: src.totalLabel || '総合評価',
        team: pick(row, 'team'),
        term: /^\d+$/.test(term) ? term + '期' : term,
        world: pick(row, 'world'),
        debut: pick(row, 'debut'),
        birthday: pick(row, 'birthday'),
        height: num(pick(row, 'height')),
        quote: pick(row, 'quote'),
        desc: pick(row, 'desc'),
        leader: row['リーダー'] === '1',
        kanji: (parts[1] || parts[0] || '？').charAt(0),
        colors: [], types: [],
        rankName: rank > 0 ? rankName : '',
        rank: rank > 0 ? rank : 0,
        tags: src.tags ? cell(row, src.tags.cols) : null,
        tagLabel: src.tags ? src.tags.label : '',
        extra: (src.details || []).map(([label, c, sep]) => [label, cell(row, c).join(sep || ' / ')]).filter(x => x[1]),
        img: imgUrl(pick(row, 'img')) || ilFind(no, name) || null,
      }));
    }
    // ステータスのバーの上限
    let max = src.statMax;
    if (!Number.isFinite(max)) max = Math.max(1000, Math.ceil(Math.max(0, ...cards.flatMap(c => c.five)) / 500) * 500);
    // レア度：グループ内の総合評価の順位で決める
    const share = F.rarityShare;
    const order = CFG.rarities.map(r => r.key); // LR → N
    const sorted = cards.slice().sort((a, b) => b.total - a.total);
    const n = sorted.length;
    sorted.forEach((c, i) => {
      const p = (i + 0.5) / n;
      let acc = 0, key = order[order.length - 1];
      for (const k of order) { acc += share[k] || 0; if (p <= acc) { key = k; break; } }
      if (src.rankRarity && c.rankName && order.includes(src.rankRarity[c.rankName])) key = src.rankRarity[c.rankName];
      if (c.leader && src.leaderRarity && order.indexOf(src.leaderRarity) < order.indexOf(key)) key = src.leaderRarity;
      const ov = src.rarityOverride && src.rarityOverride[c.name];
      if (ov && order.includes(ov)) key = ov;
      c.rarity = key;
      c.place = i + 1;
      c.rankLabel = c.mark;
      c.statMax = max;
    });
    stat.cards = cards.length;
    stat.illust = cards.filter(c => c.img).length;
    return { cards, stat };
  }

  function buildSource(src, snap) {
    let rows = [];
    try { rows = snap && snap.text ? rowsFrom(snap.format, snap.text) : []; } catch (e) { rows = []; }
    return (src.schema === 'five') ? buildFiveSource(src, rows, snap && snap.illust) : buildRankSource(src, rows, snap && snap.illust);
  }

  /* ---------- 公開API ---------- */
  const cacheKey = id => 'ccg_src2_' + id;

  async function load(onUpdate) {
    const sources = CFG.sources.filter(s => s.enabled !== false);
    const state = {};
    const emit = () => {
      const cards = [], meta = {};
      for (const s of sources) {
        const st = state[s.id];
        if (!st) continue;
        const b = buildSource(s, st);
        cards.push(...b.cards);
        meta[s.id] = Object.assign({ owner: s.owner, mark: s.mark, color: s.color, site: s.site, schema: s.schema || 'rank', at: st.at, live: st.live, error: st.error }, b.stat);
      }
      onUpdate({ cards, meta });
    };

    // 1) 保存データ or スナップショット
    await Promise.all(sources.map(async s => {
      let c = null;
      try { c = JSON.parse(LS.get(cacheKey(s.id)) || 'null'); } catch (e) { c = null; }
      if (!c || !c.text) c = await fetchSnapshot(s);
      state[s.id] = c && c.text
        ? { format: c.format, text: c.text, illust: c.illust || [], at: c.at || null, live: false }
        : { format: 'csv', text: '', illust: [], at: null, live: false };
    }));
    emit();

    // 2) 最新を取得
    await Promise.all(sources.map(async s => {
      const [d, il] = await Promise.allSettled([fetchSource(s), fetchIllustList(s)]);
      const st = state[s.id];
      if (d.status === 'fulfilled') { st.format = d.value.format; st.text = d.value.text; st.live = true; st.at = Date.now(); st.error = null; }
      else st.error = d.reason && d.reason.snapshotOnly ? null : 'データ取得失敗';
      if (il.status === 'fulfilled') st.illust = il.value;
      if (d.status === 'fulfilled' || il.status === 'fulfilled') {
        LS.set(cacheKey(s.id), JSON.stringify({ format: st.format, text: st.text, illust: st.illust, at: st.at || Date.now() }));
      }
    }));
    emit();
  }

  window.GachaData = { load, parseCSV, rowsFrom, buildSource, illustMap, imgUrl };
})();
