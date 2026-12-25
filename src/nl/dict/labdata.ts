// Analysing lab measurements in a table: qPCR (delta-delta Ct, efficiency) and dose-response curves (4-parameter logistic, IC50/EC50).
import { Entry } from "./core";

const R = String.raw;
const L = (id: string, patterns: string[], example: string, code: Pick<Entry, "py" | "r"> & Partial<Pick<Entry, "cpp">>, more: Partial<Entry> = {}): Entry => ({
  id, group: "Lab data analysis", patterns, example, out: "none", needsTable: true,
  why: "This analysis is available in Python and R. Switch the language in the panel.",
  pyImports: ["import pandas as pd", "import numpy as np"], pyPkgs: ["pandas", "numpy"], ...code, ...more,
});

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
print(round(s, 4)); cat("fold change = 2^-ddCt against the mean dCt of {c:txt}; low/high use the dCt standard deviation\n")` },
    { slots: { t: "col", r: "col", g: "col", c: "var" } }),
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
  << std::setprecision(2) << "efficiency = " << 100 * (std::pow(10, -1 / slope) - 1) << "%  (90-110% is usually acceptable)" << std::defaultfloat << "\n"; }` },
    { slots: { ct: "col", q: "col" }, cppNeeds: ["table"] }),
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
cat("Saved plot to dose_response.png\n")` },
    { slots: { y: "col", x: "col" }, pyPkgs: ["pandas", "numpy", "scipy", "matplotlib"] }),
];
