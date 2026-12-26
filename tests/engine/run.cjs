// Engine tests: turn every dictionary example and every .steps file into code for each language, run it, report failures.
// usage: node tests/engine/run.cjs <compiled engine dir> <languages: python,r,cpp,ps> [--only=prefix]
// The engine is compiled first with:  npx tsc --ignoreConfig src/nl/engine.ts --outDir <dir> --module commonjs --target es2020 --skipLibCheck
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");
const [, , engineDir, langArg = "python,r,cpp", ...flags] = process.argv;
const only = (flags.find((f) => f.startsWith("--only=")) || "").slice(7);
// the compiled engine is CommonJS; the app's package.json says "module", so mark this folder
fs.writeFileSync(path.resolve(engineDir, "package.json"), '{"type":"commonjs"}');
const { compile } = require(path.resolve(engineDir, "engine.js"));
const { MATH } = require(path.resolve(engineDir, "dict/math.js"));
const { STATS } = require(path.resolve(engineDir, "dict/stats.js"));
const { SYSTEM } = require(path.resolve(engineDir, "dict/system.js"));
const { MODELLING } = require(path.resolve(engineDir, "dict/modelling.js"));
const { SEQUENCES } = require(path.resolve(engineDir, "dict/sequences.js"));
const { GENOMICS } = require(path.resolve(engineDir, "dict/genomics.js"));
const { OMICS } = require(path.resolve(engineDir, "dict/omics.js"));
const { STATS2 } = require(path.resolve(engineDir, "dict/stats2.js"));
const { BRIDGE } = require(path.resolve(engineDir, "dict/bridge.js"));
const { CLEAN } = require(path.resolve(engineDir, "dict/clean.js"));
const { LABDATA } = require(path.resolve(engineDir, "dict/labdata.js"));
const { SUMMARY } = require(path.resolve(engineDir, "dict/summary.js"));
const here = __dirname;
const work = fs.mkdtempSync(path.join(os.tmpdir(), "biopad-engine-"));
for (const f of fs.readdirSync(path.join(here, "data"))) fs.copyFileSync(path.join(here, "data", f), path.join(work, f));
// files for the system sentences
fs.mkdirSync(path.join(work, "results"), { recursive: true });
fs.writeFileSync(path.join(work, "results", "r1.txt"), "BRCA1 found\nnothing\n");
fs.writeFileSync(path.join(work, "notes.txt"), "chr1\tchr2\nBRCA1 line\n");
fs.writeFileSync(path.join(work, "run.log"), Array.from({ length: 20 }, (_, i) => "line " + i).join("\n") + "\n");
fs.copyFileSync(path.join(work, "reads.fastq"), path.join(work, "reads_copy.fastq"));
fs.writeFileSync(path.join(work, "reads_copy.fastq.gz"), require("zlib").gzipSync(fs.readFileSync(path.join(work, "reads.fastq"))));
fs.writeFileSync(path.join(work, "hello.py"), "print('hi')\n"); fs.writeFileSync(path.join(work, "hello.R"), "cat('hi\\n')\n");
const win = process.platform === "win32";
const SAFE_SYSTEM = new Map(Object.entries({
  fs_copy: 'copy "notes.txt" to "results"', fs_mkdir: 'create a folder "out\\plots"', fs_zip: 'zip "results" into "results.zip"',
  fs_size: 'size of "results"', fs_find: 'find files named "*.txt" in "."', fs_count: 'count the files in "."', fs_folders: 'list the folders in "."',
  fs_grep: 'search for "BRCA1" in all *.txt files', fs_replace: 'replace "chr" with "" in "notes.txt"', fs_hash: 'sha256 checksum of "notes.txt"',
  fs_same: 'compare "a.csv" and "a.csv"', fs_lines: 'how many lines in "run.log"', fs_head: 'first 3 lines of "run.log"', fs_tail: 'last 3 lines of "run.log"',
  fs_gzip: 'gzip "reads_copy.fastq"', fs_backup: 'back up "results" to "."', fs_pwd: "show the current folder", fs_recent: "find files changed in the last 2 days",
  fs_large: "find files larger than 0.01 MB", run_cmd: '"echo hi"'.replace(/^/, "run "), run_save: 'run "echo hello" and save the output to "out.txt"', run_time: 'time how long "echo hi" takes',
  sleep: "wait 1 second", which: "is python installed", sys_disk: "show the free disk space", sys_mem: "show the memory usage", sys_cpu: "show the CPU usage",
  sys_info: "show the system information", sys_uptime: "show the uptime", sys_user: "who am I", sys_procs: "show the running processes by memory",
  env_get: "show the environment variable PATH", path_show: "show the PATH", net_ip: "show my IP address",
  fs_unzip: 'unzip "results.zip" into "unz"', fs_gunzip: 'decompress "reads_copy.fastq.gz"', env_set: "set the environment variable BIOPAD_T to 5", sys_running: "is pwsh running",
  run_py: 'run "hello.py" with python', run_r: 'run "hello.R" with Rscript',
}));

