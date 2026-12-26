// Math sentences for the dictionary. Each entry: patterns, an example, and code for Python, R and C++.
import { Entry, helper } from "./core";
import { derive, emit, simplify, vars, pretty, parseExpr, Expr } from "../expr";

const L = (...lines: string[]) => lines.join("\n");
const E = (id: string, group: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "r" | "cpp"> & Partial<Pick<Entry, "ps">>, more: Partial<Entry> = {}): Entry =>
  ({ id, group, patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "scalar", ...code, ...more });
// a scalar result in all three languages: value = formula using placeholders written in each language
const S3 = (label: string, py: string, r: string, cpp: string, ps: string | undefined = cppToPs(cpp)) => ({
  py: L(`{out} = ${py}`, `print(${label}, {out})`),
  r: L(`{out} <- ${r}`, `cat(${label}, {out}, "\\n")`),
  cpp: L(`{out} = ${cpp};`, `show(${label}, {out});`),
  ps: ps === undefined ? undefined : L(`{out} = ${ps}`, `Write-Output (${label} + " " + {out})`),
});
// most one-line C++ formulas read the same in PowerShell once the math calls are renamed
function cppToPs(cpp: string): string | undefined {
  if (!cpp || /\[&\]|[{}]\s*\w+\s*[;=]|std::(vector|hypot|fmod|stoll|to_string|max\b|min\b)|\(double\)|\(long long\)|factorial\(|n_choose_k|norm_|t_p_|chisq_|quantile|v_\w+\(|integrate\(|find_roots|::max|::min/.test(cpp)) return undefined;
  const m: Record<string, string> = { pow: "Pow", sqrt: "Sqrt", fabs: "Abs", log10: "Log10", log: "Log", exp: "Exp", sin: "Sin", cos: "Cos", tan: "Tan", acos: "Acos", asin: "Asin", atan2: "Atan2", atan: "Atan", floor: "Floor", ceil: "Ceiling", round: "Round" };
  let ok = true;
  const out = cpp.replace(/std::(\w+)\(/g, (_a, f: string) => { if (!m[f]) ok = false; return `[math]::${m[f]}(`; }).replace(/\bM_PI\b/g, "[math]::PI").replace(/\bM_E\b/g, "[math]::E");
  return ok ? out : undefined;
}
const Q = (s: string) => JSON.stringify(s);

// ---------------------------------------------------------------- helpers in each language
helper("python", "prime_factors", L(
  "def prime_factors(n):",
  "    n, f, out = int(n), 2, []",
  "    while f * f <= n:",
  "        while n % f == 0:",
  "            out.append(f)",
  "            n //= f",
  "        f += 1",
  "    if n > 1:",
  "        out.append(n)",
  "    return out"));
helper("r", "prime_factors", L(
  "prime_factors <- function(n) {",
  "  out <- c(); f <- 2",
  "  while (f * f <= n) { while (n %% f == 0) { out <- c(out, f); n <- n %/% f }; f <- f + 1 }",
  "  if (n > 1) out <- c(out, n)",
  "  out",
  "}"));
helper("cpp", "prime_factors", L(
  "static std::vector<double> prime_factors(double x) {",
  "    long long n = (long long)x; std::vector<double> out;",
  "    for (long long f = 2; f * f <= n; ++f) while (n % f == 0) { out.push_back((double)f); n /= f; }",
  "    if (n > 1) out.push_back((double)n);",
  "    return out;",
  "}"));
helper("cpp", "comb", L(
  "static double n_choose_k(double n, double k) { if (k < 0 || k > n) return 0; double r = 1; for (int i = 1; i <= (int)k; ++i) r = r * (n - k + i) / i; return std::round(r); }"));
helper("cpp", "quantile", L(
  "static double quantile(std::vector<double> v, double p) {",
  "    // same method as R's default (type 7) and NumPy's default",
  "    std::sort(v.begin(), v.end()); if (v.empty()) return NAN;",
  "    double h = (v.size() - 1) * p; size_t lo = (size_t)std::floor(h), hi = (size_t)std::ceil(h);",
  "    return v[lo] + (h - lo) * (v[hi] - v[lo]);",
  "}"));
helper("cpp", "rk4", L(
  "static void rk4(const std::function<double(double, double)>& f, double x, double y, double x_end, int steps = 1000) {",
  "    double h = (x_end - x) / steps;",
  "    for (int i = 1; i <= steps; ++i) {",
  "        double k1 = f(x, y), k2 = f(x + h / 2, y + h * k1 / 2), k3 = f(x + h / 2, y + h * k2 / 2), k4 = f(x + h, y + h * k3);",
  "        y += h * (k1 + 2 * k2 + 2 * k3 + k4) / 6; x += h;",
  "        if (i % (steps / 10) == 0) std::cout << \"x = \" << x << \"  y = \" << std::setprecision(10) << y << \"\\n\";",
  "    }",
  "}"));
helper("python", "rk4", L(
  "def rk4(f, x, y, x_end, steps=1000):",
  "    \"\"\"Runge-Kutta 4: solve dy/dx = f(x, y) step by step.\"\"\"",
  "    h = (x_end - x) / steps",
  "    for i in range(1, steps + 1):",
  "        k1 = f(x, y)",
  "        k2 = f(x + h / 2, y + h * k1 / 2)",
  "        k3 = f(x + h / 2, y + h * k2 / 2)",
  "        k4 = f(x + h, y + h * k3)",
  "        y += h * (k1 + 2 * k2 + 2 * k3 + k4) / 6",
  "        x += h",
  "        if i % (steps // 10) == 0:",
  "            print(\"x =\", round(x, 6), \" y =\", y)",
  "    return y"));
helper("r", "rk4", L(
  "rk4 <- function(f, x, y, x_end, steps = 1000) {",
  "  # Runge-Kutta 4: solve dy/dx = f(x, y) step by step",
  "  h <- (x_end - x) / steps",
  "  for (i in seq_len(steps)) {",
  "    k1 <- f(x, y); k2 <- f(x + h / 2, y + h * k1 / 2); k3 <- f(x + h / 2, y + h * k2 / 2); k4 <- f(x + h, y + h * k3)",
  "    y <- y + h * (k1 + 2 * k2 + 2 * k3 + k4) / 6; x <- x + h",
  "    if (i %% (steps / 10) == 0) cat(\"x =\", round(x, 6), \" y =\", y, \"\\n\")",
  "  }",
  "  y",
  "}"));
helper("cpp", "linsolve2", L(
  "// a linear equation f(x, y) = 0 is a*x + b*y + c = 0; read a, b, c by evaluating f",
  "static void solve_two_linear(const std::function<double(double, double)>& f, const std::function<double(double, double)>& g) {",
  "    double c1 = f(0, 0), a1 = f(1, 0) - c1, b1 = f(0, 1) - c1, c2 = g(0, 0), a2 = g(1, 0) - c2, b2 = g(0, 1) - c2;",
  "    double d = a1 * b2 - a2 * b1;",
  "    if (std::fabs(d) < 1e-12) { std::cout << \"no single solution (the lines are parallel or the same)\\n\"; return; }",
  "    std::cout << \"x = \" << (-c1 * b2 + c2 * b1) / d << \", y = \" << (-a1 * c2 + a2 * c1) / d << \"\\n\";",
  "}"));
helper("r", "linsolve2", L(
  "solve_two_linear <- function(f, g) {",
  "  # a linear equation f(x, y) = 0 is a*x + b*y + c = 0; read a, b, c by evaluating f",
  "  c1 <- f(0, 0); a1 <- f(1, 0) - c1; b1 <- f(0, 1) - c1; c2 <- g(0, 0); a2 <- g(1, 0) - c2; b2 <- g(0, 1) - c2",
  "  s <- solve(matrix(c(a1, b1, a2, b2), 2, byrow = TRUE), c(-c1, -c2))",
  "  cat(\"x =\", s[1], \", y =\", s[2], \"\\n\")",
  "}"));

// ---------------------------------------------------------------- formula helpers for derivative-based entries
const ex = (s: Record<string, any>, k: string): Expr => s[k].e;
const vn = (s: Record<string, any>, k: string, d = "x"): string => (s[k] ? s[k].n : d);
const lang = (e: Expr, l: "python" | "r" | "cpp") => emit(e, l === "python" ? "py" : l);
const dOf = (e: Expr, v: string) => simplify(derive(e, v));
const varsOf = (e: Expr) => [...vars(e)].filter((x) => x !== "pi" && x !== "e").sort();

const unit = (id: string, from: string, to: string, py: string, r: string, cpp: string, ex: string, extra: string[] = []): Entry =>
  E(id, "Units & money", [`(convert )?{a} ${from} (to|in) ${to}`, ...extra], ex, S3(Q(`${to}:`), py, r, cpp));

const G_LAB = "Lab calculations";
export const MATH: Entry[] = [
  // ============================================================ Arithmetic
  E("percent_of", "Arithmetic", ["{p}( percent|%) of {x}"], "15 percent of 80", S3(Q("{p:txt}% of {x:txt} ="), "{p} / 100 * {x}", "{p} / 100 * {x}", "{p} / 100.0 * {x}")),
  E("what_percent", "Arithmetic", ["what percent(age)? of {b} is {a}", "what percent is {a} of {b}", "{a} as a percent(age)? of {b}"], "what percent of 80 is 12",
    S3(Q("percent:"), "{a} / {b} * 100", "{a} / {b} * 100", "{a} / {b} * 100.0")),
  E("percent_change", "Arithmetic", ["percent(age)? change from {a} to {b}", "percent(age)? (increase|decrease) from {a} to {b}"], "percent change from 40 to 50",
    S3(Q("percent change:"), "({b} - {a}) / abs({a}) * 100", "({b} - {a}) / abs({a}) * 100", "({b} - {a}) / std::fabs({a}) * 100.0")),
  E("ratio", "Arithmetic", ["ratio of {a} to {b}"], "ratio of 3 to 4", S3(Q("ratio:"), "{a} / {b}", "{a} / {b}", "{a} / {b}")),
  E("reciprocal", "Arithmetic", ["reciprocal of {a}", "inverse of the number {a}"], "reciprocal of 8", S3(Q("reciprocal:"), "1 / ({a})", "1 / ({a})", "1.0 / ({a})")),
  E("absval", "Arithmetic", ["absolute value of {a}"], "absolute value of -7.5", S3(Q("absolute value:"), "abs({a})", "abs({a})", "std::fabs({a})")),
  E("intdiv", "Arithmetic", ["integer division of {a} by {b}", "{a} divided by {b} rounded down", "whole number part of {a} divided by {b}"], "integer division of 17 by 5",
    S3(Q("quotient:"), "({a}) // ({b})", "({a}) %/% ({b})", "std::floor(({a}) / ({b}))")),
  E("remainder", "Arithmetic", ["remainder (of|when) {a} (is )?(divided by|by) {b}", "{a} mod {b}"], "remainder of 17 divided by 5",
    S3(Q("remainder:"), "({a}) % ({b})", "({a}) %% ({b})", "std::fmod({a}, {b})")),
  E("nthroot", "Arithmetic", ["{k}(th|st|nd|rd) root of {a}"], "4th root of 81", S3(Q("root:"), "({a}) ** (1 / {k})", "({a})^(1 / {k})", "std::pow({a}, 1.0 / {k})"), { slots: { k: "int" } }),
  E("logbase", "Arithmetic", ["log(arithm)? base {b} of {a}", "log(arithm)? of {a} (in|with|to) base {b}"], "log base 2 of 1024",
    S3(Q("log:"), "math.log({a}, {b})", "log({a}, base = {b})", "std::log({a}) / std::log({b})"), { pyImports: ["import math"] }),
  E("roundnum", "Arithmetic", ["round {a} to {d} (decimal places|decimals|digits|places)", "{a} rounded to {d} (decimal places|decimals|digits|places)"], "round 3.14159 to 2 decimal places",
    S3(Q("rounded:"), "round({a}, {d})", "round({a}, {d})", "std::round(({a}) * std::pow(10.0, {d})) / std::pow(10.0, {d})"), { slots: { d: "int" } }),
  E("floor", "Arithmetic", ["floor of {a}", "{a} rounded down"], "floor of 7.8", S3(Q("floor:"), "math.floor({a})", "floor({a})", "std::floor({a})"), { pyImports: ["import math"] }),
  E("ceiling", "Arithmetic", ["ceiling of {a}", "{a} rounded up"], "ceiling of 7.2", S3(Q("ceiling:"), "math.ceil({a})", "ceiling({a})", "std::ceil({a})"), { pyImports: ["import math"] }),
  E("average2", "Arithmetic", ["average of {a} and {b}", "mean of {a} and {b}"], "average of 7 and 10", S3(Q("average:"), "({a} + {b}) / 2", "({a} + {b}) / 2", "({a} + {b}) / 2.0")),
  E("sqdiff", "Arithmetic", ["difference between {a} and {b}"], "difference between 12 and 30", S3(Q("difference:"), "abs({a} - {b})", "abs({a} - {b})", "std::fabs({a} - {b})")),

  // ============================================================ Numbers
  E("prime_factors", "Numbers", ["prime factori(s|z)ation of {n}", "prime factors of {n}", "factori(s|z)e {n} into primes"], "prime factors of 360",
    { py: L("{out} = prime_factors({n})", "print(\"prime factors:\", {out})"), r: L("{out} <- prime_factors({n})", "cat(\"prime factors:\", {out}, \"\\n\")"), cpp: L("{out} = prime_factors({n});", "show_vec(\"prime factors:\", {out});") },
    { out: "vector", pyHelpers: ["prime_factors"], rHelpers: ["prime_factors"], cppHelpers: ["prime_factors"] }),
  E("divisors", "Numbers", ["(divisors|factors) of {n}", "what divides {n}"], "divisors of 36",
    { py: L("{out} = [d for d in range(1, int({n}) + 1) if int({n}) % d == 0]", "print(\"divisors:\", {out})"), r: L("{out} <- which({n} %% seq_len({n}) == 0)", "cat(\"divisors:\", {out}, \"\\n\")"),
      cpp: L("{out}.clear(); for (long long d = 1; d <= (long long)({n}); ++d) if ((long long)({n}) % d == 0) {out}.push_back((double)d);", "show_vec(\"divisors:\", {out}, 1000);") }, { out: "vector" }),
  E("digit_sum", "Numbers", ["sum of (the )?digits (of|in) {n}", "digit sum of {n}"], "sum of the digits of 98765",
    S3(Q("sum of digits:"), "sum(int(c) for c in str(abs(int({n}))))", "sum(as.integer(strsplit(as.character(abs({n})), \"\")[[1]]))", "[&] { double s = 0; for (char c : std::to_string((long long)std::fabs({n}))) s += c - '0'; return s; }()")),
  E("num_digits", "Numbers", ["number of digits (of|in) {n}", "how many digits (does )?{n} (has|have)"], "number of digits in 2 to the power of 100",
    S3(Q("digits:"), "len(str(abs(int({n}))))", "nchar(format(abs({n}), scientific = FALSE))", "std::floor(std::log10(std::max(1.0, std::fabs({n})))) + 1")),
  E("to_binary", "Numbers", ["(convert )?{n} (to|in) binary", "binary (of|for) {n}"], "convert 42 to binary",
    { py: "print({n:txt}, \"in binary:\", bin(int({n}))[2:])", r: "cat({n:txt}, \"in binary:\", paste(rev(as.integer(intToBits({n}))[1:max(1, floor(log2(max(1, {n}))) + 1)]), collapse = \"\"), \"\\n\")",
      cpp: "{ long long v = (long long)({n}); std::string b; do { b = char('0' + (v & 1)) + b; v >>= 1; } while (v > 0); std::cout << \"in binary: \" << b << \"\\n\"; }" }, { out: "none" }),
  E("to_hex", "Numbers", ["(convert )?{n} (to|in) hex(adecimal)?", "hex(adecimal)? (of|for) {n}"], "convert 255 to hex",
    { py: "print({n:txt}, \"in hex:\", hex(int({n}))[2:].upper())", r: "cat({n:txt}, \"in hex:\", toupper(as.hexmode({n})), \"\\n\")", cpp: "std::cout << \"in hex: \" << std::hex << std::uppercase << (long long)({n}) << std::dec << \"\\n\";" }, { out: "none" }),
  E("from_binary", "Numbers", ["(convert )?binary {b} to decimal", "decimal value of binary {b}"], "convert binary 101101 to decimal",
    S3(Q("decimal:"), "int(\"{b}\", 2)", "strtoi(\"{b}\", base = 2)", "(double)std::stoll(\"{b}\", nullptr, 2)"), { slots: { b: "int" } }),
  E("comb", "Numbers", ["{n} choose {k}", "combinations of {k} (from|out of) {n}", "number of ways to choose {k} (from|out of) {n}", "how many ways (are there )?to (choose|pick) {k} (from|out of) {n}", "binomial coefficient of {n} and {k}"], "10 choose 3",
    S3(Q("combinations:"), "math.comb(int({n}), int({k}))", "choose({n}, {k})", "n_choose_k({n}, {k})"), { pyImports: ["import math"], cppHelpers: ["comb"] }),
  E("perm", "Numbers", ["permutations of {k} (from|out of) {n}", "{n} permute {k}", "number of ways to arrange {k} (from|out of) {n}"], "permutations of 3 from 10",
    S3(Q("permutations:"), "math.perm(int({n}), int({k}))", "factorial({n}) / factorial({n} - {k})", "factorial({n}) / factorial({n} - {k})"), { pyImports: ["import math"], cppNeeds: ["fact"] }),
  E("perfect_square", "Numbers", ["is {n} a perfect square"], "is 144 a perfect square",
    { py: "print({n:txt}, \"is a perfect square\" if math.isqrt(int({n})) ** 2 == int({n}) else \"is not a perfect square\")", r: "cat({n:txt}, if (round(sqrt({n}))^2 == {n}) \"is a perfect square\" else \"is not a perfect square\", \"\\n\")",
      cpp: "std::cout << (std::pow(std::round(std::sqrt({n})), 2) == ({n}) ? \"a perfect square\\n\" : \"not a perfect square\\n\");" }, { out: "none", pyImports: ["import math"] }),
  E("divisible", "Numbers", ["is {a} divisible by {b}", "does {b} divide {a}"], "is 91 divisible by 7",
    { py: "print({a:txt}, \"is divisible by\" if ({a}) % ({b}) == 0 else \"is not divisible by\", {b:txt})", r: "cat({a:txt}, if (({a}) %% ({b}) == 0) \"is divisible by\" else \"is not divisible by\", {b:txt}, \"\\n\")",
      cpp: "std::cout << (std::fmod({a}, {b}) == 0 ? \"divisible\\n\" : \"not divisible\\n\");" }, { out: "none" }),
  E("gcd2", "Numbers", ["(gcd|greatest common divisor|highest common factor|hcf) of {a} and {b}"], "greatest common divisor of 84 and 36",
    S3(Q("gcd:"), "math.gcd(int({a}), int({b}))", "{ x <- {a}; y <- {b}; while (y > 0) { t <- y; y <- x %% y; x <- t }; x }", "(double)std::gcd((long long)({a}), (long long)({b}))"), { pyImports: ["import math"], cppNeeds: ["gcd"] }),
  E("lcm2", "Numbers", ["(lcm|least common multiple|lowest common multiple) of {a} and {b}"], "least common multiple of 4 and 6",
    S3(Q("lcm:"), "math.lcm(int({a}), int({b}))", "{ x <- {a}; y <- {b}; while (y > 0) { t <- y; y <- x %% y; x <- t }; {a} * {b} / x }", "(double)std::lcm((long long)({a}), (long long)({b}))"), { pyImports: ["import math"], cppNeeds: ["gcd"] }),
  E("nth_prime", "Numbers", ["{k}(th|st|nd|rd) prime [number]"], "10th prime",
    { py: L("count, n = 0, 1", "while count < {k}:", "    n += 1", "    if n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1)):", "        count += 1", "{out} = n", "print(\"prime number {k}:\", {out})"),
      r: L("count <- 0; n <- 1", "while (count < {k}) { n <- n + 1; if (n == 2 || all(n %% 2:max(2, floor(sqrt(n))) != 0)) count <- count + 1 }", "{out} <- n", "cat(\"prime number {k}:\", {out}, \"\\n\")"),
      cpp: L("{ int count = 0; long long n = 1; while (count < {k}) { ++n; bool p = true; for (long long d = 2; d * d <= n; ++d) if (n % d == 0) { p = false; break; } if (p) ++count; } {out} = (double)n; }", "show(\"prime number {k}:\", {out});") }, { slots: { k: "int" } }),
  E("first_primes", "Numbers", ["first {k} primes", "first {k} prime numbers"], "first 12 primes",
    { py: L("{out} = []", "n = 1", "while len({out}) < {k}:", "    n += 1", "    if all(n % d for d in range(2, int(n ** 0.5) + 1)):", "        {out}.append(n)", "print({out})"),
      r: L("{out} <- c(); n <- 1", "while (length({out}) < {k}) { n <- n + 1; if (n == 2 || all(n %% 2:max(2, floor(sqrt(n))) != 0)) {out} <- c({out}, n) }", "print({out})"),
      cpp: L("{out}.clear(); for (long long n = 2; (int){out}.size() < {k}; ++n) { bool p = true; for (long long d = 2; d * d <= n; ++d) if (n % d == 0) { p = false; break; } if (p) {out}.push_back((double)n); }", "show_vec(\"primes:\", {out}, 1000);") },
    { out: "vector", outName: "primes", slots: { k: "int" } }),
  E("square_numbers", "Numbers", ["first {k} (square|squared) numbers", "first {k} squares"], "first 10 square numbers",
    { py: L("{out} = [i * i for i in range(1, {k} + 1)]", "print({out})"), r: L("{out} <- (1:{k})^2", "print({out})"), cpp: L("{out}.clear(); for (int i = 1; i <= {k}; ++i) {out}.push_back((double)i * i);", "show_vec(\"squares:\", {out}, 1000);") }, { out: "vector", outName: "squares", slots: { k: "int" } }),
  E("triangular", "Numbers", ["first {k} triangular numbers"], "first 10 triangular numbers",
    { py: L("{out} = [i * (i + 1) // 2 for i in range(1, {k} + 1)]", "print({out})"), r: L("{out} <- cumsum(1:{k})", "print({out})"), cpp: L("{out}.clear(); for (int i = 1; i <= {k}; ++i) {out}.push_back(i * (i + 1) / 2.0);", "show_vec(\"triangular numbers:\", {out}, 1000);") }, { out: "vector", outName: "triangular", slots: { k: "int" } }),
  E("collatz", "Numbers", ["collatz sequence (of|for|from|starting at) {n}"], "collatz sequence of 27",
    { py: L("n = int({n})", "{out} = [n]", "while n != 1:", "    n = n // 2 if n % 2 == 0 else 3 * n + 1", "    {out}.append(n)", "print(len({out}) - 1, \"steps:\", {out})"),
      r: L("n <- {n}; {out} <- n", "while (n != 1) { n <- if (n %% 2 == 0) n / 2 else 3 * n + 1; {out} <- c({out}, n) }", "cat(length({out}) - 1, \"steps:\", {out}, \"\\n\")"),
      cpp: L("{ long long n = (long long)({n}); {out} = {(double)n}; while (n != 1) { n = n % 2 == 0 ? n / 2 : 3 * n + 1; {out}.push_back((double)n); } }", "show_vec(\"collatz:\", {out}, 1000);") }, { out: "vector", outName: "collatz" }),

  // ============================================================ Lists & descriptive statistics
  ...([
    ["sum", "(sum|total) of {xs}", "sum of 4, 8, 15, 16, 23, 42", "sum({xs})", "sum({xs})", "v_sum({xs})", "({xs} | Measure-Object -Sum).Sum"],
    ["product", "product of {xs}", "product of 2, 3, 4", "math.prod({xs})", "prod({xs})", "[&] { double p = 1; for (double x : {xs}) p *= x; return p; }()"],
    ["mean", "(mean|average) of {xs}", "mean of 4, 8, 15, 16, 23, 42", "statistics.mean({xs})", "mean({xs})", "v_mean({xs})", "({xs} | Measure-Object -Average).Average"],
    ["median", "median of {xs}", "median of 3, 1, 4, 1, 5, 9", "statistics.median({xs})", "median({xs})", "v_median({xs})", "(Get-Median {xs})"],
    ["mode", "mode of {xs}", "mode of 1, 2, 2, 3, 3, 3", "statistics.mode({xs})", "{ t <- table({xs}); as.numeric(names(t)[which.max(t)]) }", "[&] { auto v = {xs}; std::sort(v.begin(), v.end()); double best = v[0]; size_t run = 0, bestRun = 0; for (size_t i = 0; i < v.size(); ++i) { run = (i && v[i] == v[i - 1]) ? run + 1 : 1; if (run > bestRun) { bestRun = run; best = v[i]; } } return best; }()"],
    ["sd", "(standard deviation|sd) of {xs}", "standard deviation of 2, 4, 4, 4, 5, 5, 7, 9", "statistics.stdev({xs})", "sd({xs})", "v_sd({xs})", "(Get-StdDev {xs})"],
    ["var", "variance of {xs}", "variance of 2, 4, 4, 4, 5, 5, 7, 9", "statistics.variance({xs})", "var({xs})", "v_var({xs})", "(Get-Variance {xs})"],
    ["max", "(maximum|max|largest|biggest) (value )?(of|in) {xs}", "largest of 3, 17, 8", "max({xs})", "max({xs})", "v_max({xs})", "({xs} | Measure-Object -Maximum).Maximum"],
    ["min", "(minimum|min|smallest) (value )?(of|in) {xs}", "smallest of 3, 17, 8", "min({xs})", "min({xs})", "v_min({xs})", "({xs} | Measure-Object -Minimum).Minimum"],
    ["range", "range of {xs}", "range of 3, 17, 8", "max({xs}) - min({xs})", "diff(range({xs}))", "v_max({xs}) - v_min({xs})", "(({xs} | Measure-Object -Maximum).Maximum - ({xs} | Measure-Object -Minimum).Minimum)"],
    ["gmean", "geometric mean of {xs}", "geometric mean of 2, 8, 4", "statistics.geometric_mean({xs})", "exp(mean(log({xs})))", "[&] { double s = 0; auto v = {xs}; for (double x : v) s += std::log(x); return std::exp(s / v.size()); }()"],
    ["hmean", "harmonic mean of {xs}", "harmonic mean of 40, 60", "statistics.harmonic_mean({xs})", "1 / mean(1 / {xs})", "[&] { double s = 0; auto v = {xs}; for (double x : v) s += 1 / x; return v.size() / s; }()"],
    ["count", "(how many numbers (are )?in|count of|length of|number of values in) {xs}", "how many numbers in 3, 5, 7, 9", "len({xs})", "length({xs})", "(double)({xs}).size()", "@({xs}).Count"],
    ["sem", "standard error (of the mean )?of {xs}", "standard error of 5, 7, 8, 9, 10", "statistics.stdev({xs}) / math.sqrt(len({xs}))", "sd({xs}) / sqrt(length({xs}))", "v_sd({xs}) / std::sqrt((double)({xs}).size())"],
    ["cv", "coefficient of variation of {xs}", "coefficient of variation of 5, 7, 8, 9, 10", "statistics.stdev({xs}) / statistics.mean({xs}) * 100", "sd({xs}) / mean({xs}) * 100", "v_sd({xs}) / v_mean({xs}) * 100"],
    ["iqr", "(iqr|interquartile range) of {xs}", "interquartile range of 1, 3, 5, 7, 9, 11", "float(np.percentile({xs}, 75) - np.percentile({xs}, 25))", "IQR({xs})", "quantile({xs}, 0.75) - quantile({xs}, 0.25)"],
  ] as unknown as [string, string, string, string, string, string, string?][]).map(([id, pat, ex, py, r, cpp, ps]) => E("list_" + id, "Lists & summaries", [pat], ex, S3(Q(id === "sem" ? "standard error:" : id === "cv" ? "coefficient of variation (%):" : id === "iqr" ? "IQR:" : id + ":"), py, r, cpp, ps ?? undefined),
    { slots: { xs: "list" }, psHelpers: ps && /Get-/.test(ps) ? ["stats"] : [], pyImports: [/statistics\./.test(py) && "import statistics", /math\./.test(py) && "import math", /np\./.test(py) && "import numpy as np"].filter((x): x is string => !!x), pyPkgs: /np\./.test(py) ? ["numpy"] : [], cppNeeds: ["stats"], cppHelpers: /quantile/.test(cpp) ? ["quantile"] : [] })),
  E("percentile", "Lists & summaries", ["{p}(th|st|nd|rd) percentile of {xs}"], "90th percentile of 2, 4, 6, 8, 10, 12",
    S3(Q("percentile:"), "float(np.percentile({xs}, {p}))", "unname(quantile({xs}, {p} / 100))", "quantile({xs}, {p} / 100.0)"), { slots: { xs: "list" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], cppHelpers: ["quantile"] }),
  E("quartiles", "Lists & summaries", ["quartiles of {xs}", "five number summary of {xs}"], "quartiles of 1, 3, 5, 7, 9, 11, 13",
    { py: L("{out} = np.percentile({xs}, [0, 25, 50, 75, 100]).tolist()", "print(\"min, Q1, median, Q3, max:\", {out})"), r: L("{out} <- quantile({xs})", "print({out})"),
      cpp: L("{out} = {quantile({xs}, 0), quantile({xs}, 0.25), quantile({xs}, 0.5), quantile({xs}, 0.75), quantile({xs}, 1)};", "show_vec(\"min, Q1, median, Q3, max:\", {out});") },
    { out: "vector", outName: "quartiles", slots: { xs: "list" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], cppHelpers: ["quantile"] }),
  E("cumsum", "Lists & summaries", ["(cumulative sum|running total) of {xs}"], "cumulative sum of 1, 2, 3, 4, 5",
    { py: L("{out} = list(itertools.accumulate({xs}))", "print({out})"), r: L("{out} <- cumsum({xs})", "print({out})"), cpp: L("{out} = {xs}; for (size_t i = 1; i < {out}.size(); ++i) {out}[i] += {out}[i - 1];", "show_vec(\"cumulative sum:\", {out});") },
    { out: "vector", outName: "cumulative", slots: { xs: "list" }, pyImports: ["import itertools"] }),
  E("sortlist", "Lists & summaries", ["sort {xs} [in ascending order|ascending]", "put {xs} in order"], "sort 5, 3, 9, 1",
    { py: L("{out} = sorted({xs})", "print({out})"), r: L("{out} <- sort({xs})", "print({out})"), cpp: L("{out} = {xs}; std::sort({out}.begin(), {out}.end());", "show_vec(\"sorted:\", {out});") }, { out: "vector", outName: "sorted_values", slots: { xs: "list" } }),
  E("sortdesc", "Lists & summaries", ["sort {xs} (descending|in descending order|from largest to smallest|largest first)"], "sort 5, 3, 9, 1 descending",
    { py: L("{out} = sorted({xs}, reverse=True)", "print({out})"), r: L("{out} <- sort({xs}, decreasing = TRUE)", "print({out})"), cpp: L("{out} = {xs}; std::sort({out}.rbegin(), {out}.rend());", "show_vec(\"sorted:\", {out});") }, { out: "vector", outName: "sorted_values", slots: { xs: "list" } }),
  E("reverselist", "Lists & summaries", ["reverse (the order of )?{xs}"], "reverse 1, 2, 3, 4",
    { py: L("{out} = list({xs})[::-1]", "print({out})"), r: L("{out} <- rev({xs})", "print({out})"), cpp: L("{out} = {xs}; std::reverse({out}.begin(), {out}.end());", "show_vec(\"reversed:\", {out});") }, { out: "vector", outName: "reversed_values", slots: { xs: "list" } }),
  E("zscores", "Lists & summaries", ["z(-| )?scores (of|for) {xs}", "standardi(s|z)e {xs}"], "z-scores of 2, 4, 4, 4, 5, 5, 7, 9",
    { py: L("m, s = statistics.mean({xs}), statistics.stdev({xs})", "{out} = [(x - m) / s for x in {xs}]", "print({out})"), r: L("{out} <- as.numeric(scale({xs}))", "print({out})"),
      cpp: L("{ auto v = {xs}; double m = v_mean(v), s = v_sd(v); {out}.clear(); for (double x : v) {out}.push_back((x - m) / s); }", "show_vec(\"z-scores:\", {out});") },
    { out: "vector", outName: "z", slots: { xs: "list" }, pyImports: ["import statistics"], cppNeeds: ["stats"] }),
  E("normalize", "Lists & summaries", ["normali(s|z)e {xs}", "rescale {xs} to (0 to 1|0-1|between 0 and 1)", "min(-| )max scale {xs}"], "normalize 10, 20, 15, 30",
    { py: L("lo, hi = min({xs}), max({xs})", "{out} = [(x - lo) / (hi - lo) for x in {xs}]", "print({out})"), r: L("{out} <- ({xs} - min({xs})) / diff(range({xs}))", "print({out})"),
      cpp: L("{ auto v = {xs}; double lo = v_min(v), hi = v_max(v); {out}.clear(); for (double x : v) {out}.push_back((x - lo) / (hi - lo)); }", "show_vec(\"normalized:\", {out});") },
    { out: "vector", outName: "scaled", slots: { xs: "list" }, cppNeeds: ["stats"] }),
  E("weighted_mean", "Lists & summaries", ["weighted (average|mean) of {xs} with weights {ws}"], "weighted average of 80, 90, 70 with weights 0.5, 0.3, 0.2",
    S3(Q("weighted mean:"), "sum(x * w for x, w in zip({xs}, {ws})) / sum({ws})", "weighted.mean({xs}, {ws})", "[&] { auto v = {xs}; auto w = {ws}; double s = 0, t = 0; for (size_t i = 0; i < v.size(); ++i) { s += v[i] * w[i]; t += w[i]; } return s / t; }()"), { slots: { xs: "list", ws: "list" } }),
  E("covariance", "Lists & summaries", ["covariance (of|between) {xs} and {ys}"], "covariance of 1, 2, 3, 4 and 2, 4, 5, 9",
    S3(Q("covariance:"), "statistics.covariance({xs}, {ys})", "cov({xs}, {ys})", "[&] { auto a = {xs}; auto b = {ys}; double ma = v_mean(a), mb = v_mean(b), s = 0; for (size_t i = 0; i < a.size(); ++i) s += (a[i] - ma) * (b[i] - mb); return s / (a.size() - 1); }()"),
    { slots: { xs: "list", ys: "list" }, pyImports: ["import statistics"], cppNeeds: ["stats"] }),
  E("conf_int", "Lists & summaries", ["{c}% confidence interval (for|of) (the mean of )?{xs}", "confidence interval (for|of) (the mean of )?{xs}"], "95% confidence interval for the mean of 5.1, 4.9, 5.6, 5.8, 6.0, 5.4",
    { py: L("data = {xs}", "m, se = statistics.mean(data), statistics.stdev(data) / math.sqrt(len(data))", "t = stats.t.ppf(1 - (1 - {c} / 100) / 2, len(data) - 1)", "{out} = [float(m - t * se), float(m + t * se)]", "print(\"mean\", m, \"confidence interval:\", {out})"),
      r: L("{out} <- t.test({xs}, conf.level = {c} / 100)$conf.int", "cat(\"mean\", mean({xs}), \"confidence interval:\", {out}, \"\\n\")"), cpp: undefined },
    { out: "vector", outName: "ci", slots: { xs: "list", c: "num" }, defaults: { c: "95" }, pyImports: ["import math", "import statistics", "from scipy import stats"], pyPkgs: ["scipy"], why: "C++ has no t-distribution quantile built in. Switch to Python or R." }),

  // ============================================================ Sequences & vectors
  E("arith_seq", "Sequences & vectors", ["arithmetic sequence (starting at|from|with first term) {a} (with|and) (common )?difference {d} (for|with) {k} terms"], "arithmetic sequence starting at 3 with difference 4 for 10 terms",
    { py: L("{out} = [{a} + i * {d} for i in range({k})]", "print({out})"), r: L("{out} <- {a} + (0:({k} - 1)) * {d}", "print({out})"), cpp: L("{out}.clear(); for (int i = 0; i < {k}; ++i) {out}.push_back({a} + i * {d});", "show_vec(\"sequence:\", {out}, 1000);") }, { out: "vector", outName: "sequence", slots: { k: "int" } }),
  E("geom_seq", "Sequences & vectors", ["geometric sequence (starting at|from|with first term) {a} (with|and) (common )?ratio {q} (for|with) {k} terms"], "geometric sequence starting at 2 with ratio 3 for 8 terms",
    { py: L("{out} = [{a} * {q} ** i for i in range({k})]", "print({out})"), r: L("{out} <- {a} * {q}^(0:({k} - 1))", "print({out})"), cpp: L("{out}.clear(); for (int i = 0; i < {k}; ++i) {out}.push_back({a} * std::pow({q}, i));", "show_vec(\"sequence:\", {out}, 1000);") }, { out: "vector", outName: "sequence", slots: { k: "int" } }),
  E("dot", "Sequences & vectors", ["dot product of {xs} and {ys}", "scalar product of {xs} and {ys}"], "dot product of [1, 2, 3] and [4, 5, 6]",
    S3(Q("dot product:"), "sum(a * b for a, b in zip({xs}, {ys}))", "sum({xs} * {ys})", "[&] { auto a = {xs}; auto b = {ys}; double s = 0; for (size_t i = 0; i < a.size(); ++i) s += a[i] * b[i]; return s; }()"), { slots: { xs: "list", ys: "list" } }),
  E("cross", "Sequences & vectors", ["cross product of {xs} and {ys}", "vector product of {xs} and {ys}"], "cross product of [1, 0, 0] and [0, 1, 0]",
    { py: L("a, b = {xs}, {ys}", "{out} = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]", "print({out})"),
      r: L("a <- {xs}; b <- {ys}", "{out} <- c(a[2] * b[3] - a[3] * b[2], a[3] * b[1] - a[1] * b[3], a[1] * b[2] - a[2] * b[1])", "print({out})"),
      cpp: L("{ auto a = {xs}; auto b = {ys}; {out} = {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}; }", "show_vec(\"cross product:\", {out});") }, { out: "vector", outName: "cross", slots: { xs: "list", ys: "list" } }),
  E("norm", "Sequences & vectors", ["(norm|length|magnitude) of (the )?vector {xs}", "(norm|magnitude) of {xs}"], "magnitude of the vector [3, 4, 12]",
    S3(Q("length:"), "math.sqrt(sum(x * x for x in {xs}))", "sqrt(sum({xs}^2))", "[&] { double s = 0; for (double x : {xs}) s += x * x; return std::sqrt(s); }()"), { slots: { xs: "list" }, pyImports: ["import math"] }),
  E("angle_vec", "Sequences & vectors", ["angle between (the vectors )?{xs} and {ys}"], "angle between [1, 0] and [1, 1]",
    S3(Q("angle (degrees):"), "math.degrees(math.acos(sum(a * b for a, b in zip({xs}, {ys})) / (math.hypot(*{xs}) * math.hypot(*{ys}))))", "acos(sum({xs} * {ys}) / (sqrt(sum({xs}^2)) * sqrt(sum({ys}^2)))) * 180 / pi",
      "[&] { auto a = {xs}; auto b = {ys}; double d = 0, na = 0, nb = 0; for (size_t i = 0; i < a.size(); ++i) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return std::acos(d / std::sqrt(na * nb)) * 180 / M_PI; }()"), { slots: { xs: "list", ys: "list" }, pyImports: ["import math"] }),
  E("distance", "Sequences & vectors", ["distance (between|from) {xs} (and|to) {ys}"], "distance between (1, 2) and (4, 6)",
    S3(Q("distance:"), "math.dist({xs}, {ys})", "sqrt(sum(({xs} - {ys})^2))", "[&] { auto a = {xs}; auto b = {ys}; double s = 0; for (size_t i = 0; i < a.size(); ++i) s += (a[i] - b[i]) * (a[i] - b[i]); return std::sqrt(s); }()"), { slots: { xs: "list", ys: "list" }, pyImports: ["import math"] }),
  E("midpoint", "Sequences & vectors", ["midpoint (of|between) {xs} and {ys}"], "midpoint of (1, 2) and (4, 6)",
    { py: L("{out} = [(a + b) / 2 for a, b in zip({xs}, {ys})]", "print(\"midpoint:\", {out})"), r: L("{out} <- ({xs} + {ys}) / 2", "cat(\"midpoint:\", {out}, \"\\n\")"),
      cpp: L("{ auto a = {xs}; auto b = {ys}; {out}.clear(); for (size_t i = 0; i < a.size(); ++i) {out}.push_back((a[i] + b[i]) / 2); }", "show_vec(\"midpoint:\", {out});") }, { out: "vector", outName: "midpoint", slots: { xs: "list", ys: "list" } }),
  E("slope2", "Sequences & vectors", ["slope (of the line )?(between|through) {xs} and {ys}", "(equation of the )?line through {xs} and {ys}"], "line through (1, 2) and (3, 8)",
    { py: L("(x1, y1), (x2, y2) = {xs}, {ys}", "slope = (y2 - y1) / (x2 - x1)", "intercept = y1 - slope * x1", "print(\"slope:\", slope, \" line: y =\", slope, \"* x +\", intercept)"),
      r: L("p <- {xs}; q <- {ys}", "slope <- (q[2] - p[2]) / (q[1] - p[1]); intercept <- p[2] - slope * p[1]", "cat(\"slope:\", slope, \" line: y =\", slope, \"* x +\", intercept, \"\\n\")"),
      cpp: "{ auto p = {xs}; auto q = {ys}; double slope = (q[1] - p[1]) / (q[0] - p[0]), b = p[1] - slope * p[0]; std::cout << \"slope: \" << slope << \"  line: y = \" << slope << \" * x + \" << b << \"\\n\"; }" },
    { out: "none", slots: { xs: "list", ys: "list" } }),

  // ============================================================ Geometry
  ...([
    ["circle_area", ["area of [a] circle (with|of) radius {r}", "circle area (with )?radius {r}"], "area of a circle with radius 3", "math.pi * {r} ** 2", "pi * {r}^2", "M_PI * std::pow({r}, 2)", "area:"],
    ["circle_area_d", ["area of [a] circle (with|of) diameter {d}"], "area of a circle with diameter 10", "math.pi * ({d} / 2) ** 2", "pi * ({d} / 2)^2", "M_PI * std::pow({d} / 2.0, 2)", "area:"],
    ["circumference", ["circumference of [a] circle (with|of) radius {r}", "perimeter of [a] circle (with|of) radius {r}"], "circumference of a circle with radius 3", "2 * math.pi * {r}", "2 * pi * {r}", "2 * M_PI * {r}", "circumference:"],
    ["rect_area", ["area of [a] rectangle (with width {w} and height {h}|{w} by {h})", "area of [a] {w} by {h} rectangle"], "area of a rectangle 4 by 7", "{w} * {h}", "{w} * {h}", "{w} * {h}", "area:"],
    ["rect_perim", ["perimeter of [a] rectangle (with width {w} and height {h}|{w} by {h})"], "perimeter of a rectangle 4 by 7", "2 * ({w} + {h})", "2 * ({w} + {h})", "2.0 * ({w} + {h})", "perimeter:"],
    ["square_area", ["area of [a] square (with|of) side {s}"], "area of a square with side 5", "{s} ** 2", "{s}^2", "std::pow({s}, 2)", "area:"],
    ["tri_area", ["area of [a] triangle (with|of) base {b} and height {h}"], "area of a triangle with base 6 and height 4", "{b} * {h} / 2", "{b} * {h} / 2", "{b} * {h} / 2.0", "area:"],
    ["heron", ["area of [a] triangle (with|of) sides {a}, {b}(,| and) {c}"], "area of a triangle with sides 3, 4 and 5", "(lambda s: math.sqrt(s * (s - {a}) * (s - {b}) * (s - {c})))(({a} + {b} + {c}) / 2)", "{ s <- ({a} + {b} + {c}) / 2; sqrt(s * (s - {a}) * (s - {b}) * (s - {c})) }", "[&] { double s = ({a} + {b} + {c}) / 2.0; return std::sqrt(s * (s - {a}) * (s - {b}) * (s - {c})); }()", "area:"],
    ["trapezoid", ["area of [a] trapezoid with (sides|bases) {a} and {b} and height {h}"], "area of a trapezoid with bases 3 and 5 and height 4", "({a} + {b}) / 2 * {h}", "({a} + {b}) / 2 * {h}", "({a} + {b}) / 2.0 * {h}", "area:"],
    ["sphere_vol", ["volume of [a] sphere (with|of) radius {r}"], "volume of a sphere with radius 2", "4 / 3 * math.pi * {r} ** 3", "4 / 3 * pi * {r}^3", "4.0 / 3.0 * M_PI * std::pow({r}, 3)", "volume:"],
    ["sphere_area", ["surface area of [a] sphere (with|of) radius {r}"], "surface area of a sphere with radius 2", "4 * math.pi * {r} ** 2", "4 * pi * {r}^2", "4.0 * M_PI * std::pow({r}, 2)", "surface area:"],
    ["cube_vol", ["volume of [a] cube (with|of) side {s}"], "volume of a cube with side 3", "{s} ** 3", "{s}^3", "std::pow({s}, 3)", "volume:"],
    ["box_vol", ["volume of [a] (box|cuboid|rectangular prism) {a} by {b} by {c}"], "volume of a box 2 by 3 by 4", "{a} * {b} * {c}", "{a} * {b} * {c}", "{a} * {b} * {c}", "volume:"],
    ["cyl_vol", ["volume of [a] cylinder (with|of) radius {r} and height {h}"], "volume of a cylinder with radius 2 and height 5", "math.pi * {r} ** 2 * {h}", "pi * {r}^2 * {h}", "M_PI * std::pow({r}, 2) * {h}", "volume:"],
    ["cyl_area", ["surface area of [a] cylinder (with|of) radius {r} and height {h}"], "surface area of a cylinder with radius 2 and height 5", "2 * math.pi * {r} * ({r} + {h})", "2 * pi * {r} * ({r} + {h})", "2 * M_PI * {r} * ({r} + {h})", "surface area:"],
    ["cone_vol", ["volume of [a] cone (with|of) radius {r} and height {h}"], "volume of a cone with radius 2 and height 6", "math.pi * {r} ** 2 * {h} / 3", "pi * {r}^2 * {h} / 3", "M_PI * std::pow({r}, 2) * {h} / 3.0", "volume:"],
    ["hypot", ["hypotenuse (of|with legs|for sides) {a} and {b}"], "hypotenuse of 3 and 4", "math.hypot({a}, {b})", "sqrt({a}^2 + {b}^2)", "std::hypot({a}, {b})", "hypotenuse:"],
    ["leg", ["(other side|missing side|leg) of [a] right triangle with hypotenuse {c} and (side|leg) {a}"], "other side of a right triangle with hypotenuse 13 and side 5", "math.sqrt({c} ** 2 - {a} ** 2)", "sqrt({c}^2 - {a}^2)", "std::sqrt({c} * {c} - {a} * {a})", "other side:"],
    ["deg2rad", ["(convert )?{d} degrees (to|in) radians"], "convert 180 degrees to radians", "math.radians({d})", "{d} * pi / 180", "{d} * M_PI / 180.0", "radians:"],
    ["rad2deg", ["(convert )?{r} radians (to|in) degrees"], "convert pi/2 radians to degrees", "math.degrees({r})", "{r} * 180 / pi", "{r} * 180.0 / M_PI", "degrees:"],
    ["sin_deg", ["(sin|sine) of {d} degrees"], "sine of 30 degrees", "math.sin(math.radians({d}))", "sin({d} * pi / 180)", "std::sin({d} * M_PI / 180.0)", "sin:"],
    ["cos_deg", ["(cos|cosine) of {d} degrees"], "cosine of 60 degrees", "math.cos(math.radians({d}))", "cos({d} * pi / 180)", "std::cos({d} * M_PI / 180.0)", "cos:"],
    ["tan_deg", ["(tan|tangent) of {d} degrees"], "tangent of 45 degrees", "math.tan(math.radians({d}))", "tan({d} * pi / 180)", "std::tan({d} * M_PI / 180.0)", "tan:"],
  ] as const).map(([id, pats, exm, py, r, cpp, label]) => E(id, "Geometry & trigonometry", [...pats], exm, S3(Q(label), py, r, cpp), { pyImports: /math\./.test(py) ? ["import math"] : [] })),

  // ============================================================ Algebra
  E("quadratic", "Algebra", ["(solve the )?quadratic (equation )?(with )?a = {a},? b = {b},? (and )?c = {c}"], "quadratic with a = 1, b = -3, c = 2",
    { py: L("a, b, c = {a}, {b}, {c}", "disc = b * b - 4 * a * c", "print(\"discriminant:\", disc)", "root = cmath.sqrt(disc)", "{out} = [(-b + root) / (2 * a), (-b - root) / (2 * a)]", "print(\"roots:\", *[r.real if r.imag == 0 else r for r in {out}])"),
      r: L("a <- {a}; b <- {b}; c <- {c}", "disc <- b^2 - 4 * a * c", "cat(\"discriminant:\", disc, \"\\n\")", "{out} <- (-b + c(1, -1) * sqrt(as.complex(disc))) / (2 * a)", "cat(\"roots:\", format(if (disc >= 0) Re({out}) else {out}), \"\\n\")"),
      cpp: L("{ double a = {a}, b = {b}, c = {c}, d = b * b - 4 * a * c;", "  std::cout << \"discriminant: \" << d << \"\\n\";", "  if (d >= 0) std::cout << \"roots: \" << (-b + std::sqrt(d)) / (2 * a) << \" \" << (-b - std::sqrt(d)) / (2 * a) << \"\\n\";", "  else std::cout << \"roots: \" << -b / (2 * a) << \" ± \" << std::sqrt(-d) / (2 * a) << \"i\\n\"; }") },
    { out: "none", outName: "roots", pyImports: ["import cmath"] }),
  E("vertex", "Algebra", ["vertex of (the parabola )?(with )?a = {a},? b = {b},? (and )?c = {c}"], "vertex of the parabola with a = 2, b = -8, c = 3",
    { py: L("x0 = -({b}) / (2 * {a})", "print(\"vertex: x =\", x0, \", y =\", {a} * x0 ** 2 + {b} * x0 + {c})"), r: L("x0 <- -({b}) / (2 * {a})", "cat(\"vertex: x =\", x0, \", y =\", {a} * x0^2 + {b} * x0 + {c}, \"\\n\")"),
      cpp: "{ double x0 = -({b}) / (2.0 * {a}); std::cout << \"vertex: x = \" << x0 << \", y = \" << {a} * x0 * x0 + {b} * x0 + {c} << \"\\n\"; }" }, { out: "none" }),
  E("poly_roots", "Algebra", ["roots of (the )?polynomial (with coefficients )?{xs}", "zeros of (the )?polynomial (with coefficients )?{xs}"], "roots of the polynomial with coefficients 1, -6, 11, -6",
    { py: L("{out} = np.roots({xs})", "print(\"roots:\", np.real_if_close({out}))"), r: L("{out} <- polyroot(rev({xs}))  # polyroot wants the constant first", "print(zapsmall({out}))"), cpp: undefined },
    { out: "none", outName: "roots", slots: { xs: "list" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], why: "Polynomial roots need a numeric library in C++. Switch to Python or R, or use \"Solve ... = 0\" for real roots." }),
  E("system2", "Algebra", ["solve {e1} and {e2} (together|simultaneously)", "solve the (system|equations) {e1} and {e2}", "(simultaneous|system of) equations {e1} and {e2}"], "solve x + y = 10 and x - y = 2 together",
    {
      py: undefined, r: undefined, cpp: undefined,
    },
    {
      out: "none", slots: { e1: "raw", e2: "raw" },
      fn: {
        python: (s) => { const [a, b] = eqs(s); return L(`x, y = sp.symbols("x y")`, `print(sp.solve([sp.Eq(${emit(a[0], "sympy")}, ${emit(a[1], "sympy")}), sp.Eq(${emit(b[0], "sympy")}, ${emit(b[1], "sympy")})], [x, y]))`); },
        r: (s) => { const [a, b] = eqs(s); return `solve_two_linear(function(x, y) (${emit(a[0], "r")}) - (${emit(a[1], "r")}), function(x, y) (${emit(b[0], "r")}) - (${emit(b[1], "r")}))`; },
        cpp: (s) => { const [a, b] = eqs(s); return `solve_two_linear([](double x, double y) { return (${emit(a[0], "cpp")}) - (${emit(a[1], "cpp")}); }, [](double x, double y) { return (${emit(b[0], "cpp")}) - (${emit(b[1], "cpp")}); });`; },
      },
      pyImports: ["import sympy as sp"], pyPkgs: ["sympy"], rHelpers: ["linsolve2"], cppHelpers: ["linsolve2"], cppNeeds: ["calc"],
    }),
  E("partial_frac", "Algebra", ["partial fractions (of|for) {f}", "decompose {f} into partial fractions"], "partial fractions of 1/(x^2 - 1)",
    { py: L("print(\"partial fractions:\", sp.apart({f:sym}))"), r: undefined, cpp: undefined }, { out: "none", pyImports: ["import sympy as sp"], pyPkgs: ["sympy"], why: "Partial fractions need computer algebra: switch to Python (SymPy)." }),
  E("evaluate_at", "Algebra", ["(evaluate|value of) {f} (at|when|for) {v} = {a}", "(evaluate|value of) {f} (when|for|with) {v} (is|equals) {a}"], "evaluate x^2 + 3x - 4 at x = 2",
    {}, { slots: { v: "var" }, fn: {
      python: (s) => L(`${vn(s, "v")} = ${lang(ex(s, "a"), "python")}`, `{out} = ${lang(ex(s, "f"), "python")}`, `print(${Q(pretty(ex(s, "f")))}, "at ${vn(s, "v")} =", ${vn(s, "v")}, "is", {out})`),
      r: (s) => L(`${vn(s, "v")} <- ${lang(ex(s, "a"), "r")}`, `{out} <- ${lang(ex(s, "f"), "r")}`, `cat(${Q(pretty(ex(s, "f")))}, "at ${vn(s, "v")} =", ${vn(s, "v")}, "is", {out}, "\\n")`),
      cpp: (s) => L(`{out} = [&](double ${vn(s, "v")}) { return ${lang(ex(s, "f"), "cpp")}; }(${lang(ex(s, "a"), "cpp")});`, `show(${Q(pretty(ex(s, "f")) + " =")}, {out});`),
    }, pyImports: ["import math"] }),

  // ============================================================ Calculus
  E("partial", "Calculus", ["partial derivative of {f} with respect to {v}", "d\\({f}\\)/d{v}"], "partial derivative of x^2*y + sin(y) with respect to y",
    {}, { slots: { v: "var" }, out: "none", fn: {
      python: () => L(`print("∂/∂{v} =", sp.diff({f:sym}, {v}))`),
      r: (s) => L(`print(D(quote(${lang(ex(s, "f"), "r")}), "${vn(s, "v")}"))`),
      cpp: (s) => `std::cout << ${Q(`∂/∂${vn(s, "v")} = ` + pretty(dOf(ex(s, "f"), vn(s, "v"))))} << "\\n";  // worked out by BioPad`,
    }, pyImports: ["import sympy as sp"], pyPkgs: ["sympy"] }),
  E("gradient", "Calculus", ["gradient of {f}"], "gradient of x^2*y + y^3",
    {}, { out: "none", fn: {
      python: (s) => L(`f = {f:sym}`, `print("gradient:", [sp.diff(f, v) for v in (${varsOf(ex(s, "f")).join(", ")},)])`),
      r: (s) => L(`f <- quote(${lang(ex(s, "f"), "r")})`, ...varsOf(ex(s, "f")).map((v) => `cat("d/d${v}:", deparse(D(f, "${v}")), "\\n")`)),
      cpp: (s) => varsOf(ex(s, "f")).map((v) => `std::cout << ${Q(`d/d${v}: ${pretty(dOf(ex(s, "f"), v))}`)} << "\\n";`).join("\n"),
    }, pyImports: ["import sympy as sp"], pyPkgs: ["sympy"] }),
  E("hessian", "Calculus", ["hessian (matrix )?of {f}"], "hessian of x^3 + x*y^2",
    {}, { out: "none", fn: {
      python: (s) => L(`print(sp.hessian({f:sym}, (${varsOf(ex(s, "f")).join(", ")},)))`),
      r: (s) => { const vs = varsOf(ex(s, "f")); return L(`f <- quote(${lang(ex(s, "f"), "r")})`, `vars <- c(${vs.map(Q).join(", ")})`, `h <- outer(vars, vars, Vectorize(function(a, b) deparse(D(D(f, a), b))))`, `dimnames(h) <- list(vars, vars)`, `print(noquote(h))`); },
      cpp: (s) => { const f = ex(s, "f"), vs = varsOf(f); return vs.map((a) => `std::cout << ${Q(vs.map((b) => pretty(dOf(dOf(f, a), b))).join("    "))} << "\\n";`).join("\n"); },
    }, pyImports: ["import sympy as sp"], pyPkgs: ["sympy"] }),
  E("taylor", "Calculus", ["(taylor|power) series (of|for) {f} (around|at|about|near) {v} = {a} (up to|to|of) order {k}", "(taylor|power) series (of|for) {f} (around|at|about|near) {v} = {a}", "maclaurin series (of|for) {f} (up to|to|of) order {k}", "maclaurin series (of|for) {f}"], "taylor series of exp(x) around x = 0 up to order 5",
    {}, { slots: { v: "var", k: "int" }, defaults: { v: "x", a: "0", k: "5" }, out: "none", fn: {
      python: (s) => L(`print(sp.series({f:sym}, ${vn(s, "v")}, ${emit(ex(s, "a"), "sympy")}, ${(s.k as any).v + 1}))`),
      r: (s) => { const v = vn(s, "v"); return L(`f <- quote(${lang(ex(s, "f"), "r")}); a <- ${lang(ex(s, "a"), "r")}`, `terms <- c(); d <- f`, `for (k in 0:${(s.k as any).v}) {`, `  coef <- eval(d, list(${v} = a)) / factorial(k)`, `  if (abs(coef) > 1e-12) terms <- c(terms, if (k == 0) format(coef) else paste0(format(coef), " * (${v} - ", a, ")^", k))`, `  d <- D(d, "${v}")`, `}`, `cat(paste(terms, collapse = " + "), "\\n")`); },
      cpp: (s) => { const v = vn(s, "v"); let d = ex(s, "f"); const lines = [`{ double a = ${lang(ex(s, "a"), "cpp")}; std::cout << "Taylor series:";`]; for (let k = 0; k <= (s.k as any).v; k++) { lines.push(`  std::cout << " + " << [&](double ${v}) { return ${lang(d, "cpp")}; }(a) / factorial(${k}) << " * (${v} - " << a << ")^${k}";`); d = dOf(d, v); } lines.push(`  std::cout << "\\n"; }`); return lines.join("\n"); },
    }, pyImports: ["import sympy as sp"], pyPkgs: ["sympy"], cppNeeds: ["fact"] }),
  E("tangent", "Calculus", ["tangent line (to|of) {f} at {v} = {a}", "equation of the tangent (to|of) {f} at {v} = {a}"], "tangent line to x^3 - 2x at x = 1",
    {}, { slots: { v: "var" }, out: "none", fn: {
      python: (s) => L(`f = {f:sym}`, `slope = sp.diff(f, ${vn(s, "v")}).subs(${vn(s, "v")}, ${emit(ex(s, "a"), "sympy")})`, `y0 = f.subs(${vn(s, "v")}, ${emit(ex(s, "a"), "sympy")})`, `print("tangent: y =", sp.expand(slope * (${vn(s, "v")} - ${emit(ex(s, "a"), "sympy")}) + y0))`),
      r: (s) => { const v = vn(s, "v"); return L(`f <- quote(${lang(ex(s, "f"), "r")}); a <- ${lang(ex(s, "a"), "r")}`, `slope <- eval(D(f, "${v}"), list(${v} = a)); y0 <- eval(f, list(${v} = a))`, `cat("tangent: y =", slope, "* ${v} +", y0 - slope * a, "\\n")`); },
      cpp: (s) => { const v = vn(s, "v"); return L(`{ double a = ${lang(ex(s, "a"), "cpp")};`, `  double slope = [&](double ${v}) { return ${lang(dOf(ex(s, "f"), v), "cpp")}; }(a), y0 = [&](double ${v}) { return ${lang(ex(s, "f"), "cpp")}; }(a);`, `  std::cout << "tangent: y = " << slope << " * ${v} + " << y0 - slope * a << "\\n"; }`); },
    }, pyImports: ["import sympy as sp"], pyPkgs: ["sympy"] }),
  E("extrema", "Calculus", ["(critical points|stationary points|extrema|turning points|local (maximum|minimum|max|min)s?) of {f}", "(maximum|minimum) of {f}"], "critical points of x^3 - 3x",
    {}, { out: "none", fn: {
      python: () => L(`f = {f:sym}`, `fx = sp.diff(f, x)`, `for p in sp.solve(fx, x):`, `    if p.is_real:`, `        kind = sp.diff(fx, x).subs(x, p)`, `        print("x =", p, " f(x) =", f.subs(x, p), " ", "minimum" if kind > 0 else "maximum" if kind < 0 else "flat point")`),
      r: (s) => { const d = dOf(ex(s, "f"), "x"), d2 = dOf(d, "x"); return L(`fx <- function(x) ${lang(d, "r")}`, `for (p in find_roots(fx)) {`, `  k <- (function(x) ${lang(d2, "r")})(p)`, `  cat("x =", p, " f(x) =", (function(x) ${lang(ex(s, "f"), "r")})(p), " ", if (k > 0) "minimum" else if (k < 0) "maximum" else "flat point", "\\n")`, `}`); },
      cpp: (s) => { const d = dOf(ex(s, "f"), "x"), d2 = dOf(d, "x"); return L(`for (double p : find_roots([](double x) { return ${lang(d, "cpp")}; })) {`, `    double k = [](double x) { return ${lang(d2, "cpp")}; }(p);`, `    std::cout << "x = " << p << "  f(x) = " << [](double x) { return ${lang(ex(s, "f"), "cpp")}; }(p) << "  " << (k > 0 ? "minimum" : k < 0 ? "maximum" : "flat point") << "\\n";`, `}`); },
    }, pyImports: ["import sympy as sp"], pyPkgs: ["sympy"], rHelpers: ["solve"], cppNeeds: ["calc"] }),
  E("area_between", "Calculus", ["area between {f} and {g} from {a} to {b}"], "area between x^2 and x from 0 to 1",
    S3(Q("area:"), "integrate.quad(lambda x: abs(({f}) - ({g})), {a}, {b}, limit=200)[0]", "integrate(function(x) abs(({f}) - ({g})), {a}, {b})$value", "integrate([&](double x) { return std::fabs(({f}) - ({g})); }, {a}, {b})"),
    { pyImports: ["import math", "from scipy import integrate"], pyPkgs: ["scipy"], cppNeeds: ["calc"] }),
  E("double_integral", "Calculus", ["double integral of {f} (for|over|with) {v} from {a} to {b} and {w} from {c} to {d}"], "double integral of x*y for x from 0 to 1 and y from 0 to 2",
    {}, { slots: { v: "var", w: "var" }, fn: {
      python: (s) => L(`{out} = sp.integrate({f:sym}, (${vn(s, "v")}, ${emit(ex(s, "a"), "sympy")}, ${emit(ex(s, "b"), "sympy")}), (${vn(s, "w")}, ${emit(ex(s, "c"), "sympy")}, ${emit(ex(s, "d"), "sympy")}))`, `print("double integral =", {out}, "≈", sp.N({out}))`),
      r: (s) => L(`inner <- function(${vn(s, "w")}) sapply(${vn(s, "w")}, function(${vn(s, "w")}) integrate(function(${vn(s, "v")}) sapply(${vn(s, "v")}, function(${vn(s, "v")}) ${lang(ex(s, "f"), "r")}), ${lang(ex(s, "a"), "r")}, ${lang(ex(s, "b"), "r")})$value)`, `{out} <- integrate(inner, ${lang(ex(s, "c"), "r")}, ${lang(ex(s, "d"), "r")})$value`, `cat("double integral =", {out}, "\\n")`),
      cpp: (s) => L(`{out} = integrate([&](double ${vn(s, "w")}) { return integrate([&](double ${vn(s, "v")}) { return ${lang(ex(s, "f"), "cpp")}; }, ${lang(ex(s, "a"), "cpp")}, ${lang(ex(s, "b"), "cpp")}, 400); }, ${lang(ex(s, "c"), "cpp")}, ${lang(ex(s, "d"), "cpp")}, 400);`, `show("double integral =", {out});`),
    }, pyImports: ["import sympy as sp"], pyPkgs: ["sympy"], cppNeeds: ["calc"] }),
  E("ode", "Calculus", ["solve dy/dx = {f} (with|from|starting at|where) y\\({a}\\) = {b} (to|until|up to) x = {c}", "solve the differential equation dy/dx = {f} (with|from|starting at|where) y\\({a}\\) = {b} (to|until|up to) x = {c}"], "solve dy/dx = x - y with y(0) = 1 to x = 2",
    S3(Q("y at the end:"), "rk4(lambda x, y: {f}, {a}, {b}, {c})", "rk4(function(x, y) {f}, {a}, {b}, {c})", "[&] { double y_end = 0; rk4([&](double x, double y) { return {f}; }, {a}, {b}, {c}); return y_end; }()"),
    { pyHelpers: ["rk4"], rHelpers: ["rk4"], cppHelpers: ["rk4"], cppNeeds: ["calc"], pyImports: ["import math"],
      fn: { cpp: (s) => L(`rk4([&](double x, double y) { return ${lang(ex(s, "f"), "cpp")}; }, ${lang(ex(s, "a"), "cpp")}, ${lang(ex(s, "b"), "cpp")}, ${lang(ex(s, "c"), "cpp")});`) }, out: "scalar", outName: "y_end" }),
  E("newton", "Calculus", ["newton'?s method (for|on) {f} (starting at|from|with) {v} = {a}", "newton'?s method (for|on) {f} (starting at|from) {a}"], "newton's method for x^3 - 2x - 5 starting at 2",
    {}, { slots: { v: "var" }, fn: {
      python: (s) => { const v = vn(s, "v"); return L(`${v} = ${lang(ex(s, "a"), "python")}`, `for step in range(50):`, `    change = (${lang(ex(s, "f"), "python")}) / (${lang(dOf(ex(s, "f"), v), "python")})`, `    ${v} -= change`, `    if abs(change) < 1e-12:`, `        break`, `{out} = ${v}`, `print("root:", {out}, "after", step + 1, "steps")`); },
      r: (s) => { const v = vn(s, "v"); return L(`${v} <- ${lang(ex(s, "a"), "r")}`, `for (step in 1:50) {`, `  change <- (${lang(ex(s, "f"), "r")}) / (${lang(dOf(ex(s, "f"), v), "r")})`, `  ${v} <- ${v} - change`, `  if (abs(change) < 1e-12) break`, `}`, `{out} <- ${v}`, `cat("root:", format({out}, digits = 15), "after", step, "steps\\n")`); },
      cpp: (s) => { const v = vn(s, "v"); return L(`{ double ${v} = ${lang(ex(s, "a"), "cpp")};`, `  for (int step = 0; step < 50; ++step) { double change = (${lang(ex(s, "f"), "cpp")}) / (${lang(dOf(ex(s, "f"), v), "cpp")}); ${v} -= change; if (std::fabs(change) < 1e-12) break; }`, `  {out} = ${v}; }`, `show("root:", {out});`); },
    }, pyImports: ["import math"], outName: "root" }),
  E("bisect", "Calculus", ["root of {f} between {a} and {b}", "zero of {f} between {a} and {b}"], "root of cos(x) - x between 0 and 1",
    S3(Q("root:"), "optimize.brentq(lambda x: {f}, {a}, {b})", "uniroot(function(x) {f}, c({a}, {b}), tol = 1e-12)$root", "[&] { auto r = find_roots([&](double x) { return {f}; }, {a}, {b}); return r.empty() ? NAN : r[0]; }()"),
    { pyImports: ["import math", "from scipy import optimize"], pyPkgs: ["scipy"], cppNeeds: ["calc"], outName: "root" }),
  E("infinite_sum", "Calculus", ["sum of {f} for {v} from {a} to infinity", "infinite sum of {f} for {v} from {a}"], "sum of 1/n^2 for n from 1 to infinity",
    {}, { slots: { v: "var" }, out: "none", fn: {
      python: (s) => L(`total = sp.summation({f:sym}, (${vn(s, "v")}, ${emit(ex(s, "a"), "sympy")}, sp.oo))`, `print("sum =", total, "≈", sp.N(total))`),
      r: (s) => L(`terms <- sapply(${lang(ex(s, "a"), "r")}:1e6, function(${vn(s, "v")}) ${lang(ex(s, "f"), "r")})`, `cat("sum ≈", sum(terms), "(first million terms)\\n")`),
      cpp: (s) => L(`{ double total = 0; for (double ${vn(s, "v")} = ${lang(ex(s, "a"), "cpp")}; ${vn(s, "v")} < 1e6 + ${lang(ex(s, "a"), "cpp")}; ${vn(s, "v")} += 1) total += ${lang(ex(s, "f"), "cpp")};`, `  show("sum ≈ (first million terms)", total); }`),
    }, pyImports: ["import sympy as sp"], pyPkgs: ["sympy"] }),
  E("num_deriv_table", "Calculus", ["table of (values of )?{f} (for|from) {v} = {a} to {b} (step|in steps of|every) {h}", "table of (values of )?{f} from {a} to {b} (step|in steps of|every) {h}"], "table of x^2 - 1 from 0 to 2 step 0.5",
    {}, { slots: { v: "var" }, defaults: { v: "x" }, out: "none", fn: {
      python: (s) => { const v = vn(s, "v"); return L(`${v} = ${lang(ex(s, "a"), "python")}`, `while ${v} <= ${lang(ex(s, "b"), "python")} + 1e-9:`, `    print(round(${v}, 10), ${lang(ex(s, "f"), "python")}, sep="\\t")`, `    ${v} += ${lang(ex(s, "h"), "python")}`); },
      r: (s) => { const v = vn(s, "v"); return L(`${v} <- seq(${lang(ex(s, "a"), "r")}, ${lang(ex(s, "b"), "r")}, by = ${lang(ex(s, "h"), "r")})`, `print(data.frame(${v} = ${v}, value = ${lang(ex(s, "f"), "r")}))`); },
      cpp: (s) => { const v = vn(s, "v"); return `for (double ${v} = ${lang(ex(s, "a"), "cpp")}; ${v} <= ${lang(ex(s, "b"), "cpp")} + 1e-9; ${v} += ${lang(ex(s, "h"), "cpp")}) std::cout << ${v} << "\\t" << ${lang(ex(s, "f"), "cpp")} << "\\n";`; },
    }, pyImports: ["import math"] }),

  // ============================================================ Matrices
  E("identity", "Matrices", ["{k} by {k2} identity matrix", "identity matrix (of size|with size|size) {k}"], "identity matrix of size 3",
    { py: L("{out} = np.eye({k})", "print({out})"), r: L("{out} <- diag({k})", "print({out})"), cpp: L("{out} = Mat({k}, std::vector<double>({k}, 0)); for (int i = 0; i < {k}; ++i) {out}[i][i] = 1;", "print_mat({out});") },
    { out: "matrix", outName: "I", slots: { k: "int", k2: "int" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], cppNeeds: ["mat"] }),
  E("zeros", "Matrices", ["{k} by {m} matrix of (zeros|zeroes)", "(zero|zeros) matrix of size {k} by {m}"], "3 by 2 matrix of zeros",
    { py: L("{out} = np.zeros(({k}, {m}))", "print({out})"), r: L("{out} <- matrix(0, {k}, {m})", "print({out})"), cpp: L("{out} = Mat({k}, std::vector<double>({m}, 0));", "print_mat({out});") },
    { out: "matrix", outName: "Z", slots: { k: "int", m: "int" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], cppNeeds: ["mat"] }),
  E("trace", "Matrices", ["trace of {A}"], "trace of A", S3(Q("trace:"), "np.trace({A})", "sum(diag({A}))", "[&] { double t = 0; for (size_t i = 0; i < {A}.size(); ++i) t += {A}[i][i]; return t; }()"), { slots: { A: "mat" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"] }),
  E("matpow", "Matrices", ["{A} to the power (of )?{k}", "raise {A} to the power (of )?{k}"], "A to the power 3",
    { py: L("{out} = np.linalg.matrix_power({A}, {k})", "print({out})"), r: L("{out} <- diag(nrow({A})); for (i in seq_len({k})) {out} <- {out} %*% {A}", "print({out})"), cpp: L("{out} = {A}; for (int i = 1; i < {k}; ++i) {out} = matmul({out}, {A});", "print_mat({out});") },
    { out: "matrix", outName: "P", slots: { A: "mat", k: "int" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], cppNeeds: ["mat"] }),
  E("matadd", "Matrices", ["(add|sum of) (the matrices )?{A} and {B}", "{A} plus {B}"], "add A and B",
    { py: L("{out} = {A} + {B}", "print({out})"), r: L("{out} <- {A} + {B}", "print({out})"), cpp: L("{out} = {A}; for (size_t i = 0; i < {out}.size(); ++i) for (size_t j = 0; j < {out}[i].size(); ++j) {out}[i][j] += {B}[i][j];", "print_mat({out});") }, { out: "matrix", outName: "S", slots: { A: "mat", B: "mat" }, cppNeeds: ["mat"] }),
  E("matsub", "Matrices", ["subtract {B} from {A}", "{A} minus {B}"], "A minus B",
    { py: L("{out} = {A} - {B}", "print({out})"), r: L("{out} <- {A} - {B}", "print({out})"), cpp: L("{out} = {A}; for (size_t i = 0; i < {out}.size(); ++i) for (size_t j = 0; j < {out}[i].size(); ++j) {out}[i][j] -= {B}[i][j];", "print_mat({out});") }, { out: "matrix", outName: "D", slots: { A: "mat", B: "mat" }, cppNeeds: ["mat"] }),
  E("matscale", "Matrices", ["{k} times (the matrix )?{A}", "multiply (the matrix )?{A} by the number {k}"], "3 times the matrix A",
    { py: L("{out} = {k} * {A}", "print({out})"), r: L("{out} <- {k} * {A}", "print({out})"), cpp: L("{out} = {A}; for (auto& row : {out}) for (auto& x : row) x *= {k};", "print_mat({out});") }, { out: "matrix", outName: "M", slots: { A: "mat", k: "num" }, cppNeeds: ["mat"] }),
  E("svd", "Matrices", ["(svd|singular value decomposition) of {A}", "singular values of {A}"], "singular values of A",
    { py: L("U, s, Vt = np.linalg.svd({A})", "print(\"singular values:\", s)", "print(\"U =\")", "print(U)", "print(\"V transposed =\")", "print(Vt)"), r: L("s <- svd({A})", "print(s)"), cpp: undefined },
    { out: "none", slots: { A: "mat" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"] }),
  E("qr", "Matrices", ["qr decomposition of {A}"], "qr decomposition of A",
    { py: L("Q, R = np.linalg.qr({A})", "print(\"Q =\")", "print(Q)", "print(\"R =\")", "print(R)"), r: L("d <- qr({A})", "print(qr.Q(d))", "print(qr.R(d))"), cpp: undefined }, { out: "none", slots: { A: "mat" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"] }),
  E("lu", "Matrices", ["lu decomposition of {A}"], "lu decomposition of A",
    { py: L("P, Lo, U = linalg.lu({A})", "print(\"P =\")", "print(P)", "print(\"L =\")", "print(Lo)", "print(\"U =\")", "print(U)"), r: L("n <- nrow({A}); Lo <- diag(n); U <- {A}", "for (k in seq_len(n - 1)) for (i in (k + 1):n) { Lo[i, k] <- U[i, k] / U[k, k]; U[i, ] <- U[i, ] - Lo[i, k] * U[k, ] }  # without pivoting", "print(Lo); print(U)"), cpp: undefined },
    { out: "none", slots: { A: "mat" }, pyImports: ["from scipy import linalg"], pyPkgs: ["scipy"] }),
  E("cholesky", "Matrices", ["cholesky (decomposition )?of {A}"], "cholesky of A",
    { py: L("print(np.linalg.cholesky({A}))"), r: L("print(t(chol({A})))  # lower triangular, like NumPy"),
      cpp: L("{ size_t n = {A}.size(); Mat Lo(n, std::vector<double>(n, 0));", "  for (size_t i = 0; i < n; ++i) for (size_t j = 0; j <= i; ++j) { double s = {A}[i][j]; for (size_t k = 0; k < j; ++k) s -= Lo[i][k] * Lo[j][k]; Lo[i][j] = i == j ? std::sqrt(s) : s / Lo[j][j]; }", "  print_mat(Lo); }") },
    { out: "none", slots: { A: "mat" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], cppNeeds: ["mat"] }),
  E("pinv", "Matrices", ["(pseudo(-| )?inverse|moore(-| )penrose inverse) of {A}"], "pseudo inverse of A",
    { py: L("{out} = np.linalg.pinv({A})", "print({out})"), r: L("s <- svd({A}); {out} <- s$v %*% diag(ifelse(s$d > 1e-10, 1 / s$d, 0), length(s$d)) %*% t(s$u)", "print({out})"), cpp: undefined },
    { out: "matrix", outName: "Ainv", slots: { A: "mat" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"] }),
  E("cond", "Matrices", ["condition number of {A}"], "condition number of A", S3(Q("condition number:"), "np.linalg.cond({A})", "kappa({A}, exact = TRUE)", ""), { slots: { A: "mat" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], cpp: undefined }),
  E("fnorm", "Matrices", ["(frobenius )?norm of (the matrix )?{A}"], "frobenius norm of A", S3(Q("norm:"), "np.linalg.norm({A})", "norm({A}, \"F\")", "[&] { double s = 0; for (auto& r : {A}) for (double x : r) s += x * x; return std::sqrt(s); }()"), { slots: { A: "mat" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"] }),
  E("outer", "Matrices", ["outer product of {xs} and {ys}"], "outer product of [1, 2] and [3, 4, 5]",
    { py: L("{out} = np.outer({xs}, {ys})", "print({out})"), r: L("{out} <- outer({xs}, {ys})", "print({out})"), cpp: L("{ auto a = {xs}; auto b = {ys}; {out} = Mat(a.size(), std::vector<double>(b.size())); for (size_t i = 0; i < a.size(); ++i) for (size_t j = 0; j < b.size(); ++j) {out}[i][j] = a[i] * b[j]; }", "print_mat({out});") },
    { out: "matrix", outName: "O", slots: { xs: "list", ys: "list" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], cppNeeds: ["mat"] }),

  // ============================================================ Probability
  E("binom_pmf", "Probability", ["probability of (exactly )?{k} successes in {n} trials with (p|probability) = {p}", "binomial probability of {k} (in|out of) {n} (with|at) (p|probability) = {p}"], "probability of exactly 3 successes in 10 trials with p = 0.5",
    S3(Q("P(X = k):"), "math.comb(int({n}), int({k})) * {p} ** {k} * (1 - {p}) ** ({n} - {k})", "dbinom({k}, {n}, {p})", "n_choose_k({n}, {k}) * std::pow({p}, {k}) * std::pow(1 - {p}, {n} - {k})"), { pyImports: ["import math"], cppHelpers: ["comb"] }),
  E("binom_cdf", "Probability", ["probability of at most {k} successes in {n} trials with (p|probability) = {p}"], "probability of at most 3 successes in 10 trials with p = 0.5",
    S3(Q("P(X <= k):"), "sum(math.comb(int({n}), i) * {p} ** i * (1 - {p}) ** ({n} - i) for i in range(int({k}) + 1))", "pbinom({k}, {n}, {p})", "[&] { double s = 0; for (int i = 0; i <= (int)({k}); ++i) s += n_choose_k({n}, i) * std::pow({p}, i) * std::pow(1 - {p}, {n} - i); return s; }()"), { pyImports: ["import math"], cppHelpers: ["comb"] }),
  E("binom_atleast", "Probability", ["probability of at least {k} successes in {n} trials with (p|probability) = {p}"], "probability of at least 8 successes in 10 trials with p = 0.5",
    S3(Q("P(X >= k):"), "sum(math.comb(int({n}), i) * {p} ** i * (1 - {p}) ** ({n} - i) for i in range(int({k}), int({n}) + 1))", "pbinom({k} - 1, {n}, {p}, lower.tail = FALSE)", "[&] { double s = 0; for (int i = (int)({k}); i <= (int)({n}); ++i) s += n_choose_k({n}, i) * std::pow({p}, i) * std::pow(1 - {p}, {n} - i); return s; }()"), { pyImports: ["import math"], cppHelpers: ["comb"] }),
  E("poisson", "Probability", ["poisson probability of {k} (with|for) (mean|rate|lambda) {l}", "probability of {k} events (with|when the) (mean|rate|average) (is )?{l}"], "poisson probability of 2 with mean 3",
    S3(Q("P(X = k):"), "math.exp(-{l}) * {l} ** {k} / math.factorial(int({k}))", "dpois({k}, {l})", "std::exp(-{l}) * std::pow({l}, {k}) / factorial({k})"), { pyImports: ["import math"], cppNeeds: ["fact"] }),
  E("norm_below", "Probability", ["(normal )?probability (of a value )?(below|less than|under) {x} (with|for a normal (distribution )?with) mean {m} and (sd|standard deviation) {s}"], "probability below 130 with mean 100 and sd 15",
    S3(Q("P(X < x):"), "statistics.NormalDist({m}, {s}).cdf({x})", "pnorm({x}, {m}, {s})", "norm_cdf(({x} - {m}) / {s})"), { pyImports: ["import statistics"], cppNeeds: ["dist"] }),
  E("norm_above", "Probability", ["(normal )?probability (of a value )?(above|more than|greater than|over) {x} (with|for a normal (distribution )?with) mean {m} and (sd|standard deviation) {s}"], "probability above 130 with mean 100 and sd 15",
    S3(Q("P(X > x):"), "1 - statistics.NormalDist({m}, {s}).cdf({x})", "pnorm({x}, {m}, {s}, lower.tail = FALSE)", "1 - norm_cdf(({x} - {m}) / {s})"), { pyImports: ["import statistics"], cppNeeds: ["dist"] }),
  E("norm_between", "Probability", ["(normal )?probability (of a value )?between {a} and {b} (with|for a normal (distribution )?with) mean {m} and (sd|standard deviation) {s}"], "probability between 85 and 115 with mean 100 and sd 15",
    S3(Q("P(a < X < b):"), "statistics.NormalDist({m}, {s}).cdf({b}) - statistics.NormalDist({m}, {s}).cdf({a})", "pnorm({b}, {m}, {s}) - pnorm({a}, {m}, {s})", "norm_cdf(({b} - {m}) / {s}) - norm_cdf(({a} - {m}) / {s})"), { pyImports: ["import statistics"], cppNeeds: ["dist"] }),
  E("zscore1", "Probability", ["z(-| )?score (of|for) {x} (with|when the) mean (is )?{m} and (sd|standard deviation) (is )?{s}"], "z-score of 130 with mean 100 and sd 15",
    S3(Q("z:"), "({x} - {m}) / {s}", "({x} - {m}) / {s}", "({x} - {m}) / {s}")),
  E("norm_quantile", "Probability", ["{p}(th|st|nd|rd) percentile of a normal (distribution )?with mean {m} and (sd|standard deviation) {s}"], "95th percentile of a normal distribution with mean 100 and sd 15",
    S3(Q("value:"), "statistics.NormalDist({m}, {s}).inv_cdf({p} / 100)", "qnorm({p} / 100, {m}, {s})", "{m} + {s} * norm_inv({p} / 100.0)"), { pyImports: ["import statistics"], cppNeeds: ["dist"] }),
  E("t_crit", "Probability", ["t critical value (for|at) {c}% (confidence )?(with|and) {df} degrees of freedom"], "t critical value for 95% confidence with 10 degrees of freedom",
    S3(Q("t critical:"), "stats.t.ppf(1 - (1 - {c} / 100) / 2, {df})", "qt(1 - (1 - {c} / 100) / 2, {df})", ""), { pyImports: ["from scipy import stats"], pyPkgs: ["scipy"], cpp: undefined, why: "C++ has no t quantile function built in. Switch to Python or R." }),
  E("p_t", "Probability", ["p(-| )?value (of|for) t = {t} with {df} degrees of freedom"], "p-value for t = 2.3 with 15 degrees of freedom",
    S3(Q("two-sided p:"), "2 * stats.t.sf(abs({t}), {df})", "2 * pt(abs({t}), {df}, lower.tail = FALSE)", "t_p_two_sided({t}, {df})"), { pyImports: ["from scipy import stats"], pyPkgs: ["scipy"], cppNeeds: ["dist"] }),
  E("p_z", "Probability", ["p(-| )?value (of|for) z = {z}"], "p-value for z = 1.96",
    S3(Q("two-sided p:"), "2 * (1 - statistics.NormalDist().cdf(abs({z})))", "2 * pnorm(abs({z}), lower.tail = FALSE)", "2 * (1 - norm_cdf(std::fabs({z})))"), { pyImports: ["import statistics"], cppNeeds: ["dist"] }),
  E("p_chi", "Probability", ["p(-| )?value (of|for) (chi(-| )?square|chi2) = {x} with {df} degrees of freedom"], "p-value for chi-square = 7.8 with 3 degrees of freedom",
    S3(Q("p:"), "stats.chi2.sf({x}, {df})", "pchisq({x}, {df}, lower.tail = FALSE)", "chisq_p_upper({x}, {df})"), { pyImports: ["from scipy import stats"], pyPkgs: ["scipy"], cppNeeds: ["dist"] }),
  E("chi_crit", "Probability", ["chi(-| )?square critical value (at|for) (alpha|significance) {a} with {df} degrees of freedom"], "chi-square critical value at alpha 0.05 with 3 degrees of freedom",
    S3(Q("critical value:"), "stats.chi2.ppf(1 - {a}, {df})", "qchisq(1 - {a}, {df})", ""), { pyImports: ["from scipy import stats"], pyPkgs: ["scipy"], cpp: undefined, why: "C++ has no chi-square quantile built in. Switch to Python or R." }),
  E("expected", "Probability", ["expected value of {xs} with probabilities {ps}"], "expected value of 1, 2, 3, 4, 5, 6 with probabilities 0.1, 0.1, 0.1, 0.1, 0.1, 0.5",
    S3(Q("expected value:"), "sum(x * p for x, p in zip({xs}, {ps}))", "sum({xs} * {ps})", "[&] { auto v = {xs}; auto p = {ps}; double s = 0; for (size_t i = 0; i < v.size(); ++i) s += v[i] * p[i]; return s; }()"), { slots: { xs: "list", ps: "list" } }),
  E("bayes", "Probability", ["posterior probability with prior {p},? (hit rate|true positive rate|likelihood) {t},? and false positive rate {f}"], "posterior probability with prior 0.01, true positive rate 0.9 and false positive rate 0.05",
    S3(Q("posterior:"), "{t} * {p} / ({t} * {p} + {f} * (1 - {p}))", "{t} * {p} / ({t} * {p} + {f} * (1 - {p}))", "{t} * {p} / ({t} * {p} + {f} * (1 - {p}))")),

  // ============================================================ Money & units
  E("simple_interest", "Units & money", ["simple interest on {p} at {r} percent for {t} years"], "simple interest on 1000 at 5 percent for 3 years",
    S3(Q("interest:"), "{p} * {r} / 100 * {t}", "{p} * {r} / 100 * {t}", "{p} * {r} / 100.0 * {t}")),
  E("compound", "Units & money", ["(compound interest|future value) (on|of) {p} at {r} percent for {t} years compounded {k} times (a|per) year", "(compound interest|future value) (on|of) {p} at {r} percent for {t} years"], "future value of 1000 at 5 percent for 10 years compounded 12 times a year",
    S3(Q("final amount:"), "{p} * (1 + {r} / 100 / {k}) ** ({k} * {t})", "{p} * (1 + {r} / 100 / {k})^({k} * {t})", "{p} * std::pow(1 + {r} / 100.0 / {k}, {k} * {t})"), { defaults: { k: "1" } }),
  E("loan", "Units & money", ["monthly payment (for|on) a loan of {p} at {r} percent for {t} years"], "monthly payment for a loan of 200000 at 4 percent for 30 years",
    S3(Q("monthly payment:"), "{p} * ({r} / 1200) / (1 - (1 + {r} / 1200) ** (-12 * {t}))", "{p} * ({r} / 1200) / (1 - (1 + {r} / 1200)^(-12 * {t}))", "{p} * ({r} / 1200.0) / (1 - std::pow(1 + {r} / 1200.0, -12 * {t}))")),
  unit("c2f", "(celsius|degrees celsius|°c|c)", "(fahrenheit|°f|f)", "{a} * 9 / 5 + 32", "{a} * 9 / 5 + 32", "{a} * 9.0 / 5.0 + 32", "convert 37 celsius to fahrenheit"),
  unit("f2c", "(fahrenheit|degrees fahrenheit|°f|f)", "(celsius|°c|c)", "({a} - 32) * 5 / 9", "({a} - 32) * 5 / 9", "({a} - 32) * 5.0 / 9.0", "convert 98.6 fahrenheit to celsius"),
  unit("c2k", "(celsius|degrees celsius)", "kelvin", "{a} + 273.15", "{a} + 273.15", "{a} + 273.15", "convert 25 celsius to kelvin"),
  unit("km2mi", "(km|kilometers|kilometres)", "miles", "{a} / 1.609344", "{a} / 1.609344", "{a} / 1.609344", "convert 10 km to miles"),
  unit("mi2km", "miles", "(km|kilometers|kilometres)", "{a} * 1.609344", "{a} * 1.609344", "{a} * 1.609344", "convert 26.2 miles to km"),
  unit("kg2lb", "(kg|kilograms|kilos)", "(pounds|lb|lbs)", "{a} / 0.45359237", "{a} / 0.45359237", "{a} / 0.45359237", "convert 70 kg to pounds"),
  unit("lb2kg", "(pounds|lb|lbs)", "(kg|kilograms|kilos)", "{a} * 0.45359237", "{a} * 0.45359237", "{a} * 0.45359237", "convert 150 pounds to kg"),
  unit("cm2in", "(cm|centimeters|centimetres)", "(inches|in)", "{a} / 2.54", "{a} / 2.54", "{a} / 2.54", "convert 180 cm to inches"),
  unit("in2cm", "(inches|inch)", "(cm|centimeters|centimetres)", "{a} * 2.54", "{a} * 2.54", "{a} * 2.54", "convert 12 inches to cm"),
  unit("l2gal", "(liters|litres|l)", "(us )?gallons", "{a} / 3.785411784", "{a} / 3.785411784", "{a} / 3.785411784", "convert 10 liters to gallons"),
  unit("ml2floz", "(ml|milliliters|millilitres)", "(fluid ounces|fl oz)", "{a} / 29.5735295625", "{a} / 29.5735295625", "{a} / 29.5735295625", "convert 500 ml to fluid ounces"),
  unit("mol", "(moles|mol)", "molecules", "{a} * 6.02214076e23", "{a} * 6.02214076e23", "{a} * 6.02214076e23", "convert 2 moles to molecules"),
  E("bmi_like_mass_conc", "Units & money", ["molarity of {g} (g|grams) of [a] (substance|solute) with molar mass {mm} in {v} (l|liters|litres)"], "molarity of 5.85 grams of a solute with molar mass 58.44 in 0.5 liters",
    S3(Q("molarity (mol/L):"), "{g} / {mm} / {v}", "{g} / {mm} / {v}", "{g} / {mm} / {v}")),
  E("dilution", "Units & money", ["dilute {c1} (to|down to) {c2} (with|for) [a] final volume (of )?{v2}", "c1v1 with c1 = {c1},? c2 = {c2},? (and )?v2 = {v2}"], "dilute 10 to 2 with a final volume of 50",
    S3(Q("volume of stock to use:"), "{c2} * {v2} / {c1}", "{c2} * {v2} / {c1}", "{c2} * {v2} / {c1}")),

  // ============================================================ Complex numbers
  E("cmod", "Complex numbers", ["(modulus|absolute value|magnitude) of {a} \\+ {b}i"], "modulus of 3 + 4i", S3(Q("modulus:"), "abs(complex({a}, {b}))", "Mod(complex(real = {a}, imaginary = {b}))", "std::hypot({a}, {b})")),
  E("carg", "Complex numbers", ["(argument|angle|phase) of {a} \\+ {b}i"], "argument of 1 + 1i", S3(Q("argument (radians):"), "cmath.phase(complex({a}, {b}))", "Arg(complex(real = {a}, imaginary = {b}))", "std::atan2({b}, {a})"), { pyImports: ["import cmath"] }),
  E("cpolar", "Complex numbers", ["polar form of {a} \\+ {b}i"], "polar form of 1 + 1i",
    { py: "print(\"r =\", abs(complex({a}, {b})), \" angle =\", cmath.phase(complex({a}, {b})))", r: "cat(\"r =\", Mod(complex(real = {a}, imaginary = {b})), \" angle =\", Arg(complex(real = {a}, imaginary = {b})), \"\\n\")", cpp: "std::cout << \"r = \" << std::hypot({a}, {b}) << \"  angle = \" << std::atan2({b}, {a}) << \"\\n\";" }, { out: "none", pyImports: ["import cmath"] }),
  E("cmul", "Complex numbers", ["(multiply|product of) \\({a} \\+ {b}i\\) (and|by|times) \\({c} \\+ {d}i\\)"], "multiply (2 + 3i) by (4 + 5i)",
    { py: "print(complex({a}, {b}) * complex({c}, {d}))", r: "print(complex(real = {a}, imaginary = {b}) * complex(real = {c}, imaginary = {d}))", cpp: "std::cout << ({a}) * ({c}) - ({b}) * ({d}) << \" + \" << ({a}) * ({d}) + ({b}) * ({c}) << \"i\\n\";" }, { out: "none" }),
  // ============================================================ lab calculations
  E("stock_volume", G_LAB, ["(how much|volume) of (a )?{c1} (stock )?(to make|for|needed for) {v2} (of|at) {c2}"], "how much of a 10 stock to make 50 of 1",
    S3(Q("stock volume needed (same units as the final volume):"), "{c2} * {v2} / {c1}", "{c2} * {v2} / {c1}", "(double)({c2}) * ({v2}) / ({c1})", "{c2} * {v2} / {c1}")),
  E("molarity", G_LAB, ["molarity of {m} (g|grams) in {v} (ml|milliliters) with (a )?molar mass (of )?{mw}", "concentration of {m} g in {v} ml with molar mass {mw}"], "molarity of 5 g in 250 ml with molar mass 58.44",
    S3(Q("molarity (mol/L):"), "{m} / {mw} / ({v} / 1000)", "{m} / {mw} / ({v} / 1000)", "(double)({m}) / ({mw}) / (({v}) / 1000.0)", "{m} / {mw} / ({v} / 1000)")),
  E("mass_needed", G_LAB, ["(mass|grams|how many grams) (needed |of solute )?(for|to make) {v} (ml|mL) of (a )?{c} (m|M|molar)( solution)? with (a )?molar mass (of )?{mw}"], "grams needed for 100 ml of 0.5 M with molar mass 58.44",
    S3(Q("grams needed:"), "{c} * {v} / 1000 * {mw}", "{c} * {v} / 1000 * {mw}", "(double)({c}) * ({v}) / 1000.0 * ({mw})", "{c} * {v} / 1000 * {mw}")),
  E("hh_ph", G_LAB, ["(ph|pH) of a buffer with pka {pka}(,)? (acid|weak acid) {ha} and (base|conjugate base|salt) {a}", "henderson(-| )hasselbalch with pka {pka}(,)? acid {ha} and base {a}"], "pH of a buffer with pKa 4.76, acid 0.1 and base 0.2",
    S3(Q("pH:"), "{pka} + math.log10({a} / {ha})", "{pka} + log10({a} / {ha})", "({pka}) + std::log10((double)({a}) / ({ha}))", "{pka} + [math]::Log10({a} / {ha})"), { pyImports: ["import math"] }),
  E("mm_rate", G_LAB, ["michaelis(-| )menten (rate|velocity) (at|with) (a )?substrate (of )?{s}(,)? (with )?vmax {vmax} and km {km}"], "Michaelis-Menten rate at substrate 5 with Vmax 10 and Km 2",
    S3(Q("reaction rate:"), "{vmax} * {s} / ({km} + {s})", "{vmax} * {s} / ({km} + {s})", "(double)({vmax}) * ({s}) / (({km}) + ({s}))", "{vmax} * {s} / ({km} + {s})")),
  E("decay", G_LAB, ["(amount|activity) (left|remaining) (of|from) {n0} after {t} (hours|days|minutes|years|seconds) with (a )?half(-| )life (of )?{h}( (hours|days|minutes|years|seconds))?"], "amount left of 100 after 10 hours with a half-life of 3 hours",
    S3(Q("amount left:"), "{n0} * 0.5 ** ({t} / {h})", "{n0} * 0.5^({t} / {h})", "(double)({n0}) * std::pow(0.5, (double)({t}) / ({h}))", "{n0} * [math]::Pow(0.5, {t} / {h})")),
  E("doubling", G_LAB, ["doubling time (from|of) {n0} to {n1} in {t}( (hours|days|minutes|generations))?"], "doubling time from 1000 to 8000 in 6 hours",
    S3(Q("doubling time (same time unit):"), "{t} * math.log(2) / math.log({n1} / {n0})", "{t} * log(2) / log({n1} / {n0})", "(double)({t}) * std::log(2.0) / std::log((double)({n1}) / ({n0}))", "{t} * [math]::Log(2) / [math]::Log({n1} / {n0})"), { pyImports: ["import math"] }),
  E("hemocytometer", G_LAB, ["cells per ml (from|with) {n} cells (counted )?in {sq} squares( with (a )?dilution (factor )?(of )?{d})?"], "cells per ml from 120 cells counted in 4 squares with a dilution of 2",
    S3(Q("cells per mL:"), "{n} / {sq} * {d} * 1e4", "{n} / {sq} * {d} * 1e4", "(double)({n}) / ({sq}) * ({d}) * 1e4", "{n} / {sq} * {d} * 1e4"), { defaults: { d: "1" } }),
  E("dna_copies", G_LAB, ["(number of |how many )?copies (of dna )?in {ng} ng of (a )?{bp} (bp|base pairs?)( (plasmid|fragment|amplicon|genome|insert|vector))?"], "copies in 10 ng of a 3000 bp plasmid",
    S3(Q("copies:"), "{ng} * 6.02214076e23 / ({bp} * 650 * 1e9)", "{ng} * 6.02214076e23 / ({bp} * 650 * 1e9)", "(double)({ng}) * 6.02214076e23 / (({bp}) * 650.0 * 1e9)", "{ng} * 6.02214076e23 / ({bp} * 650 * 1e9)")),
  E("a260", G_LAB, ["(dna|dsdna|rna|ssdna|oligo) concentration (from|with|at) (an )?a260 (of )?{a}( with (a )?dilution (factor )?(of )?{d})?"], "DNA concentration from A260 of 0.5 with a dilution of 10",
    { py: L(`{out} = {a} * FACTOR * {d}`, `print("concentration (ng/uL):", {out})`), r: L(`{out} <- {a} * FACTOR * {d}`, `cat("concentration (ng/uL):", {out}, "\\n")`),
      cpp: L(`{out} = (double)({a}) * FACTOR * ({d});`, `show("concentration (ng/uL):", {out});`), ps: L(`{out} = {a} * FACTOR * {d}`, `Write-Output ("concentration (ng/uL): " + {out})`) },
    { defaults: { d: "1" }, fn: undefined }),
  E("beer_lambert", G_LAB, ["concentration from (an )?absorbance (of )?{a} with (an )?(extinction coefficient|epsilon|molar absorptivity) (of )?{eps}( and (a )?path (length )?(of )?{l}( cm)?)?"], "concentration from absorbance 0.8 with epsilon 6220",
    S3(Q("concentration (mol/L):"), "{a} / ({eps} * {l})", "{a} / ({eps} * {l})", "(double)({a}) / (({eps}) * ({l}))", "{a} / ({eps} * {l})"), { defaults: { l: "1" } }),
  E("rcf", G_LAB, ["(rcf|g(-| )?force|xg) (at|from|of) {rpm} rpm (with|and) (a )?(rotor )?radius (of )?{r}( cm)?"], "rcf at 3000 rpm with a radius of 10 cm",
    S3(Q("RCF (x g):"), "1.118e-5 * {r} * {rpm} ** 2", "1.118e-5 * {r} * {rpm}^2", "1.118e-5 * ({r}) * std::pow((double)({rpm}), 2)", "1.118e-5 * {r} * [math]::Pow({rpm}, 2)")),
  E("rpm", G_LAB, ["rpm (for|to get|from) {g} ?(x ?g|g|rcf) (with|and) (a )?(rotor )?radius (of )?{r}( cm)?"], "rpm for 1000 x g with a radius of 10 cm",
    S3(Q("rpm:"), "({g} / (1.118e-5 * {r})) ** 0.5", "sqrt({g} / (1.118e-5 * {r}))", "std::sqrt((double)({g}) / (1.118e-5 * ({r})))", "[math]::Sqrt({g} / (1.118e-5 * {r}))")),
  E("ligation", G_LAB, ["insert (mass|amount) for {vng} ng (of )?(a )?{vbp} bp vector (and|with) (a )?{ibp} bp insert( at (a )?{ratio}(:| to )1( ratio)?)?"], "insert mass for 50 ng of a 3000 bp vector and a 1000 bp insert at 3:1",
    S3(Q("insert needed (ng):"), "{vng} * {ibp} / {vbp} * {ratio}", "{vng} * {ibp} / {vbp} * {ratio}", "(double)({vng}) * ({ibp}) / ({vbp}) * ({ratio})", "{vng} * {ibp} / {vbp} * {ratio}"), { defaults: { ratio: "3" } }),
  E("bmi", G_LAB, ["(bmi|body mass index) (of|for) {kg} kg and {m} m"], "BMI of 70 kg and 1.75 m",
    S3(Q("BMI:"), "{kg} / {m} ** 2", "{kg} / {m}^2", "(double)({kg}) / std::pow((double)({m}), 2)", "{kg} / [math]::Pow({m}, 2)")),
  E("hwe_counts", G_LAB, ["hardy(-| )weinberg (test )?(with|for) {aa} (AA|homozygous|hom ref)(,)? {ab} (Aa|heterozygous|het) and {bb} (aa|homozygous alt|hom alt)"], "Hardy-Weinberg test with 360 AA, 480 Aa and 160 aa",
    { py: L(`n = {aa} + {ab} + {bb}`, `q = ({ab} + 2 * {bb}) / (2 * n)`, `p = 1 - q`, `expected = [n * p ** 2, 2 * n * p * q, n * q ** 2]`, `chi2 = sum((o - e) ** 2 / e for o, e in zip([{aa}, {ab}, {bb}], expected))`,
        `from scipy import stats`, `{out} = stats.chi2.sf(chi2, 1)`, `print(f"allele frequencies p = {p:.4f}, q = {q:.4f}; expected {expected[0]:.1f}, {expected[1]:.1f}, {expected[2]:.1f}")`, `print(f"chi-square = {chi2:.4f}, p = {{out}:.4g}")`),
      r: L(`n <- {aa} + {ab} + {bb}; q <- ({ab} + 2 * {bb}) / (2 * n); p <- 1 - q`, `e <- c(n * p^2, 2 * n * p * q, n * q^2); chi2 <- sum((c({aa}, {ab}, {bb}) - e)^2 / e)`, `{out} <- pchisq(chi2, 1, lower.tail = FALSE)`,
        `cat(sprintf("allele frequencies p = %.4f, q = %.4f; expected %.1f, %.1f, %.1f\\nchi-square = %.4f, p = %.4g\\n", p, q, e[1], e[2], e[3], chi2, {out}))`),
      cpp: L(`{ double n = (double)({aa}) + ({ab}) + ({bb}), q = ((double)({ab}) + 2.0 * ({bb})) / (2 * n), p = 1 - q; double e[3] = {n * p * p, 2 * n * p * q, n * q * q}, o[3] = {(double)({aa}), (double)({ab}), (double)({bb})};`,
        `  double chi2 = 0; for (int i = 0; i < 3; ++i) chi2 += (o[i] - e[i]) * (o[i] - e[i]) / e[i]; {out} = chisq_p_upper(chi2, 1);`,
        `  std::cout << "allele frequencies p = " << p << ", q = " << q << "; chi-square = " << chi2 << ", p = " << {out} << "\\n"; }`),
      ps: L(`$hwN = {aa} + {ab} + {bb}; $hwQ = ({ab} + 2 * {bb}) / (2 * $hwN); $hwP = 1 - $hwQ`, `$hwE = @(($hwN * $hwP * $hwP), (2 * $hwN * $hwP * $hwQ), ($hwN * $hwQ * $hwQ)); $hwO = @({aa}, {ab}, {bb}); $chi2 = 0`,
        `for ($i = 0; $i -lt 3; $i++) { $chi2 += [math]::Pow($hwO[$i] - $hwE[$i], 2) / $hwE[$i] }`, `$z = [math]::Sqrt($chi2 / 2); $t = 1 / (1 + 0.3275911 * $z)   # chi-square p with 1 df = erfc(sqrt(x/2)), Abramowitz-Stegun 7.1.26`,
        `{out} = $t * (0.254829592 + $t * (-0.284496736 + $t * (1.421413741 + $t * (-1.453152027 + $t * 1.061405429)))) * [math]::Exp(-$z * $z)`,
        `Write-Output ("allele frequencies p = {0:F4}, q = {1:F4}; chi-square = {2:F4}, p = {3:G4}" -f $hwP, $hwQ, $chi2, {out})`) },
    { cppNeeds: ["dist"] }),
  E("n_props", "Planning studies", ["sample size (for|to) compar(e|ing) (two )?proportions {p1} and {p2}( with| and)? power {pw}( at alpha {a})?", "how many (subjects |people |patients )?per group (for|to detect) proportions {p1} (vs\\.?|and|versus) {p2}( with| and)? power {pw}( at alpha {a})?"], "sample size to compare proportions 0.3 and 0.5 with power 0.8",
    { py: L(`from statistics import NormalDist`, `z = NormalDist().inv_cdf`, `pbar = ({p1} + {p2}) / 2`, `n = (z(1 - {a} / 2) * (2 * pbar * (1 - pbar)) ** 0.5 + z({pw}) * ({p1} * (1 - {p1}) + {p2} * (1 - {p2})) ** 0.5) ** 2 / ({p1} - {p2}) ** 2`,
        `{out} = math.ceil(n)`, `print("people per group:", {out}, "(two-sided, normal approximation)")`),
      r: L(`pbar <- ({p1} + {p2}) / 2`, `n <- (qnorm(1 - {a} / 2) * sqrt(2 * pbar * (1 - pbar)) + qnorm({pw}) * sqrt({p1} * (1 - {p1}) + {p2} * (1 - {p2})))^2 / ({p1} - {p2})^2`,
        `{out} <- ceiling(n)`, `cat("people per group:", {out}, "(two-sided, normal approximation)\\n")`),
      cpp: L(`{ double pbar = ((double)({p1}) + ({p2})) / 2, n = std::pow(norm_inv(1 - ({a}) / 2.0) * std::sqrt(2 * pbar * (1 - pbar)) + norm_inv({pw}) * std::sqrt(({p1}) * (1 - ({p1})) + ({p2}) * (1 - ({p2}))), 2) / std::pow((double)({p1}) - ({p2}), 2);`,
        `  {out} = std::ceil(n); std::cout << "people per group: " << {out} << " (two-sided, normal approximation)\\n"; }`) },
    { defaults: { a: "0.05" }, pyImports: ["import math"], cppNeeds: ["dist"] }),
  E("n_corr", "Planning studies", ["sample size (for|to detect) a correlation of {r}( with| and)? power {pw}( at alpha {a})?", "how many (subjects |people |samples )?(for|to detect) a correlation of {r}( with| and)? power {pw}( at alpha {a})?"], "sample size to detect a correlation of 0.3 with power 0.8",
    { py: L(`from statistics import NormalDist`, `z = NormalDist().inv_cdf`, `n = ((z(1 - {a} / 2) + z({pw})) / (0.5 * math.log((1 + {r}) / (1 - {r})))) ** 2 + 3`, `{out} = math.ceil(n)`, `print("people needed:", {out}, "(two-sided, Fisher z)")`),
      r: L(`n <- ((qnorm(1 - {a} / 2) + qnorm({pw})) / (0.5 * log((1 + {r}) / (1 - {r}))))^2 + 3`, `{out} <- ceiling(n)`, `cat("people needed:", {out}, "(two-sided, Fisher z)\\n")`),
      cpp: L(`{out} = std::ceil(std::pow((norm_inv(1 - ({a}) / 2.0) + norm_inv({pw})) / (0.5 * std::log((1 + (double)({r})) / (1 - (double)({r})))), 2) + 3);`, `std::cout << "people needed: " << {out} << " (two-sided, Fisher z)\\n";`) },
    { defaults: { a: "0.05" }, pyImports: ["import math"], cppNeeds: ["dist"] }),
];

// A260 factor depends on the molecule named in the sentence
for (const e of MATH.filter((x) => x.id === "a260")) {
  const t: Record<string, string> = { python: e.py!, r: e.r!, cpp: e.cpp!, ps: e.ps! };
  e.fn = Object.fromEntries(Object.entries(t).map(([lang, tpl]) => [lang, (sl: Record<string, any>) => {
    const w = sl.__sentence?.k === "text" ? String(sl.__sentence.s).toLowerCase() : "";
    return tpl.replace("FACTOR", /\brna\b/.test(w) ? "40" : /ssdna|oligo/.test(w) ? "33" : "50");
  }]));
}

function eqs(s: Record<string, any>): [Expr, Expr][] {
  return [s.e1.s, s.e2.s].map((t: string) => { const [l, r] = t.split(/\s*=\s*/); return [parseExpr(l), r ? parseExpr(r) : { k: "num", v: 0 }] as [Expr, Expr]; });
}

// ------------------------------------------------------------------ PowerShell for the remaining math sentences
helper("ps", "mstat", String.raw`function Get-Quantile7([double[]]$v, [double]$p) { $s = @($v | Sort-Object); $h = ($s.Count - 1) * $p; $lo = [math]::Floor($h); $hi = [math]::Ceiling($h); return $s[$lo] + ($h - $lo) * ($s[$hi] - $s[$lo]) }
function Get-NormInv([double]$p) {
    # Acklam's rational approximation, then one Newton step
    $a = -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239
    $b = -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572
    $c = -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783
    $d = 0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416
    if ($p -lt 0.02425) { $q = [math]::Sqrt(-2 * [math]::Log($p)); $x = ((((($c[0] * $q + $c[1]) * $q + $c[2]) * $q + $c[3]) * $q + $c[4]) * $q + $c[5]) / (((($d[0] * $q + $d[1]) * $q + $d[2]) * $q + $d[3]) * $q + 1) }
    elseif ($p -gt 1 - 0.02425) { $q = [math]::Sqrt(-2 * [math]::Log(1 - $p)); $x = -((((($c[0] * $q + $c[1]) * $q + $c[2]) * $q + $c[3]) * $q + $c[4]) * $q + $c[5]) / (((($d[0] * $q + $d[1]) * $q + $d[2]) * $q + $d[3]) * $q + 1) }
    else { $q = $p - 0.5; $r = $q * $q; $x = ((((($a[0] * $r + $a[1]) * $r + $a[2]) * $r + $a[3]) * $r + $a[4]) * $r + $a[5]) * $q / ((((($b[0] * $r + $b[1]) * $r + $b[2]) * $r + $b[3]) * $r + $b[4]) * $r + 1) }
    $e = (Get-NormCdf $x) - $p; $u = $e * [math]::Sqrt(2 * [math]::PI) * [math]::Exp($x * $x / 2); return $x - $u / (1 + $x * $u / 2)
}
function Get-TInv([double]$p, [double]$df) {
    # upper quantile: t with P(T > t) = 1 - p, by bisection on the two-sided p-value
    $lo = 0.0; $hi = 1000.0; $target = 2 * (1 - $p); for ($i = 0; $i -lt 200; $i++) { $mid = ($lo + $hi) / 2; if ((Get-TP $mid $df) -gt $target) { $lo = $mid } else { $hi = $mid } }; return ($lo + $hi) / 2
}
function Get-ChiSqInv([double]$alpha, [double]$df) { $lo = 0.0; $hi = 10000.0; for ($i = 0; $i -lt 200; $i++) { $mid = ($lo + $hi) / 2; if ((Get-ChiSqP $mid $df) -gt $alpha) { $lo = $mid } else { $hi = $mid } }; return ($lo + $hi) / 2 }
function Get-BinomPmf2([double]$k, [double]$n, [double]$p) { $c = 1.0; for ($i = 1; $i -le $k; $i++) { $c = $c * ($n - $k + $i) / $i }; return $c * [math]::Pow($p, $k) * [math]::Pow(1 - $p, $n - $k) }`);

const W = (label: string, expr = "{out}") => `Write-Output (${JSON.stringify(label)} + " " + ${expr})`;
const WV = (label: string) => `Write-Output (${JSON.stringify(label ? label + " " : "")} + ({out} -join ", "))`;
const PS_MORE: Record<string, [string, string[]?]> = {
  remainder: [L("{out} = {a} % {b}", W("remainder:"))],
  prime_factors: [L("$pfN = [long]({n}); {out} = @(); $pfD = 2", "while ($pfD * $pfD -le $pfN) { while ($pfN % $pfD -eq 0) { {out} += $pfD; $pfN = $pfN / $pfD }; $pfD++ }", "if ($pfN -gt 1) { {out} += $pfN }", WV("prime factors:"))],
  divisors: [L("{out} = @(1..[long]({n}) | Where-Object { [long]({n}) % $_ -eq 0 })", WV("divisors:"))],
  digit_sum: [L("{out} = ((([System.Numerics.BigInteger]({n})).ToString().TrimStart('-').ToCharArray()) | ForEach-Object { [int][string]$_ } | Measure-Object -Sum).Sum", W("sum of digits:"))],
  num_digits: [L("{out} = ([System.Numerics.BigInteger][math]::Floor([math]::Abs({n}))).ToString().Length", W("digits:"))],
  to_binary: [W("{n:txt} in binary:", "[Convert]::ToString([long]({n}), 2)")],
  to_hex: [W("{n:txt} in hex:", "[Convert]::ToString([long]({n}), 16).ToUpper()")],
  from_binary: [L("{out} = [Convert]::ToInt64('{b:txt}', 2)", W("decimal:"))],
  comb: [L("{out} = 1.0; for ($ci = 1; $ci -le {k}; $ci++) { {out} = {out} * ({n} - {k} + $ci) / $ci }; {out} = [math]::Round({out})", W("combinations:"))],
  perm: [L("{out} = 1.0; for ($ci = 0; $ci -lt {k}; $ci++) { {out} *= ({n} - $ci) }", W("permutations:"))],
  perfect_square: [L("$sqN = [long]({n}); $sqR = [long][math]::Floor([math]::Sqrt($sqN))", "Write-Output ('{n:txt} ' + $(if ($sqR * $sqR -eq $sqN) { 'is a perfect square' } else { 'is not a perfect square' }))")],
  divisible: [`Write-Output ('{a:txt} ' + $(if (({a}) % ({b}) -eq 0) { 'is divisible by' } else { 'is not divisible by' }) + ' {b:txt}')`],
  gcd2: [L("{out} = Get-Gcd {a} {b}", W("gcd:")), ["gcd"]],
  lcm2: [L("{out} = Get-Lcm {a} {b}", W("lcm:")), ["gcd"]],
  nth_prime: [L("$npC = 0; {out} = 1; while ($npC -lt {k}) { {out}++; if (Test-Prime {out}) { $npC++ } }", W("prime number {k}:")), ["isprime"]],
  first_primes: [L("{out} = @(); $fpX = 1; while ({out}.Count -lt {k}) { $fpX++; if (Test-Prime $fpX) { {out} += $fpX } }", WV("")), ["isprime"]],
  square_numbers: [L("{out} = @(1..{k} | ForEach-Object { $_ * $_ })", WV(""))],
  triangular: [L("{out} = @(1..{k} | ForEach-Object { $_ * ($_ + 1) / 2 })", WV(""))],
  collatz: [L("$czN = [long]({n}); {out} = @($czN)", "while ($czN -ne 1) { if ($czN % 2 -eq 0) { $czN = $czN / 2 } else { $czN = 3 * $czN + 1 }; {out} += $czN }", `Write-Output ("$({out}.Count - 1) steps: " + ({out} -join ", "))`)],
  list_product: [L("{out} = 1.0; foreach ($x in {xs}) { {out} *= $x }", W("product:"))],
  list_mode: [L("{out} = ({xs} | Group-Object | Sort-Object @{Expression = 'Count'; Descending = $true}, @{Expression = { [double]$_.Name }} | Select-Object -First 1).Name", W("mode:"))],
  list_gmean: [L("{out} = [math]::Exp((({xs} | ForEach-Object { [math]::Log($_) }) | Measure-Object -Average).Average)", W("gmean:"))],
  list_hmean: [L("$hmV = @({xs}); {out} = $hmV.Count / (($hmV | ForEach-Object { 1 / $_ }) | Measure-Object -Sum).Sum", W("hmean:"))],
  list_sem: [L("$smV = @({xs}); {out} = (Get-StdDev $smV) / [math]::Sqrt($smV.Count)", W("standard error:")), ["stats"]],
  list_cv: [L("$cvV = @({xs}); {out} = (Get-StdDev $cvV) / ($cvV | Measure-Object -Average).Average * 100", W("coefficient of variation (%):")), ["stats"]],
  list_iqr: [L("{out} = (Get-Quantile7 {xs} 0.75) - (Get-Quantile7 {xs} 0.25)", W("IQR:")), ["pdist", "mstat"]],
  percentile: [L("{out} = Get-Quantile7 {xs} ({p} / 100)", W("percentile:")), ["pdist", "mstat"]],
  quartiles: [L("{out} = @(0, 0.25, 0.5, 0.75, 1 | ForEach-Object { Get-Quantile7 {xs} $_ })", WV("min, Q1, median, Q3, max:")), ["pdist", "mstat"]],
  cumsum: [L("$csT = 0; {out} = @({xs} | ForEach-Object { $csT += $_; $csT })", WV(""))],
  sortlist: [L("{out} = @({xs} | Sort-Object)", WV(""))],
  sortdesc: [L("{out} = @({xs} | Sort-Object -Descending)", WV(""))],
  reverselist: [L("{out} = @({xs}); [array]::Reverse({out})", WV(""))],
  zscores: [L("$zsV = @({xs}); $zsM = ($zsV | Measure-Object -Average).Average; $zsS = Get-StdDev $zsV", "{out} = @($zsV | ForEach-Object { ($_ - $zsM) / $zsS })", WV("")), ["stats"]],
  normalize: [L("$nmV = @({xs}); $nmLo = ($nmV | Measure-Object -Minimum).Minimum; $nmHi = ($nmV | Measure-Object -Maximum).Maximum", "{out} = @($nmV | ForEach-Object { ($_ - $nmLo) / ($nmHi - $nmLo) })", WV(""))],
  weighted_mean: [L("$wmX = @({xs}); $wmW = @({ws}); $wmS = 0; for ($i = 0; $i -lt $wmX.Count; $i++) { $wmS += $wmX[$i] * $wmW[$i] }", "{out} = $wmS / ($wmW | Measure-Object -Sum).Sum", W("weighted mean:"))],
  covariance: [L("$cvX = @({xs}); $cvY = @({ys}); $cvMx = ($cvX | Measure-Object -Average).Average; $cvMy = ($cvY | Measure-Object -Average).Average; $cvS = 0", "for ($i = 0; $i -lt $cvX.Count; $i++) { $cvS += ($cvX[$i] - $cvMx) * ($cvY[$i] - $cvMy) }; {out} = $cvS / ($cvX.Count - 1)", W("covariance:"))],
  conf_int: [L("$ciV = @({xs}); $ciM = ($ciV | Measure-Object -Average).Average; $ciSe = (Get-StdDev $ciV) / [math]::Sqrt($ciV.Count)", "$ciT = Get-TInv (1 - (1 - {c} / 100) / 2) ($ciV.Count - 1); {out} = @(($ciM - $ciT * $ciSe), ($ciM + $ciT * $ciSe))", `Write-Output ("mean $ciM confidence interval: " + ({out} -join ", "))`), ["stats", "pdist", "mstat"]],
  arith_seq: [L("{out} = @(0..({k} - 1) | ForEach-Object { {a} + $_ * {d} })", WV(""))],
  geom_seq: [L("{out} = @(0..({k} - 1) | ForEach-Object { {a} * [math]::Pow({q}, $_) })", WV(""))],
  dot: [L("$dX = @({xs}); $dY = @({ys}); {out} = 0; for ($i = 0; $i -lt $dX.Count; $i++) { {out} += $dX[$i] * $dY[$i] }", W("dot product:"))],
  cross: [L("$cA = @({xs}); $cB = @({ys}); {out} = @(($cA[1] * $cB[2] - $cA[2] * $cB[1]), ($cA[2] * $cB[0] - $cA[0] * $cB[2]), ($cA[0] * $cB[1] - $cA[1] * $cB[0]))", WV(""))],
  norm: [L("{out} = [math]::Sqrt((@({xs}) | ForEach-Object { $_ * $_ } | Measure-Object -Sum).Sum)", W("length:"))],
  angle_vec: [L("$avX = @({xs}); $avY = @({ys}); $avD = 0; for ($i = 0; $i -lt $avX.Count; $i++) { $avD += $avX[$i] * $avY[$i] }", "$avNx = [math]::Sqrt(($avX | ForEach-Object { $_ * $_ } | Measure-Object -Sum).Sum); $avNy = [math]::Sqrt(($avY | ForEach-Object { $_ * $_ } | Measure-Object -Sum).Sum)", "{out} = [math]::Acos($avD / ($avNx * $avNy)) * 180 / [math]::PI", W("angle (degrees):"))],
  distance: [L("$dsX = @({xs}); $dsY = @({ys}); $dsS = 0; for ($i = 0; $i -lt $dsX.Count; $i++) { $dsS += ($dsX[$i] - $dsY[$i]) * ($dsX[$i] - $dsY[$i]) }; {out} = [math]::Sqrt($dsS)", W("distance:"))],
  midpoint: [L("$mpX = @({xs}); $mpY = @({ys}); {out} = @(0..($mpX.Count - 1) | ForEach-Object { ($mpX[$_] + $mpY[$_]) / 2 })", WV("midpoint:"))],
  slope2: [L("$slP = @({xs}); $slQ = @({ys}); $slope = ($slQ[1] - $slP[1]) / ($slQ[0] - $slP[0]); $intercept = $slP[1] - $slope * $slP[0]", `Write-Output ("slope: $slope  line: y = $slope * x + $intercept")`)],
  heron: [L("$hS = ({a} + {b} + {c}) / 2; {out} = [math]::Sqrt($hS * ($hS - {a}) * ($hS - {b}) * ($hS - {c}))", W("area:"))],
  hypot: [L("{out} = [math]::Sqrt({a} * {a} + {b} * {b})", W("hypotenuse:"))],
  binom_pmf: [L("{out} = Get-BinomPmf2 {k} {n} {p}", W("P(X = k):")), ["pdist", "mstat"]],
  binom_cdf: [L("{out} = 0; for ($bi = 0; $bi -le {k}; $bi++) { {out} += Get-BinomPmf2 $bi {n} {p} }", W("P(X <= k):")), ["pdist", "mstat"]],
  binom_atleast: [L("{out} = 0; for ($bi = [int]({k}); $bi -le {n}; $bi++) { {out} += Get-BinomPmf2 $bi {n} {p} }", W("P(X >= k):")), ["pdist", "mstat"]],
  poisson: [L("{out} = [math]::Exp({k} * [math]::Log({l}) - {l} - (Get-LnGamma ({k} + 1)))", W("P(X = k):")), ["pdist"]],
  norm_below: [L("{out} = Get-NormCdf (({x} - {m}) / {s})", W("P(X < x):")), ["pdist"]],
  norm_above: [L("{out} = 1 - (Get-NormCdf (({x} - {m}) / {s}))", W("P(X > x):")), ["pdist"]],
  norm_between: [L("{out} = (Get-NormCdf (({b} - {m}) / {s})) - (Get-NormCdf (({a} - {m}) / {s}))", W("P(a < X < b):")), ["pdist"]],
  norm_quantile: [L("{out} = {m} + {s} * (Get-NormInv ({p} / 100))", W("value:")), ["pdist", "mstat"]],
  t_crit: [L("{out} = Get-TInv (1 - (1 - {c} / 100) / 2) {df}", W("t critical:")), ["pdist", "mstat"]],
  p_t: [L("{out} = Get-TP {t} {df}", W("two-sided p:")), ["pdist"]],
  p_z: [L("{out} = Get-GammaQ 0.5 ({z} * {z} / 2)", W("two-sided p:")), ["pdist"]],
  p_chi: [L("{out} = Get-ChiSqP {x} {df}", W("p:")), ["pdist"]],
  chi_crit: [L("{out} = Get-ChiSqInv {a} {df}", W("critical value:")), ["pdist", "mstat"]],
  expected: [L("$evX = @({xs}); $evP = @({ps}); {out} = 0; for ($i = 0; $i -lt $evX.Count; $i++) { {out} += $evX[$i] * $evP[$i] }", W("expected value:"))],
  cmod: [L("{out} = [math]::Sqrt({a} * {a} + {b} * {b})", W("modulus:"))],
  cpolar: [`Write-Output ("r = " + [math]::Sqrt({a} * {a} + {b} * {b}) + "  angle = " + [math]::Atan2({b}, {a}))`],
  cmul: [L("$cmRe = {a} * {c} - {b} * {d}; $cmIm = {a} * {d} + {b} * {c}", `Write-Output ("$cmRe" + $(if ($cmIm -lt 0) { " - " } else { " + " }) + [math]::Abs($cmIm) + "i")`)],
  n_props: [L("$npB = ({p1} + {p2}) / 2", "$npN = [math]::Pow((Get-NormInv (1 - {a} / 2)) * [math]::Sqrt(2 * $npB * (1 - $npB)) + (Get-NormInv {pw}) * [math]::Sqrt({p1} * (1 - {p1}) + {p2} * (1 - {p2})), 2) / [math]::Pow({p1} - {p2}, 2)", "{out} = [math]::Ceiling($npN)", `Write-Output ("people per group: " + {out} + " (two-sided, normal approximation)")`), ["pdist", "mstat"]],
  n_corr: [L("{out} = [math]::Ceiling([math]::Pow(((Get-NormInv (1 - {a} / 2)) + (Get-NormInv {pw})) / (0.5 * [math]::Log((1 + {r}) / (1 - {r}))), 2) + 3)", `Write-Output ("people needed: " + {out} + " (two-sided, Fisher z)")`), ["pdist", "mstat"]],
};
for (const e of MATH) {
  const m = PS_MORE[e.id]; if (!m || e.ps || e.fn?.ps) continue;
  e.ps = m[0]; if (m[1]) e.psHelpers = [...new Set([...(e.psHelpers || []), ...m[1]])];
}

// ------------------------------------------------------------------ C++ quantiles of t and chi-square (bisection on the p-value functions)
helper("cpp", "qinv", L(
  "static double t_inv(double p, double df) { double lo = 0, hi = 1000; for (int i = 0; i < 200; ++i) { double mid = (lo + hi) / 2; if (t_p_two_sided(mid, df) > 2 * (1 - p)) lo = mid; else hi = mid; } return (lo + hi) / 2; }",
  "static double chisq_inv(double alpha, double df) { double lo = 0, hi = 10000; for (int i = 0; i < 200; ++i) { double mid = (lo + hi) / 2; if (chisq_p_upper(mid, df) > alpha) lo = mid; else hi = mid; } return (lo + hi) / 2; }"));
const CPP_MORE: Record<string, string> = {
  t_crit: L("{out} = t_inv(1 - (1 - {c} / 100.0) / 2, {df});", "show(\"t critical:\", {out});"),
  chi_crit: L("{out} = chisq_inv({a}, {df});", "show(\"critical value:\", {out});"),
  conf_int: L("{ auto data = {xs}; double m = v_mean(data), se = v_sd(data) / std::sqrt((double)data.size()), t = t_inv(1 - (1 - {c} / 100.0) / 2, data.size() - 1.0);",
    "  {out} = {m - t * se, m + t * se}; std::cout << \"mean \" << m << \" \"; show_vec(\"confidence interval:\", {out}); }"),
};
for (const e of MATH) {
  const c = CPP_MORE[e.id]; if (!c || e.cpp) continue;
  e.cpp = c; e.cppNeeds = [...new Set([...(e.cppNeeds || []), "dist", ...(e.id === "conf_int" ? ["stats"] : [])])]; e.cppHelpers = [...new Set([...(e.cppHelpers || []), "qinv"])]; delete e.why;
}

// ------------------------------------------------------------------ PowerShell for algebra sentences
{
  const byId = (id: string) => MATH.find((e) => e.id === id)!;
  const ps = (e: Expr) => emit(e, "ps");
  byId("quadratic").ps = L("$qa = {a}; $qb = {b}; $qc = {c}; $disc = $qb * $qb - 4 * $qa * $qc", `Write-Output "discriminant: $disc"`,
    "if ($disc -ge 0) { Write-Output (\"roots: \" + ((-$qb + [math]::Sqrt($disc)) / (2 * $qa)) + \" \" + ((-$qb - [math]::Sqrt($disc)) / (2 * $qa))) }",
    "else { $re = -$qb / (2 * $qa); $im = [math]::Sqrt(-$disc) / (2 * $qa); Write-Output \"roots: $re+$($im)i $re-$($im)i\" }");
  byId("vertex").ps = L("$x0 = -({b}) / (2 * {a})", "Write-Output (\"vertex: x = $x0, y = \" + ({a} * $x0 * $x0 + {b} * $x0 + {c}))");
  const ev = byId("evaluate_at"); ev.fn = { ...ev.fn, ps: (s) => L(`$${vn(s, "v")} = ${ps(ex(s, "a"))}`, `{out} = ${ps(ex(s, "f"))}`, `Write-Output (${JSON.stringify(pretty(ex(s, "f")))} + " at ${vn(s, "v")} = $${vn(s, "v")} is " + {out})`) };
  const sys = byId("system2"); sys.fn = { ...sys.fn, ps: (s) => { const [a, b] = eqs(s);
    const f = (q: [Expr, Expr]) => `{ param($x, $y) (${ps(q[0])}) - (${ps(q[1])}) }`;
    return L(`$f1 = ${f(a)}; $f2 = ${f(b)}`,
      "# both equations are linear: read the coefficients off at three points",
      "$c1 = & $f1 0 0; $c2 = & $f2 0 0; $a11 = (& $f1 1 0) - $c1; $a12 = (& $f1 0 1) - $c1; $a21 = (& $f2 1 0) - $c2; $a22 = (& $f2 0 1) - $c2",
      "$det = $a11 * $a22 - $a12 * $a21",
      "if ([math]::Abs($det) -lt 1e-12) { Write-Output 'no unique solution (the equations are parallel or the same)' } else { $sx = (-$c1 * $a22 + $c2 * $a12) / $det; $sy = (-$a11 * $c2 + $a21 * $c1) / $det; Write-Output \"x = $sx, y = $sy\" }"); } };
}

// ------------------------------------------------------------------ PowerShell for numeric calculus
{
  const byId = (id: string) => MATH.find((e) => e.id === id)!;
  const ps = (e: Expr) => emit(e, "ps");
  const sb = (e: Expr, v: string) => `{ param($${v}) ${ps(e)} }`;
  const add = (id: string, f: (s: Record<string, any>) => string, helpers: string[] = []) => { const e = byId(id); e.fn = { ...e.fn, ps: f }; if (helpers.length) e.psHelpers = [...new Set([...(e.psHelpers || []), ...helpers])]; };
  add("newton", (s) => { const v = vn(s, "v"); return L(`$f = ${sb(ex(s, "f"), v)}; $df = ${sb(dOf(ex(s, "f"), v), v)}; $${v} = ${ps(ex(s, "a"))}`,
    `for ($step = 0; $step -lt 50; $step++) { $change = (& $f $${v}) / (& $df $${v}); $${v} -= $change; if ([math]::Abs($change) -lt 1e-12) { break } }`, `{out} = $${v}`, `Write-Output "root: $({out})"`); });
  add("bisect", (s) => { const v = vn(s, "v"); return L(`$f = ${sb(ex(s, "f"), v)}; $lo = ${ps(ex(s, "a"))}; $hi = ${ps(ex(s, "b"))}`,
    `if ((& $f $lo) * (& $f $hi) -gt 0) { Write-Output 'the function has the same sign at both ends, so bisection cannot start' } else {`,
    `  for ($i = 0; $i -lt 200; $i++) { $mid = ($lo + $hi) / 2; if ((& $f $lo) * (& $f $mid) -le 0) { $hi = $mid } else { $lo = $mid } }`, `  {out} = ($lo + $hi) / 2; Write-Output "root: $({out})" }`); });
  add("area_between", (s) => L(`{out} = Get-Integral { param($x) [math]::Abs((${ps(ex(s, "f"))}) - (${ps(ex(s, "g"))})) } ${ps(ex(s, "a"))} ${ps(ex(s, "b"))}`, `Write-Output "area between the curves: $({out})"`), ["calc"]);
  add("double_integral", (s) => { const v = vn(s, "v"), w = vn(s, "w", "y");
    return L(`$inner = { param($${w}) Get-Integral { param($${v}) ${ps(ex(s, "f"))} } ${ps(ex(s, "a"))} ${ps(ex(s, "b"))} 200 }`, `{out} = Get-Integral $inner ${ps(ex(s, "c"))} ${ps(ex(s, "d"))} 200`, `Write-Output "double integral = $({out})"`); }, ["calc"]);
  add("ode", (s) => L(`$f = { param($x, $y) ${ps(ex(s, "f"))} }; $x = ${ps(ex(s, "a"))}; $y = ${ps(ex(s, "b"))}; $xEnd = ${ps(ex(s, "c"))}; $steps = 1000; $h = ($xEnd - $x) / $steps`,
    `for ($i = 1; $i -le $steps; $i++) { $k1 = & $f $x $y; $k2 = & $f ($x + $h / 2) ($y + $h * $k1 / 2); $k3 = & $f ($x + $h / 2) ($y + $h * $k2 / 2); $k4 = & $f ($x + $h) ($y + $h * $k3)`,
    `  $y += $h * ($k1 + 2 * $k2 + 2 * $k3 + $k4) / 6; $x += $h; if ($i % ($steps / 10) -eq 0) { Write-Output ("x = {0:G6}  y = {1:G10}" -f $x, $y) } }`, `{out} = $y`));
  add("infinite_sum", (s) => { const v = vn(s, "v", "n"); return L(`$total = 0.0; $start = ${ps(ex(s, "a"))}`, `for ($${v} = $start; $${v} -lt $start + 100000; $${v}++) { $total += ${ps(ex(s, "f"))} }`, `Write-Output "sum ≈ $total (first 100000 terms)"`); });
  add("num_deriv_table", (s) => { const v = vn(s, "v"); return `for ($${v} = ${ps(ex(s, "a"))}; $${v} -le ${ps(ex(s, "b"))} + 1e-9; $${v} += ${ps(ex(s, "h"))}) { Write-Output ("$${v}$([char]9)" + (${ps(ex(s, "f"))})) }`; });
  add("tangent", (s) => { const v = vn(s, "v"); return L(`$at = ${ps(ex(s, "a"))}; $slope = & ${sb(dOf(ex(s, "f"), v), v)} $at; $y0 = & ${sb(ex(s, "f"), v)} $at`, `Write-Output "tangent: y = $slope * ${v} + $($y0 - $slope * $at)"`); });
  add("extrema", (s) => { const d = dOf(ex(s, "f"), "x"), d2 = dOf(d, "x");
    return L(`foreach ($p in (Find-Roots ${sb(d, "x")})) { $k = & ${sb(d2, "x")} $p; $fv = & ${sb(ex(s, "f"), "x")} $p`, `  Write-Output ("x = $p  f(x) = $fv  " + $(if ($k -gt 0) { 'minimum' } elseif ($k -lt 0) { 'maximum' } else { 'flat point' })) }`); }, ["calc"]);
}

// ------------------------------------------------------------------ PowerShell for the matrix sentences
{
  const byId = (id: string) => MATH.find((e) => e.id === id)!;
  const set = (id: string, code: string) => { const e = byId(id); e.ps = code; e.psHelpers = [...new Set([...(e.psHelpers || []), "curvefit", "matps"])]; };
  set("identity", L("{out} = New-Matrix {k} {k}; for ($mi = 0; $mi -lt {k}; $mi++) { {out}[$mi][$mi] = 1 }", "Show-Matrix {out}"));
  set("zeros", L("{out} = New-Matrix {k} {m}", "Show-Matrix {out}"));
  set("trace", L("{out} = 0.0; for ($mi = 0; $mi -lt {A}.Count; $mi++) { {out} += {A}[$mi][$mi] }", `Write-Output "trace: $({out})"`));
  set("matpow", L("{out} = Copy-Matrix {A}; for ($mi = 1; $mi -lt {k}; $mi++) { {out} = Get-MatMul {out} {A} }", "Show-Matrix {out}"));
  set("matadd", L("{out} = Copy-Matrix {A}; for ($mi = 0; $mi -lt {out}.Count; $mi++) { for ($mj = 0; $mj -lt {out}[$mi].Count; $mj++) { {out}[$mi][$mj] += {B}[$mi][$mj] } }", "Show-Matrix {out}"));
  set("matsub", L("{out} = Copy-Matrix {A}; for ($mi = 0; $mi -lt {out}.Count; $mi++) { for ($mj = 0; $mj -lt {out}[$mi].Count; $mj++) { {out}[$mi][$mj] -= {B}[$mi][$mj] } }", "Show-Matrix {out}"));
  set("matscale", L("{out} = Copy-Matrix {A}; foreach ($row in {out}) { for ($mj = 0; $mj -lt $row.Count; $mj++) { $row[$mj] *= {k} } }", "Show-Matrix {out}"));
  set("fnorm", L("{out} = 0.0; foreach ($row in {A}) { foreach ($x in $row) { {out} += $x * $x } }; {out} = [math]::Sqrt({out})", `Write-Output "norm: $({out})"`));
  set("outer", L("$oa = {xs}; $ob = {ys}; {out} = New-Matrix $oa.Count $ob.Count", "for ($mi = 0; $mi -lt $oa.Count; $mi++) { for ($mj = 0; $mj -lt $ob.Count; $mj++) { {out}[$mi][$mj] = $oa[$mi] * $ob[$mj] } }", "Show-Matrix {out}"));
  set("cholesky", L("$n = {A}.Count; $low = New-Matrix $n $n",
    "for ($mi = 0; $mi -lt $n; $mi++) { for ($mj = 0; $mj -le $mi; $mj++) { $s = {A}[$mi][$mj]; for ($mk = 0; $mk -lt $mj; $mk++) { $s -= $low[$mi][$mk] * $low[$mj][$mk] }; $low[$mi][$mj] = $(if ($mi -eq $mj) { [math]::Sqrt($s) } else { $s / $low[$mj][$mj] }) } }",
    "Show-Matrix $low"));
  set("qr", L("$qr = Get-QR {A}", "Write-Output 'Q ='", "Show-Matrix $qr[0]", "Write-Output 'R ='", "Show-Matrix $qr[1]"));
  set("svd", L("# singular values = square roots of the eigenvalues of A'A", "$ev = Get-Eigenvalues (Get-MatMul (Get-Transpose {A}) {A})", `Write-Output ("singular values: " + (($ev | ForEach-Object { [math]::Sqrt([math]::Max(0.0, $_)) }) -join ', '))`));
  set("cond", L("$ev = @(Get-Eigenvalues (Get-MatMul (Get-Transpose {A}) {A}) | ForEach-Object { [math]::Sqrt([math]::Max(0.0, $_)) })", "{out} = $ev[0] / $ev[-1]", `Write-Output "condition number: $({out})"`));
  set("pinv", L("# (A'A)^-1 A' (A with independent columns)", "{out} = Get-MatMul (Get-Inverse (Get-MatMul (Get-Transpose {A}) {A})) (Get-Transpose {A})", "Show-Matrix {out}"));
  set("lu", L("$n = {A}.Count; $up = Copy-Matrix {A}; $low = New-Matrix $n $n; $perm = @(0..($n - 1))",
    "for ($c = 0; $c -lt $n; $c++) { $p = $c; for ($r = $c + 1; $r -lt $n; $r++) { if ([math]::Abs($up[$r][$c]) -gt [math]::Abs($up[$p][$c])) { $p = $r } }",
    "  if ($p -ne $c) { $t = $up[$p]; $up[$p] = $up[$c]; $up[$c] = $t; $t = $low[$p]; $low[$p] = $low[$c]; $low[$c] = $t; $t = $perm[$p]; $perm[$p] = $perm[$c]; $perm[$c] = $t }",
    "  for ($r = $c + 1; $r -lt $n; $r++) { $f = $up[$r][$c] / $up[$c][$c]; $low[$r][$c] = $f; for ($mk = $c; $mk -lt $n; $mk++) { $up[$r][$mk] -= $f * $up[$c][$mk] } } }",
    "for ($mi = 0; $mi -lt $n; $mi++) { $low[$mi][$mi] = 1 }",
    "Write-Output ('row order (P): ' + ($perm -join ', ')); Write-Output 'L ='; Show-Matrix $low; Write-Output 'U ='; Show-Matrix $up"));
}
