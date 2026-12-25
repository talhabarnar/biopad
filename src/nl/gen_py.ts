import type { Op, Cond, ECond, PathSpec } from "./ops";
import { Expr, emit } from "./expr";
import { Backend, BlockOut, inlineFuncs, isIntConst, Unsupported } from "./gen_common";
import { BY_ID } from "./dict";
import { render, HELPERS, Env, SlotVal } from "./dict/core";

const S = JSON.stringify;
const PY_KEYWORDS = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(" "));
const HELP: Record<string, string> = {
  read_sam: `SAM_COLUMNS = ["QNAME", "FLAG", "RNAME", "POS", "MAPQ", "CIGAR", "RNEXT", "PNEXT", "TLEN", "SEQ", "QUAL", "TAGS"]


def read_sam(path):
    """Read the alignment lines of a SAM file into a table (optional tags are kept together in TAGS)."""
    opener = gzip.open if str(path).endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as f:
        rows = [line.rstrip("\\n").split("\\t", 11) for line in f if line.strip() and not line.startswith("@")]
    df = pd.DataFrame([r + [""] * (12 - len(r)) for r in rows], columns=SAM_COLUMNS)
    for c in ("FLAG", "POS", "MAPQ", "PNEXT", "TLEN"):
        df[c] = df[c].astype(int)
    return df`,
  read_bed: `BED_COLUMNS = ["chrom", "start", "end", "name", "score", "strand", "thickStart", "thickEnd", "itemRgb", "blockCount", "blockSizes", "blockStarts"]


def read_bed(path):
    """Read a BED file (plain or .gz) into a table; start is 0-based, end is exclusive."""
    opener = gzip.open if str(path).endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as f:
        rows = [line.rstrip("\\n").split("\\t") for line in f if line.strip() and not line.startswith(("#", "track", "browser"))]
    width = max(len(r) for r in rows)
    df = pd.DataFrame([r + [""] * (width - len(r)) for r in rows], columns=BED_COLUMNS[:width])
    df["start"] = df["start"].astype(int)
    df["end"] = df["end"].astype(int)
    return df`,
  read_gff: `GFF_COLUMNS = ["seqid", "source", "type", "start", "end", "score", "strand", "phase", "attributes"]


def read_gff(path):
    """Read a GFF3 or GTF file (plain or .gz) into a table; start and end are 1-based and inclusive."""
    opener = gzip.open if str(path).endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as f:
        rows = [line.rstrip("\\n").split("\\t", 8) for line in f if line.strip() and not line.startswith("#")]
    df = pd.DataFrame([r for r in rows if len(r) == 9], columns=GFF_COLUMNS)
    df["start"] = df["start"].astype(int)
    df["end"] = df["end"].astype(int)
    return df`,
  num: `def num(x):
    """Text like '3.5' -> number (None if it isn't one)."""
    try:
        return float(x)
    except (TypeError, ValueError):
        return None`,
  read_fasta: `def read_fasta(path):
    """Read a FASTA file into a list of {'id', 'desc', 'seq'} records."""
    records, rec = [], None
    opener = gzip.open if str(path).endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as f:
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
            records.append({"id": header[1:].split()[0], "desc": "", "seq": seq, "qual": qual})
    return records`,
  read_vcf: `def read_vcf(path):
    """Read the variant lines of a VCF file into a table."""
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
    """Fraction of G and C bases."""
    seq = seq.upper()
    return (seq.count("G") + seq.count("C")) / len(seq) if seq else 0.0`,
  revcomp: `def reverse_complement(seq):
    return seq.translate(str.maketrans("ACGTUNacgtun", "TGCAANtgcaan"))[::-1]`,
  translate: `CODONS = {a + b + c: aa for (a, b, c), aa in zip(
    ((x, y, z) for x in "TCAG" for y in "TCAG" for z in "TCAG"),
    "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG")}

def translate(seq):
    """DNA -> protein (standard code, stop = *)."""
    seq = seq.upper().replace("U", "T")
    return "".join(CODONS.get(seq[i:i + 3], "X") for i in range(0, len(seq) - 2, 3))`,
  write_fasta: `def write_fasta(records, path, width=70):
    with open(path, "w", encoding="utf-8") as f:
        for r in records:
            f.write(">" + r["id"] + (" " + r["desc"] if r.get("desc") else "") + "\\n")
            for i in range(0, len(r["seq"]), width):
                f.write(r["seq"][i:i + width] + "\\n")`,
  primes: `def primes_up_to(n):
    """Sieve of Eratosthenes."""
    n = int(n)
    sieve = [True] * (n + 1)
    sieve[0:2] = [False, False][: n + 1]
    for i in range(2, int(n ** 0.5) + 1):
        if sieve[i]:
            sieve[i * i :: i] = [False] * len(sieve[i * i :: i])
    return [i for i, p in enumerate(sieve) if p]`,
  isprime: `def is_prime(n):
    n = int(n)
    if n < 2:
        return False
    i = 2
    while i * i <= n:
        if n % i == 0:
            return False
        i += 1
    return True`,
  fib: `def fibonacci(n):
    seq, a, b = [], 0, 1
    for _ in range(int(n)):
        seq.append(a)
        a, b = b, a + b
    return seq`,
  demo: `def example_data(n=60, seed=1):
    """A small made-up table: a depends on b and c, group is a category."""
    rng = random.Random(seed)
    rows = []
    for i in range(n):
        b = rng.uniform(0, 10)
        c = rng.uniform(0, 5)
        group = rng.choice(["control", "treated"])
        a = 2.0 + 1.5 * b - 0.8 * c + (1.0 if group == "treated" else 0.0) + rng.gauss(0, 1)
        rows.append({"id": f"s{i + 1}", "a": round(a, 3), "b": round(b, 3), "c": round(c, 3), "group": group})
    return rows`,
};
const HELP_IMPORTS: Record<string, string[]> = { read_fasta: ["import gzip"], read_fastq: ["import gzip"], read_vcf: ["import gzip"], read_bed: ["import gzip", "import pandas as pd"], read_gff: ["import gzip", "import pandas as pd"], read_sam: ["import gzip", "import pandas as pd"], demo: ["import random"] };

