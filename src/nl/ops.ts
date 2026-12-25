// Sentence -> Op. Language-neutral steps that the Python / R / C++ writers turn into code.
import { Expr, parseExpr, tryParse as tryParse0, wordsToMath, substitute } from "./expr";
import { matchDict, BY_ID } from "./dict";
import type { SlotVal } from "./dict/core";

// English words that must never end up as variable names in a formula
const NOT_VARS = new Set(["where", "when", "is", "are", "the", "of", "and", "or", "for", "with", "by", "be", "to", "it", "then", "that", "this", "if", "as", "at", "in", "on", "from", "into", "column", "file", "data", "numbers", "times", "even", "odd"]);
function tryParse(src: string, funcs?: Set<string>): Expr | null {
  // "x^2 + 1 where x is 3" / "... when x = 3"
  const w = /^(.+?)\s+(?:where|when|with|for|if)\s+([A-Za-z_]\w*)\s*(?:is|=|equals|is equal to)\s*(.+)$/i.exec(src.trim());
  if (w) { const body = tryParse(w[1], funcs), val = tryParse(w[3], funcs); if (body && val) return substitute(body, { [w[2]]: val }); }
  const e = tryParse0(src, funcs); if (!e) return null;
  const bad = (x: Expr): boolean => x.k === "var" ? NOT_VARS.has(x.n.toLowerCase()) : x.k === "bin" ? bad(x.a) || bad(x.b) : x.k === "neg" ? bad(x.a) : x.k === "call" ? x.args.some(bad) : false;
  return bad(e) ? null : e;
}

export type Target = "python" | "r" | "cpp" | "ps";
export type PathSpec = { kind: "home" | "downloads" | "desktop" | "documents" | "cwd" | "abs"; value?: string };
export type Cond =
  | { k: "cmp"; col: string; op: ">" | "<" | ">=" | "<=" | "==" | "!="; num?: number; str?: string; field?: "len" | "gc" | "id" | "col" }
  | { k: "text"; col: string; how: "contains" | "starts" | "ends"; str: string; field?: "seq" | "id" | "col" }
  | { k: "empty"; col: string; not: boolean };
export type ECond = { a: Expr; op: ">" | "<" | ">=" | "<=" | "==" | "!="; b: Expr };

export type Op =
  | { t: "lang"; lang: Target }
  | { t: "note"; text: string }
  | { t: "print"; text: string }
  | { t: "argv" }
  | { t: "ask"; name: string; num: boolean; prompt: string }
  | { t: "folder"; path: PathSpec }
  | { t: "list"; glob: string; rec: boolean; folder?: PathSpec }
  | { t: "read"; file?: string; ftype: string; glob: string; all: boolean; pandas: boolean; folder?: PathSpec }
  | { t: "example"; name: "iris" | "mtcars" | "demo" }
  | { t: "showcols" } | { t: "show"; n: number | null; last: boolean; summary: boolean } | { t: "count" } | { t: "countby"; col: string }
  | { t: "filter"; neg: boolean; cond: Cond } | { t: "filterlines"; neg: boolean; text: string }
  | { t: "sort"; col?: string; key?: "len" | "gc" | "id"; desc: boolean }
  | { t: "unique"; col: string }
  | { t: "stat"; fn: "mean" | "sum" | "max" | "min" | "median" | "sd" | "var"; col?: string; field?: "len" | "gc"; v?: string }
  | { t: "describe" }
  | { t: "getcol"; col: string; name: string }
  | { t: "gc" } | { t: "revcomp" } | { t: "translate" }
  | { t: "plot"; kind: "hist" | "scatter" | "bar" | "line" | "box"; col?: string; x?: string; y?: string; out?: string; fx?: Expr; from?: number; to?: number }
  | { t: "save"; file: string; counts: boolean }
  // math
  | { t: "assign"; name: string; expr: Expr }
  | { t: "vector"; name: string; values?: number[]; range?: [Expr, Expr, Expr | null] }
  | { t: "matrix"; name: string; rows: number[][] }
  | { t: "update"; name: string; op: "+" | "-" | "*" | "/" | "^"; expr: Expr }
  | { t: "calc"; expr: Expr; text: string }
  | { t: "printvar"; name: string }
  | { t: "printexpr"; expr: Expr; text: string }
  | { t: "loop"; v: string; from: Expr; to: Expr; step: Expr | null; overVec?: string; body: Op[] }
  | { t: "repeat"; n: Expr; body: Op[] }
  | { t: "while"; cond: ECond; body: Op[] }
  | { t: "if"; cond: ECond; then: Op[]; else?: Op[] }
  | { t: "sumrange"; fn: "sum" | "product"; expr: Expr; v: string; from: Expr; to: Expr; text: string }
  | { t: "func"; name: string; params: string[]; body: Expr }
  | { t: "deriv"; expr: Expr; v: string; order: number; at?: Expr; text: string }
  | { t: "integral"; expr: Expr; v: string; from?: Expr; to?: Expr; text: string }
  | { t: "solve"; lhs: Expr; rhs: Expr; v: string; text: string }
  | { t: "limit"; expr: Expr; v: string; to: Expr; text: string }
  | { t: "algebra"; fn: "simplify" | "expand" | "factor"; expr: Expr; text: string }
  | { t: "matop"; op: "inverse" | "det" | "transpose" | "eigen" | "mul" | "solve" | "rank"; a: string; b?: string }
  | { t: "primes"; upto: number } | { t: "fib"; n: number } | { t: "isprime"; n: Expr }
  | { t: "random"; name: string; n: number; dist: "normal" | "uniform" | "int"; p1: number; p2: number }
  | { t: "seed"; n: number }
  | { t: "round"; name: string; digits: number }
  // statistics
  | { t: "corr"; method: "pearson" | "spearman" | "kendall"; x: string; y: string }
  | { t: "regress"; kind: "linear" | "logistic" | "poly"; y: string; xs: string[]; degree?: number; guessed?: boolean }
  | { t: "ttest"; a: string; b?: string; group?: string; paired: boolean; mu?: number }
  | { t: "wilcox"; a: string; b?: string; group?: string; paired: boolean }
  | { t: "anova"; y: string; group: string }
  | { t: "chisq"; a: string; b: string }
  | { t: "normal"; col: string }
  // a sentence from the dictionary (dict/*.ts)
  | { t: "dict"; id: string; slots: Record<string, SlotVal>; out: string };

export interface PCtx {
  scalars: Set<string>; vectors: Set<string>; matrices: Set<string>; funcs: Map<string, { params: string[]; body: Expr }>;
  data: "none" | "rows" | "seqs" | "lines" | "json" | "files" | "tables"; hasFolder: boolean; argv: boolean; counts: boolean;
}
export const newPCtx = (): PCtx => ({ scalars: new Set(), vectors: new Set(), matrices: new Set(), funcs: new Map(), data: "none", hasFolder: false, argv: false, counts: false });

export type ParseResult = { op: Op } | { err: string; hint?: "need-data" | "need-seqs" | "unclear" | "expr" };