{ const { DICT } = require(path.resolve(engineDir, "dict/index.js")); const seen = new Set();
  for (const e of DICT) { if (seen.has(e.id)) { console.log("DUPLICATE dictionary id: " + e.id); process.exit(1); } seen.add(e.id); } }
const cases = [];
const PRE = { wide: "Keep only the columns sample, a and b\nConvert to long format keeping sample\n" };   // examples that need a prepared table
const FASTQ = new Set(["mean_qual", "qual_filter", "trim", "qual_per_pos"]);
for (const e of SEQUENCES) cases.push({ name: "dict_" + e.id, text: (e.needsSeqs ? (FASTQ.has(e.id) ? 'Read "reads.fastq"\n' : /^(protein_stats|aa_comp)$/.test(e.id) ? 'Read "proteins.fasta"\n' : e.id === "pfm" ? 'Read "sites.fasta"\n' : 'Read "seqs.fasta"\n') : "") + e.example, id: e.id });
const GFILE = { per_strand: "genes.gff3", by_type: "genes.gff3", keep_type: "genes.gff3", gff_attr: "genes.gff3", to_bed: "genes.gff3", interval_len: "regions.bed", merge_iv: "regions.bed", flagstat: "reads.sam", mapped_only: "reads.sam", primary_only: "reads.sam", mapq_min: "reads.sam", mapq_dist: "reads.sam", insert_size: "reads.sam", coverage: "reads.sam", nearest_gene: "regions.bed" };
for (const e of GENOMICS) cases.push({ name: "dict_" + e.id, text: `Read "${GFILE[e.id] || "variants.vcf"}"\n` + e.example, id: e.id });
const OFILE = { tsne_plot: "big.csv", umap_plot: "big.csv", sig_genes: "de.csv", ma_plot: "de.csv", ora: "de.csv", limma: "" };
const LFILE = { ddct: "qpcr.csv", pcr_eff: "stdcurve.csv", dose_response: "dose.csv", std_curve: "elisa.csv", growth_rate: "growth.csv", mm_fit: "mm.csv", pct_control: "big.csv" };
for (const e of LABDATA) cases.push({ name: "dict_" + e.id, text: `Read "${LFILE[e.id]}"\n` + e.example, id: e.id });
for (const e of CLEAN) cases.push({ name: "dict_" + e.id, text: 'Read "clean.csv"\n' + e.example, id: e.id });
for (const e of OMICS) cases.push({ name: "dict_" + e.id, text: (OFILE[e.id] === "" ? "" : `Read "${OFILE[e.id] || "counts.csv"}"\n`) + (e.id === "ora" ? "Keep the significant genes with padj below 0.05\n" : "") + e.example, id: e.id });
for (const e of [...MATH, ...STATS, ...STATS2, ...BRIDGE, ...MODELLING, ...SUMMARY]) cases.push({ name: "dict_" + e.id, text: (e.needsTable === false || MATH.includes(e) ? "" : e.id === "meta" ? 'Read "meta.csv"\n' : "Load big.csv\n") + (PRE[e.id] || "") + (MATH.includes(e) ? "Let A be [[4, 1], [1, 3]]\nLet B be [[1, 2], [3, 4]]\n" : "") + e.example, id: e.id });
for (const e of SYSTEM) if (SAFE_SYSTEM.has(e.id)) cases.push({ name: "sys_" + e.id, text: SAFE_SYSTEM.get(e.id), id: e.id });
// translation: existing code -> sentences -> each other language
if (fs.existsSync(path.resolve(engineDir, "reverse.js"))) {
  const { stepsForTranslation } = require(path.resolve(engineDir, "reverse.js"));
  const SRC = { ".py": "python", ".R": "r", ".ps1": "powershell", ".cpp": "cpp" };
  for (const f of fs.readdirSync(path.join(here, "translate"))) {
    const src = SRC[path.extname(f)]; if (!src) continue;
    const t = stepsForTranslation(fs.readFileSync(path.join(here, "translate", f), "utf8"), src);
    cases.push({ name: "translate_" + f.replace(/\./g, "_"), text: t.steps, from: src === "powershell" ? "ps" : src });
  }
}
for (const f of fs.readdirSync(path.join(here, "steps"))) {
  const text = fs.readFileSync(path.join(here, "steps", f), "utf8");
  const only = /^#\s*languages:\s*(.+)/m.exec(text);          // "# languages: python, r" limits a steps file to those languages
  cases.push({ name: "steps_" + f.replace(/\.steps$/, ""), text, langs: only ? only[1].split(/[\s,]+/).filter(Boolean) : null });
}

