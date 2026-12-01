// スプレッドシートとイラスト一覧を取得して data/ に保存する（GitHub Actions から実行）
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
  const nameCol = (s.columns && s.columns.name) || cfg.columns.name;
  const base = `https://docs.google.com/spreadsheets/d/${s.sheet.id}`;
  const gid = encodeURIComponent(s.sheet.gid || '0');
  let csv = null;
  for (const u of [`${base}/export?format=csv&gid=${gid}`, `${base}/gviz/tq?tqx=out:csv&gid=${gid}`]) {
    try {
      const r = await fetch(u);
      const t = await r.text();
      if (r.ok && t.includes(nameCol)) { csv = t; break; }
    } catch (e) { /* 次を試す */ }
  }
  if (csv) { fs.writeFileSync(`data/${s.id}.csv`, csv); console.log(`${s.id}: sheet OK (${csv.length} bytes)`); }
  else { console.error(`${s.id}: sheet FAILED`); failed++; }

  if (s.illust) {
    const u = `https://api.github.com/repos/${s.illust.repo}/contents/${s.illust.path}?ref=${encodeURIComponent(s.illust.branch || 'main')}`;
    try {
      const r = await fetch(u, { headers: Object.assign({ Accept: 'application/vnd.github+json' }, token ? { Authorization: `Bearer ${token}` } : {}) });
      const j = await r.json();
      if (!Array.isArray(j)) throw new Error(JSON.stringify(j).slice(0, 200));
      const files = j.filter(x => x.type === 'file').map(x => x.name).sort();
      fs.writeFileSync(`data/${s.id}.illust.json`, JSON.stringify({ files }, null, 0) + '\n');
      console.log(`${s.id}: illust OK (${files.length} files)`);
    } catch (e) { console.error(`${s.id}: illust FAILED`, e.message); failed++; }
  }
}
if (failed) process.exitCode = 1;
