// The sentence dictionary: each entry is a sentence pattern with slots, plus code templates per language.
// Adding a sentence = adding an entry; no parser changes needed.
//
// Pattern syntax:  "percent change from {a} to {b}"
//   {name}        slot; its type comes from entry.slots[name] (default "expr")
//   [word]  optional     (a|b|c)  alternatives (can nest)     x?  optional character or group     \\x  literal x
// Every pattern also accepts a leading "calculate / compute / find / what is / show / give me / the …".
// Slot types: expr (a formula), list (numbers "3, 5, 7", a list variable, or a table column), var (a name),
//             mat (a matrix variable), int (whole number), num (number), text ("quoted").
//
// Template placeholders (per language):
//   {a} formula in that language   {a:sym} SymPy formula (Python)   {a:txt} formula as plain text
//   {xs} list/vector               {v} a name   {n} number   {s} quoted text   {out} the result's name
import { Expr, emit, pretty } from "../expr";

export type SlotType = "expr" | "list" | "var" | "mat" | "int" | "num" | "text" | "raw" | "col" | "cols" | "path" | "seq" | "fname";
export type Lang = "python" | "r" | "cpp" | "ps";
export interface Entry {
  id: string; group: string;
  patterns: string[];
  slots?: Record<string, SlotType>;
  defaults?: Record<string, string>;     // e.g. { v: "x" }
  optional?: string[];                   // slots that may be left out (the template checks {name?} … )
  out?: "scalar" | "vector" | "matrix" | "none"; outName?: string;
  example: string;                       // shown in the dictionary; must parse
  py?: string; r?: string; cpp?: string; ps?: string;
  psHelpers?: string[];
  /** code built from the slot values when a fixed template isn't enough (e.g. derivatives for C++) */
  fn?: Partial<Record<Lang, (slots: Record<string, SlotVal>, env: Env) => string | { unsupported: string }>>;
  pyImports?: string[]; pyPkgs?: string[]; pyHelpers?: string[];
  rPkgs?: string[]; rHelpers?: string[];
  cppNeeds?: string[]; cppHelpers?: string[];
  why?: string;                          // shown when a language can't do it
  needsTable?: boolean;                  // only matches when a table is loaded
  needsSeqs?: boolean;                   // only matches when sequences (FASTA/FASTQ) are loaded
}
export type SlotVal =
  | { k: "expr"; e: Expr; text: string }
  | { k: "list"; items?: Expr[]; ref?: string; col?: string; text: string }
  | { k: "var"; n: string }
  | { k: "num"; v: number }
  | { k: "text"; s: string }
  | { k: "col"; n: string }              // one column of the loaded table
  | { k: "cols"; ns: string[] };         // several columns

// ---------------------------------------------------------------- shared helper code that entries can ask for
export const HELPERS: Record<Lang, Record<string, string>> = { python: {}, r: {}, cpp: {}, ps: {} };
export function helper(lang: Lang, name: string, code: string) { HELPERS[lang][name] = code; }

