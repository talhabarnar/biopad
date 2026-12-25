// More statistics procedures on a loaded table: Welch and repeated-measures ANOVA, Dunn's post hoc test,
// Wilcoxon signed-rank, agreement (kappa, Bland-Altman), 2x2 tables (odds ratio, relative risk, diagnostic accuracy),
// logistic odds ratios, outliers, normality by group, bootstrap intervals, running and rescaled columns.
import { Entry, helper } from "./core";

const R = String.raw;
type T = Partial<Pick<Entry, "py" | "r" | "cpp" | "ps">>;
const P = (id: string, group: string, patterns: string | string[], example: string, code: T, more: Partial<Entry> = {}): Entry => ({
  id, group, patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", needsTable: true,
  why: "This procedure is available in Python and R. Switch the language in the panel.", ...code, ...more,
  pyImports: ["import pandas as pd", "import numpy as np", ...(more.pyImports ?? [])], pyPkgs: ["pandas", "numpy", ...(more.pyPkgs ?? [])],
});
const SC = ["from scipy import stats"], SCP = ["scipy"];
const PLT = ["import matplotlib.pyplot as plt"];

helper("python", "holm", R`def holm(pvalues):
    """Holm-adjusted p-values (same as R's p.adjust(method = "holm"))."""
    p = np.asarray(pvalues, dtype=float); order = np.argsort(p); m = len(p)
    adj = np.empty(m); running = 0.0
    for rank, i in enumerate(order):
        running = max(running, min(1.0, (m - rank) * p[i])); adj[i] = running
    return adj`);
helper("python", "two_by_two", R`def two_by_two(df, row, col):
    """Counts a, b, c, d of a 2x2 table: rows = row column (1/yes first), columns = col column (1/yes first)."""
    d = df[[row, col]].dropna()
    pos = lambda s: s.astype(str).str.lower().isin(["1", "1.0", "yes", "true", "y", "positive", "pos"])
    r, c = pos(d[row]), pos(d[col])
    return int((r & c).sum()), int((r & ~c).sum()), int((~r & c).sum()), int((~r & ~c).sum())`);
helper("r", "two_by_two", R`two_by_two <- function(df, row, col) {
  # counts a, b, c, d of a 2x2 table: rows = row column (1/yes first), columns = col column (1/yes first)
  d <- df[complete.cases(df[c(row, col)]), ]
  pos <- function(x) tolower(as.character(x)) %in% c("1", "yes", "true", "y", "positive", "pos")
  r <- pos(d[[row]]); k <- pos(d[[col]])
  c(a = sum(r & k), b = sum(r & !k), c = sum(!r & k), d = sum(!r & !k))
}`);

helper("cpp", "two_by_two", R`static std::vector<double> two_by_two(const Table& t, const std::string& row, const std::string& col) {
    // counts a, b, c, d of a 2x2 table: rows = row column (1/yes first), columns = col column (1/yes first)
    auto pos = [](std::string s) { for (auto& c : s) c = (char)std::tolower((unsigned char)c); return s == "1" || s == "1.0" || s == "yes" || s == "true" || s == "y" || s == "positive" || s == "pos"; };
    auto r = t.str(row), k = t.str(col); std::vector<double> n(4, 0.0);
    for (size_t i = 0; i < r.size(); ++i) { if (r[i].empty() || k[i].empty() || r[i] == "NA" || k[i] == "NA") continue; n[(pos(r[i]) ? 0 : 2) + (pos(k[i]) ? 0 : 1)] += 1; }
    return n;
}`);

