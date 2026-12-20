/* =========================================================
 * C組ガチャ 本体
 * ========================================================= */
(function () {
  const CFG = window.GACHA_CONFIG;
  const { esc, cardHTML, miniHTML, backHTML, attachTilt, FX, level, RARITY_COLORS } = window.Cards;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const RAR = CFG.rarities;
  const RBY = Object.fromEntries(RAR.map(r => [r.key, r]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ===================== セーブ ===================== */
  const SAVE_KEY = 'ccgacha_save_v1';
  const fresh = () => ({ v: 1, pt: 0, ptEarned: 0, unlocked: {}, owned: {}, first: {}, pulls: 0, history: [], opt: { sound: true, quick: false }, created: Date.now() });
  let S = fresh();
  let needEarnedMigration = false;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      needEarnedMigration = typeof o.ptEarned !== 'number'; // 累計ptが無い古い記録
      S = Object.assign(fresh(), o);
    }
  } catch (e) { /* 壊れていたら新規 */ }
  S.opt = Object.assign({ sound: true, quick: false }, S.opt || {});
  S.unlocked = S.unlocked || {};
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { toast('保存できませんでした（ブラウザの設定を確認してください）'); } }

  /* ===================== データ ===================== */
  let CARDS = [];               // 通常カード（色違いは card.shiny に）
  const BYID = new Map();       // 通常＋色違い
  let POOL = {}, RATES = {}, META = {}, SHINIES = [];
  let dataReady = false;

  function setData({ cards, meta }) {
    CARDS = cards;
    META = meta;
    BYID.clear();
    SHINIES = [];
    POOL = Object.fromEntries(RAR.map(r => [r.key, []]));
    for (const c of cards) {
      BYID.set(c.id, c);
      POOL[c.rarity].push(c);
      if (c.shiny) { BYID.set(c.shiny.id, c.shiny); SHINIES.push(c.shiny); }
    }
    const tw = RAR.reduce((a, r) => a + POOL[r.key].length * r.weight, 0);
    RATES = Object.fromEntries(RAR.map(r => [r.key, tw ? POOL[r.key].length * r.weight / tw : 0]));
    dataReady = cards.length > 0;
    if (dataReady && needEarnedMigration) {
      needEarnedMigration = false;
      // 以前の記録：被った枚数から累計獲得ptを計算
      let e = 0;
      for (const [id, n] of Object.entries(S.owned)) { const c = BYID.get(id); if (c && n > 1) e += (n - 1) * dupPt(c); }
      S.ptEarned = Math.max(e, S.pt);
      checkUnlocks();
      save();
    }
    renderAll();
    window.dispatchEvent(new CustomEvent('gacha:data', { detail: { cards } }));
  }

  /* ===================== 抽選 ===================== */
  function rand() {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] / 4294967296;
  }
  function drawRarity(minLevel) {
    const cands = RAR.filter(r => level(r.key) >= minLevel && POOL[r.key].length);
    if (!cands.length) return drawRarity(0);
    const tw = cands.reduce((a, r) => a + POOL[r.key].length * r.weight, 0);
    let x = rand() * tw;
    for (const r of cands) { x -= POOL[r.key].length * r.weight; if (x < 0) return r.key; }
    return cands[cands.length - 1].key;
  }
  const forced = []; // 演出確認用（コンソールから __gacha.force('LR', true)）
  function drawCard(minLevel = 0) {
    const f = forced.shift();
    if (f && POOL[f.r] && POOL[f.r].length) {
      const l = POOL[f.r].filter(c => (!f.shiny || c.shiny) && (!f.src || c.src === f.src));
      const c = (l.length ? l : POOL[f.r])[Math.floor(rand() * (l.length || POOL[f.r].length))];
      return f.shiny && c.shiny ? c.shiny : c;
    }
    const list = POOL[drawRarity(minLevel)];
    const c = list[Math.floor(rand() * list.length)];
    if (c.shiny && rand() < CFG.shinyRate) return c.shiny;
    return c;
  }
  function dupPt(c) { return RBY[c.rarity].dupPt * (c.isShiny ? (CFG.shinyDupMultiplier || 1) : 1); }

  /* 未所持キャラ確定：持っていないキャラの中からレア度の重みで抽選 */
  const unownedPool = () => CARDS.filter(c => !S.owned[c.id]);
  function drawNew() {
    const list = unownedPool();
    if (!list.length) return drawCard(0);
    const by = {};
    for (const c of list) (by[c.rarity] = by[c.rarity] || []).push(c);
    const tw = RAR.reduce((a, r) => a + (by[r.key] ? by[r.key].length * r.weight : 0), 0);
    let x = rand() * tw, l = list;
    for (const r of RAR) { if (!by[r.key]) continue; x -= by[r.key].length * r.weight; if (x < 0) { l = by[r.key]; break; } }
    const c = l[Math.floor(rand() * l.length)];
    if (c.shiny && !S.owned[c.shiny.id] && rand() < CFG.shinyRate) return c.shiny;
    return c;
  }

  /* 解禁 */
  const isUnlocked = p => !p.unlock || !!S.unlocked[p.id] || S.ptEarned >= p.unlock;
  let justUnlocked = [];
  function checkUnlocks() {
    for (const p of CFG.pulls) {
      if (p.unlock && !S.unlocked[p.id] && S.ptEarned >= p.unlock) { S.unlocked[p.id] = true; justUnlocked.push(p); }
    }
  }
  function pullState(p) {
    if (!isUnlocked(p)) return { ok: false, why: 'lock', need: p.unlock - S.ptEarned };
    if (p.cost && S.pt < p.cost) return { ok: false, why: 'pt', need: p.cost - S.pt };
    if (p.newOnly && dataReady) {
      const left = unownedPool().length;
      if (!left) return { ok: false, why: 'comp' };
      if (left < p.n) return { ok: false, why: 'few', left };
    }
    return { ok: true };
  }

  function pull(def) {
    if (Op.busy && !Op.inResult) return;
    if (!dataReady) { toast('データを読み込み中です…'); return; }
    const st = pullState(def);
    if (!st.ok) {
      toast(st.why === 'lock' ? `累計${def.unlock}ptで解禁されます（あと${st.need}pt）` : st.why === 'pt' ? `ptが足りません（あと${st.need}pt）` : st.why === 'few' ? `未所持が残り${st.left}体のため、${def.n}連は引けません（未所持キャラ確定で引いてください）` : 'もう全員持っています！');
      return;
    }
    SFX.unlock();
    S.pt -= def.cost || 0;
    const g = def.guarantee ? level(def.guarantee) : -1;
    let got = false;
    const res = [];
    for (let i = 0; i < def.n; i++) {
      const min = (g >= 0 && i === def.n - 1 && !got) ? g : 0;
      const c = def.newOnly ? drawNew() : drawCard(min);
      if (level(c.rarity) >= g) got = true;
      const isNew = !S.owned[c.id];
      S.owned[c.id] = (S.owned[c.id] || 0) + 1;
      if (isNew) S.first[c.id] = Date.now();
      const pt = isNew ? 0 : dupPt(c);
      S.pt += pt;
      S.ptEarned += pt;
      res.push({ c, isNew, pt });
    }
    checkUnlocks();
    S.pulls += def.n;
    S.history.unshift({ t: Date.now(), n: def.n, ids: res.map(r => r.c.id) });
    S.history.length = Math.min(S.history.length, 80);
    save();
    showPt(S.pt - res.reduce((a, r) => a + r.pt, 0));
    Op.play(res, def);
  }

  /* ===================== pt表示 ===================== */
  let shownPt = S.pt;
  function showPt(v, anim) {
    const el = $('#ptVal');
    if (!anim) { shownPt = v; el.textContent = v.toLocaleString(); return; }
    const from = shownPt, to = v, t0 = performance.now(), d = 700;
    shownPt = v;
    const step = t => {
      const k = Math.min(1, (t - t0) / d);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))).toLocaleString();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    $('.pt-box').classList.remove('bump'); void $('.pt-box').offsetWidth; $('.pt-box').classList.add('bump');
  }

  /* ===================== パック ===================== */
  function packHTML(tier, n, newOnly) {
    return `<div class="pack${newOnly ? ' newonly' : ''}" data-tier="${tier}">${newOnly ? '<div class="pk-ribbon">未所持確定</div>' : ''}
  <div class="pk-top"><div class="pk-crimp"></div><div class="pk-notch">▶ OPEN</div></div>
  <div class="pk-cut"></div>
  <div class="pk-body">
    <div class="pk-foil"></div><div class="pk-sheen"></div>
    <div class="pk-logo"><small>CLASS C ORIGINAL CHARACTERS</small><b><i>C</i>組ガチャ</b><span>TRADING CARD PACK</span></div>
    <div class="pk-emblem"><span>C</span></div>
    <div class="pk-cards">${n ? n + ' CARD' + (n > 1 ? 'S' : '') : 'BOOSTER'}</div>
  </div>
  <div class="pk-crimp pk-bottom"></div>
</div>`;
  }

  /* ===================== 開封演出 ===================== */
  const Op = (() => {
    const ov = $('#opening'), stage = $('#opStage'), guide = $('#opGuide'), counter = $('#opCounter'), cutinEl = $('#opCutin');
    let skip = false, waiters = [];
    const api = { busy: false, inResult: false };

    function wait(ms) {
      return new Promise(res => {
        if (skip) return res();
        const done = () => { clearTimeout(t); waiters = waiters.filter(w => w !== done); res(); };
        const t = setTimeout(done, ms);
        waiters.push(done);
      });
    }
    function tap(autoMs) {
      return new Promise(res => {
        if (skip) return res();
        let t;
        const done = () => { clearTimeout(t); ov.removeEventListener('optap', done); waiters = waiters.filter(w => w !== done); res(); };
        ov.addEventListener('optap', done);
        if (autoMs) t = setTimeout(done, autoMs);
        waiters.push(done);
      });
    }
    ov.addEventListener('pointerup', e => {
      if (e.target.closest('.op-skip,.op-result')) return;
      ov.dispatchEvent(new Event('optap'));
    });
    document.addEventListener('keydown', e => {
      if (ov.hidden || api.inResult) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); ov.dispatchEvent(new Event('optap')); }
      if (e.key === 'Escape') doSkip();
    });
    function doSkip() { skip = true; waiters.slice().forEach(f => f()); }
    $('#opSkip').addEventListener('click', doSkip);

    function say(t) { guide.textContent = t || ''; guide.classList.toggle('on', !!t); }
    function flash(color = '#fff', strong) {
      const f = ov.querySelector('.op-flash');
      f.style.setProperty('--fc', color);
      f.classList.remove('go', 'strong'); void f.offsetWidth;
      f.classList.add('go'); if (strong) f.classList.add('strong');
    }
    function shake(cls = 'shake') { ov.classList.remove(cls); void ov.offsetWidth; ov.classList.add(cls); }
    const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r]; };

    function preload(res) {
      return Promise.all(res.map(r => new Promise(ok => {
        const u = r.c.img; if (!u) return ok();
        const i = new Image(); i.onload = i.onerror = ok; i.src = u;
      })));
    }

    /* --- パックを破る --- */
    function tearInteract(pack) {
      return new Promise(res => {
        if (skip) return res();
        let sx = null, prog = 0, moved = 0;
        const w = () => pack.getBoundingClientRect().width;
        const down = e => { sx = e.clientX; moved = 0; prog = 0; pack.setPointerCapture?.(e.pointerId); };
        const move = e => {
          if (sx == null) return;
          moved = Math.max(moved, Math.abs(e.clientX - sx));
          prog = Math.max(0, Math.min(1, (e.clientX - sx) / (w() * 0.8)));
          pack.style.setProperty('--tear', prog);
          if (prog >= 1) finish();
        };
        const up = () => {
          if (sx == null) return;
          sx = null;
          if (moved < 10 || prog > 0.45) finish();
          else { pack.style.setProperty('--tear', 0); }
        };
        const ovTap = e => { if (!pack.contains(e.target) && !e.target.closest('.op-skip')) finish(); };
        function finish() {
          pack.removeEventListener('pointerdown', down);
          pack.removeEventListener('pointermove', move);
          pack.removeEventListener('pointerup', up);
          ov.removeEventListener('pointerup', ovTap);
          waiters = waiters.filter(x => x !== finish);
          pack.style.setProperty('--tear', 1);
          res();
        }
        pack.addEventListener('pointerdown', down);
        pack.addEventListener('pointermove', move);
        pack.addEventListener('pointerup', up);
        ov.addEventListener('pointerup', ovTap);
        waiters.push(finish);
      });
    }

    const TIER_COLOR = ['#7fb8ff', '#ffd23a', '#ff7ad1'];
    async function packPhase(res, top, def) {
      let end = top >= 4 ? 2 : top >= 3 ? 1 : (top >= 2 && rand() < 0.45 ? 1 : 0);
      let start = end;
      if (end === 2) start = rand() < 0.4 ? 2 : (rand() < 0.5 ? 1 : 0);
      else if (end === 1 && top >= 3) start = rand() < 0.5 ? 1 : 0;

      stage.innerHTML = `<div class="op-pack-wrap">${packHTML(start, res.length, def && def.newOnly)}</div>`;
      const wrap = stage.firstElementChild, pack = wrap.firstElementChild;
      await sleep(30);
      wrap.classList.add('in');
      SFX.whoosh();
      await wait(650);
      say('パックの上を 左→右 になぞって開封！');
      await tearInteract(pack);
      say('');
      if (skip) return;
      if (end > start) {
        pack.classList.add('rumble');
        SFX.charge(top);
        await wait(700);
        for (let t = start + 1; t <= end; t++) {
          flash(TIER_COLOR[t]);
          pack.dataset.tier = t;
          SFX.upgrade();
          const [x, y] = center(pack);
          FX.burst(x, y, t === 2 ? RARITY_COLORS.LR : RARITY_COLORS.SSR, 50, 12);
          await wait(550);
        }
        pack.classList.remove('rumble');
      }
      const col = RARITY_COLORS[RAR[RAR.length - 1 - top].key];
      ov.style.setProperty('--beam', col[0]);
      pack.classList.add('torn');
      SFX.tear();
      await wait(180);
      ov.classList.add('beam');
      SFX.open(top);
      const r = pack.getBoundingClientRect();
      FX.fountain(r.left + r.width / 2, r.top + r.height * 0.12, col, 30 + top * 15);
      await wait(top >= 3 ? 1100 : 750);
      wrap.classList.add('out');
      await wait(420);
      ov.classList.remove('beam');
    }

    async function cutin(L, isShiny) {
      const r = RAR[RAR.length - 1 - L];
      cutinEl.dataset.r = r.key;
      cutinEl.innerHTML = `<div class="ci-crack"></div><div class="ci-band"><span>${esc(r.name)}</span></div><div class="ci-sub">確定演出</div>`;
      ov.classList.add('dark');
      cutinEl.classList.remove('on'); void cutinEl.offsetWidth;
      cutinEl.classList.add('on');
      SFX.cutin();
      shake('shake-big');
      await wait(1700);
      cutinEl.classList.remove('on');
      ov.classList.remove('dark');
    }

    function badge(el, r) {
      const b = document.createElement('div');
      b.className = 'rv-badge ' + (r.isNew ? 'new' : 'dup');
      b.innerHTML = r.isNew ? 'NEW!' : `被り <b>+${r.pt}pt</b>`;
      el.appendChild(b);
      r.isNew ? SFX.newCard() : SFX.coin();
    }

    async function reveal(r, k, n) {
      counter.textContent = n > 1 ? `${k + 1} / ${n}` : '';
      const c = r.c;
      const L = level(c.rarity);
      const rare = L >= 2 || c.isShiny;
      const quick = S.opt.quick && !rare;
      const shown = c.isShiny ? BYID.get(c.baseId) : c;
      const el = document.createElement('div');
      el.className = 'rv';
      el.dataset.r = c.rarity;
      el.innerHTML = `<div class="rv-in"><div class="rv-face rv-back">${backHTML()}</div><div class="rv-face rv-front">${cardHTML(shown)}</div></div>`;
      stage.appendChild(el);
      const untilt = attachTilt(el);
      await sleep(20);
      el.classList.add('enter');
      SFX.slide();

      if (!rare) {
        await tap(quick ? 120 : 280); // 登場中のタップで即めくれる
        el.classList.add('flip');
        SFX.reveal(L);
        if (L === 1) { const [x, y, rc] = center(el); FX.twinkle(rc, RARITY_COLORS.R, 10); FX.burst(x, y, RARITY_COLORS.R, 14, 5); }
        await wait(quick ? 150 : 260);
        badge(el, r);
        await tap(quick ? 650 : 0);
      } else {
        await wait(320);
        if (L >= 4) await cutin(L);
        el.classList.add('charge');
        ov.dataset.charge = c.rarity;
        SFX.charge(L);
        say('タップしてめくる');
        await wait(300);
        await tap();
        say('');
        const col = RARITY_COLORS[c.rarity];
        flash(col[0], L >= 4);
        el.classList.remove('charge');
        el.classList.add('flip');
        ov.dataset.charge = '';
        ov.classList.add('rays');
        SFX.reveal(L);
        const [x, y, rc] = center(el);
        FX.burst(x, y, col, 40 + L * 25, 8 + L * 2.5);
        if (L >= 3) FX.confetti(col, L * 35);
        if (L >= 4) { shake('shake-big'); FX.fountain(x, rc.bottom, col, 80); }
        await wait(450);
        el.insertAdjacentHTML('beforeend', `<div class="stamp" data-r="${c.rarity}">${c.rarity}</div>`);
        await wait(700);
        if (c.isShiny) {
          el.classList.add('pre-shiny');
          say('…！？');
          SFX.charge(2);
          FX.twinkle(rc, RARITY_COLORS.LR, 30);
          await wait(1000);
          flash('#ffffff', true);
          el.querySelector('.rv-front').innerHTML = cardHTML(c);
          el.classList.remove('pre-shiny');
          el.classList.add('is-shiny');
          SFX.shiny();
          FX.burst(x, y, RARITY_COLORS.LR, 90, 14);
          FX.confetti(RARITY_COLORS.LR, 100);
          el.insertAdjacentHTML('beforeend', `<div class="stamp shiny-stamp">✦色違い✦</div>`);
          say('');
          await wait(800);
        }
        badge(el, r);
        await wait(250);
        await tap();
        ov.classList.remove('rays');
      }
      untilt();
      el.classList.add('leave');
      SFX.slide();
      await wait(260);
      el.remove();
    }

    async function play(res, def) {
      api.busy = true; api.inResult = false; skip = false;
      $('#opResult').hidden = true;
      ov.className = 'opening';
      ov.dataset.charge = '';
      stage.innerHTML = ''; counter.textContent = ''; say('');
      ov.hidden = false;
      document.body.classList.add('op-open');
      const top = Math.max(...res.map(r => level(r.c.rarity)));
      const pre = preload(res);
      await packPhase(res, top, def);
      await Promise.race([pre, sleep(2500)]);
      if (!skip) {
        const order = res.map((r, i) => ({ r, i })).sort((a, b) => (level(a.r.c.rarity) + (a.r.c.isShiny ? 0.5 : 0)) - (level(b.r.c.rarity) + (b.r.c.isShiny ? 0.5 : 0)) || a.i - b.i).map(x => x.r);
        for (let k = 0; k < order.length && !skip; k++) await reveal(order[k], k, order.length);
      }
      result(res, def);
    }

    function result(res, def) {
      skip = false; waiters = [];
      api.inResult = true;
      stage.innerHTML = ''; counter.textContent = ''; say('');
      ov.classList.remove('beam', 'rays', 'dark');
      cutinEl.classList.remove('on');
      const newN = res.filter(r => r.isNew).length;
      const ptSum = res.reduce((a, r) => a + r.pt, 0);
      const best = res.reduce((b, r) => level(r.c.rarity) > level(b.c.rarity) ? r : b, res[0]);
      const shinyN = res.filter(r => r.c.isShiny).length;
      $('#resSum').innerHTML = `<span class="rs-new">NEW <b>${newN}</b>枚</span><span class="rs-pt">被り ${res.length - newN}枚 → <b>+${ptSum}pt</b></span>${shinyN ? `<span class="rs-shiny">✦色違い ${shinyN}枚</span>` : ''}<span class="rs-best">最高 <i class="rb" data-r="${best.c.rarity}">${best.c.rarity}</i></span>`;
      $('#resGrid').className = 'res-grid n' + res.length;
      $('#resGrid').innerHTML = res.map((r, i) => `<div class="res-item" style="--d:${i * 60}ms">${miniHTML(r.c, { isNew: r.isNew, pt: r.pt })}</div>`).join('');
      $('#resBtns').innerHTML = CFG.pulls.map(p => {
        const st = pullState(p);
        const label = p.id === 'single' ? 'もう1枚' : p.newOnly ? (p.n > 1 ? '未所持' + p.n + '連' : '未所持確定') : p.label;
        const sub = st.why === 'lock' ? `🔒 あと${st.need}pt` : st.why === 'comp' ? 'コンプ！' : st.why === 'few' ? '残り不足' : p.cost ? p.cost + 'pt' : '無料';
        return `<button class="pull small p-${p.id}${p.newOnly ? ' p-new' : ''}" data-k="${p.id}" ${st.ok ? '' : 'disabled'}><span class="pl">${esc(label)}</span><span class="pc">${sub}</span></button>`;
      }).join('') + `<button class="btn close-btn" id="resClose">閉じる</button>`;
      $$('.unlock-banner').forEach(x => x.remove());
      if (justUnlocked.length) {
        const u = justUnlocked.splice(0);
        $('#resSum').insertAdjacentHTML('afterend', `<div class="unlock-banner">${u.map(p => `🔓 <b>${esc(p.label)}</b> が解禁されました！ これからずっと無料で引けます`).join('<br>')}</div>`);
        setTimeout(() => { FX.confetti(RARITY_COLORS.SSR, 120); SFX.upgrade(); }, 500);
      }
      $('#opResult').hidden = false;
      showPt(S.pt, true);
      if (level(best.c.rarity) >= 3) setTimeout(() => FX.confetti(RARITY_COLORS[best.c.rarity], 60), 300);
      renderAll();
    }

    $('#resBtns').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'resClose') { close(); return; }
      const def = CFG.pulls.find(p => p.id === b.dataset.k);
      if (def) pull(def);
    });
    $('#resGrid').addEventListener('click', e => {
      const m = e.target.closest('.card');
      if (m) openDetail(m.dataset.id, [...$('#resGrid').querySelectorAll('.card')].map(x => x.dataset.id));
    });
    function close() {
      ov.hidden = true;
      api.busy = false; api.inResult = false;
      document.body.classList.remove('op-open');
      renderAll();
    }
    api.play = play;
    return api;
  })();

  /* ===================== 描画 ===================== */
  const owned = id => S.owned[id] || 0;
  const pct = (a, b) => b ? (a / b * 100) : 0;
  const fmtPct = p => p >= 10 ? p.toFixed(1) + '%' : p >= 1 ? p.toFixed(2) + '%' : p > 0 ? p.toPrecision(2) + '%' : '0%';
  const rankRange = r => {
    const L = CFG.rankLabels;
    const lo = L[r.min] || r.min, hi = L[Math.min(r.max, L.length - 1)] || r.max;
    return r.max >= L.length - 1 && r.min >= L.length - 1 ? `${lo}以上` : lo === hi ? lo : `${lo}〜${hi}`;
  };

  function renderPullBtns() {
    $('#pullBtns').innerHTML = CFG.pulls.map(p => {
      const st = pullState(p);
      const g = p.newOnly ? `<small>まだ持っていないキャラが${p.n > 1 ? p.n + '枚' : ''}必ず出る${dataReady ? `（残り${unownedPool().length}体）` : ''}</small>`
        : p.guarantee ? `<small>${p.guarantee}以上1枚確定</small>` : '<small>何回でも引ける</small>';
      let pc;
      if (st.why === 'lock') pc = `🔒 あと${st.need}pt`;
      else if (st.why === 'comp') pc = 'コンプリート！';
      else if (st.why === 'few') pc = `残り${st.left}体のため不可`;
      else if (p.cost) pc = `${p.cost}pt` + (st.why === 'pt' ? `（あと${st.need}）` : '');
      else pc = p.unlock ? '解禁済み・無料' : '無料';
      const prog = st.why === 'lock' ? `<span class="unlock-bar"><i style="width:${Math.min(100, S.ptEarned / p.unlock * 100)}%"></i></span><small>累計${p.unlock}ptで解禁</small>` : g;
      return `<button class="pull p-${p.id}${p.newOnly ? ' p-new' : ''}${st.ok ? '' : ' locked'}" data-k="${p.id}">
        <span class="pl">${esc(p.label)}</span>
        <span class="pc">${pc}</span>${prog}</button>`;
    }).join('');
  }

  function compStats() {
    const per = {};
    let have = 0;
    for (const r of RAR) {
      const list = POOL[r.key] || [];
      const h = list.filter(c => owned(c.id)).length;
      per[r.key] = { h, n: list.length };
      have += h;
    }
    const sh = SHINIES.filter(c => owned(c.id)).length;
    return { per, have, total: CARDS.length, sh, shN: SHINIES.length };
  }

  function renderMiniComp() {
    const s = compStats();
    $('#miniComp').innerHTML = `<div class="mc-top"><span>図鑑達成率</span><b>${fmtPct(pct(s.have, s.total))}</b><small>${s.have} / ${s.total}</small></div>
      <div class="mc-bar"><i style="width:${pct(s.have, s.total)}%"></i></div>
      <div class="mc-pips">${RAR.map(r => `<span><i class="rb" data-r="${r.key}">${r.key}</i>${s.per[r.key].h}/${s.per[r.key].n}</span>`).join('')}${s.shN ? `<span><i class="rb shiny-rb">✦</i>${s.sh}/${s.shN}</span>` : ''}</div>`;
  }

  function renderRecent() {
    const ids = [];
    for (const h of S.history) { for (const id of h.ids) { if (ids.length < 14) ids.push(id); } if (ids.length >= 14) break; }
    const cs = ids.map(id => BYID.get(id)).filter(Boolean);
    $('#recent').innerHTML = cs.length ? cs.map(c => miniHTML(c, {})).join('') : '<p class="empty">まだ何も引いていません。パックを開けよう！</p>';
  }

  function rateTableHTML() {
    const rows = RAR.map(r => {
      const n = (POOL[r.key] || []).length;
      const p = RATES[r.key] * 100;
      return `<tr><td><i class="rb" data-r="${r.key}">${r.key}</i></td><td>${esc(rankRange(r))}</td><td>${n}体</td><td class="num"><b>${fmtPct(p)}</b></td><td class="num sub">${n ? fmtPct(p / n) : '-'}</td></tr>`;
    }).join('');
    const fives = CFG.sources.filter(s => s.enabled !== false && s.schema === 'five' && !s.rankRarity);
    const ranked = CFG.sources.filter(s => s.enabled !== false && s.schema === 'five' && s.rankRarity);
    const sh = CFG.five.rarityShare;
    let acc = 0;
    const shareTxt = RAR.map(r => { const from = acc; acc += sh[r.key] || 0; return `${r.key} 上位${Math.round(from * 100)}〜${Math.round(acc * 100)}%`; }).join(' / ');
    return `<table class="tbl"><thead><tr><th>レア度</th><th>ランク</th><th>体数</th><th>確率</th><th>1体あたり</th></tr></thead><tbody>${rows}</tbody></table>`
      + (fives.length ? `<p class="note">ランク欄は全界軌跡のキャラ。${fives.map(s => esc(s.mark)).join('・')}のキャラはランクが無いので、グループ内の総合評価の順位でレア度を決めています（${shareTxt}）。</p>` : '')
      + ranked.map(s => `<p class="note">${esc(s.mark)}のキャラはランクでレア度を決めています（${Object.entries(s.rankRarity).map(([k, v]) => `${esc(k)}→${esc(v)}`).join(' / ')}）。</p>`).join('');
  }
  function renderMore() {
    $('#rateTable').innerHTML = rateTableHTML();
    $('#shinyRateTxt').textContent = fmtPct(CFG.shinyRate * 100) + `（色違い ${SHINIES.length}体）`;
    $('#ptTable').innerHTML = `<table class="tbl"><thead><tr><th>レア度</th><th>被りpt</th><th>色違い被り</th></tr></thead><tbody>${RAR.map(r => `<tr><td><i class="rb" data-r="${r.key}">${r.key}</i></td><td class="num">${r.dupPt}pt</td><td class="num sub">${r.dupPt * (CFG.shinyDupMultiplier || 1)}pt</td></tr>`).join('')}</tbody></table>
      <p class="note">${CFG.pulls.filter(p => p.unlock).map(p => `${esc(p.label)}：累計${p.unlock}ptで解禁${p.guarantee ? `（${p.guarantee}以上1枚確定）` : ''}`).join(' ／ ')}<br>
      解禁はptを減らしません（今の累計獲得pt：${S.ptEarned}pt）。一度解禁したらずっと無料です。<br>
      ${CFG.pulls.filter(p => p.cost).map(p => `${esc(p.label)}：1回${p.cost}ptを消費${p.newOnly ? '（持っていないキャラが必ず出る）' : ''}`).join(' ／ ')}</p>`;
    $('#history').innerHTML = S.history.length ? `<ul class="hist">${S.history.slice(0, 40).map(h => {
      const d = new Date(h.t);
      const cs = h.ids.map(id => BYID.get(id)).filter(Boolean).sort((a, b) => level(b.rarity) - level(a.rarity));
      return `<li><time>${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</time><span class="h-n">${h.n === 1 ? '1枚' : h.n + '連'}</span><span class="h-cs">${cs.map(c => `<span class="hc" data-r="${c.rarity}">${c.isShiny ? '✦' : ''}${esc(c.name)}</span>`).join('')}</span></li>`;
    }).join('')}</ul><p class="note">総パック開封枚数：${S.pulls}枚</p>` : '<p class="empty">まだ履歴がありません</p>';
    $('#srcList').innerHTML = Object.entries(META).map(([id, m]) => {
      const at = m.at ? new Date(m.at) : null;
      const five = m.schema === 'five';
      return `<div class="src"><b style="color:${m.color || '#fff'}">${esc(m.owner)}</b>${m.site ? `<a class="link sub" href="${esc(m.site)}" target="_blank" rel="noopener">${esc(m.site.replace(/^https?:\/\//, ''))} ↗</a>` : ''}
        <span>ガチャ対象 <b>${m.cards}</b>体${five ? '' : `（色違い ${m.shinies}体）`} · イラスト ${m.illust}枚</span>
        <span class="sub">${five ? `能力値（${(CFG.sources.find(s => s.id === id)?.stats || CFG.five.stats).length}ステータス${CFG.sources.find(s => s.id === id)?.iq === false ? '' : '＋IQ'}）方式 · レア度は${CFG.sources.find(s => s.id === id)?.rankRarity ? 'ランク' : esc(CFG.sources.find(s => s.id === id)?.totalLabel || '総合評価') + 'の順位'}で決定${m.noStats ? ` · 能力値なし ${m.noStats}体は除外` : ''}` : `除外：種族値なし ${m.noStats}体 / EV・覚醒 ${m.excluded}体${m.noRank ? ` / ランク不明 ${m.noRank}体` : ''}`}</span>
        <span class="sub">${m.live ? '✅ 最新データ' : CFG.sources.find(s => s.id === id)?.fetch?.every(f => f.browser === false) ? '💾 自動更新データ（3時間ごと）' : '💾 保存データ'}${at ? `（${at.getMonth() + 1}/${at.getDate()} ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')} 取得）` : '（同梱データ）'}${m.error && !m.live ? ' · ' + esc(m.error) : ''}</span></div>`;
    }).join('');
    $('#optSound').checked = S.opt.sound;
    $('#optQuick').checked = S.opt.quick;
  }

  function renderStatus() {
    const ms = Object.values(META);
    const live = ms.some(m => m.live);
    $('#dataStatus').textContent = dataReady ? `${CARDS.length}体収録 · ${live ? '最新データ' : '保存データ'}` : 'データ読み込み中…';
  }

  /* --- 図鑑 --- */
  const Z = { q: '', r: new Set(), own: 'all', src: 'all', sort: 'no' };
  const noKey = no => { const m = String(no).match(/\d+/); return m ? +m[0] : 1e9; };
  function zList() {
    const q = Z.q.trim().toLowerCase();
    let a = CARDS.filter(c => {
      if (Z.r.size && !Z.r.has(c.rarity)) return false;
      if (Z.src !== 'all' && c.src !== Z.src) return false;
      const o = owned(c.id), so = c.shiny && owned(c.shiny.id);
      if (Z.own === 'have' && !o && !so) return false;
      if (Z.own === 'not' && o) return false;
      if (Z.own === 'shiny' && !so) return false;
      if (q) {
        const known = o || so;
        const hay = (known ? [c.name, c.yomi, c.no, c.types.join(' '), c.tribe, c.rankLabel, c.rarity, c.team, c.term, c.world, c.mark, c.owner, c.rankName, (c.tags || []).join(' ')] : [c.no, c.rarity, c.mark, c.owner]).filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const sIdx = id => CFG.sources.findIndex(s => s.id === id);
    const by = {
      no: (x, y) => sIdx(x.src) - sIdx(y.src) || noKey(x.no) - noKey(y.no) || x.no.localeCompare(y.no),
      rare: (x, y) => level(y.rarity) - level(x.rarity) || y.rank - x.rank || noKey(x.no) - noKey(y.no),
      rank: (x, y) => y.rank - x.rank || noKey(x.no) - noKey(y.no),
      total: (x, y) => y.total - x.total || noKey(x.no) - noKey(y.no),
      cnt: (x, y) => owned(y.id) - owned(x.id) || noKey(x.no) - noKey(y.no),
      new: (x, y) => (S.first[y.id] || 0) - (S.first[x.id] || 0) || noKey(x.no) - noKey(y.no),
    }[Z.sort];
    return a.sort(by);
  }
  function renderZukan() {
    const s = compStats();
    const p = pct(s.have, s.total);
    $('#compRing').style.setProperty('--p', p);
    $('#compRing').innerHTML = `<div><b>${fmtPct(p)}</b><small>総合達成率</small><em>${s.have} / ${s.total}</em></div>`;
    const srcs = CFG.sources.filter(x => x.enabled !== false);
    const ownerRows = srcs.length > 1 ? srcs.map(src => {
      const l = CARDS.filter(c => c.src === src.id), h = l.filter(c => owned(c.id)).length;
      return `<div class="cr"><i class="rb owner" style="--oc:${src.color || '#fff'}">${esc(src.mark || src.owner)}</i><div class="bar"><i style="width:${pct(h, l.length)}%"></i></div><span>${h}/${l.length}</span><b>${fmtPct(pct(h, l.length))}</b></div>`;
    }).join('') : '';
    $('#compRows').innerHTML = RAR.map(r => {
      const { h, n } = s.per[r.key];
      return `<div class="cr" data-r="${r.key}"><i class="rb" data-r="${r.key}">${r.key}</i><div class="bar"><i style="width:${pct(h, n)}%"></i></div><span>${h}/${n}</span><b>${fmtPct(pct(h, n))}</b></div>`;
    }).join('') + (s.shN ? `<div class="cr shiny-row"><i class="rb shiny-rb">✦色違い</i><div class="bar"><i style="width:${pct(s.sh, s.shN)}%"></i></div><span>${s.sh}/${s.shN}</span><b>${fmtPct(pct(s.sh, s.shN))}</b></div>` : '') + ownerRows;

    $('#zr').innerHTML = RAR.map(r => `<button class="chip${Z.r.has(r.key) ? ' on' : ''}" data-r="${r.key}">${r.key}</button>`).join('');
    const zs = $('#zsrc');
    zs.hidden = srcs.length < 2;
    if (zs.options.length !== srcs.length + 1) zs.innerHTML = `<option value="all">全グループ</option>` + srcs.map(x => `<option value="${esc(x.id)}">${esc(x.owner)}</option>`).join('');
    zs.value = Z.src;

    const list = zList();
    $('#zcount').textContent = `${list.length}体表示`;
    zPage.list = list;
    zPage.shown = 0;
    const grid = $('#zgrid');
    if (!list.length) { grid.innerHTML = '<p class="empty">該当するカードがありません</p>'; zMore(); return; }
    grid.innerHTML = '';
    zMore();
  }
  /* 図鑑は一度に全部描かず、スクロールに合わせて少しずつ足す（1000枚超えると重いので） */
  const Z_STEP = 48;
  const zPage = { list: [], shown: 0 };
  const zSentinel = document.createElement('div');
  zSentinel.className = 'z-more';
  function zMore() {
    const grid = $('#zgrid');
    const { list } = zPage;
    const next = list.slice(zPage.shown, zPage.shown + Z_STEP);
    if (next.length) {
      grid.insertAdjacentHTML('beforeend', next.map(c => {
        const o = owned(c.id), so = c.shiny && owned(c.shiny.id);
        return miniHTML(!o && so ? c.shiny : c, { locked: !o && !so, count: o, shinyOwned: so });
      }).join(''));
      zPage.shown += next.length;
    }
    // 続きがあれば番兵をグリッドの後ろに置いて監視
    if (zPage.shown < list.length) grid.after(zSentinel); else zSentinel.remove();
  }
  const zObs = new IntersectionObserver(es => {
    if (es.some(e => e.isIntersecting) && curTab === 'zukan') {
      zMore();
      // 画面が大きくて番兵がまだ見えているときは続けて足す
      requestAnimationFrame(() => { if (zSentinel.isConnected && zSentinel.getBoundingClientRect().top < innerHeight + 600) zMore(); });
    }
  }, { rootMargin: '600px 0px' });
  zObs.observe(zSentinel);

  let curTab = 'gacha';
  function renderAll() {
    $('#stagePack').innerHTML = packHTML(0, 1);
    renderPullBtns();
    renderMiniComp();
    renderRecent();
    renderStatus();
    if (curTab === 'zukan') renderZukan();
    if (curTab === 'more') renderMore();
    renderRateDlg();
    if (!Op.busy) showPt(S.pt);
  }
  function renderRateDlg() { $('#rateTable2').innerHTML = rateTableHTML() + `<p class="note">色違いがいるキャラが出たとき ${fmtPct(CFG.shinyRate * 100)} で色違いに。</p>`; }

  /* --- 詳細 --- */
  let dList = [], dIdx = 0, dShiny = false, dUntilt = null;
  function openDetail(id, list) {
    let c = BYID.get(id);
    if (!c) return;
    const base = c.isShiny ? BYID.get(c.baseId) : c;
    if (!owned(base.id) && !(base.shiny && owned(base.shiny.id))) { toast('まだ持っていないカードです'); return; }
    dList = list && list.length ? list : [id];
    dIdx = Math.max(0, dList.indexOf(id));
    dShiny = !!c.isShiny || (!owned(base.id) && !!base.shiny);
    renderDetail();
    const d = $('#detail');
    if (!d.open) d.showModal();
  }
  function renderDetail() {
    const id = dList[dIdx];
    let c = BYID.get(id);
    const base = c.isShiny ? BYID.get(c.baseId) : c;
    const hasN = owned(base.id) > 0, hasS = base.shiny && owned(base.shiny.id) > 0;
    if (dShiny && !hasS) dShiny = false;
    if (!dShiny && !hasN && hasS) dShiny = true;
    const locked = !hasN && !hasS;
    c = dShiny ? base.shiny : base;
    if (dUntilt) dUntilt();
    $('#dCard').innerHTML = locked ? `<div class="locked-big">？？？<small>未所持</small></div>` : cardHTML(c, { cls: 'big' });
    if (!locked) dUntilt = attachTilt($('#dCard'), { max: 18 });
    const row = (k, v) => v ? `<tr><th>${k}</th><td>${v}</td></tr>` : '';
    const first = S.first[c.id] ? new Date(S.first[c.id]).toLocaleDateString('ja-JP') : '';
    const fmtN = v => Number(v).toLocaleString('ja-JP', { maximumFractionDigits: 1 });
    if (!locked && c.schema === 'five') {
      const src = CFG.sources.find(x => x.id === c.src) || {};
      const n = CARDS.filter(x => x.src === c.src).length;
      $('#dInfo').innerHTML = `
      <div class="d-title"><i class="rb" data-r="${c.rarity}">${c.rarity}</i><h3>${esc(c.name)}</h3></div>
      <p class="d-yomi">${esc(c.yomi)}</p>
      <div class="d-own">所持 <b>${owned(c.id)}</b>枚${first ? ` · 初入手 ${first}` : ''}</div>
      <table class="d-tbl">
        ${row('グループ', `<span style="color:${c.ownerColor}">${esc(c.owner)}</span>${src.site ? ` <a class="link" href="${esc(src.site)}" target="_blank" rel="noopener">サイト ↗</a>` : ''}`)}
        ${row('番号', esc(c.no))}
        ${row('ランク', esc(c.rankName))}
        ${row('所属', esc(c.team))}${row('期', esc(c.term))}${row('世界', c.world && c.world !== '—' ? esc(c.world) : '')}
        ${row(esc(c.tagLabel || 'タグ'), esc((c.tags || []).join(' / ')))}
        ${row('能力値', (c.statNames || CFG.five.stats).map((s, i) => `${esc(s)} ${fmtN(c.five[i])}`).join(' / ') + (Number.isFinite(c.iq) ? ` / IQ ${fmtN(c.iq)}` : ''))}
        ${row(esc(c.totalLabel), `<b>${fmtN(c.total)}</b>（グループ内 ${c.place}位 / ${n}人）`)}
        ${row('誕生日', esc(c.birthday))}${row('身長', Number.isFinite(c.height) ? c.height + 'cm' : '')}${row('登場', esc(c.debut))}
        ${row('ひとこと', c.quote ? `「${esc(c.quote)}」` : '')}
        ${row('説明', esc(c.desc))}
        ${(c.extra || []).map(([k, v]) => row(esc(k), esc(v))).join('')}
      </table>`;
      $('#dPrev').disabled = dIdx <= 0;
      $('#dNext').disabled = dIdx >= dList.length - 1;
      $('.d-nav').hidden = dList.length < 2;
      return;
    }
    $('#dInfo').innerHTML = locked ? '<p class="empty">まだ持っていないカードです</p>' : `
      <div class="d-title"><i class="rb" data-r="${c.rarity}">${c.rarity}</i><h3>${esc(c.name)}</h3></div>
      <p class="d-yomi">${esc(c.yomi)}</p>
      ${base.shiny ? `<div class="d-toggle"><button class="${!dShiny ? 'on' : ''}" data-v="0" ${hasN ? '' : 'disabled'}>通常${hasN ? '' : '（未所持）'}</button><button class="${dShiny ? 'on' : ''}" data-v="1" ${hasS ? '' : 'disabled'}>✦色違い${hasS ? '' : '（未所持）'}</button></div>` : ''}
      <div class="d-own">所持 <b>${owned(c.id)}</b>枚${first ? ` · 初入手 ${first}` : ''}</div>
      <table class="d-tbl">
        ${row('ランク', `${esc(c.rankLabel)}（${c.rank}）`)}
        ${row('全界番号', esc(c.no))}
        ${row('タイプ', c.types.map(esc).join(' / '))}
        ${row('種族値', `${['H', 'A', 'B', 'C', 'D', 'S'].map(k => `${k}${c.stats[k]}`).join(' ')}（合計 ${c.total}）`)}
        ${row('族', esc(c.tribe))}${row('勢力', esc(c.faction))}
        ${row('世界団', esc(c.worldGroup))}${row('世界線', c.worlds.map(esc).join(' / '))}
        ${row('誕生日', esc(c.birthday))}${row('初登場', esc(c.debut))}
        ${row('特性', c.traits.map(t => `<p>${esc(t)}</p>`).join(''))}
        ${row('夢特性', esc(c.dream))}
        ${row('専用技', c.moves.map(esc).join(' / '))}
        ${CFG.sources.length > 1 ? row('グループ', esc(c.owner)) : ''}
      </table>`;
    $('#dPrev').disabled = dIdx <= 0;
    $('#dNext').disabled = dIdx >= dList.length - 1;
    $('.d-nav').hidden = dList.length < 2;
  }
  $('#dInfo').addEventListener('click', e => {
    const b = e.target.closest('.d-toggle button');
    if (b && !b.disabled) { dShiny = b.dataset.v === '1'; renderDetail(); SFX.tap(); }
  });
  $('#dPrev').onclick = () => { if (dIdx > 0) { dIdx--; dShiny = false; renderDetail(); } };
  $('#dNext').onclick = () => { if (dIdx < dList.length - 1) { dIdx++; dShiny = false; renderDetail(); } };

  /* ===================== イベント ===================== */
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
  }
  function setTab(name) {
    curTab = name;
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    $$('.tab').forEach(s => s.classList.toggle('on', s.id === 'tab-' + name));
    if (name === 'zukan') renderZukan();
    if (name === 'more') renderMore();
    window.dispatchEvent(new CustomEvent('gacha:tab', { detail: name }));
    scrollTo({ top: 0 });
  }
  $$('.tabs button').forEach(b => b.addEventListener('click', () => { setTab(b.dataset.tab); SFX.tap(); }));
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goto]');
    if (g) setTab(g.dataset.goto);
    const x = e.target.closest('[data-close]');
    if (x) x.closest('dialog').close();
  });
  $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
  $('#detail').addEventListener('close', () => { if (dUntilt) { dUntilt(); dUntilt = null; } });

  $('#pullBtns').addEventListener('click', e => {
    const b = e.target.closest('.pull');
    if (!b) return;
    const def = CFG.pulls.find(p => p.id === b.dataset.k);
    if (def) pull(def);
  });
  $('#stagePack').addEventListener('click', () => pull(CFG.pulls[0]));
  attachTilt($('.stage'), { max: 10 });
  $('#rateBtn').onclick = () => $('#rates').showModal();

  $('#recent').addEventListener('click', e => {
    const m = e.target.closest('.card');
    if (m) openDetail(m.dataset.id, [...$('#recent').querySelectorAll('.card')].map(x => x.dataset.id));
  });
  $('#zgrid').addEventListener('click', e => {
    const m = e.target.closest('.card');
    if (m) openDetail(m.dataset.id, zPage.list.filter(c => owned(c.id) || (c.shiny && owned(c.shiny.id))).map(c => owned(c.id) ? c.id : c.shiny.id));
  });
  let zqT = 0;
  $('#zq').addEventListener('input', e => { Z.q = e.target.value; clearTimeout(zqT); zqT = setTimeout(renderZukan, 180); });
  $('#zr').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    Z.r.has(b.dataset.r) ? Z.r.delete(b.dataset.r) : Z.r.add(b.dataset.r);
    renderZukan();
  });
  $('#zown').onchange = e => { Z.own = e.target.value; renderZukan(); };
  $('#zsrc').onchange = e => { Z.src = e.target.value; renderZukan(); };
  $('#zsort').onchange = e => { Z.sort = e.target.value; renderZukan(); };

  function setSound(v) {
    S.opt.sound = v; save();
    SFX.setEnabled(v);
    $('#soundBtn').textContent = v ? '🔊' : '🔇';
    $('#optSound').checked = v;
  }
  $('#soundBtn').onclick = () => setSound(!S.opt.sound);
  $('#optSound').onchange = e => setSound(e.target.checked);
  $('#optQuick').onchange = e => { S.opt.quick = e.target.checked; save(); };

  $('#refreshBtn').onclick = async () => {
    const b = $('#refreshBtn');
    b.disabled = true; b.textContent = '取得中…';
    try { await GachaData.load(setData); toast('最新データを反映しました'); }
    catch (e) { toast('取得に失敗しました'); }
    b.disabled = false; b.textContent = '最新データを取得';
  };

  $('#exportBtn').onclick = () => {
    const ta = $('#saveCode');
    const code = 'CCG1.' + btoa(unescape(encodeURIComponent(JSON.stringify(S))));
    ta.hidden = false; ta.value = code; ta.select();
    (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('コピーしました'), () => toast('表示されたコードをコピーしてください'));
  };
  $('#importBtn').onclick = () => {
    const ta = $('#saveCode');
    if (ta.hidden || !ta.value.trim()) { ta.hidden = false; ta.value = ''; ta.focus(); toast('コードを貼り付けて、もう一度「読み込む」を押してください'); return; }
    try {
      const s = ta.value.trim().replace(/^CCG1\./, '');
      const obj = JSON.parse(decodeURIComponent(escape(atob(s))));
      if (!obj || typeof obj.owned !== 'object') throw 0;
      if (!confirm('今の記録を上書きして読み込みますか？')) return;
      S = Object.assign(fresh(), obj);
      S.unlocked = S.unlocked || {};
      needEarnedMigration = typeof obj.ptEarned !== 'number';
      if (dataReady) setData({ cards: CARDS, meta: META });
      save(); renderAll(); renderMore(); toast('読み込みました');
      ta.hidden = true;
    } catch (e) { toast('コードが正しくありません'); }
  };
  $('#resetBtn').onclick = () => {
    if (!confirm('すべての記録（所持カード・pt・履歴）を消しますか？')) return;
    if (!confirm('本当に消しますか？元に戻せません。')) return;
    const opt = S.opt;
    S = fresh(); S.opt = opt;
    save(); renderAll(); renderMore(); toast('リセットしました');
  };

  document.addEventListener('pointerdown', () => SFX.unlock(), { once: true });

  /* ===================== 起動 ===================== */
  FX.init();
  SFX.setEnabled(S.opt.sound);
  $('#soundBtn').textContent = S.opt.sound ? '🔊' : '🔇';
  renderAll();
  GachaData.load(setData).catch(e => { console.error(e); renderStatus(); });

  window.__gacha = { get state() { return S; }, cards: () => CARDS, pull, POOL: () => POOL, RATES: () => RATES, force: (r, shiny, src) => forced.push({ r, shiny: !!shiny, src }) };
})();
