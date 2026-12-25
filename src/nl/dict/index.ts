// Dictionary lookup: sentence -> { entry, slot values }, and the list of everything it knows.
import { Entry, SlotVal, compile, Compiled } from "./core";
import { MATH } from "./math";
import type { Expr } from "../expr";

export const DICT: Entry[] = [...MATH];
export const BY_ID = new Map(DICT.map((e) => [e.id, e]));
let compiled: Compiled[] | null = null;
const all = () => (compiled ??= DICT.flatMap(compile));

export interface DictCtx {
  parse(src: string): Expr | null;               // formula parser (rejects English words)
  vectors: Set<string>; matrices: Set<string>; scalars: Set<string>;
  hasTable: boolean;                              // a table is loaded, so a bare name can be a column
}
export interface DictMatch { entry: Entry; slots: Record<string, SlotVal>; out: string }

const OUT_RE = /\s*,?\s+(?:and\s+)?(?:(?:call|name|store|save|keep|put)\s+(?:it|the result|this|them)\s+(?:as\s+|in\s+|into\s+)?|called\s+|named\s+)([A-Za-z_]\w*)$/i;

export function matchDict(sentence: string, ctx: DictCtx): DictMatch | null {
  let s = sentence.trim().replace(/[.?!]$/, "");
  let out: string | null = null;
  const om = OUT_RE.exec(s); if (om) { out = om[1]; s = s.slice(0, om.index); }
  for (const c of all()) {
    const m = c.re.exec(s); if (!m) continue;
    const slots: Record<string, SlotVal> = {}; let ok = true;
    // a slot can appear in several alternatives; only one of them captured text
    c.names.forEach((n, i) => { if (!ok || m[i + 1] === undefined || slots[n]) return; const v = slotVal(c.entry.slots?.[n] ?? "expr", m[i + 1], ctx); if (v) slots[n] = v; else ok = false; });
    if (!ok) continue;
    for (const [n, d] of Object.entries(c.entry.defaults || {})) if (!slots[n]) { const v = slotVal(c.entry.slots?.[n] ?? "expr", d, ctx); if (v) slots[n] = v; }
    if (c.names.some((n) => !slots[n])) continue;
    return { entry: c.entry, slots, out: out ?? c.entry.outName ?? "result" };
  }
  return null;
}

function slotVal(type: string, raw: string | undefined, ctx: DictCtx): SlotVal | null {
  if (raw == null) return null;
  const t = raw.trim();
  switch (type) {
    case "expr": {
      if (/^[A-Za-z_]\w*$/.test(t) && (ctx.vectors.has(t) || ctx.matrices.has(t))) return null; // a list or matrix, not a number
      const e = ctx.parse(t); return e ? { k: "expr", e, text: t } : null;
    }
    case "var": return /^[A-Za-z_]\w*$/.test(t) ? { k: "var", n: t } : null;
    case "mat": return ctx.matrices.has(t) ? { k: "var", n: t } : null;
    case "int": return /^-?\d+$/.test(t) ? { k: "num", v: parseInt(t, 10) } : null;
    case "num": return /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(t) ? { k: "num", v: parseFloat(t) } : null;
    case "text": case "raw": return t ? { k: "text", s: t } : null;
    case "list": return listVal(t, ctx);
  }
  return null;
}

// "3, 5, 7" / "[1, 2, 3]" / "(1, 2)" / "3 5 7" / a list variable / a table column
function listVal(raw: string, ctx: DictCtx): SlotVal | null {
  let t = raw.trim().replace(/^(the\s+)?(numbers|values|list|vector|data|points?)\s+/i, "");
  const name = /^(?:the\s+)?(?:column\s+)?["']?([A-Za-z_][\w.]*)["']?$/i.exec(t);
  if (name) {
    if (ctx.vectors.has(name[1])) return { k: "list", ref: name[1], text: raw };
    if (ctx.hasTable && !ctx.scalars.has(name[1]) && !ctx.matrices.has(name[1])) return { k: "list", col: name[1], text: raw };
    return null;
  }
  t = t.replace(/^[[(]\s*|\s*[\])]$/g, "");
  const parts = t.split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s+/).filter(Boolean);
  if (parts.length < 2) return null;
  const items: Expr[] = [];
  for (const p of parts) {
    const e = ctx.parse(p); if (!e) return null;
    if (!constOnly(e, ctx)) return null;
    items.push(e);
  }
  return { k: "list", items, text: raw };
}
function constOnly(e: Expr, ctx: DictCtx): boolean {
  switch (e.k) {
    case "num": return true;
    case "var": return e.n === "pi" || e.n === "e" || ctx.scalars.has(e.n);
    case "neg": return constOnly(e.a, ctx);
    case "bin": return constOnly(e.a, ctx) && constOnly(e.b, ctx);
    case "call": return e.args.every((a) => constOnly(a, ctx));
  }
}

/** grouped list for the dictionary panel and DICTIONARY.md */
export function dictionaryGroups(): { title: string; items: { id: string; example: string; patterns: string[]; langs: string }[] }[] {
  const groups = new Map<string, { id: string; example: string; patterns: string[]; langs: string }[]>();
  for (const e of DICT) {
    const langs = [e.py != null || e.fn?.python ? "Py" : "", e.r != null || e.fn?.r ? "R" : "", e.cpp != null || e.fn?.cpp ? "C++" : ""].filter(Boolean).join(" · ");
    if (!groups.has(e.group)) groups.set(e.group, []);
    groups.get(e.group)!.push({ id: e.id, example: e.example, patterns: e.patterns, langs });
  }
  return [...groups].map(([title, items]) => ({ title, items }));
}
