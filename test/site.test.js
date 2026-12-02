// Static-site integrity: config parses, routes point at real files, no broken local asset links.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const exists = p => fs.existsSync(path.join(ROOT, decodeURIComponent(p).replace(/^\.?\//, "")));
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const PAGES = fs.readdirSync(ROOT).filter(f => f.endsWith(".html"));

test("vercel.json: rewrites and crons point at real files", () => {
  const cfg = JSON.parse(read("vercel.json"));
  for (const r of cfg.rewrites) assert.ok(exists(r.destination), `rewrite ${r.source} → missing ${r.destination}`);
  for (const c of cfg.crons || []) assert.ok(exists(c.path + ".js"), `cron → missing ${c.path}.js`);
});

test("manifest.json: valid, icons and start page exist", () => {
  const m = JSON.parse(read("manifest.json"));
  assert.ok(m.name && m.start_url);
  assert.ok(exists(m.start_url), `start_url ${m.start_url}`);
  for (const i of m.icons) assert.ok(exists(i.src), i.src);
});

test("service worker precaches only files that exist", () => {
  const list = read("sw.js").match(/PRECACHE = \[([^\]]*)\]/)[1].match(/"([^"]+)"/g).map(s => s.slice(1, -1));
  for (const f of list) assert.ok(exists(f), f);
});

test("GitHub reminder workflow hits a real endpoint", () => {
  const url = read(".github/workflows/reminders.yml").match(/\/api\/([\w-]+)/)[1];
  assert.ok(exists(`api/${url}.js`), url);
});

test("pages: every local src/href resolves to a file", () => {
  const missing = [];
  for (const page of PAGES) {
    for (const [, ref] of read(page).matchAll(/(?:src|href)="([^"#?]+)"/g)) {
      if (/^(https?:|mailto:|tel:|data:|javascript:|\/_vercel\/|\$\{|\{)/.test(ref) || ref === "/" || ref === "/portal") continue;
      if (!/\.\w{2,5}$/.test(ref)) continue; // in-app routes, not files
      if (!exists(ref)) missing.push(`${page} → ${ref}`);
    }
  }
  assert.deepEqual(missing, []);
});
