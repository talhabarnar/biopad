// Analysing lab measurements in a table: qPCR (delta-delta Ct, efficiency) and dose-response curves (4-parameter logistic, IC50/EC50).
import { Entry, helper } from "./core";

const R = String.raw;
const L = (id: string, patterns: string[], example: string, code: Pick<Entry, "py" | "r"> & Partial<Pick<Entry, "cpp" | "ps">>, more: Partial<Entry> = {}): Entry => ({
  id, group: "Lab data analysis", patterns, example, out: "none", needsTable: true,
  why: "This analysis is available in Python and R. Switch the language in the panel.",
  pyImports: ["import pandas as pd", "import numpy as np"], pyPkgs: ["pandas", "numpy"], ...code, ...more,
});

helper("cpp", "curve_fit", R`// Levenberg-Marquardt least squares for a small model y = f(x, p); returns the parameters and their standard errors
static std::pair<std::vector<double>, std::vector<double>> curve_fit(const std::function<double(double, const std::vector<double>&)>& f, const std::vector<double>& x, const std::vector<double>& y, std::vector<double> p) {
    size_t n = x.size(), k = p.size(); double lambda = 1e-3;
    auto sse = [&](const std::vector<double>& q) { double s = 0; for (size_t i = 0; i < n; ++i) { double r = y[i] - f(x[i], q); s += r * r; } return s; };
    auto normal = [&](const std::vector<double>& q, std::vector<std::vector<double>>& A, std::vector<double>& g) {
        A.assign(k, std::vector<double>(k, 0)); g.assign(k, 0);
        for (size_t i = 0; i < n; ++i) { std::vector<double> J(k); double r = y[i] - f(x[i], q);
            for (size_t j = 0; j < k; ++j) { std::vector<double> h = q; double d = 1e-6 * std::max(1.0, std::fabs(q[j])); h[j] += d; J[j] = (f(x[i], h) - f(x[i], q)) / d; }
            for (size_t a = 0; a < k; ++a) { g[a] += J[a] * r; for (size_t b = 0; b < k; ++b) A[a][b] += J[a] * J[b]; } } };
    auto solve = [&](std::vector<std::vector<double>> A, std::vector<double> b) {   // Gauss-Jordan; also used for the inverse
        size_t m = b.size(); for (size_t c = 0; c < m; ++c) { size_t piv = c; for (size_t r = c + 1; r < m; ++r) if (std::fabs(A[r][c]) > std::fabs(A[piv][c])) piv = r;
            std::swap(A[c], A[piv]); std::swap(b[c], b[piv]); for (size_t r = 0; r < m; ++r) if (r != c) { double t = A[r][c] / A[c][c]; for (size_t j = c; j < m; ++j) A[r][j] -= t * A[c][j]; b[r] -= t * b[c]; } }
        for (size_t c = 0; c < m; ++c) b[c] /= A[c][c]; return b; };
    double cur = sse(p);
    for (int it = 0; it < 500; ++it) {
        std::vector<std::vector<double>> A; std::vector<double> g; normal(p, A, g);
        for (size_t j = 0; j < k; ++j) A[j][j] *= 1 + lambda;
        std::vector<double> step = solve(A, g), q = p; for (size_t j = 0; j < k; ++j) q[j] += step[j];
        double next = sse(q);
        if (next < cur) { double gain = cur - next; p = q; cur = next; lambda /= 10; if (gain < 1e-12 * (1 + cur)) break; } else lambda *= 10;
        if (lambda > 1e12) break;
    }
    std::vector<std::vector<double>> A; std::vector<double> g; normal(p, A, g);
    double s2 = cur / (n - k); std::vector<double> se(k);
    for (size_t j = 0; j < k; ++j) { std::vector<double> e(k, 0); e[j] = 1; se[j] = std::sqrt(s2 * solve(A, e)[j]); }
    return {p, se};
}`);