const ext = { python: ".py", r: ".R", cpp: ".cpp", ps: ".ps1" };
function runOne(lang, file) {
  const opt = { cwd: work, encoding: "utf8", timeout: 180000, stdio: "pipe", env: { ...process.env, MPLBACKEND: "Agg", PYTHONIOENCODING: "utf-8" } };
  try {
    if (lang === "python") return { ok: true, out: cp.execFileSync(win ? "python" : "python3", ["-P", file], opt) };
    if (lang === "r") return { ok: true, out: cp.execFileSync("Rscript", [file], opt) };
    if (lang === "ps") {
      const env = { ...opt.env }; if (process.env.PS_EXE === "powershell") delete env.PSModulePath;   // PowerShell 7's module path confuses 5.1
      const out = cp.execFileSync(win ? (process.env.PS_EXE || "pwsh") : "pwsh", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", file], { ...opt, env });
      return { ok: true, out };
    }
    const exe = file.replace(/\.cpp$/, win ? ".exe" : "");
    if (win && !process.env.USE_GPP) cp.execFileSync("cl", ["/nologo", "/EHsc", "/std:c++17", "/O1", "/utf-8", "/w", file, "/Fe:" + exe, "/Fo:" + exe + ".obj"], opt);
    else cp.execFileSync("g++", ["-std=c++17", "-O0", "-w", file, "-o", exe], opt);
    return { ok: true, out: cp.execFileSync(exe, [], opt) };
  } catch (e) { return { ok: false, out: (e.stdout || "") + (e.stderr || "") + (e.message || "") }; }
}

let fails = 0, runs = 0, skipped = 0;
const report = [];
for (const lang of langArg.split(",")) {
  for (const c of cases) {
    if (only && !only.split(",").some((o) => c.name.startsWith(o))) continue;
    if (c.from === lang) continue;
    if (c.langs && !c.langs.includes(lang)) continue;
    const r = compile(c.text, lang);
    const last = r.blocks[r.blocks.length - 1];
    if (c.id && (!last.op || last.op.t !== "dict" || last.op.id !== c.id)) { fails++; report.push(`MATCH  ${lang} ${c.name}: "${c.text.split("\n").pop()}" was read as ${last.op ? last.op.t + " " + (last.op.id || "") : "nothing"}`); continue; }
    if (c.id && !last.ok) { skipped++; continue; }    // this language can't do it; the code says so
    const file = path.join(work, `${c.name}_${lang}${ext[lang]}`);
    if (lang === "ps") fs.writeFileSync(file, "\ufeff" + r.code); else fs.writeFileSync(file, r.code);
    runs++;
    const res = runOne(lang, file);
    if (!res.ok) { fails++; report.push(`FAIL   ${lang} ${c.name}\n${res.out.split("\n").slice(-12).map((l) => "         " + l).join("\n")}`); }
  }
}
console.log(report.join("\n"));
console.log(`\n${runs} scripts run, ${skipped} sentences not available in that language, ${fails} failures (work folder ${work})`);
process.exit(fails ? 1 : 0);
