// Statistics procedures on a loaded table: frequencies, descriptives, crosstabs, group comparisons,
// models (GLM, mixed, ordinal, multinomial, survival), reliability, factor/cluster/discriminant analysis,
// power, data preparation and diagnostic plots.
import { Entry, helper, SlotVal } from "./core";
import { emit, substitute, vars, Expr } from "../expr";

const R = String.raw;
type T = Partial<Pick<Entry, "py" | "r" | "cpp" | "ps">>;
const P = (id: string, group: string, patterns: string | string[], example: string, code: T, more: Partial<Entry> = {}): Entry => ({
  id, group, patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", needsTable: true,
  why: "This procedure is available in Python and R. Switch the language in the panel.",
  pyImports: ["import pandas as pd"], pyPkgs: ["pandas"], ...code, ...more,
  ...(more.pyImports ? { pyImports: ["import pandas as pd", ...more.pyImports] } : {}),
  ...(more.pyPkgs ? { pyPkgs: ["pandas", ...more.pyPkgs] } : {}),
});
const SC = ["from scipy import stats"], SCP = ["scipy"];
const SM = ["import statsmodels.api as sm", "import statsmodels.formula.api as smf"], SMP = ["statsmodels"];
const PLT = ["import matplotlib.pyplot as plt"], PLTP = ["matplotlib"];

helper("cpp", "tukey", R`// studentized range distribution: P(Q < q) for k means and df degrees of freedom (numerical integration)
static double prange_inf(double q, double k) {
    const int n = 400; double a = -8, b = 8, h = (b - a) / n, s = 0;
    for (int i = 0; i <= n; ++i) { double z = a + i * h, w = (i == 0 || i == n) ? 1 : (i % 2 ? 4 : 2);
        double inner = norm_cdf(z) - norm_cdf(z - q); s += w * std::exp(-z * z / 2) / std::sqrt(2 * M_PI) * std::pow(std::max(inner, 0.0), k - 1); }
    return k * s * h / 3;
}
static double ptukey(double q, double k, double df) {
    if (df > 100000) return prange_inf(q, k);
    double sd = 1 / std::sqrt(2 * df), lo = std::max(1e-6, 1 - 10 * sd), hi = 1 + 10 * sd; if (df < 30) { lo = 1e-6; hi = 4; }
    const int n = 300; double h = (hi - lo) / n, s = 0, lc = df / 2 * std::log(df) - std::lgamma(df / 2) - (df / 2 - 1) * std::log(2.0);
    for (int i = 0; i <= n; ++i) { double x = lo + i * h, w = (i == 0 || i == n) ? 1 : (i % 2 ? 4 : 2);
        s += w * std::exp(lc + (df - 1) * std::log(x) - df * x * x / 2) * prange_inf(q * x, k); }
    return std::min(1.0, s * h / 3);
}
static void tukey_hsd(std::vector<std::pair<std::string, std::vector<double>>> g) {
    std::sort(g.begin(), g.end(), [](auto& a, auto& b) { return a.first < b.first; }); double N = 0, ssw = 0;
    for (auto& [n, v] : g) { N += v.size(); double m = v_mean(v); for (double x : v) ssw += (x - m) * (x - m); }
    double k = g.size(), df = N - k, mse = ssw / df;
    std::cout << std::left << std::setw(24) << "comparison" << std::right << std::setw(12) << "difference" << std::setw(12) << "p (Tukey)" << "\n";
    for (size_t a = 0; a < g.size(); ++a) for (size_t b = a + 1; b < g.size(); ++b) {
        double d = v_mean(g[b].second) - v_mean(g[a].second), se = std::sqrt(mse / 2 * (1.0 / g[a].second.size() + 1.0 / g[b].second.size())), q = std::fabs(d) / se;
        std::cout << std::left << std::setw(24) << (g[b].first + " - " + g[a].first) << std::right << std::setw(12) << d << std::setw(12); double pv = 1 - ptukey(q, k, df); if (pv < 1e-10) std::cout << "<1e-10"; else std::cout << pv; std::cout << "\n"; }
}`);

helper("cpp", "glm_ss", R`// residual sum of squares of y ~ X (X already holds the intercept column) by the normal equations
static double rss_of(const Mat& X, const std::vector<double>& y) {
    size_t n = X.size(), p = X[0].size(); Mat XtX(p, std::vector<double>(p, 0)); std::vector<double> Xty(p, 0);
    for (size_t i = 0; i < n; ++i) for (size_t a = 0; a < p; ++a) { Xty[a] += X[i][a] * y[i]; for (size_t b = 0; b < p; ++b) XtX[a][b] += X[i][a] * X[i][b]; }
    Mat inv = inverse(XtX); std::vector<double> beta(p, 0); for (size_t a = 0; a < p; ++a) for (size_t b = 0; b < p; ++b) beta[a] += inv[a][b] * Xty[b];
    double r = 0; for (size_t i = 0; i < n; ++i) { double f = 0; for (size_t a = 0; a < p; ++a) f += X[i][a] * beta[a]; r += (y[i] - f) * (y[i] - f); } return r;
}
// dummy columns (treatment coding, first level dropped) of a text column
static std::vector<std::vector<double>> dummies(const std::vector<std::string>& g) {
    std::vector<std::string> lv = g; std::sort(lv.begin(), lv.end()); lv.erase(std::unique(lv.begin(), lv.end()), lv.end());
    std::vector<std::vector<double>> out(g.size()); for (size_t i = 0; i < g.size(); ++i) for (size_t l = 1; l < lv.size(); ++l) out[i].push_back(g[i] == lv[l] ? 1.0 : 0.0); return out;
}
static Mat join_cols(const std::vector<std::vector<std::vector<double>>>& blocks, size_t n) { Mat X(n); for (size_t i = 0; i < n; ++i) { X[i].push_back(1.0); for (auto& b : blocks) X[i].insert(X[i].end(), b[i].begin(), b[i].end()); } return X; }
static void ss_row(const std::string& name, double ss, double df, double mse, double dfe) { double F = ss / df / mse; std::cout << std::left << std::setw(22) << name << std::right << std::setw(6) << df << std::setw(14) << ss << std::setw(12) << F << std::setw(14) << f_p_upper(F, df, dfe) << "\n"; }`);

helper("cpp", "wls", R`// weighted least squares: beta and (X'WX)^-1
static std::pair<std::vector<double>, Mat> wls(const Mat& X, const std::vector<double>& y, const std::vector<double>& w) {
    size_t n = X.size(), p = X[0].size(); Mat A(p, std::vector<double>(p, 0)); std::vector<double> b(p, 0);
    for (size_t i = 0; i < n; ++i) for (size_t a = 0; a < p; ++a) { b[a] += w[i] * X[i][a] * y[i]; for (size_t c = 0; c < p; ++c) A[a][c] += w[i] * X[i][a] * X[i][c]; }
    Mat inv = inverse(A); std::vector<double> beta(p, 0); for (size_t a = 0; a < p; ++a) for (size_t c = 0; c < p; ++c) beta[a] += inv[a][c] * b[c]; return {beta, inv};
}
static void complete_rows(const Table& t, const std::string& yname, const std::vector<std::string>& xs, std::vector<double>& y, Mat& X) {
    auto yv = t.num(yname); std::vector<std::vector<double>> c; for (auto& x : xs) c.push_back(t.num(x));
    for (size_t i = 0; i < yv.size(); ++i) { std::vector<double> r{1.0}; bool ok = !std::isnan(yv[i]); for (auto& v : c) { ok = ok && !std::isnan(v[i]); r.push_back(v[i]); } if (ok) { y.push_back(yv[i]); X.push_back(r); } }
}`);

helper("cpp", "jacobi", R`// eigenvalues and eigenvectors of a symmetric matrix (Jacobi rotations), sorted from largest
static void sym_eigen(Mat a, std::vector<double>& vals, Mat& vecs) {
    size_t n = a.size(); vecs.assign(n, std::vector<double>(n, 0)); for (size_t i = 0; i < n; ++i) vecs[i][i] = 1;
    for (int sweep = 0; sweep < 100; ++sweep) { double off = 0; for (size_t p = 0; p < n; ++p) for (size_t q = p + 1; q < n; ++q) off += a[p][q] * a[p][q]; if (off < 1e-22) break;
        for (size_t p = 0; p < n; ++p) for (size_t q = p + 1; q < n; ++q) { if (std::fabs(a[p][q]) < 1e-300) continue;
            double th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = (th >= 0 ? 1 : -1) / (std::fabs(th) + std::sqrt(th * th + 1)), c = 1 / std::sqrt(t * t + 1), s = t * c;
            for (size_t k = 0; k < n; ++k) { double akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
            for (size_t k = 0; k < n; ++k) { double apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
            for (size_t k = 0; k < n; ++k) { double vkp = vecs[k][p], vkq = vecs[k][q]; vecs[k][p] = c * vkp - s * vkq; vecs[k][q] = s * vkp + c * vkq; } } }
    std::vector<size_t> o(n); for (size_t i = 0; i < n; ++i) o[i] = i; std::sort(o.begin(), o.end(), [&](size_t x, size_t y) { return a[x][x] > a[y][y]; });
    vals.clear(); Mat v(n, std::vector<double>(n)); for (size_t j = 0; j < n; ++j) { vals.push_back(a[o[j]][o[j]]); for (size_t i = 0; i < n; ++i) v[i][j] = vecs[i][o[j]]; } vecs = v;
}`);

helper("cpp", "randominc", "#include <random>");
helper("ps", "pdist", R`function Get-LnGamma([double]$x) {
    $c = 76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5
    $y = $x; $tmp = $x + 5.5; $tmp -= ($x + 0.5) * [math]::Log($tmp); $ser = 1.000000000190015
    foreach ($cj in $c) { $y += 1; $ser += $cj / $y }; return -$tmp + [math]::Log(2.5066282746310005 * $ser / $x)
}
function Get-GammaQ([double]$a, [double]$x) {
    # upper regularized incomplete gamma Q(a, x)
    if ($x -le 0) { return 1.0 }
    $gln = Get-LnGamma $a
    if ($x -lt $a + 1) { $ap = $a; $sum = 1 / $a; $del = $sum; for ($n = 1; $n -le 500; $n++) { $ap += 1; $del *= $x / $ap; $sum += $del; if ([math]::Abs($del) -lt [math]::Abs($sum) * 3e-16) { break } }
        return 1 - $sum * [math]::Exp(-$x + $a * [math]::Log($x) - $gln) }
    $bb = $x + 1 - $a; $cc = 1 / 1e-300; $dd = 1 / $bb; $h = $dd
    for ($i = 1; $i -le 500; $i++) { $an = -$i * ($i - $a); $bb += 2; $dd = $an * $dd + $bb; if ([math]::Abs($dd) -lt 1e-300) { $dd = 1e-300 }; $cc = $bb + $an / $cc; if ([math]::Abs($cc) -lt 1e-300) { $cc = 1e-300 }; $dd = 1 / $dd; $del = $dd * $cc; $h *= $del; if ([math]::Abs($del - 1) -lt 3e-16) { break } }
    return [math]::Exp(-$x + $a * [math]::Log($x) - $gln) * $h
}
function Get-BetaCF([double]$a, [double]$b, [double]$x) {
    $qab = $a + $b; $qap = $a + 1; $qam = $a - 1; $cc = 1.0; $dd = 1 - $qab * $x / $qap; if ([math]::Abs($dd) -lt 1e-300) { $dd = 1e-300 }; $dd = 1 / $dd; $h = $dd
    for ($m = 1; $m -le 500; $m++) { $m2 = 2 * $m; $aa = $m * ($b - $m) * $x / (($qam + $m2) * ($a + $m2))
        $dd = 1 + $aa * $dd; if ([math]::Abs($dd) -lt 1e-300) { $dd = 1e-300 }; $cc = 1 + $aa / $cc; if ([math]::Abs($cc) -lt 1e-300) { $cc = 1e-300 }; $dd = 1 / $dd; $h *= $dd * $cc
        $aa = -($a + $m) * ($qab + $m) * $x / (($a + $m2) * ($qap + $m2))
        $dd = 1 + $aa * $dd; if ([math]::Abs($dd) -lt 1e-300) { $dd = 1e-300 }; $cc = 1 + $aa / $cc; if ([math]::Abs($cc) -lt 1e-300) { $cc = 1e-300 }; $dd = 1 / $dd; $del = $dd * $cc; $h *= $del; if ([math]::Abs($del - 1) -lt 3e-16) { break } }
    return $h
}
function Get-BetaI([double]$a, [double]$b, [double]$x) {
    if ($x -le 0) { return 0.0 }; if ($x -ge 1) { return 1.0 }
    $bt = [math]::Exp((Get-LnGamma ($a + $b)) - (Get-LnGamma $a) - (Get-LnGamma $b) + $a * [math]::Log($x) + $b * [math]::Log(1 - $x))
    if ($x -lt ($a + 1) / ($a + $b + 2)) { return $bt * (Get-BetaCF $a $b $x) / $a }; return 1 - $bt * (Get-BetaCF $b $a (1 - $x)) / $b
}
function Get-ChiSqP([double]$x, [double]$df) { return Get-GammaQ ($df / 2) ($x / 2) }
function Get-FP([double]$f, [double]$d1, [double]$d2) { if ($f -le 0) { return 1.0 }; return Get-BetaI ($d2 / 2) ($d1 / 2) ($d2 / ($d2 + $d1 * $f)) }
function Get-TP([double]$t, [double]$df) { return Get-BetaI ($df / 2) 0.5 ($df / ($df + $t * $t)) }
function Get-NormCdf([double]$z) { $q = 0.5 * (Get-GammaQ 0.5 ($z * $z / 2)); if ($z -lt 0) { return $q }; return 1 - $q }`);

helper("r", "describe_cols", R`describe_cols <- function(d) {
  # n, mean, sd, min, max, skewness and kurtosis (sample-adjusted, like most statistics packages)
  out <- t(sapply(d, function(x) {
    x <- as.numeric(x); x <- x[!is.na(x)]; n <- length(x); m <- mean(x); s <- sd(x)
    c(n = n, mean = m, sd = s, min = min(x), max = max(x),
      skewness = n * sum((x - m)^3) / ((n - 1) * (n - 2) * s^3),
      kurtosis = n * (n + 1) * sum((x - m)^4) / ((n - 1) * (n - 2) * (n - 3) * s^4) - 3 * (n - 1)^2 / ((n - 2) * (n - 3)))
  }))
  round(out, 4)
}`);
helper("python", "cronbach", R`def cronbach_alpha(items):
    """Cronbach's alpha for a table whose columns are the items (rows with a missing item are left out)."""
    items = items.dropna()
    k = items.shape[1]
    return k / (k - 1) * (1 - items.var(ddof=1).sum() / items.sum(axis=1).var(ddof=1))`);
helper("r", "cronbach", R`cronbach_alpha <- function(items) {
  # Cronbach's alpha for a table whose columns are the items (rows with a missing item are left out)
  items <- na.omit(items); k <- ncol(items)
  k / (k - 1) * (1 - sum(apply(items, 2, var)) / var(rowSums(items)))
}`);
helper("cpp", "group_stats", R`static void group_means(const Table& t, const std::string& value, const std::string& group) {
    std::cout << value << " by " << group << "\n" << std::left << std::setw(16) << "group" << std::right << std::setw(8) << "n" << std::setw(14) << "mean" << std::setw(14) << "sd" << "\n";
    for (auto& [g, v] : groups_of(t, value, group)) std::cout << std::left << std::setw(16) << g << std::right << std::setw(8) << v.size() << std::setw(14) << v_mean(v) << std::setw(14) << v_sd(v) << "\n";
}`);