helper("cpp", "fninc", "#include <functional>");
export const LABDATA: Entry[] = [
  L("ddct", ["(delta(-| )delta ct|ddct|δδct|2\\^-ddct|relative expression) (of|for) {t} (normali(s|z)ed to|against|relative to|with reference) {r} by {g} (with|using) {c} as (the )?(control|reference|calibrator)( group)?"],
    "Delta delta Ct of target_ct normalized to gapdh_ct by group with control as the control",
    { py: R`d = {df}[[{g}, {t}, {r}]].dropna().copy()
d["dCt"] = d[{t}] - d[{r}]
control = d.loc[d[{g}].astype(str) == "{c:txt}", "dCt"].mean()
d["ddCt"] = d["dCt"] - control
d["fold_change"] = 2 ** (-d["ddCt"])
summary = d.groupby({g}).agg(n=("dCt", "size"), mean_dCt=("dCt", "mean"), sd_dCt=("dCt", "std"), mean_ddCt=("ddCt", "mean"), fold_change=("ddCt", lambda x: 2 ** (-x.mean())))
summary["fold_low"] = 2 ** (-(summary["mean_ddCt"] + summary["sd_dCt"]))
summary["fold_high"] = 2 ** (-(summary["mean_ddCt"] - summary["sd_dCt"]))
print(summary.round(4).to_string())
print("fold change = 2^-ddCt against the mean dCt of {c:txt}; low/high use the dCt standard deviation")`,
      r: R`d <- {df}[complete.cases({df}[c({g}, {t}, {r})]), ]; d$dCt <- d[[{t}]] - d[[{r}]]
control <- mean(d$dCt[as.character(d[[{g}]]) == "{c:txt}"]); d$ddCt <- d$dCt - control; d$fold_change <- 2^(-d$ddCt)
g <- factor(d[[{g}]]); s <- data.frame(n = tapply(d$dCt, g, length), mean_dCt = tapply(d$dCt, g, mean), sd_dCt = tapply(d$dCt, g, sd), mean_ddCt = tapply(d$ddCt, g, mean))
s$fold_change <- 2^(-s$mean_ddCt); s$fold_low <- 2^(-(s$mean_ddCt + s$sd_dCt)); s$fold_high <- 2^(-(s$mean_ddCt - s$sd_dCt))
print(round(s, 4)); cat("fold change = 2^-ddCt against the mean dCt of {c:txt}; low/high use the dCt standard deviation\n")`,
      cpp: R`{ auto g = {df}.str({g}); auto t = {df}.num({t}), r = {df}.num({r}); std::map<std::string, std::vector<double>> dct;
  for (size_t i = 0; i < g.size(); ++i) if (!std::isnan(t[i]) && !std::isnan(r[i])) dct[g[i]].push_back(t[i] - r[i]);
  double control = v_mean(dct["{c:txt}"]);
  std::cout << std::left << std::setw(14) << "group" << std::right << std::setw(4) << "n" << std::setw(10) << "mean_dCt" << std::setw(9) << "sd_dCt" << std::setw(11) << "mean_ddCt" << std::setw(12) << "fold_change" << std::setw(10) << "fold_low" << std::setw(10) << "fold_high" << "\n" << std::fixed << std::setprecision(4);
  for (auto& [name, v] : dct) { double m = v_mean(v), sd = v.size() > 1 ? v_sd(v) : 0, dd = m - control;
    std::cout << std::left << std::setw(14) << name << std::right << std::setw(4) << v.size() << std::setw(10) << m << std::setw(9) << sd << std::setw(11) << dd << std::setw(12) << std::pow(2, -dd) << std::setw(10) << std::pow(2, -(dd + sd)) << std::setw(10) << std::pow(2, -(dd - sd)) << "\n"; }
  std::cout << std::defaultfloat << "fold change = 2^-ddCt against the mean dCt of {c:txt}\n"; }`,
      ps: R`$groups = @{}
foreach ($row in {df}) { $tv = ConvertTo-Number $row.({t}); $rv = ConvertTo-Number $row.({r}); if ($null -eq $tv -or $null -eq $rv) { continue }; $k = [string]$row.({g}); if (-not $groups.ContainsKey($k)) { $groups[$k] = [System.Collections.Generic.List[double]]::new() }; $groups[$k].Add($tv - $rv) }
$control = ($groups['{c:txt}'] | Measure-Object -Average).Average
Write-Output ("{0,-14}{1,4}{2,10}{3,9}{4,11}{5,12}" -f 'group', 'n', 'mean_dCt', 'sd_dCt', 'mean_ddCt', 'fold_change')
foreach ($k in ($groups.Keys | Sort-Object)) { $v = $groups[$k]; $m = ($v | Measure-Object -Average).Average
    $sd = if ($v.Count -gt 1) { [math]::Sqrt((($v | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($v.Count - 1)) } else { 0 }
    Write-Output ("{0,-14}{1,4}{2,10:N4}{3,9:N4}{4,11:N4}{5,12:N4}" -f $k, $v.Count, $m, $sd, ($m - $control), [math]::Pow(2, -($m - $control))) }
Write-Output 'fold change = 2^-ddCt against the mean dCt of {c:txt}' ` },
    { psHelpers: ["num"], cppNeeds: ["stats", "table"], cppHelpers: ["mapinc"], slots: { t: "col", r: "col", g: "col", c: "var" } }),
  L("pcr_eff", ["(pcr |amplification )?efficiency (from|of) {ct} (and|against|vs\\.?|by) {q}", "standard curve (of|for) {ct} (on|against|by) {q}"], "PCR efficiency from ct and conc",
    { py: R`d = {df}[[{ct}, {q}]].dropna()
x = np.log10(d[{q}].astype(float)); y = d[{ct}].astype(float)
slope, intercept = np.polyfit(x, y, 1)
r2 = np.corrcoef(x, y)[0, 1] ** 2
print(f"slope = {slope:.4f}, intercept = {intercept:.4f}, R^2 = {r2:.4f}")
print(f"efficiency = {100 * (10 ** (-1 / slope) - 1):.2f}%  (90-110% is usually acceptable)")`,
      r: R`d <- {df}[complete.cases({df}[c({ct}, {q})]), ]; x <- log10(as.numeric(d[[{q}]])); y <- as.numeric(d[[{ct}]])
f <- lm(y ~ x); slope <- coef(f)[[2]]; cat(sprintf("slope = %.4f, intercept = %.4f, R^2 = %.4f\n", slope, coef(f)[[1]], summary(f)$r.squared))
cat(sprintf("efficiency = %.2f%%  (90-110%% is usually acceptable)\n", 100 * (10^(-1 / slope) - 1)))`,
      cpp: R`{ auto c = {df}.num({ct}), qv = {df}.num({q}); std::vector<double> x, y; for (size_t i = 0; i < c.size(); ++i) if (!std::isnan(c[i]) && !std::isnan(qv[i]) && qv[i] > 0) { x.push_back(std::log10(qv[i])); y.push_back(c[i]); }
  double mx = 0, my = 0; for (size_t i = 0; i < x.size(); ++i) { mx += x[i]; my += y[i]; } mx /= x.size(); my /= y.size();
  double sxy = 0, sxx = 0, syy = 0; for (size_t i = 0; i < x.size(); ++i) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) * (x[i] - mx); syy += (y[i] - my) * (y[i] - my); }
  double slope = sxy / sxx; std::cout << std::fixed << std::setprecision(4) << "slope = " << slope << ", intercept = " << my - slope * mx << ", R^2 = " << sxy * sxy / (sxx * syy) << "\n"
  << std::setprecision(2) << "efficiency = " << 100 * (std::pow(10, -1 / slope) - 1) << "%  (90-110% is usually acceptable)" << std::defaultfloat << "\n"; }`,
      ps: R`$pts = @(foreach ($row in {df}) { $c = ConvertTo-Number $row.({ct}); $q = ConvertTo-Number $row.({q}); if ($null -ne $c -and $null -ne $q -and $q -gt 0) { ,@([math]::Log10($q), $c) } })
$n = $pts.Count; $mx = ($pts | ForEach-Object { $_[0] } | Measure-Object -Average).Average; $my = ($pts | ForEach-Object { $_[1] } | Measure-Object -Average).Average
$sxy = 0; $sxx = 0; $syy = 0; foreach ($p in $pts) { $sxy += ($p[0] - $mx) * ($p[1] - $my); $sxx += ($p[0] - $mx) * ($p[0] - $mx); $syy += ($p[1] - $my) * ($p[1] - $my) }
$slope = $sxy / $sxx
Write-Output ("slope = {0:N4}, intercept = {1:N4}, R^2 = {2:N4}" -f $slope, ($my - $slope * $mx), ($sxy * $sxy / ($sxx * $syy)))
Write-Output ("efficiency = {0:N2}%  (90-110% is usually acceptable)" -f (100 * ([math]::Pow(10, -1 / $slope) - 1)))` },
    { psHelpers: ["num"], slots: { ct: "col", q: "col" }, cppNeeds: ["table"] }),
  L("dose_response", ["dose(-| )response (curve|fit) (of|for) {y} (by|on|against|vs\\.?) {x}", "(ic50|ec50|4pl|four(-| )parameter logistic)( fit| curve)? (of|for) {y} (by|on|against|vs\\.?) {x}"], "Dose-response curve of response by dose",
    { py: R`from scipy.optimize import curve_fit
import matplotlib.pyplot as plt
d = {df}[[{x}, {y}]].dropna()
d = d[d[{x}] > 0]
xv, yv = d[{x}].astype(float).values, d[{y}].astype(float).values
def four_pl(x, bottom, top, ec50, hill):
    return bottom + (top - bottom) / (1 + (x / ec50) ** hill)
start = [yv.min(), yv.max(), float(np.median(xv)), 1.0]
p, cov = curve_fit(four_pl, xv, yv, p0=start, maxfev=20000)
se = np.sqrt(np.diag(cov))
for name, value, err in zip(["bottom", "top", "IC50/EC50", "Hill slope"], p, se):
    print(f"{name:<11} {value:10.4f}  (SE {err:.4f})")
grid = np.logspace(np.log10(xv.min()), np.log10(xv.max()), 200)
plt.figure(figsize=(6.5, 4.5)); plt.scatter(xv, yv, s=16); plt.plot(grid, four_pl(grid, *p))
plt.xscale("log"); plt.xlabel("{x:txt}"); plt.ylabel("{y:txt}"); plt.axvline(p[2], color="grey", linestyle="--")
plt.tight_layout(); plt.savefig("dose_response.png", dpi=150); plt.close()
print("Saved plot to dose_response.png")`,
      r: R`d <- {df}[complete.cases({df}[c({x}, {y})]) & {df}[[{x}]] > 0, ]; xv <- as.numeric(d[[{x}]]); yv <- as.numeric(d[[{y}]])
fit <- nls(yv ~ bottom + (top - bottom) / (1 + (xv / ec50)^hill), start = list(bottom = min(yv), top = max(yv), ec50 = median(xv), hill = 1), control = nls.control(maxiter = 500))
co <- summary(fit)$coefficients; rownames(co) <- c("bottom", "top", "IC50/EC50", "Hill slope")
for (k in rownames(co)) cat(sprintf("%-11s %10.4f  (SE %.4f)\n", k, co[k, 1], co[k, 2]))
grid <- exp(seq(log(min(xv)), log(max(xv)), length.out = 200)); b <- coef(fit)
png("dose_response.png", width = 975, height = 675, res = 150); plot(xv, yv, log = "x", pch = 19, cex = 0.6, xlab = "{x:txt}", ylab = "{y:txt}")
lines(grid, b[["bottom"]] + (b[["top"]] - b[["bottom"]]) / (1 + (grid / b[["ec50"]])^b[["hill"]])); abline(v = b[["ec50"]], lty = 2, col = "grey"); invisible(dev.off())
cat("Saved plot to dose_response.png\n")`,
      cpp: R`{ auto xv = {df}.num({x}), yv = {df}.num({y}); std::vector<double> x, y; for (size_t i = 0; i < xv.size(); ++i) if (!std::isnan(xv[i]) && !std::isnan(yv[i]) && xv[i] > 0) { x.push_back(xv[i]); y.push_back(yv[i]); }
  std::vector<double> xs = x; std::sort(xs.begin(), xs.end()); double med = xs.size() % 2 ? xs[xs.size() / 2] : (xs[xs.size() / 2 - 1] + xs[xs.size() / 2]) / 2;
  auto fit = curve_fit([](double d, const std::vector<double>& p) { return p[0] + (p[1] - p[0]) / (1 + std::pow(d / p[2], p[3])); }, x, y,
                       {*std::min_element(y.begin(), y.end()), *std::max_element(y.begin(), y.end()), med, 1.0});
  const char* names[] = {"bottom", "top", "IC50/EC50", "Hill slope"};
  for (int j = 0; j < 4; ++j) std::cout << std::left << std::setw(11) << names[j] << std::right << std::fixed << std::setprecision(4) << std::setw(11) << fit.first[j] << "  (SE " << fit.second[j] << ")" << std::defaultfloat << "\n";
  std::cout << "(C++ prints the fit; switch to Python or R for the plot)\n"; }` },
    { cppNeeds: ["table"], cppHelpers: ["fninc", "curve_fit"], slots: { y: "col", x: "col" }, pyPkgs: ["pandas", "numpy", "scipy", "matplotlib"] }),
  L("std_curve", ["(fit a |use a )?standard curve (of|for) {y} (on|against|by) {x} and predict (the )?unknowns?", "predict (the )?unknowns? from a standard curve of {y} (on|against|by) {x}"], "Standard curve of absorbance on conc and predict the unknowns",
    { py: R`std = {df}.dropna(subset=[{x}, {y}])
slope, intercept = np.polyfit(std[{x}].astype(float), std[{y}].astype(float), 1)
r2 = np.corrcoef(std[{x}].astype(float), std[{y}].astype(float))[0, 1] ** 2
print(f"standard curve: {y:txt} = {slope:.5f} * {x:txt} + {intercept:.5f}  (R^2 = {r2:.4f}, {len(std)} standards)")
unknown = {df}[{df}[{x}].isna() & {df}[{y}].notna()]
{df}.loc[unknown.index, "{x:txt}_predicted"] = (unknown[{y}].astype(float) - intercept) / slope
print({df}.loc[unknown.index].to_string())
lo, hi = std[{x}].min(), std[{x}].max()
outside = {df}.loc[unknown.index, "{x:txt}_predicted"].pipe(lambda v: ((v < lo) | (v > hi)).sum())
if outside:
    print(outside, "unknowns fall outside the standards' range", lo, "to", hi)`,
      r: R`std <- {df}[!is.na({df}[[{x}]]) & !is.na({df}[[{y}]]), ]; f <- lm(std[[{y}]] ~ std[[{x}]]); b <- coef(f)
cat(sprintf("standard curve: {y:txt} = %.5f * {x:txt} + %.5f  (R^2 = %.4f, %d standards)\n", b[[2]], b[[1]], summary(f)$r.squared, nrow(std)))
u <- is.na({df}[[{x}]]) & !is.na({df}[[{y}]]); {df}[["{x:txt}_predicted"]] <- NA; {df}[["{x:txt}_predicted"]][u] <- ({df}[[{y}]][u] - b[[1]]) / b[[2]]
print({df}[u, ]); p <- {df}[["{x:txt}_predicted"]][u]; out <- sum(p < min(std[[{x}]]) | p > max(std[[{x}]]))
if (out > 0) cat(out, "unknowns fall outside the standards' range", min(std[[{x}]]), "to", max(std[[{x}]]), "\n")` },
    { slots: { y: "col", x: "col" } }),
  L("growth_rate", ["(growth rate|doubling time) (of|from) {y} (over|by|against) {x}", "exponential growth (rate )?of {y} (over|by) {x}"], "Growth rate of od over time",
    { py: R`d = {df}[[{x}, {y}]].dropna().sort_values({x})
d = d[d[{y}] > 0]
t, lny = d[{x}].astype(float).values, np.log(d[{y}].astype(float).values)
window = min(4, len(d))
best = max(range(len(d) - window + 1), key=lambda i: np.polyfit(t[i:i + window], lny[i:i + window], 1)[0])
rate = np.polyfit(t[best:best + window], lny[best:best + window], 1)[0]
print(f"steepest exponential phase: {x:txt} {t[best]:g} to {t[best + window - 1]:g}")
print(f"specific growth rate = {rate:.4f} per unit of {x:txt}; doubling time = {np.log(2) / rate:.4f}")`,
      r: R`d <- {df}[complete.cases({df}[c({x}, {y})]) & {df}[[{y}]] > 0, ]; d <- d[order(d[[{x}]]), ]; t <- as.numeric(d[[{x}]]); ly <- log(as.numeric(d[[{y}]]))
w <- min(4, nrow(d)); slopes <- sapply(seq_len(nrow(d) - w + 1), function(i) coef(lm(ly[i:(i + w - 1)] ~ t[i:(i + w - 1)]))[[2]]); i <- which.max(slopes); rate <- slopes[i]
cat(sprintf("steepest exponential phase: {x:txt} %g to %g\n", t[i], t[i + w - 1]))
cat(sprintf("specific growth rate = %.4f per unit of {x:txt}; doubling time = %.4f\n", rate, log(2) / rate))`,
      cpp: R`{ auto tv = {df}.num({x}), yv = {df}.num({y}); std::vector<std::pair<double, double>> d; for (size_t i = 0; i < tv.size(); ++i) if (!std::isnan(tv[i]) && yv[i] > 0) d.push_back({tv[i], std::log(yv[i])});
  std::sort(d.begin(), d.end()); size_t w = std::min<size_t>(4, d.size()); double best = -INFINITY; size_t at = 0;
  for (size_t i = 0; i + w <= d.size(); ++i) { double mx = 0, my = 0; for (size_t j = i; j < i + w; ++j) { mx += d[j].first; my += d[j].second; } mx /= w; my /= w;
    double sxy = 0, sxx = 0; for (size_t j = i; j < i + w; ++j) { sxy += (d[j].first - mx) * (d[j].second - my); sxx += (d[j].first - mx) * (d[j].first - mx); } if (sxy / sxx > best) { best = sxy / sxx; at = i; } }
  std::cout << "steepest exponential phase: {x:txt} " << d[at].first << " to " << d[at + w - 1].first << "\n" << std::fixed << std::setprecision(4)
            << "specific growth rate = " << best << " per unit of {x:txt}; doubling time = " << std::log(2.0) / best << std::defaultfloat << "\n"; }` },
    { cppNeeds: ["table"], slots: { y: "col", x: "col" } }),
  L("mm_fit", ["(fit )?michaelis(-| )menten (kinetics |curve |fit )?(of|for) {v} (by|on|against|vs\\.?) {s}", "(vmax and km|km and vmax) (of|for|from) {v} (by|on|against) {s}"], "Michaelis-Menten fit of rate by substrate",
    { py: R`from scipy.optimize import curve_fit
d = {df}[[{s}, {v}]].dropna()
sv, vv = d[{s}].astype(float).values, d[{v}].astype(float).values
mm = lambda s, vmax, km: vmax * s / (km + s)
p, cov = curve_fit(mm, sv, vv, p0=[vv.max(), float(np.median(sv))])
se = np.sqrt(np.diag(cov))
print(f"Vmax = {p[0]:.4f} (SE {se[0]:.4f}), Km = {p[1]:.4f} (SE {se[1]:.4f})")`,
      r: R`d <- {df}[complete.cases({df}[c({s}, {v})]), ]; sv <- as.numeric(d[[{s}]]); vv <- as.numeric(d[[{v}]])
fit <- nls(vv ~ vmax * sv / (km + sv), start = list(vmax = max(vv), km = median(sv))); co <- summary(fit)$coefficients
cat(sprintf("Vmax = %.4f (SE %.4f), Km = %.4f (SE %.4f)\n", co["vmax", 1], co["vmax", 2], co["km", 1], co["km", 2]))`,
      cpp: R`{ auto sv = {df}.num({s}), vv = {df}.num({v}); std::vector<double> x, y; for (size_t i = 0; i < sv.size(); ++i) if (!std::isnan(sv[i]) && !std::isnan(vv[i])) { x.push_back(sv[i]); y.push_back(vv[i]); }
  std::vector<double> xs = x; std::sort(xs.begin(), xs.end());
  auto fit = curve_fit([](double s, const std::vector<double>& p) { return p[0] * s / (p[1] + s); }, x, y, {*std::max_element(y.begin(), y.end()), xs[xs.size() / 2]});
  std::cout << std::fixed << std::setprecision(4) << "Vmax = " << fit.first[0] << " (SE " << fit.second[0] << "), Km = " << fit.first[1] << " (SE " << fit.second[1] << ")" << std::defaultfloat << "\n"; }` },
    { cppNeeds: ["table"], cppHelpers: ["fninc", "curve_fit"], slots: { v: "col", s: "col" }, pyPkgs: ["pandas", "numpy", "scipy"] }),
  L("pct_control", ["(normali(s|z)e|express) {y} (to|as (a )?percent(age)? of) (the )?(mean of )?{g} {c}( as (a )?percent(age)?)?"], "Normalize a to group control as percent",
    { py: R`ref = {df}.loc[{df}[{g}].astype(str) == "{c:txt}", {y}].mean()
{df}["{y:txt}_pct_of_{c:txt}"] = 100 * {df}[{y}] / ref
print("mean of {c:txt}:", round(ref, 4))
print({df}.groupby({g})["{y:txt}_pct_of_{c:txt}"].agg(["mean", "std", "size"]).round(2).to_string())`,
      r: R`ref <- mean({df}[[{y}]][as.character({df}[[{g}]]) == "{c:txt}"], na.rm = TRUE); {df}[["{y:txt}_pct_of_{c:txt}"]] <- 100 * {df}[[{y}]] / ref
cat("mean of {c:txt}:", round(ref, 4), "\n"); v <- {df}[["{y:txt}_pct_of_{c:txt}"]]; g <- {df}[[{g}]]
print(round(data.frame(mean = tapply(v, g, mean, na.rm = TRUE), sd = tapply(v, g, sd, na.rm = TRUE), n = tapply(v, g, length)), 2))`,
      ps: R`$ref = (@({df} | Where-Object { [string]$_.({g}) -eq '{c:txt}' } | ForEach-Object { ConvertTo-Number $_.({y}) } | Where-Object { $null -ne $_ }) | Measure-Object -Average).Average
foreach ($row in {df}) { $v = ConvertTo-Number $row.({y}); $row | Add-Member -NotePropertyName '{y:txt}_pct_of_{c:txt}' -NotePropertyValue $(if ($null -ne $v) { 100 * $v / $ref } else { $null }) -Force }
Write-Output ("mean of {c:txt}: {0:N4}" -f $ref)
{df} | Group-Object { $_.({g}) } | Sort-Object Name | ForEach-Object { $m = ($_.Group | ForEach-Object { $_.'{y:txt}_pct_of_{c:txt}' } | Where-Object { $null -ne $_ } | Measure-Object -Average); Write-Output ("{0,-12} mean {1,8:N2}  n {2}" -f $_.Name, $m.Average, $m.Count) }` },
    { psHelpers: ["num"], slots: { y: "col", g: "col", c: "var" } }),
];
