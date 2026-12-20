/* =========================================================
 * カード描画・パーティクル・傾きホロ
 * ========================================================= */
(function () {
  const CFG = window.GACHA_CONFIG;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const COLOR = {
    '白': '#f4f3f8', '黒': '#2a2833', '灰': '#9a9aa8', '赤': '#e2474b', '青': '#3e6fe0', '黄': '#f6d231', '緑': '#3fae5a',
    '水': '#5cc9ef', '橙': '#f39a3d', '桃': '#f59cc0', '紫': '#9b5fd0', '茶': '#9a6a40', '黄緑': '#9ad040', '青緑': '#26a596',
    '濃緑': '#1e6b3a', '濃茶': '#5a3a22', '濃黄': '#dcae00',
    '薄桃': '#fbd0e1', '薄橙': '#fcd5ad', '薄水': '#c9eefb', '薄紫': '#ddc9f2', '薄茶': '#d9c0a2', '薄赤': '#f7b3b3',
    '薄青': '#b9cdf5', '薄黄': '#fbf1aa', '薄黄緑': '#ddf3b2', '虹': '#ff8ad8',
  };
  const colorHex = name => COLOR[name] || (name && /^#|^rgb/.test(name) ? name : null);

  const TYPE = {
    '水': '#3b9cff', '飛': '#8fb3ff', '妖': '#ff7ad1', '無': '#a9a7a0', '古': '#b98a4a', '電': '#ffd23a', '食': '#ff9d5c',
    '鋼': '#8fa3b8', '氷': '#7fe3ee', '炎': '#ff5a3a', '草': '#58c35a', '超': '#ff5f9e', '闇': '#5b4b8a', '霊': '#7b62c9',
    '悪': '#57463d', '光': '#ffe98a', '花': '#ff9ec7', '岩': '#b8a26a', '賢': '#4fc3a1', '地': '#d2a54e', '虚': '#4a4a6a',
    '毒': '#a35ccf', '竜': '#6f5cff', '闘': '#d0533a', '虫': '#9fbf2a', '虹': '#ff8ad8', '月': '#d7d2ff', '反': '#e84a7a', '埃': '#c2b8a3',
  };

  const RIDX = Object.fromEntries(CFG.rarities.map((r, i) => [r.key, i]));
  // 0=N … 5=LR（演出の強さ）
  const level = key => CFG.rarities.length - 1 - RIDX[key];

  function cardColors(c) {
    let cs = c.colors.map(colorHex).filter(Boolean);
    if (!cs.length) cs = c.types.map(t => TYPE[t]).filter(Boolean); // カラー未記入ならタイプ色
    if (!cs.length && c.palette) cs = c.palette.slice();            // リア友はグループの色
    while (cs.length < 3) cs.push(cs[cs.length - 1] || '#8a86a8');
    return cs;
  }
  function styleVars(c) {
    const [a, b, d] = cardColors(c);
    return `--c1:${a};--c2:${b};--c3:${d}`;
  }
  function art(c, { locked = false } = {}) {
    if (c.img && !(locked && c.schema === 'five')) { // 背景つきの絵は影絵にできないので未所持は「？」
      return `<img class="c-img${c.imgTinted ? ' tint' : ''}" src="${esc(c.img)}" alt="" loading="lazy" decoding="async" draggable="false" onerror="this.parentNode.classList.add('noimg');this.remove()">`
        + `<div class="c-kanji">${esc(locked ? '？' : (c.kanji || c.name[0] || '？'))}</div>`;
    }
    return `<div class="c-kanji solo">${esc(locked ? '？' : (c.kanji || c.name[0] || '？'))}</div>`;
  }
  const nameLen = s => Math.max(4, [...s].reduce((a, ch) => a + (/[\x20-\x7e｡-ﾟ]/.test(ch) ? 0.55 : 1), 0));

  const fmtNum = (v, d = 1) => Number(v).toLocaleString('ja-JP', { maximumFractionDigits: d });

  /* 5ステータス＋IQ方式（リア友）のカード */
  function fiveCardHTML(c, opts) {
    const r = c.rarity;
    const names = c.statNames || CFG.five.stats;
    const hasIq = Number.isFinite(c.iq);
    const stats = names.map((n, i) => {
      const v = c.five[i];
      return `<div class="st"><b>${esc(n)}</b><i style="--v:${Math.min(1, v / c.statMax).toFixed(3)}"></i><span>${fmtNum(v, 0)}</span></div>`;
    }).join('') + (hasIq ? `<div class="st iq"><b>IQ</b><i style="--v:${Math.min(1, Math.max(0, (c.iq - 60) / 140)).toFixed(3)}"></i><span>${fmtNum(c.iq, 0)}</span></div>` : '');
    const tags = (c.tags || [c.team, c.term, c.world]).filter(t => t && t !== '—').map(t => `<span class="ty tag">${esc(t)}</span>`).join('');
    return `<div class="card five${opts.cls ? ' ' + opts.cls : ''}" data-r="${r}" data-id="${esc(c.id)}" data-src="${esc(c.src)}" style="${styleVars(c)};--oc:${c.ownerColor || '#fff'}">
  <div class="c-frame">
    <div class="c-panel">
      <div class="c-head">
        <span class="c-rb">${r}</span>
        <span class="c-name" style="--nl:${nameLen(c.name).toFixed(2)}">${esc(c.name)}</span>
        ${c.rankName ? `<span class="c-rank" data-rank="${c.rank}"><small>RANK</small>${esc(c.rankName)}</span>` : `<span class="c-rank grp"><small>No.</small>${esc(c.no)}</span>`}
      </div>
      <div class="c-art"><div class="c-art-bg"></div>${art(c)}<span class="c-no grp-mark">${esc(c.mark)}</span></div>
      <div class="c-types">${tags}</div>
      <div class="c-stats five${hasIq ? '' : ' noiq'}">${stats}</div>
      <div class="c-foot"><span class="c-total">${esc(c.totalLabel)} <b>${fmtNum(c.total)}</b></span><span class="c-own">${esc(c.mark)}</span></div>
    </div>
    <div class="holo"></div><div class="glare"></div>
  </div>
</div>`;
  }

  /* フルサイズのカード */
  function cardHTML(c, opts = {}) {
    if (c.schema === 'five') return fiveCardHTML(c, opts);
    const r = c.rarity;
    const stats = ['H', 'A', 'B', 'C', 'D', 'S'].map(k => {
      const v = c.stats[k];
      return `<div class="st"><b>${k}</b><i style="--v:${Math.min(1, v / 255).toFixed(3)}"></i><span>${v}</span></div>`;
    }).join('');
    const types = c.types.map(t => `<span class="ty" style="--tc:${TYPE[t] || '#888'}">${esc(t)}</span>`).join('');
    const showOwner = CFG.sources.filter(s => s.enabled !== false).length > 1;
    return `<div class="card${c.isShiny ? ' shiny' : ''}${opts.cls ? ' ' + opts.cls : ''}" data-r="${r}" data-id="${esc(c.id)}" style="${styleVars(c)}">
  <div class="c-frame">
    <div class="c-panel">
      <div class="c-head">
        <span class="c-rb">${r}</span>
        <span class="c-name" style="--nl:${nameLen(c.name).toFixed(2)}">${esc(c.name)}</span>
        <span class="c-rank" data-rank="${c.rank}"><small>RANK</small>${esc(c.rankLabel)}</span>
      </div>
      <div class="c-art"><div class="c-art-bg"></div>${art(c)}<span class="c-no">No.${esc(c.no)}</span>${c.isShiny ? '<span class="c-shiny">✦色違い</span>' : ''}</div>
      <div class="c-types">${types}<span class="c-tribe">${esc(c.tribe)}</span></div>
      <div class="c-stats">${stats}</div>
      <div class="c-foot"><span class="c-total">合計種族値 <b>${c.total}</b></span><span class="c-own" ${showOwner ? `style="--oc:${c.ownerColor || '#fff'}"` : 'hidden'}>${esc(c.mark || c.owner)}</span></div>
    </div>
    <div class="holo"></div><div class="glare"></div>
  </div>
</div>`;
  }

  /* 図鑑用ミニカード */
  function miniHTML(c, opts = {}) {
    const locked = !!opts.locked;
    const shinyOwned = !!opts.shinyOwned;
    const five = c.schema === 'five';
    return `<button class="card mini${five ? ' five' : ''}${locked ? ' locked' : ''}${c.isShiny ? ' shiny' : ''}" data-r="${c.rarity}" data-id="${esc(c.id)}" style="${styleVars(c)};--oc:${c.ownerColor || '#fff'}" aria-label="${locked ? '未所持' : esc(c.name)}">
  <div class="c-frame">
    <div class="c-panel">
      <div class="c-art"><div class="c-art-bg"></div>${art(c, { locked })}</div>
      <div class="m-name">${locked ? '？？？' : esc(c.name)}</div>
      <span class="c-rb">${c.rarity}</span>
      <span class="m-rank${five ? ' grp' : ''}">${esc(five ? c.mark : c.rankLabel)}</span>
      <span class="m-no">${esc(c.no)}</span>
      ${opts.count > 1 ? `<span class="m-cnt">×${opts.count}</span>` : ''}
      ${shinyOwned ? '<span class="m-shiny" title="色違い所持">✦</span>' : ''}
      ${opts.isNew ? '<span class="m-new">NEW</span>' : ''}
      ${opts.pt ? `<span class="m-pt">+${opts.pt}pt</span>` : ''}
    </div>
    <div class="holo"></div>
  </div>
</button>`;
  }

  /* カード裏面 */
  function backHTML() {
    return `<div class="cback"><div class="cb-in"><div class="cb-ring"></div><div class="cb-logo"><b>C</b><span>組ガチャ</span></div><div class="cb-stars"></div></div></div>`;
  }

  /* ---------- 傾きホロ ---------- */
  function attachTilt(el, { max = 14 } = {}) {
    const target = () => el.querySelector('.card') || el;
    function move(e) {
      const card = target();
      const r = card.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width), y = ((e.clientY - r.top) / r.height);
      if (x < -0.5 || x > 1.5 || y < -0.5 || y > 1.5) return;
      const cx = Math.max(0, Math.min(1, x)), cy = Math.max(0, Math.min(1, y));
      card.style.setProperty('--mx', (cx * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (cy * 100).toFixed(1) + '%');
      card.style.setProperty('--ry', ((cx - 0.5) * max * 2).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((0.5 - cy) * max * 2).toFixed(2) + 'deg');
      card.style.setProperty('--hp', (Math.hypot(cx - 0.5, cy - 0.5) * 1.6).toFixed(3));
      card.classList.add('tilting');
    }
    function leave() {
      const card = target();
      ['--mx', '--my', '--rx', '--ry', '--hp'].forEach(p => card.style.removeProperty(p));
      card.classList.remove('tilting');
    }
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }

  /* ---------- パーティクル ---------- */
  const FX = (() => {
    let cv, cx, parts = [], raf = 0, dpr = 1;
    function init() {
      cv = document.getElementById('fx');
      cx = cv.getContext('2d');
      const rs = () => {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
      };
      rs(); addEventListener('resize', rs);
    }
    const rnd = (a, b) => a + Math.random() * (b - a);
    function loop() {
      cx.clearRect(0, 0, cv.width, cv.height);
      parts = parts.filter(p => p.life < p.max);
      for (const p of parts) {
        p.life++;
        p.vx *= p.drag; p.vy = p.vy * p.drag + p.g;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        const t = p.life / p.max, a = t < 0.1 ? t * 10 : 1 - Math.pow((t - 0.1) / 0.9, 2);
        cx.save();
        cx.globalAlpha = Math.max(0, a);
        cx.translate(p.x * dpr, p.y * dpr); cx.rotate(p.rot);
        const s = p.size * dpr;
        if (p.kind === 'confetti') {
          cx.fillStyle = p.color;
          cx.fillRect(-s / 2, -s / 4, s, s / 2 * Math.abs(Math.cos(p.life * 0.15)) + 1);
        } else if (p.kind === 'star') {
          cx.fillStyle = p.color;
          cx.shadowColor = p.color; cx.shadowBlur = 12 * dpr;
          cx.beginPath();
          for (let i = 0; i < 8; i++) {
            const rr = i % 2 ? s * 0.28 : s;
            const an = i * Math.PI / 4;
            cx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
          }
          cx.closePath(); cx.fill();
        } else {
          cx.globalCompositeOperation = 'lighter';
          const gr = cx.createRadialGradient(0, 0, 0, 0, 0, s);
          gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, p.color); gr.addColorStop(1, 'transparent');
          cx.fillStyle = gr;
          cx.beginPath(); cx.arc(0, 0, s, 0, Math.PI * 2); cx.fill();
        }
        cx.restore();
      }
      raf = parts.length ? requestAnimationFrame(loop) : 0;
      if (!raf) cx.clearRect(0, 0, cv.width, cv.height);
    }
    function add(p) {
      parts.push(Object.assign({ life: 0, max: 60, drag: 0.96, g: 0, rot: 0, vr: 0, size: 4, kind: 'spark' }, p));
      if (!raf) raf = requestAnimationFrame(loop);
    }
    return {
      init,
      burst(x, y, colors, n = 40, power = 9) {
        for (let i = 0; i < n; i++) {
          const an = Math.random() * Math.PI * 2, sp = rnd(power * 0.3, power);
          add({ x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, color: colors[i % colors.length], size: rnd(3, 9), max: rnd(40, 80), drag: 0.93, kind: Math.random() < 0.3 ? 'star' : 'spark', vr: rnd(-0.2, 0.2) });
        }
      },
      confetti(colors, n = 120) {
        for (let i = 0; i < n; i++) {
          add({ x: rnd(0, innerWidth), y: rnd(-80, -10), vx: rnd(-2, 2), vy: rnd(1, 5), g: 0.08, drag: 0.99, color: colors[i % colors.length], size: rnd(7, 13), max: rnd(140, 220), kind: 'confetti', rot: rnd(0, 6), vr: rnd(-0.15, 0.15) });
        }
      },
      fountain(x, y, colors, n = 60) {
        for (let i = 0; i < n; i++) {
          add({ x: x + rnd(-30, 30), y, vx: rnd(-4, 4), vy: rnd(-16, -7), g: 0.35, drag: 0.99, color: colors[i % colors.length], size: rnd(3, 7), max: rnd(60, 100), kind: Math.random() < 0.4 ? 'star' : 'spark' });
        }
      },
      twinkle(rect, colors, n = 24) {
        for (let i = 0; i < n; i++) {
          add({ x: rnd(rect.left, rect.right), y: rnd(rect.top, rect.bottom), vx: rnd(-0.4, 0.4), vy: rnd(-1.2, -0.2), color: colors[i % colors.length], size: rnd(4, 9), max: rnd(50, 90), kind: 'star', vr: rnd(-0.1, 0.1) });
        }
      },
    };
  })();

  const RARITY_COLORS = {
    N: ['#cfd6df', '#ffffff'],
    R: ['#57b8ff', '#bfe6ff', '#ffffff'],
    SR: ['#c58cff', '#e9d2ff', '#ffffff'],
    SSR: ['#ffd23a', '#fff1a8', '#ffb020', '#ffffff'],
    UR: ['#ff4f7b', '#ffd23a', '#ff9de0', '#ffffff', '#b47bff'],
    LR: ['#ff5f6d', '#ffc371', '#fff36b', '#5effa1', '#4fd8ff', '#8f7bff', '#ff7ad1', '#ffffff'],
  };

  window.Cards = { esc, cardHTML, miniHTML, backHTML, attachTilt, FX, level, RIDX, RARITY_COLORS, colorHex, TYPE };
})();
