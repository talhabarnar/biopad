// Math expressions written in words or symbols -> AST -> Python / SymPy / R / C++ source. Includes symbolic derivatives.

export type Expr =
  | { k: "num"; v: number }
  | { k: "var"; n: string }
  | { k: "bin"; op: "+" | "-" | "*" | "/" | "^" | "%"; a: Expr; b: Expr }
  | { k: "neg"; a: Expr }
  | { k: "call"; f: string; args: Expr[] };

export const FUNCS = new Set(["sqrt", "cbrt", "ln", "log", "log10", "log2", "exp", "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "abs", "fact", "floor", "ceil", "round", "gcd", "lcm", "max", "min"]);

// ---------------------------------------------------------------- words -> symbols
export function wordsToMath(s: string): string {
  let t = " " + s + " ";
  const R: [RegExp, string][] = [
    [/\b(the\s+)?square\s+root\s+of\b/gi, " sqrt "], [/\b(the\s+)?cube\s+root\s+of\b/gi, " cbrt "],
    [/\b(the\s+)?natural\s+log(arithm)?\s+of\b/gi, " ln "], [/\b(the\s+)?log(arithm)?\s+base\s+10\s+of\b/gi, " log10 "], [/\b(the\s+)?log(arithm)?\s+base\s+2\s+of\b/gi, " log2 "],
    [/\b(the\s+)?log(arithm)?\s+of\b/gi, " ln "], [/\b(the\s+)?sine\s+of\b/gi, " sin "], [/\b(the\s+)?cosine\s+of\b/gi, " cos "], [/\b(the\s+)?tangent\s+of\b/gi, " tan "],
    [/\b(the\s+)?absolute\s+value\s+of\b/gi, " abs "], [/\b(the\s+)?factorial\s+of\b/gi, " fact "], [/\be\s+to\s+the(\s+power\s+of)?\b/gi, " exp "],
    [/\b(the\s+)?exponential\s+of\b/gi, " exp "], [/\bto\s+the\s+power\s+of\b|\braised\s+to(\s+the\s+power\s+of)?\b|\bto\s+the\b/gi, " ^ "],
    [/\bsquared\b/gi, " ^ 2 "], [/\bcubed\b/gi, " ^ 3 "], [/\bmultiplied\s+by\b|\btimes\b/gi, " * "], [/\bdivided\s+by\b|\bover\b/gi, " / "],
    [/\bplus\b/gi, " + "], [/\bminus\b/gi, " - "], [/\bmodulo\b|\bmod\b/gi, " % "], [/\b(the\s+)?negative\b/gi, " - "],
    [/\bpi\b/gi, " pi "], [/×/g, "*"], [/÷/g, "/"], [/−/g, "-"], [/\*\*/g, "^"], [/\bfactorial\b/gi, " ! "],
  ];
  for (const [re, rep] of R) t = t.replace(re, rep);
  return t.replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------- tokenizer + parser
type Tok = { t: "num" | "id" | "op"; v: string };
function tokenize(s: string): Tok[] {
  const out: Tok[] = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const n = /^(\d+(?:\.\d+)?(?:e[-+]?\d+)?|\.\d+)/i.exec(s.slice(i));
    if (n) { out.push({ t: "num", v: n[1] }); i += n[1].length; continue; }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (id) { out.push({ t: "id", v: id[0] }); i += id[0].length; continue; }
    if ("+-*/^%(),!".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    if (c === "[" || c === "{") { out.push({ t: "op", v: "(" }); i++; continue; }
    if (c === "]" || c === "}") { out.push({ t: "op", v: ")" }); i++; continue; }
    throw new Error(`unexpected '${c}'`);
  }
  return out;
}
export function parseExpr(src: string, userFuncs: Set<string> = new Set()): Expr {
  const toks = tokenize(wordsToMath(src)); let p = 0;
  const peek = () => toks[p]; const isOp = (v: string) => toks[p] && toks[p].t === "op" && toks[p].v === v;
  const expect = (v: string) => { if (!isOp(v)) throw new Error(`expected '${v}'`); p++; };
  const expr = (): Expr => {
    let a = term();
    while (isOp("+") || isOp("-")) { const op = toks[p++].v as "+" | "-"; a = { k: "bin", op, a, b: term() }; }
    return a;
  };
  const startsPrimary = () => { const t = peek(); return !!t && (t.t === "num" || t.t === "id" || (t.t === "op" && t.v === "(")); };
  const term = (): Expr => {
    let a = unary();
    for (;;) {
      if (isOp("*") || isOp("/") || isOp("%")) { const op = toks[p++].v as "*" | "/" | "%"; a = { k: "bin", op, a, b: unary() }; }
      else if (startsPrimary()) a = { k: "bin", op: "*", a, b: power() }; // implicit: 3x, 2(x+1), x y
      else break;
    }
    return a;
  };
  const unary = (): Expr => { if (isOp("-")) { p++; return { k: "neg", a: unary() }; } if (isOp("+")) { p++; return unary(); } return power(); };
  const power = (): Expr => { const b = postfix(); if (isOp("^")) { p++; return { k: "bin", op: "^", a: b, b: unary() }; } return b; };
  const postfix = (): Expr => { let a = primary(); while (isOp("!")) { p++; a = { k: "call", f: "fact", args: [a] }; } return a; };
  const primary = (): Expr => {
    const t = peek(); if (!t) throw new Error("incomplete expression");
    if (t.t === "num") { p++; return { k: "num", v: +t.v }; }
    if (isOp("(")) { p++; const e = expr(); expect(")"); return e; }
    if (t.t === "id") {
      p++; const name = t.v; const lname = name.toLowerCase();
      const fn = FUNCS.has(lname) ? lname : userFuncs.has(name) ? name : null;
      if (fn) {
        if (isOp("(")) { p++; const args: Expr[] = []; if (!isOp(")")) { args.push(expr()); while (isOp(",")) { p++; args.push(expr()); } } expect(")"); return { k: "call", f: fn, args }; }
        return { k: "call", f: fn, args: [power()] }; // "sqrt x" / "sin 2x"
      }
      return { k: "var", n: name };
    }
    throw new Error(`unexpected '${t.v}'`);
  };
  const e = expr();
  if (p < toks.length) throw new Error(`unexpected '${toks[p].v}'`);
  return e;
}
export function tryParse(src: string, userFuncs?: Set<string>): Expr | null { try { return parseExpr(src, userFuncs); } catch { return null; } }
export function vars(e: Expr, out = new Set<string>()): Set<string> {
  if (e.k === "var") { if (e.n !== "pi" && e.n !== "e") out.add(e.n); }
  else if (e.k === "bin") { vars(e.a, out); vars(e.b, out); }
  else if (e.k === "neg") vars(e.a, out);
  else if (e.k === "call") e.args.forEach((a) => vars(a, out));
  return out;
}

// ---------------------------------------------------------------- emitters
export type Dialect = "py" | "sympy" | "r" | "cpp" | "ps" | "text";
const PREC: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 4 };
export function emit(e: Expr, d: Dialect): string {
  const go = (x: Expr, parentPrec = 0, right = false): string => {
    switch (x.k) {
      case "num": return Number.isInteger(x.v) && d === "cpp" && Math.abs(x.v) < 1e15 ? x.v.toFixed(1) : String(x.v);
      case "var":
        if (x.n === "pi") return d === "py" ? "math.pi" : d === "sympy" ? "sp.pi" : d === "r" ? "pi" : d === "cpp" ? "M_PI" : d === "ps" ? "[math]::PI" : "π";
        if (x.n === "e") return d === "py" ? "math.e" : d === "sympy" ? "sp.E" : d === "r" ? "exp(1)" : d === "cpp" ? "M_E" : d === "ps" ? "[math]::E" : "e";
        return d === "ps" && !x.n.startsWith("$") && !x.n.startsWith("{") ? "$" + x.n : x.n;
      case "neg": { const s = "-" + go(x.a, 3); return parentPrec >= 3 ? `(${s})` : s; }
      case "call": return call(x.f, x.args.map((a) => go(a)));
      case "bin": {
        if (x.op === "^") {
          if (d === "cpp") return `std::pow(${go(x.a)}, ${go(x.b)})`;
          if (d === "ps") return `[math]::Pow(${go(x.a)}, ${go(x.b)})`;
          const s = `${go(x.a, 5)}${d === "py" || d === "sympy" ? "**" : "^"}${go(x.b, 4, true)}`;
          return parentPrec > 4 || (parentPrec === 4 && !right) ? `(${s})` : s;
        }
        if (x.op === "%") {
          if (d === "cpp") return `std::fmod(${go(x.a)}, ${go(x.b)})`;
          if (d === "ps") return `(${go(x.a)} % ${go(x.b)})`;
          if (d === "r") { const s = `${go(x.a, 3)} %% ${go(x.b, 3)}`; return parentPrec >= 2 ? `(${s})` : s; }
          if (d === "sympy") return `sp.Mod(${go(x.a)}, ${go(x.b)})`;
        }
        const pr = PREC[x.op];
        const s = `${go(x.a, pr)} ${x.op} ${go(x.b, pr + (x.op === "-" || x.op === "/" ? 1 : 0), true)}`;
        return parentPrec > pr ? `(${s})` : s;
      }
    }
  };
  const call = (f: string, a: string[]): string => {
    const A = a.join(", ");
    if (d === "text") return `${f === "fact" ? "factorial" : f}(${A})`;
    if (d === "py") {
      const m: Record<string, string> = { ln: "math.log", log: "math.log", log10: "math.log10", log2: "math.log2", fact: "math.factorial", abs: "abs", round: "round", max: "max", min: "min", cbrt: "math.cbrt" };
      if (f === "fact") return `math.factorial(int(${A}))`;
      if (f === "gcd" || f === "lcm") return `math.${f}(${a.map((x) => `int(${x})`).join(", ")})`;
      return FUNCS.has(f) ? `${m[f] ?? "math." + f}(${A})` : `${f}(${A})`;
    }
    if (d === "sympy") {
      const m: Record<string, string> = { ln: "sp.log", log: "sp.log", log10: "lambda_log10", fact: "sp.factorial", cbrt: "sp.cbrt", abs: "sp.Abs", ceil: "sp.ceiling", round: "round" };
      if (f === "log10") return `sp.log(${A}, 10)`; if (f === "log2") return `sp.log(${A}, 2)`;
      return FUNCS.has(f) ? `${m[f] ?? "sp." + f}(${A})` : `${f}(${A})`;
    }
    if (d === "ps") {
      const m: Record<string, string> = { sqrt: "Sqrt", ln: "Log", log: "Log", log10: "Log10", exp: "Exp", sin: "Sin", cos: "Cos", tan: "Tan", asin: "Asin", acos: "Acos", atan: "Atan", sinh: "Sinh", cosh: "Cosh", tanh: "Tanh", abs: "Abs", floor: "Floor", ceil: "Ceiling", round: "Round", max: "Max", min: "Min" };
      if (m[f]) return `[math]::${m[f]}(${A})`;
      if (f === "log2") return `([math]::Log(${A}) / [math]::Log(2))`;
      if (f === "cbrt") return `[math]::Pow(${A}, 1 / 3)`;
      if (f === "fact") return `(Get-Factorial (${A}))`;
      if (f === "gcd" || f === "lcm") return `(Get-${f === "gcd" ? "Gcd" : "Lcm"} (${a[0]}) (${a[1]}))`;
      return `(${f} ${a.map((x) => `(${x})`).join(" ")})`;   // a PowerShell function call: f (arg1) (arg2)
    }
    if (d === "r") {
      const m: Record<string, string> = { ln: "log", fact: "factorial", ceil: "ceiling", cbrt: "", gcd: "gcd_", lcm: "lcm_" };
      if (f === "cbrt") return `(${A})^(1/3)`;
      return FUNCS.has(f) ? `${m[f] ?? f}(${A})` : `${f}(${A})`;
    }
    // cpp
    const m: Record<string, string> = { ln: "std::log", log: "std::log", log10: "std::log10", log2: "std::log2", abs: "std::fabs", fact: "factorial", ceil: "std::ceil", floor: "std::floor", round: "std::round", gcd: "std::gcd", lcm: "std::lcm", max: "std::max", min: "std::min" };
    if (f === "gcd" || f === "lcm") return `(double)${m[f]}((long long)(${a[0]}), (long long)(${a[1]}))`;
    return FUNCS.has(f) ? `${m[f] ?? "std::" + f}(${A})` : `${f}(${A})`;
  };
  return go(e);
}

// ---------------------------------------------------------------- symbolic differentiation (used where no CAS exists: C++)
const N = (v: number): Expr => ({ k: "num", v });
const isN = (e: Expr, v?: number) => e.k === "num" && (v === undefined || e.v === v);
export function simplify(e: Expr): Expr {
  if (e.k === "neg") { const a = simplify(e.a); if (a.k === "num") return N(-a.v); if (a.k === "neg") return a.a; return { k: "neg", a }; }
  if (e.k === "call") return { k: "call", f: e.f, args: e.args.map(simplify) };
  if (e.k !== "bin") return e;
  const a = simplify(e.a), b = simplify(e.b);
  if (a.k === "num" && b.k === "num" && e.op !== "%") {
    const v = e.op === "+" ? a.v + b.v : e.op === "-" ? a.v - b.v : e.op === "*" ? a.v * b.v : e.op === "/" ? a.v / b.v : Math.pow(a.v, b.v);
    if (Number.isFinite(v) && (Number.isInteger(v) || e.op !== "/")) return N(v);
  }
  switch (e.op) {
    case "+": if (isN(a, 0)) return b; if (isN(b, 0)) return a; if (b.k === "neg") return simplify({ k: "bin", op: "-", a, b: b.a }); break;
    case "-": if (isN(b, 0)) return a; if (isN(a, 0)) return simplify({ k: "neg", a: b }); if (JSON.stringify(a) === JSON.stringify(b)) return N(0); break;
    case "*": if (isN(a, 0) || isN(b, 0)) return N(0); if (isN(a, 1)) return b; if (isN(b, 1)) return a; if (isN(a, -1)) return simplify({ k: "neg", a: b });
      if (b.k === "num" && a.k !== "num") return { k: "bin", op: "*", a: b, b: a };
      if (a.k === "num" && b.k === "bin" && b.op === "*" && b.a.k === "num") return simplify({ k: "bin", op: "*", a: N(a.v * b.a.v), b: b.b }); break;
    case "/": if (isN(a, 0)) return N(0); if (isN(b, 1)) return a; break;
    case "^": if (isN(b, 0)) return N(1); if (isN(b, 1)) return a; break;
  }
  return { k: "bin", op: e.op, a, b };
}
export function derive(e: Expr, x: string, funcs: Map<string, { params: string[]; body: Expr }> = new Map()): Expr {
  const D = (u: Expr): Expr => derive(u, x, funcs);
  const B = (op: "+" | "-" | "*" | "/" | "^", a: Expr, b: Expr): Expr => ({ k: "bin", op, a, b });
  const C = (f: string, a: Expr): Expr => ({ k: "call", f, args: [a] });
  let r: Expr;
  switch (e.k) {
    case "num": r = N(0); break;
    case "var": r = N(e.n === x ? 1 : 0); break;
    case "neg": r = { k: "neg", a: D(e.a) }; break;
    case "bin": {
      const { a, b } = e;
      if (e.op === "+" || e.op === "-") r = B(e.op, D(a), D(b));
      else if (e.op === "*") r = B("+", B("*", D(a), b), B("*", a, D(b)));
      else if (e.op === "/") r = B("/", B("-", B("*", D(a), b), B("*", a, D(b))), B("^", b, N(2)));
      else if (e.op === "^") {
        if (!vars(b).has(x)) r = B("*", B("*", b, B("^", a, simplify(B("-", b, N(1))))), D(a));
        else r = B("*", e, B("+", B("*", D(b), C("ln", a)), B("/", B("*", b, D(a)), a)));
      } else throw new Error("modulo cannot be differentiated");
      break;
    }
    case "call": {
      const u = e.args[0], du = D(u);
      const user = funcs.get(e.f);
      if (user) { r = D(substitute(user.body, Object.fromEntries(user.params.map((p, i) => [p, e.args[i]])))); break; }
      const g: Record<string, Expr> = {
        sin: C("cos", u), cos: { k: "neg", a: C("sin", u) }, tan: B("/", N(1), B("^", C("cos", u), N(2))), exp: C("exp", u),
        ln: B("/", N(1), u), log: B("/", N(1), u), log10: B("/", N(1), B("*", u, C("ln", N(10)))), log2: B("/", N(1), B("*", u, C("ln", N(2)))),
        sqrt: B("/", N(1), B("*", N(2), C("sqrt", u))), asin: B("/", N(1), C("sqrt", B("-", N(1), B("^", u, N(2))))),
        acos: { k: "neg", a: B("/", N(1), C("sqrt", B("-", N(1), B("^", u, N(2))))) }, atan: B("/", N(1), B("+", N(1), B("^", u, N(2)))),
        sinh: C("cosh", u), cosh: C("sinh", u), tanh: B("-", N(1), B("^", C("tanh", u), N(2))), cbrt: B("/", N(1), B("*", N(3), B("^", C("cbrt", u), N(2)))),
      };
      if (!(e.f in g)) throw new Error(`can't differentiate ${e.f}()`);
      r = B("*", g[e.f], du);
      break;
    }
  }
  return simplify(r);
}
export function substitute(e: Expr, m: Record<string, Expr>): Expr {
  if (e.k === "var") return m[e.n] ?? e;
  if (e.k === "bin") return { ...e, a: substitute(e.a, m), b: substitute(e.b, m) };
  if (e.k === "neg") return { k: "neg", a: substitute(e.a, m) };
  if (e.k === "call") return { ...e, args: e.args.map((a) => substitute(a, m)) };
  return e;
}
export function pretty(e: Expr) { return emit(e, "text").replace(/\*\*/g, "^"); }
