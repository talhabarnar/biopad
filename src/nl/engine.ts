// Plain English -> Python. A small, predictable phrase grammar (no AI): each sentence becomes one block of code,
// imports and helper functions are added automatically, and sentences it can't read are reported, never guessed.

export interface Block { index: number; sentence: string; line: number; from: number; to: number; code: string[]; ok: boolean; note?: string; suggestions?: string[] }
export interface Result { code: string; blocks: Block[]; blockLines: [number, number][] /* code line span per block */ }

type Kind = "rows" | "df" | "seqs" | "lines" | "files" | "values" | "json" | "none";
interface Ctx {
  imports: Set<string>; helpers: Set<string>;
  folder: string | null;        // python expression of the current folder variable ("folder")
  data: { kind: Kind; v: string; what: string };   // the current thing we work on
  file: string | null;          // python variable of the last file path
  files: string | null;         // python variable of a file list
  fig: number; counts: string | null; argv: boolean;
}

// ---------------------------------------------------------------- helpers emitted into the script
const HELPERS: Record<string, string> = {
  num: `def num(x):
    """Turn text like '3.5' into a number (None if it isn't one)."""
    try:
        return float(x)
    except (TypeError, ValueError):
        return None`,
  read_fasta: `def read_fasta(path):
    """Read a FASTA file into a list of {'id', 'desc', 'seq'} records."""
    records, rec = [], None
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip()
            if line.startswith(">"):
                name, _, desc = line[1:].partition(" ")
                rec = {"id": name, "desc": desc, "seq": ""}
                records.append(rec)
            elif rec is not None:
                rec["seq"] += line.strip()
    return records`,
  read_fastq: `def read_fastq(path):
    """Read a FASTQ file (plain or .gz) into a list of {'id', 'seq', 'qual'} records."""
    opener = gzip.open if str(path).endswith(".gz") else open
    records = []
    with opener(path, "rt", encoding="utf-8") as f:
        while True:
            header = f.readline().rstrip()
            if not header:
                break
            seq = f.readline().rstrip()
            f.readline()
            qual = f.readline().rstrip()
            records.append({"id": header[1:].split()[0], "seq": seq, "qual": qual})
    return records`,
  read_vcf: `def read_vcf(path):
    """Read the variant lines of a VCF file into a list of dicts."""
    rows, header = [], None
    opener = gzip.open if str(path).endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as f:
        for line in f:
            if line.startswith("##"):
                continue
            fields = line.rstrip("\\n").split("\\t")
            if line.startswith("#"):
                header = [h.lstrip("#") for h in fields]
                continue
            rows.append(dict(zip(header, fields)))
    return rows`,
  gc: `def gc_content(seq):
    """Fraction of G and C bases in a sequence."""
    seq = seq.upper()
    return (seq.count("G") + seq.count("C")) / len(seq) if seq else 0.0`,
  revcomp: `def reverse_complement(seq):
    return seq.translate(str.maketrans("ACGTUNacgtun", "TGCAANtgcaan"))[::-1]`,
  translate: `CODONS = {a + b + c: aa for (a, b, c), aa in zip(
    ((x, y, z) for x in "TCAG" for y in "TCAG" for z in "TCAG"),
    "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG")}

def translate(seq):
    """Translate DNA to protein (standard code, stops as *)."""
    seq = seq.upper().replace("U", "T")
    return "".join(CODONS.get(seq[i:i + 3], "X") for i in range(0, len(seq) - 2, 3))`,
  write_fasta: `def write_fasta(records, path, width=70):
    with open(path, "w", encoding="utf-8") as f:
        for r in records:
            f.write(">" + r["id"] + (" " + r["desc"] if r.get("desc") else "") + "\\n")
            for i in range(0, len(r["seq"]), width):
                f.write(r["seq"][i:i + width] + "\\n")`,
};
const HELPER_IMPORTS: Record<string, string[]> = { read_fastq: ["import gzip"], read_vcf: ["import gzip"] };

// ---------------------------------------------------------------- phrase book (also used for suggestions)
export const EXAMPLES = [
  "Open the downloads folder",
  "Open the folder \"C:\\Users\\me\\data\"",
  "Take the file name from the command line",
  "List all csv files",
  "Find all fastq files in subfolders",
  "Read the csv file",
  "Read \"samples.csv\" with pandas",
  "Read the fasta file",
  "Read the fastq file",
  "Read the vcf file",
  "Read the text file",
  "Show the first 5 rows",
  "Show the column names",
  "Count the rows",
  "Count rows by tissue",
  "Keep rows where tissue is liver",
  "Keep rows where reads > 1000000",
  "Remove rows where gc is empty",
  "Sort by reads descending",
  "Get the column gc",
  "Calculate the mean of gc",
  "Show unique values of batch",
  "Count the sequences",
  "Calculate the GC content of each sequence",
  "Keep sequences longer than 500",
  "Sort sequences by length",
  "Reverse complement each sequence",
  "Translate each sequence",
  "Calculate the average length",
  "Plot a histogram of gc",
  "Plot reads against gc",
  "Make a bar chart of counts by tissue",
  "Save the result to \"filtered.csv\"",
  "Save the sequences to \"long.fasta\"",
  "Ask the user for a minimum length",
  "Print \"done\"",
];