type DK = "none" | "df" | "rows" | "seqs" | "lines" | "json" | "files" | "tables";
const PANDAS_OPS = new Set(["corr", "regress", "ttest", "wilcox", "anova", "chisq", "normal", "describe", "example"]);

export class PyGen implements Backend {
  lang = "python" as const; ext = ".py"; comment = "#";
  imports = new Set<string>(); helpers = new Set<string>(); packages = new Set<string>();
  data: DK = "none"; v = ""; unit = ""; folder: string | null = null; argv = false; counts: string | null = null;
  pandas = false; plotN = 0; funcs = new Map<string, { params: string[]; body: Expr }>(); symbols = new Set<string>();
  vectors = new Set<string>(); matrices = new Set<string>();
  extra = new Map<string, string>();
  constructor(ops: Op[]) { this.pandas = ops.some((o) => PANDAS_OPS.has(o.t) || (o.t === "read" && o.pandas) || (o.t === "plot" && o.kind === "box") || (o.t === "dict" && (!!BY_ID.get(o.id)?.needsTable || Object.values(o.slots).some((v) => (v.k === "list" && v.col) || v.k === "col" || v.k === "cols")))); }
  private dictEnv(): Env {
    return {
      str: (t: string) => JSON.stringify(t), lang: "python", ex: (e) => this.e(e), sym: (e) => this.se(e), symDecl: (es) => this.syms(es),
      table: () => this.v || "df", fname: (n) => (/^[A-Za-z_]\w*$/.test(n) && !PY_KEYWORDS.has(n) ? n : `Q("${n}")`), strs: (ns) => `[${ns.map((n) => S(n)).join(", ")}]`,
      list: (v: SlotVal) => {
        if (v.k !== "list") return "[]";
        if (v.ref) return v.ref;
        if (v.col) { if (this.data === "df") return `${this.v}[${S(v.col)}].dropna().tolist()`; this.help("num"); return `[x for x in (num(r.get(${S(v.col)})) for r in ${this.v}) if x is not None]`; }
        return `[${v.items!.map((e) => this.e(e)).join(", ")}]`;
      },
      need: (kind, name) => { if (kind === "pyImport") this.imp(name); else if (kind === "pyPkg") this.pkg(name); else if (kind === "pyHelper") { if (HELP[name]) this.help(name); else this.extra.set(name, HELPERS.python[name]); } },
    };
  }

  private imp(...x: string[]) { for (const i of x) this.imports.add(i); }
  private pkg(...x: string[]) { for (const i of x) this.packages.add(i); }
  private help(h: string) { this.helpers.add(h); for (const i of HELP_IMPORTS[h] || []) this.imports.add(i); }
  private e(x: Expr) { const ex = inlineFuncs(x, this.funcs, false); const s = emit(ex, "py"); if (s.includes("math.")) this.imp("import math"); return s; }
  private se(x: Expr) { const ex = inlineFuncs(x, this.funcs, true); this.imp("import sympy as sp"); this.pkg("sympy"); return emit(ex, "sympy"); }
  private path(p: PathSpec) { this.imp("from pathlib import Path"); return p.kind === "downloads" ? `Path.home() / "Downloads"` : p.kind === "desktop" ? `Path.home() / "Desktop"` : p.kind === "documents" ? `Path.home() / "Documents"` : p.kind === "home" ? "Path.home()" : p.kind === "cwd" ? "Path.cwd()" : `Path(r${S(p.value)})`; }
  private target(name: string) { return this.folder ? `${this.folder} / ${S(name)}` : S(name); }
  private needDf(col?: string): string[] | null { return null; }
  private cmp(c: ECond) { return `${this.e(c.a)} ${c.op} ${this.e(c.b)}`; }
  private syms(x: Expr[]): string[] { // declare sympy symbols
    const vs = new Set<string>(); const walk = (e: Expr) => { if (e.k === "var" && e.n !== "pi" && e.n !== "e" && e.n !== "oo") vs.add(e.n); if (e.k === "bin") { walk(e.a); walk(e.b); } if (e.k === "neg") walk(e.a); if (e.k === "call") e.args.forEach(walk); };
    x.forEach((e) => walk(inlineFuncs(e, this.funcs, true)));
    const fresh = [...vs].filter((v) => !this.symbols.has(v)); fresh.forEach((v) => this.symbols.add(v));
    return fresh.length === 1 ? [`${fresh[0]} = sp.Symbol(${S(fresh[0])})`] : fresh.length ? [`${fresh.join(", ")} = sp.symbols(${S(fresh.join(" "))})`] : [];
  }
  private field(col: string) { // column access for rows / df / seqs
    if (this.data === "df") return `${this.v}[${S(col)}]`;
    if (this.data === "seqs") return /^gc$/i.test(col) ? (this.help("gc"), `[gc_content(r["seq"]) for r in ${this.v}]`) : `[len(r["seq"]) for r in ${this.v}]`;
    this.help("num"); return `[num(r.get(${S(col)})) for r in ${this.v}]`;
  }
  private series(col: string): string { // numeric data for statistics: a df column, or a vector variable
    if (this.vectors.has(col)) return col;
    return `${this.v}[${S(col)}]`;
  }