// code for "compute new = formula" where the formula's names are columns
const colExpr = (e: Expr, lang: "py" | "r"): string => {
  const m: Record<string, Expr> = {};
  for (const v of vars(e)) if (v !== "pi" && v !== "e") m[v] = { k: "var", n: lang === "py" ? `{df}["${v}"]` : v };
  const s = emit(substitute(e, m), lang === "py" ? "py" : "r");
  return lang === "py" ? s.replace(/math\.(?!pi\b|e\b)/g, "np.").replace(/math\.pi/g, "np.pi").replace(/math\.e\b/g, "np.e") : s;
};
const mapping = (raw: string): [string, string][] => raw.split(/\s*[,;]\s*(?:and\s+)?|\s+and\s+/).map((p) => p.split(/\s*(?:=|->|→|to|becomes)\s*/)).filter((x) => x.length === 2).map(([a, b]) => [a.replace(/^["']|["']$/g, ""), b.replace(/^["']|["']$/g, "")]);
const lit = (v: string) => (/^-?\d+(\.\d+)?$/.test(v) ? v : JSON.stringify(v));
const sv = (s: Record<string, SlotVal>, k: string) => s[k] as any;

export const STATS: Entry[] = [
  // ============================================================ Data files and preparation
  P("dropna", "Preparing data", ["(remove|drop|delete|exclude) (rows|cases|observations) with (any )?missing (values|data)", "listwise deletion", "(remove|drop) missing (values|data)"], "Remove rows with missing values",
    { py: R`n_before = len({df})
{df} = {df}.dropna()
print(n_before - len({df}), "rows with missing values removed,", len({df}), "left")`,
      r: R`n_before <- nrow({df})
{df} <- na.omit({df})
cat(n_before - nrow({df}), "rows with missing values removed,", nrow({df}), "left\n")`,
      cpp: R`{ size_t n = {df}.rows.size(); std::vector<std::vector<std::string>> keep; for (auto& r : {df}.rows) { bool ok = true; for (auto& v : r) if (v.empty() || v == "NA") ok = false; if (ok) keep.push_back(r); } {df}.rows = keep; std::cout << n - keep.size() << " rows with missing values removed, " << keep.size() << " left\n"; }` }, { cppNeeds: ["table"] }),
  P("dropna_col", "Preparing data", ["(remove|drop|delete|exclude) (rows|cases) with (a )?missing {y}", "(remove|drop|delete|exclude) (rows|cases) where {y} is missing"], "Remove rows with missing gc",
    { py: R`{df} = {df}.dropna(subset=[{y}])
print(len({df}), "rows left")`, r: R`{df} <- {df}[!is.na({df}[[{y}]]) & {df}[[{y}]] != "", , drop = FALSE]
cat(nrow({df}), "rows left\n")`,
      cpp: R`{ int c = {df}.idx({y}); size_t n = {df}.rows.size(); std::vector<std::vector<std::string>> keep; for (auto& r : {df}.rows) if (!r[c].empty() && r[c] != "NA") keep.push_back(r); {df}.rows = keep; std::cout << n - keep.size() << " rows removed, " << keep.size() << " left\n"; }` }, { cppNeeds: ["table"], slots: { y: "col" } }),
  P("compute", "Preparing data", ["compute {name} = {f}", "(create|make|add) (a )?(new )?(column|variable) {name} = {f}", "(create|make|add) (a )?(new )?(column|variable) (called|named) {name} (as|=) {f}"], "Compute ratio = reads / 1000000",
    {}, { slots: { name: "var" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"], fn: {
      python: (s) => `{df}["${sv(s, "name").n}"] = ${colExpr(sv(s, "f").e, "py")}\nprint({df}[["${sv(s, "name").n}"]].head())`,
      r: (s) => `{df}$${sv(s, "name").n} <- with({df}, ${colExpr(sv(s, "f").e, "r")})\nprint(head({df}["${sv(s, "name").n}"]))`,
      cpp: (s) => { const e = sv(s, "f").e, name = sv(s, "name").n; const vs = [...vars(e)].filter((v) => v !== "pi" && v !== "e");
        return `{ ${vs.map((v) => `auto col_${v} = {df}.num("${v}");`).join(" ")} {df}.cols.push_back("${name}");
  for (size_t i = 0; i < {df}.rows.size(); ++i) { ${vs.map((v) => `double ${v} = col_${v}[i];`).join(" ")} std::ostringstream o; o << std::setprecision(10) << (${emit(e, "cpp")}); {df}.rows[i].push_back(o.str()); }
  std::cout << "added ${name}\\n"; }`; },
    } }),
  P("recode", "Preparing data", ["recode {y} (into|as) {name} (with|using) {map}", "recode {y} (with|using) {map}"], "Recode tissue into organ_system with liver = digestive, brain = nervous",
    {}, { slots: { y: "col", name: "var", map: "raw" }, cppNeeds: ["table"], cppHelpers: ["mapinc"], fn: {
      python: (s) => { const y = sv(s, "y").n, to = s.name ? sv(s, "name").n : y; const m = mapping(sv(s, "map").s); return `${"{df}"}["${to}"] = {df}["${y}"].replace({${m.map(([a, b]) => `${lit(a)}: ${lit(b)}`).join(", ")}})\nprint({df}["${to}"].value_counts())`; },
      r: (s) => { const y = sv(s, "y").n, to = s.name ? sv(s, "name").n : y; const m = mapping(sv(s, "map").s); const num = m.every(([, b]) => /^-?\d+(\.\d+)?$/.test(b));
        return R`recode_map <- c(${m.map(([a, b]) => `"${a}" = "${b}"`).join(", ")})
old <- as.character({df}[["${y}"]])
{df}[["${to}"]] <- ` + (num ? "as.numeric(" : "") + R`ifelse(old %in% names(recode_map), recode_map[old], old)` + (num ? ")" : "") + R`
print(table({df}[["${to}"]]))`; },

      cpp: (s) => { const y = sv(s, "y").n, to = s.name ? sv(s, "name").n : y; const m = mapping(sv(s, "map").s);
        return `{ std::map<std::string, std::string> rec = {${m.map(([a, b]) => `{${JSON.stringify(a)}, ${JSON.stringify(b)}}`).join(", ")}}; int c = {df}.idx("${y}");` + (to === y ? "" : ` {df}.cols.push_back("${to}"); for (auto& r : {df}.rows) r.push_back(r[c]); c = (int){df}.cols.size() - 1;`) + `
  std::map<std::string, int> count; for (auto& r : {df}.rows) { auto it = rec.find(r[c]); if (it != rec.end()) r[c] = it->second; count[r[c]]++; } for (auto& [k, n] : count) std::cout << k << "\\t" << n << "\\n"; }`; },
    } }),
  P("bin", "Preparing data", ["(split|cut|bin|categori(s|z)e|divide) {y} into {k} (equal )?(groups|bins|categories|quantiles)"], "Split age into 4 groups",
    { py: R`{df}["{y:txt}_group"] = pd.qcut({df}[{y}], {k}, labels=False, duplicates="drop") + 1
print({df}["{y:txt}_group"].value_counts().sort_index())`,
      r: R`breaks <- unique(quantile({df}[[{y}]], probs = seq(0, 1, length.out = {k} + 1), na.rm = TRUE))
{df}[["{y:txt}_group"]] <- cut({df}[[{y}]], breaks, include.lowest = TRUE, labels = FALSE)
print(table({df}[["{y:txt}_group"]]))`,
      cpp: R`{ auto x = {df}.num({y}); std::vector<double> v; for (double d : x) if (!std::isnan(d)) v.push_back(d); std::sort(v.begin(), v.end());
  auto q = [&](double p) { double h = (v.size() - 1) * p; size_t lo = (size_t)std::floor(h), hi = (size_t)std::ceil(h); return v[lo] + (h - lo) * (v[hi] - v[lo]); };
  std::vector<double> br; for (int k = 0; k <= {k}; ++k) br.push_back(q((double)k / {k})); br.erase(std::unique(br.begin(), br.end()), br.end());
  {df}.cols.push_back("{y:txt}_group"); std::map<int, int> count;
  for (size_t i = 0; i < x.size(); ++i) { std::string g; if (!std::isnan(x[i])) { int b = 1; while (b < (int)br.size() - 1 && x[i] > br[b]) ++b; g = std::to_string(b); count[b]++; } {df}.rows[i].push_back(g); }
  for (auto& [b, n] : count) std::cout << b << "\t" << n << "\n"; }`,
      ps: R`$vals = @({df} | ForEach-Object { ConvertTo-Number $_.({y}) } | Where-Object { $null -ne $_ } | Sort-Object)
function Get-Q7($v, $p) { $h = ($v.Count - 1) * $p; $lo = [math]::Floor($h); $hi = [math]::Ceiling($h); return $v[$lo] + ($h - $lo) * ($v[$hi] - $v[$lo]) }
$br = @(0..{k} | ForEach-Object { Get-Q7 $vals ($_ / {k}) } | Select-Object -Unique)
foreach ($row in {df}) { $v = ConvertTo-Number $row.({y}); $grpNo = $null; if ($null -ne $v) { $grpNo = 1; while ($grpNo -lt $br.Count - 1 -and $v -gt $br[$grpNo]) { $grpNo++ } }; $row | Add-Member -NotePropertyName '{y:txt}_group' -NotePropertyValue $grpNo -Force }
{df} | Group-Object '{y:txt}_group' | Sort-Object Name | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }` }, { psHelpers: ["num"], cppNeeds: ["table"], cppHelpers: ["mapinc"], slots: { y: "col", k: "int" } }),
  P("rank", "Preparing data", ["rank {y}", "(add|compute) ranks (of|for) {y}"], "Rank reads",
    { py: R`{df}["{y:txt}_rank"] = {df}[{y}].rank()
print({df}[[{y}, "{y:txt}_rank"]].head())`, r: R`{df}[["{y:txt}_rank"]] <- rank({df}[[{y}]], na.last = "keep")
print(head({df}[c({y}, "{y:txt}_rank")]))`,
      cpp: R`{ auto x = {df}.num({y}); std::vector<size_t> o; for (size_t i = 0; i < x.size(); ++i) if (!std::isnan(x[i])) o.push_back(i); std::sort(o.begin(), o.end(), [&](size_t a, size_t b) { return x[a] < x[b]; });
  std::vector<double> rk(x.size(), NAN); for (size_t i = 0; i < o.size();) { size_t j = i; while (j < o.size() && x[o[j]] == x[o[i]]) ++j; for (size_t k = i; k < j; ++k) rk[o[k]] = (i + 1 + j) / 2.0; i = j; }
  {df}.cols.push_back("{y:txt}_rank"); for (size_t i = 0; i < x.size(); ++i) { std::ostringstream os; if (!std::isnan(rk[i])) os << rk[i]; {df}.rows[i].push_back(os.str()); } std::cout << "added {y:txt}_rank\n"; }` }, { cppNeeds: ["table"], slots: { y: "col" } }),
  P("zcol", "Preparing data", ["standardi(s|z)e (the column )?{y}", "(add|save) z(-| )?scores (of|for) {y}( as a (new )?column)?"], "Standardize reads",
    { py: R`{df}["z_{y:txt}"] = ({df}[{y}] - {df}[{y}].mean()) / {df}[{y}].std()
print({df}[[{y}, "z_{y:txt}"]].head())`, r: R`{df}[["z_{y:txt}"]] <- as.numeric(scale({df}[[{y}]]))
print(head({df}[c({y}, "z_{y:txt}")]))`,
      cpp: R`{ auto x = {df}.num({y}); std::vector<double> v; for (double d : x) if (!std::isnan(d)) v.push_back(d); double m = v_mean(v), sd = v_sd(v);
  {df}.cols.push_back("{y:txt}_z"); for (size_t i = 0; i < x.size(); ++i) { std::ostringstream os; if (!std::isnan(x[i])) os << std::setprecision(8) << (x[i] - m) / sd; {df}.rows[i].push_back(os.str()); } std::cout << "added {y:txt}_z (mean " << m << ", sd " << sd << ")\n"; }` }, { cppNeeds: ["table", "stats"], slots: { y: "col" } }),
  P("keepcols", "Preparing data", ["keep (only )?(the )?columns {cols}", "select (the )?(columns|variables) {cols}"], "Keep only the columns sample, tissue and reads",
    { py: R`{df} = {df}[{cols}]
print(list({df}.columns))`, r: R`{df} <- {df}[{cols}]
print(names({df}))`,
      cpp: R`{ std::vector<std::string> want = {cols}; std::vector<int> ix; for (auto& c : want) ix.push_back({df}.idx(c)); for (auto& r : {df}.rows) { std::vector<std::string> nr; for (int i : ix) nr.push_back(r[i]); r = nr; } {df}.cols = want; std::cout << "kept " << want.size() << " columns\n"; }` }, { cppNeeds: ["table"], slots: { cols: "cols" } }),
  P("dropcols", "Preparing data", ["(drop|remove|delete) (the )?columns? {cols}"], "Drop the column batch",
    { py: R`{df} = {df}.drop(columns={cols})
print(list({df}.columns))`, r: R`{df} <- {df}[setdiff(names({df}), {cols})]
print(names({df}))`,
      cpp: R`{ for (auto& c : std::vector<std::string>{cols}) { int i = {df}.idx(c); {df}.cols.erase({df}.cols.begin() + i); for (auto& r : {df}.rows) r.erase(r.begin() + i); } std::cout << {df}.cols.size() << " columns left\n"; }` }, { cppNeeds: ["table"], slots: { cols: "cols" } }),
  P("rename", "Preparing data", ["rename (the column )?{y} (to|as) {name}"], "Rename gc to gc_content",
    { py: R`{df} = {df}.rename(columns={{y}: "{name}"})
print(list({df}.columns))`, r: R`names({df})[names({df}) == {y}] <- "{name}"
print(names({df}))`,
      cpp: R`{df}.cols[{df}.idx({y})] = "{name}"; std::cout << "renamed {y:txt} to {name}\n";` }, { cppNeeds: ["table"], slots: { y: "col", name: "var" } }),
  P("merge", "Preparing data", ["merge (it )?with {file} (by|on|using) {key}", "join (it )?with {file} (by|on|using) {key}"], "Merge with \"clinical.csv\" by sample",
    {}, { slots: { file: "raw", key: "col" }, cppNeeds: ["table"], cppHelpers: ["mapinc"], fn: {
      python: (s) => { const f = sv(s, "file").s.replace(/^["']|["']$/g, ""); const rd = /\.xlsx?$/i.test(f) ? "read_excel" : /\.(tsv|tab|txt)$/i.test(f) ? "read_table" : /\.sav$/i.test(f) ? "sav" : "read_csv";
        return (rd === "sav" ? `import pyreadstat\nother, _ = pyreadstat.read_sav(${JSON.stringify(f)})` : `other = pd.${rd}(${JSON.stringify(f)})`) + `\n{df} = {df}.merge(other, on={key})\nprint(len({df}), "rows,", len({df}.columns), "columns after merging")`; },
      r: (s) => { const f = sv(s, "file").s.replace(/^["']|["']$/g, ""); const rd = /\.sav$/i.test(f) ? `as.data.frame(haven::read_sav(${JSON.stringify(f)}))` : /\.(tsv|tab|txt)$/i.test(f) ? `read.delim(${JSON.stringify(f)})` : `read.csv(${JSON.stringify(f)})`;
        return `other <- ${rd}\n{df} <- merge({df}, other, by = {key})\ncat(nrow({df}), "rows,", ncol({df}), "columns after merging\\n")`; },

      cpp: (s) => { const f = sv(s, "file").s.replace(/^["']|["']$/g, ""); if (/\.(xlsx?|sav)$/i.test(f)) return { unsupported: "C++ reads CSV and TSV files; switch to Python or R to merge an Excel or .sav file." };
        return `{ Table other = read_table(${JSON.stringify(f)}, '${/\.(tsv|tab|txt)$/i.test(f) ? "\\t" : ","}'); int a = {df}.idx({key}), b = other.idx({key}); std::multimap<std::string, size_t> at; for (size_t i = 0; i < other.rows.size(); ++i) at.insert({other.rows[i][b], i});
  Table out; out.cols = {df}.cols; for (size_t c = 0; c < other.cols.size(); ++c) if ((int)c != b) out.cols.push_back(std::find({df}.cols.begin(), {df}.cols.end(), other.cols[c]) != {df}.cols.end() ? other.cols[c] + "_y" : other.cols[c]);
  for (auto& r : {df}.rows) { auto range = at.equal_range(r[a]); for (auto it = range.first; it != range.second; ++it) { auto nr = r; for (size_t c = 0; c < other.cols.size(); ++c) if ((int)c != b) nr.push_back(other.rows[it->second][c]); out.rows.push_back(nr); } }
  {df} = out; std::cout << {df}.rows.size() << " rows, " << {df}.cols.size() << " columns after merging\\n"; }`; },
    } }),
  P("save_sav", "Preparing data", ["save (the result |the data |it )?(to|as) {file} as a sav file", "save (the result |the data |it )?(to|as) {file}\\.sav"], "Save the data to \"cleaned.sav\" as a sav file",
    {}, { slots: { file: "raw" }, pyImports: ["import pyreadstat"], pyPkgs: ["pyreadstat"], rPkgs: ["haven"], fn: {
      python: (s) => { const f = sv(s, "file").s.replace(/^["']|["']$/g, "").replace(/(\.sav)?$/i, ".sav"); return `pyreadstat.write_sav({df}, ${JSON.stringify(f)})\nprint("Saved", ${JSON.stringify(f)})`; },
      r: (s) => { const f = sv(s, "file").s.replace(/^["']|["']$/g, "").replace(/(\.sav)?$/i, ".sav"); return `haven::write_sav({df}, ${JSON.stringify(f)})\ncat("Saved", ${JSON.stringify(f)}, "\\n")`; },
    } }),

  // ============================================================ Describing data
  P("freq", "Describing data", ["frequenc(y|ies) (table )?(of|for) {y}", "frequency table (of|for) {y}", "frequencies {y}"], "Frequencies of tissue",
    { py: R`counts = {df}[{y}].value_counts(dropna=False)
table = pd.DataFrame({"count": counts, "percent": (counts / counts.sum() * 100).round(1)})
table["cumulative %"] = (counts / counts.sum() * 100).cumsum().round(1)
print(table)`,
      r: R`counts <- sort(table({df}[[{y}]], useNA = "ifany"), decreasing = TRUE)
freq <- data.frame(value = names(counts), count = as.vector(counts), percent = round(100 * as.vector(counts) / sum(counts), 1))
freq$cumulative <- round(cumsum(100 * as.vector(counts) / sum(counts)), 1)
print(freq, row.names = FALSE)`,
      cpp: R`{ auto vals = {df}.str({y}); std::vector<std::pair<std::string, int>> c;
  for (auto& v : vals) { auto it = std::find_if(c.begin(), c.end(), [&](auto& p) { return p.first == v; }); if (it == c.end()) c.push_back({v, 1}); else ++it->second; }
  std::stable_sort(c.begin(), c.end(), [](auto& a, auto& b) { return a.second > b.second; });
  double cum = 0; std::cout << "value\tcount\tpercent\tcumulative %\n";
  for (auto& [v, n] : c) { double pc = 100.0 * n / vals.size(); cum += pc; std::cout << v << "\t" << n << "\t" << std::fixed << std::setprecision(1) << pc << "\t" << cum << std::defaultfloat << "\n"; } }`,
      ps: String.raw`$vals = @({df} | ForEach-Object { $_.({y}) }); $n = $vals.Count; $cum = 0
Write-Output ("{0,-16}{1,10}{2,10}{3,12}" -f 'value', 'count', 'percent', 'cumulative')
$vals | Group-Object | Sort-Object Name | ForEach-Object { $cum += $_.Count; Write-Output ("{0,-16}{1,10}{2,10:F1}{3,12:F1}" -f $_.Name, $_.Count, (100 * $_.Count / $n), (100 * $cum / $n)) }` },
    { slots: { y: "col" } }),
  P("descriptives", "Describing data", ["descriptive statistics (of|for) {cols}", "descriptives (of|for) {cols}", "describe (the columns )?{cols}"], "Descriptive statistics of reads and gc",
    { py: R`d = {df}[{cols}].apply(pd.to_numeric, errors="coerce")
table = pd.DataFrame({"n": d.count(), "mean": d.mean(), "sd": d.std(), "min": d.min(), "max": d.max(), "skewness": d.skew(), "kurtosis": d.kurt()})
print(table.round(4))`,
      r: R`print(describe_cols({df}[{cols}]))`,
      cpp: R`std::cout << std::left << std::setw(14) << "column" << std::right << std::setw(8) << "n" << std::setw(14) << "mean" << std::setw(14) << "sd" << std::setw(12) << "min" << std::setw(12) << "max" << "\n";
for (auto& c : std::vector<std::string>{cols}) { auto x = clean({df}.num(c)); std::cout << std::left << std::setw(14) << c << std::right << std::setw(8) << x.size() << std::setw(14) << v_mean(x) << std::setw(14) << v_sd(x) << std::setw(12) << v_min(x) << std::setw(12) << v_max(x) << "\n"; }`,
      ps: String.raw`Write-Output ("{0,-14}{1,8} {2,16} {3,16} {4,14} {5,14}" -f 'column', 'n', 'mean', 'sd', 'min', 'max')
foreach ($c in {cols}) {
    $x = @({df} | ForEach-Object { ConvertTo-Number $_.$c } | Where-Object { $null -ne $_ }); $m = $x | Measure-Object -Average -Minimum -Maximum
    $sd = [math]::Sqrt((($x | ForEach-Object { ($_ - $m.Average) * ($_ - $m.Average) } | Measure-Object -Sum).Sum) / ($x.Count - 1))
    Write-Output ("{0,-14}{1,8} {2,16:F4} {3,16:F4} {4,14:F4} {5,14:F4}" -f $c, $x.Count, $m.Average, $sd, $m.Minimum, $m.Maximum)
}` },
    { psHelpers: ["num"], slots: { cols: "cols" }, rHelpers: ["describe_cols"], cppNeeds: ["stats"] }),
  P("means_by", "Describing data", ["(means|averages) of {cols} by {g}", "compare (the )?means of {cols} by {g}", "(summari(s|z)e|describe|explore) {cols} by {g}", "aggregate {cols} by {g}"], "Means of reads and gc by tissue",
    { py: R`print({df}.groupby({g})[{cols}].agg(["count", "mean", "std"]).round(4))`,
      r: R`for (v in {cols}) {
  cat("\n", v, "by", {g}, "\n")
  s <- aggregate({df}[[v]], list(group = {df}[[{g}]]), function(x) c(n = sum(!is.na(x)), mean = mean(x, na.rm = TRUE), sd = sd(x, na.rm = TRUE)))
  print(do.call(data.frame, s))
}`,
      cpp: R`for (auto& c : std::vector<std::string>{cols}) group_means({df}, c, {g});`,
      ps: String.raw`foreach ($c in {cols}) {
    Write-Output "== $c"
    {df} | Group-Object { $_.({g}) } | Sort-Object Name | ForEach-Object {
        $x = @($_.Group | ForEach-Object { ConvertTo-Number $_.$c } | Where-Object { $null -ne $_ }); $m = ($x | Measure-Object -Average).Average
        $sd = if ($x.Count -gt 1) { [math]::Sqrt((($x | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($x.Count - 1)) } else { 0 }
        Write-Output ("{0,-14} n = {1,5}  mean = {2,12:F4}  sd = {3,12:F4}" -f $_.Name, $x.Count, $m, $sd) }
}` },
    { psHelpers: ["num"], slots: { cols: "cols", g: "col" }, cppNeeds: ["tests"], cppHelpers: ["group_stats"] }),
  P("crosstab", "Describing data", ["cross(-| )?tab(ulation|ulate)? (of )?{a} (by|and|with) {b}", "contingency table (of|for) {a} (and|by) {b}"], "Crosstab of tissue by batch",
    { py: R`observed = pd.crosstab({df}[{a}], {df}[{b}])
print(pd.crosstab({df}[{a}], {df}[{b}], margins=True, margins_name="total"))
print("\nrow percentages:")
print((observed.div(observed.sum(axis=1), axis=0) * 100).round(1))
chi2, p, dof, expected = stats.chi2_contingency(observed, correction=False)
cramers_v = (chi2 / (observed.values.sum() * (min(observed.shape) - 1))) ** 0.5
print("\nPearson chi-square =", round(chi2, 4), " df =", dof, " p =", round(p, 6), " Cramer's V =", round(cramers_v, 4))
if (expected < 5).any():
    print("note:", int((expected < 5).sum()), "cells have an expected count below 5")`,
      r: R`observed <- table({df}[[{a}]], {df}[[{b}]])
print(addmargins(observed))
cat("\nrow percentages:\n"); print(round(100 * prop.table(observed, 1), 1))
test <- suppressWarnings(chisq.test(observed, correct = FALSE))
cat("\nPearson chi-square =", round(test$statistic, 4), " df =", test$parameter, " p =", round(test$p.value, 6),
    " Cramer's V =", round(sqrt(test$statistic / (sum(observed) * (min(dim(observed)) - 1))), 4), "\n")
if (any(test$expected < 5)) cat("note:", sum(test$expected < 5), "cells have an expected count below 5\n")`,
      cpp: R`chi_square({df}.str({a}), {df}.str({b}));`,
      ps: String.raw`$ra = @({df} | ForEach-Object { [string]$_.({a}) } | Sort-Object -Unique); $cb = @({df} | ForEach-Object { [string]$_.({b}) } | Sort-Object -Unique)
$t = @{}; foreach ($r in {df}) { $k = "$($r.({a}))|$($r.({b}))"; $t[$k] = 1 + [int]$t[$k] }
Write-Output (("{0,-12}" -f '') + (($cb | ForEach-Object { "{0,10}" -f $_ }) -join '') + ("{0,10}" -f 'total'))
foreach ($x in $ra) { $tot = 0; $line = "{0,-12}" -f $x; foreach ($y in $cb) { $v = [int]$t["$x|$y"]; $tot += $v; $line += "{0,10}" -f $v }; Write-Output ($line + ("{0,10}" -f $tot)) }
$ctN = 0; $rowT = @{}; $colT = @{}; foreach ($x in $ra) { foreach ($y in $cb) { $v = [int]$t["$x|$y"]; $ctN += $v; $rowT[$x] += $v; $colT[$y] += $v } }
$chi = 0; $low = 0; foreach ($x in $ra) { foreach ($y in $cb) { $e = $rowT[$x] * $colT[$y] / $ctN; if ($e -lt 5) { $low++ }; if ($e -gt 0) { $chi += [math]::Pow([int]$t["$x|$y"] - $e, 2) / $e } } }
$ctDf = ($ra.Count - 1) * ($cb.Count - 1); $cv = [math]::Sqrt($chi / ($ctN * ([math]::Min($ra.Count, $cb.Count) - 1)))
Write-Output ''; Write-Output ("Pearson chi-square = {0:F4}  df = {1}  p = {2:G6}  Cramer's V = {3:F4}" -f $chi, $ctDf, (Get-ChiSqP $chi $ctDf), $cv)
if ($low) { Write-Output "note: $low cells have an expected count below 5" }` },
    { slots: { a: "col", b: "col" }, pyImports: SC, pyPkgs: SCP, cppNeeds: ["tests"], psHelpers: ["pdist"] }),
  P("qq", "Describing data", ["(q-?q|quantile-quantile|normal probability) plot (of|for) {y}"], "Q-Q plot of gc",
    { py: R`plt.figure(figsize=(5, 5))
stats.probplot({df}[{y}].dropna(), dist="norm", plot=plt)
plt.title("Normal Q-Q plot of {y:txt}")
plt.savefig("qq_{y:txt}.png", dpi=150)
print("Saved plot to qq_{y:txt}.png")`,
      r: R`png("qq_{y:txt}.png", width = 1000, height = 1000, res = 200)
qqnorm({df}[[{y}]], main = "Normal Q-Q plot of {y:txt}"); qqline({df}[[{y}]], col = "red")
invisible(dev.off()); cat("Saved plot to qq_{y:txt}.png\n")` },
    { slots: { y: "col" }, pyImports: [...SC, ...PLT], pyPkgs: [...SCP, ...PLTP] }),
  P("pairs", "Describing data", ["scatter(plot)? matrix (of|for) {cols}", "pairs plot (of|for) {cols}"], "Scatter matrix of a, b and c",
    { py: R`pd.plotting.scatter_matrix({df}[{cols}], figsize=(8, 8), diagonal="hist")
plt.savefig("scatter_matrix.png", dpi=150)
print("Saved plot to scatter_matrix.png")`,
      r: R`png("scatter_matrix.png", width = 1600, height = 1600, res = 200)
pairs({df}[{cols}], pch = 19, col = "#2f6fe080")
invisible(dev.off()); cat("Saved plot to scatter_matrix.png\n")` },
    { slots: { cols: "cols" }, pyImports: PLT, pyPkgs: PLTP }),

  // ============================================================ Comparing groups
  P("ttest_report", "Comparing groups", ["independent(-| )samples t(-| )?test (of|for) {y} by {g}", "full t(-| )?test (of|for) {y} by {g}"], "Independent samples t-test of a by group",
    { py: R`groups = [(name, g[{y}].dropna()) for name, g in {df}.groupby({g})]
if len(groups) != 2:
    raise SystemExit("this test needs exactly 2 groups; found " + str(len(groups)))
(n1, x1), (n2, x2) = groups
for name, x in groups:
    print(name, " n =", len(x), " mean =", round(x.mean(), 4), " sd =", round(x.std(), 4))
lev = stats.levene(x1, x2, center="mean")
print("Levene's test for equal variances: F =", round(lev.statistic, 4), " p =", round(lev.pvalue, 4))
equal = stats.ttest_ind(x1, x2, equal_var=True)
welch = stats.ttest_ind(x1, x2, equal_var=False)
print("equal variances assumed:     t =", round(equal.statistic, 4), " df =", len(x1) + len(x2) - 2, " p =", round(equal.pvalue, 6))
print("equal variances not assumed: t =", round(welch.statistic, 4), " p =", round(welch.pvalue, 6))
pooled = (((len(x1) - 1) * x1.var() + (len(x2) - 1) * x2.var()) / (len(x1) + len(x2) - 2)) ** 0.5
print("Cohen's d =", round((x1.mean() - x2.mean()) / pooled, 4))`,
      r: R`d <- {df}[!is.na({df}[[{y}]]), ]; f <- factor(d[[{g}]])
if (nlevels(f) != 2) stop("this test needs exactly 2 groups; found ", nlevels(f))
x1 <- d[[{y}]][f == levels(f)[1]]; x2 <- d[[{y}]][f == levels(f)[2]]
for (l in levels(f)) { x <- d[[{y}]][f == l]; cat(l, " n =", length(x), " mean =", round(mean(x), 4), " sd =", round(sd(x), 4), "\n") }
dev <- abs(d[[{y}]] - ave(d[[{y}]], f))
lev <- anova(lm(dev ~ f))
cat("Levene's test for equal variances: F =", round(lev$"F value"[1], 4), " p =", round(lev$"Pr(>F)"[1], 4), "\n")
eq <- t.test(x1, x2, var.equal = TRUE); we <- t.test(x1, x2)
cat("equal variances assumed:     t =", round(eq$statistic, 4), " df =", eq$parameter, " p =", round(eq$p.value, 6), "\n")
cat("equal variances not assumed: t =", round(we$statistic, 4), " df =", round(we$parameter, 2), " p =", round(we$p.value, 6), "\n")
pooled <- sqrt(((length(x1) - 1) * var(x1) + (length(x2) - 1) * var(x2)) / (length(x1) + length(x2) - 2))
cat("Cohen's d =", round((mean(x1) - mean(x2)) / pooled, 4), "\n")`,
      cpp: R`{ auto g = groups_of({df}, {y}, {g}); if (g.size() != 2) throw std::runtime_error("this test needs exactly 2 groups");
  std::sort(g.begin(), g.end(), [](auto& a, auto& b) { return a.first < b.first; }); auto& x1 = g[0].second; auto& x2 = g[1].second; double n1 = x1.size(), n2 = x2.size(), m1 = v_mean(x1), m2 = v_mean(x2), v1 = v_var(x1), v2 = v_var(x2);
  for (auto& [name, v] : g) std::cout << name << "  n = " << v.size() << "  mean = " << v_mean(v) << "  sd = " << v_sd(v) << "\n";
  std::vector<double> d1, d2; for (double x : x1) d1.push_back(std::fabs(x - m1)); for (double x : x2) d2.push_back(std::fabs(x - m2)); double dm = (v_sum(d1) + v_sum(d2)) / (n1 + n2);
  double lb = n1 * std::pow(v_mean(d1) - dm, 2) + n2 * std::pow(v_mean(d2) - dm, 2), lw = 0; for (double x : d1) lw += std::pow(x - v_mean(d1), 2); for (double x : d2) lw += std::pow(x - v_mean(d2), 2); double F = lb / (lw / (n1 + n2 - 2));
  std::cout << "Levene's test for equal variances: F = " << F << "  p = " << f_p_upper(F, 1, n1 + n2 - 2) << "\n";
  double sp = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2), t1 = (m1 - m2) / std::sqrt(sp * (1 / n1 + 1 / n2)), df1 = n1 + n2 - 2;
  double se2 = v1 / n1 + v2 / n2, t2 = (m1 - m2) / std::sqrt(se2), df2 = se2 * se2 / (std::pow(v1 / n1, 2) / (n1 - 1) + std::pow(v2 / n2, 2) / (n2 - 1));
  std::cout << "equal variances assumed:     t = " << t1 << "  df = " << df1 << "  p = " << t_p_two_sided(t1, df1) << "\n" << "equal variances not assumed: t = " << t2 << "  df = " << df2 << "  p = " << t_p_two_sided(t2, df2) << "\n" << "Cohen's d = " << (m1 - m2) / std::sqrt(sp) << "\n"; }`,
      ps: R`$grp = [ordered]@{}; foreach ($row in {df}) { $v = ConvertTo-Number $row.({y}); $k = [string]$row.({g}); if ($null -eq $v -or $k -eq '') { continue }; if (-not $grp.Contains($k)) { $grp[$k] = [System.Collections.Generic.List[double]]::new() }; $grp[$k].Add($v) }
function Get-Mean($v) { ($v | Measure-Object -Average).Average }
function Get-Var($v) { $mu = Get-Mean $v; (($v | ForEach-Object { ($_ - $mu) * ($_ - $mu) } | Measure-Object -Sum).Sum) / ($v.Count - 1) }
$keys = @($grp.Keys | Sort-Object); if ($keys.Count -ne 2) { throw "this test needs exactly 2 groups" }
$x1 = $grp[$keys[0]]; $x2 = $grp[$keys[1]]; $n1 = $x1.Count; $n2 = $x2.Count; $m1 = Get-Mean $x1; $m2 = Get-Mean $x2; $v1 = Get-Var $x1; $v2 = Get-Var $x2
foreach ($k in $keys) { Write-Output ("{0}  n = {1}  mean = {2:G6}  sd = {3:G6}" -f $k, $grp[$k].Count, (Get-Mean $grp[$k]), [math]::Sqrt((Get-Var $grp[$k]))) }
$sp = (($n1 - 1) * $v1 + ($n2 - 1) * $v2) / ($n1 + $n2 - 2); $t1 = ($m1 - $m2) / [math]::Sqrt($sp * (1 / $n1 + 1 / $n2)); $df1 = $n1 + $n2 - 2
$se2 = $v1 / $n1 + $v2 / $n2; $t2 = ($m1 - $m2) / [math]::Sqrt($se2); $df2 = $se2 * $se2 / ([math]::Pow($v1 / $n1, 2) / ($n1 - 1) + [math]::Pow($v2 / $n2, 2) / ($n2 - 1))
Write-Output ("equal variances assumed:     t = {0:G6}  df = {1}  p = {2:G6}" -f $t1, $df1, (Get-TP $t1 $df1))
Write-Output ("equal variances not assumed: t = {0:G6}  df = {1:G6}  p = {2:G6}" -f $t2, $df2, (Get-TP $t2 $df2))
Write-Output ("Cohen's d = {0:G6}" -f (($m1 - $m2) / [math]::Sqrt($sp)))` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["tests"], slots: { y: "col", g: "col" }, pyImports: SC, pyPkgs: SCP }),
  P("levene", "Comparing groups", ["levene'?s test (of|for) {y} by {g}", "(test )?(equality|homogeneity) of variances? (of|for) {y} by {g}"], "Levene's test of a by group",
    { py: R`res = stats.levene(*[g[{y}].dropna() for _, g in {df}.groupby({g})], center="mean")
print("Levene's test: F =", round(res.statistic, 4), " p =", round(res.pvalue, 4))`,
      r: R`d <- {df}[!is.na({df}[[{y}]]), ]; f <- factor(d[[{g}]])
res <- anova(lm(abs(d[[{y}]] - ave(d[[{y}]], f)) ~ f))
cat("Levene's test: F =", round(res$"F value"[1], 4), " p =", round(res$"Pr(>F)"[1], 4), "\n")`,
      cpp: R`{ auto g = groups_of({df}, {y}, {g}); std::vector<std::vector<double>> dev; double N = 0, grand = 0; for (auto& [n, v] : g) { double m = v_mean(v); std::vector<double> d; for (double x : v) { d.push_back(std::fabs(x - m)); grand += std::fabs(x - m); } N += v.size(); dev.push_back(d); }
  grand /= N; double ssb = 0, ssw = 0; for (auto& d : dev) { double m = v_mean(d); ssb += d.size() * (m - grand) * (m - grand); for (double x : d) ssw += (x - m) * (x - m); } double k = g.size(), F = (ssb / (k - 1)) / (ssw / (N - k));
  std::cout << "Levene's test: F = " << F << "  p = " << f_p_upper(F, k - 1, N - k) << "\n"; }`,
      ps: R`$grp = [ordered]@{}; foreach ($row in {df}) { $v = ConvertTo-Number $row.({y}); $k = [string]$row.({g}); if ($null -eq $v -or $k -eq '') { continue }; if (-not $grp.Contains($k)) { $grp[$k] = [System.Collections.Generic.List[double]]::new() }; $grp[$k].Add($v) }
function Get-Mean($v) { ($v | Measure-Object -Average).Average }
function Get-Var($v) { $mu = Get-Mean $v; (($v | ForEach-Object { ($_ - $mu) * ($_ - $mu) } | Measure-Object -Sum).Sum) / ($v.Count - 1) }
$dev = [ordered]@{}; foreach ($k in $grp.Keys) { $mu = Get-Mean $grp[$k]; $dev[$k] = @($grp[$k] | ForEach-Object { [math]::Abs($_ - $mu) }) }
$all = @($dev.Values | ForEach-Object { $_ }); $grand = Get-Mean $all; $ssb = 0; $ssw = 0
foreach ($k in $dev.Keys) { $d = $dev[$k]; $mu = Get-Mean $d; $ssb += $d.Count * ($mu - $grand) * ($mu - $grand); foreach ($x in $d) { $ssw += ($x - $mu) * ($x - $mu) } }
$kk = $dev.Count; $nn = $all.Count; $f = ($ssb / ($kk - 1)) / ($ssw / ($nn - $kk)); Write-Output ("Levene's test: F = {0:G6}  p = {1:G6}" -f $f, (Get-FP $f ($kk - 1) ($nn - $kk)))` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["tests"], slots: { y: "col", g: "col" }, pyImports: SC, pyPkgs: SCP }),
  P("cohen_d", "Comparing groups", ["cohen'?s d (of|for) {y} by {g}", "effect size (of|for) {y} by {g}"], "Cohen's d of a by group",
    { py: R`(n1, x1), (n2, x2) = [(name, g[{y}].dropna()) for name, g in {df}.groupby({g})][:2]
pooled = (((len(x1) - 1) * x1.var() + (len(x2) - 1) * x2.var()) / (len(x1) + len(x2) - 2)) ** 0.5
print("Cohen's d (", n1, "vs", n2, ") =", round((x1.mean() - x2.mean()) / pooled, 4))`,
      r: R`f <- factor({df}[[{g}]]); x1 <- na.omit({df}[[{y}]][f == levels(f)[1]]); x2 <- na.omit({df}[[{y}]][f == levels(f)[2]])
pooled <- sqrt(((length(x1) - 1) * var(x1) + (length(x2) - 1) * var(x2)) / (length(x1) + length(x2) - 2))
cat("Cohen's d (", levels(f)[1], "vs", levels(f)[2], ") =", round((mean(x1) - mean(x2)) / pooled, 4), "\n")`,
      cpp: R`{ auto g = groups_of({df}, {y}, {g}); auto& a = g[0].second; auto& b = g[1].second;
  double pooled = std::sqrt(((a.size() - 1) * v_var(a) + (b.size() - 1) * v_var(b)) / (a.size() + b.size() - 2));
  std::cout << "Cohen's d (" << g[0].first << " vs " << g[1].first << ") = " << (v_mean(a) - v_mean(b)) / pooled << "\n"; }` },
    { slots: { y: "col", g: "col" }, cppNeeds: ["tests"] }),
  P("anova_report", "Comparing groups", ["one(-| )way anova (of|for) {y} by {g} with post(-| )?hoc( tests)?", "anova (of|for) {y} by {g} with (tukey|post(-| )?hoc)( tests)?"], "One-way ANOVA of yield by fertilizer with post hoc tests",
    { py: R`print({df}.groupby({g})[{y}].agg(["count", "mean", "std"]).round(4))
model = smf.ols('{y:f} ~ C({g:f})', data={df}).fit()
print(sm.stats.anova_lm(model, typ=1))
from statsmodels.stats.multicomp import pairwise_tukeyhsd
d = {df}[[{y}, {g}]].dropna()
print(pairwise_tukeyhsd(d[{y}], d[{g}].astype(str)))`,
      r: R`print(aggregate({df}[[{y}]], list(group = {df}[[{g}]]), function(x) round(c(n = sum(!is.na(x)), mean = mean(x, na.rm = TRUE), sd = sd(x, na.rm = TRUE)), 4)))
model <- aov({y:f} ~ factor({g:f}), data = {df})
print(summary(model))
print(TukeyHSD(model))`,
      cpp: R`{ auto g = groups_of({df}, {y}, {g}); double N = 0, grand = 0; for (auto& [n, v] : g) { N += v.size(); grand += v_sum(v); } grand /= N; double ssb = 0, ssw = 0;
  for (auto& [n, v] : g) { double m = v_mean(v); ssb += v.size() * (m - grand) * (m - grand); for (double x : v) ssw += (x - m) * (x - m); std::cout << n << "  n = " << v.size() << "  mean = " << m << "  sd = " << v_sd(v) << "\n"; }
  double k = g.size(), F = (ssb / (k - 1)) / (ssw / (N - k)); std::cout << "one-way ANOVA: F = " << F << "  df = " << k - 1 << ", " << N - k << "  p = " << f_p_upper(F, k - 1, N - k) << "  eta squared = " << ssb / (ssb + ssw) << "\n";
  tukey_hsd(g); }`,
      ps: R`$grp = [ordered]@{}; foreach ($row in {df}) { $v = ConvertTo-Number $row.({y}); $k = [string]$row.({g}); if ($null -eq $v -or $k -eq '') { continue }; if (-not $grp.Contains($k)) { $grp[$k] = [System.Collections.Generic.List[double]]::new() }; $grp[$k].Add($v) }
function Get-Mean($v) { ($v | Measure-Object -Average).Average }
function Get-Var($v) { $mu = Get-Mean $v; (($v | ForEach-Object { ($_ - $mu) * ($_ - $mu) } | Measure-Object -Sum).Sum) / ($v.Count - 1) }
$all = @($grp.Values | ForEach-Object { $_ }); $grand = Get-Mean $all; $ssb = 0; $ssw = 0
foreach ($k in ($grp.Keys | Sort-Object)) { $v = $grp[$k]; $mu = Get-Mean $v; $ssb += $v.Count * ($mu - $grand) * ($mu - $grand); foreach ($x in $v) { $ssw += ($x - $mu) * ($x - $mu) }; Write-Output ("{0}  n = {1}  mean = {2:G6}" -f $k, $v.Count, $mu) }
if ($grp.Count -lt 2) { throw "ANOVA needs at least 2 groups with numbers" }; $kk = $grp.Count; $nn = $all.Count; $f = ($ssb / ($kk - 1)) / ($ssw / ($nn - $kk))
Write-Output ("one-way ANOVA: F = {0:G6}  df = {1}, {2}  p = {3:G6}  eta squared = {4:G4}" -f $f, ($kk - 1), ($nn - $kk), (Get-FP $f ($kk - 1) ($nn - $kk)), ($ssb / ($ssb + $ssw)))
Write-Output '(switch to Python, R or C++ for the Tukey post hoc tests)' ` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["tests"], cppHelpers: ["tukey"], slots: { y: "col", g: "col" }, pyImports: SM, pyPkgs: SMP }),
  P("tukey", "Comparing groups", ["(tukey|post(-| )?hoc|pairwise) (test|tests|comparisons) (of|for) {y} by {g}", "tukey hsd (of|for) {y} by {g}"], "Tukey test of a by group",
    { py: R`from statsmodels.stats.multicomp import pairwise_tukeyhsd
d = {df}[[{y}, {g}]].dropna()
print(pairwise_tukeyhsd(d[{y}], d[{g}].astype(str)))`, r: R`print(TukeyHSD(aov({y:f} ~ factor({g:f}), data = {df})))`,
      cpp: R`tukey_hsd(groups_of({df}, {y}, {g}));` },
    { cppNeeds: ["tests"], cppHelpers: ["tukey"], slots: { y: "col", g: "col" }, pyPkgs: SMP }),
  P("anova2", "Comparing groups", ["two(-| )way anova (of|for) {y} by {a} and {b}", "factorial anova (of|for) {y} by {a} and {b}"], "Two-way ANOVA of yield by fertilizer and water",
    { py: R`model = smf.ols('{y:f} ~ C({a:f}) * C({b:f})', data={df}).fit()
print(sm.stats.anova_lm(model, typ=1))  # sequential sums of squares, the same as R's summary(aov())`,
      r: R`print(summary(aov({y:f} ~ factor({a:f}) * factor({b:f}), data = {df})))  # sequential sums of squares`,
      cpp: R`{ auto y0 = {df}.num({y}); auto a0 = {df}.str({a}), b0 = {df}.str({b}); std::vector<double> y; std::vector<std::string> A, B;
  for (size_t i = 0; i < y0.size(); ++i) if (!std::isnan(y0[i]) && !a0[i].empty() && !b0[i].empty()) { y.push_back(y0[i]); A.push_back(a0[i]); B.push_back(b0[i]); }
  size_t n = y.size(); auto da = dummies(A), db = dummies(B); std::vector<std::vector<double>> dab(n); for (size_t i = 0; i < n; ++i) for (double u : da[i]) for (double v : db[i]) dab[i].push_back(u * v);
  double m = v_mean(y), tss = 0; for (double v : y) tss += (v - m) * (v - m);
  double r1 = rss_of(join_cols({da}, n), y), r2 = rss_of(join_cols({da, db}, n), y), r3 = rss_of(join_cols({da, db, dab}, n), y);
  double dfa = da[0].size(), dfb = db[0].size(), dfab = dab[0].size(), dfe = n - 1 - dfa - dfb - dfab, mse = r3 / dfe;
  std::cout << std::left << std::setw(22) << "term" << std::right << std::setw(6) << "df" << std::setw(14) << "sum sq" << std::setw(12) << "F" << std::setw(14) << "p" << "\n";
  ss_row("{a:txt}", tss - r1, dfa, mse, dfe); ss_row("{b:txt}", r1 - r2, dfb, mse, dfe); ss_row("{a:txt}:{b:txt}", r2 - r3, dfab, mse, dfe);
  std::cout << std::left << std::setw(22) << "residuals" << std::right << std::setw(6) << dfe << std::setw(14) << r3 << "\n(sequential sums of squares, like R's aov)\n"; }` },
    { cppNeeds: ["mat", "tests"], cppHelpers: ["glm_ss"], slots: { y: "col", a: "col", b: "col" }, pyImports: SM, pyPkgs: SMP }),
  P("ancova", "Comparing groups", ["ancova (of|for) {y} by {g} (controlling for|adjusting for|with (the )?covariate) {c}", "analysis of covariance (of|for) {y} by {g} (controlling for|with covariate) {c}"], "ANCOVA of a by group controlling for b",
    { py: R`model = smf.ols('{y:f} ~ {c:f} + C({g:f})', data={df}).fit()
print(sm.stats.anova_lm(model, typ=2))  # each term adjusted for the other
print(model.params.round(4))`, r: R`model <- lm({y:f} ~ {c:f} + factor({g:f}), data = {df})
print(drop1(model, test = "F"))  # each term adjusted for the other
print(round(coef(model), 4))`,
      cpp: R`{ auto y0 = {df}.num({y}), c0 = {df}.num({c}); auto g0 = {df}.str({g}); std::vector<double> y; std::vector<std::vector<double>> cv; std::vector<std::string> G;
  for (size_t i = 0; i < y0.size(); ++i) if (!std::isnan(y0[i]) && !std::isnan(c0[i]) && !g0[i].empty()) { y.push_back(y0[i]); cv.push_back({c0[i]}); G.push_back(g0[i]); }
  size_t n = y.size(); auto dg = dummies(G); double full = rss_of(join_cols({cv, dg}, n), y), noG = rss_of(join_cols({cv}, n), y), noC = rss_of(join_cols({dg}, n), y);
  double dfg = dg[0].size(), dfe = n - 2 - dfg, mse = full / dfe;
  std::cout << std::left << std::setw(22) << "term" << std::right << std::setw(6) << "df" << std::setw(14) << "sum sq" << std::setw(12) << "F" << std::setw(14) << "p" << "\n";
  ss_row("{c:txt}", noC - full, 1, mse, dfe); ss_row("{g:txt}", noG - full, dfg, mse, dfe); std::cout << std::left << std::setw(22) << "residuals" << std::right << std::setw(6) << dfe << std::setw(14) << full << "\n(each term adjusted for the other)\n"; }` },
    { cppNeeds: ["mat", "tests"], cppHelpers: ["glm_ss"], slots: { y: "col", g: "col", c: "col" }, pyImports: SM, pyPkgs: SMP }),
  P("kruskal", "Comparing groups", ["kruskal(-| )wallis (test )?(of|for) {y} by {g}"], "Kruskal-Wallis test of a by group",
    { py: R`res = stats.kruskal(*[g[{y}].dropna() for _, g in {df}.groupby({g})])
print("Kruskal-Wallis H =", round(res.statistic, 4), " p =", round(res.pvalue, 6))`, r: R`print(kruskal.test({y:f} ~ factor({g:f}), data = {df}))`,
      cpp: R`{ auto x = {df}.num({y}); auto g = {df}.str({g}); std::vector<std::pair<double, std::string>> d; for (size_t i = 0; i < x.size(); ++i) if (!std::isnan(x[i])) d.push_back({x[i], g[i]});
  std::sort(d.begin(), d.end(), [](auto& a, auto& b) { return a.first < b.first; }); double N = d.size(), ties = 0; std::map<std::string, std::pair<double, double>> R;
  for (size_t i = 0; i < d.size();) { size_t j = i; while (j < d.size() && d[j].first == d[i].first) ++j; double t = j - i; ties += t * t * t - t; for (size_t k = i; k < j; ++k) { R[d[k].second].first += (i + 1 + j) / 2.0; R[d[k].second].second += 1; } i = j; }
  double H = 0; for (auto& [k, v] : R) H += v.first * v.first / v.second; H = 12 / (N * (N + 1)) * H - 3 * (N + 1); H /= 1 - ties / (N * N * N - N);
  std::cout << "Kruskal-Wallis H = " << H << "  df = " << R.size() - 1 << "  p = " << chisq_p_upper(H, R.size() - 1) << "\n"; }`,
      ps: R`$obs = @(foreach ($row in {df}) { $v = ConvertTo-Number $row.({y}); $k = [string]$row.({g}); if ($null -ne $v -and $k -ne '') { [pscustomobject]@{ v = $v; g = $k } } }) | Sort-Object v
$nn = $obs.Count; $rs = @{}; $cnt = @{}; $ties = 0; $i = 0
while ($i -lt $nn) { $j = $i; while ($j -lt $nn -and $obs[$j].v -eq $obs[$i].v) { $j++ }; $tt = $j - $i; $ties += $tt * $tt * $tt - $tt; $rk = ($i + 1 + $j) / 2; for ($q = $i; $q -lt $j; $q++) { $rs[$obs[$q].g] += $rk; $cnt[$obs[$q].g] += 1 }; $i = $j }
$hh = 0; foreach ($k in $rs.Keys) { $hh += $rs[$k] * $rs[$k] / $cnt[$k] }; $hh = 12 / ($nn * ($nn + 1)) * $hh - 3 * ($nn + 1); $hh /= 1 - $ties / ($nn * $nn * $nn - $nn)
Write-Output ("Kruskal-Wallis H = {0:G6}  df = {1}  p = {2:G6}" -f $hh, ($rs.Count - 1), (Get-ChiSqP $hh ($rs.Count - 1)))` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["tests"], cppHelpers: ["mapinc"], slots: { y: "col", g: "col" }, pyImports: SC, pyPkgs: SCP }),
  P("friedman", "Comparing groups", ["friedman (test )?(of|on|for) {cols}"], "Friedman test of a, b and c",
    { py: R`d = {df}[{cols}].dropna()
res = stats.friedmanchisquare(*[d[c] for c in {cols}])
print("Friedman chi-square =", round(res.statistic, 4), " p =", round(res.pvalue, 6))`, r: R`print(friedman.test(as.matrix(na.omit({df}[{cols}]))))`,
      cpp: R`{ std::vector<std::vector<double>> cols; for (auto& c : std::vector<std::string>{cols}) cols.push_back({df}.num(c)); size_t k = cols.size(); std::vector<double> R(k, 0); double n = 0, ties = 0;
  for (size_t i = 0; i < cols[0].size(); ++i) { std::vector<std::pair<double, size_t>> row; bool ok = true; for (size_t j = 0; j < k; ++j) { if (std::isnan(cols[j][i])) ok = false; row.push_back({cols[j][i], j}); } if (!ok) continue; n += 1;
    std::sort(row.begin(), row.end()); for (size_t a = 0; a < k;) { size_t b = a; while (b < k && row[b].first == row[a].first) ++b; double t = b - a; ties += t * t * t - t; for (size_t c = a; c < b; ++c) R[row[c].second] += (a + 1 + b) / 2.0; a = b; } }
  double S = 0; for (double r : R) S += r * r; double Q = (12 / (n * k * (k + 1)) * S - 3 * n * (k + 1)) / (1 - ties / (n * k * (k * k - 1.0)));
  std::cout << "Friedman chi-square = " << Q << "  df = " << k - 1 << "  p = " << chisq_p_upper(Q, k - 1) << "\n"; }` },
    { cppNeeds: ["tests"], slots: { cols: "cols" }, pyImports: SC, pyPkgs: SCP }),
  P("mcnemar", "Comparing groups", ["mcnemar'?s? test (of|for) {a} and {b}"], "McNemar test of before and after",
    { py: R`from statsmodels.stats.contingency_tables import mcnemar
table = pd.crosstab({df}[{a}], {df}[{b}])
print(table)
print(mcnemar(table, exact=False, correction=True))`, r: R`tab <- table({df}[[{a}]], {df}[[{b}]]); print(tab); print(mcnemar.test(tab))`,
      cpp: R`{ auto a = {df}.str({a}), b = {df}.str({b}); std::map<std::string, std::map<std::string, double>> t; std::vector<std::string> lv;
  for (size_t i = 0; i < a.size(); ++i) { if (a[i].empty() || b[i].empty()) continue; t[a[i]][b[i]] += 1; lv.push_back(a[i]); lv.push_back(b[i]); } std::sort(lv.begin(), lv.end()); lv.erase(std::unique(lv.begin(), lv.end()), lv.end());
  if (lv.size() != 2) { std::cout << "McNemar's test needs two categories\n"; } else { double bc = t[lv[0]][lv[1]], cb = t[lv[1]][lv[0]]; double chi = (bc + cb) > 0 ? (std::fabs(bc - cb) - 1) * (std::fabs(bc - cb) - 1) / (bc + cb) : 0;
    std::cout << "discordant pairs: " << bc << " and " << cb << "\nMcNemar chi-square (continuity corrected) = " << chi << "  p = " << chisq_p_upper(chi, 1) << "\n"; } }`,
      ps: R`$pairs = @{}; $levels = @(); foreach ($row in {df}) { $x = [string]$row.({a}); $y = [string]$row.({b}); if ($x -eq '' -or $y -eq '') { continue }; $pairs["$x|$y"] += 1; $levels += $x; $levels += $y }
$levels = @($levels | Sort-Object -Unique); if ($levels.Count -ne 2) { Write-Output "McNemar's test needs two categories" } else {
  $bc = [double]$pairs["$($levels[0])|$($levels[1])"]; $cb = [double]$pairs["$($levels[1])|$($levels[0])"]; $chi = if ($bc + $cb -gt 0) { [math]::Pow([math]::Abs($bc - $cb) - 1, 2) / ($bc + $cb) } else { 0 }
  Write-Output "discordant pairs: $bc and $cb"; Write-Output ("McNemar chi-square (continuity corrected) = {0:G6}  p = {1:G6}" -f $chi, (Get-ChiSqP $chi 1)) }` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["tests"], cppHelpers: ["mapinc"], slots: { a: "col", b: "col" }, pyPkgs: SMP }),
  P("fisher", "Comparing groups", ["fisher'?s? exact test (of|for|on) {a} (and|by) {b}"], "Fisher's exact test of treated and response",
    { py: R`table = pd.crosstab({df}[{a}], {df}[{b}])
print(table)
if table.shape == (2, 2):
    odds, p = stats.fisher_exact(table)
    print("odds ratio =", round(odds, 4), " p =", round(p, 6))
else:
    print("p =", round(stats.fisher_exact(table.values).pvalue, 6))`, r: R`tab <- table({df}[[{a}]], {df}[[{b}]]); print(tab); print(fisher.test(tab))`,
      cpp: R`{ auto a = {df}.str({a}), b = {df}.str({b}); std::vector<std::string> la, lb; for (size_t i = 0; i < a.size(); ++i) if (!a[i].empty() && !b[i].empty()) { la.push_back(a[i]); lb.push_back(b[i]); }
  auto uniq = [](std::vector<std::string> v) { std::sort(v.begin(), v.end()); v.erase(std::unique(v.begin(), v.end()), v.end()); return v; }; auto ua = uniq(la), ub = uniq(lb);
  if (ua.size() != 2 || ub.size() != 2) { std::cout << "C++ does Fisher's exact test for 2x2 tables; switch to Python or R for larger ones\n"; } else {
    int n11 = 0, n12 = 0, n21 = 0, n22 = 0; for (size_t i = 0; i < la.size(); ++i) { bool r = la[i] == ua[0], c = lb[i] == ub[0]; (r ? (c ? n11 : n12) : (c ? n21 : n22))++; }
    int r1 = n11 + n12, c1 = n11 + n21, n = n11 + n12 + n21 + n22; auto lc = [](int n, int k) { return std::lgamma(n + 1.0) - std::lgamma(k + 1.0) - std::lgamma(n - k + 1.0); };
    auto pr = [&](int x) { return std::exp(lc(c1, x) + lc(n - c1, r1 - x) - lc(n, r1)); }; double obs = pr(n11), p = 0; for (int x = std::max(0, r1 + c1 - n); x <= std::min(r1, c1); ++x) if (pr(x) <= obs * (1 + 1e-7)) p += pr(x);
    std::cout << n11 << " " << n12 << "\n" << n21 << " " << n22 << "\nodds ratio = " << (double)n11 * n22 / ((double)n12 * n21) << "  p = " << std::min(1.0, p) << "\n"; } }` },
    { cppNeeds: ["table"], slots: { a: "col", b: "col" }, pyImports: SC, pyPkgs: SCP }),
  P("gof", "Comparing groups", ["chi(-| )?square goodness(-| )of(-| )fit (test )?(of|for) {y}", "are the categories of {y} equally common"], "Chi-square goodness of fit test of tissue",
    { py: R`counts = {df}[{y}].value_counts()
print(counts)
res = stats.chisquare(counts)
print("chi-square =", round(res.statistic, 4), " df =", len(counts) - 1, " p =", round(res.pvalue, 6))`, r: R`counts <- table({df}[[{y}]]); print(counts); print(chisq.test(counts))`,
      cpp: R`{ std::map<std::string, double> c; double n = 0; for (auto& v : {df}.str({y})) if (!v.empty() && v != "NA") { c[v] += 1; n += 1; } double e = n / c.size(), chi = 0;
  for (auto& [k, o] : c) { std::cout << k << "\t" << o << "\n"; chi += (o - e) * (o - e) / e; } std::cout << "chi-square = " << chi << "  df = " << c.size() - 1 << "  p = " << chisq_p_upper(chi, c.size() - 1) << "\n"; }`,
      ps: R`$counts = @{}; $nn = 0; foreach ($row in {df}) { $k = [string]$row.({y}); if ($k -ne '') { $counts[$k] += 1; $nn++ } }
$ee = $nn / $counts.Count; $chi = 0; foreach ($k in ($counts.Keys | Sort-Object)) { Write-Output "$k$([char]9)$($counts[$k])"; $chi += [math]::Pow($counts[$k] - $ee, 2) / $ee }
Write-Output ("chi-square = {0:G6}  df = {1}  p = {2:G6}" -f $chi, ($counts.Count - 1), (Get-ChiSqP $chi ($counts.Count - 1)))` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["tests"], cppHelpers: ["mapinc"], slots: { y: "col" }, pyImports: SC, pyPkgs: SCP }),
  P("ks", "Comparing groups", ["kolmogorov(-| )smirnov (test )?(of|for) {y}", "ks test (of|for) {y}"], "Kolmogorov-Smirnov test of gc",
    { py: R`x = {df}[{y}].dropna()
res = stats.kstest((x - x.mean()) / x.std(), "norm")
print("Kolmogorov-Smirnov D =", round(res.statistic, 4), " p =", round(res.pvalue, 4), "(against a normal with the sample mean and sd)")`,
      r: R`x <- na.omit({df}[[{y}]])
res <- suppressWarnings(ks.test(as.numeric(scale(x)), "pnorm"))
cat("Kolmogorov-Smirnov D =", round(res$statistic, 4), " p =", round(res$p.value, 4), "(against a normal with the sample mean and sd)\n")` },
    { slots: { y: "col" }, pyImports: SC, pyPkgs: SCP }),
  P("binom_test", "Comparing groups", ["binomial test (of|for) {k} (successes )?(in|out of) {n} (trials )?(against|with) (p|probability)( =)? {p}"], "Binomial test of 7 successes out of 20 against p = 0.5",
    { py: R`res = stats.binomtest({k}, {n}, {p})
print("binomial test: p =", round(res.pvalue, 6), " estimate =", {k} / {n})`, r: R`print(binom.test({k}, {n}, {p}))`,
      cpp: R`{ int k = {k}, n = {n}; double p = {p}; auto pmf = [&](int x) { return std::exp(std::lgamma(n + 1.0) - std::lgamma(x + 1.0) - std::lgamma(n - x + 1.0) + x * std::log(p) + (n - x) * std::log(1 - p)); };
  double obs = pmf(k), pv = 0; for (int x = 0; x <= n; ++x) if (pmf(x) <= obs * (1 + 1e-7)) pv += pmf(x); std::cout << "binomial test: p = " << std::min(1.0, pv) << "  estimate = " << (double)k / n << "\n"; }`,
      ps: R`$bk = {k}; $bn = {n}; $bp = {p}
function Get-BinomPmf($x) { [math]::Exp((Get-LnGamma ($bn + 1)) - (Get-LnGamma ($x + 1)) - (Get-LnGamma ($bn - $x + 1)) + $x * [math]::Log($bp) + ($bn - $x) * [math]::Log(1 - $bp)) }
$obs = Get-BinomPmf $bk; $pv = 0; for ($x = 0; $x -le $bn; $x++) { $px = Get-BinomPmf $x; if ($px -le $obs * (1 + 1e-7)) { $pv += $px } }
Write-Output ("binomial test: p = {0:G6}  estimate = {1}" -f [math]::Min(1.0, $pv), ($bk / $bn))` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["dist"], slots: { k: "int", n: "int", p: "num" }, needsTable: false, pyImports: SC, pyPkgs: SCP }),

  // ============================================================ Relationships
  P("corr_matrix", "Correlation & regression", ["(pearson )?correlation matrix (of|for) {cols}", "correlations (between|of|among) {cols}"], "Correlation matrix of a, b and c",
    { py: R`cols = {cols}
print({df}[cols].corr().round(4))
print("\np-values:")
pv = pd.DataFrame(index=cols, columns=cols, dtype=float)
for i in cols:
    for j in cols:
        d = {df}[[i, j]].dropna()
        pv.loc[i, j] = 0.0 if i == j else stats.pearsonr(d[i], d[j]).pvalue
print(pv.round(6))`,
      r: R`cols <- {cols}
print(round(cor({df}[cols], use = "pairwise.complete.obs"), 4))
cat("\np-values:\n")
pv <- outer(cols, cols, Vectorize(function(i, j) if (i == j) 0 else cor.test({df}[[i]], {df}[[j]])$p.value))
dimnames(pv) <- list(cols, cols)
print(round(pv, 6))`,
      cpp: R`{ std::vector<std::string> cols{cols};
  for (size_t i = 0; i < cols.size(); ++i) for (size_t j = i + 1; j < cols.size(); ++j) correlation({df}.num(cols[i]), {df}.num(cols[j]), "pearson", cols[i] + " vs " + cols[j] + ": r ="); }`,
      ps: R`$cn = {cols}; $vals = @{}; foreach ($c in $cn) { $vals[$c] = @({df} | ForEach-Object { ConvertTo-Number $_.$c }) }
function Get-Pearson($xa, $ya) { $px = @(); $py = @(); for ($i = 0; $i -lt $xa.Count; $i++) { if ($null -ne $xa[$i] -and $null -ne $ya[$i]) { $px += $xa[$i]; $py += $ya[$i] } }
    $mx = ($px | Measure-Object -Average).Average; $my = ($py | Measure-Object -Average).Average; $sxy = 0; $sxx = 0; $syy = 0
    for ($i = 0; $i -lt $px.Count; $i++) { $sxy += ($px[$i] - $mx) * ($py[$i] - $my); $sxx += ($px[$i] - $mx) * ($px[$i] - $mx); $syy += ($py[$i] - $my) * ($py[$i] - $my) }
    return @(($sxy / [math]::Sqrt($sxx * $syy)), $px.Count) }
Write-Output (("{0,-12}" -f '') + (($cn | ForEach-Object { "{0,10}" -f $_ }) -join ''))
foreach ($a in $cn) { $line = "{0,-12}" -f $a; foreach ($b in $cn) { $line += "{0,10:F4}" -f (Get-Pearson $vals[$a] $vals[$b])[0] }; Write-Output $line }
Write-Output ''; Write-Output 'p-values:'
foreach ($a in $cn) { $line = "{0,-12}" -f $a; foreach ($b in $cn) { $res = Get-Pearson $vals[$a] $vals[$b]; $r = [math]::Min(0.9999999999, [math]::Abs($res[0])); $t = $r * [math]::Sqrt(($res[1] - 2) / (1 - $r * $r)); $line += "{0,10:G4}" -f $(if ($a -eq $b) { 0 } else { Get-TP $t ($res[1] - 2) }) }; Write-Output $line }` },
    { psHelpers: ["num", "pdist"], slots: { cols: "cols" }, pyImports: SC, pyPkgs: SCP, cppNeeds: ["corr"] }),
  P("spearman_matrix", "Correlation & regression", ["spearman correlation matrix (of|for) {cols}", "rank correlations (between|of|among) {cols}"], "Spearman correlation matrix of a, b and c",
    { py: R`print({df}[{cols}].corr(method="spearman").round(4))`, r: R`print(round(cor({df}[{cols}], method = "spearman", use = "pairwise.complete.obs"), 4))`,
      cpp: R`{ std::vector<std::string> cols{cols};
  for (size_t i = 0; i < cols.size(); ++i) for (size_t j = i + 1; j < cols.size(); ++j) correlation({df}.num(cols[i]), {df}.num(cols[j]), "spearman", cols[i] + " vs " + cols[j] + ": rho ="); }` },
    { slots: { cols: "cols" }, cppNeeds: ["corr"] }),
  P("partial_corr", "Correlation & regression", ["partial correlation (of|between) {x} and {y} (controlling for|adjusting for|removing) {zs}"], "Partial correlation between a and b controlling for c",
    { py: R`d = {df}[[{x}, {y}] + {zs}].dropna()
Z = np.column_stack([np.ones(len(d))] + [d[z] for z in {zs}])
rx = d[{x}] - Z @ np.linalg.lstsq(Z, d[{x}], rcond=None)[0]
ry = d[{y}] - Z @ np.linalg.lstsq(Z, d[{y}], rcond=None)[0]
r = np.corrcoef(rx, ry)[0, 1]
dof = len(d) - 2 - len({zs})
t = r * np.sqrt(dof / (1 - r * r))
print("partial r =", round(r, 4), " df =", dof, " p =", round(2 * stats.t.sf(abs(t), dof), 6))`,
      r: R`d <- na.omit({df}[c({x}, {y}, {zs})])
rx <- resid(lm(d[[{x}]] ~ ., data = d[{zs}])); ry <- resid(lm(d[[{y}]] ~ ., data = d[{zs}]))
r <- cor(rx, ry); dof <- nrow(d) - 2 - length({zs})
cat("partial r =", round(r, 4), " df =", dof, " p =", round(2 * pt(-abs(r * sqrt(dof / (1 - r^2))), dof), 6), "\n")`,
      cpp: R`{ std::vector<std::string> names = {{x}, {y}}; for (auto& z : std::vector<std::string>{zs}) names.push_back(z); std::vector<std::vector<double>> c; for (auto& nm : names) c.push_back({df}.num(nm));
  std::vector<std::vector<double>> rows; for (size_t i = 0; i < c[0].size(); ++i) { std::vector<double> r; bool ok = true; for (auto& v : c) { if (std::isnan(v[i])) ok = false; r.push_back(v[i]); } if (ok) rows.push_back(r); }
  size_t k = names.size(), n = rows.size(); Mat R(k, std::vector<double>(k)); for (size_t a = 0; a < k; ++a) for (size_t b = 0; b < k; ++b) { std::vector<double> va, vb; for (auto& r : rows) { va.push_back(r[a]); vb.push_back(r[b]); } R[a][b] = pearson(va, vb); }
  Mat P = inverse(R); double r = -P[0][1] / std::sqrt(P[0][0] * P[1][1]); double dof = n - 2.0 - (k - 2), t = r * std::sqrt(dof / (1 - r * r));
  std::cout << "partial r = " << r << "  df = " << dof << "  p = " << t_p_two_sided(t, dof) << "\n"; }` },
    { cppNeeds: ["mat", "corr", "dist", "table"], slots: { x: "col", y: "col", zs: "cols" }, pyImports: ["import numpy as np", ...SC], pyPkgs: ["numpy", ...SCP] }),
  P("std_regression", "Correlation & regression", ["(linear )?regression of {y} on {xs} with (standardi(s|z)ed coefficients|betas)", "standardi(s|z)ed regression of {y} on {xs}"], "Regression of a on b and c with standardized coefficients",
    { py: R`d = {df}[[{y}] + {xs}].dropna()
model = smf.ols('{y:f} ~ {xs:f}', data=d).fit()
print(model.summary())
z = (d - d.mean()) / d.std()
print("\nstandardized coefficients (beta):")
print(smf.ols('{y:f} ~ {xs:f}', data=z).fit().params.drop("Intercept").round(4))`,
      r: R`d <- na.omit({df}[c({y}, {xs})])
model <- lm({y:f} ~ {xs:f}, data = d)
print(summary(model))
cat("\nstandardized coefficients (beta):\n")
print(round(coef(lm({y:f} ~ {xs:f}, data = as.data.frame(scale(d))))[-1], 4))`,
      cpp: R`{ std::vector<double> y; Mat X; std::vector<std::string> xs = {xs}; complete_rows({df}, {y}, xs, y, X); size_t n = y.size(), p = xs.size() + 1;
  auto z = [&](std::vector<double> v) { double m = v_mean(v), s = v_sd(v); for (auto& x : v) x = (x - m) / s; return v; };
  std::vector<double> yz = z(y); Mat Z = X; for (size_t j = 1; j < p; ++j) { std::vector<double> col; for (auto& r : X) col.push_back(r[j]); col = z(col); for (size_t i = 0; i < n; ++i) Z[i][j] = col[i]; }
  auto raw = wls(X, y, std::vector<double>(n, 1.0)); auto st = wls(Z, yz, std::vector<double>(n, 1.0));
  double rss = 0; for (size_t i = 0; i < n; ++i) { double f = 0; for (size_t j = 0; j < p; ++j) f += X[i][j] * raw.first[j]; rss += (y[i] - f) * (y[i] - f); } double s2 = rss / (n - p);
  std::cout << std::left << std::setw(14) << "term" << std::right << std::setw(12) << "B" << std::setw(12) << "std.error" << std::setw(10) << "beta" << std::setw(10) << "t" << std::setw(12) << "p" << "\n";
  for (size_t j = 0; j < p; ++j) { double se = std::sqrt(s2 * raw.second[j][j]), t = raw.first[j] / se;
    std::cout << std::left << std::setw(14) << (j ? xs[j - 1] : "(intercept)") << std::right << std::setw(12) << raw.first[j] << std::setw(12) << se << std::setw(10); if (j) std::cout << st.first[j]; else std::cout << ""; std::cout << std::setw(10) << t << std::setw(12) << t_p_two_sided(t, n - p) << "\n"; } }` },
    { cppNeeds: ["mat", "tests"], cppHelpers: ["wls"], slots: { y: "col", xs: "cols" }, pyImports: SM, pyPkgs: SMP }),
  P("vif", "Correlation & regression", ["(vif|variance inflation factors?|collinearity (statistics|diagnostics)) (of|for) {xs}"], "VIF of a, b and c",
    { py: R`from statsmodels.stats.outliers_influence import variance_inflation_factor
X = sm.add_constant({df}[{xs}].dropna())
for i, name in enumerate(X.columns):
    if name != "const":
        print(name, " VIF =", round(variance_inflation_factor(X.values, i), 4))`,
      r: R`X <- na.omit({df}[{xs}])
for (v in {xs}) { r2 <- summary(lm(X[[v]] ~ ., data = X[setdiff({xs}, v)]))$r.squared; cat(v, " VIF =", round(1 / (1 - r2), 4), "\n") }`,
      cpp: R`{ std::vector<std::string> names = {xs}; std::vector<std::vector<double>> c; for (auto& nm : names) c.push_back({df}.num(nm));
  std::vector<std::vector<double>> rows; for (size_t i = 0; i < c[0].size(); ++i) { std::vector<double> r; bool ok = true; for (auto& v : c) { if (std::isnan(v[i])) ok = false; r.push_back(v[i]); } if (ok) rows.push_back(r); }
  size_t k = names.size(); Mat R(k, std::vector<double>(k)); for (size_t a = 0; a < k; ++a) for (size_t b = 0; b < k; ++b) { std::vector<double> va, vb; for (auto& r : rows) { va.push_back(r[a]); vb.push_back(r[b]); } R[a][b] = pearson(va, vb); }
  Mat P = inverse(R); for (size_t j = 0; j < k; ++j) std::cout << std::left << std::setw(14) << names[j] << std::right << " VIF = " << P[j][j] << "\n"; }` },
    { cppNeeds: ["mat", "corr", "table"], slots: { xs: "cols" }, pyImports: SM, pyPkgs: SMP }),
  P("stepwise", "Correlation & regression", ["(stepwise|backward) regression of {y} on {xs}"], "Stepwise regression of a on b, c and group",
    { py: R`terms = list({xs})
d = {df}[[{y}] + terms].dropna()
def fit(ts):
    return smf.ols('{y:f} ~ ' + (" + ".join(ts) if ts else "1"), data=d).fit()
best = fit(terms)
while terms:
    tries = [(fit([t for t in terms if t != drop]).aic, drop) for drop in terms]
    aic, drop = min(tries)
    if aic >= best.aic:
        break
    print("removing", drop, " AIC", round(best.aic, 2), "->", round(aic, 2))
    terms.remove(drop)
    best = fit(terms)
print(best.summary())`,
      r: R`d <- na.omit({df}[c({y}, {xs})])
model <- step(lm({y:f} ~ {xs:f}, data = d), direction = "backward")
print(summary(model))` },
    { slots: { y: "col", xs: "cols" }, pyImports: SM, pyPkgs: SMP, why: "Model selection is available in Python and R." }),
  P("poisson_reg", "Correlation & regression", ["poisson regression of {y} on {xs}", "(count|log-linear) regression of {y} on {xs}"], "Poisson regression of visits on age and dose",
    { py: R`model = smf.glm('{y:f} ~ {xs:f}', data={df}, family=sm.families.Poisson()).fit()
print(model.summary())`, r: R`print(summary(glm({y:f} ~ {xs:f}, data = {df}, family = poisson)))`,
      cpp: R`{ std::vector<double> y; Mat X; std::vector<std::string> xs = {xs}; complete_rows({df}, {y}, xs, y, X); size_t n = y.size(), p = xs.size() + 1;
  std::vector<double> beta(p, 0); beta[0] = std::log(std::max(1e-8, v_mean(y))); Mat cov;
  for (int it = 0; it < 50; ++it) { std::vector<double> w(n), zw(n); for (size_t i = 0; i < n; ++i) { double eta = 0; for (size_t j = 0; j < p; ++j) eta += X[i][j] * beta[j]; double mu = std::exp(eta); w[i] = mu; zw[i] = eta + (y[i] - mu) / mu; }
    auto fit = wls(X, zw, w); double ch = 0; for (size_t j = 0; j < p; ++j) ch += std::fabs(fit.first[j] - beta[j]); beta = fit.first; cov = fit.second; if (ch < 1e-10) break; }
  double dev = 0; for (size_t i = 0; i < n; ++i) { double eta = 0; for (size_t j = 0; j < p; ++j) eta += X[i][j] * beta[j]; double mu = std::exp(eta); dev += 2 * ((y[i] > 0 ? y[i] * std::log(y[i] / mu) : 0) - (y[i] - mu)); }
  std::cout << "Poisson regression (log link), n = " << n << ", residual deviance = " << dev << " on " << n - p << " df\n" << std::left << std::setw(14) << "term" << std::right << std::setw(12) << "estimate" << std::setw(12) << "std.error" << std::setw(10) << "z" << std::setw(12) << "p" << std::setw(12) << "rate ratio" << "\n";
  for (size_t j = 0; j < p; ++j) { double se = std::sqrt(cov[j][j]), zz = beta[j] / se; std::cout << std::left << std::setw(14) << (j ? xs[j - 1] : "(intercept)") << std::right << std::setw(12) << beta[j] << std::setw(12) << se << std::setw(10) << zz << std::setw(12) << 2 * (1 - norm_cdf(std::fabs(zz))) << std::setw(12) << std::exp(beta[j]) << "\n"; } }` },
    { cppNeeds: ["mat", "tests"], cppHelpers: ["wls"], slots: { y: "col", xs: "cols" }, pyImports: SM, pyPkgs: SMP }),
  P("multinomial", "Correlation & regression", ["multinomial (logistic )?regression of {y} on {xs}"], "Multinomial regression of species on sepal_length and sepal_width",
    { py: R`d = {df}[[{y}] + {xs}].dropna()
model = smf.mnlogit('{y:f} ~ {xs:f}', data=d.assign(**{{y}: d[{y}].astype("category").cat.codes})).fit()
print("outcome codes:", dict(enumerate(d[{y}].astype("category").cat.categories)))
print(model.summary())`,
      r: R`model <- nnet::multinom(factor({y:f}) ~ {xs:f}, data = {df}, trace = FALSE)
print(summary(model))
z <- summary(model)$coefficients / summary(model)$standard.errors
cat("\np-values:\n"); print(round(2 * pnorm(-abs(z)), 6))` },
    { slots: { y: "col", xs: "cols" }, pyImports: SM, pyPkgs: SMP, rPkgs: ["nnet"] }),
  P("ordinal", "Correlation & regression", ["ordinal (logistic )?regression of {y} on {xs}", "proportional odds (model|regression) of {y} on {xs}"], "Ordinal regression of rating on age and dose",
    { py: R`from statsmodels.miscmodels.ordinal_model import OrderedModel
d = {df}[[{y}] + {xs}].dropna()
model = OrderedModel(d[{y}].astype("category").cat.as_ordered(), d[{xs}], distr="logit").fit(method="bfgs", disp=False)
print(model.summary())
cuts = model.model.transform_threshold_params(model.params)[1:-1]
print("\ncut points between categories:", cuts.round(4))`,
      r: R`d <- na.omit({df}[c({y}, {xs})])
model <- MASS::polr(factor({y:f}, ordered = TRUE) ~ {xs:f}, data = d, Hess = TRUE)
tab <- coef(summary(model)); p <- 2 * pnorm(-abs(tab[, "t value"]))
print(cbind(tab, p = round(p, 6)))` },
    { slots: { y: "col", xs: "cols" }, pyPkgs: SMP, rPkgs: ["MASS"] }),
  P("mixed", "Correlation & regression", ["(linear )?mixed (effects )?model of {y} on {xs} with (a )?random (intercept|effect) (for|of|by|per) {g}", "multilevel model of {y} on {xs} (grouped by|with groups) {g}"], "Mixed model of a on b with random intercept for group",
    { py: R`d = {df}[[{y}, {g}] + {xs}].dropna()
model = smf.mixedlm('{y:f} ~ {xs:f}', d, groups=d[{g}]).fit(reml=True)
print(model.summary())`,
      r: R`d <- na.omit({df}[c({y}, {g}, {xs})])
model <- nlme::lme({y:f} ~ {xs:f}, random = ~ 1 | {g:f}, data = d, method = "REML")
print(summary(model))` },
    { slots: { y: "col", xs: "cols", g: "col" }, pyImports: SM, pyPkgs: SMP, rPkgs: ["nlme"] }),

  // ============================================================ Scales, dimensions, clusters
  P("cronbach", "Scales & dimensions", ["(cronbach('?s)? )?alpha (of|for) {cols}", "reliability (analysis )?(of|for) {cols}", "internal consistency (of|for) {cols}"], "Cronbach's alpha of q1, q2, q3 and q4",
    { py: R`items = {df}[{cols}]
print("Cronbach's alpha =", round(cronbach_alpha(items), 4), " (", items.dropna().shape[0], "complete rows,", len({cols}), "items )")
for c in {cols}:
    print("  alpha if", c, "is removed:", round(cronbach_alpha(items.drop(columns=c)), 4))`,
      r: R`items <- {df}[{cols}]
cat("Cronbach's alpha =", round(cronbach_alpha(items), 4), " (", nrow(na.omit(items)), "complete rows,", length({cols}), "items )\n")
for (v in {cols}) cat("  alpha if", v, "is removed:", round(cronbach_alpha(items[setdiff({cols}, v)]), 4), "\n")`,
      cpp: R`{ std::vector<std::vector<double>> it; for (auto& c : std::vector<std::string>{cols}) it.push_back({df}.num(c)); std::vector<std::vector<double>> rows;
  for (size_t i = 0; i < it[0].size(); ++i) { std::vector<double> r; bool ok = true; for (auto& c : it) { if (std::isnan(c[i])) ok = false; r.push_back(c[i]); } if (ok) rows.push_back(r); }
  double k = it.size(), sv = 0; std::vector<double> tot; for (auto& r : rows) { double t = 0; for (double x : r) t += x; tot.push_back(t); }
  for (size_t j = 0; j < k; ++j) { std::vector<double> col; for (auto& r : rows) col.push_back(r[j]); sv += v_var(col); }
  std::cout << "Cronbach's alpha = " << k / (k - 1) * (1 - sv / v_var(tot)) << "  (" << rows.size() << " complete rows, " << k << " items)\n"; }`,
      ps: R`$items = {cols}; $rowsOk = @({df} | Where-Object { $r = $_; @($items | Where-Object { $null -eq (ConvertTo-Number $r.$_) }).Count -eq 0 })
function Get-Var2($v) { $mu = ($v | Measure-Object -Average).Average; (($v | ForEach-Object { ($_ - $mu) * ($_ - $mu) } | Measure-Object -Sum).Sum) / ($v.Count - 1) }
$sv = 0; foreach ($c in $items) { $sv += Get-Var2 @($rowsOk | ForEach-Object { ConvertTo-Number $_.$c }) }
$tot = @($rowsOk | ForEach-Object { $r = $_; ($items | ForEach-Object { ConvertTo-Number $r.$_ } | Measure-Object -Sum).Sum }); $kk = $items.Count
Write-Output ("Cronbach's alpha = {0:F4}  ({1} complete rows, {2} items)" -f ($kk / ($kk - 1) * (1 - $sv / (Get-Var2 $tot))), $rowsOk.Count, $kk)` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["table", "stats"], slots: { cols: "cols" }, pyHelpers: ["cronbach"], rHelpers: ["cronbach"] }),
  P("pca", "Scales & dimensions", ["(principal component analysis|principal components|pca) (of|on|for) {cols}"], "Principal component analysis of a, b and c",
    { py: R`d = {df}[{cols}].dropna()
z = (d - d.mean()) / d.std()
values, vectors = np.linalg.eigh(np.corrcoef(z.T))
order = values.argsort()[::-1]
values, vectors = values[order], vectors[:, order]
print(pd.DataFrame({"eigenvalue": values, "% of variance": 100 * values / values.sum(), "cumulative %": np.cumsum(100 * values / values.sum())}, index=["PC" + str(i + 1) for i in range(len(values))]).round(3))
print("\nloadings:")
print(pd.DataFrame(vectors * np.sqrt(values), index={cols}, columns=["PC" + str(i + 1) for i in range(len(values))]).round(3))`,
      r: R`d <- na.omit({df}[{cols}])
p <- prcomp(d, scale. = TRUE)
print(summary(p))
cat("\nloadings:\n"); print(round(p$rotation %*% diag(p$sdev), 3))`,
      cpp: R`{ std::vector<std::string> names = {cols}; std::vector<std::vector<double>> c; for (auto& nm : names) c.push_back({df}.num(nm));
  std::vector<std::vector<double>> rows; for (size_t i = 0; i < c[0].size(); ++i) { std::vector<double> r; bool ok = true; for (auto& v : c) { if (std::isnan(v[i])) ok = false; r.push_back(v[i]); } if (ok) rows.push_back(r); }
  size_t k = names.size(); Mat R(k, std::vector<double>(k)); for (size_t a = 0; a < k; ++a) for (size_t b = 0; b < k; ++b) { std::vector<double> va, vb; for (auto& r : rows) { va.push_back(r[a]); vb.push_back(r[b]); } R[a][b] = pearson(va, vb); }
  std::vector<double> vals; Mat vecs; sym_eigen(R, vals, vecs); double tot = 0, cum = 0; for (double v : vals) tot += v;
  std::cout << std::left << std::setw(6) << "" << std::right << std::setw(12) << "eigenvalue" << std::setw(14) << "% of variance" << std::setw(14) << "cumulative %" << "\n";
  for (size_t j = 0; j < k; ++j) { cum += vals[j]; std::cout << std::left << std::setw(6) << ("PC" + std::to_string(j + 1)) << std::right << std::setw(12) << vals[j] << std::setw(14) << 100 * vals[j] / tot << std::setw(14) << 100 * cum / tot << "\n"; }
  std::cout << "\nloadings (signs may be flipped compared with other programs):\n"; for (size_t i = 0; i < k; ++i) { std::cout << std::left << std::setw(14) << names[i] << std::right; for (size_t j = 0; j < k; ++j) std::cout << std::setw(10) << std::fixed << std::setprecision(3) << vecs[i][j] * std::sqrt(std::max(0.0, vals[j])) << std::defaultfloat; std::cout << "\n"; } }` },
    { cppNeeds: ["mat", "corr", "table"], cppHelpers: ["jacobi"], slots: { cols: "cols" }, pyImports: ["import numpy as np"], pyPkgs: ["numpy"] }),
  P("factor", "Scales & dimensions", ["factor analysis (of|on|for) {cols} with {k} factors?", "extract {k} factors? from {cols}"], "Factor analysis of q1, q2, q3, q4, q5 and q6 with 2 factors",
    { py: R`from sklearn.decomposition import FactorAnalysis
d = {df}[{cols}].dropna()
z = (d - d.mean()) / d.std()
fa = FactorAnalysis(n_components={k}, rotation="varimax", random_state=0).fit(z)
print("loadings (varimax):")
print(pd.DataFrame(fa.components_.T, index={cols}, columns=["factor" + str(i + 1) for i in range({k})]).round(3))
print("\nuniqueness:")
print(pd.Series(fa.noise_variance_, index={cols}).round(3))`,
      r: R`print(factanal(na.omit({df}[{cols}]), factors = {k}, rotation = "varimax"))` },
    { slots: { cols: "cols", k: "int" }, pyPkgs: ["scikit-learn"] }),
  P("kmeans", "Scales & dimensions", ["k(-| )?means (clustering )?(of|on|for) {cols} with {k} clusters", "cluster {cols} into {k} (groups|clusters)"], "Cluster a, b and c into 3 groups",
    { py: R`from sklearn.cluster import KMeans
cols = {cols}
rows = {df}[cols].dropna().index
z = ({df}.loc[rows, cols] - {df}.loc[rows, cols].mean()) / {df}.loc[rows, cols].std()
km = KMeans(n_clusters={k}, n_init=25, random_state=1).fit(z)
{df}["cluster"] = pd.Series(km.labels_ + 1, index=rows).astype("Int64")
print({df}["cluster"].value_counts().sort_index())
print("\ncluster means:")
print({df}.groupby("cluster")[cols].mean().round(4))`,
      r: R`cols <- {cols}
rows <- complete.cases({df}[cols])
set.seed(1)
km <- kmeans(scale({df}[rows, cols]), centers = {k}, nstart = 25)
{df}$cluster <- NA; {df}$cluster[rows] <- km$cluster
print(table({df}$cluster))
cat("\ncluster means:\n"); print(aggregate({df}[rows, cols], list(cluster = km$cluster), mean))`,
      cpp: R`{ std::vector<std::string> names = {cols}; std::vector<std::vector<double>> c; for (auto& nm : names) c.push_back({df}.num(nm));
  std::vector<size_t> idx; std::vector<std::vector<double>> pts, raw; for (size_t i = 0; i < c[0].size(); ++i) { std::vector<double> r; bool ok = true; for (auto& v : c) { if (std::isnan(v[i])) ok = false; r.push_back(v[i]); } if (ok) { idx.push_back(i); pts.push_back(r); } }
  raw = pts; size_t n = pts.size(), d = names.size(), K = {k}; for (size_t j = 0; j < d; ++j) { std::vector<double> col; for (auto& p : pts) col.push_back(p[j]); double m = v_mean(col), sd = v_sd(col); for (auto& p : pts) p[j] = (p[j] - m) / sd; }
  auto dist2 = [&](const std::vector<double>& a, const std::vector<double>& b) { double s = 0; for (size_t j = 0; j < d; ++j) s += (a[j] - b[j]) * (a[j] - b[j]); return s; };
  std::mt19937 rng(1); double best = INFINITY; std::vector<int> bestLab(n);
  for (int start = 0; start < 25; ++start) {   // k-means++ starts, keep the tightest solution
    std::vector<std::vector<double>> cen{pts[rng() % n]}; while (cen.size() < K) { std::vector<double> w(n); for (size_t i = 0; i < n; ++i) { double m = INFINITY; for (auto& ce : cen) m = std::min(m, dist2(pts[i], ce)); w[i] = m; }
      std::discrete_distribution<size_t> pick(w.begin(), w.end()); cen.push_back(pts[pick(rng)]); }
    std::vector<int> lab(n, -1); for (int it = 0; it < 300; ++it) { bool moved = false; for (size_t i = 0; i < n; ++i) { int b = 0; for (size_t q = 1; q < K; ++q) if (dist2(pts[i], cen[q]) < dist2(pts[i], cen[b])) b = (int)q; if (b != lab[i]) { lab[i] = b; moved = true; } }
      for (size_t q = 0; q < K; ++q) { std::vector<double> m(d, 0); double cnt = 0; for (size_t i = 0; i < n; ++i) if (lab[i] == (int)q) { for (size_t j = 0; j < d; ++j) m[j] += pts[i][j]; cnt += 1; } if (cnt) { for (auto& x : m) x /= cnt; cen[q] = m; } }
      if (!moved) break; }
    double w = 0; for (size_t i = 0; i < n; ++i) w += dist2(pts[i], cen[lab[i]]); if (w < best - 1e-9) { best = w; bestLab = lab; } }
  std::map<int, int> number; for (int l : bestLab) if (!number.count(l)) { int nn = (int)number.size() + 1; number[l] = nn; }
  {df}.cols.push_back("cluster"); for (auto& r : {df}.rows) r.push_back(""); std::map<int, std::vector<double>> sums; std::map<int, int> sizes;
  for (size_t i = 0; i < n; ++i) { int cl = number[bestLab[i]]; {df}.rows[idx[i]].back() = std::to_string(cl); sizes[cl]++; auto& sm = sums[cl]; sm.resize(d, 0); for (size_t j = 0; j < d; ++j) sm[j] += raw[i][j]; }
  for (auto& [cl, nn] : sizes) { std::cout << "cluster " << cl << ": " << nn << " rows, means"; for (size_t j = 0; j < d; ++j) std::cout << " " << names[j] << "=" << sums[cl][j] / nn; std::cout << "\n"; }
  std::cout << "within-cluster sum of squares (z-scores): " << best << "\n"; }` },
    { cppNeeds: ["table", "stats"], cppHelpers: ["mapinc", "randominc"], slots: { cols: "cols", k: "int" }, pyPkgs: ["scikit-learn"] }),
  P("hclust", "Scales & dimensions", ["hierarchical clustering (of|on|for) {cols} (into|with) {k} (groups|clusters)"], "Hierarchical clustering of a, b and c into 3 clusters",
    { py: R`from scipy.cluster.hierarchy import linkage, fcluster, dendrogram
cols = {cols}
rows = {df}[cols].dropna().index
z = ({df}.loc[rows, cols] - {df}.loc[rows, cols].mean()) / {df}.loc[rows, cols].std()
tree = linkage(z, method="ward")
{df}["cluster"] = pd.Series(fcluster(tree, {k}, criterion="maxclust"), index=rows).astype("Int64")
print({df}["cluster"].value_counts().sort_index())
plt.figure(figsize=(9, 4)); dendrogram(tree, no_labels=True); plt.tight_layout()
plt.savefig("dendrogram.png", dpi=150); print("Saved plot to dendrogram.png")`,
      r: R`cols <- {cols}
rows <- complete.cases({df}[cols])
tree <- hclust(dist(scale({df}[rows, cols])), method = "ward.D2")
{df}$cluster <- NA; {df}$cluster[rows] <- cutree(tree, {k})
print(table({df}$cluster))
png("dendrogram.png", width = 1800, height = 800, res = 200); plot(tree, labels = FALSE, main = ""); invisible(dev.off())
cat("Saved plot to dendrogram.png\n")`,
      cpp: R`{ std::vector<std::string> names = {cols}; std::vector<std::vector<double>> c; for (auto& nm : names) c.push_back({df}.num(nm));
  std::vector<size_t> idx; std::vector<std::vector<double>> pts; for (size_t i = 0; i < c[0].size(); ++i) { std::vector<double> r; bool ok = true; for (auto& v : c) { if (std::isnan(v[i])) ok = false; r.push_back(v[i]); } if (ok) { idx.push_back(i); pts.push_back(r); } }
  size_t n = pts.size(), k = names.size(); for (size_t j = 0; j < k; ++j) { std::vector<double> col; for (auto& p : pts) col.push_back(p[j]); double m = v_mean(col), sd = v_sd(col); for (auto& p : pts) p[j] = (p[j] - m) / sd; }
  // Ward linkage with the Lance-Williams update on squared distances
  std::vector<std::vector<double>> D(n, std::vector<double>(n, 0)); for (size_t a = 0; a < n; ++a) for (size_t b = 0; b < n; ++b) { double s = 0; for (size_t j = 0; j < k; ++j) s += std::pow(pts[a][j] - pts[b][j], 2); D[a][b] = s; }
  std::vector<int> size(n, 1), alive(n, 1), label(n); for (size_t i = 0; i < n; ++i) label[i] = (int)i;
  for (size_t clusters = n; clusters > (size_t){k}; --clusters) { double best = INFINITY; size_t A = 0, B = 0;
    for (size_t a = 0; a < n; ++a) if (alive[a]) for (size_t b = a + 1; b < n; ++b) if (alive[b] && D[a][b] < best) { best = D[a][b]; A = a; B = b; }
    for (size_t x = 0; x < n; ++x) if (alive[x] && x != A && x != B) { double na = size[A], nb = size[B], nx = size[x]; D[A][x] = D[x][A] = ((na + nx) * D[A][x] + (nb + nx) * D[B][x] - nx * D[A][B]) / (na + nb + nx); }
    size[A] += size[B]; alive[B] = 0; for (auto& l : label) if (l == (int)B) l = (int)A; }
  std::map<int, int> number; std::vector<int> cl(n); for (size_t i = 0; i < n; ++i) { if (!number.count(label[i])) { int nn = (int)number.size() + 1; number[label[i]] = nn; } cl[i] = number[label[i]]; }
  {df}.cols.push_back("cluster"); for (auto& r : {df}.rows) r.push_back(""); for (size_t i = 0; i < n; ++i) {df}.rows[idx[i]].back() = std::to_string(cl[i]);
  std::map<int, int> sizes; for (int x : cl) sizes[x]++; for (auto& [cnum, nn] : sizes) std::cout << "cluster " << cnum << ": " << nn << " rows\n"; std::cout << "(Ward linkage on z-scores; C++ prints the clusters, Python or R also draw the dendrogram)\n"; }` },
    { cppNeeds: ["table", "stats"], cppHelpers: ["mapinc"], slots: { cols: "cols", k: "int" }, pyImports: PLT, pyPkgs: ["scipy", ...PLTP] }),
  P("lda", "Scales & dimensions", ["(linear )?discriminant analysis (of|for) {g} (from|using|with|on) {cols}"], "Discriminant analysis of species from sepal_length, sepal_width and petal_length",
    { py: R`from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
d = {df}[[{g}] + {cols}].dropna()
lda = LinearDiscriminantAnalysis().fit(d[{cols}], d[{g}])
pred = lda.predict(d[{cols}])
print("correctly classified:", round(100 * (pred == d[{g}]).mean(), 2), "%")
print(pd.crosstab(d[{g}], pred, rownames=["actual"], colnames=["predicted"]))
print("\nexplained variance by discriminant function:", lda.explained_variance_ratio_.round(4))`,
      r: R`d <- na.omit({df}[c({g}, {cols})])
fit <- MASS::lda(as.formula(paste({g}, "~ .")), data = d)
print(fit)
pred <- predict(fit)$class
cat("correctly classified:", round(100 * mean(pred == d[[{g}]]), 2), "%\n")
print(table(actual = d[[{g}]], predicted = pred))`,
      cpp: R`{ std::vector<std::string> names = {cols}; std::vector<std::vector<double>> c; for (auto& nm : names) c.push_back({df}.num(nm)); auto gs = {df}.str({g});
  std::vector<std::vector<double>> X; std::vector<std::string> Y; for (size_t i = 0; i < gs.size(); ++i) { std::vector<double> r; bool ok = !gs[i].empty(); for (auto& v : c) { if (std::isnan(v[i])) ok = false; r.push_back(v[i]); } if (ok) { X.push_back(r); Y.push_back(gs[i]); } }
  std::vector<std::string> lv = Y; std::sort(lv.begin(), lv.end()); lv.erase(std::unique(lv.begin(), lv.end()), lv.end()); size_t n = X.size(), d = names.size(), K = lv.size();
  Mat mu(K, std::vector<double>(d, 0)); std::vector<double> cnt(K, 0); std::vector<int> yi(n); for (size_t i = 0; i < n; ++i) { yi[i] = (int)(std::lower_bound(lv.begin(), lv.end(), Y[i]) - lv.begin()); cnt[yi[i]] += 1; for (size_t j = 0; j < d; ++j) mu[yi[i]][j] += X[i][j]; }
  for (size_t k = 0; k < K; ++k) for (auto& v : mu[k]) v /= cnt[k];
  Mat S(d, std::vector<double>(d, 0)); for (size_t i = 0; i < n; ++i) for (size_t a = 0; a < d; ++a) for (size_t b = 0; b < d; ++b) S[a][b] += (X[i][a] - mu[yi[i]][a]) * (X[i][b] - mu[yi[i]][b]);
  for (auto& r : S) for (auto& v : r) v /= (n - K); Mat Si = inverse(S);
  std::map<std::pair<int, int>, int> conf; size_t right = 0;
  for (size_t i = 0; i < n; ++i) { int best = 0; double bs = -INFINITY; for (size_t k = 0; k < K; ++k) { double sc = std::log(cnt[k] / n); for (size_t a = 0; a < d; ++a) for (size_t b = 0; b < d; ++b) sc += (X[i][a] - 0.5 * mu[k][a]) * Si[a][b] * mu[k][b]; if (sc > bs) { bs = sc; best = (int)k; } }
    conf[{yi[i], best}]++; right += best == yi[i]; }
  std::cout << "correctly classified: " << std::fixed << std::setprecision(2) << 100.0 * right / n << std::defaultfloat << " %\nactual \\ predicted"; for (auto& l : lv) std::cout << "\t" << l; std::cout << "\n";
  for (size_t a = 0; a < K; ++a) { std::cout << lv[a]; for (size_t b = 0; b < K; ++b) std::cout << "\t" << conf[{(int)a, (int)b}]; std::cout << "\n"; } }` },
    { cppNeeds: ["mat", "table"], cppHelpers: ["mapinc"], slots: { g: "col", cols: "cols" }, pyPkgs: ["scikit-learn"], rPkgs: ["MASS"] }),

  // ============================================================ Survival
  P("km", "Survival", ["(kaplan(-| )meier|survival curve|survival analysis) (of|for) {t} (with|and) (event|status|death|censoring) {e}"], "Kaplan-Meier of time with event status",
    { py: R`from lifelines import KaplanMeierFitter
d = {df}[[{t}, {e}]].dropna()
km = KaplanMeierFitter().fit(d[{t}], d[{e}])
print("median survival:", km.median_survival_time_)
print(km.survival_function_.iloc[::max(1, len(km.survival_function_) // 15)].round(4))
km.plot_survival_function(); plt.savefig("survival.png", dpi=150); print("Saved plot to survival.png")`,
      r: R`library(survival)
fit <- survfit(Surv({t:f}, {e:f}) ~ 1, data = {df})
print(fit); print(summary(fit, times = pretty(c(0, max({df}[[{t}]], na.rm = TRUE)), 10)))
png("survival.png", width = 1400, height = 1000, res = 200); plot(fit, xlab = "{t:txt}", ylab = "survival"); invisible(dev.off())
cat("Saved plot to survival.png\n")`,
      cpp: R`{ auto t = {df}.num({t}), e = {df}.num({e}); std::vector<std::pair<double, double>> d; for (size_t i = 0; i < t.size(); ++i) if (!std::isnan(t[i]) && !std::isnan(e[i])) d.push_back({t[i], e[i]}); std::sort(d.begin(), d.end());
  double atrisk = d.size(), S = 1, median = NAN; std::cout << "time      at risk  events  survival\n";
  for (size_t i = 0; i < d.size();) { size_t j = i; double ev = 0; while (j < d.size() && d[j].first == d[i].first) { ev += d[j].second; ++j; }
    if (ev > 0) { S *= 1 - ev / atrisk; std::cout << std::left << std::setw(10) << d[i].first << std::right << std::setw(8) << atrisk << std::setw(8) << ev << std::setw(10) << std::fixed << std::setprecision(4) << S << std::defaultfloat << "\n"; if (std::isnan(median) && S <= 0.5) median = d[i].first; }
    atrisk -= j - i; i = j; }
  std::cout << "median survival: " << median << "\n"; }` },
    { cppNeeds: ["table"], slots: { t: "col", e: "col" }, pyImports: PLT, pyPkgs: ["lifelines", ...PLTP], rPkgs: ["survival"] }),
  P("km_by", "Survival", ["(kaplan(-| )meier|survival curves?|survival analysis) (of|for) {t} (with|and) (event|status|death|censoring) {e} by {g}", "log(-| )rank test (of|for) {t} (with|and) (event|status) {e} by {g}"], "Kaplan-Meier of time with event status by group",
    { py: R`from lifelines import KaplanMeierFitter
from lifelines.statistics import multivariate_logrank_test
d = {df}[[{t}, {e}, {g}]].dropna()
ax = plt.gca()
for name, part in d.groupby({g}):
    km = KaplanMeierFitter().fit(part[{t}], part[{e}], label=str(name))
    print(name, " n =", len(part), " events =", int(part[{e}].sum()), " median survival =", km.median_survival_time_)
    km.plot_survival_function(ax=ax)
res = multivariate_logrank_test(d[{t}], d[{g}], d[{e}])
print("log-rank chi-square =", round(res.test_statistic, 4), " p =", round(res.p_value, 6))
plt.savefig("survival.png", dpi=150); print("Saved plot to survival.png")`,
      r: R`library(survival)
fit <- survfit(Surv({t:f}, {e:f}) ~ {g:f}, data = {df})
print(fit)
print(survdiff(Surv({t:f}, {e:f}) ~ {g:f}, data = {df}))
png("survival.png", width = 1400, height = 1000, res = 200)
plot(fit, col = seq_along(fit$strata), xlab = "{t:txt}", ylab = "survival"); legend("topright", names(fit$strata), col = seq_along(fit$strata), lty = 1)
invisible(dev.off()); cat("Saved plot to survival.png\n")`,
      cpp: R`{ auto t = {df}.num({t}), e = {df}.num({e}); auto g = {df}.str({g}); struct Obs { double t, e; int g; }; std::vector<std::string> lv; std::vector<Obs> d;
  for (size_t i = 0; i < t.size(); ++i) if (!std::isnan(t[i]) && !std::isnan(e[i]) && !g[i].empty()) lv.push_back(g[i]);
  std::sort(lv.begin(), lv.end()); lv.erase(std::unique(lv.begin(), lv.end()), lv.end()); size_t K = lv.size();
  for (size_t i = 0; i < t.size(); ++i) if (!std::isnan(t[i]) && !std::isnan(e[i]) && !g[i].empty()) d.push_back({t[i], e[i], (int)(std::lower_bound(lv.begin(), lv.end(), g[i]) - lv.begin())});
  std::sort(d.begin(), d.end(), [](auto& a, auto& b) { return a.t < b.t; });
  std::vector<double> risk(K, 0), O(K, 0), E(K, 0), S(K, 1.0), median(K, NAN); Mat V(K, std::vector<double>(K, 0)); for (auto& o : d) risk[o.g] += 1;
  for (size_t i = 0; i < d.size();) { size_t j = i; std::vector<double> ev(K, 0), out(K, 0); while (j < d.size() && d[j].t == d[i].t) { ev[d[j].g] += d[j].e; out[d[j].g] += 1; ++j; }
    double N = 0, D = 0; for (size_t k = 0; k < K; ++k) { N += risk[k]; D += ev[k]; }
    if (D > 0) { for (size_t k = 0; k < K; ++k) { O[k] += ev[k]; E[k] += D * risk[k] / N; if (risk[k] > 0 && ev[k] > 0) { S[k] *= 1 - ev[k] / risk[k]; if (std::isnan(median[k]) && S[k] <= 0.5) median[k] = d[i].t; } }
      if (N > 1) for (size_t a = 0; a < K; ++a) for (size_t b = 0; b < K; ++b) V[a][b] += D * (N - D) / (N - 1) * (risk[a] / N) * ((a == b ? 1 : 0) - risk[b] / N); }
    for (size_t k = 0; k < K; ++k) risk[k] -= out[k]; i = j; }
  for (size_t k = 0; k < K; ++k) std::cout << lv[k] << ": events " << O[k] << ", expected " << E[k] << ", median survival " << median[k] << "\n";
  Mat Vr(K - 1, std::vector<double>(K - 1)); for (size_t a = 0; a + 1 < K; ++a) for (size_t b = 0; b + 1 < K; ++b) Vr[a][b] = V[a][b]; Mat Vi = inverse(Vr); double chi = 0;
  for (size_t a = 0; a + 1 < K; ++a) for (size_t b = 0; b + 1 < K; ++b) chi += (O[a] - E[a]) * Vi[a][b] * (O[b] - E[b]);
  std::cout << "log-rank chi-square = " << chi << "  df = " << K - 1 << "  p = " << chisq_p_upper(chi, K - 1) << "\n"; }` },
    { cppNeeds: ["mat", "tests"], slots: { t: "col", e: "col", g: "col" }, pyImports: PLT, pyPkgs: ["lifelines", ...PLTP], rPkgs: ["survival"] }),
  P("cox", "Survival", ["cox (regression|model|proportional hazards( model)?) (of|for) {t} (with|and) (event|status) {e} on {xs}"], "Cox regression of time with event status on age and dose",
    { py: R`from lifelines import CoxPHFitter
d = {df}[[{t}, {e}] + {xs}].dropna()
cph = CoxPHFitter().fit(d, duration_col={t}, event_col={e})
cph.print_summary(decimals=4)`,
      r: R`library(survival)
print(summary(coxph(Surv({t:f}, {e:f}) ~ {xs:f}, data = {df})))`,
      cpp: R`{ auto tv = {df}.num({t}), ev = {df}.num({e}); std::vector<std::string> xs = {xs}; std::vector<std::vector<double>> xc; for (auto& x : xs) xc.push_back({df}.num(x));
  std::vector<double> T, E; Mat X; for (size_t i = 0; i < tv.size(); ++i) { std::vector<double> r; bool ok = !std::isnan(tv[i]) && !std::isnan(ev[i]); for (auto& c : xc) { ok = ok && !std::isnan(c[i]); r.push_back(c[i]); } if (ok) { T.push_back(tv[i]); E.push_back(ev[i]); X.push_back(r); } }
  size_t n = T.size(), p = xs.size(); std::vector<size_t> o(n); for (size_t i = 0; i < n; ++i) o[i] = i; std::sort(o.begin(), o.end(), [&](size_t a, size_t b) { return T[a] > T[b]; });   // descending time: risk sets grow
  std::vector<double> beta(p, 0); Mat info;
  for (int it = 0; it < 50; ++it) {
    std::vector<double> g(p, 0); Mat H(p, std::vector<double>(p, 0)); double s0 = 0; std::vector<double> s1(p, 0); Mat s2(p, std::vector<double>(p, 0));
    for (size_t a = 0; a < n;) { size_t b = a; while (b < n && T[o[b]] == T[o[a]]) ++b;   // tied times o[a..b)
      double d0 = 0; std::vector<double> d1(p, 0); Mat d2(p, std::vector<double>(p, 0)); double dcount = 0;
      for (size_t q = a; q < b; ++q) { size_t i = o[q]; double xb = 0; for (size_t j = 0; j < p; ++j) xb += X[i][j] * beta[j]; double r = std::exp(xb);
        s0 += r; for (size_t j = 0; j < p; ++j) { s1[j] += r * X[i][j]; for (size_t k = 0; k < p; ++k) s2[j][k] += r * X[i][j] * X[i][k]; }
        if (E[i] > 0) { dcount += 1; d0 += r; for (size_t j = 0; j < p; ++j) { d1[j] += r * X[i][j]; g[j] += X[i][j]; for (size_t k = 0; k < p; ++k) d2[j][k] += r * X[i][j] * X[i][k]; } } }
      for (int l = 0; l < (int)dcount; ++l) { double f = l / dcount, phi = s0 - f * d0; std::vector<double> m(p); for (size_t j = 0; j < p; ++j) { m[j] = (s1[j] - f * d1[j]) / phi; g[j] -= m[j]; }
        for (size_t j = 0; j < p; ++j) for (size_t k = 0; k < p; ++k) H[j][k] += (s2[j][k] - f * d2[j][k]) / phi - m[j] * m[k]; }
      a = b; }
    info = inverse(H); double ch = 0; for (size_t j = 0; j < p; ++j) { double step = 0; for (size_t k = 0; k < p; ++k) step += info[j][k] * g[k]; beta[j] += step; ch += std::fabs(step); } if (ch < 1e-9) break; }
  std::cout << "Cox regression (Efron ties), n = " << n << "\n" << std::left << std::setw(14) << "term" << std::right << std::setw(12) << "coef" << std::setw(12) << "HR" << std::setw(12) << "se" << std::setw(10) << "z" << std::setw(12) << "p" << "\n";
  for (size_t j = 0; j < p; ++j) { double se = std::sqrt(info[j][j]), z = beta[j] / se; std::cout << std::left << std::setw(14) << xs[j] << std::right << std::setw(12) << beta[j] << std::setw(12) << std::exp(beta[j]) << std::setw(12) << se << std::setw(10) << z << std::setw(12) << 2 * (1 - norm_cdf(std::fabs(z))) << "\n"; } }` },
    { cppNeeds: ["mat", "tests"], slots: { t: "col", e: "col", xs: "cols" }, pyPkgs: ["lifelines"], rPkgs: ["survival"] }),

  // ============================================================ Planning studies
  P("power_n", "Planning studies", ["sample size for a t(-| )?test with effect size {d} and power {pw}( at alpha {a})?", "how many (subjects|samples|people) (per group )?for (an )?effect size {d} (and|with) power {pw}"], "Sample size for a t-test with effect size 0.5 and power 0.8",
    { py: R`from statsmodels.stats.power import TTestIndPower
n = TTestIndPower().solve_power(effect_size={d}, power={pw}, alpha={a})
print("needed per group:", math.ceil(n), "(", round(n, 2), ")")`,
      r: R`res <- power.t.test(delta = {d}, sd = 1, power = {pw}, sig.level = {a})
cat("needed per group:", ceiling(res$n), "(", round(res$n, 2), ")\n")` },
    { needsTable: false, defaults: { a: "0.05" }, pyImports: ["import math"], pyPkgs: SMP }),
  P("power_of", "Planning studies", ["power of a t(-| )?test with effect size {d} and {n} (per group|in each group)( at alpha {a})?"], "Power of a t-test with effect size 0.5 and 30 per group",
    { py: R`from statsmodels.stats.power import TTestIndPower
print("power:", round(TTestIndPower().power(effect_size={d}, nobs1={n}, alpha={a}), 4))`,
      r: R`cat("power:", round(power.t.test(n = {n}, delta = {d}, sd = 1, sig.level = {a})$power, 4), "\n")` },
    { needsTable: false, defaults: { a: "0.05" }, pyPkgs: SMP }),
];

// ------------------------------------------------------------------ PowerShell for computed columns, recoding and merging
{
  const byId = (id: string) => STATS.find((e) => e.id === id)!;
  const q = (s: string) => "'" + s.replace(/'/g, "''") + "'";
  const comp = byId("compute"); comp.psHelpers = ["num"];
  comp.fn = { ...comp.fn, ps: (s) => { const e = sv(s, "f").e, name = sv(s, "name").n; const vs = [...vars(e)].filter((v) => v !== "pi" && v !== "e");
    return `foreach ($__r in {df}) { ${vs.map((v) => `$${v} = ConvertTo-Number $__r.${/^[A-Za-z_]\w*$/.test(v) ? v : q(v)};`).join(" ")} $__v = $(if (${vs.map((v) => `$null -eq $${v}`).join(" -or ") || "$false"}) { $null } else { ${emit(e, "ps")} }); $__r | Add-Member -NotePropertyName ${q(name)} -NotePropertyValue $__v -Force }\n{df} | Select-Object -First 5 ${q(name)} | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`; } };
  const rec = byId("recode");
  rec.fn = { ...rec.fn, ps: (s) => { const y = sv(s, "y").n, to = s.name ? sv(s, "name").n : y; const m = mapping(sv(s, "map").s);
    return `$recMap = New-Object 'System.Collections.Generic.Dictionary[string,string]'; ${m.map(([a, b]) => `$recMap[${q(a)}] = ${q(b)}`).join("; ")}\n` +
      `foreach ($__r in {df}) { $old = [string]$__r.${/^[A-Za-z_]\w*$/.test(y) ? y : q(y)}; $__r | Add-Member -NotePropertyName ${q(to)} -NotePropertyValue $(if ($recMap.ContainsKey($old)) { $recMap[$old] } else { $old }) -Force }\n` +
      `{df} | Group-Object -Property ${q(to)} -CaseSensitive | Sort-Object Count -Descending | ForEach-Object { Write-Output ("{0,-16}{1,6}" -f $_.Name, $_.Count) }`; } };
  const mg = byId("merge");
  mg.fn = { ...mg.fn, ps: (s) => { const f = sv(s, "file").s.replace(/^["']|["']$/g, ""); if (/\.(xlsx?|sav)$/i.test(f)) return { unsupported: "PowerShell reads CSV and TSV files; switch to Python or R to merge an Excel or .sav file." };
    const key = sv(s, "key").n;
    return `$other = @(Import-Csv -Path ${q(f)}${/\.(tsv|tab|txt)$/i.test(f) ? " -Delimiter \"`t\"" : ""}); $byKey = @{}\n` +
      `foreach ($o in $other) { $kv = [string]$o.${q(key)}; if (-not $byKey.ContainsKey($kv)) { $byKey[$kv] = New-Object System.Collections.Generic.List[object] }; $byKey[$kv].Add($o) }\n` +
      `$mine = @({df}[0].PSObject.Properties.Name); $theirs = @($other[0].PSObject.Properties.Name | Where-Object { $_ -ne ${q(key)} })\n` +
      `{df} = @(foreach ($__r in {df}) { $kv = [string]$__r.${q(key)}; if (-not $byKey.ContainsKey($kv)) { continue }; foreach ($o in $byKey[$kv]) { $nr = [ordered]@{}; foreach ($c in $mine) { $nr[$(if ($c -ne ${q(key)} -and $theirs -contains $c) { "$($c)_x" } else { $c })] = $__r.$c }; foreach ($c in $theirs) { $nr[$(if ($mine -contains $c) { "$($c)_y" } else { $c })] = $o.$c }; [pscustomobject]$nr } })\n` +
      `Write-Output "$({df}.Count) rows, $(@({df}[0].PSObject.Properties).Count) columns after merging"`; } };
}
