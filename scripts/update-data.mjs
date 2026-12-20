// 各グループのキャラデータ（＋lencie のイラスト一覧）を取得して data/<id>.json に保存する
// サイトは表示時にも最新を取りに行きますが、取れなかったときの予備としてこのデータを使います。
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync('js/config.js', 'utf8'), ctx);
const cfg = ctx.window.GACHA_CONFIG;
const token = process.env.GITHUB_TOKEN;
fs.mkdirSync('data', { recursive: true });

let failed = 0;
for (const s of cfg.sources.filter(x => x.enabled !== false)) {
  const file = `data/${s.id}.json`;
  let old = null;
  try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* 初回 */ }
  let got = null;
  for (const f of s.fetch || []) {
    try {
      const r = await fetch(f.url, { redirect: 'follow' });
      const t = await r.text();
      if (r.ok && (!f.check || t.includes(f.check))) { got = { format: f.format, text: t }; break; }
    } catch (e) { /* 次を試す */ }
  }
  if (got) console.log(`${s.id}: data OK (${got.format}, ${got.text.length} chars)`);
  else { console.error(`${s.id}: data FAILED`); failed++; }

  let illust = old ? old.illust || [] : [];
  if (s.illust) {
    const path = String(s.illust.path || '').replace(/^\/|\/$/g, '').split('/').map(encodeURIComponent).join('/');
    const u = `https://api.github.com/repos/${s.illust.repo}/contents/${path}?ref=${encodeURIComponent(s.illust.branch || 'main')}`;
    try {
      const r = await fetch(u, { headers: Object.assign({ Accept: 'application/vnd.github+json' }, token ? { Authorization: `Bearer ${token}` } : {}) });
      if (r.status === 404) { illust = []; console.log(`${s.id}: illust folder not found yet (${s.illust.path})`); }
      else {
      const j = await r.json();
      if (!Array.isArray(j)) throw new Error(JSON.stringify(j).slice(0, 200));
      illust = j.filter(x => x.type === 'file').map(x => x.name).sort();
      console.log(`${s.id}: illust OK (${illust.length} files)`);
      }
    } catch (e) { console.error(`${s.id}: illust FAILED`, e.message); failed++; }
  }
  const data = got || (old && { format: old.format, text: old.text });
  if (!data) continue;
  // 中身が変わったときだけ書き換える（GASの更新時刻だけの差分は無視）
  const strip = t => String(t).replace(/"(updated|v)":"[^"]*"/g, '');
  if (old && strip(old.text) === strip(data.text) && JSON.stringify(old.illust || []) === JSON.stringify(illust)) { console.log(`${s.id}: no change`); continue; }
  fs.writeFileSync(file, JSON.stringify({ format: data.format, text: data.text, illust, at: Date.now() }) + '\n');
}
if (failed) process.exitCode = 1;