// ---------------------------------------------------------------- splitting
const VERBS = /^(open|use|go|select|choose|pick|work|list|find|get|read|load|import|pull|take|parse|show|print|display|count|keep|filter|remove|drop|exclude|sort|order|calculate|compute|average|sum|plot|draw|make|create|save|write|export|ask|reverse|translate|add|say|repeat|for)\b/i;
export function splitSentences(text: string): { s: string; line: number; from: number; to: number }[] {
  const out: { s: string; line: number; from: number; to: number }[] = [];
  let off = 0;
  text.split("\n").forEach((rawLine, ln) => {
    const line = rawLine.replace(/\r$/, "");
    if (/^\s*(#|\/\/)/.test(line)) { off += rawLine.length + 1; return; }
    // protect quoted strings and paths while splitting
    const masked = line.replace(/"[^"]*"|'[^']*'|`[^`]*`/g, (m) => "\u0001".repeat(m.length)).replace(/[A-Za-z]:\\[^\s]*|~?\/[^\s]+/g, (m) => "\u0001".repeat(m.length));
    const cuts: number[] = [0];
    const re = /(\.\s+|\.$|;\s*|,?\s+then\s+|,?\s+and then\s+)/gi; let m: RegExpExecArray | null;
    while ((m = re.exec(masked))) {
      if (/^\.\d/.test(masked.slice(m.index, m.index + 2))) continue; // decimal number
      cuts.push(m.index, m.index + m[0].length);
    }
    cuts.push(line.length);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      let a = cuts[i], b = cuts[i + 1];
      // "and <verb>" also starts a new sentence
      const seg = masked.slice(a, b); const andRe = /\s+and\s+(?=[a-z])/gi; let am: RegExpExecArray | null; let start = a;
      while ((am = andRe.exec(seg))) {
        const rest = line.slice(a + am.index + am[0].length);
        if (VERBS.test(rest)) { push(start, a + am.index); start = a + am.index + am[0].length; }
      }
      push(start, b);
    }
    function push(x: number, y: number) {
      const s = line.slice(x, y).trim().replace(/[.;]+$/, "");
      if (!s || /^(#|\/\/)/.test(s)) return;
      const lead = line.slice(x, y).search(/\S/);
      out.push({ s, line: ln, from: off + x + Math.max(0, lead), to: off + x + Math.max(0, lead) + s.length });
    }
    off += rawLine.length + 1;
  });
  return out;
}

// ---------------------------------------------------------------- small parsers
const NUMWORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, hundred: 100 };
function firstNumber(s: string): number | null {
  const m = /(-?\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/i.exec(s);
  if (m) { let n = +m[1]; const u = (m[2] || "").toLowerCase(); if (u === "k" || u === "thousand") n *= 1e3; if (u === "m" || u === "million") n *= 1e6; return n; }
  const w = /\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty|hundred)\b/i.exec(s); return w ? NUMWORDS[w[1].toLowerCase()] : null;
}
function quoted(s: string): string | null { const m = /"([^"]*)"|'([^']*)'|`([^`]*)`/.exec(s); return m ? (m[1] ?? m[2] ?? m[3]) : null; }
function pathIn(s: string): string | null { const q = quoted(s); if (q && /[\\/]|^[A-Za-z]:|^~/.test(q)) return q; const m = /([A-Za-z]:\\[^\s"']*|~?\/[^\s"']+)/.exec(s); return m ? m[1].replace(/[.,;]$/, "") : null; }
function fileNameIn(s: string): string | null {
  const q = quoted(s); if (q && /\.\w{1,6}$/.test(q)) return q;
  const m = /\b([\w\-]+\.(csv|tsv|txt|tab|fa|fasta|fna|faa|fq|fastq|vcf|json|gz|bed|gff3?|gtf|sam|xlsx|png|pdf|svg))\b/i.exec(s); return m ? m[1] : null;
}
const py = (x: string) => JSON.stringify(x);
const pyPath = (p: string) => { let x = p.replace(/^~[\\/]?/, ""); if (p.startsWith("~")) return `Path.home() / ${py(x)}`; return `Path(r${py(p).replace(/\\\\/g, "\\")})`; };
function colName(s: string, after: RegExp): string | null {
  const q = quoted(s); if (q && !/[\\/.]/.test(q)) return q;
  const m = after.exec(s); if (!m) return null;
  const rest = s.slice(m.index + m[0].length).trim();
  const w = /^(?:the\s+)?(?:column\s+)?([A-Za-z_][\w.\-]*)/.exec(rest);
  return w && !/^(the|a|an|each|every|all|it|them|column|rows?|values?)$/i.test(w[1]) ? w[1] : null;
}
const FILETYPES: [RegExp, string, string][] = [
  [/\b(csv)\b/i, "csv", "*.csv"], [/\b(tsv|tab[- ]separated)\b/i, "tsv", "*.tsv"], [/\b(fasta|\.fa\b|fna|faa)\b/i, "fasta", "*.fa*"],
  [/\b(fastq|\.fq\b|reads? file)\b/i, "fastq", "*.f*q*"], [/\b(vcf|variant)\b/i, "vcf", "*.vcf*"], [/\b(json)\b/i, "json", "*.json"],
  [/\b(text|txt)\b/i, "text", "*.txt"], [/\b(excel|xlsx)\b/i, "excel", "*.xlsx"],
];
function fileType(s: string): [string, string] | null { for (const [re, t, g] of FILETYPES) if (re.test(s)) return [t, g]; return null; }
function typeFromName(n: string): string | null {
  const x = n.toLowerCase().replace(/\.gz$/, "");
  if (/\.csv$/.test(x)) return "csv"; if (/\.(tsv|tab)$/.test(x)) return "tsv"; if (/\.(fa|fasta|fna|faa|ffn)$/.test(x)) return "fasta";
  if (/\.(fq|fastq)$/.test(x)) return "fastq"; if (/\.vcf$/.test(x)) return "vcf"; if (/\.json$/.test(x)) return "json"; if (/\.xlsx$/.test(x)) return "excel"; return "text";
}

// condition parser: "<col> is liver", "reads > 1000", "gc above 0.5", "length longer than 500", "name contains 'x'"
function condition(s: string, ctx: Ctx, item: string): { expr: string; desc: string } | null {
  const t = s.replace(/^.*?\b(where|with|whose|if|that have|having)\b\s*/i, "");
  const seqs = ctx.data.kind === "seqs";
  const longer = /\b(longer|shorter)\s+than\s+(\d[\d.,]*)/i.exec(s);
  if (longer && seqs) return { expr: `len(${item}["seq"]) ${longer[1].toLowerCase() === "longer" ? ">" : "<"} ${longer[2].replace(/,/g, "")}`, desc: `length ${longer[1].toLowerCase() === "longer" ? ">" : "<"} ${longer[2]}` };
  const ops: [RegExp, string][] = [[/\s*(>=|at least|no less than)\s*/i, ">="], [/\s*(<=|at most|no more than)\s*/i, "<="], [/\s*(>|greater than|more than|above|over|bigger than|higher than)\s*/i, ">"],
    [/\s*(<|less than|smaller than|below|under|lower than|fewer than)\s*/i, "<"], [/\s*(!=|is not|isn't|not equal to|does not equal)\s*/i, "!="], [/\s*(==|=|equals|is equal to|is)\s*/i, "=="]];
  const contains = /^(?:the\s+)?(?:column\s+)?([\w.\-]+|"[^"]+")\s+(contains|includes|starts with|ends with)\s+(.+)$/i.exec(t);
  if (contains) {
    const col = contains[1].replace(/"/g, ""); const val = (quoted(contains[3]) ?? contains[3]).trim();
    const field = seqs && /^(seq|sequence)$/i.test(col) ? `${item}["seq"]` : seqs && /^(id|name)$/i.test(col) ? `${item}["id"]` : ctx.data.kind === "df" ? `${ctx.data.v}[${py(col)}].astype(str)` : `${item}.get(${py(col)}, "")`;
    const m = contains[2].toLowerCase();
    if (ctx.data.kind === "df") return { expr: m === "contains" || m === "includes" ? `${field}.str.contains(${py(val)}, regex=False)` : m === "starts with" ? `${field}.str.startswith(${py(val)})` : `${field}.str.endswith(${py(val)})`, desc: `${col} ${m} ${val}` };
    return { expr: m === "contains" || m === "includes" ? `${py(val)} in ${field}` : m === "starts with" ? `${field}.startswith(${py(val)})` : `${field}.endswith(${py(val)})`, desc: `${col} ${m} ${val}` };
  }
  const empty = /^(?:the\s+)?(?:column\s+)?([\w.\-]+)\s+is\s+(empty|missing|blank|not empty)\b/i.exec(t);
  if (empty) {
    const col = empty[1]; const not = /not/.test(empty[2]);
    if (ctx.data.kind === "df") return { expr: `${not ? "" : "~"}${ctx.data.v}[${py(col)}].notna()`, desc: `${col} ${empty[2]}` };
    return { expr: `${not ? "" : "not "}${item}.get(${py(col)}, "").strip()`, desc: `${col} ${empty[2]}` };
  }
  for (const [re, op] of ops) {
    const m = new RegExp(`^(?:the\\s+)?(?:column\\s+)?("[^"]+"|[\\w.\\-]+(?:\\s+content)?)${re.source}(.+)$`, "i").exec(t);
    if (!m) continue;
    let col = m[1].replace(/"/g, "").replace(/\s+content$/i, ""); const rawVal = m[m.length - 1].trim().replace(/[.]$/, "");
    const val = quoted(rawVal) ?? rawVal; const n = firstNumber(val);
    const isNum = n !== null && /^-?[\d.,]+\s*(k|m|million|thousand)?$/i.test(val.replace(/,/g, ""));
    if (seqs) {
      const lc = col.toLowerCase();
      const field = lc === "gc" ? (ctx.helpers.add("gc"), `gc_content(${item}["seq"])`) : /^(length|len|size)$/.test(lc) ? `len(${item}["seq"])` : /^(id|name)$/.test(lc) ? `${item}["id"]` : `${item}.get(${py(col)})`;
      return { expr: `${field} ${op} ${isNum ? n : py(val)}`, desc: `${col} ${op} ${val}` };
    }
    if (ctx.data.kind === "df") return { expr: `${ctx.data.v}[${py(col)}] ${op} ${isNum ? n : py(val)}`, desc: `${col} ${op} ${val}` };
    if (isNum && op !== "==" && op !== "!=") { ctx.helpers.add("num"); return { expr: `(num(${item}.get(${py(col)})) or 0) ${op} ${n}`, desc: `${col} ${op} ${n}` }; }
    if (isNum) { ctx.helpers.add("num"); return { expr: `num(${item}.get(${py(col)})) ${op} ${n}`, desc: `${col} ${op} ${n}` }; }
    return { expr: `${item}.get(${py(col)}) ${op} ${py(val)}`, desc: `${col} ${op} ${val}` };
  }
  return null;
}

function folderExpr(s: string): string | null {
  const p = pathIn(s); if (p && !/\.\w{1,6}$/.test(p)) return pyPath(p);
  if (/\bdownloads?\b/i.test(s)) return `Path.home() / "Downloads"`;
  if (/\bdesktop\b/i.test(s)) return `Path.home() / "Desktop"`;
  if (/\bdocuments\b/i.test(s)) return `Path.home() / "Documents"`;
  if (/\bhome (folder|directory)\b/i.test(s)) return `Path.home()`;
  return null;
}
function inlineFolder(s: string, ctx: Ctx, L: string[]) {
  const e = folderExpr(s); if (!e) return;
  ctx.imports.add("from pathlib import Path"); ctx.imports.add("import sys");
  L.push(`folder = ${e}`); ctx.folder = "folder";
}

// ---------------------------------------------------------------- the grammar
type Rule = { name: string; test: RegExp; gen: (s: string, ctx: Ctx, L: string[]) => string | void };
const need = (ctx: Ctx, ...kinds: Kind[]) => kinds.includes(ctx.data.kind);
const what = (ctx: Ctx) => ctx.data.what;

const RULES: Rule[] = [
  { name: "print text", test: /^(print|say|write out|show the message|display the message)\s+["'`]/i, gen: (s, ctx, L) => { L.push(`print(${py(quoted(s) || "")})`); } },
  { name: "command line", test: /\b(command[- ]line|argument|argv|parameter)\b/i, gen: (s, ctx, L) => {
    ctx.imports.add("import sys"); ctx.imports.add("from pathlib import Path");
    L.push(`if len(sys.argv) < 2:`, `    sys.exit("Usage: python script.py <file>")`, `path = Path(sys.argv[1])`);
    ctx.file = "path"; ctx.argv = true;
  } },
  { name: "ask user", test: /^(ask|prompt)\b/i, gen: (s, ctx, L) => {
    const thing = s.replace(/^(ask|prompt)\s+(the\s+)?(user\s+)?(for\s+)?(a|an|the)?\s*/i, "").trim() || "value";
    const v = thing.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "answer";
    const isNum = /\b(number|count|length|minimum|maximum|min|max|size|threshold|limit|amount)\b/i.test(thing);
    L.push(isNum ? `${v} = float(input(${py(thing[0].toUpperCase() + thing.slice(1) + ": ")}))` : `${v} = input(${py(thing[0].toUpperCase() + thing.slice(1) + ": ")})`);
  } },
  { name: "folder", test: /\b(folder|directory|dir)\b|\b(downloads?|desktop|documents|home)\b/i, gen: (s, ctx, L) => {
    if (/\b(list|find|read|load|open|show)\b.*\bfiles?\b/i.test(s) && !/\b(open|use|go to|select|choose|pick|work in)\s+(the\s+)?(my\s+)?(\w+\s+)?(folder|directory)/i.test(s)) return "skip";
    ctx.imports.add("from pathlib import Path");
    const p = pathIn(s); let expr: string;
    if (p) expr = pyPath(p);
    else if (/\bdownloads?\b/i.test(s)) expr = `Path.home() / "Downloads"`;
    else if (/\bdesktop\b/i.test(s)) expr = `Path.home() / "Desktop"`;
    else if (/\bdocuments\b/i.test(s)) expr = `Path.home() / "Documents"`;
    else if (/\bhome\b/i.test(s)) expr = `Path.home()`;
    else if (/\b(current|this|working|script)\b/i.test(s)) expr = `Path.cwd()`;
    else { const q = quoted(s); expr = q ? `Path(${py(q)})` : `Path.cwd()`; }
    L.push(`folder = ${expr}`, `if not folder.is_dir():`, `    sys.exit(f"Folder not found: {folder}")`);
    ctx.imports.add("import sys"); ctx.folder = "folder";
  } },
  { name: "list files", test: /\b(list|find|show|get|collect)\b.*\bfiles?\b/i, gen: (s, ctx, L) => {
    ctx.imports.add("from pathlib import Path"); inlineFolder(s, ctx, L);
    const base = ctx.folder || "Path.cwd()";
    const ft = fileType(s); const ext = /\.(\w{1,6})\b/.exec(s);
    const glob = ext ? `*.${ext[1]}` : ft ? ft[1] : "*";
    const rec = /\b(recursive(ly)?|subfolders?|sub-?directories|all folders|inside)\b/i.test(s);
    L.push(`files = sorted(p for p in ${base}.${rec ? "rglob" : "glob"}(${py(glob)}) if p.is_file())`, `print(f"Found {len(files)} file(s)")`, `for p in files:`, `    print(" ", p.name)`);
    ctx.files = "files"; ctx.data = { kind: "files", v: "files", what: "files" };
  } },
  { name: "read file", test: /\b(read|load|open|import|pull|take|parse|get)\b.*(\bfiles?\b|\b(csv|tsv|fasta|fastq|vcf|json|excel|text)\b|\.\w{1,6}\b|"[^"]+")/i, gen: (s, ctx, L) => {
    ctx.imports.add("from pathlib import Path"); ctx.imports.add("import sys");
    const name = fileNameIn(s); const ft = name ? [typeFromName(name), ""] : fileType(s);
    const type = ft ? ft[0]! : ctx.file ? "text" : null;
    if (!type && !name) return "skip";
    const pandas = /\b(pandas|dataframe|data frame)\b/i.test(s) || type === "excel";
    const all = /\b(all|each|every)\b/i.test(s) && !name;
    if (!name || !pathIn(name)) inlineFolder(s, ctx, L);
    const base = ctx.folder || "Path.cwd()";
    if (name) { L.push(`path = ${pathIn(name) ? pyPath(name) : `${base} / ${py(name)}`}`); }
    else if (ctx.argv && ctx.file) { /* use the path from the command line */ }
    else if (!all) {
      const glob = ft![1] || "*";
      L.push(`matches = sorted(${base}.glob(${py(glob)}))`, `if not matches:`, `    sys.exit(f"No ${type!.toUpperCase()} file found in {${base}}")`, `path = matches[0]`, `print(f"Reading {path.name}")`);
    }
    const reader = (pv: string, v: string): string[] => {
      switch (type) {
        case "csv": case "tsv":
          if (pandas) { ctx.imports.add("import pandas as pd"); return [`${v} = pd.read_csv(${pv}${type === "tsv" ? `, sep="\\t"` : ""})`]; }
          ctx.imports.add("import csv");
          return [`with open(${pv}, newline="", encoding="utf-8") as f:`, `    ${v} = list(csv.DictReader(f${type === "tsv" ? `, delimiter="\\t"` : ""}))`];
        case "excel": ctx.imports.add("import pandas as pd"); return [`${v} = pd.read_excel(${pv})`];
        case "fasta": ctx.helpers.add("read_fasta"); return [`${v} = read_fasta(${pv})`];
        case "fastq": ctx.helpers.add("read_fastq"); return [`${v} = read_fastq(${pv})`];
        case "vcf": ctx.helpers.add("read_vcf"); return [`${v} = read_vcf(${pv})`];
        case "json": ctx.imports.add("import json"); return [`with open(${pv}, encoding="utf-8") as f:`, `    ${v} = json.load(f)`];
        default: return [`with open(${pv}, encoding="utf-8") as f:`, `    ${v} = [line.rstrip("\\n") for line in f]`];
      }
    };
    const kind: Kind = type === "fasta" || type === "fastq" ? "seqs" : type === "json" ? "json" : type === "text" ? "lines" : pandas ? "df" : "rows";
    const v = kind === "seqs" ? (type === "fastq" ? "reads" : "records") : kind === "df" ? "df" : kind === "lines" ? "lines" : kind === "json" ? "data" : type === "vcf" ? "variants" : "rows";
    if (all) {
      const glob = ft![1] || "*";
      L.push(`tables = {}`, `for p in sorted(${base}.glob(${py(glob)})):`, ...reader("p", "tables[p.name]").map((x) => "    " + x), `print(f"Read {len(tables)} file(s)")`);
      ctx.data = { kind: "none", v: "tables", what: "files" }; return;
    }
    L.push(...reader("path", v));
    const unit = kind === "seqs" ? (type === "fastq" ? "reads" : "sequences") : kind === "lines" ? "lines" : type === "vcf" ? "variants" : "rows";
    if (kind === "df") L.push(`print(f"{len(df)} rows, {len(df.columns)} columns")`); else if (kind !== "json") L.push(`print(f"{len(${v})} ${unit}")`);
    ctx.file = "path"; ctx.data = { kind, v, what: unit };
  } },
  { name: "show columns", test: /\b(show|print|list|display|what are)\b.*\b(columns?|column names|header|fields)\b/i, gen: (s, ctx, L) => {
    if (need(ctx, "df")) L.push(`print(list(${ctx.data.v}.columns))`);
    else if (need(ctx, "rows")) L.push(`print(list(${ctx.data.v}[0].keys()) if ${ctx.data.v} else [])`);
    else if (need(ctx, "seqs")) L.push(`print(list(${ctx.data.v}[0].keys()) if ${ctx.data.v} else [])`);
    else return "need-data";
  } },
  { name: "unique", test: /\b(unique|distinct|different)\b/i, gen: (s, ctx, L) => {
    const col = colName(s, /\b(of|from)\b/i) || colName(s, /\b(in|values)\b/i); if (!col) return "unclear";
    if (need(ctx, "df")) { L.push(`values = sorted(${ctx.data.v}[${py(col)}].dropna().unique())`); }
    else if (need(ctx, "rows")) L.push(`values = sorted({r.get(${py(col)}) for r in ${ctx.data.v}})`);
    else return "need-data";
    L.push(`print(f"{len(values)} unique values:", values)`);
  } },
  { name: "count by", test: /\b(count|how many)\b.*\b(by|per|for each|in each|grouped by)\s+\w+/i, gen: (s, ctx, L) => {
    const col = colName(s, /\b(by|per|for each|in each|grouped by)\b/i); if (!col) return "unclear";
    if (need(ctx, "df")) { L.push(`counts = ${ctx.data.v}[${py(col)}].value_counts()`, `print(counts)`); ctx.counts = "counts"; return; }
    if (!need(ctx, "rows", "seqs")) return "need-data";
    ctx.imports.add("from collections import Counter");
    L.push(`counts = Counter(r.get(${py(col)}) for r in ${ctx.data.v})`, `for value, n in counts.most_common():`, `    print(value, n)`);
    ctx.counts = "counts";
  } },
  { name: "count", test: /^(count|how many)\b/i, gen: (s, ctx, L) => {
    if (ctx.data.kind === "none") return "need-data";
    L.push(`print(f"{len(${ctx.data.v})} ${what(ctx)}")`);
  } },
  { name: "filter", test: /^(keep|filter|select|only keep|retain|remove|drop|exclude|delete|discard)\b/i, gen: (s, ctx, L) => {
    if (!need(ctx, "rows", "df", "seqs", "lines")) return "need-data";
    const neg = /^(remove|drop|exclude|delete|discard)\b/i.test(s); const v = ctx.data.v;
    if (need(ctx, "lines")) {
      const q = quoted(s) ?? s.replace(/^.*\b(contain|containing|with|have|has)\b\s*/i, "").trim();
      L.push(`${v} = [line for line in ${v} if ${neg ? "not " : ""}(${py(q)} in line)]`, `print(f"{len(${v})} lines left")`); return;
    }
    const c = condition(s, ctx, need(ctx, "seqs") ? "r" : "r"); if (!c) return "unclear";
    if (need(ctx, "df")) { L.push(`${v} = ${v}[${neg ? "~" : ""}(${c.expr})]`, `print(f"{len(${v})} rows left")`); return; }
    L.push(`${v} = [r for r in ${v} if ${neg ? "not " : ""}(${c.expr})]`, `print(f"{len(${v})} ${what(ctx)} left (${neg ? "removed" : "kept"}: ${c.desc.replace(/"/g, "'")})")`);
  } },
  { name: "sort", test: /^(sort|order|rank)\b/i, gen: (s, ctx, L) => {
    const desc = /\b(desc|descending|largest|biggest|highest|longest|reverse|most|decreasing)\b/i.test(s); const v = ctx.data.v;
    if (need(ctx, "seqs")) {
      const key = /\bgc\b/i.test(s) ? (ctx.helpers.add("gc"), `gc_content(r["seq"])`) : /\b(id|name)\b/i.test(s) ? `r["id"]` : `len(r["seq"])`;
      L.push(`${v}.sort(key=lambda r: ${key}${desc ? ", reverse=True" : ""})`); return;
    }
    const col = colName(s, /\bby\b/i); if (!col) return "unclear";
    if (need(ctx, "df")) { L.push(`${v} = ${v}.sort_values(${py(col)}, ascending=${desc ? "False" : "True"})`); return; }
    if (need(ctx, "rows")) { ctx.helpers.add("num"); L.push(`${v}.sort(key=lambda r: (num(r.get(${py(col)})) is not None, num(r.get(${py(col)})) or 0, r.get(${py(col)}, "")), reverse=${desc ? "True" : "False"})`); return; }
    if (need(ctx, "values", "lines", "files")) { L.push(`${v} = sorted(${v}${desc ? ", reverse=True" : ""})`); return; }
    return "need-data";
  } },
  { name: "gc content", test: /\bgc[- ]?(content|%|percent|fraction)\b|\b(calculate|compute|add|get)\s+(the\s+)?gc\b/i, gen: (s, ctx, L) => {
    if (/^(plot|draw|make|keep|filter|remove|sort)/i.test(s) || /\b(mean|average|avg|sum|total|max|min|median)\b/i.test(s)) return "skip";
    if (!need(ctx, "seqs")) return "need-seqs";
    ctx.helpers.add("gc"); const v = ctx.data.v;
    L.push(`for r in ${v}:`, `    r["gc"] = gc_content(r["seq"])`, `    print(r["id"], f"{r['gc']:.1%}")`);
  } },
  { name: "reverse complement", test: /\breverse[- ]complement\b/i, gen: (s, ctx, L) => {
    if (!need(ctx, "seqs")) return "need-seqs";
    ctx.helpers.add("revcomp"); L.push(`for r in ${ctx.data.v}:`, `    r["seq"] = reverse_complement(r["seq"])`);
  } },
  { name: "translate", test: /\btranslate\b/i, gen: (s, ctx, L) => {
    if (!need(ctx, "seqs")) return "need-seqs";
    ctx.helpers.add("translate"); L.push(`for r in ${ctx.data.v}:`, `    r["protein"] = translate(r["seq"])`, `    print(r["id"], r["protein"][:60])`);
  } },
  { name: "plot", test: /^(plot|draw|make|create|show)\b.*\b(plot|chart|graph|histogram|scatter|bar|boxplot|box plot)\b|^plot\b/i, gen: (s, ctx, L) => {
    ctx.imports.add("import matplotlib.pyplot as plt"); const v = ctx.data.v;
    const vs = /\b(\w+)\s+(against|vs\.?|versus)\s+(\w+)/i.exec(s);
    const out = fileNameIn(s); ctx.fig++;
    const field = (c: string) => need(ctx, "df") ? `${v}[${py(c)}]` : need(ctx, "seqs") ? (/^gc$/i.test(c) ? (ctx.helpers.add("gc"), `[gc_content(r["seq"]) for r in ${v}]`) : `[len(r["seq"]) for r in ${v}]`) : (ctx.helpers.add("num"), `[num(r.get(${py(c)})) for r in ${v}]`);
    L.push(`plt.figure(figsize=(7, 4.5))`);
    if (vs) { L.push(`plt.scatter(${field(vs[3])}, ${field(vs[1])}, s=12, alpha=0.7)`, `plt.xlabel(${py(vs[3])})`, `plt.ylabel(${py(vs[1])})`); }
    else if (/\bbar\b/i.test(s) || /\bcounts?\b/i.test(s)) {
      const col = colName(s, /\b(by|of|per)\b/i);
      if (!col && ctx.counts) L.push(`plt.bar([str(k) for k in ${ctx.counts}.keys()], list(${ctx.counts}.values()))`);
      else if (col) { ctx.imports.add("from collections import Counter"); L.push(need(ctx, "df") ? `counts = ${v}[${py(col)}].value_counts()` : `counts = Counter(r.get(${py(col)}) for r in ${v})`, `plt.bar([str(k) for k in counts.keys()], list(counts.values()))`, `plt.xlabel(${py(col)})`, `plt.ylabel("count")`); }
      else return "unclear";
    } else {
      if (need(ctx, "values")) L.push(`plt.hist([x for x in ${v} if x is not None], bins=30)`);
      else {
        const col = colName(s, /\b(of|for)\b/i) || (need(ctx, "seqs") ? "length" : null); if (!col) return "unclear";
        L.push(`values = [x for x in ${field(col)} if x is not None]`, `plt.hist(values, bins=30, color="#4f8cff", edgecolor="white")`, `plt.xlabel(${py(col)})`, `plt.ylabel("count")`);
      }
    }
    L.push(`plt.title(${py(s.replace(/^(plot|draw|make|create|show)\s+(a|an|the)?\s*/i, "").replace(/\s+to\s+"?[\w.\-]+\.(png|pdf|svg)"?$/i, ""))})`, `plt.tight_layout()`);
    if (out && /\.(png|pdf|svg)$/i.test(out)) L.push(`plt.savefig(${ctx.folder ? `${ctx.folder} / ${py(out)}` : py(out)}, dpi=150)`, `print("Saved ${out}")`);
    else L.push(`plt.show()`);
  } },
  { name: "stat", test: /\b(mean|average|avg|sum|total|max|maximum|largest|min|minimum|smallest|median|standard deviation|std)\b/i, gen: (s, ctx, L) => {
    if (/^(plot|draw|sort|keep|filter)/i.test(s)) return "skip";
    const word = /\b(mean|average|avg|sum|total|max|maximum|largest|min|minimum|smallest|median|standard deviation|std)\b/i.exec(s)![1].toLowerCase();
    const fn = /mean|average|avg/.test(word) ? "mean" : /sum|total/.test(word) ? "sum" : /max|largest/.test(word) ? "max" : /min|smallest/.test(word) ? "min" : /median/.test(word) ? "median" : "stdev";
    if (need(ctx, "seqs")) {
      const field = /\bgc\b/i.test(s) ? (ctx.helpers.add("gc"), `gc_content(r["seq"])`) : `len(r["seq"])`;
      if (fn === "mean" || fn === "median" || fn === "stdev") ctx.imports.add("import statistics");
      L.push(`values = [${field} for r in ${ctx.data.v}]`, `result = (${fn === "mean" || fn === "median" || fn === "stdev" ? `statistics.${fn}(values)` : `${fn}(values)`}) if len(values) > ${fn === "stdev" ? 1 : 0} else None`, `print(${py(`${word} ${/\bgc\b/i.test(s) ? "GC" : "length"}:`)}, round(result, 3) if result is not None else "n/a")`);
      return;
    }
    const col = colName(s, new RegExp(`\\b${word}\\s+(of|in|for)?`, "i")) || colName(s, /\b(of|in|for)\b/i); if (!col) return "unclear";
    if (need(ctx, "df")) { const m = fn === "stdev" ? "std" : fn; L.push(`result = ${ctx.data.v}[${py(col)}].${m}()`, `print(${py(`${word} of ${col}:`)}, result)`); return; }
    if (!need(ctx, "rows")) return "need-data";
    ctx.helpers.add("num");
    if (fn === "mean" || fn === "median" || fn === "stdev") ctx.imports.add("import statistics");
    L.push(`values = [x for x in (num(r.get(${py(col)})) for r in ${ctx.data.v}) if x is not None]`, `result = (${fn === "mean" || fn === "median" || fn === "stdev" ? `statistics.${fn}(values)` : `${fn}(values)`}) if len(values) > ${fn === "stdev" ? 1 : 0} else None`, `print(${py(`${word} of ${col}:`)}, result)`);
  } },
  { name: "get column", test: /\b(get|take|extract|pull out)\b.*\bcolumn\b/i, gen: (s, ctx, L) => {
    const col = colName(s, /\bcolumn\b/i); if (!col) return "unclear";
    if (need(ctx, "df")) L.push(`values = ${ctx.data.v}[${py(col)}].tolist()`);
    else if (need(ctx, "rows")) L.push(`values = [r.get(${py(col)}) for r in ${ctx.data.v}]`);
    else return "need-data";
    L.push(`print(values[:10], "..." if len(values) > 10 else "")`);
    ctx.data = { kind: "values", v: "values", what: col };
  } },
  { name: "save", test: /^(save|write|export|store|output)\b/i, gen: (s, ctx, L) => {
    const name = fileNameIn(s) || (need(ctx, "seqs") ? "output.fasta" : need(ctx, "lines") ? "output.txt" : "output.csv");
    const target = ctx.folder ? `${ctx.folder} / ${py(name)}` : py(name); const v = ctx.data.v;
    const t = typeFromName(name);
    if (/\bcounts?\b/i.test(s) && ctx.counts) { L.push(`with open(${target}, "w", encoding="utf-8") as f:`, `    for k, n in ${ctx.counts}.items():`, `        f.write(f"{k}\\t{n}\\n")`, `print("Saved", ${target})`); return; }
    if (need(ctx, "df")) { L.push(t === "excel" ? `${v}.to_excel(${target}, index=False)` : `${v}.to_csv(${target}, index=False${t === "tsv" ? `, sep="\\t"` : ""})`); }
    else if (need(ctx, "seqs")) {
      if (t === "csv" || t === "tsv") { ctx.imports.add("import csv"); L.push(`with open(${target}, "w", newline="", encoding="utf-8") as f:`, `    w = csv.DictWriter(f, fieldnames=list(${v}[0].keys())${t === "tsv" ? `, delimiter="\\t"` : ""})`, `    w.writeheader()`, `    w.writerows(${v})`); }
      else { ctx.helpers.add("write_fasta"); L.push(`write_fasta(${v}, ${target})`); }
    } else if (need(ctx, "rows")) { ctx.imports.add("import csv"); L.push(`with open(${target}, "w", newline="", encoding="utf-8") as f:`, `    w = csv.DictWriter(f, fieldnames=list(${v}[0].keys()) if ${v} else []${t === "tsv" ? `, delimiter="\\t"` : ""})`, `    w.writeheader()`, `    w.writerows(${v})`); }
    else if (need(ctx, "lines", "files", "values")) { L.push(`with open(${target}, "w", encoding="utf-8") as f:`, need(ctx, "values") && /counts/.test(v) ? `    for k, n in ${v}.items():\n        f.write(f"{k}\\t{n}\\n")` : `    for x in ${v}:\n        f.write(f"{x}\\n")`); }
    else if (need(ctx, "json")) { ctx.imports.add("import json"); L.push(`with open(${target}, "w", encoding="utf-8") as f:`, `    json.dump(${v}, f, indent=2)`); }
    else return "need-data";
    L.push(`print("Saved", ${target})`);
  } },
  { name: "show", test: /^(show|print|display|preview|look at|view)\b/i, gen: (s, ctx, L) => {
    const n = firstNumber(s); const last = /\blast\b/i.test(s); const v = ctx.data.v;
    if (ctx.data.kind === "none") return "need-data";
    if (/\b(summary|statistics|stats|describe)\b/i.test(s) && need(ctx, "df")) { L.push(`print(${v}.describe())`); return; }
    if (need(ctx, "values") || need(ctx, "json")) { L.push(`print(${v})`); return; }
    const k = n ?? (/\b(all|everything|every)\b/i.test(s) ? null : 5);
    if (need(ctx, "df")) { L.push(k === null ? `print(${v}.to_string())` : `print(${v}.${last ? "tail" : "head"}(${k}))`); return; }
    const sl = k === null ? "" : last ? `[-${k}:]` : `[:${k}]`;
    if (need(ctx, "seqs")) { L.push(`for r in ${v}${sl}:`, `    print(r["id"], len(r["seq"]), r["seq"][:60] + ("..." if len(r["seq"]) > 60 else ""))`); return; }
    if (need(ctx, "files")) { L.push(`for p in ${v}${sl}:`, `    print(p)`); return; }
    L.push(`for item in ${v}${sl}:`, `    print(item)`);
  } },
];

const HINT: Record<string, string> = {
  "need-data": "There is nothing loaded yet. Read a file first (e.g. \"Read the csv file\").",
  "need-seqs": "This works on sequences. Read a FASTA or FASTQ file first.",
  unclear: "I recognised the action but not which column or value. Put the column name in quotes, e.g. Keep rows where \"tissue\" is liver.",
};

export function toPython(text: string): Result {
  const ctx: Ctx = { imports: new Set(), helpers: new Set(), folder: null, data: { kind: "none", v: "", what: "" }, file: null, files: null, fig: 0, counts: null, argv: false };
  const blocks: Block[] = [];
  splitSentences(text).forEach((sen, i) => {
    const L: string[] = []; let ok = false; let note: string | undefined;
    for (const r of RULES) {
      if (!r.test.test(sen.s)) continue;
      const res = r.gen(sen.s, ctx, L);
      if (res === "skip") { L.length = 0; continue; }
      if (typeof res === "string") { note = HINT[res]; L.length = 0; break; }
      ok = true; break;
    }
    const b: Block = { index: i, sentence: sen.s, line: sen.line, from: sen.from, to: sen.to, code: L, ok, note };
    if (!ok && !note) b.suggestions = suggest(sen.s);
    blocks.push(b);
  });
  // assemble
  const out: string[] = [];
  const imports = [...ctx.imports]; for (const h of ctx.helpers) for (const i of HELPER_IMPORTS[h] || []) if (!imports.includes(i)) imports.push(i);
  const order = (x: string) => (x.startsWith("import ") ? 0 : 1) + (/pandas|matplotlib/.test(x) ? 2 : 0);
  imports.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  out.push(`# Generated by BioPad from plain English. Edit freely.`);
  if (imports.length) out.push(...imports, "");
  for (const h of ["num", "gc", "revcomp", "translate", "read_fasta", "read_fastq", "read_vcf", "write_fasta"]) if (ctx.helpers.has(h)) out.push(...HELPERS[h].split("\n"), "");
  const spans: [number, number][] = [];
  for (const b of blocks) {
    const start = out.length;
    out.push(`# ${b.index + 1}. ${b.sentence}`);
    if (b.ok) out.push(...b.code.flatMap((l) => l.split("\n")));
    else out.push(`# TODO: not understood${b.note ? " – " + b.note : ""}`);
    out.push("");
    spans.push([start, out.length - 2]);
  }
  return { code: out.join("\n").trimEnd() + "\n", blocks, blockLines: spans };
}

// closest example phrases for a sentence that wasn't understood
const STOP = new Set(["the", "a", "an", "of", "to", "in", "by", "and", "for", "on", "with", "it", "my", "all", "each", "file", "from", "is", "this", "that"]);
export function suggest(s: string): string[] {
  const words = new Set((s.toLowerCase().match(/[a-z]+/g) || []).filter((w) => !STOP.has(w)));
  const scored = EXAMPLES.map((e) => { const ew = e.toLowerCase().match(/[a-z]+/g) || []; let k = 0; ew.forEach((w, i) => { if (words.has(w)) k += (i === 0 ? 3 : 0) + (w.length > 3 ? 2 : 1); }); return [k, e] as [number, string]; });
  return scored.filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]);
}
