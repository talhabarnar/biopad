// Code -> plain English. Reads Python, R, PowerShell or C++ code statement by statement and writes a sentence for
// each one that BioPad's sentence grammar knows (so the sentences can be turned into any other language), and a
// plain-English note for the rest. Translation between languages = code -> sentences -> code.
import { tryParse, pretty, Expr, vars } from "./expr";

export type SrcLang = "python" | "r" | "powershell" | "cpp";
export interface Line { sentence?: string; note?: string; code: string; depth: number }
interface Stmt { code: string; body?: Stmt[]; orelse?: Stmt[]; line: number }
interface Ctx { lang: SrcLang; table: string | null; lists: Set<string>; funcs: Set<string>; seqs?: string; models?: Map<string, { y: string; g: string }> }

// ---------------------------------------------------------------- statement trees
function pyTree(src: string): Stmt[] {
  const raw = src.replace(/\r/g, "").split("\n");
  const logical: { code: string; indent: number; line: number }[] = [];
  for (let i = 0; i < raw.length; i++) {
    let code = raw[i]; const line = i;
    if (!code.trim()) continue;
    // join lines while brackets are open or the line ends with a backslash
    while ((depthOf(code) > 0 || /\\\s*$/.test(code)) && i + 1 < raw.length) { code = code.replace(/\\\s*$/, "") + " " + raw[++i].trim(); }
    logical.push({ code: code.trim(), indent: code.length - code.trimStart().length, line });
  }
  const root: Stmt[] = []; const stack: { indent: number; list: Stmt[] }[] = [{ indent: -1, list: root }];
  let last: Stmt | null = null;
  for (const l of logical) {
    while (stack.length > 1 && l.indent <= stack[stack.length - 1].indent) stack.pop();
    if (last && last.code.endsWith(":") && l.indent > (stack[stack.length - 1].indent)) { /* first line of a block */ }
    const st: Stmt = { code: l.code, line: l.line };
    const parent = stack[stack.length - 1].list;
    if (/^(else|elif\b.*):$/.test(l.code) && parent.length) {
      const prev = parent[parent.length - 1];
      if (/^elif\b/.test(l.code)) { const n: Stmt = { code: "if " + l.code.slice(5), line: l.line, body: [] }; prev.orelse = [n]; stack.push({ indent: l.indent, list: n.body! }); }
      else { prev.orelse = []; stack.push({ indent: l.indent, list: prev.orelse }); }
      last = st; continue;
    }
    parent.push(st);
    if (l.code.endsWith(":")) { st.body = []; stack.push({ indent: l.indent, list: st.body }); }
    last = st;
  }
  return root;
}
const depthOf = (s: string) => { let d = 0, q: string | null = null; for (const c of s.replace(/#.*$/, "")) { if (q) { if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; else if ("([{".includes(c)) d++; else if (")]}".includes(c)) d--; } return d; };

function braceTree(src: string, lang: SrcLang): Stmt[] {
  // split into statements on newlines and ';' (outside strings), keeping { and } as their own tokens
  const toks: { t: string; line: number }[] = [];
  let cur = "", q: string | null = null, line = 0, paren = 0;
  const comment = lang === "cpp" ? "//" : "#";
  const push = () => { const t = cur.trim(); if (t) toks.push({ t, line }); cur = ""; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { cur += c; if (c === "\\" && lang !== "powershell") { cur += src[++i] ?? ""; } else if (c === q) q = null; continue; }
    if (src.startsWith(comment, i) && !(lang === "powershell" && src[i + 1] === ">")) { const e = src.indexOf("\n", i); const text = src.slice(i, e < 0 ? src.length : e); if (!cur.trim()) toks.push({ t: text, line }); else { cur += " "; } i = (e < 0 ? src.length : e) - 1; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === "(" || c === "[") paren++; if (c === ")" || c === "]") paren--;
    if (c === "\n") { if (paren > 0 || /[,|+\-*/=&]\s*$/.test(cur) || (lang === "powershell" && /`\s*$/.test(cur))) { cur = cur.replace(/`\s*$/, "") + " "; line++; continue; } push(); line++; continue; }
    if (c === ";" && paren === 0) { push(); continue; }
    if (c === "{" && paren === 0 && !opensBlock(cur, lang)) {
      // a script block or initializer inside a statement: keep it in the statement text
      let d = 0, j = i; for (; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && --d === 0) break; }
      cur += src.slice(i, j + 1).replace(/\s*\n\s*/g, " "); i = j; continue;
    }
    if ((c === "{" || c === "}") && paren === 0) { if (c === "{") { cur += " {"; push(); } else { push(); toks.push({ t: "}", line }); } continue; }
    cur += c;
  }
  push();
  let i = 0;
  const block = (): Stmt[] => {
    const out: Stmt[] = [];
    while (i < toks.length) {
      const { t, line } = toks[i++];
      if (t === "}") return out;
      if (t.endsWith("{")) {
        const st: Stmt = { code: t.slice(0, -1).trim(), line, body: block() };
        // } else { / } else if (...) {
        while (i < toks.length && /^else\b/.test(toks[i].t)) {
          const et = toks[i++].t;
          if (/^else\s+if\b/.test(et)) { const n: Stmt = { code: et.replace(/^else\s+/, "").replace(/\{$/, "").trim(), line, body: block() }; (st.orelse ??= []).push(n); }
          else { const eb = block(); const tail = lastIf(st); tail.orelse = eb; }
        }
        out.push(st);
      } else out.push({ code: t, line });
    }
    return out;
  };
  return block();
}
function opensBlock(cur: string, lang: SrcLang): boolean {
  const t = cur.trim();
  if (!t) return true;                                     // a "{" on its own line belongs to the line before
  if (/^(if|else|elseif|for|foreach|while|do|function|switch|try|catch|finally|repeat|class|struct|namespace)\b/i.test(t) || /^\}?\s*else\b/.test(t)) return true;
  if (lang === "r" && /function\s*\(.*\)\s*$/.test(t)) return true;
  if (lang === "cpp" && /\)\s*(const)?\s*$/.test(t) && !/=/.test(t.replace(/\(.*$/, ""))) return true;
  return false;
}
const lastIf = (s: Stmt): Stmt => (s.orelse && s.orelse.length === 1 && s.orelse[0].body ? lastIf(s.orelse[0]) : s);

// ---------------------------------------------------------------- expressions in each language -> BioPad's formula syntax
let knownFuncs = new Set<string>();
export function toFormula(code: string, lang: SrcLang): string | null {
  let s = code.trim();
  if (lang === "python") s = s.replace(/\*\*/g, "^").replace(/\b(math|np|numpy|sp|sympy)\./g, "").replace(/\bfactorial\b/g, "fact").replace(/\/\//g, "/");
  if (lang === "r") s = s.replace(/%%/g, "%").replace(/exp\(1\)/g, "e").replace(/%\/%/g, "/");
  if (lang === "cpp") s = s.replace(/\bstd::/g, "").replace(/\(double\)|\(int\)|\(long long\)/g, "").replace(/\bM_PI\b/g, "pi").replace(/\bM_E\b/g, "e").replace(/\bfabs\(/g, "abs(").replace(/(\d)\.0\b/g, "$1");
  if (lang === "powershell") s = s.replace(/\[math\]::(\w+)\(/gi, (_m, f: string) => f.toLowerCase() + "(").replace(/\[math\]::PI/gi, "pi").replace(/\[math\]::E\b/gi, "e").replace(/\$(\w+)/g, "$1").replace(/\bceiling\(/g, "ceil(");
  // pow(a, b) -> (a)^(b) for C++ / PowerShell
  for (let guard = 0; guard < 20 && /\bpow\(/.test(s); guard++) {
    const at = s.search(/\bpow\(/); let d = 0, j = at + 3, comma = -1;
    for (; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")") { d--; if (d === 0) break; } else if (s[j] === "," && d === 1) comma = j; }
    if (comma < 0) return null;
    s = s.slice(0, at) + `(${s.slice(at + 4, comma)})^(${s.slice(comma + 1, j)})` + s.slice(j + 1);
  }
  if (/["'$\[\]{}]|\b(df|data|rows|self)\b/.test(s)) return null;
  const e = tryParse(s, knownFuncs);
  return e ? pretty(e).replace(/\s*\*\s*/g, " * ").replace(/π/g, "pi") : null;
}
const cond = (c: string, lang: SrcLang): string | null => {
  let s = c.trim().replace(/^\(|\)$/g, "");
  if (lang === "powershell") s = s.replace(/-gt\b/g, ">").replace(/-lt\b/g, "<").replace(/-ge\b/g, ">=").replace(/-le\b/g, "<=").replace(/-eq\b/g, "==").replace(/-ne\b/g, "!=");
  const m = /^(.+?)\s*(>=|<=|==|!=|>|<)\s*(.+)$/.exec(s); if (!m) return null;
  const a = toFormula(m[1], lang), b = toFormula(m[3], lang);
  if (!a || !b) { const ev = /^(.+?)\s*%%?\s*2\s*==\s*0$/.exec(s); return ev && toFormula(ev[1], lang) ? `${toFormula(ev[1], lang)} is even` : null; }
  return `${a} ${m[2] === "==" ? "=" : m[2]} ${b}`;
};
const strArg = (s: string) => { const m = /^\s*(["'])(.*)\1\s*$/.exec(s); return m ? m[2] : null; };
const q = (s: string) => `"${s}"`;
const cols = (xs: string[]) => xs.length === 1 ? xs[0] : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];

// ---------------------------------------------------------------- list idioms (C++ <algorithm>/<numeric>, Python built-ins)
const LISTFN: [RegExp, (v: string, m: RegExpExecArray) => string][] = [
  [/^(?:\w+\s*=\s*)?accumulate\(\s*(\w+)\.begin\(\)\s*,\s*\1\.end\(\)\s*,\s*0(?:\.0)?\s*\)\s*\/\s*\(?(?:double\)?\s*)?\1\.size\(\)$/, (v) => `Mean of ${v}`],
  [/^(?:\w+\s*=\s*)?accumulate\(\s*(\w+)\.begin\(\)\s*,\s*\1\.end\(\)\s*,\s*0(?:\.0)?\s*\)$/, (v) => `Sum of ${v}`],
  [/^(?:\w+\s*=\s*)?\*max_element\(\s*(\w+)\.begin\(\)\s*,\s*\1\.end\(\)\s*\)$/, (v) => `Largest of ${v}`],
  [/^(?:\w+\s*=\s*)?\*min_element\(\s*(\w+)\.begin\(\)\s*,\s*\1\.end\(\)\s*\)$/, (v) => `Smallest of ${v}`],
  [/^sort\(\s*(\w+)\.begin\(\)\s*,\s*\1\.end\(\)\s*\)$/, (v) => `Sort ${v}`],
  [/^sort\(\s*(\w+)\.(?:rbegin\(\)\s*,\s*\1\.rend\(\)|begin\(\)\s*,\s*\1\.end\(\)\s*,\s*greater<\w*>\(\))\s*\)$/, (v) => `Sort ${v} descending`],
  [/^reverse\(\s*(\w+)\.begin\(\)\s*,\s*\1\.end\(\)\s*\)$/, (v) => `Reverse ${v}`],
];
function cppIdiom(c: string, ctx: Ctx): R | null {
  let m = /^(?:const\s+)?(?:double|int|float|long)\s+(\w+)\s*\[\s*\d*\s*\]\s*=\s*\{([^}]*)\}$/.exec(c);
  if (m) { ctx.lists.add(m[1]); return { sentence: `Let ${m[1]} be ${m[2].split(",").map((x) => x.trim()).join(", ")}` }; }
  const out = /^std::cout\s*<<\s*(.+?)\s*(?:<<\s*(?:std::endl|"\\n"))?$/.exec(c);
  const expr = out ? out[1] : c.replace(/^(?:const\s+)?(?:double|int|float|long|auto|size_t)\s+/, "");
  for (const [re, f] of LISTFN) { m = re.exec(expr); if (m && ctx.lists.has(m[1])) return { sentence: f(m[1], m) }; }
  m = /^printf\(\s*"([^"%]*)(?:\\n)?"\s*\)$/.exec(c); if (m) return { sentence: `Print ${q(m[1].replace(/\\n$/, ""))}` };
  m = /^printf\(\s*"[^"]*%[\d.]*[dfgile][^"]*"\s*,\s*(\w+)\s*\)$/.exec(c); if (m) return { sentence: `Print ${m[1]}` };
  return null;
}
const PYLIST: [RegExp, (v: string) => string][] = [
  [/^sum\((\w+)\)\s*\/\s*len\(\1\)$/, (v) => `Mean of ${v}`], [/^(?:statistics\.)?mean\((\w+)\)$/, (v) => `Mean of ${v}`], [/^(?:statistics\.)?median\((\w+)\)$/, (v) => `Median of ${v}`],
  [/^(?:statistics\.)?stdev\((\w+)\)$/, (v) => `Standard deviation of ${v}`], [/^(?:statistics\.)?variance\((\w+)\)$/, (v) => `Variance of ${v}`],
  [/^sum\((\w+)\)$/, (v) => `Sum of ${v}`], [/^max\((\w+)\)$/, (v) => `Largest of ${v}`], [/^min\((\w+)\)$/, (v) => `Smallest of ${v}`], [/^len\((\w+)\)$/, (v) => `How many numbers in ${v}`],
  [/^sorted\((\w+)\)$/, (v) => `Sort ${v}`], [/^sorted\((\w+)\s*,\s*reverse\s*=\s*True\)$/, (v) => `Sort ${v} descending`],
];
const RLIST: [RegExp, (v: string) => string][] = [
  [/^mean\((\w+)\)$/, (v) => `Mean of ${v}`], [/^median\((\w+)\)$/, (v) => `Median of ${v}`], [/^sd\((\w+)\)$/, (v) => `Standard deviation of ${v}`], [/^var\((\w+)\)$/, (v) => `Variance of ${v}`],
  [/^sum\((\w+)\)$/, (v) => `Sum of ${v}`], [/^max\((\w+)\)$/, (v) => `Largest of ${v}`], [/^min\((\w+)\)$/, (v) => `Smallest of ${v}`], [/^length\((\w+)\)$/, (v) => `How many numbers in ${v}`],
  [/^sort\((\w+)\)$/, (v) => `Sort ${v}`], [/^sort\((\w+)\s*,\s*decreasing\s*=\s*TRUE\)$/, (v) => `Sort ${v} descending`], [/^rev\((\w+)\)$/, (v) => `Reverse ${v}`], [/^cumsum\((\w+)\)$/, (v) => `Cumulative sum of ${v}`],
];
function rListIdiom(c: string, ctx: Ctx): R | null {
  const body = /^(?:print|cat)\((.+?)(?:\s*,\s*"\\n")?\)$/.exec(c)?.[1] ?? c.replace(/^\w+\s*<-\s*/, "");
  for (const [re, f] of RLIST) { const m = re.exec(body.trim()); if (m && ctx.lists.has(m[1])) return { sentence: f(m[1]) }; }
  return null;
}
function pyListIdiom(c: string, ctx: Ctx): R | null {
  const body = /^print\((.+)\)$/.exec(c)?.[1] ?? c.replace(/^\w+\s*=\s*/, "");
  for (const [re, f] of PYLIST) { const m = re.exec(body.trim()); if (m && ctx.lists.has(m[1])) return { sentence: f(m[1]) }; }
  let m = /^(\w+)\.sort\(\)$/.exec(c); if (m && ctx.lists.has(m[1])) return { sentence: `Sort ${m[1]}` };
  m = /^(\w+)\.sort\(\s*reverse\s*=\s*True\s*\)$/.exec(c); if (m && ctx.lists.has(m[1])) return { sentence: `Sort ${m[1]} descending` };
  m = /^(\w+)\.reverse\(\)$/.exec(c); if (m && ctx.lists.has(m[1])) return { sentence: `Reverse ${m[1]}` };
  return null;
}

// ---------------------------------------------------------------- sequence libraries (Biopython, Biostrings)
function bioPython(c: string, ctx: Ctx): R | null {
  let m = /^(\w+)\s*=\s*list\(\s*SeqIO\.parse\(\s*(["'])([^"']+)\2\s*,\s*(["'])(fasta|fastq)\4\s*\)\s*\)$/.exec(c);
  if (m) { ctx.table = m[1]; ctx.seqs = m[1]; return { sentence: `Read ${q(m[3])}` }; }
  m = /^SeqIO\.write\(\s*(\w+)\s*,\s*(["'])([^"']+)\2/.exec(c); if (m) return { sentence: `Save the result to ${q(m[3])}` };
  m = /^(\w+)\s*=\s*\[\s*(\w+)\s+for\s+(\w+)\s+in\s+\1\s+if\s+len\(\s*\3\.seq\s*\)\s*(>=|>|<=|<)\s*(\d+)\s*\]$/.exec(c);
  if (m && m[2] === m[3]) return { sentence: `Keep sequences ${m[4].startsWith(">") ? "longer" : "shorter"} than ${m[4].endsWith("=") ? (+m[5] + (m[4] === ">=" ? -1 : 1)) : m[5]}` };
  if (/\.reverse_complement\(\)/.test(c) && /\bfor\b/.test(c)) return { sentence: "Reverse complement each sequence" };
  if (/\bgc_fraction\(|\bGC\(/.test(c) && /\bfor\b/.test(c)) return { sentence: "Calculate the GC content of each sequence" };
  if (/\.seq\.translate\(/.test(c) && /\bfor\b/.test(c)) return { sentence: "Translate each sequence" };
  return null;
}
function bioconductor(c: string, ctx: Ctx): R | null {
  let m = /^(\w+)\s*<-\s*(?:Biostrings::)?read(?:DNA|RNA|AA)StringSet\(\s*(["'])([^"']+)\2/.exec(c); if (m) { ctx.table = m[1]; ctx.seqs = m[1]; return { sentence: `Read ${q(m[3])}` }; }
  m = /^(\w+)\s*<-\s*(?:Biostrings::)?readFastq\(|^(\w+)\s*<-\s*(?:ShortRead::)?readFastq\(\s*(["'])([^"']+)\3/.exec(c); if (m && m[4]) { ctx.seqs = m[2]; return { sentence: `Read ${q(m[4])}` }; }
  m = /^(?:Biostrings::)?writeXStringSet\(\s*\w+\s*,\s*(?:filepath\s*=\s*)?(["'])([^"']+)\1/.exec(c); if (m) return { sentence: `Save the result to ${q(m[2])}` };
  m = /^(\w+)\s*<-\s*(?:Biostrings::)?reverseComplement\(\s*\1\s*\)$/.exec(c); if (m) return { sentence: "Reverse complement each sequence" };
  m = /letterFrequency\(\s*\w+\s*,\s*(["'])(GC|CG)\1/.exec(c); if (m) return { sentence: "Calculate the GC content of each sequence" };
  m = /^(\w+)\s*<-\s*(?:Biostrings::)?translate\(\s*\w+\s*\)$/.exec(c); if (m) return { sentence: "Translate each sequence" };
  m = /^(\w+)\s*<-\s*\1\[\s*(?:Biostrings::)?width\(\s*\1\s*\)\s*(>|>=|<|<=)\s*(\d+)\s*\]$/.exec(c); if (m) return { sentence: `Keep sequences ${m[2].startsWith(">") ? "longer" : "shorter"} than ${m[2] === ">=" ? +m[3] - 1 : m[2] === "<=" ? +m[3] + 1 : m[3]}` };
  return null;
}

function psSystem(c: string): R | null {
  let m: RegExpExecArray | null;
  if ((m = /^Get-Process\b.*Sort-Object\s+(?:-Property\s+)?(CPU|WorkingSet64?|WS|PM)\b/i.exec(c))) return { sentence: `Show the running processes by ${/cpu/i.test(m[1]) ? "CPU" : "memory"}` };
  if ((m = /^(?:Stop-Process|kill)\s+(?:-Name\s+)?(["']?)([\w.-]+)\1/i.exec(c)) && !/^\d+$/.test(m[2])) return { sentence: `Stop the process ${m[2]}` };
  if (/^Get-PSDrive\b|^Get-Volume\b/i.test(c)) return { sentence: "Show the free disk space" };
  if (/^Get-Service\b.*Running/i.test(c)) return { sentence: "List the running services" };
  if ((m = /^Restart-Service\s+(?:-Name\s+)?(["']?)([\w.-]+)\1/i.exec(c))) return { sentence: `Restart the service ${m[2]}` };
  if (/^Get-NetIPAddress\b|^ipconfig\b/i.test(c)) return { sentence: "Show my IP address" };
  if (/^Get-CimInstance\s+(?:-ClassName\s+)?Win32_OperatingSystem/i.test(c) && /Free|Memory/i.test(c)) return { sentence: "Show the memory usage" };
  if ((m = /^\$env:(\w+)\s*=\s*(["'])(.*)\2$/i.exec(c))) return { sentence: `Set the environment variable ${m[1]} to ${m[3]}` };
  if ((m = /^(?:Write-Output\s+)?\$env:(\w+)$/i.exec(c))) return { sentence: `Show the environment variable ${m[1]}` };
  if ((m = /^winget\s+install\s+(?:--id\s+|-e\s+--id\s+)?([\w.-]+)/i.exec(c))) return { sentence: `Install ${m[1]} with winget` };
  if ((m = /^(?:pip|python -m pip)\s+install\s+([\w.-]+)$/i.exec(c))) return { sentence: `Install the python package ${m[1]}` };
  return null;
}
function psListIdiom(c: string, ctx: Ctx): R | null {
  const body = c.replace(/^(?:Write-Output|Write-Host)\s+/i, "").replace(/^\$\w+\s*=\s*/, "").trim();
  let m = /^\(\s*\$(\w+)\s*\|\s*Measure-Object\s+-(Sum|Average|Maximum|Minimum)\s*\)\.(Sum|Average|Maximum|Minimum)$/i.exec(body);
  if (m && ctx.lists.has(m[1])) return { sentence: `${({ sum: "Sum", average: "Mean", maximum: "Largest", minimum: "Smallest" } as Record<string, string>)[m[2].toLowerCase()]} of ${m[1]}` };
  m = /^\$(\w+)\s*\|\s*Sort-Object(\s+-Descending)?$/i.exec(body); if (m && ctx.lists.has(m[1])) return { sentence: `Sort ${m[1]}${m[2] ? " descending" : ""}` };
  m = /^\$(\w+)\.Count$/i.exec(body); if (m && ctx.lists.has(m[1])) return { sentence: `How many numbers in ${m[1]}` };
  m = /^\[array\]::Reverse\(\s*\$(\w+)\s*\)$/i.exec(c); if (m && ctx.lists.has(m[1])) return { sentence: `Reverse ${m[1]}` };
  return null;
}
// ---------------------------------------------------------------- common statistics calls written by hand
const COL = String.raw`\w+\[\s*["'](\w+)["']\s*\]`;
function pyStats(c: string): R | null {
  const b = /^print\((.*)\)$/.exec(c)?.[1] ?? c.replace(/^\w+(?:\s*,\s*\w+)*\s*=\s*/, "");
  let m: RegExpExecArray | null;
  if (/^\w+\.summary\(\)$/.test(b) || /^plt\.savefig\(/.test(c)) return { skip: true, note: "Prints the model summary or saves the plot (the sentence above already does)." };
  if ((m = new RegExp(String.raw`^stats\.(ttest_ind|mannwhitneyu)\(\s*\w+\[\s*\w+\[\s*["'](\w+)["']\s*\]\s*==\s*[^\]]+\]\s*\[\s*["'](\w+)["']\s*\]`).exec(b))) return { sentence: `${m[1] === "ttest_ind" ? "T-test" : "Mann-Whitney test"} of ${m[3]} by ${m[2]}` };
  if ((m = new RegExp(String.raw`^stats\.(kruskal|f_oneway)\(\s*\*\s*\[\s*\w+\[\s*["'](\w+)["']\s*\]\s+for\s+\w+\s*,\s*\w+\s+in\s+\w+\.groupby\(\s*["'](\w+)["']\s*\)\s*\]\s*\)$`).exec(b))) return { sentence: `${m[1] === "kruskal" ? "Kruskal-Wallis test" : "ANOVA"} of ${m[2]} by ${m[3]}` };
  if ((m = new RegExp(String.raw`^stats\.shapiro\(\s*${COL}`).exec(b))) return { sentence: `Test whether ${m[1]} is normally distributed` };
  if ((m = new RegExp(String.raw`^stats\.chi2_contingency\(\s*pd\.crosstab\(\s*${COL}\s*,\s*${COL}`).exec(b))) return { sentence: `Chi-square test of ${m[1]} and ${m[2]}` };
  if ((m = new RegExp(String.raw`^pd\.crosstab\(\s*${COL}\s*,\s*${COL}\s*\)$`).exec(b))) return { sentence: `Crosstab of ${m[1]} by ${m[2]}` };
  const kw = (name: string) => new RegExp(String.raw`\b${name}\s*=\s*["'](\w+)["']`).exec(b)?.[1];
  if (/^sns\.(boxplot|violinplot)\(/.test(b) && kw("x") && kw("y")) return { sentence: `${/violin/.test(b) ? "Violin plot" : "Box plot"} of ${kw("y")} by ${kw("x")}${/violin/.test(b) ? "" : " with points"}` };
  if (/^sns\.histplot\(/.test(b)) { const x = kw("x") ?? new RegExp(String.raw`^sns\.histplot\(\s*${COL}`).exec(b)?.[1]; if (x) return { sentence: `Plot a histogram of ${x}` }; }
  if (/^sns\.scatterplot\(/.test(b) && kw("x") && kw("y")) return { sentence: kw("hue") ? `Scatter plot of ${kw("y")} against ${kw("x")} colored by ${kw("hue")}` : `Plot ${kw("y")} against ${kw("x")}` };
  return null;
}
function rStats(c: string, ctx: Ctx): R | null {
  let m: RegExpExecArray | null;
  const models = (ctx.models ??= new Map());
  if ((m = /^(\w+)\s*<-\s*aov\(\s*(\w+)\s*~\s*(?:factor\()?(\w+)\)?\s*,/.exec(c))) models.set(m[1], { y: m[2], g: m[3] });
  if ((m = /^(?:print\()?TukeyHSD\(\s*(\w+)/.exec(c)) && models.has(m[1])) { const x = models.get(m[1])!; return { sentence: `One-way ANOVA of ${x.y} by ${x.g} with post hoc tests` }; }
  if (/^(?:print\()?summary\(\s*\w+\s*\)\)?$/.test(c) && !/summary\(\s*df\s*\)/.test(c)) return { skip: true, note: "Prints the model summary (the sentence above already does)." };
  if (/^str\(\s*\w+\s*\)$/.test(c)) return { sentence: "Show the column names" };
  if ((m = /^(?:print\()?table\(\s*\w+\$(\w+)\s*,\s*\w+\$(\w+)\s*\)\)?$/.exec(c))) return { sentence: `Crosstab of ${m[1]} by ${m[2]}` };
  if ((m = /^(?:print\()?kruskal\.test\(\s*(\w+)\s*~\s*(\w+)/.exec(c))) return { sentence: `Kruskal-Wallis test of ${m[1]} by ${m[2]}` };
  if ((m = /^boxplot\(\s*(\w+)\s*~\s*(\w+)/.exec(c))) return { sentence: `Box plot of ${m[1]} by ${m[2]} with points` };
  if ((m = /^(?:print\()?fisher\.test\(\s*table\(\s*\w+\$(\w+)\s*,\s*\w+\$(\w+)/.exec(c))) return { sentence: `Fisher's exact test of ${m[1]} and ${m[2]}` };
  if ((m = /^(?:print\()?oneway\.test\(\s*(\w+)\s*~\s*(\w+)/.exec(c))) return { sentence: `Welch ANOVA of ${m[1]} by ${m[2]}` };
  if (/^(?:\w+\s*<-\s*)?ggplot\(/.test(c)) {
    const aes = /aes\(([^)]*)\)/.exec(c)?.[1] ?? ""; const arg = (k: string, pos: number) => new RegExp(String.raw`\b${k}\s*=\s*(\w+)`).exec(aes)?.[1] ?? (aes.split(",").map((x) => x.trim())[pos]?.match(/^\w+$/)?.[0]);
    const x = arg("x", 0), y = arg("y", 1), col = arg("colou?r", 9) ?? arg("fill", 9);
    if (/geom_boxplot/.test(c) && x && y) return { sentence: `Box plot of ${y} by ${x} with points` };
    if (/geom_violin/.test(c) && x && y) return { sentence: `Violin plot of ${y} by ${x}` };
    if (/geom_histogram/.test(c) && x) return { sentence: `Plot a histogram of ${x}` };
    if (/geom_density/.test(c) && x) return col ? { sentence: `Density plot of ${x} by ${col}` } : { sentence: `Plot a histogram of ${x}` };
    if (/geom_point/.test(c) && x && y) return col ? { sentence: `Scatter plot of ${y} against ${x} colored by ${col}` } : /geom_smooth\([^)]*lm/.test(c) ? { sentence: `Scatter plot of ${y} against ${x} with a regression line` } : { sentence: `Plot ${y} against ${x}` };
    if (/geom_line/.test(c) && x && y) return { sentence: `Line plot of ${y} over ${x}` };
  }
  if (/^ggsave\(/.test(c)) return { skip: true, note: "Saves the plot (the sentence above already does)." };
  return null;
}

// ---------------------------------------------------------------- table idioms (pandas, dplyr, base R)
const unq = (x: string) => x.trim().replace(/^["'`]|["'`]$/g, "");
const splitArgs = (s: string): string[] => { const out: string[] = []; let d = 0, cur = "", qch = ""; for (const ch of s) { if (qch) { cur += ch; if (ch === qch) qch = ""; continue; } if (ch === '"' || ch === "'") { qch = ch; cur += ch; continue; } if ("([{".includes(ch)) d++; if (")]}".includes(ch)) d--; if (ch === "," && d === 0) { out.push(cur.trim()); cur = ""; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
const listOf = (s: string) => splitArgs(s.replace(/^\s*(?:c\(|\[)|(?:\)|\])\s*$/g, "")).map(unq).filter(Boolean);
const keepWhere = (cond: string): string | null => {
  const m = /^\s*`?(\w+)`?\s*(>=|<=|==|!=|>|<)\s*(.+?)\s*$/.exec(cond); if (!m) return null;
  const v = strArg(m[3]) ?? m[3]; if (!/^[\w.\-]+$/.test(v)) return null;
  return `Keep rows where ${m[1]} ${m[2] === "==" ? "is" : m[2] === "!=" ? "is not" : m[2]} ${v}`;
};
const AGG: Record<string, string> = { mean: "Means of", sum: "Sum of", median: "Medians of", max: "Maximum of", min: "Minimum of" };
function pandasIdiom(c: string): R | null {
  let m: RegExpExecArray | null;
  const T = String.raw`(\w+)\s*=\s*\1`;
  if ((m = new RegExp(`^${T}\\.dropna\\(\\)$`).exec(c))) return { sentence: "Remove rows with missing values" };
  if ((m = new RegExp(`^${T}\\.drop_duplicates\\(\\)$`).exec(c))) return { sentence: "Remove duplicate rows" };
  if ((m = new RegExp(`^${T}\\.drop_duplicates\\(\\s*(?:subset\\s*=\\s*)?(.+?)\\s*\\)$`).exec(c))) return { sentence: `Remove duplicates by ${cols(listOf(m[2]))}` };
  if ((m = new RegExp(`^${T}\\.rename\\(\\s*columns\\s*=\\s*\\{(.+)\\}\\s*\\)$`).exec(c))) {
    const pairs = splitArgs(m[2]).map((p) => p.split(":").map(unq)); if (pairs.every((p) => p.length === 2)) return { sentence: pairs.map(([a, b]) => `Rename ${a} to ${b}`).join("\n") };
  }
  if ((m = /^(\w+)\s*=\s*\1\[\s*\[(.+)\]\s*\]$/.exec(c))) return { sentence: `Keep only the columns ${cols(listOf(m[2]))}` };
  if ((m = /^(\w+)\[(["'])(\w+)\2\]\s*=\s*(.+)$/.exec(c))) {
    const rhs = m[4].replace(new RegExp(`\\b${m[1]}\\[(["'])(\\w+)\\1\\]`, "g"), "$2").replace(/\bnp\.(log2|log10|log|sqrt|exp|abs)\(/g, "$1(");
    if (!/[\[\]"']/.test(rhs)) return { sentence: `Compute ${m[3]} = ${rhs.replace(/\*\*/g, "^")}` };
  }
  if ((m = /^(\w+)\.groupby\(\s*(["'])(\w+)\2\s*\)\[\s*\[?(.+?)\]?\s*\]\.(sum|median|max|min)\(\)/.exec(c.replace(/^print\(|\)$/g, "").replace(/^\w+\s*=\s*/, "")))) return { sentence: `${AGG[m[5]]} ${cols(listOf(m[4]))} by ${m[3]}` };
  if ((m = /\.nlargest\(\s*(\d+)\s*,\s*(["'])(\w+)\2\s*\)/.exec(c))) return { sentence: `Top ${m[1]} rows by ${m[3]}` };
  if ((m = /\.nsmallest\(\s*(\d+)\s*,\s*(["'])(\w+)\2\s*\)/.exec(c))) return { sentence: `Bottom ${m[1]} rows by ${m[3]}` };
  if ((m = /\.sample\(\s*(?:n\s*=\s*)?(\d+)/.exec(c))) return { sentence: `Random sample of ${m[1]} rows` };
  if ((m = /\.melt\(\s*id_vars\s*=\s*(.+?)\s*[,)]/.exec(c))) return { sentence: `Convert to long format keeping ${cols(listOf(m[1]))}` };
  if ((m = /\.corr\(\s*(?:method\s*=\s*["'](\w+)["'])?\s*\)/.exec(c)) && /\[\s*\[(.+?)\]\s*\]\.corr/.test(c)) { const cs = listOf(/\[\s*\[(.+?)\]\s*\]\.corr/.exec(c)![1]); return { sentence: `Correlation matrix of ${cols(cs)}` }; }
  return null;
}
function dplyrPipeline(c: string): R | null {
  const body = /^print\((.*)\)$/.exec(c)?.[1] ?? c;
  const m = /^(\w+)\s*(?:<-|=)\s*(\w+)\s*(?:%>%|\|>)\s*(.+)$/.exec(body) || /^(\w+)()\s*(?:%>%|\|>)\s*(.+)$/.exec(body);
  if (!m) return null;
  const steps = m[3].split(/\s*(?:%>%|\|>)\s*/);
  const out: string[] = []; let group: string[] | null = null;
  for (const st of steps) {
    const v = /^(\w+(?:::\w+)?)\((.*)\)$/.exec(st.trim()); if (!v) return null;
    const verb = v[1].replace(/^dplyr::|^tidyr::/, ""), args = splitArgs(v[2]);
    if (verb === "filter") { for (const a of args.flatMap((x) => x.split(/\s*&\s*/))) { const k = keepWhere(a); if (!k) return null; out.push(k); } }
    else if (verb === "arrange") { for (const a of args) { const d = /^desc\((\w+)\)$/.exec(a) || /^-(\w+)$/.exec(a); out.push(d ? `Sort by ${d[1]} descending` : `Sort by ${unq(a)}`); } }
    else if (verb === "select") { if (args.some((a) => /[-:(]/.test(a))) return null; out.push(`Keep only the columns ${cols(args.map(unq))}`); }
    else if (verb === "mutate") { for (const a of args) { const e = /^(\w+)\s*=\s*(.+)$/.exec(a); if (!e || /["'$\[]/.test(e[2])) return null; out.push(`Compute ${e[1]} = ${e[2]}`); } }
    else if (verb === "rename") { for (const a of args) { const e = /^(\w+)\s*=\s*(\w+)$/.exec(a); if (!e) return null; out.push(`Rename ${e[2]} to ${e[1]}`); } }
    else if (verb === "distinct" && !args.length) out.push("Remove duplicate rows");
    else if (verb === "drop_na" && !args.length || verb === "na.omit") out.push("Remove rows with missing values");
    else if (verb === "head" || verb === "slice_head") out.push(`Show the first ${(/(\d+)/.exec(v[2]) || [, "6"])[1]} rows`);
    else if (verb === "slice_max" || verb === "slice_min") { const e = /^(\w+)\s*,\s*n\s*=\s*(\d+)$/.exec(v[2].trim()); if (!e) return null; out.push(`${verb === "slice_max" ? "Top" : "Bottom"} ${e[2]} rows by ${e[1]}`); }
    else if (verb === "count") { if (args.length !== 1) return null; out.push(`Count rows by ${unq(args[0])}`); }
    else if (verb === "group_by") group = args.map(unq);
    else if (verb === "summarise" || verb === "summarize") {
      if (!group || group.length !== 1) return null;
      const fns = args.map((a) => /^(?:\w+\s*=\s*)?(n|mean|sum|median|max|min)\((\w*)(?:\s*,\s*na\.rm\s*=\s*TRUE)?\)$/.exec(a));
      if (fns.some((f) => !f)) return null;
      if (fns.every((f) => f![1] === "n")) { out.push(`Count rows by ${group[0]}`); continue; }
      const fn = fns[0]![1]; if (fns.some((f) => f![1] !== fn) || fn === "n") return null;
      out.push(`${AGG[fn]} ${cols(fns.map((f) => f![2]))} by ${group[0]}`);
    }
    else if (verb === "ungroup") continue;
    else if (verb === "pivot_longer") { const e = /^-(?:c\()?(.+?)\)?$/.exec(args.find((a) => a.startsWith("-") || /^cols\s*=\s*-/.test(a))?.replace(/^cols\s*=\s*/, "") ?? ""); if (!e) return null; out.push(`Convert to long format keeping ${cols(listOf(e[1]))}`); }
    else return null;
  }
  return out.length ? { sentence: out.join("\n") } : null;
}
function rIdiom(c: string): R | null {
  let m: RegExpExecArray | null;
  if ((m = /^(\w+)\s*<-\s*na\.omit\(\s*\1\s*\)$/.exec(c))) return { sentence: "Remove rows with missing values" };
  if ((m = /^(\w+)\s*<-\s*(?:unique\(\s*\1\s*\)|\1\[\s*!duplicated\(\s*\1\s*\)\s*,\s*\])$/.exec(c))) return { sentence: "Remove duplicate rows" };
  if ((m = /^(\w+)\s*<-\s*\1\[\s*!duplicated\(\s*\1\$(\w+)\s*\)\s*,\s*\]$/.exec(c))) return { sentence: `Remove duplicates by ${m[2]}` };
  if ((m = /^(\w+)\$(\w+)\s*<-\s*(.+)$/.exec(c))) { const rhs = m[3].replace(new RegExp(`\\b${m[1]}\\$(\\w+)`, "g"), "$1"); if (!/["'$\[]|\(\s*\)/.test(rhs) && !/^(NULL|NA)$/.test(rhs)) return { sentence: `Compute ${m[2]} = ${rhs}` }; }
  if ((m = /^(\w+)\s*<-\s*\1\[\s*,?\s*c\((.+)\)\s*\]$/.exec(c))) return { sentence: `Keep only the columns ${cols(listOf(m[2]))}` };
  if ((m = /^names\((\w+)\)\[\s*names\(\1\)\s*==\s*(["'])(\w+)\2\s*\]\s*<-\s*(["'])(\w+)\4$/.exec(c))) return { sentence: `Rename ${m[3]} to ${m[5]}` };
  if ((m = /^(?:print\()?aggregate\(\s*(\w+)\s*~\s*(\w+)\s*,\s*(?:data\s*=\s*)?\w+\s*,\s*(?:FUN\s*=\s*)?(mean|sum|median|max|min)\s*\)\)?$/.exec(c))) return { sentence: `${AGG[m[3]]} ${m[1]} by ${m[2]}` };
  if ((m = /^(?:print\()?tapply\(\s*\w+\$(\w+)\s*,\s*\w+\$(\w+)\s*,\s*(mean|sum|median|max|min)\s*\)\)?$/.exec(c))) return { sentence: `${AGG[m[3]]} ${m[1]} by ${m[2]}` };
  return null;
}

// ---------------------------------------------------------------- one statement -> a sentence (or a note)
type R = { sentence?: string; note?: string; skip?: boolean };
function stmt(st: Stmt, ctx: Ctx): R {
  const L = ctx.lang; let c = st.code.trim().replace(/;$/, "");
  if (L === "cpp" ? /^\/\//.test(c) : /^#(?!include)/.test(c)) return { note: c.replace(/^(#+|\/\/+)\s*/, ""), skip: true };
  // ----- shared shapes, written per language
  const T = ctx.table;
  // reading a table
  let m = /^\$?(\w+)\s*(?:=|<-)\s*(?:pd\.read_(?:csv|table)|read\.(?:csv|delim|table)|readr::read_csv|Import-Csv(?:\s+-Path)?)\s*\(?\s*(["'])([^"']+)\2/i.exec(c);
  if (m) { ctx.table = m[1]; return { sentence: `Read ${q(m[3])}` }; }
  m = /^\$?(\w+)\s*(?:=|<-)\s*(?:pd\.read_excel|readxl::read_excel)\(\s*(["'])([^"']+)\2/.exec(c); if (m) { ctx.table = m[1]; return { sentence: `Read ${q(m[3])}` }; }
  m = /^\$?(\w+)\s*(?:=|<-)\s*(?:pd\.read_s[p]ss|haven::read_sav|read_sav|pyreadstat\.read_sav)\(\s*(["'])([^"']+)\2/.exec(c); if (m) { ctx.table = m[1]; return { sentence: `Read ${q(m[3])}` }; }
  if (L === "python") {
    if (/^(import|from)\s/.test(c)) return { note: `Uses ${c.replace(/^from\s+(\S+).*/, "$1").replace(/^import\s+/, "").replace(/\s+as\s+\w+/g, "")}.`, skip: true };
    if (/^pd\.set_option|^plt\.(figure|tight_layout|show|close|xlabel|ylabel|title)\b/.test(c)) return { skip: true, note: "Plot/display setting." };
    m = /^(\w+)\s*=\s*\1\[\s*\1\[(["'])([^"']+)\2\]\s*(>=|<=|==|!=|>|<)\s*(.+?)\s*\]$/.exec(c);
    if (m) return { sentence: `Keep rows where ${m[3]} ${m[4] === "==" ? "is" : m[4]} ${strArg(m[5]) ?? m[5]}` };
    m = /^(\w+)\s*=\s*\1\.sort_values\(\s*(["'])([^"']+)\2(\s*,\s*ascending\s*=\s*False)?\s*\)$/.exec(c); if (m) return { sentence: `Sort by ${m[3]}${m[4] ? " descending" : ""}` };
    m = /^(\w+)\s*=\s*\1\.dropna\(\)$/.exec(c); if (m) return { sentence: "Remove rows with missing values" };
    m = /\.to_csv\(\s*(["'])([^"']+)\1/.exec(c); if (m) return { sentence: `Save the result to ${q(m[2])}` };
    m = /\[(["'])([^"']+)\1\]\.value_counts\(\)/.exec(c); if (m) return { sentence: `Frequencies of ${m[2]}` };
    m = /\.groupby\(\s*(["'])([^"']+)\1\s*\)\.size\(\)/.exec(c); if (m) return { sentence: `Count rows by ${m[2]}` };
    { const r = pandasIdiom(c) ?? pyStats(c); if (r) return r; }
    { const r = bioPython(c, ctx); if (r) return r; }
    { const r = pyListIdiom(c, ctx); if (r) return r; }
    m = /\.groupby\(\s*(["'])([^"']+)\1\s*\)\[\s*\[?(.+?)\]?\s*\]\.mean\(\)/.exec(c); if (m) return { sentence: `Means of ${cols(m[3].split(",").map((x) => x.trim().replace(/["']/g, "")))} by ${m[2]}` };
    m = /\[(["'])([^"']+)\1\]\.(mean|median|sum|max|min|std|var)\(\)/.exec(c);
    if (m) return { sentence: `Calculate the ${({ std: "standard deviation", var: "variance", max: "maximum", min: "minimum" } as Record<string, string>)[m[3]] ?? m[3]} of ${m[2]}` };
    m = /\.head\((\d*)\)/.exec(c); if (m && /^print\(|^\w+\.head/.test(c)) return { sentence: `Show the first ${m[1] || 5} rows` };
    m = /\.describe\(\)/.exec(c); if (m) return { sentence: "Summarize the data" };
    m = /^print\(\s*len\((\w+)\)\s*\)$/.exec(c); if (m && m[1] === T) return { sentence: "Count the rows" };
    m = /stats\.(pearsonr|spearmanr|kendalltau)\(\s*\w+\[(["'])([^"']+)\2\]\s*,\s*\w+\[(["'])([^"']+)\4\]/.exec(c);
    if (m) return { sentence: `${({ pearsonr: "Pearson", spearmanr: "Spearman", kendalltau: "Kendall" } as Record<string, string>)[m[1]]} correlation between ${m[3]} and ${m[5]}` };
    m = /smf\.(ols|logit|glm)\(\s*(["'])\s*(\w+)\s*~\s*(.+?)\2/.exec(c);
    if (m) return { sentence: `${m[1] === "logit" ? "Logistic" : m[1] === "glm" && /Poisson/.test(c) ? "Poisson" : "Linear"} regression of ${m[3]} on ${cols(m[4].split("+").map((x) => x.trim()))}` };
    m = /plt\.hist\(\s*\w+\[(["'])([^"']+)\1\]/.exec(c); if (m) return { sentence: `Plot a histogram of ${m[2]}` };
    m = /plt\.scatter\(\s*\w+\[(["'])([^"']+)\1\]\s*,\s*\w+\[(["'])([^"']+)\3\]/.exec(c); if (m) return { sentence: `Plot ${m[4]} against ${m[2]}` };
    m = /plt\.savefig\(/.exec(c); if (m) return { skip: true, note: "Saves the plot." };
    m = /^(?:\w+\s*=\s*)?sp\.diff\((.+),\s*(\w+)\)$/.exec(c); if (m && toFormula(m[1], L)) return { sentence: `Take the derivative of ${toFormula(m[1], L)} with respect to ${m[2]}` };
    m = /^(?:\w+\s*=\s*)?sp\.integrate\((.+),\s*\(\s*(\w+)\s*,\s*(.+?)\s*,\s*(.+?)\s*\)\s*\)$/.exec(c); if (m && toFormula(m[1], L)) return { sentence: `Integrate ${toFormula(m[1], L)} from ${toFormula(m[3], L)} to ${toFormula(m[4], L)}` };
    m = /^(?:os\.makedirs|Path)\(\s*(["'])([^"']+)\1\s*\)?(?:\.mkdir\(.*\))?/.exec(c); if (m && /makedirs|mkdir/.test(c)) return { sentence: `Create a folder ${q(m[2])}` };
    m = /^shutil\.(copy2?|copyfile|copytree|move)\(\s*(["'])([^"']+)\2\s*,\s*(["'])([^"']+)\4/.exec(c); if (m) return { sentence: `${m[1] === "move" ? "Move" : "Copy"} ${q(m[3])} to ${q(m[5])}` };
    m = /^(?:os\.remove|os\.unlink|shutil\.rmtree)\(\s*(["'])([^"']+)\1\s*\)$/.exec(c); if (m) return { sentence: `Delete ${q(m[2])}` };
    m = /^(?:\w+\s*=\s*)?subprocess\.(?:run|call|check_call)\(\s*(["'])([^"']+)\1/.exec(c); if (m) return { sentence: `Run ${q(m[2])}` };
    m = /^time\.sleep\((\d+(?:\.\d+)?)\)$/.exec(c); if (m) return { sentence: `Wait ${m[1]} seconds` };
    m = /^print\(\s*(["'])(.*)\1\s*\)$/.exec(c); if (m) return { sentence: `Print ${q(m[2])}` };
    m = /^print\((\w+)\)$/.exec(c); if (m) return { sentence: `Print ${m[1]}` };
    m = /^print\((.+)\)$/.exec(c); if (m && toFormula(m[1], L)) return { sentence: `Calculate ${toFormula(m[1], L)}` };
    m = /^for\s+(\w+)\s+in\s+range\((.+)\):$/.exec(c); if (m) return loop(st, ctx, m[1], rangeArgs(m[2], L));
    m = /^for\s+(\w+)\s+in\s+(\w+):$/.exec(c); if (m && ctx.lists.has(m[2])) return loopOver(st, ctx, m[1], m[2]);
    m = /^while\s+(.+):$/.exec(c); if (m) return whileLoop(st, ctx, m[1]);
    m = /^if\s+(.+):$/.exec(c); if (m) return ifStmt(st, ctx, m[1]);
    m = /^def\s+(\w+)\((.*?)\):$/.exec(c); if (m) return func(st, ctx, m[1], m[2]);
  }
  if (L === "r") {
    if (/^(library|require|suppressMessages|set\.seed)\(/.test(c)) { const s = /^set\.seed\((\d+)\)/.exec(c); return s ? { sentence: `Set the seed to ${s[1]}` } : { note: `Uses the ${c.replace(/^\w+\(([^)]*)\).*/, "$1")} package.`, skip: true }; }
    { const r = dplyrPipeline(c) ?? rIdiom(c) ?? rListIdiom(c, ctx) ?? bioconductor(c, ctx) ?? rStats(c, ctx); if (r) return r; }
    m = /^(\w+)\s*<-\s*\1\[\s*\1\$(\w+)\s*(>=|<=|==|!=|>|<)\s*(.+?)\s*,\s*\]$/.exec(c) || /^(\w+)\s*<-\s*subset\(\s*\1\s*,\s*(\w+)\s*(>=|<=|==|!=|>|<)\s*(.+?)\)$/.exec(c);
    if (m) return { sentence: `Keep rows where ${m[2]} ${m[3] === "==" ? "is" : m[3]} ${strArg(m[4]) ?? m[4]}` };
    m = /^(\w+)\s*<-\s*\1\[order\(\s*(-)?\s*\1\$(\w+)(\s*,\s*decreasing\s*=\s*TRUE)?\)\s*,\s*\]$/.exec(c); if (m) return { sentence: `Sort by ${m[3]}${m[2] || m[4] ? " descending" : ""}` };
    m = /^(\w+)\s*<-\s*na\.omit\(\1\)$/.exec(c); if (m) return { sentence: "Remove rows with missing values" };
    m = /write\.(?:csv|table)\(\s*\w+\s*,\s*(?:file\s*=\s*)?(["'])([^"']+)\1/.exec(c); if (m) return { sentence: `Save the result to ${q(m[2])}` };
    m = /^(?:print\()?head\(\s*\w+\s*(?:,\s*(\d+))?\)\)?$/.exec(c); if (m) return { sentence: `Show the first ${m[1] || 6} rows` };
    m = /^(?:print\()?summary\(\s*(\w+)\s*\)\)?$/.exec(c); if (m && m[1] === T) return { sentence: "Summarize the data" };
    m = /^(?:print\()?nrow\(\s*\w+\s*\)\)?$/.exec(c); if (m) return { sentence: "Count the rows" };
    m = /table\(\s*\w+\$(\w+)\s*\)/.exec(c); if (m && !/chisq/.test(c)) return { sentence: `Frequencies of ${m[1]}` };
    m = /\b(mean|median|sum|max|min|sd|var)\(\s*\w+\$(\w+)/.exec(c); if (m) return { sentence: `Calculate the ${({ sd: "standard deviation", var: "variance", max: "maximum", min: "minimum" } as Record<string, string>)[m[1]] ?? m[1]} of ${m[2]}` };
    m = /cor\.test\(\s*\w+\$(\w+)\s*,\s*\w+\$(\w+)(?:.*method\s*=\s*["'](\w+)["'])?/.exec(c); if (m) return { sentence: `${cap(m[3] || "pearson")} correlation between ${m[1]} and ${m[2]}` };
    m = /\bcor\(\s*\w+\$(\w+)\s*,\s*\w+\$(\w+)(?:.*method\s*=\s*["'](\w+)["'])?/.exec(c); if (m) return { sentence: `${cap(m[3] || "pearson")} correlation between ${m[1]} and ${m[2]}` };
    m = /\b(lm|glm)\(\s*(\w+)\s*~\s*([^,]+?)\s*,/.exec(c); if (m) return { sentence: `${m[1] === "glm" && /binomial/.test(c) ? "Logistic" : m[1] === "glm" && /poisson/.test(c) ? "Poisson" : "Linear"} regression of ${m[2]} on ${cols(m[3].split("+").map((x) => x.trim()))}` };
    m = /t\.test\(\s*(\w+)\s*~\s*(\w+)/.exec(c); if (m) return { sentence: `T-test of ${m[1]} by ${m[2]}` };
    m = /t\.test\(\s*\w+\$(\w+)\s*,\s*\w+\$(\w+)(.*paired\s*=\s*TRUE)?/.exec(c); if (m) return { sentence: `${m[3] ? "Paired t-test" : "T-test"} between ${m[1]} and ${m[2]}` };
    m = /wilcox\.test\(\s*(\w+)\s*~\s*(\w+)/.exec(c); if (m) return { sentence: `Mann-Whitney test of ${m[1]} by ${m[2]}` };
    m = /aov\(\s*(\w+)\s*~\s*(?:factor\()?(\w+)\)?\s*,/.exec(c); if (m) return { sentence: `ANOVA of ${m[1]} by ${m[2]}` };
    m = /chisq\.test\(\s*table\(\s*\w+\$(\w+)\s*,\s*\w+\$(\w+)\s*\)/.exec(c); if (m) return { sentence: `Chi-square test of ${m[1]} and ${m[2]}` };
    m = /shapiro\.test\(\s*\w+\$(\w+)/.exec(c); if (m) return { sentence: `Test whether ${m[1]} is normally distributed` };
    m = /^hist\(\s*\w+\$(\w+)/.exec(c); if (m) return { sentence: `Plot a histogram of ${m[1]}` };
    m = /^plot\(\s*\w+\$(\w+)\s*,\s*\w+\$(\w+)/.exec(c); if (m) return { sentence: `Plot ${m[2]} against ${m[1]}` };
    if (/^(png|pdf|dev\.off|par|invisible\(dev\.off)/.test(c)) return { skip: true, note: "Plot device setting." };
    m = /^(?:\w+\s*<-\s*)?D\(\s*quote\((.+)\)\s*,\s*["'](\w+)["']\s*\)$/.exec(c); if (m && toFormula(m[1], L)) return { sentence: `Take the derivative of ${toFormula(m[1], L)} with respect to ${m[2]}` };
    m = /integrate\(\s*function\((\w+)\)\s*(.+?)\s*,\s*(.+?)\s*,\s*(.+?)\s*\)/.exec(c); if (m && toFormula(m[2], L)) return { sentence: `Integrate ${toFormula(m[2], L)} from ${toFormula(m[3], L)} to ${toFormula(m[4], L)}` };
    m = /^(?:\w+\s*<-\s*)?solve\((\w+)\)$/.exec(c); if (m) return { sentence: `Inverse of ${m[1]}` };
    m = /^(?:print\()?det\((\w+)\)\)?$/.exec(c); if (m) return { sentence: `Determinant of ${m[1]}` };
    m = /^(\w+)\s*<-\s*matrix\(c\(([^)]*)\)\s*,\s*nrow\s*=\s*(\d+)\s*,\s*byrow\s*=\s*TRUE\)$/.exec(c);
    if (m) { const v = m[2].split(",").map((x) => x.trim()); const n = +m[3]; const k = v.length / n; return { sentence: `Let ${m[1]} be [${Array.from({ length: n }, (_, i) => "[" + v.slice(i * k, i * k + k).join(", ") + "]").join(", ")}]` }; }
    m = /^dir\.create\(\s*(["'])([^"']+)\1/.exec(c); if (m) return { sentence: `Create a folder ${q(m[2])}` };
    m = /^file\.copy\(\s*(["'])([^"']+)\1\s*,\s*(["'])([^"']+)\3/.exec(c); if (m) return { sentence: `Copy ${q(m[2])} to ${q(m[4])}` };
    m = /^(?:unlink|file\.remove)\(\s*(["'])([^"']+)\1/.exec(c); if (m) return { sentence: `Delete ${q(m[2])}` };
    m = /^system2?\(\s*(["'])([^"']+)\1/.exec(c); if (m) return { sentence: `Run ${q(m[2])}` };
    m = /^Sys\.sleep\((\d+(?:\.\d+)?)\)$/.exec(c); if (m) return { sentence: `Wait ${m[1]} seconds` };
    m = /^(?:print|cat)\(\s*(["'])(.*?)\1\s*(?:,\s*["']\\n["']\s*)?\)$/.exec(c); if (m) return { sentence: `Print ${q(m[2].replace(/\\n$/, ""))}` };
    m = /^print\((\w+)\)$/.exec(c); if (m) return { sentence: `Print ${m[1]}` };
    m = /^for\s*\(\s*(\w+)\s+in\s+(.+?):(.+?)\s*\)$/.exec(c); if (m && st.body) return loop(st, ctx, m[1], { from: m[2], to: m[3] });
    m = /^for\s*\(\s*(\w+)\s+in\s+seq\((.+?),\s*(.+?)(?:,\s*by\s*=\s*(.+?))?\)\s*\)$/.exec(c); if (m && st.body) return loop(st, ctx, m[1], { from: m[2], to: m[3], step: m[4] });
    m = /^for\s*\(\s*(\w+)\s+in\s+(\w+)\s*\)$/.exec(c); if (m && st.body && ctx.lists.has(m[2])) return loopOver(st, ctx, m[1], m[2]);
    m = /^while\s*\((.+)\)$/.exec(c); if (m && st.body) return whileLoop(st, ctx, m[1]);
    m = /^if\s*\((.+)\)$/.exec(c); if (m && st.body) return ifStmt(st, ctx, m[1]);
    m = /^(\w+)\s*<-\s*function\((.*?)\)\s*(.*)$/.exec(c);
    if (m) { if (st.body) return func(st, ctx, m[1], m[2]); const f = toFormula(m[3], L); if (f) { ctx.funcs.add(m[1]); return { sentence: `Define ${m[1]}(${m[2].replace(/\s/g, "")}) = ${f}` }; } }
    c = c.replace(/^(\w+)\s*<-\s*/, "$1 = ");
  }
  if (L === "powershell") {
    { const r = psListIdiom(c, ctx) ?? psSystem(c); if (r) return r; }
    if (/^(\$ErrorActionPreference|\$ProgressPreference|Set-StrictMode|param\s*\(|#Requires)/i.test(c)) return { skip: true, note: "PowerShell setting." };
    m = /Where-Object\s*\{\s*(?:\[double\]|\[int\])?\s*\$_\.(\w+)\s+-(gt|lt|ge|le|eq|ne|like|match)\s+(.+?)\s*\}/i.exec(c);
    if (m) { const op = ({ gt: ">", lt: "<", ge: ">=", le: "<=", eq: "is", ne: "is not", like: "contains", match: "contains" } as Record<string, string>)[m[2].toLowerCase()]; return { sentence: `Keep rows where ${m[1]} ${op} ${(strArg(m[3]) ?? m[3]).replace(/\*/g, "")}` }; }
    m = /Sort-Object\s+(?:-Property\s+)?(?:\{\s*(?:\[double\])?\$_\.)?(\w+)\}?(\s+-Descending)?/i.exec(c); if (m) return { sentence: `Sort by ${m[1]}${m[2] ? " descending" : ""}` };
    m = /Measure-Object\s+(?:-Property\s+)?(\w+)\s+-(Average|Sum|Maximum|Minimum)/i.exec(c); if (m) return { sentence: `Calculate the ${({ average: "mean", sum: "sum", maximum: "maximum", minimum: "minimum" } as Record<string, string>)[m[2].toLowerCase()]} of ${m[1]}` };
    m = /Group-Object\s+(?:-Property\s+)?(\w+)/i.exec(c); if (m) return { sentence: `Count rows by ${m[1]}` };
    m = /Export-Csv\s+(?:-Path\s+)?(["'])([^"']+)\1/i.exec(c); if (m) return { sentence: `Save the result to ${q(m[2])}` };
    m = /Select-Object\s+-First\s+(\d+)/i.exec(c); if (m && /Format-Table|^\$\w+\s*\|/i.test(c)) return { sentence: `Show the first ${m[1]} rows` };
    m = /^(?:Copy-Item)\s+(?:-Path\s+)?(["']?)([^"'\s]+)\1\s+(?:-Destination\s+)?(["']?)([^"'\s]+)\3/i.exec(c); if (m) return { sentence: `Copy ${q(m[2])} to ${q(m[4])}` };
    m = /^(?:Move-Item)\s+(?:-Path\s+)?(["']?)([^"'\s]+)\1\s+(?:-Destination\s+)?(["']?)([^"'\s]+)\3/i.exec(c); if (m) return { sentence: `Move ${q(m[2])} to ${q(m[4])}` };
    m = /^(?:Remove-Item)\s+(?:-Path\s+)?(["']?)([^"'\s]+)\1/i.exec(c); if (m) return { sentence: `Delete ${q(m[2])}` };
    m = /^New-Item\s+.*-ItemType\s+Directory\s+.*-Path\s+(["']?)([^"'\s]+)\1|^New-Item\s+-Path\s+(["']?)([^"'\s]+)\3\s+-ItemType\s+Directory/i.exec(c); if (m) return { sentence: `Create a folder ${q(m[2] || m[4])}` };
    m = /^(?:mkdir|md)\s+(["']?)([^"'\s]+)\1$/i.exec(c); if (m) return { sentence: `Create a folder ${q(m[2])}` };
    m = /^Compress-Archive\s+-Path\s+(["']?)([^"'\s]+)\1\s+-DestinationPath\s+(["']?)([^"'\s]+)\3/i.exec(c); if (m) return { sentence: `Zip ${q(m[2])} into ${q(m[4])}` };
    m = /^Expand-Archive\s+(?:-Path\s+)?(["']?)([^"'\s]+)\1\s+-DestinationPath\s+(["']?)([^"'\s]+)\3/i.exec(c); if (m) return { sentence: `Unzip ${q(m[2])} into ${q(m[4])}` };
    m = /^Get-FileHash\s+(?:-Path\s+)?(["']?)([^"'\s]+)\1(?:.*-Algorithm\s+(\w+))?/i.exec(c); if (m) return { sentence: `${(m[3] || "sha256").toLowerCase()} checksum of ${q(m[2])}` };
    m = /^Get-ChildItem\s+.*-Filter\s+(["']?)\*\.(\w+)\1/i.exec(c); if (m) return { sentence: `List all ${m[2]} files${/-Recurse/i.test(c) ? " in subfolders" : ""}` };
    m = /^Test-Connection\s+(?:-ComputerName\s+)?(\S+)/i.exec(c); if (m) return { sentence: `Ping ${m[1].replace(/["']/g, "")}` };
    m = /^Start-Sleep\s+(?:-Seconds\s+)?(\d+(?:\.\d+)?)/i.exec(c); if (m) return { sentence: `Wait ${m[1]} seconds` };
    m = /^Get-Process\b/i.exec(c); if (m) return { sentence: "Show the running processes by memory" };
    m = /^Invoke-WebRequest\s+(?:-Uri\s+)?(["']?)(\S+?)\1\s+-OutFile\s+(["']?)([^"'\s]+)\3/i.exec(c); if (m) return { sentence: `Download ${q(m[2])} to ${q(m[4])}` };
    m = /^Get-Content\s+(?:-Path\s+)?(["']?)([^"'\s]+)\1\s+-TotalCount\s+(\d+)/i.exec(c); if (m) return { sentence: `First ${m[3]} lines of ${q(m[2])}` };
    m = /^Get-Content\s+(?:-Path\s+)?(["']?)([^"'\s]+)\1\s+-Tail\s+(\d+)/i.exec(c); if (m) return { sentence: `Last ${m[3]} lines of ${q(m[2])}` };
    m = /^(?:Write-Output|Write-Host|echo)\s+(["'])(.*)\1$/i.exec(c); if (m) return { sentence: `Print ${q(m[2])}` };
    m = /^(?:Write-Output|Write-Host)\s+\$(\w+)$/i.exec(c); if (m) return { sentence: `Print ${m[1]}` };
    m = /^&\s*(["'])?([\w.\\/:-]+)\1?\s*(.*)$/.exec(c); if (m) return { sentence: `Run ${q((m[2] + " " + m[3]).trim())}` };
    m = /^foreach\s*\(\s*\$(\w+)\s+in\s+(\d+)\.\.(\d+)\s*\)$/i.exec(c); if (m && st.body) return loop(st, ctx, m[1], { from: m[2], to: m[3] });
    m = /^foreach\s*\(\s*\$(\w+)\s+in\s+\$(\w+)\s*\)$/i.exec(c); if (m && st.body && ctx.lists.has(m[2])) return loopOver(st, ctx, m[1], m[2]);
    m = /^for\s*\(\s*\$(\w+)\s*=\s*(.+?);\s*\$\1\s*-(le|lt)\s*(.+?);\s*\$\1(?:\+\+|\s*\+=\s*(.+?))\s*\)$/i.exec(c);
    if (m && st.body) return loop(st, ctx, m[1], { from: m[2], to: m[3].toLowerCase() === "lt" ? `${m[4]} - 1` : m[4], step: m[5] });
    m = /^while\s*\((.+)\)$/i.exec(c); if (m && st.body) return whileLoop(st, ctx, m[1]);
    m = /^if\s*\((.+)\)$/i.exec(c); if (m && st.body) return ifStmt(st, ctx, m[1]);
    m = /^function\s+([\w-]+)\s*\((.*?)\)$/i.exec(c); if (m && st.body) return func(st, ctx, m[1], m[2].replace(/\$/g, ""));
    m = /^\$(\w+)\s*=\s*@\((.*)\)$/.exec(c); if (m && /^[\d.\s,-]+$/.test(m[2])) { ctx.lists.add(m[1]); return { sentence: `Let ${m[1]} be ${m[2].split(",").map((x) => x.trim()).join(", ")}` }; }
    m = /^\$(\w+)\s*=\s*(\d+)\.\.(\d+)$/.exec(c); if (m) { ctx.lists.add(m[1]); return { sentence: `Let ${m[1]} be the numbers from ${m[2]} to ${m[3]}` }; }
    c = c.replace(/^\$(\w+)/, "$1");
  }
  if (L === "cpp") {
    if (!/^#/.test(c)) c = c.replace(/\bstd::/g, "").replace(/\bendl\b/g, "std::endl").replace(/^cout\b/, "std::cout");
    { const r = cppIdiom(c, ctx); if (r) return r; }
    if (/^#include|^using\s+namespace|^#define|^#ifndef|^#endif|^return\s+0$/.test(c)) return { skip: true, note: c.startsWith("#include") ? `Uses ${c.replace(/#include\s*/, "")}.` : "Setup line." };
    m = /^int\s+main\s*\(.*\)$/.exec(c); if (m && st.body) return { skip: true, note: "The program starts here.", ...{} };
    m = /^std::cout\s*<<\s*"([^"]*)"\s*(?:<<\s*(?:std::endl|"\\n"))?$/.exec(c); if (m) return { sentence: `Print ${q(m[1].replace(/\\n$/, ""))}` };
    m = /^std::cout\s*<<\s*(\w+)\s*(?:<<\s*(?:std::endl|"\\n"))?$/.exec(c); if (m) return { sentence: `Print ${m[1]}` };
    m = /^std::cout\s*<<\s*(.+?)\s*(?:<<\s*(?:std::endl|"\\n"))?$/.exec(c); if (m && toFormula(m[1], L)) return { sentence: `Calculate ${toFormula(m[1], L)}` };
    m = /^for\s*\(\s*(?:int|double|long|auto|size_t)?\s*(\w+)\s*=\s*(.+?);\s*\1\s*(<=|<)\s*(.+?);\s*(?:\+\+\1|\1\+\+|\1\s*\+=\s*(.+?))\s*\)$/.exec(c);
    if (m && st.body) return loop(st, ctx, m[1], { from: m[2], to: m[3] === "<" ? `${m[4]} - 1` : m[4], step: m[5] });
    m = /^for\s*\(\s*(?:const\s+)?(?:auto|double|int)&?\s+(\w+)\s*:\s*(\w+)\s*\)$/.exec(c); if (m && st.body && ctx.lists.has(m[2])) return loopOver(st, ctx, m[1], m[2]);
    m = /^while\s*\((.+)\)$/.exec(c); if (m && st.body) return whileLoop(st, ctx, m[1]);
    m = /^if\s*\((.+)\)$/.exec(c); if (m && st.body) return ifStmt(st, ctx, m[1]);
    m = /^(?:static\s+)?(?:double|int|float|long|auto)\s+(\w+)\s*\((.*?)\)$/.exec(c); if (m && st.body) return func(st, ctx, m[1], m[2].replace(/\b(const\s+)?(double|int|float|long|auto)\s*&?\s*/g, ""));
    m = /^(?:std::)?vector<\w+>\s+(\w+)\s*(?:=\s*)?\{([^}]*)\}$/.exec(c); if (m) { ctx.lists.add(m[1]); return { sentence: `Let ${m[1]} be ${m[2].split(",").map((x) => x.trim()).join(", ")}` }; }
    c = c.replace(/^(?:const\s+)?(?:double|int|float|long|auto)\s+/, "");
  }
  // ----- language-neutral after the rewrites above: assignments and updates
  m = /^(\w+)\s*([+\-*/])=\s*(.+)$/.exec(c);
  if (m) { const f = toFormula(m[3], L); if (f) return { sentence: m[2] === "+" ? `Add ${f} to ${m[1]}` : m[2] === "-" ? `Subtract ${f} from ${m[1]}` : m[2] === "*" ? `Multiply ${m[1]} by ${f}` : `Divide ${m[1]} by ${f}` }; }
  m = /^(\w+)\s*(\+\+|--)$/.exec(c); if (m) return { sentence: m[2] === "++" ? `Add 1 to ${m[1]}` : `Subtract 1 from ${m[1]}` };
  m = /^(\w+)\s*=\s*(?:\[|c\(|@\()([\d.,\s-]+)[\])]$/.exec(c); if (m) { ctx.lists.add(m[1]); return { sentence: `Let ${m[1]} be ${m[2].split(",").map((x) => x.trim()).filter(Boolean).join(", ")}` }; }
  m = /^(\w+)\s*=\s*(?:list\()?range\((.+)\)\)?$/.exec(c); if (m) { const r = rangeArgs(m[2], L); ctx.lists.add(m[1]); return { sentence: `Let ${m[1]} be the numbers from ${r.from} to ${r.to}${r.step ? ` in steps of ${r.step}` : ""}` }; }
  m = /^(\w+)\s*=\s*(-?\d+)\s*:\s*(-?\d+)$/.exec(c); if (m && L === "r") { ctx.lists.add(m[1]); return { sentence: `Let ${m[1]} be the numbers from ${m[2]} to ${m[3]}` }; }
  m = /^(\w+)\s*=\s*\1\s*([+\-*])\s*(.+)$/.exec(c);
  if (m && toFormula(m[3], L) && !/[+\-]/.test(m[2] === "*" ? m[3] : "")) { const f = toFormula(m[3], L)!; return { sentence: m[2] === "+" ? `Add ${f} to ${m[1]}` : m[2] === "-" ? `Subtract ${f} from ${m[1]}` : `Multiply ${m[1]} by ${f}` }; }
  m = /^(\w+)\s*=\s*(.+)$/.exec(c);
  if (m && !/[=<>!]=/.test(m[2])) { const f = toFormula(m[2], L); if (f) return { sentence: `Let ${m[1]} be ${f}` }; }
  return { note: describe(c, L) };
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// a plain description for code that has no sentence
function describe(c: string, L: SrcLang): string {
  let m = /^(?:\$)?(\w+)\s*(?:=|<-)\s*([\w.:$\[\]-]+)\(/.exec(c);
  if (m) return `Sets ${m[1]} to the result of ${m[2]}(…).`;
  m = /^(?:\$)?(\w+)\s*(?:=|<-)\s*(.+)$/.exec(c);
  if (m) return `Sets ${m[1]} to ${m[2].length > 60 ? m[2].slice(0, 57) + "…" : m[2]}.`;
  m = /^([\w.:$-]+)\(/.exec(c); if (m) return `Calls ${m[1]}(…).`;
  m = /^(class|struct)\s+(\w+)/.exec(c); if (m) return `Defines the ${m[1]} ${m[2]}.`;
  if (/^(return)\b/.test(c)) return `Returns ${c.replace(/^return\s*/, "") || "from the function"}.`;
  if (L === "powershell") { m = /^([A-Z][a-z]+-[A-Za-z]+)/.exec(c); if (m) return `Runs the ${m[1]} command.`; }
  return "Code with no plain-English sentence yet.";
}

// ---------------------------------------------------------------- blocks
function rangeArgs(a: string, L: SrcLang): { from: string; to: string; step?: string } {
  const p = splitArgs(a).map((x) => toFormula(x, L) ?? x);
  if (p.length === 1) return { from: "0", to: dec(p[0]) };
  return { from: p[0], to: dec(p[1]), step: p[2] };
}
const dec = (x: string) => (/^-?\d+$/.test(x) ? String(+x - 1) : /^(.+) \+ 1$/.test(x) ? x.replace(/ \+ 1$/, "") : `${x} - 1`);

function bodySentence(body: Stmt[] | undefined, ctx: Ctx): string | null {
  if (!body || !body.length) return null;
  const parts: string[] = [];
  for (const b of body) {
    if (b.body) return null;                         // nested blocks: written as notes instead
    const r = stmt(b, ctx); if (r.skip) continue;
    if (!r.sentence) return null;
    parts.push(r.sentence[0].toLowerCase() + r.sentence.slice(1));
  }
  return parts.length ? parts.join("; ") : null;
}
function loop(st: Stmt, ctx: Ctx, v: string, r: { from: string; to: string; step?: string }): R {
  const from = toFormula(r.from, ctx.lang) ?? r.from, to = toFormula(r.to, ctx.lang) ?? r.to;
  const b = bodySentence(st.body, ctx); if (!b) return { note: `A loop over ${v} from ${from} to ${to}.` };
  return { sentence: `For ${v} from ${from} to ${to}${r.step ? ` in steps of ${toFormula(r.step, ctx.lang) ?? r.step}` : ""}, ${b}` };
}
function loopOver(st: Stmt, ctx: Ctx, v: string, list: string): R { const b = bodySentence(st.body, ctx); return b ? { sentence: `For each ${v} in ${list}, ${b}` } : { note: `A loop over each ${v} in ${list}.` }; }
function whileLoop(st: Stmt, ctx: Ctx, c: string): R { const k = cond(c, ctx.lang), b = bodySentence(st.body, ctx); return k && b ? { sentence: `While ${k}, ${b}` } : { note: `Repeats while ${c}.` }; }
function ifStmt(st: Stmt, ctx: Ctx, c: string): R {
  const k = cond(c, ctx.lang), b = bodySentence(st.body, ctx);
  const e = st.orelse ? bodySentence(st.orelse, ctx) : null;
  if (k && b && (!st.orelse || e)) return { sentence: `If ${k}, ${b}${e ? ` otherwise ${e}` : ""}` };
  return { note: `Checks whether ${c}.` };
}
function func(st: Stmt, ctx: Ctx, name: string, params: string): R {
  const body = (st.body || []).filter((b) => !/^(#|\/\/)/.test(b.code));
  const ret = body.length === 1 ? /^return\s*\(?(.+?)\)?;?$/.exec(body[0].code) : null;
  const f = ret ? toFormula(ret[1], ctx.lang) : null;
  if (f) { ctx.funcs.add(name); return { sentence: `Define ${name}(${params.split(",").map((x) => x.trim().replace(/=.*$/, "")).join(", ")}) = ${f}` }; }
  return { note: `Defines the function ${name}(${params}).` };
}

// ---------------------------------------------------------------- public
export function codeToSteps(code: string, lang: SrcLang): Line[] {
  if (lang === "r") code = code.replace(/(%>%|\|>)[ \t]*\r?\n\s*/g, "$1 ");
  const tree = lang === "python" ? pyTree(code) : braceTree(code, lang);
  const ctx: Ctx = { lang, table: null, lists: new Set(), funcs: new Set() };
  knownFuncs = ctx.funcs;
  const out: Line[] = [];
  const walk = (list: Stmt[], depth: number) => {
    for (const st of list) {
      const r = stmt(st, ctx);
      const first = st.code.split("\n")[0];
      if (r.sentence) for (const one of r.sentence.split("\n")) out.push({ sentence: one, code: first, depth });
      else {
        out.push({ note: r.note, code: first, depth });
        // look inside blocks whose header had no sentence (functions, main, loops with complex bodies)
        if (st.body && !r.sentence) walk(st.body, depth + 1);
        if (st.orelse && !r.sentence) walk(st.orelse, depth + 1);
      }
    }
  };
  walk(tree, 0);
  return out;
}

/** A .steps text: sentences as lines, everything else as "#" notes with the original code. */
export function explain(code: string, lang: SrcLang): { text: string; sentences: number; statements: number } {
  const lines = codeToSteps(code, lang);
  const text = [`# Plain-English reading of this ${({ python: "Python", r: "R", powershell: "PowerShell", cpp: "C++" } as Record<string, string>)[lang]} code, made by BioPad.`, "# Lines without # are sentences BioPad can turn back into code (in any language).", ""];
  for (const l of lines) {
    const pad = "  ".repeat(l.depth);
    if (l.sentence) text.push(pad + l.sentence);
    else if (l.note && /^(#|\/\/)/.test(l.code)) text.push(`${pad}# ${l.note}`);
    else if (l.note) text.push(`${pad}# ${l.note}   (${l.code.length > 70 ? l.code.slice(0, 67) + "…" : l.code})`);
  }
  const s = lines.filter((l) => l.sentence).length;
  return { text: text.join("\n") + "\n", sentences: s, statements: lines.filter((l) => l.sentence || !/^(Uses |Plot|PowerShell setting|Setup line|The program starts)/.test(l.note || "")).length };
}

/** Steps text for translating: sentences, and "Note:" lines that keep the code that couldn't be translated. */
export function stepsForTranslation(code: string, lang: SrcLang): { steps: string; translated: number; kept: number } {
  const lines = codeToSteps(code, lang);
  const steps: string[] = []; let translated = 0, kept = 0;
  for (const l of lines) {
    if (l.sentence) { steps.push(l.sentence); translated++; }
    else if (l.note && /^(Uses |Plot\/display|Plot device|PowerShell setting|Setup line|The program starts|Saves the plot|Prints the model|Saves the plot)/.test(l.note)) continue;
    else if (l.note && l.code.startsWith("#") || l.code.startsWith("//")) steps.push(`Note: ${l.code.replace(/^(#+|\/\/+)\s*/, "")}`);
    else { steps.push(`Note: not translated: ${l.code}`); kept++; }
  }
  return { steps: steps.join("\n") + "\n", translated, kept };
}
void vars; export type { Expr };