// ---------------------------------------------------------------- pattern compiler
const LEAD = String.raw`^(?:(?:please\s+)?(?:calculate|compute|find|get|give me|show(?: me)?|print|tell me|work out|evaluate|determine|what(?:'s| is| are)|how (?:much|many) is|i want|do)\s+)?(?:the\s+|a\s+|an\s+)?`;
const SLOT_RE: Record<SlotType, string> = { expr: "(.+?)", list: "(.+?)", var: "([A-Za-z_]\\w*)", mat: "([A-Za-z_]\\w*)", raw: "(.+?)", seq: `"?([ACGTUNacgtunRYKMSWBDHVrykmswbdhv]+)"?`, path: `("[^"]*"|'[^']*'|[^\\s"']+)`, fname: "([A-Za-z][\\w.]*(?:::[A-Za-z_][\\w.]*)?)", col: "(.+?)", cols: "(.+?)", int: "(-?\\d+)", num: "(-?\\d+(?:\\.\\d+)?(?:e-?\\d+)?)", text: `"([^"]*)"` };
export interface Compiled { entry: Entry; re: RegExp; names: string[] }
export function compile(entry: Entry): Compiled[] {
  return entry.patterns.map((p) => {
    const names: string[] = [];
    let i = 0;
    // recursive: ( ) groups, [ ] optional groups, | alternatives, ? after anything, \x literal, {slot}
    const seq = (close: string): string => {
      let out = "";
      while (i < p.length) {
        const c = p[i];
        if (c === close) { i++; return out; }
        if (c === "{") { const j = p.indexOf("}", i); const n = p.slice(i + 1, j); names.push(n); out += SLOT_RE[entry.slots?.[n] ?? "expr"]; i = j + 1; }
        else if (c === "(") { i++; out += `(?:${seq(")")})`; }
        else if (c === "[") { i++; out += `(?:${seq("]")}\\s*)?`; }
        else if (c === "|") { out += "|"; i++; }
        else if (c === "?") { out += "?"; i++; }
        else if (c === "\\") { out += "\\s*" + esc(p[i + 1]) + "\\s*"; i += 2; }
        else if (/\s/.test(c)) {
          const prev = p[i - 1]; while (i < p.length && /\s/.test(p[i])) i++;
          // a space between words needs real whitespace ("mod 3" must not match "modulo 3");
          // before an optional part, next to punctuation or a backslash-literal, it may be absent
          out += optionalAhead(p, i) || !/[\w}]/.test(prev ?? "") || !/[\w{(]/.test(p[i] ?? "") ? "\\s*" : "\\s+";
        }
        else { out += esc(c); i++; }
      }
      return out;
    };
    const src = seq("");
    return { entry, re: new RegExp(LEAD + src + "$", "i"), names };
  });
}
function optionalAhead(p: string, i: number): boolean {
  if (p[i] === "[") return true;
  if (p[i] !== "(") return false;
  let d = 0; for (let j = i; j < p.length; j++) { if (p[j] === "(") d++; else if (p[j] === ")" && --d === 0) return p[j + 1] === "?"; }
  return false;
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------------------------------------------------------------- slot rendering
export interface Env {
  lang: Lang;
  ex(e: Expr): string;            // numeric formula in this language
  sym(e: Expr): string;           // symbolic (Python: SymPy) formula
  list(v: SlotVal): string;       // vector/list in this language
  need(kind: "pyImport" | "pyPkg" | "pyHelper" | "rPkg" | "rHelper" | "cppNeed" | "cppHelper" | "psHelper", name: string): void;
  str(s: string): string;         // a text/path literal in this language
  symDecl(es: Expr[]): string[];  // Python: declare SymPy symbols used
  table(): string;                // the loaded table's variable
  fname(n: string): string;       // a column name inside a model formula
  strs(ns: string[]): string;     // a list of column names
}
export function render(entry: Entry, slots: Record<string, SlotVal>, out: string, env: Env): string[] | { unsupported: string } {
  const made = entry.fn?.[env.lang] ? entry.fn[env.lang]!(slots, env) : env.lang === "python" ? entry.py : env.lang === "r" ? entry.r : env.lang === "ps" ? entry.ps : entry.cpp;
  if (made && typeof made === "object") return made;
  const tpl = made;
  const NAMES: Record<Lang, string> = { python: "Python", r: "R", cpp: "C++", ps: "PowerShell" };
  if (tpl == null) {
    const has = (["python", "r", "ps", "cpp"] as Lang[]).filter((l) => (l === "python" ? entry.py : l === "r" ? entry.r : l === "ps" ? entry.ps : entry.cpp) != null || entry.fn?.[l]).map((l) => NAMES[l]);
    return { unsupported: (env.lang !== "cpp" && entry.why && /C\+\+/.test(entry.why) ? null : entry.why) ?? `This isn't available in ${NAMES[env.lang]} yet. Switch the language to ${has.join(" or ") || "another language"}.` };
  }
  if (env.lang === "python") { entry.pyImports?.forEach((x) => env.need("pyImport", x)); entry.pyPkgs?.forEach((x) => env.need("pyPkg", x)); entry.pyHelpers?.forEach((x) => env.need("pyHelper", x)); }
  if (env.lang === "r") { entry.rPkgs?.forEach((x) => env.need("rPkg", x)); entry.rHelpers?.forEach((x) => env.need("rHelper", x)); }
  if (env.lang === "cpp") { entry.cppNeeds?.forEach((x) => env.need("cppNeed", x)); entry.cppHelpers?.forEach((x) => env.need("cppHelper", x)); }
  if (env.lang === "ps") entry.psHelpers?.forEach((x) => env.need("psHelper", x));
  let symLines: string[] = [];
  if (env.lang === "python" && /\{\w+:sym\}/.test(tpl)) {
    const es = Object.values(slots).filter((v): v is Extract<SlotVal, { k: "expr" }> => v.k === "expr").map((v) => v.e);
    const vs = Object.entries(slots).filter(([, v]) => v.k === "var").map(([, v]) => ({ k: "var", n: (v as { n: string }).n } as Expr));
    symLines = env.symDecl([...es, ...vs]);
  }
  const text = tpl.replace(/\{(\w+)(?::(\w+))?\}/g, (all, name: string, mod?: string) => {
    if (name === "out") return env.lang === "ps" ? "$" + out : out;
    if (name === "df" && !slots.df) return env.table();
    const v = slots[name]; if (!v) return entry.optional?.includes(name) ? "" : all;
    switch (v.k) {
      case "expr": return mod === "sym" ? env.sym(v.e) : mod === "txt" ? pretty(v.e) : mod === "raw" ? v.text : env.ex(v.e);
      case "list": return mod === "txt" ? v.text : env.list(v);
      case "var": return env.lang === "ps" && mod !== "txt" ? "$" + v.n : v.n;
      case "num": return String(v.v);
      case "text": return mod === "raw" || mod === "txt" ? v.s : env.str(v.s);
      case "col": return mod === "f" ? env.fname(v.n) : mod === "txt" ? v.n : JSON.stringify(v.n);
      case "cols": return mod === "f" ? v.ns.map((n) => env.fname(n)).join(" + ") : mod === "txt" ? v.ns.join(", ") : env.strs(v.ns);
    }
  });
  return [...symLines, ...text.split("\n")];
}
export const txt = (e: Expr) => emit(e, "text");