export const STATS2: Entry[] = [
  P("welch_anova", "Comparing groups", ["welch('s)? anova (of|for) {y} by {g}", "anova (of|for) {y} by {g} (with|assuming) unequal variances"], "Welch ANOVA of yield by fertilizer",
    { py: R`from statsmodels.stats.oneway import anova_oneway
d = {df}[[{y}, {g}]].dropna()
res = anova_oneway(d[{y}], d[{g}], use_var="unequal", welch_correction=True)
print(f"Welch's ANOVA: F = {res.statistic:.4f}, df = {res.df_num:.0f}, {res.df_denom:.2f}, p = {res.pvalue:.4g}")`,
      r: R`res <- oneway.test({df}[[{y}]] ~ factor({df}[[{g}]]), var.equal = FALSE)
cat(sprintf("Welch's ANOVA: F = %.4f, df = %.0f, %.2f, p = %.4g\n", res$statistic, res$parameter[1], res$parameter[2], res$p.value))`,
      cpp: R`{ auto g = groups_of({df}, {y}, {g}); double k = g.size(), sw = 0, swm = 0;
  std::vector<double> w, m; for (auto& [name, v] : g) { double mu = v_mean(v), var = v_var(v); w.push_back(v.size() / var); m.push_back(mu); sw += w.back(); swm += w.back() * mu; }
  double mw = swm / sw, a = 0, b = 0; for (size_t i = 0; i < g.size(); ++i) { a += w[i] * (m[i] - mw) * (m[i] - mw); double t = 1 - w[i] / sw; b += t * t / (g[i].second.size() - 1); }
  double F = (a / (k - 1)) / (1 + 2 * (k - 2) / (k * k - 1) * b), df2 = (k * k - 1) / (3 * b);
  std::cout << "Welch's ANOVA: F = " << std::fixed << std::setprecision(4) << F << ", df = " << std::setprecision(0) << k - 1 << ", " << std::setprecision(2) << df2 << std::defaultfloat << std::setprecision(4) << ", p = " << f_p_upper(F, k - 1, df2) << "\n"; }`,
      ps: R`$grp = [ordered]@{}; foreach ($row in {df}) { $v = ConvertTo-Number $row.({y}); $k = [string]$row.({g}); if ($null -eq $v -or $k -eq '') { continue }; if (-not $grp.Contains($k)) { $grp[$k] = [System.Collections.Generic.List[double]]::new() }; $grp[$k].Add($v) }
function Get-Mean($v) { ($v | Measure-Object -Average).Average }
function Get-Var($v) { $mu = Get-Mean $v; (($v | ForEach-Object { ($_ - $mu) * ($_ - $mu) } | Measure-Object -Sum).Sum) / ($v.Count - 1) }
$kk = $grp.Count; $sw = 0; $swm = 0; $wts = @{}; $mus = @{}
foreach ($k in $grp.Keys) { $mus[$k] = Get-Mean $grp[$k]; $wts[$k] = $grp[$k].Count / (Get-Var $grp[$k]); $sw += $wts[$k]; $swm += $wts[$k] * $mus[$k] }
$mw = $swm / $sw; $aa = 0; $bb = 0; foreach ($k in $grp.Keys) { $aa += $wts[$k] * [math]::Pow($mus[$k] - $mw, 2); $bb += [math]::Pow(1 - $wts[$k] / $sw, 2) / ($grp[$k].Count - 1) }
$f = ($aa / ($kk - 1)) / (1 + 2 * ($kk - 2) / ($kk * $kk - 1) * $bb); $df2 = ($kk * $kk - 1) / (3 * $bb)
Write-Output ("Welch's ANOVA: F = {0:F4}, df = {1}, {2:F2}, p = {3:G4}" -f $f, ($kk - 1), $df2, (Get-FP $f ($kk - 1) $df2))` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["tests"], slots: { y: "col", g: "col" }, pyPkgs: ["statsmodels"] }),
  P("rm_anova", "Comparing groups", ["repeated(-| )measures anova (of|for|across) {cols}", "within(-| )subjects? anova (of|for) {cols}"], "Repeated measures ANOVA of q1, q2 and q3",
    { py: R`from statsmodels.stats.anova import AnovaRM
d = {df}[{cols}].dropna().reset_index(drop=True)
long = d.reset_index().melt(id_vars="index", var_name="condition", value_name="value")
res = AnovaRM(long, "value", "index", within=["condition"]).fit()
print(res.anova_table.round(4).to_string())
print(d.mean().round(4).to_string())`,
      r: R`d <- na.omit({df}[{cols}]); d$subject <- factor(seq_len(nrow(d)))
long <- data.frame(subject = rep(d$subject, length({cols})), condition = factor(rep({cols}, each = nrow(d))), value = unlist(d[{cols}], use.names = FALSE))
print(summary(aov(value ~ condition + Error(subject / condition), data = long)))
print(round(colMeans(d[{cols}]), 4))` },
    { slots: { cols: "cols" }, pyPkgs: ["statsmodels"] }),
  P("dunn", "Comparing groups", ["dunn('s)? (post hoc )?test (of|for) {y} by {g}", "post hoc (test )?(after|for) (the )?kruskal(-| )wallis (test )?(of|for) {y} by {g}"], "Dunn's test of a by tissue",
    { py: R`d = {df}[[{y}, {g}]].dropna()
ranks = d[{y}].rank()
N = len(d)
ties = d[{y}].value_counts()
C = ((ties ** 3) - ties).sum() / (12 * (N - 1))
info = ranks.groupby(d[{g}]).agg(["mean", "size"])
rows = []
names = sorted(info.index, key=str)
for i, a in enumerate(names):
    for b in names[i + 1:]:
        z = (info.loc[a, "mean"] - info.loc[b, "mean"]) / np.sqrt((N * (N + 1) / 12 - C) * (1 / info.loc[a, "size"] + 1 / info.loc[b, "size"]))
        rows.append((f"{a} - {b}", z, 2 * stats.norm.sf(abs(z))))
out = pd.DataFrame(rows, columns=["comparison", "z", "p"])
out["p (Holm)"] = holm(out["p"])
print(out.round(4).to_string(index=False))`,
      r: R`d <- {df}[complete.cases({df}[c({y}, {g})]), ]; r <- rank(d[[{y}]]); N <- nrow(d)
t <- table(d[[{y}]]); C <- sum(t^3 - t) / (12 * (N - 1))
g <- factor(d[[{g}]]); m <- tapply(r, g, mean); n <- tapply(r, g, length); lv <- sort(levels(g))
out <- do.call(rbind, combn(lv, 2, function(p) { z <- (m[p[1]] - m[p[2]]) / sqrt((N * (N + 1) / 12 - C) * (1 / n[p[1]] + 1 / n[p[2]]))
  data.frame(comparison = paste(p[1], "-", p[2]), z = unname(z), p = 2 * pnorm(-abs(unname(z)))) }, simplify = FALSE))
out$"p (Holm)" <- p.adjust(out$p, "holm"); print(out, digits = 4, row.names = FALSE)`,
      cpp: R`{ auto x = {df}.num({y}); auto gs = {df}.str({g}); std::vector<std::pair<double, std::string>> d;
  for (size_t i = 0; i < x.size(); ++i) if (!std::isnan(x[i]) && !gs[i].empty()) d.push_back({x[i], gs[i]});
  std::sort(d.begin(), d.end(), [](auto& p, auto& q) { return p.first < q.first; }); double N = d.size(), C = 0;
  std::map<std::string, std::pair<double, double>> rank;   // group -> (rank sum, n)
  for (size_t i = 0; i < d.size();) { size_t j = i; while (j < d.size() && d[j].first == d[i].first) ++j; double t = j - i, r = (i + 1 + j) / 2.0; C += t * t * t - t; for (size_t k = i; k < j; ++k) { rank[d[k].second].first += r; rank[d[k].second].second += 1; } i = j; }
  C /= 12 * (N - 1); std::vector<std::string> names; for (auto& kv : rank) names.push_back(kv.first);
  std::vector<std::tuple<std::string, double, double>> rows;
  for (size_t a = 0; a < names.size(); ++a) for (size_t b = a + 1; b < names.size(); ++b) { auto& A = rank[names[a]]; auto& B = rank[names[b]];
    double z = (A.first / A.second - B.first / B.second) / std::sqrt((N * (N + 1) / 12 - C) * (1 / A.second + 1 / B.second)); rows.push_back({names[a] + " - " + names[b], z, 2 * (1 - norm_cdf(std::fabs(z)))}); }
  std::vector<size_t> order(rows.size()); for (size_t i = 0; i < order.size(); ++i) order[i] = i;
  std::sort(order.begin(), order.end(), [&](size_t p, size_t q) { return std::get<2>(rows[p]) < std::get<2>(rows[q]); });
  std::vector<double> adj(rows.size()); double run = 0; for (size_t r = 0; r < order.size(); ++r) { run = std::max(run, std::min(1.0, (order.size() - r) * std::get<2>(rows[order[r]]))); adj[order[r]] = run; }
  std::cout << std::left << std::setw(22) << "comparison" << std::right << std::setw(10) << "z" << std::setw(10) << "p" << std::setw(12) << "p (Holm)" << "\n" << std::fixed << std::setprecision(4);
  for (size_t i = 0; i < rows.size(); ++i) std::cout << std::left << std::setw(22) << std::get<0>(rows[i]) << std::right << std::setw(10) << std::get<1>(rows[i]) << std::setw(10) << std::get<2>(rows[i]) << std::setw(12) << adj[i] << "\n";
  std::cout << std::defaultfloat; }` },
    { cppNeeds: ["tests"], cppHelpers: ["mapinc"], slots: { y: "col", g: "col" }, pyImports: SC, pyPkgs: SCP, pyHelpers: ["holm"] }),
  P("wilcoxon_paired", "Comparing groups", ["wilcoxon signed(-| )rank(s)? test (of|between|for) {a} and {b}", "wilcoxon test (of|between) {a} and {b} paired", "paired wilcoxon test (of|between) {a} and {b}"], "Wilcoxon signed-rank test between a and b",
    { py: R`d = {df}[[{a}, {b}]].dropna()
res = stats.wilcoxon(d[{a}], d[{b}], correction=False, method="approx")
diff = d[{a}] - d[{b}]
print("n =", len(d), " median difference =", round(diff.median(), 4))
nonzero = diff[diff != 0]
v = stats.rankdata(nonzero.abs())[(nonzero > 0).values].sum()
print(f"Wilcoxon signed-rank: V = {v:.1f}, p = {res.pvalue:.4g}")`,
      r: R`d <- na.omit({df}[c({a}, {b})]); diff <- d[[{a}]] - d[[{b}]]
res <- wilcox.test(d[[{a}]], d[[{b}]], paired = TRUE, exact = FALSE, correct = FALSE)
cat("n =", nrow(d), " median difference =", round(median(diff), 4), "\n")
cat(sprintf("Wilcoxon signed-rank: V = %.1f, p = %.4g\n", res$statistic, res$p.value))` },
    { slots: { a: "col", b: "col" }, pyImports: SC, pyPkgs: SCP }),
  P("kappa", "Agreement", ["cohen('s)? kappa (between|of|for) {a} and {b}", "(inter(-| )rater )?agreement (between|of) {a} and {b}"], "Cohen's kappa between q1 and q2",
    { py: R`d = {df}[[{a}, {b}]].dropna().astype(str)
labels = sorted(set(d[{a}]) | set(d[{b}]))
table = pd.crosstab(d[{a}], d[{b}]).reindex(index=labels, columns=labels, fill_value=0)
print(table.to_string())
n = table.values.sum()
po = np.trace(table.values) / n
pe = (table.sum(axis=1).values * table.sum(axis=0).values).sum() / n ** 2
kappa = (po - pe) / (1 - pe)
print(f"observed agreement = {po:.4f}, chance agreement = {pe:.4f}, Cohen's kappa = {kappa:.4f}")`,
      r: R`d <- na.omit({df}[c({a}, {b})]); lv <- sort(unique(c(as.character(d[[{a}]]), as.character(d[[{b}]]))))
tab <- table(factor(d[[{a}]], levels = lv), factor(d[[{b}]], levels = lv)); print(tab)
n <- sum(tab); po <- sum(diag(tab)) / n; pe <- sum(rowSums(tab) * colSums(tab)) / n^2
cat(sprintf("observed agreement = %.4f, chance agreement = %.4f, Cohen's kappa = %.4f\n", po, pe, (po - pe) / (1 - pe)))`,
      cpp: R`{ auto x = {df}.str({a}), y = {df}.str({b}); std::vector<std::string> lv;
  for (size_t i = 0; i < x.size(); ++i) if (!x[i].empty() && !y[i].empty() && x[i] != "NA" && y[i] != "NA") { lv.push_back(x[i]); lv.push_back(y[i]); }
  std::sort(lv.begin(), lv.end()); lv.erase(std::unique(lv.begin(), lv.end()), lv.end());
  auto at = [&](const std::string& s) { return (size_t)(std::lower_bound(lv.begin(), lv.end(), s) - lv.begin()); };
  std::vector<std::vector<double>> t(lv.size(), std::vector<double>(lv.size(), 0)); double n = 0;
  for (size_t i = 0; i < x.size(); ++i) if (!x[i].empty() && !y[i].empty() && x[i] != "NA" && y[i] != "NA") { t[at(x[i])][at(y[i])] += 1; n += 1; }
  double po = 0, pe = 0; for (size_t i = 0; i < lv.size(); ++i) { double r = 0, c = 0; for (size_t j = 0; j < lv.size(); ++j) { r += t[i][j]; c += t[j][i]; } po += t[i][i]; pe += r * c; }
  po /= n; pe /= n * n;
  std::cout << std::fixed << std::setprecision(4) << "observed agreement = " << po << ", chance agreement = " << pe << ", Cohen's kappa = " << (po - pe) / (1 - pe) << std::defaultfloat << "\n"; }`,
      ps: String.raw`$pairs = @({df} | Where-Object { "$($_.({a}))" -ne '' -and "$($_.({b}))" -ne '' }); $n = $pairs.Count
$po = @($pairs | Where-Object { "$($_.({a}))" -eq "$($_.({b}))" }).Count / $n
$ca = @{}; $cb = @{}; foreach ($r in $pairs) { $ca["$($r.({a}))"] = 1 + [int]$ca["$($r.({a}))"]; $cb["$($r.({b}))"] = 1 + [int]$cb["$($r.({b}))"] }
$pe = 0; foreach ($k in $ca.Keys) { $pe += $ca[$k] * [int]$cb[$k] }; $pe /= $n * $n
Write-Output ("observed agreement = {0:F4}, chance agreement = {1:F4}, Cohen's kappa = {2:F4}" -f $po, $pe, (($po - $pe) / (1 - $pe)))` },
    { cppNeeds: ["table"], slots: { a: "col", b: "col" } }),
  P("bland_altman", "Agreement", ["bland(-| )altman( plot| analysis)? (of|for|between) {a} and {b}", "limits of agreement (of|for|between) {a} and {b}"], "Bland-Altman plot of sepal_length and petal_length",
    { py: R`d = {df}[[{a}, {b}]].dropna()
mean = (d[{a}] + d[{b}]) / 2
diff = d[{a}] - d[{b}]
bias, sd = diff.mean(), diff.std()
print(f"n = {len(d)}, bias (mean difference) = {bias:.4f}, sd = {sd:.4f}")
print(f"95% limits of agreement: {bias - 1.96 * sd:.4f} to {bias + 1.96 * sd:.4f}")
plt.figure(figsize=(6.5, 4.5))
plt.scatter(mean, diff, s=14)
for y, style in ((bias, "-"), (bias - 1.96 * sd, "--"), (bias + 1.96 * sd, "--")):
    plt.axhline(y, color="grey", linestyle=style)
plt.xlabel("mean of the two"); plt.ylabel("difference")
plt.tight_layout()
plt.savefig("bland_altman.png", dpi=150)
plt.close()
print("Saved plot to bland_altman.png")`,
      r: R`d <- na.omit({df}[c({a}, {b})]); m <- (d[[{a}]] + d[[{b}]]) / 2; df_ <- d[[{a}]] - d[[{b}]]; bias <- mean(df_); s <- sd(df_)
cat(sprintf("n = %d, bias (mean difference) = %.4f, sd = %.4f\n95%% limits of agreement: %.4f to %.4f\n", nrow(d), bias, s, bias - 1.96 * s, bias + 1.96 * s))
png("bland_altman.png", width = 975, height = 675, res = 150); plot(m, df_, pch = 19, cex = 0.6, xlab = "mean of the two", ylab = "difference")
abline(h = c(bias, bias - 1.96 * s, bias + 1.96 * s), lty = c(1, 2, 2), col = "grey"); invisible(dev.off())
cat("Saved plot to bland_altman.png\n")`,
      cpp: R`{ auto x = {df}.num({a}), y = {df}.num({b}); std::vector<double> d; for (size_t i = 0; i < x.size(); ++i) if (!std::isnan(x[i]) && !std::isnan(y[i])) d.push_back(x[i] - y[i]);
  double bias = 0; for (double v : d) bias += v; bias /= d.size(); double ss = 0; for (double v : d) ss += (v - bias) * (v - bias); double sd = std::sqrt(ss / (d.size() - 1));
  std::cout << std::fixed << std::setprecision(4) << "n = " << d.size() << ", bias (mean difference) = " << bias << ", sd = " << sd << "\n95% limits of agreement: " << bias - 1.96 * sd << " to " << bias + 1.96 * sd << std::defaultfloat << "\n(C++ prints the numbers; switch to Python or R for the plot)\n"; }` },
    { cppNeeds: ["table"], slots: { a: "col", b: "col" }, pyImports: PLT, pyPkgs: ["matplotlib"] }),
  P("risk_2x2", "2x2 tables", ["(odds ratio|relative risk|risk ratio|risk difference)( and (odds ratio|relative risk|risk ratio))? (of|for|between) {x} (and|on|with) {y}", "2(x| by )2 table (of|for) {x} (and|by) {y}"], "Odds ratio of treated and response",
    { py: R`a, b, c, d = two_by_two({df}, {x}, {y})
print(f"                 {y:txt}=yes  {y:txt}=no")
print(f"{x:txt}=yes {a:>12} {b:>10}\n{x:txt}=no  {c:>12} {d:>10}")
if min(a, b, c, d) == 0:
    a, b, c, d = a + 0.5, b + 0.5, c + 0.5, d + 0.5
    print("(0.5 added to every cell because one was empty)")
odds = (a * d) / (b * c); se_or = np.sqrt(1 / a + 1 / b + 1 / c + 1 / d)
r1, r0 = a / (a + b), c / (c + d); rr = r1 / r0; se_rr = np.sqrt(1 / a - 1 / (a + b) + 1 / c - 1 / (c + d))
rd = r1 - r0; se_rd = np.sqrt(r1 * (1 - r1) / (a + b) + r0 * (1 - r0) / (c + d))
print(f"odds ratio      = {odds:.4f}  (95% CI {np.exp(np.log(odds) - 1.96 * se_or):.4f} to {np.exp(np.log(odds) + 1.96 * se_or):.4f})")
print(f"relative risk   = {rr:.4f}  (95% CI {np.exp(np.log(rr) - 1.96 * se_rr):.4f} to {np.exp(np.log(rr) + 1.96 * se_rr):.4f})")
print(f"risk difference = {rd:.4f}  (95% CI {rd - 1.96 * se_rd:.4f} to {rd + 1.96 * se_rd:.4f})" + (f"; number needed to treat = {abs(1 / rd):.1f}" if rd else ""))`,
      r: R`k <- two_by_two({df}, {x}, {y}); a <- k[["a"]]; b <- k[["b"]]; c <- k[["c"]]; d <- k[["d"]]
print(matrix(c(a, c, b, d), 2, dimnames = list(paste0({x}, c("=yes", "=no")), paste0({y}, c("=yes", "=no")))))
if (min(a, b, c, d) == 0) { a <- a + 0.5; b <- b + 0.5; c <- c + 0.5; d <- d + 0.5; cat("(0.5 added to every cell because one was empty)\n") }
or <- a * d / (b * c); se_or <- sqrt(1 / a + 1 / b + 1 / c + 1 / d)
r1 <- a / (a + b); r0 <- c / (c + d); rr <- r1 / r0; se_rr <- sqrt(1 / a - 1 / (a + b) + 1 / c - 1 / (c + d))
rd <- r1 - r0; se_rd <- sqrt(r1 * (1 - r1) / (a + b) + r0 * (1 - r0) / (c + d))
cat(sprintf("odds ratio      = %.4f  (95%% CI %.4f to %.4f)\n", or, exp(log(or) - 1.96 * se_or), exp(log(or) + 1.96 * se_or)))
cat(sprintf("relative risk   = %.4f  (95%% CI %.4f to %.4f)\n", rr, exp(log(rr) - 1.96 * se_rr), exp(log(rr) + 1.96 * se_rr)))
cat(sprintf("risk difference = %.4f  (95%% CI %.4f to %.4f)%s\n", rd, rd - 1.96 * se_rd, rd + 1.96 * se_rd, if (rd != 0) sprintf("; number needed to treat = %.1f", abs(1 / rd)) else ""))`,
      cpp: R`{ auto k = two_by_two({df}, {x}, {y}); double a = k[0], b = k[1], c = k[2], d = k[3];
  std::cout << "a=" << a << " b=" << b << " c=" << c << " d=" << d << "  (rows {x:txt} yes/no, columns {y:txt} yes/no)\n";
  if (std::min({a, b, c, d}) == 0) { a += 0.5; b += 0.5; c += 0.5; d += 0.5; std::cout << "(0.5 added to every cell because one was empty)\n"; }
  double odds = a * d / (b * c), se_or = std::sqrt(1 / a + 1 / b + 1 / c + 1 / d), r1 = a / (a + b), r0 = c / (c + d), rr = r1 / r0;
  double se_rr = std::sqrt(1 / a - 1 / (a + b) + 1 / c - 1 / (c + d)), rd = r1 - r0, se_rd = std::sqrt(r1 * (1 - r1) / (a + b) + r0 * (1 - r0) / (c + d));
  std::cout << std::fixed << std::setprecision(4) << "odds ratio      = " << odds << "  (95% CI " << std::exp(std::log(odds) - 1.96 * se_or) << " to " << std::exp(std::log(odds) + 1.96 * se_or) << ")\n"
            << "relative risk   = " << rr << "  (95% CI " << std::exp(std::log(rr) - 1.96 * se_rr) << " to " << std::exp(std::log(rr) + 1.96 * se_rr) << ")\n"
            << "risk difference = " << rd << "  (95% CI " << rd - 1.96 * se_rd << " to " << rd + 1.96 * se_rd << ")";
  if (rd != 0) std::cout << std::setprecision(1) << "; number needed to treat = " << std::fabs(1 / rd);
  std::cout << std::defaultfloat << "\n"; }`,
      ps: String.raw`$yes = 'yes', 'true', 'y', 'positive', 'pos', '1', '1.0'
$t_a = 0; $t_b = 0; $t_c = 0; $t_d = 0
foreach ($r in {df}) { $p = "$($r.({x}))".ToLower(); $q = "$($r.({y}))".ToLower(); if ($p -eq '' -or $q -eq '' -or $p -eq 'na' -or $q -eq 'na') { continue }
    $px = $yes -contains $p; $qy = $yes -contains $q; if ($px -and $qy) { $t_a++ } elseif ($px) { $t_b++ } elseif ($qy) { $t_c++ } else { $t_d++ } }
Write-Output "a=$t_a b=$t_b c=$t_c d=$t_d  (rows {x:txt} yes/no, columns {y:txt} yes/no)"
if ([math]::Min([math]::Min($t_a, $t_b), [math]::Min($t_c, $t_d)) -eq 0) { $t_a += 0.5; $t_b += 0.5; $t_c += 0.5; $t_d += 0.5; Write-Output '(0.5 added to every cell because one was empty)' }
$or = $t_a * $t_d / ($t_b * $t_c); $se = [math]::Sqrt(1 / $t_a + 1 / $t_b + 1 / $t_c + 1 / $t_d); $r1 = $t_a / ($t_a + $t_b); $r0 = $t_c / ($t_c + $t_d); $rr = $r1 / $r0
$serr = [math]::Sqrt(1 / $t_a - 1 / ($t_a + $t_b) + 1 / $t_c - 1 / ($t_c + $t_d)); $rd = $r1 - $r0; $serd = [math]::Sqrt($r1 * (1 - $r1) / ($t_a + $t_b) + $r0 * (1 - $r0) / ($t_c + $t_d))
Write-Output ("odds ratio      = {0:F4}  (95% CI {1:F4} to {2:F4})" -f $or, [math]::Exp([math]::Log($or) - 1.96 * $se), [math]::Exp([math]::Log($or) + 1.96 * $se))
Write-Output ("relative risk   = {0:F4}  (95% CI {1:F4} to {2:F4})" -f $rr, [math]::Exp([math]::Log($rr) - 1.96 * $serr), [math]::Exp([math]::Log($rr) + 1.96 * $serr))
Write-Output ("risk difference = {0:F4}  (95% CI {1:F4} to {2:F4}); number needed to treat = {3:F1}" -f $rd, ($rd - 1.96 * $serd), ($rd + 1.96 * $serd), [math]::Abs(1 / $rd))` },
    { cppHelpers: ["two_by_two"], cppNeeds: ["table"], slots: { x: "col", y: "col" }, pyHelpers: ["two_by_two"], rHelpers: ["two_by_two"] }),
  P("diag_test", "2x2 tables", ["(sensitivity and specificity|diagnostic accuracy|diagnostic test (statistics|performance)) of {x} (against|for|versus|vs\\.?|compared to) {y}"], "Sensitivity and specificity of before against after",
    { py: R`tp, fp, fn, tn = two_by_two({df}, {x}, {y})
print(f"true positives {tp}, false positives {fp}, false negatives {fn}, true negatives {tn}")
ratio = lambda p, q: p / q if q else float("nan")
sens, spec = ratio(tp, tp + fn), ratio(tn, tn + fp)
for label, value in [("sensitivity", sens), ("specificity", spec), ("positive predictive value", ratio(tp, tp + fp)), ("negative predictive value", ratio(tn, tn + fn)),
                     ("accuracy", ratio(tp + tn, tp + fp + fn + tn)), ("positive likelihood ratio", ratio(sens, 1 - spec)), ("negative likelihood ratio", ratio(1 - sens, spec))]:
    print(f"{label:<27}{value:.4f}")`,
      r: R`k <- two_by_two({df}, {x}, {y}); tp <- k[["a"]]; fp <- k[["b"]]; fn <- k[["c"]]; tn <- k[["d"]]
cat("true positives", tp, ", false positives", fp, ", false negatives", fn, ", true negatives", tn, "\n")
sens <- tp / (tp + fn); spec <- tn / (tn + fp)
v <- c("sensitivity" = sens, "specificity" = spec, "positive predictive value" = tp / (tp + fp), "negative predictive value" = tn / (tn + fn),
       "accuracy" = (tp + tn) / (tp + fp + fn + tn), "positive likelihood ratio" = sens / (1 - spec), "negative likelihood ratio" = (1 - sens) / spec)
for (k in names(v)) cat(sprintf("%-27s%.4f\n", k, v[[k]]))`,
      cpp: R`{ auto k = two_by_two({df}, {x}, {y}); double tp = k[0], fp = k[1], fn = k[2], tn = k[3];
  std::cout << "true positives " << tp << ", false positives " << fp << ", false negatives " << fn << ", true negatives " << tn << "\n";
  double sens = tp / (tp + fn), spec = tn / (tn + fp);
  std::vector<std::pair<std::string, double>> v = {{"sensitivity", sens}, {"specificity", spec}, {"positive predictive value", tp / (tp + fp)}, {"negative predictive value", tn / (tn + fn)},
    {"accuracy", (tp + tn) / (tp + fp + fn + tn)}, {"positive likelihood ratio", sens / (1 - spec)}, {"negative likelihood ratio", (1 - sens) / spec}};
  for (auto& [label, value] : v) std::cout << std::left << std::setw(27) << label << std::right << std::fixed << std::setprecision(4) << value << std::defaultfloat << "\n"; }`,
      ps: String.raw`$yes = 'yes', 'true', 'y', 'positive', 'pos', '1', '1.0'
$t_a = 0; $t_b = 0; $t_c = 0; $t_d = 0
foreach ($r in {df}) { $p = "$($r.({x}))".ToLower(); $q = "$($r.({y}))".ToLower(); if ($p -eq '' -or $q -eq '' -or $p -eq 'na' -or $q -eq 'na') { continue }
    $px = $yes -contains $p; $qy = $yes -contains $q; if ($px -and $qy) { $t_a++ } elseif ($px) { $t_b++ } elseif ($qy) { $t_c++ } else { $t_d++ } }
Write-Output "true positives $t_a, false positives $t_b, false negatives $t_c, true negatives $t_d"
$sens = $t_a / ($t_a + $t_c); $spec = $t_d / ($t_d + $t_b)
$v = [ordered]@{ 'sensitivity' = $sens; 'specificity' = $spec; 'positive predictive value' = $t_a / ($t_a + $t_b); 'negative predictive value' = $t_d / ($t_d + $t_c); 'accuracy' = ($t_a + $t_d) / ($t_a + $t_b + $t_c + $t_d); 'positive likelihood ratio' = $sens / (1 - $spec); 'negative likelihood ratio' = (1 - $sens) / $spec }
foreach ($k in $v.Keys) { Write-Output ("{0,-27}{1:F4}" -f $k, $v[$k]) }` },
    { cppHelpers: ["two_by_two"], cppNeeds: ["table"], slots: { x: "col", y: "col" }, pyHelpers: ["two_by_two"], rHelpers: ["two_by_two"] }),
  P("odds_ratios", "Models", ["odds ratios (of|for) {y} (on|by|from) {xs}", "logistic regression odds ratios (of|for) {y} (on|by) {xs}"], "Odds ratios of response on age and dose",
    { py: R`import statsmodels.formula.api as smf
d = {df}[[{y}] + {xs}].dropna()
model = smf.logit(f"Q('{y:txt}') ~ " + " + ".join(f"Q('{c}')" for c in {xs}), data=d).fit(disp=0)
ci = np.exp(model.conf_int())
out = pd.DataFrame({"odds ratio": np.exp(model.params), "2.5%": ci[0], "97.5%": ci[1], "p": model.pvalues})
out.index = ["(intercept)"] + {xs}
print(out.round(4).to_string())`,
      r: R`d <- na.omit({df}[c({y}, {xs})]); m <- glm(reformulate(sprintf("\x60%s\x60", {xs}), sprintf("\x60%s\x60", {y})), data = d, family = binomial)
ci <- confint.default(m); out <- data.frame("odds ratio" = exp(coef(m)), "2.5%" = exp(ci[, 1]), "97.5%" = exp(ci[, 2]), p = summary(m)$coefficients[, 4], check.names = FALSE)
rownames(out) <- c("(intercept)", {xs}); print(round(out, 4))` },
    { slots: { y: "col", xs: "cols" }, pyPkgs: ["statsmodels"] }),
  P("outliers", "Describing", ["(find|show|list) (the )?outliers (in|of) {y}", "outliers (in|of) {y}"], "Find the outliers in a",
    { py: R`x = {df}[{y}]
q1, q3 = x.quantile(0.25), x.quantile(0.75)
lo, hi = q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)
out = {df}[(x < lo) | (x > hi)]
print(f"{len(out)} outliers outside {lo:.4g} to {hi:.4g} (1.5 x IQR rule)")
print(out.head(20).to_string())`,
      r: R`x <- {df}[[{y}]]; q <- quantile(x, c(0.25, 0.75), na.rm = TRUE, type = 7); lo <- q[[1]] - 1.5 * diff(q); hi <- q[[2]] + 1.5 * diff(q)
out <- {df}[!is.na(x) & (x < lo | x > hi), ]
cat(nrow(out), sprintf("outliers outside %.4g to %.4g (1.5 x IQR rule)\n", lo, hi)); print(head(out, 20))`,
      cpp: R`{ auto x = {df}.num({y}); std::vector<double> v; for (double d : x) if (!std::isnan(d)) v.push_back(d);
  double q1 = quantile(v, 0.25), q3 = quantile(v, 0.75), lo = q1 - 1.5 * (q3 - q1), hi = q3 + 1.5 * (q3 - q1); int n = 0;
  for (size_t i = 0; i < x.size(); ++i) if (!std::isnan(x[i]) && (x[i] < lo || x[i] > hi)) { if (n < 20) std::cout << "row " << i + 1 << ": " << x[i] << "\n"; ++n; }
  std::cout << n << " outliers outside " << lo << " to " << hi << " (1.5 x IQR rule)\n"; }`,
      ps: String.raw`$x = @({df} | ForEach-Object { ConvertTo-Number $_.({y}) } | Where-Object { $null -ne $_ } | Sort-Object)
function Get-Q($v, $p) { $h = ($v.Count - 1) * $p; $lo = [math]::Floor($h); $hi = [math]::Ceiling($h); return $v[$lo] + ($h - $lo) * ($v[$hi] - $v[$lo]) }
$q1 = Get-Q $x 0.25; $q3 = Get-Q $x 0.75; $lo = $q1 - 1.5 * ($q3 - $q1); $hi = $q3 + 1.5 * ($q3 - $q1)
$out = @({df} | Where-Object { $v = ConvertTo-Number $_.({y}); $null -ne $v -and ($v -lt $lo -or $v -gt $hi) })
Write-Output ("{0} outliers outside {1:G4} to {2:G4} (1.5 x IQR rule)" -f $out.Count, $lo, $hi)
$out | Select-Object -First 20 | Format-Table -AutoSize | Out-String -Width 200 | Write-Output` },
    { psHelpers: ["num"], cppHelpers: ["quantile"], cppNeeds: ["table"], slots: { y: "col" } }),
  P("drop_outliers", "Preparing data", ["(remove|drop|exclude) (the )?outliers (from|in|of) {y}"], "Remove the outliers from a",
    { py: R`x = {df}[{y}]
q1, q3 = x.quantile(0.25), x.quantile(0.75)
keep = x.between(q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)) | x.isna()
print((~keep).sum(), "outliers removed,", keep.sum(), "rows left")
{df} = {df}[keep]`,
      r: R`x <- {df}[[{y}]]; q <- quantile(x, c(0.25, 0.75), na.rm = TRUE); keep <- is.na(x) | (x >= q[[1]] - 1.5 * diff(q) & x <= q[[2]] + 1.5 * diff(q))
cat(sum(!keep), "outliers removed,", sum(keep), "rows left\n"); {df} <- {df}[keep, ]` },
    { slots: { y: "col" } }),
  P("normality_by", "Describing", ["(test|check) (the )?normality of {y} (by|in each|for each|within each) {g}", "shapiro(-| )wilk test of {y} by {g}"], "Test the normality of a by group",
    { py: R`for name, part in {df}.groupby({g}):
    x = part[{y}].dropna()
    if len(x) >= 3:
        w, p = stats.shapiro(x)
        print(f"{name}: n = {len(x)}, W = {w:.4f}, p = {p:.4g}" + ("  (not normal at 0.05)" if p < 0.05 else ""))`,
      r: R`for (l in sort(unique({df}[[{g}]]))) { x <- na.omit({df}[[{y}]][{df}[[{g}]] == l]); if (length(x) >= 3) { s <- shapiro.test(x)
  cat(sprintf("%s: n = %d, W = %.4f, p = %.4g%s\n", l, length(x), s$statistic, s$p.value, if (s$p.value < 0.05) "  (not normal at 0.05)" else "")) } }` },
    { slots: { y: "col", g: "col" }, pyImports: SC, pyPkgs: SCP }),
  P("bootstrap", "Describing", ["bootstrap (95% )?confidence interval (for|of) the {stat} of {y}", "bootstrap (the )?{stat} of {y}"], "Bootstrap confidence interval for the median of a",
    { py: R`x = {df}[{y}].dropna().values
rng = np.random.default_rng(1)
boots = np.array([np.{stat:txt}(rng.choice(x, len(x), replace=True)) for _ in range(5000)])
print(f"{stat:txt} = {np.{stat:txt}(x):.4f}, bootstrap 95% CI {np.percentile(boots, 2.5):.4f} to {np.percentile(boots, 97.5):.4f} (5000 resamples; the last digits vary with the random numbers)")`,
      r: R`x <- na.omit({df}[[{y}]]); set.seed(1); boots <- replicate(5000, {stat:txt}(sample(x, replace = TRUE)))
cat(sprintf("{stat:txt} = %.4f, bootstrap 95%% CI %.4f to %.4f (5000 resamples; the last digits vary with the random numbers)\n", {stat:txt}(x), quantile(boots, 0.025), quantile(boots, 0.975)))` },
    { slots: { stat: "var", y: "col" } }),
  P("moving_avg", "Preparing data", ["{k}(-| )(point|row|value|day) moving average of {y}", "moving average of {y} over {k} (points|rows|values|days)", "rolling mean of {y} over {k} (points|rows|values|days)"], "5-point moving average of a",
    { py: R`{df}["{y:txt}_ma{k}"] = {df}[{y}].rolling({k}).mean()
print({df}[[{y}, "{y:txt}_ma{k}"]].head({k} + 3).to_string())`,
      r: R`{df}[["{y:txt}_ma{k}"]] <- as.numeric(stats::filter({df}[[{y}]], rep(1 / {k}, {k}), sides = 1))
print(head({df}[c({y}, "{y:txt}_ma{k}")], {k} + 3))`,
      cpp: R`{ auto x = {df}.num({y}); {df}.cols.push_back("{y:txt}_ma{k}");
  for (size_t i = 0; i < x.size(); ++i) { std::ostringstream o; if (i + 1 >= {k}) { double s = 0; bool ok = true; for (size_t j = i + 1 - {k}; j <= i; ++j) { if (std::isnan(x[j])) ok = false; s += x[j]; } if (ok) o << std::setprecision(8) << s / {k}; } {df}.rows[i].push_back(o.str()); }
  std::cout << "added {y:txt}_ma{k}\n"; }` },
    { cppNeeds: ["table"], slots: { k: "int", y: "col" } }),
  P("cumsum_col", "Preparing data", ["cumulative (sum|total) of {y}", "running (sum|total) of {y}"], "Cumulative sum of reads",
    { py: R`{df}["{y:txt}_cumsum"] = {df}[{y}].cumsum()
print({df}[[{y}, "{y:txt}_cumsum"]].tail().to_string())`,
      r: R`{df}[["{y:txt}_cumsum"]] <- cumsum(ifelse(is.na({df}[[{y}]]), 0, {df}[[{y}]])); print(tail({df}[c({y}, "{y:txt}_cumsum")]))`,
      cpp: R`{ auto x = {df}.num({y}); double run = 0; {df}.cols.push_back("{y:txt}_cumsum");
  for (size_t i = 0; i < x.size(); ++i) { if (!std::isnan(x[i])) run += x[i]; std::ostringstream o; o << std::setprecision(10) << run; {df}.rows[i].push_back(o.str()); }
  std::cout << "added {y:txt}_cumsum; last value " << run << "\n"; }` },
    { cppNeeds: ["table"], slots: { y: "col" } }),
  P("minmax", "Preparing data", ["(rescale|normali(s|z)e|scale) {y} to (0|zero)( to |-| and )(1|one)", "min(-| )max (scale|normali(s|z)e) {y}"], "Rescale a to 0 to 1",
    { py: R`x = {df}[{y}]
{df}["{y:txt}_01"] = (x - x.min()) / (x.max() - x.min())
print({df}["{y:txt}_01"].describe().round(4).to_string())`,
      r: R`x <- {df}[[{y}]]; {df}[["{y:txt}_01"]] <- (x - min(x, na.rm = TRUE)) / (max(x, na.rm = TRUE) - min(x, na.rm = TRUE)); print(summary({df}[["{y:txt}_01"]]))`,
      cpp: R`{ auto x = {df}.num({y}); double lo = INFINITY, hi = -INFINITY; for (double v : x) if (!std::isnan(v)) { lo = std::min(lo, v); hi = std::max(hi, v); }
  {df}.cols.push_back("{y:txt}_01"); for (size_t i = 0; i < x.size(); ++i) { std::ostringstream o; if (!std::isnan(x[i])) o << std::setprecision(8) << (x[i] - lo) / (hi - lo); {df}.rows[i].push_back(o.str()); }
  std::cout << "added {y:txt}_01 (0 = " << lo << ", 1 = " << hi << ")\n"; }` },
    { cppNeeds: ["table"], slots: { y: "col" } }),
  P("icc", "Agreement", ["(intraclass correlation|icc) (of|for|between) {cols}"], "Intraclass correlation of q1, q2 and q3",
    { py: R`d = {df}[{cols}].dropna().values.astype(float)
n, k = d.shape
grand = d.mean()
ss_rows = k * ((d.mean(axis=1) - grand) ** 2).sum()
ss_cols = n * ((d.mean(axis=0) - grand) ** 2).sum()
ss_err = ((d - grand) ** 2).sum() - ss_rows - ss_cols
msr, msc, mse = ss_rows / (n - 1), ss_cols / (k - 1), ss_err / ((n - 1) * (k - 1))
msw = (ss_cols + ss_err) / (n * (k - 1))
print(f"subjects {n}, raters {k}")
print(f"ICC(1,1) one-way random, single rater     = {(msr - msw) / (msr + (k - 1) * msw):.4f}")
print(f"ICC(2,1) two-way random, absolute agreement = {(msr - mse) / (msr + (k - 1) * mse + k * (msc - mse) / n):.4f}")
print(f"ICC(3,1) two-way mixed, consistency       = {(msr - mse) / (msr + (k - 1) * mse):.4f}")`,
      r: R`d <- as.matrix(na.omit({df}[{cols}])); n <- nrow(d); k <- ncol(d); grand <- mean(d)
ss_rows <- k * sum((rowMeans(d) - grand)^2); ss_cols <- n * sum((colMeans(d) - grand)^2); ss_err <- sum((d - grand)^2) - ss_rows - ss_cols
msr <- ss_rows / (n - 1); msc <- ss_cols / (k - 1); mse <- ss_err / ((n - 1) * (k - 1)); msw <- (ss_cols + ss_err) / (n * (k - 1))
cat(sprintf("subjects %d, raters %d\n", n, k))
cat(sprintf("ICC(1,1) one-way random, single rater     = %.4f\n", (msr - msw) / (msr + (k - 1) * msw)))
cat(sprintf("ICC(2,1) two-way random, absolute agreement = %.4f\n", (msr - mse) / (msr + (k - 1) * mse + k * (msc - mse) / n)))
cat(sprintf("ICC(3,1) two-way mixed, consistency       = %.4f\n", (msr - mse) / (msr + (k - 1) * mse)))`,
      cpp: R`{ std::vector<std::vector<double>> cols; for (auto& c : std::vector<std::string>{cols}) cols.push_back({df}.num(c));
  std::vector<std::vector<double>> d; for (size_t i = 0; i < cols[0].size(); ++i) { std::vector<double> r; bool ok = true; for (auto& c : cols) { if (std::isnan(c[i])) ok = false; r.push_back(c[i]); } if (ok) d.push_back(r); }
  double n = d.size(), k = cols.size(), grand = 0; for (auto& r : d) for (double x : r) grand += x; grand /= n * k;
  double ssr = 0, ssc = 0, sst = 0; for (auto& r : d) { double m = 0; for (double x : r) { m += x; sst += (x - grand) * (x - grand); } m /= k; ssr += k * (m - grand) * (m - grand); }
  for (size_t j = 0; j < k; ++j) { double m = 0; for (auto& r : d) m += r[j]; m /= n; ssc += n * (m - grand) * (m - grand); }
  double sse = sst - ssr - ssc, msr = ssr / (n - 1), msc = ssc / (k - 1), mse = sse / ((n - 1) * (k - 1)), msw = (ssc + sse) / (n * (k - 1));
  std::cout << "subjects " << n << ", raters " << k << "\n" << std::fixed << std::setprecision(4)
            << "ICC(1,1) one-way random, single rater     = " << (msr - msw) / (msr + (k - 1) * msw) << "\n"
            << "ICC(2,1) two-way random, absolute agreement = " << (msr - mse) / (msr + (k - 1) * mse + k * (msc - mse) / n) << "\n"
            << "ICC(3,1) two-way mixed, consistency       = " << (msr - mse) / (msr + (k - 1) * mse) << std::defaultfloat << "\n"; }` },
    { cppNeeds: ["table"], slots: { cols: "cols" } }),
  P("fleiss", "Agreement", ["fleiss('s|'|s)? kappa (of|for|between) {cols}"], "Fleiss' kappa of q1, q2 and q3",
    { py: R`d = {df}[{cols}].dropna().astype(str)
cats = sorted(set(d.values.ravel()))
counts = np.array([[(row == c).sum() for c in cats] for row in d.values])
n, m = counts.shape[0], len({cols})
p_j = counts.sum(axis=0) / (n * m)
P_i = ((counts ** 2).sum(axis=1) - m) / (m * (m - 1))
pbar, pe = P_i.mean(), (p_j ** 2).sum()
print(f"subjects {n}, raters {m}, categories {len(cats)}")
print(f"Fleiss' kappa = {(pbar - pe) / (1 - pe):.4f}")`,
      r: R`d <- na.omit({df}[{cols}]); v <- as.matrix(sapply(d, as.character)); cats <- sort(unique(as.vector(v)))
counts <- t(apply(v, 1, function(r) sapply(cats, function(c) sum(r == c)))); n <- nrow(counts); m <- length({cols})
p_j <- colSums(counts) / (n * m); P_i <- (rowSums(counts^2) - m) / (m * (m - 1)); pbar <- mean(P_i); pe <- sum(p_j^2)
cat(sprintf("subjects %d, raters %d, categories %d\nFleiss' kappa = %.4f\n", n, m, length(cats), (pbar - pe) / (1 - pe)))`,
      cpp: R`{ std::vector<std::vector<std::string>> cols; for (auto& c : std::vector<std::string>{cols}) cols.push_back({df}.str(c));
  std::vector<std::string> cats; std::vector<std::vector<std::string>> rows;
  for (size_t i = 0; i < cols[0].size(); ++i) { std::vector<std::string> r; bool ok = true; for (auto& c : cols) { if (c[i].empty() || c[i] == "NA") ok = false; r.push_back(c[i]); } if (ok) { rows.push_back(r); for (auto& x : r) cats.push_back(x); } }
  std::sort(cats.begin(), cats.end()); cats.erase(std::unique(cats.begin(), cats.end()), cats.end());
  double n = rows.size(), m = cols.size(), pbar = 0; std::vector<double> pj(cats.size(), 0);
  for (auto& r : rows) { double sq = 0; for (size_t c = 0; c < cats.size(); ++c) { double k = (double)std::count(r.begin(), r.end(), cats[c]); pj[c] += k; sq += k * k; } pbar += (sq - m) / (m * (m - 1)); }
  pbar /= n; double pe = 0; for (double& p : pj) { p /= n * m; pe += p * p; }
  std::cout << "subjects " << n << ", raters " << m << ", categories " << cats.size() << "\nFleiss' kappa = " << std::fixed << std::setprecision(4) << (pbar - pe) / (1 - pe) << std::defaultfloat << "\n"; }` },
    { cppNeeds: ["table"], slots: { cols: "cols" } }),
  P("cramers_v", "Describing", ["cram(e|é)r('s)? v (of|for|between) {a} and {b}", "(strength of )?association between {a} and {b}"], "Cramér's V of tissue and batch",
    { py: R`from scipy import stats
table = pd.crosstab({df}[{a}], {df}[{b}])
chi2, p, dof, _ = stats.chi2_contingency(table, correction=False)
v = np.sqrt(chi2 / (table.values.sum() * (min(table.shape) - 1)))
print(table.to_string())
print(f"chi-square = {chi2:.4f}, df = {dof}, p = {p:.4g}, Cramér's V = {v:.4f}")`,
      r: R`tab <- table({df}[[{a}]], {df}[[{b}]]); print(tab); ct <- suppressWarnings(chisq.test(tab, correct = FALSE))
v <- sqrt(unname(ct$statistic) / (sum(tab) * (min(dim(tab)) - 1)))
cat(sprintf("chi-square = %.4f, df = %d, p = %.4g, Cramér's V = %.4f\n", ct$statistic, ct$parameter, ct$p.value, v))`,
      cpp: R`{ auto a = {df}.str({a}), b = {df}.str({b}); std::map<std::string, std::map<std::string, double>> t; std::map<std::string, double> ra, cb; double n = 0;
  for (size_t i = 0; i < a.size(); ++i) { if (a[i].empty() || b[i].empty()) continue; t[a[i]][b[i]] += 1; ra[a[i]] += 1; cb[b[i]] += 1; n += 1; }
  double chi2 = 0; for (auto& [x, rx] : ra) for (auto& [y, cy] : cb) { double e = rx * cy / n, o = t[x][y]; chi2 += (o - e) * (o - e) / e; }
  double df = (ra.size() - 1) * (cb.size() - 1), v = std::sqrt(chi2 / (n * (std::min(ra.size(), cb.size()) - 1)));
  std::cout << std::fixed << std::setprecision(4) << "chi-square = " << chi2 << ", df = " << std::setprecision(0) << df << std::setprecision(4) << std::defaultfloat << ", p = " << chisq_p_upper(chi2, df) << std::fixed << std::setprecision(4) << ", Cramer's V = " << v << std::defaultfloat << "\n"; }` },
    { cppNeeds: ["tests"], cppHelpers: ["mapinc"], slots: { a: "col", b: "col" }, pyPkgs: ["scipy"] }),
  P("eta_sq", "Comparing groups", ["eta(-| )squared (of|for) {y} by {g}", "effect size (of|for) {y} by {g}"], "Eta squared of yield by fertilizer",
    { py: R`d = {df}[[{y}, {g}]].dropna()
grand = d[{y}].mean()
ss_between = d.groupby({g})[{y}].apply(lambda x: len(x) * (x.mean() - grand) ** 2).sum()
ss_total = ((d[{y}] - grand) ** 2).sum()
k, n = d[{g}].nunique(), len(d)
ss_within = ss_total - ss_between
omega = (ss_between - (k - 1) * ss_within / (n - k)) / (ss_total + ss_within / (n - k))
print(f"eta squared = {ss_between / ss_total:.4f}, omega squared = {omega:.4f}")`,
      r: R`d <- {df}[complete.cases({df}[c({y}, {g})]), ]; x <- d[[{y}]]; g <- factor(d[[{g}]]); grand <- mean(x)
ssb <- sum(tapply(x, g, function(v) length(v) * (mean(v) - grand)^2)); sst <- sum((x - grand)^2); k <- nlevels(g); n <- length(x); ssw <- sst - ssb
cat(sprintf("eta squared = %.4f, omega squared = %.4f\n", ssb / sst, (ssb - (k - 1) * ssw / (n - k)) / (sst + ssw / (n - k))))`,
      cpp: R`{ auto g = groups_of({df}, {y}, {g}); double grand = 0, n = 0, ssb = 0, sst = 0;
  for (auto& [name, v] : g) for (double x : v) { grand += x; n += 1; } grand /= n;
  for (auto& [name, v] : g) { double m = 0; for (double x : v) m += x; m /= v.size(); ssb += v.size() * (m - grand) * (m - grand); for (double x : v) sst += (x - grand) * (x - grand); }
  double k = g.size(), ssw = sst - ssb;
  std::cout << std::fixed << std::setprecision(4) << "eta squared = " << ssb / sst << ", omega squared = " << (ssb - (k - 1) * ssw / (n - k)) / (sst + ssw / (n - k)) << std::defaultfloat << "\n"; }`,
      ps: R`$grp = [ordered]@{}; foreach ($row in {df}) { $v = ConvertTo-Number $row.({y}); $k = [string]$row.({g}); if ($null -eq $v -or $k -eq '') { continue }; if (-not $grp.Contains($k)) { $grp[$k] = [System.Collections.Generic.List[double]]::new() }; $grp[$k].Add($v) }
function Get-Mean($v) { ($v | Measure-Object -Average).Average }
function Get-Var($v) { $mu = Get-Mean $v; (($v | ForEach-Object { ($_ - $mu) * ($_ - $mu) } | Measure-Object -Sum).Sum) / ($v.Count - 1) }
$all = @($grp.Values | ForEach-Object { $_ }); $grand = Get-Mean $all; $ssb = 0; $sst = 0
foreach ($k in $grp.Keys) { $mu = Get-Mean $grp[$k]; $ssb += $grp[$k].Count * ($mu - $grand) * ($mu - $grand) }; foreach ($x in $all) { $sst += ($x - $grand) * ($x - $grand) }
$kk = $grp.Count; $nn = $all.Count; $ssw = $sst - $ssb
Write-Output ("eta squared = {0:F4}, omega squared = {1:F4}" -f ($ssb / $sst), (($ssb - ($kk - 1) * $ssw / ($nn - $kk)) / ($sst + $ssw / ($nn - $kk))))` },
    { psHelpers: ["num", "pdist"], cppNeeds: ["tests"], slots: { y: "col", g: "col" } }),
  P("reg_diag", "Models", ["(regression )?diagnostic plots (of|for) {y} on {xs}", "residual plots (of|for) {y} on {xs}", "check the regression of {y} on {xs}"], "Diagnostic plots of a on b and c",
    { py: R`import statsmodels.api as sm
from scipy import stats
import matplotlib.pyplot as plt
d = {df}[[{y}] + {xs}].dropna()
model = sm.OLS(d[{y}], sm.add_constant(d[{xs}])).fit()
fitted, resid = model.fittedvalues, model.resid
std = model.get_influence().resid_studentized_internal
fig, ax = plt.subplots(2, 2, figsize=(9, 7))
ax[0, 0].scatter(fitted, resid, s=10); ax[0, 0].axhline(0, color="grey"); ax[0, 0].set(title="Residuals vs fitted", xlabel="fitted", ylabel="residual")
stats.probplot(std, plot=ax[0, 1]); ax[0, 1].set_title("Normal Q-Q")
ax[1, 0].scatter(fitted, np.sqrt(np.abs(std)), s=10); ax[1, 0].set(title="Scale-location", xlabel="fitted", ylabel="sqrt(|standardized residual|)")
ax[1, 1].scatter(model.get_influence().hat_matrix_diag, std, s=10); ax[1, 1].set(title="Residuals vs leverage", xlabel="leverage", ylabel="standardized residual")
plt.tight_layout(); plt.savefig("regression_diagnostics.png", dpi=150); plt.close()
print(f"R-squared {model.rsquared:.4f}; Shapiro-Wilk on residuals p = {stats.shapiro(resid)[1]:.4g}")
print("Saved plot to regression_diagnostics.png")`,
      r: R`d <- na.omit({df}[c({y}, {xs})]); m <- lm(reformulate(sprintf("\x60%s\x60", {xs}), sprintf("\x60%s\x60", {y})), data = d)
png("regression_diagnostics.png", width = 1350, height = 1050, res = 150); par(mfrow = c(2, 2)); plot(m); invisible(dev.off())
cat(sprintf("R-squared %.4f; Shapiro-Wilk on residuals p = %.4g\n", summary(m)$r.squared, shapiro.test(residuals(m))$p.value))
cat("Saved plot to regression_diagnostics.png\n")` },
    { slots: { y: "col", xs: "cols" }, pyPkgs: ["statsmodels", "scipy", "matplotlib"] }),
  P("surv_at", "Survival", ["survival (probability )?at {at} (for|of) {t} (with|and) (event|status) {e}( by {g})?", "(probability of )?surviving (past|to|beyond) {at} (for|of) {t} (with|and) (event|status) {e}( by {g})?"], "Survival at 12 for time with event status by group",
    {},
    { slots: { at: "num", t: "col", e: "col", g: "col" }, optional: ["g"], pyPkgs: ["lifelines"], rPkgs: ["survival"],
      fn: {
        python: (sl) => R`from lifelines import KaplanMeierFitter
d = {df}.dropna(subset=[{t}, {e}])
groups = ` + (sl.g ? R`d.groupby({g})` : R`[("all", d)]`) + R`
for name, part in groups:
    km = KaplanMeierFitter().fit(part[{t}], part[{e}])
    s = float(km.survival_function_at_times({at}).iloc[0])
    lo, hi = km.confidence_interval_.loc[km.confidence_interval_.index <= {at}].iloc[-1]
    print(f"{name}: n = {len(part)}, survival at {at} = {s:.4f} (95% CI {lo:.4f} to {hi:.4f}), median = {km.median_survival_time_}")`,
        r: (sl) => R`suppressMessages(library(survival))
d <- {df}[complete.cases({df}[c({t}, {e})]), ]
fit <- ` + (sl.g ? R`survfit(Surv(d[[{t}]], d[[{e}]]) ~ d[[{g}]], conf.type = "log-log")` : R`survfit(Surv(d[[{t}]], d[[{e}]]) ~ 1, conf.type = "log-log")`) + R`
s <- summary(fit, times = {at}, extend = TRUE)
out <- data.frame(group = if (is.null(s$strata)) "all" else sub("^.*=", "", as.character(s$strata)), survival = round(s$surv, 4), lower = round(s$lower, 4), upper = round(s$upper, 4))
print(out, row.names = FALSE)` } }),
  P("meta", "Models", ["meta(-| )analysis of {es} with (standard errors?|se) {se}( (labelled|labeled|named) by {lab})?", "(pool|combine) {es} with (standard errors?|se) {se}( (labelled|labeled|named) by {lab})?"], "Meta-analysis of logor with standard errors se labelled by study",
    { py: R`import matplotlib.pyplot as plt
d = {df}.dropna(subset=[{es}, {se}])
y, s = d[{es}].astype(float).values, d[{se}].astype(float).values
w = 1 / s ** 2
fixed = (w * y).sum() / w.sum(); se_fixed = (1 / w.sum()) ** 0.5
Q = (w * (y - fixed) ** 2).sum(); k = len(y)
tau2 = max(0.0, (Q - (k - 1)) / (w.sum() - (w ** 2).sum() / w.sum()))
wr = 1 / (s ** 2 + tau2)
random_ = (wr * y).sum() / wr.sum(); se_random = (1 / wr.sum()) ** 0.5
I2 = max(0.0, (Q - (k - 1)) / Q) * 100 if Q > 0 else 0.0
from scipy import stats
print(f"{k} studies; heterogeneity Q = {Q:.4f} (df {k - 1}, p = {stats.chi2.sf(Q, k - 1):.4g}), I^2 = {I2:.1f}%, tau^2 = {tau2:.4f}")
for name, est, err in (("fixed effect (inverse variance)", fixed, se_fixed), ("random effects (DerSimonian-Laird)", random_, se_random)):
    print(f"{name:<36} {est:.4f}  (95% CI {est - 1.96 * err:.4f} to {est + 1.96 * err:.4f}, p = {2 * stats.norm.sf(abs(est / err)):.4g})")
labels = "{lab:txt}"
names = list(d[labels].astype(str)) if labels else [f"study {i + 1}" for i in range(k)]
plt.figure(figsize=(6.5, 0.35 * k + 1.5))
ypos = np.arange(k, 0, -1)
plt.errorbar(y, ypos, xerr=1.96 * s, fmt="s", color="black", capsize=2)
plt.errorbar([random_], [0], xerr=[1.96 * se_random], fmt="D", color="firebrick", capsize=3)
plt.axvline(0, color="grey", linestyle="--"); plt.yticks(list(ypos) + [0], names + ["random effects"])
plt.xlabel("{es:txt}"); plt.tight_layout(); plt.savefig("forest_plot.png", dpi=150); plt.close()
print("Saved plot to forest_plot.png")`,
      r: R`d <- {df}[complete.cases({df}[c({es}, {se})]), ]; y <- as.numeric(d[[{es}]]); s <- as.numeric(d[[{se}]]); w <- 1 / s^2; k <- length(y)
fixed <- sum(w * y) / sum(w); se_fixed <- sqrt(1 / sum(w)); Q <- sum(w * (y - fixed)^2)
tau2 <- max(0, (Q - (k - 1)) / (sum(w) - sum(w^2) / sum(w))); wr <- 1 / (s^2 + tau2); rnd <- sum(wr * y) / sum(wr); se_rnd <- sqrt(1 / sum(wr))
I2 <- if (Q > 0) max(0, (Q - (k - 1)) / Q) * 100 else 0
cat(sprintf("%d studies; heterogeneity Q = %.4f (df %d, p = %.4g), I^2 = %.1f%%, tau^2 = %.4f\n", k, Q, k - 1, pchisq(Q, k - 1, lower.tail = FALSE), I2, tau2))
for (r in list(list("fixed effect (inverse variance)", fixed, se_fixed), list("random effects (DerSimonian-Laird)", rnd, se_rnd)))
  cat(sprintf("%-36s %.4f  (95%% CI %.4f to %.4f, p = %.4g)\n", r[[1]], r[[2]], r[[2]] - 1.96 * r[[3]], r[[2]] + 1.96 * r[[3]], 2 * pnorm(-abs(r[[2]] / r[[3]]))))
labels <- "{lab:txt}"; names <- if (nzchar(labels)) as.character(d[[labels]]) else paste("study", seq_len(k))
png("forest_plot.png", width = 975, height = 150 * (0.35 * k + 1.5), res = 150); par(mar = c(4, 10, 1, 1))
yp <- k:1; plot(y, yp, xlim = range(c(y - 1.96 * s, y + 1.96 * s)), ylim = c(-0.5, k + 0.5), pch = 15, yaxt = "n", ylab = "", xlab = "{es:txt}")
arrows(y - 1.96 * s, yp, y + 1.96 * s, yp, angle = 90, code = 3, length = 0.03); points(rnd, 0, pch = 18, col = "firebrick", cex = 1.6)
arrows(rnd - 1.96 * se_rnd, 0, rnd + 1.96 * se_rnd, 0, angle = 90, code = 3, length = 0.03, col = "firebrick"); abline(v = 0, lty = 2, col = "grey")
axis(2, at = c(yp, 0), labels = c(names, "random effects"), las = 1, cex.axis = 0.7); invisible(dev.off()); cat("Saved plot to forest_plot.png\n")`,
      cpp: R`{ auto yv = {df}.num({es}), sv = {df}.num({se}); std::vector<double> y, s; for (size_t i = 0; i < yv.size(); ++i) if (!std::isnan(yv[i]) && !std::isnan(sv[i])) { y.push_back(yv[i]); s.push_back(sv[i]); }
  double k = y.size(), sw = 0, swy = 0, sw2 = 0; for (size_t i = 0; i < y.size(); ++i) { double w = 1 / (s[i] * s[i]); sw += w; swy += w * y[i]; sw2 += w * w; }
  double fixed = swy / sw, se_fixed = std::sqrt(1 / sw), Q = 0; for (size_t i = 0; i < y.size(); ++i) Q += (y[i] - fixed) * (y[i] - fixed) / (s[i] * s[i]);
  double tau2 = std::max(0.0, (Q - (k - 1)) / (sw - sw2 / sw)), swr = 0, swry = 0; for (size_t i = 0; i < y.size(); ++i) { double w = 1 / (s[i] * s[i] + tau2); swr += w; swry += w * y[i]; }
  double rnd = swry / swr, se_rnd = std::sqrt(1 / swr), I2 = Q > 0 ? std::max(0.0, (Q - (k - 1)) / Q) * 100 : 0;
  std::cout << k << " studies; heterogeneity Q = " << std::fixed << std::setprecision(4) << Q << " (df " << (int)(k - 1) << ", p = " << std::defaultfloat << chisq_p_upper(Q, k - 1) << std::fixed << std::setprecision(1) << "), I^2 = " << I2 << "%, tau^2 = " << std::setprecision(4) << tau2 << "\n";
  auto show = [&](const char* name, double est, double err) { std::cout << std::left << std::setw(36) << name << std::right << " " << est << "  (95% CI " << est - 1.96 * err << " to " << est + 1.96 * err << ", p = " << std::defaultfloat << 2 * (1 - norm_cdf(std::fabs(est / err))) << std::fixed << ")\n"; };
  show("fixed effect (inverse variance)", fixed, se_fixed); show("random effects (DerSimonian-Laird)", rnd, se_rnd); std::cout << std::defaultfloat << "(C++ prints the numbers; switch to Python or R for the forest plot)\n"; }` },
    { cppNeeds: ["tests"], slots: { es: "col", se: "col", lab: "col" }, optional: ["lab"], pyPkgs: ["scipy", "matplotlib"] }),
  P("trend", "Describing", ["(mann(-| )kendall )?trend test (of|for) {y} (over|by|against|across) {x}", "is there a trend in {y} (over|by|across) {x}", "sen('s)? slope (of|for) {y} (over|by|against) {x}"], "Trend test of yield over age",
    { py: R`from scipy import stats
d = {df}[[{x}, {y}]].dropna().sort_values({x})
tau = stats.kendalltau(d[{x}], d[{y}], method="asymptotic")
xv, yv = d[{x}].astype(float).values, d[{y}].astype(float).values
slopes = [(yv[j] - yv[i]) / (xv[j] - xv[i]) for i in range(len(xv)) for j in range(i + 1, len(xv)) if xv[j] != xv[i]]
print(f"Kendall tau = {tau.statistic:.4f}, p = {tau.pvalue:.4g} (n = {len(d)}); Sen's slope = {np.median(slopes):.5g} per unit of {x:txt}")`,
      r: R`d <- {df}[complete.cases({df}[c({x}, {y})]), ]; d <- d[order(d[[{x}]]), ]; xv <- as.numeric(d[[{x}]]); yv <- as.numeric(d[[{y}]])
kt <- suppressWarnings(cor.test(xv, yv, method = "kendall", exact = FALSE, continuity = FALSE))
ij <- which(upper.tri(matrix(0, length(xv), length(xv))), arr.ind = TRUE); dx <- xv[ij[, 2]] - xv[ij[, 1]]; sl <- (yv[ij[, 2]] - yv[ij[, 1]])[dx != 0] / dx[dx != 0]
cat(sprintf("Kendall tau = %.4f, p = %.4g (n = %d); Sen's slope = %.5g per unit of {x:txt}\n", kt$estimate, kt$p.value, nrow(d), median(sl)))` },
    { slots: { y: "col", x: "col" }, pyPkgs: ["scipy"] }),
];
