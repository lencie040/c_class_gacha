/* =========================================================
 * データ取得：スプレッドシート（CSV）とイラスト一覧（GitHub）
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
    text = text.replace(/^﻿/, '');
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
  function toObjects(rows) {
    const head = (rows[0] || []).map(h => h.trim());
    return rows.slice(1).map(r => {
      const o = {};
      head.forEach((h, i) => { if (h && !(h in o)) o[h] = (r[i] || '').trim(); });
      return o;
    });
  }

  /* ---------- 取得 ---------- */
  function withTimeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  }
  async function fetchSheet(src, nameCol) {
    const base = 'https://docs.google.com/spreadsheets/d/' + src.sheet.id;
    const gid = encodeURIComponent(src.sheet.gid || '0');
    const urls = [base + '/export?format=csv&gid=' + gid, base + '/gviz/tq?tqx=out:csv&gid=' + gid];
    let lastErr;
    for (const u of urls) {
      try {
        const r = await withTimeout(fetch(u, { cache: 'no-store' }), 15000);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const t = await r.text();
        if (t.includes(nameCol)) return t;
        throw new Error('列が見つかりません');
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('取得失敗');
  }
  async function fetchIllustList(src) {
    const il = src.illust;
    if (!il) return [];
    const u = `https://api.github.com/repos/${il.repo}/contents/${il.path}?ref=${encodeURIComponent(il.branch || 'main')}`;
    const r = await withTimeout(fetch(u, { headers: { Accept: 'application/vnd.github+json' } }), 15000);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (!Array.isArray(j)) throw new Error('形式エラー');
    return j.filter(x => x.type === 'file').map(x => x.name);
  }
  async function fetchSnapshot(src) {
    const v = '?t=' + Math.floor(Date.now() / 36e5); // 1時間単位でキャッシュを破棄
    const [c, i] = await Promise.allSettled([
      fetch('data/' + src.id + '.csv' + v).then(r => r.ok ? r.text() : Promise.reject(r.status)),
      fetch('data/' + src.id + '.illust.json' + v).then(r => r.ok ? r.json() : Promise.reject(r.status)),
    ]);
    return {
      csv: c.status === 'fulfilled' ? c.value : '',
      illust: i.status === 'fulfilled' ? (i.value.files || i.value) : [],
    };
  }

  /* ---------- イラスト ---------- */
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
  function illustUrl(src, file) {
    const il = src.illust;
    const path = il.path ? il.path.replace(/^\/|\/$/g, '') + '/' : '';
    return `https://raw.githubusercontent.com/${il.repo}/${il.branch || 'main'}/${path}${encodeURIComponent(file)}`;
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

  function rowToCard(src, cols, row, ilMap) {
    const g = k => (row[cols[k]] || '').trim();
    const stats = {};
    for (const k of STAT_KEYS) stats[k] = num(g(k));
    let total = num(g('total'));
    if (!Number.isFinite(total)) total = STAT_KEYS.reduce((a, k) => a + (stats[k] || 0), 0);
    const no = g('no');
    const rank = rankNum(g('rank'));
    const il = ilMap.get(no);
    return {
      id: src.id + ':' + no,
      src: src.id,
      owner: src.owner,
      ownerColor: src.color,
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
    };
  }

  function buildSource(src, csv, illust) {
    const cols = Object.assign({}, CFG.columns, src.columns || {});
    const rows = toObjects(parseCSV(csv || ''));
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
      const c = rowToCard(src, cols, row, ilMap);
      if (!c.hasStats) { stat.noStats++; continue; }
      if (!c.rarity) { stat.noRank++; continue; }
      cards.push(c);
    }
    // 色違い：元キャラにくっつける
    let shinies = 0;
    for (const c of cards) {
      const row = shinyRows.get(c.no);
      if (!row) continue;
      const s = rowToCard(src, cols, row, ilMap);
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

  /* ---------- 公開API ---------- */
  const cacheKey = id => 'ccg_src_' + id;

  async function load(onUpdate) {
    const sources = CFG.sources.filter(s => s.enabled !== false);
    const state = {};
    const emit = () => {
      const cards = [], meta = {};
      for (const s of sources) {
        const st = state[s.id];
        if (!st) continue;
        const b = buildSource(s, st.csv, st.illust);
        cards.push(...b.cards);
        meta[s.id] = Object.assign({ owner: s.owner, color: s.color, at: st.at, live: st.live, error: st.error }, b.stat);
      }
      onUpdate({ cards, meta });
    };

    // 1) 保存データ or スナップショット
    await Promise.all(sources.map(async s => {
      let c = null;
      try { c = JSON.parse(LS.get(cacheKey(s.id)) || 'null'); } catch (e) { c = null; }
      if (c && c.csv) { state[s.id] = { csv: c.csv, illust: c.illust || [], at: c.at, live: false }; return; }
      const snap = await fetchSnapshot(s);
      state[s.id] = { csv: snap.csv, illust: snap.illust, at: null, live: false };
    }));
    emit();

    // 2) 最新を取得
    await Promise.all(sources.map(async s => {
      const cols = Object.assign({}, CFG.columns, s.columns || {});
      const [csv, il] = await Promise.allSettled([fetchSheet(s, cols.name), fetchIllustList(s)]);
      const st = state[s.id];
      if (csv.status === 'fulfilled') { st.csv = csv.value; st.live = true; st.at = Date.now(); st.error = null; }
      else st.error = 'シート取得失敗';
      if (il.status === 'fulfilled') st.illust = il.value;
      if (csv.status === 'fulfilled' || il.status === 'fulfilled') {
        LS.set(cacheKey(s.id), JSON.stringify({ csv: st.csv, illust: st.illust, at: st.at || Date.now() }));
      }
    }));
    emit();
  }

  window.GachaData = { load, parseCSV, toObjects, buildSource, illustMap };
})();
