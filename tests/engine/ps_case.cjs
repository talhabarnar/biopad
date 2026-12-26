// PowerShell variable names ignore case: flag templates that use two spellings of one name ($d and $D are the same variable).
const path = require("path");
const dir = path.resolve(process.argv[2] || "build/eng");
require("fs").writeFileSync(path.join(dir, "package.json"), '{"type":"commonjs"}');
const { DICT } = require(path.join(dir, "dict", "index.js"));
require(path.join(dir, "gen_ps.js"));
const { HELPERS } = require(path.join(dir, "dict", "core.js"));
const bad = [];
const check = (name, code) => {
  const seen = new Map();
  for (const m of code.matchAll(/\$(?:script:)?([A-Za-z_]\w*)/g)) { const k = m[1].toLowerCase(); if (!seen.has(k)) seen.set(k, new Set()); seen.get(k).add(m[1]); }
  for (const [k, v] of seen) if (v.size > 1 && !["true", "false", "null", "args", "_"].includes(k)) bad.push(`${name}: ${[...v].join(" / ")}`);
};
for (const e of DICT) if (e.ps) check(e.id, e.ps);
for (const [n, code] of Object.entries(HELPERS.ps || {})) check("helper " + n, code);
if (bad.length) { console.log(bad.join("\n")); process.exit(1); }
console.log("PowerShell variable case check: ok");
