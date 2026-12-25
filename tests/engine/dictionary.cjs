// Writes DICTIONARY.md from the compiled engine:  node tests/engine/dictionary.cjs <compiled engine dir>
const fs = require("fs"), path = require("path");
const dir = path.resolve(process.argv[2]);
fs.writeFileSync(path.join(dir, "package.json"), '{"type":"commonjs"}');
const { PHRASEBOOK, handLangs } = require(path.join(dir, "engine.js"));
const { dictionaryGroups } = require(path.join(dir, "dict/index.js"));
const friendly = (p) => p.replace(/\{(\w+)\}/g, "…").replace(/\\(.)/g, "$1");
let md = `# BioPad sentence dictionary

Every sentence BioPad turns into code. Write one per line in a \`.steps\` file (✎ English → Code). Numbers, names, columns, paths and formulas are yours to change; \`…\` marks where they go. In BioPad the same list is under **📖 Dictionary**, with search.

Languages: Py = Python, R, C++, PS = PowerShell. In a language a sentence isn't available in, the code gets a \`TODO\` comment that says which language can do it.

This file is generated from \`src/nl/dict/\` and the built-in phrases (\`node tests/engine/dictionary.cjs <compiled engine>\`); to add a sentence, add an entry there.

`;
const groups = [...PHRASEBOOK.map((g) => ({ title: g.title, items: g.items.map((x) => ({ example: x, patterns: [], langs: handLangs(x) })) })), ...dictionaryGroups()];
let n = 0;
for (const g of groups) {
  md += `## ${g.title}\n\n| Example | Other ways to say it | Languages |\n|---|---|---|\n`;
  for (const it of g.items) { n++; md += `| ${it.example.replace(/\|/g, "\\|")} | ${it.patterns.map((p) => "`" + friendly(p).replace(/\|/g, "\\|") + "`").join("<br>")} | ${it.langs} |\n`; }
  md += "\n";
}
fs.writeFileSync(path.join(__dirname, "..", "..", "DICTIONARY.md"), md);
console.log(n, "sentences");