// ---------------------------------------------------------------- helpers
const NUMW: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, fifty: 50, hundred: 100, thousand: 1000 };
export function num(s: string): number | null {
  const m = /(-?\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/i.exec(s);
  if (m) { let n = +m[1]; const u = (m[2] || "").toLowerCase(); if (u === "k" || u === "thousand") n *= 1e3; if (u === "m" || u === "million") n *= 1e6; return n; }
  const w = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|twenty|fifty|hundred|thousand)\b/i.exec(s); return w ? NUMW[w[1].toLowerCase()] : null;
}
export const quoted = (s: string): string | null => { const m = /"([^"]*)"|'([^']*)'|`([^`]*)`/.exec(s); return m ? (m[1] ?? m[2] ?? m[3]) : null; };
function pathIn(s: string): string | null { const q = quoted(s); if (q && /[\\/]|^[A-Za-z]:|^~/.test(q)) return q; const m = /([A-Za-z]:\\[^\s"']*|~?\/[^\s"']+)/.exec(s); return m ? m[1].replace(/[.,;]$/, "") : null; }
export function fileNameIn(s: string): string | null {
  const q = quoted(s); if (q && /\.\w{1,6}$/.test(q)) return q;
  const m = /\b([\w\-]+\.(csv|tsv|txt|tab|fa|fasta|fna|faa|fq|fastq|vcf|json|gz|bed|gff3?|gtf|sam|xlsx|sav|png|pdf|svg|rds))\b/i.exec(s); return m ? m[1] : null;
}
function folderIn(s: string): PathSpec | null {
  const p = pathIn(s); if (p && !/\.\w{1,6}$/.test(p)) return { kind: "abs", value: p };
  if (/\bdownloads?\b/i.test(s)) return { kind: "downloads" }; if (/\bdesktop\b/i.test(s)) return { kind: "desktop" };
  if (/\bdocuments\b/i.test(s)) return { kind: "documents" }; if (/\bhome (folder|directory)\b/i.test(s)) return { kind: "home" };
  return null;
}
const FT: [RegExp, string, string][] = [[/\b(csv)\b/i, "csv", "*.csv"], [/\b(tsv|tab[- ]separated)\b/i, "tsv", "*.tsv"], [/\b(fasta|fna|faa)\b/i, "fasta", "*.fa*"],
  [/\b(fastq|reads? file)\b/i, "fastq", "*.f*q*"], [/\b(vcf|variant file)\b/i, "vcf", "*.vcf*"], [/\b(json)\b/i, "json", "*.json"], [/\b(text|txt)\b/i, "text", "*.txt"], [/\b(excel|xlsx)\b/i, "excel", "*.xlsx"], [/\b(sav|\.sav)\b/i, "sav", "*.sav"], [/\b(bed)\b/i, "bed", "*.bed"], [/\b(gff3?|gtf|annotation file)\b/i, "gff", "*.g[tf]f*"], [/\b(sam|alignment file)\b/i, "sam", "*.sam"]];
export function typeFromName(n: string): string {
  const x = n.toLowerCase().replace(/\.gz$/, "");
  return /\.csv$/.test(x) ? "csv" : /\.(tsv|tab)$/.test(x) ? "tsv" : /\.(fa|fasta|fna|faa|ffn)$/.test(x) ? "fasta" : /\.(fq|fastq)$/.test(x) ? "fastq" : /\.vcf$/.test(x) ? "vcf" : /\.json$/.test(x) ? "json" : /\.xlsx$/.test(x) ? "excel" : /\.sav$/.test(x) ? "sav" : /\.bed$/.test(x) ? "bed" : /\.(gff3?|gtf)$/.test(x) ? "gff" : /\.sam$/.test(x) ? "sam" : "text";
}
const STOPCOL = /^(the|a|an|each|every|all|it|them|column|columns|rows?|values?|data|dataset|and|with|of|on|by|in|to|between|for)$/i;
export function colAfter(s: string, after: RegExp): string | null {
  const q = quoted(s); if (q && !/[\\/.]/.test(q)) return q;
  const m = after.exec(s); if (!m) return null;
  const rest = s.slice(m.index + m[0].length).trim();
  const w = /^(?:the\s+)?(?:column\s+)?([A-Za-z_][\w.\-]*)(?:\s+(\S+))?/.exec(rest);
  if (!w) return null;
  if (/^(a|an)$/i.test(w[1])) { if (!w[2] || /^(desc|descending|asc|ascending|and|by|on|in|with|is|are|>|<|=)/i.test(w[2])) return w[1]; const n = /^(?:a|an)\s+([A-Za-z_][\w.\-]*)/i.exec(rest); return n && !STOPCOL.test(n[1]) ? n[1] : null; }
  return !STOPCOL.test(w[1]) ? w[1] : null;
}
// "b and c", "b, c and d", "b c", "columns b and c"
export function colList(s: string): string[] {
  const t = s.replace(/^(the\s+)?(columns?|variables?|predictors?)\s+/i, "").replace(/["'`]/g, "");
  const noArticles = t.replace(/\b(an?)\s+(?!(?:and|or|on|by|vs|versus|against|with)\b)(?=[A-Za-z_])/gi, "");
  return noArticles.split(/\s*,\s*|\s+and\s+|\s*\+\s*|\s+/).map((x) => x.trim()).filter((x) => x && (/^(a|an)$/i.test(x) || (!STOPCOL.test(x) && /^[A-Za-z_][\w.\-]*$/.test(x))));
}
const ident = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "_$1") || "value";

function ecomp(s: string, funcs: Set<string>): ECond | null {
  const even = /^(.+?)\s+is\s+(even|odd)$/i.exec(s.trim());
  if (even) { const a = tryParse(even[1], funcs); if (a) return { a: { k: "bin", op: "%", a, b: { k: "num", v: 2 } }, op: "==", b: { k: "num", v: even[2].toLowerCase() === "even" ? 0 : 1 } }; }
  const ops: [RegExp, ECond["op"]][] = [[/\s*(>=|is at least|is greater than or equal to)\s*/i, ">="], [/\s*(<=|is at most|is less than or equal to)\s*/i, "<="],
    [/\s*(>|is greater than|is more than|is bigger than|is above|exceeds)\s*/i, ">"], [/\s*(<|is less than|is smaller than|is below|is under)\s*/i, "<"],
    [/\s*(!=|is not equal to|is not|isn't)\s*/i, "!="], [/\s*(==|=|is equal to|equals|is)\s*/i, "=="]];
  for (const [re, op] of ops) {
    const m = re.exec(s); if (!m) continue;
    const a = tryParse(s.slice(0, m.index), funcs), b = tryParse(s.slice(m.index + m[0].length), funcs);
    if (a && b) return { a, op, b };
  }
  return null;
}

// data-filter condition
function dataCond(s: string, ctx: PCtx): Cond | null {
  const t = s.replace(/^.*?\b(where|with|whose|if|that have|having)\b\s*/i, "");
  const seqs = ctx.data === "seqs";
  const lg = /\b(longer|shorter)\s+than\s+(\d[\d.,]*)/i.exec(s);
  if (lg && seqs) return { k: "cmp", col: "length", op: lg[1].toLowerCase() === "longer" ? ">" : "<", num: +lg[2].replace(/,/g, ""), field: "len" };
  const ct = /^(?:the\s+)?(?:column\s+)?([\w.\-]+|"[^"]+")\s+(contains|includes|starts with|ends with)\s+(.+)$/i.exec(t);
  if (ct) {
    const col = ct[1].replace(/"/g, ""), how = /start/i.test(ct[2]) ? "starts" : /end/i.test(ct[2]) ? "ends" : "contains";
    return { k: "text", col, how, str: (quoted(ct[3]) ?? ct[3]).trim(), field: seqs ? (/^(seq|sequence)$/i.test(col) ? "seq" : /^(id|name)$/i.test(col) ? "id" : "col") : "col" };
  }
  const em = /^(?:the\s+)?(?:column\s+)?([\w.\-]+)\s+is\s+(empty|missing|blank|na|not empty|not missing)\b/i.exec(t);
  if (em) return { k: "empty", col: em[1], not: /not/i.test(em[2]) };
  type CO = ">" | "<" | ">=" | "<=" | "==" | "!=";
  const ops: [RegExp, "cmp", CO][] = [
    [/\s*(>=|at least|no less than)\s*/i, "cmp", ">="], [/\s*(<=|at most|no more than)\s*/i, "cmp", "<="], [/\s*(>|greater than|more than|above|over|bigger than|higher than)\s*/i, "cmp", ">"],
    [/\s*(<|less than|smaller than|below|under|lower than|fewer than)\s*/i, "cmp", "<"], [/\s*(!=|is not|isn't|not equal to|does not equal)\s*/i, "cmp", "!="], [/\s*(==|=|equals|is equal to|is)\s*/i, "cmp", "=="]];
  for (const [re, , op] of ops) {
    const m = new RegExp(`^(?:the\\s+)?(?:column\\s+)?("[^"]+"|[\\w.\\-]+(?:\\s+content)?)${re.source}(.+)$`, "i").exec(t);
    if (!m) continue;
    const col = m[1].replace(/"/g, "").replace(/\s+content$/i, ""); const raw = m[m.length - 1].trim().replace(/[.]$/, "");
    const val = quoted(raw) ?? raw; const n = num(val);
    const isNum = n !== null && /^-?[\d.,]+\s*(k|m|million|thousand)?$/i.test(val.replace(/,/g, ""));
    const field = seqs ? (/^gc$/i.test(col) ? "gc" : /^(length|len|size)$/i.test(col) ? "len" : /^(id|name)$/i.test(col) ? "id" : "col") : "col";
    return isNum ? { k: "cmp", col, op, num: n!, field } : { k: "cmp", col, op, str: val, field };
  }
  return null;
}

// "x^2 + 3x with respect to x" -> [expr, var]
function exprWrt(s: string, ctx: PCtx): [Expr, string] | null {
  let t = s.trim().replace(/[.?]$/, ""); let v: string | null = null;
  const w = /\s+(with respect to|wrt|w\.r\.t\.?|in terms of|for|d)\s+([A-Za-z]\w*)\s*$/i.exec(t);
  if (w) { v = w[2]; t = t.slice(0, w.index); }
  t = t.replace(/^(of|the function|the expression|function|expression)\s+/i, "").replace(/^the\s+/i, "");
  const fname = /^([A-Za-z]\w*)$/.exec(t.trim());
  let e: Expr | null;
  if (fname && ctx.funcs.has(fname[1])) { const f = ctx.funcs.get(fname[1])!; e = { k: "call", f: fname[1], args: f.params.map((p) => ({ k: "var", n: p })) }; v ||= f.params[0]; }
  else e = tryParse(t, new Set(ctx.funcs.keys()));
  if (!e) return null;
  if (!v) { const vs = [...varsOf(e)].filter((x) => !ctx.scalars.has(x)); v = vs.includes("x") ? "x" : vs[0] || "x"; }
  return [e, v];
}
function varsOf(e: Expr, out = new Set<string>()): Set<string> {
  if (e.k === "var") { if (e.n !== "pi" && e.n !== "e") out.add(e.n); } else if (e.k === "bin") { varsOf(e.a, out); varsOf(e.b, out); } else if (e.k === "neg") varsOf(e.a, out); else if (e.k === "call") e.args.forEach((a) => varsOf(a, out));
  return out;
}

// ---------------------------------------------------------------- language selection
export function langStatement(s: string): Target | null {
  const m = /^(?:please\s+)?(?:do|write|make|generate|use|switch to|code|convert|translate|output|give me|run)?\s*(?:it|this|everything|the code|all of this|this code)?\s*(?:in|to|with|using|as)?\s*(python|py|r|r language|rstats|c\+\+|cpp|cplusplus|powershell|power shell|pwsh|ps)\s*(?:code|language|script)?(?:\s+(?:please|instead))?$/i.exec(s.trim().replace(/[.!]$/, ""));
  if (!m) { const n = /^language\s*[:=]\s*(python|r|c\+\+|cpp|powershell|ps)$/i.exec(s.trim()); if (!n) return null; return norm(n[1]); }
  return norm(m[1]);
  function norm(x: string): Target { x = x.toLowerCase().replace(/\s+/g, ""); return x.startsWith("py") ? "python" : x === "powershell" || x === "ps" || x === "pwsh" ? "ps" : x.startsWith("r") ? "r" : "cpp"; }
}
// trailing "... in R" on any sentence
export function stripLang(s: string): [string, Target | null] {
  const m = /\s*,?\s+(?:in|using|with)\s+(python|r|c\+\+|cpp|powershell|pwsh)\s*$/i.exec(s.replace(/[.!]$/, ""));
  if (!m) return [s, null];
  const x = m[1].toLowerCase(); return [s.slice(0, m.index), x.startsWith("py") ? "python" : x === "r" ? "r" : x === "powershell" || x === "pwsh" ? "ps" : "cpp"];
}

// ---------------------------------------------------------------- the sentence parser
export function parseSentence(raw: string, ctx: PCtx): ParseResult {
  const s = raw.trim().replace(/[.?!]$/, "");
  const lower = s.toLowerCase();
  const F = new Set(ctx.funcs.keys());
  const L = langStatement(s); if (L) return { op: { t: "lang", lang: L } };
  const note = /^note:\s*(.*)$/is.exec(raw.trim()); if (note) return { op: { t: "note", text: note[1] } };
  const hasData = ctx.data !== "none";
  const known = (n: string) => ctx.scalars.has(n) || ctx.vectors.has(n) || ctx.matrices.has(n);

  // ---- control flow (body is a nested sentence)
  let m = /^for\s+(?:each\s+|every\s+)?(?:number\s+|value\s+|integer\s+)?([A-Za-z_]\w*)\s+(?:from|=|in range|going from)\s+(.+?)\s+(?:to|through|up to|until)\s+(.+?)(?:\s+(?:in steps of|step|by)\s+(.+?))?\s*[,:]\s*(?:do\s+)?(.+)$/i.exec(s);
  if (m) {
    const from = tryParse(m[2], F), to = tryParse(m[3], F), step = m[4] ? tryParse(m[4], F) : null;
    if (!from || !to) return { err: "Couldn't read the loop range.", hint: "expr" };
    const inner = { ...ctx, scalars: new Set([...ctx.scalars, m[1]]) };
    const body = parseBody(m[5], inner); if ("err" in body) return body;
    return { op: { t: "loop", v: m[1], from, to, step, body: body.ops } };
  }
  m = /^for\s+(?:each\s+|every\s+)([A-Za-z_]\w*)\s+in\s+([A-Za-z_]\w*)\s*[,:]\s*(.+)$/i.exec(s);
  if (m && ctx.vectors.has(m[2])) {
    const inner = { ...ctx, scalars: new Set([...ctx.scalars, m[1]]) };
    const body = parseBody(m[3], inner); if ("err" in body) return body;
    return { op: { t: "loop", v: m[1], from: { k: "num", v: 0 }, to: { k: "num", v: 0 }, step: null, overVec: m[2], body: body.ops } };
  }
  m = /^repeat\s+(.+?)\s+times?\s*[,:]\s*(.+)$/i.exec(s) || /^(?:do\s+)?(.+?)\s+times?\s*[,:]\s*(.+)$/i.exec(s);
  if (m && tryParse(m[1], F)) { const body = parseBody(m[2], ctx); if ("err" in body) return body; return { op: { t: "repeat", n: tryParse(m[1], F)!, body: body.ops } }; }
  m = /^while\s+(.+?)\s*[,:]\s*(.+)$/i.exec(s);
  if (m) { const c = ecomp(m[1], F); if (!c) return { err: "Couldn't read the while condition, e.g. \"while x < 100, double x\".", hint: "expr" }; const body = parseBody(m[2], ctx); if ("err" in body) return body; return { op: { t: "while", cond: c, body: body.ops } }; }
  m = /^if\s+(.+?)\s*[,:]\s*(?:then\s+)?(.+?)(?:\s*[,;]?\s*(?:otherwise|else)\s*[,:]?\s*(.+))?$/i.exec(s);
  if (m) {
    const c = ecomp(m[1], F); if (!c) return { err: "Couldn't read the condition, e.g. \"if x > 5, print x\".", hint: "expr" };
    const th = parseBody(m[2], ctx); if ("err" in th) return th;
    const el = m[3] ? parseBody(m[3], ctx) : null; if (el && "err" in el) return el;
    return { op: { t: "if", cond: c, then: th.ops, else: el ? el.ops : undefined } };
  }

  m = /^(?:print|show|display|output|what is|what's|tell me)\s+(?:the\s+value\s+of\s+)?([A-Za-z_]\w*)$/i.exec(s);
  if (m && (known(m[1]) || ctx.funcs.has(m[1]))) return { op: { t: "printvar", name: m[1] } };
  // ---- the sentence dictionary
  const dm = matchDict(s, { parse: (x) => tryParse(x, F), vectors: ctx.vectors, matrices: ctx.matrices, scalars: ctx.scalars, hasTable: ctx.data === "rows", hasSeqs: ctx.data === "seqs" });
  if (dm) return { op: { t: "dict", id: dm.entry.id, slots: dm.slots, out: dm.out } };

  // ---- program / files
  if (/^(print|say|write out|show the message|display the message)\s+["'`]/i.test(s)) return { op: { t: "print", text: quoted(s) || "" } };
  if (/\b(command[- ]line|argv|script argument)\b/i.test(s)) return { op: { t: "argv" } };
  m = /^(?:ask|prompt)\s+(?:the\s+)?(?:user\s+)?(?:for\s+)?(?:a|an|the)?\s*(.+)$/i.exec(s);
  if (m) { const thing = m[1].trim(); return { op: { t: "ask", name: ident(thing.replace(/\s+(called|named)\s+\w+$/i, "")), num: /\b(number|count|length|minimum|maximum|min|max|size|threshold|limit|amount|value|x|n|age)\b/i.test(thing), prompt: thing[0].toUpperCase() + thing.slice(1) } }; }
  m = /^(?:set|use)\s+(?:the\s+)?(?:random\s+)?seed\s+(?:to\s+)?(\d+)/i.exec(s); if (m) return { op: { t: "seed", n: +m[1] } };
  if (/\b(iris)\b/i.test(s) && /\b(load|use|read|open|take|get)\b/i.test(s)) return { op: { t: "example", name: "iris" } };
  if (/\b(mtcars)\b/i.test(s)) return { op: { t: "example", name: "mtcars" } };
  if (/\b(example|sample|demo|default|test|fake)\s+(data|dataset|table)\b/i.test(s)) return { op: { t: "example", name: "demo" } };
  if ((/\b(open|use|go to|select|choose|pick|work in|change to|cd)\b.*\b(folder|directory|dir)\b/i.test(s) || /^(open|use|go to)\s+(the\s+|my\s+)?(downloads?|desktop|documents)\b/i.test(s)) && !/\bfiles?\b/i.test(s)) {
    const f = folderIn(s); const q = quoted(s);
    return { op: { t: "folder", path: f ?? (q ? { kind: "abs", value: q } : /\b(current|this|working)\b/i.test(s) ? { kind: "cwd" } : { kind: "cwd" }) } };
  }
  if (/\b(list|find|show|get|collect)\b.*\bfiles?\b/i.test(s) && !/\b(read|load|parse)\b/i.test(s)) {
    const ft = FT.find(([re]) => re.test(s)); const ext = /\.(\w{1,6})\b/.exec(s);
    return { op: { t: "list", glob: ext ? `*.${ext[1]}` : ft ? ft[2] : "*", rec: /\b(recursive(ly)?|subfolders?|sub-?directories|all folders|inside)\b/i.test(s), folder: folderIn(s) ?? undefined } };
  }
  if (/\b(read|load|open|import|pull|take|parse|get)\b/i.test(s) && (/\bfiles?\b|\b(csv|tsv|fasta|fastq|vcf|json|excel|text|bed|gff3?|gtf|sam)\b/i.test(s) || fileNameIn(s))) {
    const name = fileNameIn(s); const ft = name ? [null, typeFromName(name), "*"] : FT.find(([re]) => re.test(s));
    if (ft || name || ctx.argv) {
      const type = ft ? (ft[1] as string) : "text";
      return { op: { t: "read", file: name ?? undefined, ftype: type, glob: ft ? (ft[2] as string) : "*", all: /\b(all|each|every)\b/i.test(s) && !name, pandas: /\b(pandas|dataframe|data frame)\b/i.test(s), folder: name && pathIn(name) ? undefined : folderIn(s) ?? undefined } };
    }
  }

  // ---- statistics (before generic "show"/"calculate")
  m = /\b(spearman|pearson|kendall)?\s*(?:rank\s+)?(?:correlation|correlate|corr|cor)\b(?:\s+test)?\s*(?:coefficient\s*)?(?:between|of|for|on)?\s+(.+)$/i.exec(s) || /^(?:run|do|perform|calculate|compute)?\s*(?:a\s+|the\s+)?(spearman|pearson|kendall)\b(?:\s+(?:test|correlation|rank correlation))?\s+(?:on|between|of|for|with)\s+(.+)$/i.exec(s);
  if (m && !/\bregress/i.test(s)) {
    const method = ((m[1] || (/(spearman|kendall)/i.exec(s) || [])[1] || "pearson").toLowerCase()) as "pearson" | "spearman" | "kendall";
    const cols = colList(m[2].replace(/\b(using|with)\s+(spearman|pearson|kendall).*$/i, "").replace(/\b(spearman|pearson|kendall|method|test|columns?)\b/gi, ""));
    if (cols.length < 2) return { err: "Name two columns, e.g. \"spearman correlation between b and c\".", hint: "unclear" };
    return { op: { t: "corr", method, x: cols[0], y: cols[1] } };
  }
  if (/\bregress|\blinear model\b|\blm\b|\bfit\b.*\b(line|model)\b|~|^predict\b.*\b(from|using|with|by)\b/i.test(s)) {
    const kind = /\blogistic\b/i.test(s) ? "logistic" : /\bpolynomial|quadratic|cubic\b/i.test(s) ? "poly" : "linear";
    const degree = kind === "poly" ? (/\bcubic\b/i.test(s) ? 3 : /\bquadratic\b/i.test(s) ? 2 : num(s.replace(/.*\bdegree\b/i, "")) ?? 2) : undefined;
    let y: string | null = null, xs: string[] = [], guessed = false;
    let mm = /([A-Za-z_][\w.]*)\s*~\s*(.+)$/.exec(s);
    if (mm) { y = mm[1]; xs = colList(mm[2]); }
    if (!y) { mm = /\b(?:of|for)\s+(.+?)\s+(?:on|against|versus|vs\.?|by|from|using)\s+(.+?)(?:\s+(?:with|of)\s+degree.*)?$/i.exec(s); if (mm) { y = colList(mm[1])[0]; xs = colList(mm[2]); } }
    if (!y) { mm = /\bregress\s+(.+?)\s+(?:on|against)\s+(.+)$/i.exec(s); if (mm) { y = colList(mm[1])[0]; xs = colList(mm[2]); } }
    if (!y) { mm = /\bpredict\s+(.+?)\s+(?:from|using|with|by)\s+(.+)$/i.exec(s); if (mm) { y = colList(mm[1])[0]; xs = colList(mm[2]); } }
    if (!y) { mm = /\b(?:outcome|response|dependent(?: variable)?|y)\s*(?:is|=|:)?\s*([A-Za-z_][\w.]*)/i.exec(s); const pr = /\b(?:predictors?|independent(?: variables?)?|x)\s*(?:are|is|=|:)?\s*(.+?)(?:\s+and\s+(?:outcome|response).*)?$/i.exec(s); if (mm && pr) { y = mm[1]; xs = colList(pr[1]).filter((c) => c !== y); } }
    if (!y) { mm = /\b(?:with|between|using|on)\s+(.+)$/i.exec(s); if (mm) { const c = colList(mm[1].replace(/\b(columns?|variables?)\b/gi, "")); if (c.length >= 2) { y = c[0]; xs = c.slice(1); guessed = true; } } }
    if (!y) { const words = s.replace(/.*\bregression\b/i, "").trim() || s.replace(/\b(linear|logistic|regression|run|do|fit|make|a|the)\b/gi, "").trim(); const c = colList(words); if (c.length >= 2) { y = c[0]; xs = c.slice(1); guessed = true; } else if (/^[a-z]{2,4}$/i.test(words) ) { y = words[0]; xs = words.slice(1).split(""); guessed = true; } }
    if (!y || !xs.length) return { err: "Say which column is the outcome, e.g. \"linear regression of a on b and c\" or \"a ~ b + c\".", hint: "unclear" };
    return { op: { t: "regress", kind, y, xs, degree, guessed } };
  }
  m = /\b(paired\s+)?(?:t[- ]?test|student'?s? t)\b/i.exec(s);
  if (m) {
    const by = /\b(?:by|between groups? of|across|grouped by|per)\s+([A-Za-z_][\w.]*)/i.exec(s);
    const mu = /\b(?:against|equal to|mean of|mu\s*=?)\s+(-?\d+(?:\.\d+)?)/i.exec(s);
    const rest = s.replace(/^.*?\b(t[- ]?test|t test)\b\s*/i, "").replace(/\b(?:by|between groups? of|across|grouped by|per)\s+[A-Za-z_][\w.]*/i, "").replace(/\b(comparing|compare|between|of|on|for|in|against|equal to|mu\s*=?)\b/gi, " ");
    const cols = colList(rest.replace(/-?\d+(\.\d+)?/g, ""));
    if (by && cols.length) return { op: { t: "ttest", a: cols[0], group: by[1], paired: false } };
    if (cols.length >= 2) return { op: { t: "ttest", a: cols[0], b: cols[1], paired: !!m[1] || /\bpaired\b/i.test(s) } };
    if (cols.length === 1) return { op: { t: "ttest", a: cols[0], paired: false, mu: mu ? +mu[1] : 0 } };
    return { err: "Name the columns, e.g. \"t-test of reads by tissue\" or \"t-test between before and after\".", hint: "unclear" };
  }
  if (/\b(wilcoxon|mann[- ]whitney|rank[- ]sum|signed[- ]rank)\b/i.test(s)) {
    const by = /\b(?:by|across|grouped by|per)\s+([A-Za-z_][\w.]*)/i.exec(s);
    const cols = colList(s.replace(/^.*\b(test|wilcoxon|whitney)\b\s*/i, "").replace(/\b(?:by|across|grouped by|per)\s+[A-Za-z_][\w.]*/i, "").replace(/\b(comparing|compare|between|of|on|for|in)\b/gi, " "));
    if (by && cols.length) return { op: { t: "wilcox", a: cols[0], group: by[1], paired: false } };
    if (cols.length >= 2) return { op: { t: "wilcox", a: cols[0], b: cols[1], paired: /\b(paired|signed)\b/i.test(s) } };
    return { err: "Name the columns, e.g. \"Mann-Whitney test of reads by tissue\".", hint: "unclear" };
  }
  m = /\banova\b.*?\b(?:of|on|for)\s+([A-Za-z_][\w.]*)\s+(?:by|across|between|grouped by|per)\s+([A-Za-z_][\w.]*)/i.exec(s);
  if (m) return { op: { t: "anova", y: m[1], group: m[2] } };
  if (/\banova\b/i.test(s)) return { err: "Say \"ANOVA of <value column> by <group column>\".", hint: "unclear" };
  m = /\bchi[- ]?squared?\b.*?\b(?:of|on|between|for)\s+(.+)$/i.exec(s);
  if (m) { const c = colList(m[1]); if (c.length >= 2) return { op: { t: "chisq", a: c[0], b: c[1] } }; return { err: "Name two category columns, e.g. \"chi-square test of tissue and batch\".", hint: "unclear" }; }
  m = /\b(?:normality|normally distributed|shapiro)\b/i.exec(s);
  if (m) { const c = colAfter(s, /\b(?:of|is|whether|if|on|for)\b/i); if (c) return { op: { t: "normal", col: c } }; }

  // ---- calculus & algebra
  m = /\b(?:(second|third|2nd|3rd)\s+)?(?:derivative|differentiate|d\/d[a-z])\b\s*(?:of\s+)?(.+?)(?:\s+at\s+([A-Za-z]\w*)\s*=\s*(.+))?$/i.exec(s);
  if (m) {
    const order = /second|2nd/i.test(m[1] || "") ? 2 : /third|3rd/i.test(m[1] || "") ? 3 : 1;
    const ew = exprWrt(m[2], ctx); if (!ew) return { err: "Couldn't read the expression. Write it like \"derivative of x^3 + 2x\".", hint: "expr" };
    const at = m[4] ? tryParse(m[4], F) : undefined; if (m[3] && m[3] !== ew[1]) ew[1] = m[3];
    return { op: { t: "deriv", expr: ew[0], v: ew[1], order, at: at ?? undefined, text: m[2] } };
  }
  m = /\b(?:integral|integrate|antiderivative|area under)\b\s*(?:of\s+)?(?:the\s+curve\s+)?(.+?)(?:\s+(?:from|between)\s+(.+?)\s+(?:to|and)\s+(.+))?$/i.exec(s);
  if (m) {
    const ew = exprWrt(m[1], ctx); if (!ew) return { err: "Couldn't read the expression. Write it like \"integrate x^2 from 0 to 3\".", hint: "expr" };
    const a = m[2] ? tryParse(m[2], F) : undefined, b = m[3] ? tryParse(m[3], F) : undefined;
    return { op: { t: "integral", expr: ew[0], v: ew[1], from: a ?? undefined, to: b ?? undefined, text: m[1] } };
  }
  m = /\blimit\b\s*(?:of\s+)?(.+?)\s+as\s+([A-Za-z]\w*)\s+(?:approaches|goes to|tends to|->|→)\s+(.+)$/i.exec(s);
  if (m) { const e = tryParse(m[1], F); const to = /infinity|inf|∞/i.test(m[3]) ? { k: "var", n: "oo" } as Expr : tryParse(m[3], F); if (!e || !to) return { err: "Write it like \"limit of sin(x)/x as x approaches 0\".", hint: "expr" }; return { op: { t: "limit", expr: e, v: m[2], to, text: m[1] } }; }
  m = /^(simplify|expand|factor|factorise|factorize)\s+(?:the\s+expression\s+)?(.+)$/i.exec(s);
  if (m && !(ctx.matrices.has(m[2].trim()))) { const e = tryParse(m[2], F); if (!e) return { err: "Couldn't read the expression.", hint: "expr" }; return { op: { t: "algebra", fn: m[1].toLowerCase().startsWith("factor") ? "factor" : (m[1].toLowerCase() as "simplify" | "expand"), expr: e, text: m[2] } }; }
  m = /^(?:solve|find\s+(?:the\s+)?(?:roots?|zeros?|solutions?)\s+of|when\s+is|for\s+which\s+\w+\s+is)\s+(.+?)(?:\s+for\s+([A-Za-z]\w*))?$/i.exec(s);
  if (m) {
    const mat = /^([A-Z]\w*)\s*\*?\s*([a-z]\w*)\s*=\s*([a-z]\w*)$/.exec(m[1].trim());
    if (mat && ctx.matrices.has(mat[1])) return { op: { t: "matop", op: "solve", a: mat[1], b: mat[3] } };
    const parts = m[1].split(/\s*(?:=|equals|is equal to)\s*/i);
    const lhs = tryParse(parts[0], F), rhs = parts[1] ? tryParse(parts[1], F) : { k: "num", v: 0 } as Expr;
    if (!lhs || !rhs) return { err: "Write the equation like \"solve x^2 - 5x + 6 = 0\".", hint: "expr" };
    const vs = [...varsOf(lhs), ...varsOf(rhs)].filter((v) => !ctx.scalars.has(v));
    return { op: { t: "solve", lhs, rhs, v: m[2] || (vs.includes("x") ? "x" : vs[0] || "x"), text: m[1] } };
  }
  // ---- matrices
  m = /\b(inverse|invert|determinant|det|transpose|eigenvalues?|eigenvectors?|eigen|rank)\b\s*(?:of\s+)?(?:the\s+matrix\s+)?([A-Za-z_]\w*)/i.exec(s);
  if (m && ctx.matrices.has(m[2])) {
    const w = m[1].toLowerCase(); const op = w.startsWith("inv") ? "inverse" : w.startsWith("det") ? "det" : w === "transpose" ? "transpose" : w === "rank" ? "rank" : "eigen";
    return { op: { t: "matop", op, a: m[2] } };
  }
  m = /^multiply\s+(?:the\s+matrix\s+)?([A-Za-z_]\w*)\s+(?:by|with|and)\s+(?:the\s+matrix\s+)?([A-Za-z_]\w*)$/i.exec(s);
  if (m && ctx.matrices.has(m[1]) && ctx.matrices.has(m[2])) return { op: { t: "matop", op: "mul", a: m[1], b: m[2] } };

  // ---- number theory / sequences
  m = /\bprimes?\b.*?\b(?:up to|below|less than|under|until|to)\s+(\d+)/i.exec(s); if (m) return { op: { t: "primes", upto: +m[1] } };
  m = /\b(?:is|check (?:if|whether)|whether)\s+(.+?)\s+(?:is\s+)?(?:a\s+)?prime\b/i.exec(s); if (m) { const e = tryParse(m[1], F); if (e) return { op: { t: "isprime", n: e } }; }
  m = /\b(?:first\s+)?(\d+|\w+)\s+fibonacci\b|\bfibonacci\b.*?\b(\d+)/i.exec(s); if (m) return { op: { t: "fib", n: num(m[1] || m[2]) ?? 10 } };
  m = /^(?:generate|create|make|draw|sample|simulate)\s+(\d+)\s+random\s+(?:numbers?|values?|integers?|points?)?\s*(?:from\s+(?:a|an|the)\s+)?(normal|gaussian|uniform)?.*$/i.exec(s);
  if (m) {
    const n = +m[1]; const isInt = /\bintegers?\b|\bbetween\s+\d+\s+and\s+\d+\b.*\bwhole\b/i.test(s);
    const mean = /\bmean\s+(?:of\s+)?(-?\d+(?:\.\d+)?)/i.exec(s), sd = /\b(?:sd|standard deviation|std)\s+(?:of\s+)?(-?\d+(?:\.\d+)?)/i.exec(s), btw = /\b(?:between|from)\s+(-?\d+(?:\.\d+)?)\s+(?:and|to)\s+(-?\d+(?:\.\d+)?)/i.exec(s);
    const called = /\b(?:called|named|as|into)\s+([A-Za-z_]\w*)\s*$/i.exec(s);
    const dist = isInt ? "int" : /uniform/i.test(s) || (btw && !/normal|gaussian/i.test(s)) ? "uniform" : "normal";
    return { op: { t: "random", name: called ? called[1] : "values", n, dist, p1: dist === "normal" ? (mean ? +mean[1] : 0) : btw ? +btw[1] : 0, p2: dist === "normal" ? (sd ? +sd[1] : 1) : btw ? +btw[2] : 1 } };
  }
  m = /^round\s+([A-Za-z_]\w*)\s+to\s+(\d+)\s+(?:decimals?|decimal places|digits)/i.exec(s); if (m) return { op: { t: "round", name: m[1], digits: +m[2] } };

  // ---- functions & variables
  m = /^(?:define|let|create)\s+(?:a\s+)?(?:function\s+)?([A-Za-z_]\w*)\s*\(\s*([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*\)\s*(?:=|be|as|equal to)\s*(.+)$/i.exec(s) || /^(?:define\s+)?([A-Za-z_]\w*)\s*\(\s*([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*\)\s*=\s*(.+)$/i.exec(s) || /^let\s+([A-Za-z_]\w*)\s+of\s+([A-Za-z_]\w*)\s+be\s+(.+)$/i.exec(s);
  if (m) { const params = m[2].split(/\s*,\s*/); const body = tryParse(m[3], new Set([...F, m[1]])); if (!body) return { err: "Couldn't read the function body.", hint: "expr" }; return { op: { t: "func", name: m[1], params, body } }; }
  m = /^(?:let|set|define|create|make)\s+(?:a\s+|the\s+)?(?:variable\s+|list\s+|vector\s+|matrix\s+)?([A-Za-z_]\w*)\s+(?:be|to|=|as|equal to|equals|contain|hold)\s+(.+)$/i.exec(s) || /^([A-Za-z_]\w*)\s*(?:=|:=|<-)\s*(.+)$/.exec(s);
  if (m) {
    const name = m[1], rhs = m[2].trim().replace(/^the\s+/i, "");
    const mat = /^(?:matrix\s+)?\[\s*\[.+\]\s*\]$/.exec(rhs);
    if (mat) { try { const rows = JSON.parse(rhs.replace(/^matrix\s+/i, "")); if (Array.isArray(rows) && rows.every((r: unknown) => Array.isArray(r))) return { op: { t: "matrix", name, rows } }; } catch { /* fallthrough */ } }
    const rng = /^(?:numbers?|integers?|values?|sequence|list|range|vector)?\s*(?:of\s+numbers\s+)?(?:from\s+)?(.+?)\s+(?:to|through|up to)\s+(.+?)(?:\s+(?:in steps of|step|by)\s+(.+))?$/i.exec(rhs);
    if (rng && /^(numbers?|integers?|values?|sequence|list|range|vector|from)\b/i.test(rhs)) { const a = tryParse(rng[1], F), b = tryParse(rng[2], F), st = rng[3] ? tryParse(rng[3], F) : null; if (a && b) return { op: { t: "vector", name, range: [a, b, st] } }; }
    const list = /^(?:the\s+)?(?:numbers?|values?|list|vector)?\s*\[?\s*(-?\d+(?:\.\d+)?(?:\s*,\s*-?\d+(?:\.\d+)?|\s+and\s+-?\d+(?:\.\d+)?)+)\s*\]?$/i.exec(rhs);
    if (list) return { op: { t: "vector", name, values: list[1].split(/\s*,\s*|\s+and\s+/).map(Number) } };
    const e = tryParse(rhs, F); if (e) return { op: { t: "assign", name, expr: e } };
    return { err: `Couldn't read the value of ${name}.`, hint: "expr" };
  }
  m = /^(add|subtract|multiply|divide|increase|decrease|raise)\s+(.+?)\s+(to|from|by)\s+(.+)$/i.exec(s);
  if (m) {
    const v = m[1].toLowerCase(); let name: string, amount: string;
    if (v === "add") { amount = m[2]; name = m[4]; } else if (v === "subtract") { amount = m[2]; name = m[4]; } else { name = m[2]; amount = m[4]; }
    name = name.trim(); const e = tryParse(amount.replace(/^the power of\s+/i, ""), F);
    if (known(name) && e) return { op: { t: "update", name, op: v === "add" || v === "increase" ? "+" : v === "subtract" || v === "decrease" ? "-" : v === "multiply" ? "*" : v === "divide" ? "/" : "^", expr: e } };
  }
  m = /^(double|triple|halve|square|negate|increment|decrement)\s+([A-Za-z_]\w*)$/i.exec(s);
  if (m && known(m[2])) { const w = m[1].toLowerCase(); const n = (v: number): Expr => ({ k: "num", v }); const map: Record<string, ["+" | "-" | "*" | "/" | "^", Expr]> = { double: ["*", n(2)], triple: ["*", n(3)], halve: ["/", n(2)], square: ["^", n(2)], negate: ["*", n(-1)], increment: ["+", n(1)], decrement: ["-", n(1)] }; return { op: { t: "update", name: m[2], op: map[w][0], expr: map[w][1] } }; }
  m = /^(?:(?:calculate|compute|find|work out|evaluate)\s+(?:the\s+)?)?(sum|product)\s+of\s+(.+?)\s+for\s+([A-Za-z]\w*)\s+(?:from|=)\s+(.+?)\s+(?:to|through)\s+(.+)$/i.exec(s);
  if (m) { const e = tryParse(m[2], F), a = tryParse(m[4], F), b = tryParse(m[5], F); if (e && a && b) return { op: { t: "sumrange", fn: m[1].toLowerCase() as "sum" | "product", expr: e, v: m[3], from: a, to: b, text: s } }; }
  m = /^(?:sum|add up)\s+(?:the\s+)?(?:numbers|integers)\s+from\s+(.+?)\s+to\s+(.+)$/i.exec(s);
  if (m) { const a = tryParse(m[1], F), b = tryParse(m[2], F); if (a && b) return { op: { t: "sumrange", fn: "sum", expr: { k: "var", n: "i" }, v: "i", from: a, to: b, text: s } }; }

  // ---- data steps
  if (/\b(show|print|list|display|what are)\b.*\b(columns?|column names|header|fields)\b/i.test(s) && hasData) return { op: { t: "showcols" } };
  if (/\b(summary|summarize|summarise|describe|statistics of the data|overview)\b/i.test(s) && hasData && !/\b(of|for)\s+[a-z]/i.test(s.replace(/\b(of|for)\s+the\s+data\b/i, ""))) return { op: { t: "describe" } };
  m = /\b(unique|distinct|different)\b/i.exec(s);
  if (m && hasData) { const c = colAfter(s, /\b(of|from)\b/i) || colAfter(s, /\b(in|values)\b/i); if (c) return { op: { t: "unique", col: c } }; return { err: "Say which column, e.g. \"unique values of tissue\".", hint: "unclear" }; }
  m = /\b(count|how many)\b.*\b(by|per|for each|in each|grouped by)\s+\w+/i.exec(s);
  if (m) { if (!hasData) return { err: "", hint: "need-data" }; const c = colAfter(s, /\b(by|per|for each|in each|grouped by)\b/i); if (c) return { op: { t: "countby", col: c } }; }
  if (/^(count|how many)\b/i.test(s) && !/\bprime/i.test(s)) { if (!hasData) return { err: "", hint: "need-data" }; return { op: { t: "count" } }; }
  if (/^(keep|filter|select|only keep|retain|remove|drop|exclude|delete|discard)\b/i.test(s)) {
    if (!hasData) return { err: "", hint: "need-data" };
    const neg = /^(remove|drop|exclude|delete|discard)\b/i.test(s);
    if (ctx.data === "lines") { const q = quoted(s) ?? s.replace(/^.*\b(contain|containing|with|have|has)\b\s*/i, "").trim(); return { op: { t: "filterlines", neg, text: q } }; }
    const c = dataCond(s, ctx); if (!c) return { err: "", hint: "unclear" };
    return { op: { t: "filter", neg, cond: c } };
  }
  if (/^(sort|order|rank)\b/i.test(s) && hasData) {
    const desc = /\b(desc|descending|largest|biggest|highest|longest|reverse|most|decreasing)\b/i.test(s);
    if (ctx.data === "seqs") return { op: { t: "sort", key: /\bgc\b/i.test(s) ? "gc" : /\b(id|name)\b/i.test(s) ? "id" : "len", desc } };
    const c = colAfter(s, /\bby\b/i); if (!c && ctx.data === "rows") return { err: "", hint: "unclear" };
    return { op: { t: "sort", col: c ?? undefined, desc } };
  }
  if (/\bgc[- ]?(content|%|percent|fraction)\b|\b(calculate|compute|add|get)\s+(the\s+)?gc\b/i.test(s) && !/\b(mean|average|avg|sum|total|max|min|median|plot|histogram)\b/i.test(s)) { if (ctx.data !== "seqs") return { err: "", hint: "need-seqs" }; return { op: { t: "gc" } }; }
  if (/\breverse[- ]complement\b/i.test(s)) { if (ctx.data !== "seqs") return { err: "", hint: "need-seqs" }; return { op: { t: "revcomp" } }; }
  if (/\btranslate\b/i.test(s) && !/\b(python|r|c\+\+)\b/i.test(s)) { if (ctx.data !== "seqs") return { err: "", hint: "need-seqs" }; return { op: { t: "translate" } }; }
  if (/^(plot|draw|graph|make|create|show)\b.*\b(plot|chart|graph|histogram|scatter|bar|boxplot|box plot|line)\b|^(plot|graph|draw)\b/i.test(s)) {
    const out = fileNameIn(s) ?? undefined; const clean = s.replace(/\s+(to|as|into)\s+"?[\w.\-]+\.(png|pdf|svg)"?$/i, "");
    const fx = /^(?:plot|graph|draw)\s+(?:the\s+function\s+)?(?:y\s*=\s*)?(.+?)\s+(?:from|for\s+x\s+from|between)\s+(-?[\d.]+)\s+(?:to|and)\s+(-?[\d.]+)$/i.exec(clean);
    if (fx) { const e = tryParse(fx[1], F); if (e) return { op: { t: "plot", kind: "line", fx: e, from: +fx[2], to: +fx[3], out } }; }
    const vs = /\b([\w.]+)\s+(?:against|vs\.?|versus)\s+([\w.]+)/i.exec(clean);
    if (vs) return { op: { t: "plot", kind: "scatter", y: vs[1], x: vs[2], out } };
    if (/\b(box\s?plot|box)\b/i.test(clean)) { const c = colAfter(clean, /\b(of|for)\b/i); const by = colAfter(clean, /\bby\b/i); if (c) return { op: { t: "plot", kind: "box", col: c, x: by ?? undefined, out } }; }
    if (/\bbar\b/i.test(clean) || /\bcounts?\b/i.test(clean)) { const c = colAfter(clean, /\b(by|per)\b/i) ?? colAfter(clean.replace(/\bof\s+counts?\b/i, ""), /\bof\b/i); return { op: { t: "plot", kind: "bar", col: c ?? undefined, out } }; }
    const c = colAfter(clean, /\b(of|for)\b/i); if (c) return { op: { t: "plot", kind: "hist", col: c, out } };
    if (ctx.data === "seqs") return { op: { t: "plot", kind: "hist", col: "length", out } };
    if (!hasData && !ctx.vectors.size) return { err: "", hint: "need-data" };
    return { err: "", hint: "unclear" };
  }
  m = /\b(mean|average|avg|sum|total|max|maximum|largest|min|minimum|smallest|median|standard deviation|std|sd|variance|var)\b\s*(?:of|for|in)?\s*(?:the\s+)?(?:column\s+)?([A-Za-z_][\w.]*)?/i.exec(s);
  if (m && !/^(plot|keep|filter|sort)/i.test(s)) {
    const w = m[1].toLowerCase(); const fn = /mean|average|avg/.test(w) ? "mean" : /sum|total/.test(w) ? "sum" : /max|largest/.test(w) ? "max" : /min|smallest/.test(w) ? "min" : /median/.test(w) ? "median" : /var/.test(w) ? "var" : "sd";
    const target = m[2] && !STOPCOL.test(m[2]) ? m[2] : null;
    if (target && ctx.vectors.has(target)) return { op: { t: "stat", fn, v: target } };
    if (ctx.data === "seqs") return { op: { t: "stat", fn, field: /\bgc\b/i.test(s) ? "gc" : "len" } };
    if (target && hasData) return { op: { t: "stat", fn, col: target } };
    if (!hasData && !target) return { err: "", hint: "need-data" };
  }
  if (/\b(get|take|extract|pull out)\b.*\bcolumn\b/i.test(s)) { const c = colAfter(s, /\bcolumn\b/i); if (c) return { op: { t: "getcol", col: c, name: ident(c) } }; }
  if (/^(save|write|export|store|output)\b/i.test(s)) { if (!hasData && !ctx.counts) return { err: "", hint: "need-data" }; return { op: { t: "save", file: fileNameIn(s) ?? "", counts: /\bcounts?\b/i.test(s) && ctx.counts } }; }

  // ---- printing a variable / calculating a value
  m = /^(?:print|show|display|output)\s+(.+)$/i.exec(s);
  if (m && !hasData) { const e = tryParse(m[1], F); if (e) return { op: { t: "printexpr", expr: e, text: m[1] } }; }
  m = /^(?:calculate|compute|evaluate|work out|find|what is|what's|how much is|solve for the value of)\s+(?:the\s+value\s+of\s+)?(.+)$/i.exec(s);
  if (m) { const e = tryParse(m[1], F); if (e) return { op: { t: "calc", expr: e, text: m[1] } }; }
  if (/^(show|print|display|preview|look at|view)\b/i.test(s)) {
    if (!hasData) { const e = tryParse(s.replace(/^\w+\s+/, ""), F); if (e) return { op: { t: "printexpr", expr: e, text: s } }; return { err: "", hint: "need-data" }; }
    return { op: { t: "show", n: /\b(all|everything|every)\b/i.test(s) ? null : num(s) ?? 5, last: /\blast\b/i.test(s), summary: false } };
  }
  // a bare expression like "2 + 3 * 4"
  if (/^[\d(\-\s]/.test(s) || /[+*/^]/.test(s)) { const e = tryParse(s, F); if (e) return { op: { t: "calc", expr: e, text: s } }; }
  return { err: "" };
}

// loop / if bodies: one or more sentences joined by "and" / ";"
function parseBody(text: string, ctx: PCtx): { ops: Op[] } | { err: string; hint?: "need-data" | "need-seqs" | "unclear" | "expr" } {
  const parts = text.split(/\s*;\s*|\s+and then\s+|\s+then\s+/i).flatMap((p) => p.split(/\s+and\s+(?=(?:print|add|subtract|multiply|divide|double|set|let|show|increase|decrease|halve|square|calculate)\b)/i));
  const ops: Op[] = [];
  for (const p of parts) {
    let r = parseSentence(p, ctx);
    if ("err" in r) {
      const e = tryParse(p.replace(/^(print|show|display|output)\s+/i, ""), new Set(ctx.funcs.keys()));
      if (e && /^(print|show|display|output)\b/i.test(p)) r = { op: { t: "printexpr", expr: e, text: p } };
      else return { err: `Couldn't read "${p}" inside the loop or condition.`, hint: r.hint };
    }
    applyCtx(r.op, ctx); ops.push(r.op);
  }
  return { ops };
}

// keep the parse context in step with what each op creates
export function applyCtx(op: Op, ctx: PCtx) {
  switch (op.t) {
    case "assign": case "ask": ctx.scalars.add(op.name); break;
    case "vector": case "random": ctx.vectors.add(op.name); break;
    case "getcol": ctx.vectors.add(op.name); break;
    case "matrix": ctx.matrices.add(op.name); break;
    case "func": ctx.funcs.set(op.name, { params: op.params, body: op.body }); break;
    case "folder": ctx.hasFolder = true; break;
    case "argv": ctx.argv = true; break;
    case "list": ctx.data = "files"; if (op.folder) ctx.hasFolder = true; break;
    case "read": ctx.data = op.all ? "tables" : op.ftype === "fasta" || op.ftype === "fastq" ? "seqs" : op.ftype === "text" ? "lines" : op.ftype === "json" ? "json" : "rows"; if (op.folder) ctx.hasFolder = true; break;
    case "example": ctx.data = "rows"; break;
    case "countby": ctx.counts = true; break;
    case "dict": { const k = BY_ID.get(op.id)?.out; if (k === "scalar") ctx.scalars.add(op.out); if (k === "vector") ctx.vectors.add(op.out); if (k === "matrix") ctx.matrices.add(op.out); break; }
  }
}
export { wordsToMath };
export const _parseExpr = parseExpr;
