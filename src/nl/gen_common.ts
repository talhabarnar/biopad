import type { Op } from "./ops";
import { Expr, substitute } from "./expr";

export type Unsupported = { unsupported: string };
export type BlockOut = { lines: string[]; note?: string } | Unsupported;
export interface Backend {
  lang: "python" | "r" | "cpp" | "ps"; ext: string; comment: string; packages: Set<string>;
  op(o: Op): BlockOut;
  assemble(blocks: { header: string; out: BlockOut }[]): { code: string; spans: [number, number][] };
}

// replace calls to user functions by their bodies (needed where the code is symbolic: SymPy, R's D(), C++ derivative)
export function inlineFuncs(e: Expr, funcs: Map<string, { params: string[]; body: Expr }>, on: boolean): Expr {
  if (!on || !funcs.size) return e;
  const go = (x: Expr): Expr => {
    if (x.k === "call") { const args = x.args.map(go); const f = funcs.get(x.f); if (f) return go(substitute(f.body, Object.fromEntries(f.params.map((p, i) => [p, args[i] ?? { k: "num", v: 0 }])))); return { ...x, args }; }
    if (x.k === "bin") return { ...x, a: go(x.a), b: go(x.b) };
    if (x.k === "neg") return { k: "neg", a: go(x.a) };
    return x;
  };
  return go(e);
}
export const isIntConst = (e: Expr): boolean => (e.k === "num" && Number.isInteger(e.v)) || (e.k === "neg" && isIntConst(e.a));

// every op, including those nested in loops / ifs
export function walkOps(ops: Op[], f: (o: Op) => void) {
  for (const o of ops) { f(o); if (o.t === "loop" || o.t === "repeat" || o.t === "while") walkOps(o.body, f); if (o.t === "if") { walkOps(o.then, f); if (o.else) walkOps(o.else, f); } }
}
