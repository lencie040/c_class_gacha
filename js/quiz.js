/* =========================================================
 * 名前当て（「ポケモン言えるかな」風）
 * 図鑑番号だけをヒントに、キャラの名前をどんどん入力して当てる
 * ========================================================= */
(function () {
  const CFG = window.GACHA_CONFIG;
  const { esc } = window.Cards;
  const $ = s => document.querySelector(s);
  const KEY = 'ccgacha_quiz_v1';

  let CARDS = [];
  let scope = 'all';
  let list = [];            // 今の範囲のキャラ
  let index = new Map();    // 正規化した名前 → [キャラ]
  let found = new Set();    // 当てた id
  let t0 = 0, elapsed = 0, timer = 0, state = 'idle'; // idle | run | done
  let rec = {};
  try { rec = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { rec = {}; }
  rec.best = rec.best || {};
  const saveRec = () => { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) {} };

  /* ---------- 名前の正規化 ---------- */
  function norm(s) {
    return String(s || '').normalize('NFKC').toLowerCase()
      .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60)) // カタカナ→ひらがな
      .replace(/[\s・･=＝\-‐–—_.,、。'’"“”!！?？~〜☆★♪]/g, '');
  }
  function keysOf(c) {
    const out = new Set();
    const add = s => { const k = norm(s); if (k) out.add(k); };
    add(c.name);
    const y = String(c.yomi || '');
    add(y);
    // 「Bái Qīngyáo(ばい・ちんやお)」のような読み → 括弧の外と中を両方
    const m = y.match(/^(.*?)[（(](.+?)[)）]\s*$/);
    if (m) { add(m[1]); add(m[2]); }
    return [...out];
  }

  /* ---------- 範囲 ---------- */
  function groups() {
    const seen = new Map();
    for (const c of CARDS) if (!seen.has(c.src)) seen.set(c.src, { id: c.src, mark: c.mark, color: c.ownerColor });
    return [...seen.values()];
  }
  function build() {
    list = CARDS.filter(c => scope === 'all' || c.src === scope);
    index = new Map();
    for (const c of list) for (const k of keysOf(c)) {
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(c);
    }
  }
  function reset() {
    found = new Set(); elapsed = 0; state = 'idle';
    clearInterval(timer);
    $('#qzIn').value = '';
    $('#qzIn').disabled = false;
    $('#qzLast').innerHTML = '';
    render();
  }

  /* ---------- 時間 ---------- */
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function tick() { $('#qzTime').textContent = fmt(state === 'run' ? Date.now() - t0 : elapsed); }
  function start() {
    if (state !== 'idle') return;
    state = 'run'; t0 = Date.now();
    timer = setInterval(tick, 250);
    $('#qzGive').disabled = false;
  }
  function finish(clear) {
    if (state !== 'run') return;
    elapsed = Date.now() - t0; state = 'done';
    clearInterval(timer);
    $('#qzIn').disabled = true;
    const b = rec.best[scope];
    const now = { n: found.size, of: list.length, ms: elapsed, at: Date.now() };
    const better = !b || now.n > b.n || (now.n === b.n && now.ms < b.ms);
    if (better) { rec.best[scope] = now; saveRec(); }
    render(true);
    const msg = clear ? `🎉 全${list.length}体コンプリート！ ${fmt(elapsed)}` : `${found.size} / ${list.length} 体 正解`;
    $('#qzLast').innerHTML = `<div class="qz-end">${msg}${better ? '<b>自己ベスト！</b>' : ''}</div>`;
    if (window.SFX) clear ? SFX.reveal(5) : SFX.open();
    if (clear) window.Cards.FX.confetti(window.Cards.RARITY_COLORS.LR, 160);
  }

  /* ---------- 入力 ---------- */
  // 日本語入力（変換中）でも確実に空にする：一度フォーカスを外して変換を確定させてから消す
  function clearInput(inp) {
    inp.value = '';
    if (composing) {
      composing = false;
      inp.blur();
      setTimeout(() => { inp.value = ''; inp.focus(); }, 0);
    }
    // 変換確定で同じ名前が入り直したときも消す（次の名前を打ち始めていたら残す）
    setTimeout(() => { if (index.has(norm(inp.value))) inp.value = ''; }, 30);
  }
  let composing = false;
  function check() {
    if (state === 'done') return;
    const inp = $('#qzIn');
    const k = norm(inp.value);
    if (!k) return;
    const hit = (index.get(k) || []).filter(c => !found.has(c.id));
    if (!hit.length) return;
    start();
    for (const c of hit) found.add(c.id);
    clearInput(inp);
    if (window.SFX) SFX.pop();
    const c = hit[0];
    $('#qzLast').innerHTML = `<div class="qz-hit" style="--gc:${esc(c.ownerColor || '#ffd23a')}">
      ${c.img ? `<img src="${esc(c.img)}" alt="" onerror="this.remove()">` : ''}
      <span><small>${esc(c.mark)} No.${esc(c.no)}</small><b>${esc(c.name)}</b></span></div>`;
    for (const h of hit) {
      const el = document.querySelector(`.qz-slot[data-id="${CSS.escape(h.id)}"]`);
      if (el) { fillSlot(el, h); el.classList.add('pop'); }
    }
    renderScore();
    if (found.size === list.length) finish(true);
  }

  /* ---------- 描画 ---------- */
  function fillSlot(el, c) {
    el.classList.add('ok');
    el.innerHTML = `<i>${esc(c.no)}</i><b>${esc(c.name)}</b>`;
    el.title = c.name;
  }
  function renderScore() {
    $('#qzScore').innerHTML = `<b>${found.size}</b> / ${list.length}`;
    $('#qzBar').style.width = (list.length ? found.size / list.length * 100 : 0) + '%';
    for (const g of document.querySelectorAll('.qz-sec')) {
      const ids = g.dataset.ids.split(',');
      g.querySelector('.qz-sec-n').textContent = `${ids.filter(i => found.has(i)).length} / ${ids.length}`;
    }
  }
  function render(reveal) {
    const sel = $('#qzSrc');
    const gs = groups();
    sel.innerHTML = `<option value="all">全グループ（${CARDS.length}体）</option>` +
      gs.map(g => `<option value="${esc(g.id)}">${esc(g.mark)}（${CARDS.filter(c => c.src === g.id).length}体）</option>`).join('');
    sel.value = scope;
    const b = rec.best[scope];
    $('#qzBest').textContent = b ? `自己ベスト ${b.n} / ${b.of}（${fmt(b.ms)}）` : '自己ベスト なし';
    tick();
    $('#qzGive').disabled = state !== 'run';
    if (!list.length) { $('#qzGrid').innerHTML = '<p class="empty">データを読み込み中…</p>'; renderScore(); return; }
    const secs = (scope === 'all' ? gs : gs.filter(g => g.id === scope)).map(g => {
      const cs = list.filter(c => c.src === g.id);
      const slots = cs.map(c => {
        const ok = found.has(c.id);
        const cls = ok ? ' ok' : reveal ? ' miss' : '';
        const inner = ok || reveal ? `<i>${esc(c.no)}</i><b>${esc(c.name)}</b>` : `<i>${esc(c.no)}</i>`;
        return `<div class="qz-slot${cls}" data-id="${esc(c.id)}"${ok || reveal ? ` title="${esc(c.name)}"` : ''}>${inner}</div>`;
      }).join('');
      return `<section class="qz-sec" style="--gc:${esc(g.color || '#ffd23a')}" data-ids="${esc(cs.map(c => c.id).join(','))}">
        <h3><span>${esc(g.mark)}</span><small class="qz-sec-n"></small></h3><div class="qz-slots">${slots}</div></section>`;
    }).join('');
    $('#qzGrid').innerHTML = secs;
    renderScore();
  }

  /* ---------- つなぎ込み ---------- */
  function init() {
    const inp = $('#qzIn');
    inp.addEventListener('compositionstart', () => { composing = true; });
    inp.addEventListener('compositionend', () => { composing = false; check(); });
    inp.addEventListener('input', check);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { composing = false; check(); } });
    $('#qzSrc').addEventListener('change', e => {
      if (state === 'run' && found.size && !confirm('今の挑戦をやめて範囲を変えますか？')) { e.target.value = scope; return; }
      scope = e.target.value; build(); reset();
    });
    $('#qzGive').addEventListener('click', () => { if (confirm('ギブアップして答えを見ますか？')) finish(false); });
    $('#qzReset').addEventListener('click', () => {
      if (state === 'run' && found.size && !confirm('最初からやり直しますか？')) return;
      reset(); inp.focus();
    });
  }

  window.addEventListener('gacha:data', e => {
    CARDS = e.detail.cards || [];
    if (scope !== 'all' && !CARDS.some(c => c.src === scope)) scope = 'all';
    build();
    // 進行中なら当てた分はそのまま、範囲だけ更新
    found = new Set([...found].filter(id => list.some(c => c.id === id)));
    render(state === 'done');
  });
  window.addEventListener('gacha:tab', e => { if (e.detail === 'quiz' && state !== 'done' && !$('#qzMode').hidden) setTimeout(() => $('#qzIn').focus(), 50); });

  function boot() {
    init();
    const cs = window.__gacha && window.__gacha.cards ? window.__gacha.cards() : [];
    if (cs.length) window.dispatchEvent(new CustomEvent('gacha:data', { detail: { cards: cs } }));
    else render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
