// PowerShell code writer. Works in Windows PowerShell 5.1 and PowerShell 7.
import type { Op, Cond, ECond, PathSpec } from "./ops";
import { Expr, emit, derive, pretty } from "./expr";
import { Backend, BlockOut, inlineFuncs } from "./gen_common";
import { BY_ID } from "./dict";
import { render, HELPERS, Env, SlotVal } from "./dict/core";
import { psStatOp, psMatrixOp } from "./ps_stats";

const Q = (s: string) => "'" + s.replace(/'/g, "''") + "'";       // a literal PowerShell string
const CMP: Record<string, string> = { ">": "-gt", "<": "-lt", ">=": "-ge", "<=": "-le", "==": "-eq", "!=": "-ne" };
const HELP: Record<string, string> = {
  num: `function ConvertTo-Number($x) {
    # text -> number, or $null when it isn't one
    $n = 0.0
    if ([double]::TryParse([string]$x, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$n)) { return $n }
    return $null
}`,
  stats: `function Get-Median([double[]]$v) { $s = $v | Sort-Object; $n = $s.Count; if ($n -eq 0) { return $null }; if ($n % 2) { return $s[($n - 1) / 2] }; return ($s[$n / 2 - 1] + $s[$n / 2]) / 2 }
function Get-Variance([double[]]$v) { $m = ($v | Measure-Object -Average).Average; return (($v | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($v.Count - 1) }
function Get-StdDev([double[]]$v) { return [math]::Sqrt((Get-Variance $v)) }`,
  fasta: `function Read-Fasta($path) {
    # FASTA -> list of objects with id, desc, seq
    $records = New-Object System.Collections.Generic.List[object]; $rec = $null
    foreach ($line in [System.IO.File]::ReadLines((Resolve-Path $path))) {
        if ($line.StartsWith('>')) {
            $head = $line.Substring(1); $sp = $head.IndexOf(' ')
            $rec = [pscustomobject]@{ id = $(if ($sp -ge 0) { $head.Substring(0, $sp) } else { $head }); desc = $(if ($sp -ge 0) { $head.Substring($sp + 1) } else { '' }); seq = '' }
            $records.Add($rec)
        } elseif ($rec) { $rec.seq += $line.Trim() }
    }
    return $records
}
function Read-Fastq($path) {
    # FASTQ (4 lines per read) -> list of objects with id, desc, seq, qual
    $records = New-Object System.Collections.Generic.List[object]; $lines = [System.IO.File]::ReadAllLines((Resolve-Path $path))
    for ($i = 0; $i + 3 -lt $lines.Count; $i += 4) { if (-not $lines[$i].StartsWith('@')) { $i -= 3; continue }
        $head = $lines[$i].Substring(1); $sp = $head.IndexOf(' ')
        $records.Add([pscustomobject]@{ id = $(if ($sp -ge 0) { $head.Substring(0, $sp) } else { $head }); desc = $(if ($sp -ge 0) { $head.Substring($sp + 1) } else { '' }); seq = $lines[$i + 1].Trim(); qual = $lines[$i + 3].Trim() }) }
    return $records
}
function Write-Fasta($records, $path) {
    $out = foreach ($r in $records) { '>' + $r.id + $(if ($r.desc) { ' ' + $r.desc } else { '' }); for ($i = 0; $i -lt $r.seq.Length; $i += 70) { $r.seq.Substring($i, [math]::Min(70, $r.seq.Length - $i)) } }
    Set-Content -Path $path -Value $out -Encoding ascii
}`,
  gc: `function Get-GC([string]$s) { if (-not $s) { return 0 }; $n = ($s.ToUpper().ToCharArray() | Where-Object { $_ -eq 'G' -or $_ -eq 'C' }).Count; return $n / $s.Length }`,
  revcomp: `function Get-ReverseComplement([string]$s) {
    $from = 'ACGTUNacgtun'; $to = 'TGCAANtgcaan'   # IndexOf is case-sensitive, unlike a hashtable
    $chars = $s.ToCharArray(); [array]::Reverse($chars)
    return -join ($chars | ForEach-Object { $i = $from.IndexOf($_); if ($i -ge 0) { $to[$i] } else { $_ } })
}`,
  fact: `function Get-Factorial($n) { $r = 1.0; for ($i = 2; $i -le $n; $i++) { $r *= $i }; return $r }`,
  gcd: `function Get-Gcd($a, $b) { $a = [math]::Abs([long]$a); $b = [math]::Abs([long]$b); while ($b -ne 0) { $t = $b; $b = $a % $b; $a = $t }; return $a }
function Get-Lcm($a, $b) { return [math]::Abs($a * $b) / (Get-Gcd $a $b) }`,
  primes: `function Get-Primes($n) { $sieve = New-Object bool[] ($n + 1); $out = @(); for ($i = 2; $i -le $n; $i++) { if (-not $sieve[$i]) { $out += $i; for ($j = $i * $i; $j -le $n; $j += $i) { $sieve[$j] = $true } } }; return $out }`,
  isprime: `function Test-Prime($n) { if ($n -lt 2) { return $false }; for ($i = 2; $i * $i -le $n; $i++) { if ($n % $i -eq 0) { return $false } }; return $true }`,
  fib: `function Get-Fibonacci($n) { $a = 0; $b = 1; $out = @(); for ($i = 0; $i -lt $n; $i++) { $out += $a; $t = $a + $b; $a = $b; $b = $t }; return $out }`,
  normal: `function Get-NormalRandom($mean, $sd) { $u1 = 1.0 - (Get-Random -Minimum 0.0 -Maximum 1.0); $u2 = Get-Random -Minimum 0.0 -Maximum 1.0; return $mean + $sd * [math]::Sqrt(-2 * [math]::Log($u1)) * [math]::Cos(2 * [math]::PI * $u2) }`,
  calc: `function Get-Integral([scriptblock]$f, $a, $b, $n = 20000) {
    # composite Simpson's rule
    $h = ($b - $a) / $n; $s = (& $f $a) + (& $f $b)
    for ($i = 1; $i -lt $n; $i++) { $s += (& $f ($a + $i * $h)) * $(if ($i % 2) { 4 } else { 2 }) }
    return $s * $h / 3
}
function Find-Roots([scriptblock]$f, $lo = -100, $hi = 100, $steps = 20000) {
    $roots = @(); $h = ($hi - $lo) / $steps; $x0 = $lo; $y0 = & $f $lo
    for ($i = 1; $i -le $steps; $i++) {
        $x1 = $lo + $i * $h; $y1 = & $f $x1
        if ($y0 -eq 0) { $roots += $x0 }
        elseif ($y0 * $y1 -lt 0) { $a = $x0; $b = $x1; for ($k = 0; $k -lt 100; $k++) { $m = ($a + $b) / 2; if ((& $f $a) * (& $f $m) -le 0) { $b = $m } else { $a = $m } }; $roots += [math]::Round(($a + $b) / 2, 10) }
        $x0 = $x1; $y0 = $y1
    }
    return $roots
}
function Get-Limit([scriptblock]$f, $a) {
    if ([double]::IsInfinity($a)) { return & $f ([math]::Sign($a) * 1e8) }
    $l = & $f ($a - 1e-7); $r = & $f ($a + 1e-7)
    if ([math]::Abs($l - $r) -gt 1e-4 * [math]::Max(1, [math]::Abs($l))) { Write-Output "left limit $l, right limit $r"; return $null }
    return [math]::Round(($l + $r) / 2, 8)
}`,
  demo: `function New-ExampleData($n = 60) {
    # a small made-up table: a depends on b and c, group is a category
    $rows = for ($i = 1; $i -le $n; $i++) {
        $b = Get-Random -Minimum 0.0 -Maximum 10.0; $c = Get-Random -Minimum 0.0 -Maximum 5.0; $group = @('control', 'treated') | Get-Random
        $u1 = 1.0 - (Get-Random -Minimum 0.0 -Maximum 1.0); $u2 = Get-Random -Minimum 0.0 -Maximum 1.0
        $a = 2 + 1.5 * $b - 0.8 * $c + $(if ($group -eq 'treated') { 1 } else { 0 }) + [math]::Sqrt(-2 * [math]::Log($u1)) * [math]::Cos(2 * [math]::PI * $u2)
        [pscustomobject]@{ id = "s$i"; a = [math]::Round($a, 3); b = [math]::Round($b, 3); c = [math]::Round($c, 3); group = $group }
    }
    return $rows
}`,
};

type DK = "none" | "rows" | "seqs" | "lines" | "files" | "json";
export class PsGen implements Backend {
  lang = "ps" as const; ext = ".ps1"; comment = "#"; packages = new Set<string>();
  helpers = new Set<string>(); extra = new Map<string, string>();
  matrices = new Set<string>();
  data: DK = "none"; v = ""; unit = ""; folder: string | null = null; argv = false; counts = false;
  funcs = new Map<string, { params: string[]; body: Expr }>(); vectors = new Set<string>();
  constructor(_ops: Op[]) { /* nothing to plan ahead */ }

  private e(x: Expr) { const s = emit(x, "ps"); if (/Get-Factorial/.test(s)) this.helpers.add("fact"); if (/Get-(Gcd|Lcm)/.test(s)) this.helpers.add("gcd"); return s; }
  private path(p: PathSpec) { return p.kind === "abs" ? Q(p.value!) : p.kind === "cwd" ? "(Get-Location).Path" : p.kind === "home" ? "$HOME" : `(Join-Path $HOME ${Q(p.kind === "downloads" ? "Downloads" : p.kind === "desktop" ? "Desktop" : "Documents")})`; }
  private target(name: string) { return this.folder ? `(Join-Path $folder ${Q(name)})` : Q(name); }
  private cmp(c: ECond) { return `${this.e(c.a)} ${CMP[c.op]} ${this.e(c.b)}`; }
  private colNum(col: string, it = "$_") { this.helpers.add("num"); return `(ConvertTo-Number ${it}.${psProp(col)})`; }
  private vec(c: string): string {
    if (this.vectors.has(c)) return `$${c}`;
    if (this.data === "seqs") { if (/^gc$/i.test(c)) { this.helpers.add("gc"); return `@($${this.v} | ForEach-Object { Get-GC $_.seq })`; } return `@($${this.v} | ForEach-Object { $_.seq.Length })`; }
    this.helpers.add("num"); return `@($${this.v} | ForEach-Object { ConvertTo-Number $_.${psProp(c)} } | Where-Object { $null -ne $_ })`;
  }
  private dictEnv(): Env {
    return {
      lang: "ps", ex: (e) => this.e(e), sym: (e) => this.e(e), symDecl: () => [], str: Q,
      table: () => "$" + (this.v || "rows"), fname: (n) => n, strs: (ns) => `@(${ns.map(Q).join(", ")})`,
      list: (v: SlotVal) => v.k !== "list" ? "@()" : v.ref ? `$${v.ref}` : v.col ? this.vec(v.col) : `@(${v.items!.map((e) => this.e(e)).join(", ")})`,
      need: (kind, name) => { if (kind === "psHelper") { if (HELP[name]) this.helpers.add(name); else this.extra.set(name, HELPERS.ps[name]); } },
    };
  }

  op(o: Op): BlockOut {
    const L: string[] = []; const v = "$" + this.v;
    const no = (why: string): BlockOut => ({ unsupported: why + " Switch the language to Python or R for this sentence." });
    switch (o.t) {
      case "lang": return { lines: [], note: "Code language: PowerShell" };
      case "note": return { lines: o.text.split("\n").map((l) => "# " + l) };
      case "dict": { const ent = BY_ID.get(o.id)!; const r = render(ent, o.slots, o.out, this.dictEnv()); if (!Array.isArray(r)) return r; if (ent.out === "vector") this.vectors.add(o.out); return { lines: r }; }
      case "print": L.push(`Write-Output ${Q(o.text)}`); break;
      case "argv": L.push(`if ($args.Count -lt 1) { Write-Error 'Usage: script.ps1 <file>'; exit 1 }`, `$path = $args[0]`); this.argv = true; break;
      case "ask": L.push(o.num ? `$${o.name} = [double](Read-Host ${Q(o.prompt)})` : `$${o.name} = Read-Host ${Q(o.prompt)}`); break;
      case "seed": L.push(`$null = Get-Random -SetSeed ${o.n}`); break;
      case "folder": L.push(`$folder = ${this.path(o.path)}`, `if (-not (Test-Path $folder -PathType Container)) { Write-Error "Folder not found: $folder"; exit 1 }`); this.folder = "folder"; break;
      case "list": {
        if (o.folder) { L.push(`$folder = ${this.path(o.folder)}`); this.folder = "folder"; }
        L.push(`$files = @(Get-ChildItem -Path ${this.folder ? "$folder" : "."} -Filter ${Q(o.glob)} -File${o.rec ? " -Recurse" : ""} | Sort-Object FullName)`, `Write-Output "Found $($files.Count) file(s)"`, `$files | ForEach-Object { Write-Output "  $($_.Name)" }`);
        this.data = "files"; this.v = "files"; this.unit = "files"; break;
      }
      case "read": {
        if (o.all) return no("Reading many files at once isn't available in PowerShell here.");
        if (["excel", "sav"].includes(o.ftype)) return no(`PowerShell has no built-in ${o.ftype.toUpperCase()} reader.`);
        if (o.folder) { L.push(`$folder = ${this.path(o.folder)}`); this.folder = "folder"; }
        const base = this.folder ? "$folder" : "(Get-Location).Path";
        if (o.file) L.push(`$path = ${/[\\/]|^[A-Za-z]:/.test(o.file) ? Q(o.file) : `(Join-Path ${base} ${Q(o.file)})`}`);
        else if (!this.argv) L.push(`$path = Get-ChildItem -Path ${base} -Filter ${Q(o.glob)} -File | Sort-Object Name | Select-Object -First 1 -ExpandProperty FullName`, `if (-not $path) { Write-Error 'No ${o.ftype.toUpperCase()} file found'; exit 1 }`, `Write-Output "Reading $path"`);
        if (o.ftype === "fastq") { this.helpers.add("fasta"); L.push(`$reads = Read-Fastq $path`, `Write-Output "$($reads.Count) reads"`); this.data = "seqs"; this.v = "reads"; this.unit = "reads"; break; }
        if (o.ftype === "fasta") { this.helpers.add("fasta"); L.push(`$records = Read-Fasta $path`, `Write-Output "$($records.Count) sequences"`); this.data = "seqs"; this.v = "records"; this.unit = "sequences"; break; }
        if (o.ftype === "json") { L.push(`$data = Get-Content -Raw -Path $path | ConvertFrom-Json`, `$data | Format-List | Out-String -Width 200 | Write-Output`); this.data = "json"; this.v = "data"; break; }
        if (o.ftype === "vcf") {
          L.push(`$lines = @(Get-Content -Path $path | Where-Object { $_ -and -not $_.StartsWith('##') })`, `$header = $lines[0].TrimStart('#').Split([char]9)`,
            `$rows = @($lines | Select-Object -Skip 1 | ConvertFrom-Csv -Delimiter ([char]9) -Header $header)`, `foreach ($r in $rows) { $r.POS = [long]$r.POS }`, `Write-Output "$($rows.Count) variants"`);
          this.data = "rows"; this.v = "rows"; this.unit = "variants"; break;
        }
        if (o.ftype === "sam") {
          L.push(`$rows = @(Get-Content -Path $path | Where-Object { $_ -and -not $_.StartsWith('@') } | ForEach-Object { $p = $_.Split([char]9, 12); [pscustomobject]@{ QNAME = $p[0]; FLAG = [int]$p[1]; RNAME = $p[2]; POS = [long]$p[3]; MAPQ = [int]$p[4]; CIGAR = $p[5]; RNEXT = $p[6]; PNEXT = [long]$p[7]; TLEN = [long]$p[8]; SEQ = $p[9]; QUAL = $p[10]; TAGS = $(if ($p.Count -gt 11) { $p[11] } else { '' }) } })`, `Write-Output "$($rows.Count) alignments"`);
          this.data = "rows"; this.v = "rows"; this.unit = "alignments"; break;
        }
        if (o.ftype === "bed" || o.ftype === "gff") {
          const cols = o.ftype === "bed" ? "'chrom', 'start', 'end', 'name', 'score', 'strand', 'thickStart', 'thickEnd', 'itemRgb', 'blockCount', 'blockSizes', 'blockStarts'" : "'seqid', 'source', 'type', 'start', 'end', 'score', 'strand', 'phase', 'attributes'";
          L.push(`$rows = @(Get-Content -Path $path | Where-Object { $_.Trim() -and $_ -notmatch '^(#|track|browser)' } | ConvertFrom-Csv -Delimiter ([char]9) -Header ${cols})`,
            `foreach ($r in $rows) { $r.start = [long]$r.start; $r.end = [long]$r.end }`, `Write-Output "$($rows.Count) ${o.ftype === "bed" ? "intervals" : "features"}"`);
          this.data = "rows"; this.v = "rows"; this.unit = o.ftype === "bed" ? "intervals" : "features"; break;
        }
        if (o.ftype === "text") { L.push(`$lines = @(Get-Content -Path $path)`, `Write-Output "$($lines.Count) lines"`); this.data = "lines"; this.v = "lines"; this.unit = "lines"; break; }
        L.push(`$rows = @(Import-Csv -Path $path${o.ftype === "tsv" ? " -Delimiter \"`t\"" : ""})`, `Write-Output "$($rows.Count) rows, $(@($rows[0].PSObject.Properties).Count) columns"`);
        this.data = "rows"; this.v = "rows"; this.unit = "rows"; break;
      }
      case "example":
        if (o.name !== "demo") return no(`The ${o.name} data set isn't built into PowerShell; use "use the example data".`);
        this.helpers.add("demo"); L.push(`$rows = @(New-ExampleData)`, `Write-Output "$($rows.Count) rows, columns: id a b c group"`); this.data = "rows"; this.v = "rows"; this.unit = "rows"; break;
      case "showcols": L.push(`${v}[0].PSObject.Properties.Name`); break;
      case "describe": L.push(`${v} | Measure-Object | Select-Object Count | Format-List | Out-String -Width 200 | Write-Output`); break;
      case "show":
        if (this.data === "seqs") { L.push(`${v} | ${o.n === null ? "" : `Select-Object -${o.last ? "Last" : "First"} ${o.n} | `}ForEach-Object { Write-Output ("{0}\`t{1}\`t{2}" -f $_.id, $_.seq.Length, $_.seq.Substring(0, [math]::Min(60, $_.seq.Length))) }`); break; }
        L.push(`${v} | ${o.n === null ? "" : `Select-Object -${o.last ? "Last" : "First"} ${o.n} | `}Format-Table -AutoSize | Out-String -Width 200 | Write-Output`); break;
      case "count": L.push(`Write-Output "$(${v}.Count) ${this.unit}"`); break;
      case "countby": L.push(`$counts = ${v} | Group-Object -Property ${psProp(o.col)} | Sort-Object Count -Descending`, `$counts | Format-Table Count, Name -AutoSize | Out-String -Width 200 | Write-Output`); this.counts = true; break;
      case "filterlines": L.push(`${v} = @(${v} | Where-Object { ${o.neg ? "-not " : ""}$_.Contains(${Q(o.text)}) })`, `Write-Output "$(${v}.Count) lines left"`); break;
      case "filter": L.push(`${v} = @(${v} | Where-Object { ${o.neg ? "-not " : ""}(${this.cond(o.cond)}) })`, `Write-Output "$(${v}.Count) ${this.unit} left"`); break;
      case "sort": {
        const dir = o.desc ? " -Descending" : "";
        if (this.data === "seqs") { if (o.key === "gc") this.helpers.add("gc"); L.push(`${v} = @(${v} | Sort-Object { ${o.key === "gc" ? "Get-GC $_.seq" : o.key === "id" ? "$_.id" : "$_.seq.Length"} }${dir})`); break; }
        if (this.data === "lines") { L.push(`${v} = @(${v} | Sort-Object${dir})`); break; }
        L.push(`${v} = @(${v} | Sort-Object { $n = ${this.colNum(o.col!)}; if ($null -ne $n) { $n } else { $_.${psProp(o.col!)} } }${dir})`); break;
      }
      case "unique": L.push(`$values = @(${v} | ForEach-Object { $_.${psProp(o.col)} } | Sort-Object -Unique)`, `Write-Output "$($values.Count) unique values: $($values -join ', ')"`); break;
      case "stat": {
        const src = o.v ? `$${o.v}` : this.data === "seqs" ? this.vec(o.field === "gc" ? "gc" : "length") : this.vec(o.col!);
        const label = { mean: "mean", median: "median", sd: "standard deviation", var: "variance", sum: "sum", max: "maximum", min: "minimum" }[o.fn];
        const what = o.v || (this.data === "seqs" ? (o.field === "gc" ? "GC content" : "length") : o.col);
        const m: Record<string, string> = { mean: "($x | Measure-Object -Average).Average", sum: "($x | Measure-Object -Sum).Sum", max: "($x | Measure-Object -Maximum).Maximum", min: "($x | Measure-Object -Minimum).Minimum", median: "Get-Median $x", sd: "Get-StdDev $x", var: "Get-Variance $x" };
        if (["median", "sd", "var"].includes(o.fn)) this.helpers.add("stats");
        L.push(`$x = ${src}`, `$result = ${m[o.fn]}`, `Write-Output "${label} of ${what}: $result"`); break;
      }
      case "getcol": L.push(`$${o.name} = ${this.vec(o.col)}`, `Write-Output ($${o.name} | Select-Object -First 10)`); this.vectors.add(o.name); break;
      case "gc": this.helpers.add("gc"); L.push(`foreach ($r in ${v}) { $r | Add-Member -NotePropertyName gc -NotePropertyValue (Get-GC $r.seq) -Force; Write-Output ("{0}\`t{1:P1}" -f $r.id, $r.gc) }`); break;
      case "revcomp": this.helpers.add("revcomp"); L.push(`foreach ($r in ${v}) { $r.seq = Get-ReverseComplement $r.seq }`); break;
      case "translate": return no("Translating DNA isn't available in PowerShell here.");
      case "plot": return no("PowerShell has no plotting.");
      case "save": {
        const name = o.file || (this.data === "seqs" ? "output.fasta" : this.data === "lines" ? "output.txt" : "output.csv"); const t = this.target(name);
        if (o.counts && this.counts) L.push(`$counts | Select-Object Name, Count | Export-Csv -Path ${t} -NoTypeInformation`);
        else if (this.data === "seqs") { this.helpers.add("fasta"); L.push(`Write-Fasta ${v} ${t}`); }
        else if (this.data === "lines") L.push(`Set-Content -Path ${t} -Value ${v}`);
        else if (this.data === "json") L.push(`${v} | ConvertTo-Json -Depth 20 | Set-Content -Path ${t}`);
        else L.push(`${v} | Export-Csv -Path ${t} -NoTypeInformation${/\.(tsv|tab)$/i.test(name) ? " -Delimiter \"`t\"" : ""}`);
        L.push(`Write-Output "Saved ${name}"`); break;
      }
      // ---------------- math
      case "assign": L.push(`$${o.name} = ${this.e(o.expr)}`, `Write-Output "${o.name} = $${o.name}"`); break;
      case "vector":
        if (o.values) L.push(`$${o.name} = @(${o.values.join(", ")})`);
        else { const [a, b, st] = o.range!; L.push(`$${o.name} = @(for ($i = ${this.e(a)}; $i -le ${this.e(b)} + 1e-9; $i += ${st ? this.e(st) : "1"}) { $i })`); }
        L.push(`Write-Output "${o.name} = $($${o.name} -join ', ')"`); this.vectors.add(o.name); break;
      case "matrix": { this.matrices.add(o.name); this.extra.set("curvefit", HELPERS.ps.curvefit); this.extra.set("matps", HELPERS.ps.matps); L.push(...psMatrixOp(o)!); break; }
      case "update": {
        const r = this.e(o.expr);
        if (this.vectors.has(o.name)) L.push(`$${o.name} = @($${o.name} | ForEach-Object { ${o.op === "^" ? `[math]::Pow($_, ${r})` : `$_ ${o.op} ${r}`} })`, `Write-Output "${o.name} = $($${o.name} -join ', ')"`);
        else L.push(o.op === "^" ? `$${o.name} = [math]::Pow($${o.name}, ${r})` : `$${o.name} ${o.op}= ${r}`, `Write-Output "${o.name} = $${o.name}"`);
        break;
      }
      case "calc": L.push(`$result = ${this.e(o.expr)}`, `Write-Output ${dq(o.text.trim() + " = ")}$result"`.replace(/"\$result"$/, '$result"')); break;
      case "printexpr": L.push(`Write-Output (${this.e(o.expr)})`); break;
      case "printvar": L.push(this.vectors.has(o.name) ? `Write-Output "${o.name} = $($${o.name} -join ', ')"` : `Write-Output "${o.name} = $${o.name}"`); break;
      case "loop":
        if (o.overVec) L.push(`foreach ($${o.v} in $${o.overVec}) {`, ...this.body(o.body), `}`);
        else { const st = o.step ? this.e(o.step) : "1"; const neg = st.startsWith("-"); L.push(`for ($${o.v} = ${this.e(o.from)}; $${o.v} ${neg ? "-ge" : "-le"} ${this.e(o.to)}; $${o.v} += ${st}) {`, ...this.body(o.body), `}`); }
        break;
      case "repeat": L.push(`for ($k = 0; $k -lt ${this.e(o.n)}; $k++) {`, ...this.body(o.body), `}`); break;
      case "while": L.push(`while (${this.cmp(o.cond)}) {`, ...this.body(o.body), `}`); break;
      case "if": L.push(`if (${this.cmp(o.cond)}) {`, ...this.body(o.then), ...(o.else ? [`} else {`, ...this.body(o.else)] : []), `}`); break;
      case "sumrange": L.push(`$acc = ${o.fn === "sum" ? 0 : 1}`, `for ($${o.v} = ${this.e(o.from)}; $${o.v} -le ${this.e(o.to)}; $${o.v}++) { $acc ${o.fn === "sum" ? "+" : "*"}= ${this.e(o.expr)} }`, `Write-Output ${dq(o.text + " = ")}$acc"`.replace(/"\$acc"$/, '$acc"')); break;
      case "func": this.funcs.set(o.name, { params: o.params, body: o.body }); L.push(`function ${o.name}(${o.params.map((p) => "$" + p).join(", ")}) { return ${this.e(o.body)} }`); break;
      case "deriv": {
        let d = inlineFuncs(o.expr, this.funcs, true);
        try { for (let k = 0; k < o.order; k++) d = derive(d, o.v); } catch (err) { return { unsupported: String((err as Error).message) }; }
        L.push(`# derivative worked out by BioPad: ${pretty(d)}`, `Write-Output ${Q(`d${o.order > 1 ? "^" + o.order : ""}/d${o.v} = ${pretty(d)}`)}`);
        if (o.at) L.push(`$derivative = { param($${o.v}) ${this.e(d)} }`, `Write-Output "at ${o.v} = ${pretty(o.at)}: $(& $derivative (${this.e(o.at)}))"`);
        break;
      }
      case "integral":
        if (!o.from || !o.to) return no("PowerShell can't find antiderivatives. Give limits (\"from 0 to 3\") for a number.");
        this.helpers.add("calc"); L.push(`$area = Get-Integral { param($${o.v}) ${this.e(inlineFuncs(o.expr, this.funcs, true))} } (${this.e(o.from)}) (${this.e(o.to)})`, `Write-Output "integral = $area"`); break;
      case "solve": {
        this.helpers.add("calc"); const ex = inlineFuncs({ k: "bin", op: "-", a: o.lhs, b: o.rhs }, this.funcs, true);
        L.push(`$roots = Find-Roots { param($${o.v}) ${this.e(ex)} }`, `if ($roots.Count -eq 0) { Write-Output 'no real solution between -100 and 100' } else { Write-Output "${o.v} = $($roots -join ', ')" }`); break;
      }
      case "limit": { this.helpers.add("calc"); const to = o.to.k === "var" && o.to.n === "oo" ? "[double]::PositiveInfinity" : this.e(o.to); L.push(`Write-Output "limit = $(Get-Limit { param($${o.v}) ${this.e(inlineFuncs(o.expr, this.funcs, true))} } (${to}))"`); break; }
      case "algebra": return no("PowerShell has no computer algebra.");
      case "matop": { this.extra.set("curvefit", HELPERS.ps.curvefit); this.extra.set("matps", HELPERS.ps.matps); L.push(...psMatrixOp(o)!); break; }
      case "primes": this.helpers.add("primes"); L.push(`$primes = Get-Primes ${o.upto}`, `Write-Output "$($primes.Count) primes up to ${o.upto}: $($primes -join ' ')"`); break;
      case "fib": this.helpers.add("fib"); L.push(`Write-Output ((Get-Fibonacci ${o.n}) -join ' ')`); break;
      case "isprime": this.helpers.add("isprime"); L.push(`$n = ${this.e(o.n)}`, `if (Test-Prime $n) { Write-Output "$n is prime" } else { Write-Output "$n is not prime" }`); break;
      case "random":
        if (o.dist === "normal") { this.helpers.add("normal"); L.push(`$${o.name} = @(1..${o.n} | ForEach-Object { Get-NormalRandom ${o.p1} ${o.p2} })`); }
        else if (o.dist === "int") L.push(`$${o.name} = @(1..${o.n} | ForEach-Object { Get-Random -Minimum ${Math.round(o.p1)} -Maximum ${Math.round(o.p2) + 1} })`);
        else L.push(`$${o.name} = @(1..${o.n} | ForEach-Object { Get-Random -Minimum ${o.p1}.0 -Maximum ${o.p2}.0 })`.replace(/(\d+\.\d+)\.0/g, "$1"));
        L.push(`Write-Output (($${o.name} | Select-Object -First 10) -join ', ')`); this.vectors.add(o.name); break;
      case "round": L.push(this.vectors.has(o.name) ? `$${o.name} = @($${o.name} | ForEach-Object { [math]::Round($_, ${o.digits}) })` : `$${o.name} = [math]::Round($${o.name}, ${o.digits})`, `Write-Output "${o.name} = $($${o.name} -join ', ')"`); break;
      // statistics: a few, the rest belong to Python/R
      case "corr": case "regress": case "ttest": case "wilcox": case "anova": case "chisq": {
        const lines = psStatOp(o, this.data === "rows" ? v : null, (c) => this.vec(c));
        if (!lines) return no("This statistical test needs a table in PowerShell.");
        this.helpers.add("num"); for (const h of ["pdist", "curvefit", "psstat"]) this.extra.set(h, HELPERS.ps[h]);
        L.push(...lines); break;
      }
      case "normal": {
        this.helpers.add("num"); for (const h of ["pdist", "mstat", "swps"]) this.extra.set(h, HELPERS.ps[h]);
        L.push(`$sw = Test-ShapiroWilk ([double[]]@(${this.vec(o.col)}))`, `Write-Output (("Shapiro-Wilk test of ${o.col}: W = {0:F4}, p = {1:G4} " -f $sw[0], $sw[1]) + $(if ($sw[1] -gt 0.05) { '(looks normal)' } else { '(not normal)' }))`); break;
      }
    }
    return { lines: L };
  }
  private body(ops: Op[]): string[] {
    const out: string[] = [];
    for (const o of ops) { const r = this.op(o); if ("unsupported" in r) out.push(`# not supported here: ${r.unsupported}`); else out.push(...r.lines); }
    return out.flatMap((l) => l.split("\n")).map((l) => "    " + l);
  }
  private cond(c: Cond): string {
    const seq = this.data === "seqs";
    const field = (col: string, f?: string) => seq ? (f === "gc" ? (this.helpers.add("gc"), "(Get-GC $_.seq)") : f === "len" ? "$_.seq.Length" : f === "id" ? "$_.id" : "$_.seq") : `$_.${psProp(col)}`;
    if (c.k === "text") { const x = `[string]${field(c.col, c.field)}`; return c.how === "contains" ? `(${x}).Contains(${Q(c.str)})` : c.how === "starts" ? `(${x}).StartsWith(${Q(c.str)})` : `(${x}).EndsWith(${Q(c.str)})`; }
    if (c.k === "empty") return `${c.not ? "-not " : ""}[string]::IsNullOrWhiteSpace(${field(c.col)})`;
    if (c.num !== undefined) return `${seq ? field(c.col, c.field) : this.colNum(c.col)} ${CMP[c.op]} ${c.num}`;
    return `${field(c.col, c.field)} ${CMP[c.op]} ${Q(c.str!)}`;
  }
  assemble(blocks: { header: string; out: BlockOut }[]): { code: string; spans: [number, number][] } {
    const out: string[] = ["# Generated by BioPad from plain English. Edit freely.", "# Run with: powershell -ExecutionPolicy Bypass -File script.ps1", "$ErrorActionPreference = 'Stop'", ""];
    for (const h of ["num", "stats", "fasta", "gc", "revcomp", "fact", "gcd", "primes", "isprime", "fib", "normal", "calc", "demo"]) if (this.helpers.has(h)) out.push(...HELP[h].split("\n"), "");
    for (const code of this.extra.values()) out.push(...code.split("\n"), "");
    const spans: [number, number][] = [];
    for (const b of blocks) {
      const start = out.length; out.push(`# ${b.header}`);
      if ("unsupported" in b.out) out.push(`# TODO: ${b.out.unsupported}`); else { if (b.out.note) out.push(`# ${b.out.note}`); out.push(...b.out.lines.flatMap((l) => l.split("\n"))); }
      out.push(""); spans.push([start, out.length - 2]);
    }
    return { code: out.join("\n").trimEnd() + "\n", spans };
  }
}
// a column name as a property: plain names as they are, others quoted
const psProp = (c: string) => (/^[A-Za-z_]\w*$/.test(c) ? c : Q(c));
// "text = " as the start of a double-quoted PowerShell string (escape $ and ")
const dq = (s: string) => '"' + s.replace(/[`"$]/g, "`$&");