  op(o: Op): BlockOut {
    const L: string[] = []; const v = this.v;
    switch (o.t) {
      case "lang": return { lines: [], note: "Code language: Python" };
      case "note": return { lines: o.text.split("\n").map((l) => "# " + l) };
      case "dict": { const ent = BY_ID.get(o.id)!; const r = render(ent, o.slots, o.out, this.dictEnv()); if (!Array.isArray(r)) return r; if (ent.out === "vector") this.vectors.add(o.out); if (ent.out === "matrix") this.matrices.add(o.out); return { lines: r }; }
      case "print": L.push(`print(${S(o.text)})`); break;
      case "argv": this.imp("import sys"); this.imp("from pathlib import Path"); L.push(`if len(sys.argv) < 2:`, `    sys.exit("Usage: python script.py <file>")`, `path = Path(sys.argv[1])`); this.argv = true; break;
      case "ask": L.push(o.num ? `${o.name} = float(input(${S(o.prompt + ": ")}))` : `${o.name} = input(${S(o.prompt + ": ")})`); break;
      case "seed": this.imp("import random"); L.push(`random.seed(${o.n})`); if (this.imports.has("import numpy as np")) L.push(`np.random.seed(${o.n})`); break;
      case "folder": this.imp("import sys"); L.push(`folder = ${this.path(o.path)}`, `if not folder.is_dir():`, `    sys.exit(f"Folder not found: {folder}")`); this.folder = "folder"; break;
      case "list": {
        if (o.folder) { L.push(`folder = ${this.path(o.folder)}`); this.folder = "folder"; }
        this.imp("from pathlib import Path"); const base = this.folder || "Path.cwd()";
        L.push(`files = sorted(p for p in ${base}.${o.rec ? "rglob" : "glob"}(${S(o.glob)}) if p.is_file())`, `print(f"Found {len(files)} file(s)")`, `for p in files:`, `    print(" ", p.name)`);
        this.data = "files"; this.v = "files"; this.unit = "files"; break;
      }
      case "read": {
        this.imp("import sys"); this.imp("from pathlib import Path");
        if (o.folder) { L.push(`folder = ${this.path(o.folder)}`); this.folder = "folder"; }
        const base = this.folder || "Path.cwd()"; const type = o.ftype; const pandas = this.pandas || o.pandas || type === "excel" || type === "sav" || type === "bed" || type === "gff" || type === "sam";
        if (o.file) L.push(`path = ${/[\\/]|^[A-Za-z]:/.test(o.file) ? `Path(r${S(o.file)})` : `${base} / ${S(o.file)}`}`);
        else if (this.argv && !o.all) { /* the command-line path */ }
        else if (!o.all) L.push(`matches = sorted(${base}.glob(${S(o.glob)}))`, `if not matches:`, `    sys.exit(f"No ${type.toUpperCase()} file found in {${base}}")`, `path = matches[0]`, `print(f"Reading {path.name}")`);
        const reader = (pv: string, out: string): string[] => {
          switch (type) {
            case "csv": case "tsv":
              if (pandas) { this.imp("import pandas as pd"); this.pkg("pandas"); return [`${out} = pd.read_csv(${pv}${type === "tsv" ? `, sep="\\t"` : ""})`]; }
              this.imp("import csv"); return [`with open(${pv}, newline="", encoding="utf-8") as f:`, `    ${out} = list(csv.DictReader(f${type === "tsv" ? `, delimiter="\\t"` : ""}))`];
            case "excel": this.imp("import pandas as pd"); this.pkg("pandas", "openpyxl"); return [`${out} = pd.read_excel(${pv})`];
            case "sav": this.imp("import pandas as pd"); this.imp("import pyreadstat"); this.pkg("pandas", "pyreadstat"); return [`${out}, meta = pyreadstat.read_sav(str(${pv}))  # numbers; meta.variable_value_labels has the value labels`];
            case "fasta": this.help("read_fasta"); return [`${out} = read_fasta(${pv})`];
            case "fastq": this.help("read_fastq"); return [`${out} = read_fastq(${pv})`];
            case "vcf": this.help("read_vcf"); return pandas ? (this.imp("import pandas as pd"), this.pkg("pandas"), [`${out} = pd.DataFrame(read_vcf(${pv}))`]) : [`${out} = read_vcf(${pv})`];
            case "bed": case "gff": case "sam": this.help("read_" + type); this.pkg("pandas"); return [`${out} = read_${type}(${pv})`];
            case "json": this.imp("import json"); return [`with open(${pv}, encoding="utf-8") as f:`, `    ${out} = json.load(f)`];
            default: return [`with open(${pv}, encoding="utf-8") as f:`, `    ${out} = [line.rstrip("\\n") for line in f]`];
          }
        };
        if (o.all) { L.push(`tables = {}`, `for p in sorted(${base}.glob(${S(o.glob)})):`, ...reader("p", "tables[p.name]").map((x) => "    " + x), `print(f"Read {len(tables)} file(s)")`); this.data = "tables"; this.v = "tables"; break; }
        const kind: DK = type === "fasta" || type === "fastq" ? "seqs" : type === "json" ? "json" : type === "text" ? "lines" : pandas ? "df" : "rows";
        const out = kind === "seqs" ? (type === "fastq" ? "reads" : "records") : kind === "df" ? "df" : kind === "lines" ? "lines" : kind === "json" ? "data" : type === "vcf" ? "variants" : "rows";
        L.push(...reader("path", out));
        this.unit = kind === "seqs" ? (type === "fastq" ? "reads" : "sequences") : kind === "lines" ? "lines" : type === "vcf" ? "variants" : type === "bed" ? "intervals" : type === "gff" ? "features" : type === "sam" ? "alignments" : "rows";
        if (kind === "df") L.push(`print(f"{len(df)} rows, {len(df.columns)} columns")`); else if (kind !== "json") L.push(`print(f"{len(${out})} ${this.unit}")`);
        this.data = kind; this.v = out; break;
      }
      case "example": {
        this.imp("import pandas as pd"); this.pkg("pandas");
        if (o.name === "iris") { this.imp("from sklearn.datasets import load_iris"); this.pkg("scikit-learn"); L.push(`iris = load_iris(as_frame=True)`, `df = iris.frame.rename(columns=lambda c: c.replace(" (cm)", "").replace(" ", "_"))`, `df["species"] = iris.target_names[iris.target]`); }
        else if (o.name === "mtcars") { this.imp("import statsmodels.api as sm"); this.pkg("statsmodels"); L.push(`df = sm.datasets.get_rdataset("mtcars").data  # downloads the table the first time`); }
        else { this.help("demo"); L.push(`df = pd.DataFrame(example_data())`); }
        L.push(`print(f"{len(df)} rows, columns: {list(df.columns)}")`); this.data = "df"; this.v = "df"; this.unit = "rows"; break;
      }
      case "showcols": L.push(this.data === "df" ? `print(list(${v}.columns))` : `print(list(${v}[0].keys()) if ${v} else [])`); break;
      case "describe": L.push(this.data === "df" ? `print(${v}.describe(include="all"))` : `print(f"{len(${v})} ${this.unit}")`); break;
      case "show": {
        if (this.data === "df") { L.push(o.n === null ? `print(${v}.to_string())` : `print(${v}.${o.last ? "tail" : "head"}(${o.n}))`); break; }
        const sl = o.n === null ? "" : o.last ? `[-${o.n}:]` : `[:${o.n}]`;
        if (this.data === "seqs") L.push(`for r in ${v}${sl}:`, `    print(r["id"], len(r["seq"]), r["seq"][:60] + ("..." if len(r["seq"]) > 60 else ""))`);
        else if (this.data === "json") L.push(`print(json.dumps(${v}, indent=2)[:2000])`);
        else L.push(`for item in ${v}${sl}:`, `    print(item)`);
        break;
      }
      case "count": L.push(`print(f"{len(${v})} ${this.unit}")`); break;
      case "countby":
        if (this.data === "df") L.push(`counts = ${v}[${S(o.col)}].value_counts()`, `print(counts)`);
        else { this.imp("from collections import Counter"); L.push(`counts = Counter(r.get(${S(o.col)}) for r in ${v})`, `for value, n in counts.most_common():`, `    print(value, n)`); }
        this.counts = "counts"; break;
      case "filterlines": L.push(`${v} = [line for line in ${v} if ${o.neg ? "not " : ""}(${S(o.text)} in line)]`, `print(f"{len(${v})} lines left")`); break;
      case "filter": {
        const c = this.cond(o.cond);
        if (this.data === "df") L.push(`${v} = ${v}[${o.neg ? "~" : ""}(${c})]`, `print(f"{len(${v})} rows left")`);
        else L.push(`${v} = [r for r in ${v} if ${o.neg ? "not " : ""}(${c})]`, `print(f"{len(${v})} ${this.unit} left")`);
        break;
      }
      case "sort": {
        if (this.data === "seqs") { const key = o.key === "gc" ? (this.help("gc"), `gc_content(r["seq"])`) : o.key === "id" ? `r["id"]` : `len(r["seq"])`; L.push(`${v}.sort(key=lambda r: ${key}${o.desc ? ", reverse=True" : ""})`); break; }
        if (this.data === "df") { L.push(`${v} = ${v}.sort_values(${S(o.col)}, ascending=${o.desc ? "False" : "True"})`); break; }
        if (this.data === "rows") { this.help("num"); L.push(`${v}.sort(key=lambda r: (num(r.get(${S(o.col)})) is not None, num(r.get(${S(o.col)})) or 0, r.get(${S(o.col)}, "")), reverse=${o.desc ? "True" : "False"})`); break; }
        L.push(`${v} = sorted(${v}${o.desc ? ", reverse=True" : ""})`); break;
      }
      case "unique": L.push(this.data === "df" ? `values = sorted(${v}[${S(o.col)}].dropna().unique())` : `values = sorted({r.get(${S(o.col)}) for r in ${v}})`, `print(f"{len(values)} unique values:", values)`); break;
      case "stat": {
        const fnPy: Record<string, string> = { mean: "statistics.mean", median: "statistics.median", sd: "statistics.stdev", var: "statistics.variance", sum: "sum", max: "max", min: "min" };
        const label = { mean: "mean", median: "median", sd: "standard deviation", var: "variance", sum: "sum", max: "maximum", min: "minimum" }[o.fn];
        if (["mean", "median", "sd", "var"].includes(o.fn)) this.imp("import statistics");
        if (o.v) { L.push(`result = ${fnPy[o.fn]}(${o.v})`, `print(${S(`${label} of ${o.v}:`)}, result)`); break; }
        if (this.data === "seqs") { const f = o.field === "gc" ? (this.help("gc"), `gc_content(r["seq"])`) : `len(r["seq"])`; L.push(`values = [${f} for r in ${v}]`, `result = ${fnPy[o.fn]}(values)`, `print(${S(`${label} of ${o.field === "gc" ? "GC content" : "length"}:`)}, result)`); break; }
        if (this.data === "df") { const m = { mean: "mean", median: "median", sd: "std", var: "var", sum: "sum", max: "max", min: "min" }[o.fn]; L.push(`result = ${v}[${S(o.col)}].${m}()`, `print(${S(`${label} of ${o.col}:`)}, result)`); break; }
        this.help("num"); L.push(`values = [x for x in (num(r.get(${S(o.col)})) for r in ${v}) if x is not None]`, `result = ${fnPy[o.fn]}(values) if values else None`, `print(${S(`${label} of ${o.col}:`)}, result)`); break;
      }
      case "getcol": L.push(this.data === "df" ? `${o.name} = ${v}[${S(o.col)}].tolist()` : (this.help("num"), `${o.name} = [num(r.get(${S(o.col)})) for r in ${v}]`), `print(${o.name}[:10], "..." if len(${o.name}) > 10 else "")`); this.vectors.add(o.name); break;
      case "gc": this.help("gc"); L.push(`for r in ${v}:`, `    r["gc"] = gc_content(r["seq"])`, `    print(r["id"], f"{r['gc']:.1%}")`); break;
      case "revcomp": this.help("revcomp"); L.push(`for r in ${v}:`, `    r["seq"] = reverse_complement(r["seq"])`); break;
      case "translate": this.help("translate"); L.push(`for r in ${v}:`, `    r["protein"] = translate(r["seq"])`, `    print(r["id"], r["protein"][:60])`); break;
      case "plot": {
        this.imp("import matplotlib.pyplot as plt"); this.pkg("matplotlib");
        L.push(`plt.figure(figsize=(7, 4.5))`);
        const col = (c: string) => this.vectors.has(c) ? c : this.field(c);
        if (o.kind === "line" && o.fx) {
          this.imp("import numpy as np"); this.pkg("numpy");
          const ex = emit(inlineFuncs(o.fx, this.funcs, false), "py").replace(/math\./g, "np.").replace(/\bnp\.factorial\b/g, "np.vectorize(math.factorial)");
          L.push(`x = np.linspace(${o.from}, ${o.to}, 400)`, `y = ${ex}`, `plt.plot(x, y)`, `plt.axhline(0, color="grey", lw=0.5)`, `plt.xlabel("x")`);
        } else if (o.kind === "scatter") L.push(`plt.scatter(${col(o.x!)}, ${col(o.y!)}, s=14, alpha=0.7)`, `plt.xlabel(${S(o.x)})`, `plt.ylabel(${S(o.y)})`);
        else if (o.kind === "box") L.push(o.x ? `${v}.boxplot(column=${S(o.col)}, by=${S(o.x)}, ax=plt.gca())` : `plt.boxplot(${col(o.col!)})`, `plt.ylabel(${S(o.col)})`);
        else if (o.kind === "bar") {
          if (!o.col && this.counts) L.push(`labels, heights = zip(*${this.counts}.items())`, `plt.bar([str(k) for k in labels], heights)`);
          else if (o.col) { if (this.data === "df") L.push(`counts = ${v}[${S(o.col)}].value_counts()`); else { this.imp("from collections import Counter"); L.push(`counts = Counter(r.get(${S(o.col)}) for r in ${v})`); } L.push(`labels, heights = zip(*counts.items())`, `plt.bar([str(k) for k in labels], heights)`, `plt.xticks(rotation=45, ha="right")`, `plt.xlabel(${S(o.col)})`, `plt.ylabel("count")`); }
          else return { unsupported: "Say which column to count, e.g. \"bar chart of counts by tissue\"." };
        } else L.push(`values = [x for x in ${col(o.col!)} if x is not None]`, `plt.hist(values, bins=30, color="#4f8cff", edgecolor="white")`, `plt.xlabel(${S(o.col)})`, `plt.ylabel("count")`);
        L.push(`plt.tight_layout()`);
        const out = this.target(o.out && /\.(png|pdf|svg)$/i.test(o.out) ? o.out : `plot_${++this.plotN}.png`);
        L.push(`plt.savefig(${out}, dpi=150)`, `plt.close()`, `print("Saved plot to", ${out})`);
        break;
      }
      case "save": {
        const name = o.file || (this.data === "seqs" ? "output.fasta" : this.data === "lines" ? "output.txt" : "output.csv"); const t = this.target(name);
        if (o.counts && this.counts) { L.push(`with open(${t}, "w", encoding="utf-8") as f:`, `    for k, n in ${this.counts}.items():`, `        f.write(f"{k}\\t{n}\\n")`); }
        else if (this.data === "df") L.push(/\.xlsx$/i.test(name) ? `${v}.to_excel(${t}, index=False)` : `${v}.to_csv(${t}, index=False${/\.(tsv|tab)$/i.test(name) ? `, sep="\\t"` : ""})`);
        else if (this.data === "seqs") { if (/\.(csv|tsv)$/i.test(name)) { this.imp("import csv"); L.push(`with open(${t}, "w", newline="", encoding="utf-8") as f:`, `    w = csv.DictWriter(f, fieldnames=list(${v}[0].keys()))`, `    w.writeheader()`, `    w.writerows(${v})`); } else { this.help("write_fasta"); L.push(`write_fasta(${v}, ${t})`); } }
        else if (this.data === "rows") { this.imp("import csv"); L.push(`with open(${t}, "w", newline="", encoding="utf-8") as f:`, `    w = csv.DictWriter(f, fieldnames=list(${v}[0].keys()) if ${v} else [])`, `    w.writeheader()`, `    w.writerows(${v})`); }
        else if (this.data === "json") { this.imp("import json"); L.push(`with open(${t}, "w", encoding="utf-8") as f:`, `    json.dump(${v}, f, indent=2)`); }
        else L.push(`with open(${t}, "w", encoding="utf-8") as f:`, `    for x in ${v}:`, `        f.write(f"{x}\\n")`);
        L.push(`print("Saved", ${t})`); break;
      }
      // ---------------- math
      case "assign": L.push(`${o.name} = ${this.e(o.expr)}`, `print(${S(o.name + " =")}, ${o.name})`); break;
      case "vector": {
        if (o.values) L.push(`${o.name} = [${o.values.join(", ")}]`);
        else { const [a, b, st] = o.range!; if (isIntConst(a) && isIntConst(b) && (!st || isIntConst(st))) L.push(`${o.name} = list(range(${this.e(a)}, ${this.e(b)} + ${st && this.e(st).startsWith("-") ? "-1" : "1"}${st ? `, ${this.e(st)}` : ""}))`); else { this.imp("import numpy as np"); this.pkg("numpy"); const stp = st ? this.e(st) : "1"; L.push(`${o.name} = np.arange(${this.e(a)}, ${this.e(b)} + (${stp}) / 2, ${stp}).tolist()`); } }
        L.push(`print(${S(o.name + " =")}, ${o.name})`); this.vectors.add(o.name); break;
      }
      case "matrix": this.imp("import numpy as np"); this.pkg("numpy"); L.push(`${o.name} = np.array(${JSON.stringify(o.rows)}, dtype=float)`, `print(${S(o.name + " =")})`, `print(${o.name})`); this.matrices.add(o.name); break;
      case "update": {
        const r = this.e(o.expr);
        if (this.vectors.has(o.name)) L.push(`${o.name} = [x ${o.op === "^" ? "**" : o.op} ${r} for x in ${o.name}]`);
        else L.push(`${o.name} ${o.op === "^" ? "**" : o.op}= ${r}`);
        L.push(`print(${S(o.name + " =")}, ${o.name})`); break;
      }
      case "calc": L.push(`result = ${this.e(o.expr)}`, `print(${S(o.text.trim() + " =")}, result)`); break;
      case "printexpr": L.push(`print(${this.e(o.expr)})`); break;
      case "printvar": L.push(this.funcs.has(o.name) ? `print(${S(o.name)}, "is a function")` : `print(${S(o.name + " =")}, ${o.name})`); break;
      case "loop": {
        const body = this.body(o.body);
        if (o.overVec) { L.push(`for ${o.v} in ${o.overVec}:`, ...body); break; }
        if (isIntConst(o.from) && isIntConst(o.to) && (!o.step || isIntConst(o.step))) L.push(`for ${o.v} in range(${this.e(o.from)}, ${this.e(o.to)} + 1${o.step ? `, ${this.e(o.step)}` : ""}):`, ...body);
        else L.push(`${o.v} = ${this.e(o.from)}`, `while ${o.v} <= ${this.e(o.to)}:`, ...body, `    ${o.v} += ${o.step ? this.e(o.step) : "1"}`);
        break;
      }
      case "repeat": L.push(`for _ in range(int(${this.e(o.n)})):`, ...this.body(o.body)); break;
      case "while": L.push(`while ${this.cmp(o.cond)}:`, ...this.body(o.body)); break;
      case "if": L.push(`if ${this.cmp(o.cond)}:`, ...this.body(o.then)); if (o.else) L.push(`else:`, ...this.body(o.else)); break;
      case "sumrange": {
        const inner = this.e(o.expr);
        if (o.fn === "product") this.imp("import math");
        L.push(`result = ${o.fn === "sum" ? "sum" : "math.prod"}(${inner} for ${o.v} in range(int(${this.e(o.from)}), int(${this.e(o.to)}) + 1))`, `print(${S(o.text + " =")}, result)`); break;
      }
      case "func": this.funcs.set(o.name, { params: o.params, body: o.body }); L.push(`def ${o.name}(${o.params.join(", ")}):`, `    return ${this.e(o.body)}`); break;
      case "deriv": {
        L.push(...this.syms([o.expr]), `expr = ${this.se(o.expr)}`, `derivative = sp.diff(expr, ${o.v}${o.order > 1 ? `, ${o.order}` : ""})`, `print(${S(`d${o.order > 1 ? "^" + o.order : ""}/d${o.v}${o.order > 1 ? "^" + o.order : ""} =`)}, sp.simplify(derivative))`);
        if (o.at) L.push(`print(${S(`at ${o.v} = `)} + str(${this.e(o.at)}) + ":", derivative.subs(${o.v}, ${this.se(o.at)}).evalf())`);
        break;
      }
      case "integral": {
        L.push(...this.syms([o.expr]), `expr = ${this.se(o.expr)}`);
        if (o.from && o.to) L.push(`area = sp.integrate(expr, (${o.v}, ${this.se(o.from)}, ${this.se(o.to)}))`, `print("integral =", area, "≈", sp.N(area))`);
        else L.push(`antiderivative = sp.integrate(expr, ${o.v})`, `print("integral =", antiderivative, "+ C")`);
        break;
      }
      case "solve": L.push(...this.syms([o.lhs, o.rhs]), `solutions = sp.solve(sp.Eq(${this.se(o.lhs)}, ${this.se(o.rhs)}), ${o.v})`, `print(${S(o.v + " =")}, solutions)`); break;
      case "limit": { const to = o.to.k === "var" && o.to.n === "oo" ? "sp.oo" : this.se(o.to); L.push(...this.syms([o.expr]), `result = sp.limit(${this.se(o.expr)}, ${o.v}, ${to})`, `print("limit =", result)`); break; }
      case "algebra": L.push(...this.syms([o.expr]), `result = sp.${o.fn}(${this.se(o.expr)})`, `print(${S(o.fn + ":")}, result)`); break;
      case "matop": {
        const m: Record<string, string> = { inverse: `np.linalg.inv(${o.a})`, det: `np.linalg.det(${o.a})`, transpose: `${o.a}.T`, eigen: `np.linalg.eig(${o.a})`, mul: `${o.a} @ ${o.b}`, solve: `np.linalg.solve(${o.a}, np.array(${o.b}, dtype=float))`, rank: `np.linalg.matrix_rank(${o.a})` };
        if (o.op === "eigen") L.push(`values, vectors = ${m.eigen}`, `values, vectors = np.real_if_close(values), np.real_if_close(vectors)`, `print("eigenvalues:", values)`, `print("eigenvectors:")`, `print(vectors)`);
        else L.push(`result = ${m[o.op]}`, `print(${S(o.op === "mul" ? `${o.a} × ${o.b} =` : o.op + ":")})`, `print(result)`);
        break;
      }
      case "primes": this.help("primes"); L.push(`primes = primes_up_to(${o.upto})`, `print(f"{len(primes)} primes up to ${o.upto}:", primes)`); break;
      case "fib": this.help("fib"); L.push(`print(fibonacci(${o.n}))`); break;
      case "isprime": this.help("isprime"); L.push(`n = ${this.e(o.n)}`, `print(n, "is prime" if is_prime(n) else "is not prime")`); break;
      case "random": this.imp("import random"); L.push(o.dist === "normal" ? `${o.name} = [random.gauss(${o.p1}, ${o.p2}) for _ in range(${o.n})]` : o.dist === "int" ? `${o.name} = [random.randint(${Math.round(o.p1)}, ${Math.round(o.p2)}) for _ in range(${o.n})]` : `${o.name} = [random.uniform(${o.p1}, ${o.p2}) for _ in range(${o.n})]`, `print(${o.name}[:10], "...")`); this.vectors.add(o.name); break;
      case "round": L.push(this.vectors.has(o.name) ? `${o.name} = [round(x, ${o.digits}) for x in ${o.name}]` : `${o.name} = round(${o.name}, ${o.digits})`, `print(${S(o.name + " =")}, ${o.name})`); break;
      // ---------------- statistics
      case "corr": {
        this.imp("from scipy import stats"); this.pkg("scipy");
        const f = { pearson: "pearsonr", spearman: "spearmanr", kendall: "kendalltau" }[o.method];
        if (this.data === "df" && !this.vectors.has(o.x)) L.push(`pair = ${v}[[${S(o.x)}, ${S(o.y)}]].dropna()`, `r, p = stats.${f}(pair[${S(o.x)}], pair[${S(o.y)}])`);
        else L.push(`r, p = stats.${f}(${this.series(o.x)}, ${this.series(o.y)})`);
        L.push(`print(f"${o.method} correlation between ${o.x} and ${o.y}: ${o.method === "pearson" ? "r" : o.method === "spearman" ? "rho" : "tau"} = {r:.4f}, p = {p:.4g}")`);
        break;
      }
      case "regress": {
        if (this.data !== "df") return { unsupported: "Regression needs a table. Read a CSV first, or \"use the example data\"." };
        this.imp("import statsmodels.formula.api as smf"); this.pkg("statsmodels");
        const q = (c: string) => /^[A-Za-z_]\w*$/.test(c) ? c : `Q("${c}")`;
        const rhs = o.kind === "poly" ? [q(o.xs[0]), ...Array.from({ length: (o.degree || 2) - 1 }, (_, i) => `I(${q(o.xs[0])}**${i + 2})`)].join(" + ") : o.xs.map(q).join(" + ");
        L.push(`model = smf.${o.kind === "logistic" ? "logit" : "ols"}(${S(`${q(o.y)} ~ ${rhs}`)}, data=${v}).fit()`, `print(model.summary())`);
        if (o.guessed) L.unshift(`# assumed: ${o.y} is the outcome, ${o.xs.join(", ")} are the predictors`);
        break;
      }
      case "ttest": {
        this.imp("from scipy import stats"); this.pkg("scipy");
        if (o.group) L.push(`groups = [g[${S(o.a)}].dropna() for _, g in ${v}.groupby(${S(o.group)})]`, `if len(groups) != 2:`, `    print("A t-test needs exactly 2 groups; found", len(groups))`, `else:`, `    t, p = stats.ttest_ind(*groups, equal_var=False)`, `    print(f"Welch t-test of ${o.a} by ${o.group}: t = {t:.4f}, p = {p:.4g}")`);
        else if (o.b) L.push(`t, p = stats.${o.paired ? "ttest_rel" : "ttest_ind"}(${this.series(o.a)}, ${this.series(o.b)}${o.paired ? "" : ", equal_var=False"}${this.data === "df" ? `, nan_policy="omit"` : ""})`, `print(f"${o.paired ? "paired" : "Welch"} t-test ${o.a} vs ${o.b}: t = {t:.4f}, p = {p:.4g}")`);
        else L.push(`t, p = stats.ttest_1samp(${this.series(o.a)}, ${o.mu ?? 0}${this.data === "df" ? `, nan_policy="omit"` : ""})`, `print(f"one-sample t-test of ${o.a} against ${o.mu ?? 0}: t = {t:.4f}, p = {p:.4g}")`);
        break;
      }
      case "wilcox": {
        this.imp("from scipy import stats"); this.pkg("scipy");
        if (o.group) L.push(`groups = [g[${S(o.a)}].dropna() for _, g in ${v}.groupby(${S(o.group)})]`, `u, p = stats.mannwhitneyu(*groups[:2])`, `print(f"Mann-Whitney U of ${o.a} by ${o.group}: U = {u:.1f}, p = {p:.4g}")`);
        else if (o.paired) L.push(`w, p = stats.wilcoxon(${this.series(o.a)}, ${this.series(o.b!)})`, `print(f"Wilcoxon signed-rank ${o.a} vs ${o.b}: W = {w:.1f}, p = {p:.4g}")`);
        else L.push(`u, p = stats.mannwhitneyu(${this.series(o.a)}, ${this.series(o.b!)})`, `print(f"Mann-Whitney U ${o.a} vs ${o.b}: U = {u:.1f}, p = {p:.4g}")`);
        break;
      }
      case "anova": this.imp("from scipy import stats"); this.pkg("scipy"); L.push(`groups = [g[${S(o.y)}].dropna() for _, g in ${v}.groupby(${S(o.group)})]`, `f, p = stats.f_oneway(*groups)`, `print(f"one-way ANOVA of ${o.y} by ${o.group}: F = {f:.4f}, p = {p:.4g}")`); break;
      case "chisq": this.imp("from scipy import stats"); this.pkg("scipy"); this.imp("import pandas as pd"); L.push(`table = pd.crosstab(${v}[${S(o.a)}], ${v}[${S(o.b)}])`, `print(table)`, `chi2, p, dof, _ = stats.chi2_contingency(table)`, `print(f"chi-square = {chi2:.4f}, df = {dof}, p = {p:.4g}")`); break;
      case "normal": this.imp("from scipy import stats"); this.pkg("scipy"); L.push(`w, p = stats.shapiro(${this.data === "df" ? `${v}[${S(o.col)}].dropna()` : this.series(o.col)})`, `print(f"Shapiro-Wilk test of ${o.col}: W = {w:.4f}, p = {p:.4g}", "(looks normal)" if p > 0.05 else "(not normal)")`); break;
    }
    return { lines: L };
  }
  private body(ops: Op[]): string[] {
    const out: string[] = [];
    for (const o of ops) { const r = this.op(o); if ("unsupported" in r) out.push(`# not supported here: ${r.unsupported}`); else out.push(...r.lines); }
    return (out.length ? out : ["pass"]).map((l) => "    " + l);
  }
  private cond(c: Cond): string {
    const v = this.v; const df = this.data === "df"; const seq = this.data === "seqs";
    if (c.k === "text") {
      const fld = seq ? (c.field === "seq" ? `r["seq"]` : c.field === "id" ? `r["id"]` : `r.get(${S(c.col)}, "")`) : df ? `${v}[${S(c.col)}].astype(str)` : `r.get(${S(c.col)}, "")`;
      if (df) return c.how === "contains" ? `${fld}.str.contains(${S(c.str)}, regex=False)` : c.how === "starts" ? `${fld}.str.startswith(${S(c.str)})` : `${fld}.str.endswith(${S(c.str)})`;
      return c.how === "contains" ? `${S(c.str)} in ${fld}` : c.how === "starts" ? `${fld}.startswith(${S(c.str)})` : `${fld}.endswith(${S(c.str)})`;
    }
    if (c.k === "empty") return df ? `${c.not ? "" : "~"}${v}[${S(c.col)}].notna()` : `${c.not ? "" : "not "}str(r.get(${S(c.col)}) or "").strip()`;
    const val = c.num !== undefined ? String(c.num) : S(c.str);
    if (seq) { const f = c.field === "gc" ? (this.help("gc"), `gc_content(r["seq"])`) : c.field === "len" ? `len(r["seq"])` : c.field === "id" ? `r["id"]` : `r.get(${S(c.col)})`; return `${f} ${c.op} ${val}`; }
    if (df) return `${v}[${S(c.col)}] ${c.op} ${val}`;
    if (c.num !== undefined) { this.help("num"); return c.op === "==" || c.op === "!=" ? `num(r.get(${S(c.col)})) ${c.op} ${val}` : `(num(r.get(${S(c.col)})) or 0) ${c.op} ${val}`; }
    return `r.get(${S(c.col)}) ${c.op} ${val}`;
  }
  assemble(blocks: { header: string; out: BlockOut }[]): { code: string; spans: [number, number][] } {
    const out: string[] = ["# Generated by BioPad from plain English. Edit freely."];
    const imps = [...this.imports].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    if (imps.length) out.push(...imps, "");
    if (this.imports.has("import pandas as pd")) out.push(`pd.set_option("display.width", 200)`, `pd.set_option("display.max_columns", 50)`, "");
    for (const h of ["num", "gc", "revcomp", "translate", "read_fasta", "read_fastq", "read_vcf", "read_bed", "read_gff", "read_sam", "write_fasta", "primes", "isprime", "fib", "demo"]) if (this.helpers.has(h)) out.push(...HELP[h].split("\n"), "");
    for (const code of this.extra.values()) out.push(...code.split("\n"), "");
    const spans: [number, number][] = [];
    for (const b of blocks) {
      const start = out.length; out.push(`# ${b.header}`);
      if ("unsupported" in b.out) out.push(`# TODO: ${b.out.unsupported}`); else { if (b.out.note) out.push(`# ${b.out.note}`); out.push(...b.out.lines.flatMap((l) => l.split("\n"))); }
      out.push(""); spans.push([start, out.length - 2]);
    }
    return { code: out.join("\n").trimEnd() + "\n", spans };
    function rank(x: string) { const third = /pandas|numpy|scipy|sympy|statsmodels|matplotlib|sklearn/.test(x); return (third ? 2 : 0) + (x.startsWith("from") ? 1 : 0); }
  }
}
export type { Unsupported };
