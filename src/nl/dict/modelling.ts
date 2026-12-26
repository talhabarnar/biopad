// Plots, machine learning, forecasting, multiple testing, enrichment, differential expression and reshaping.
// Python: pandas, seaborn/matplotlib, scikit-learn, statsmodels, pydeseq2.  R: ggplot2, randomForest, glmnet, pROC,
// cluster, tidyr and the Bioconductor package DESeq2 (installed automatically when missing).
import { Entry, helper } from "./core";

const R = String.raw;
helper("cpp", "printrows", R`static void print_rows(const Table& t, size_t n) { for (auto& c : t.cols) std::cout << c << "\t"; std::cout << "\n"; for (size_t i = 0; i < t.rows.size() && i < n; ++i) { for (auto& v : t.rows[i]) std::cout << v << "\t"; std::cout << "\n"; } }`);
const M = (id: string, group: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "r"> & Partial<Pick<Entry, "cpp">>, more: Partial<Entry> = {}): Entry => ({
  id, group, patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", needsTable: true,
  why: "This is available in Python and R. Switch the language in the panel.", ...code, ...more,
  pyImports: ["import pandas as pd", ...(more.pyImports ?? [])], pyPkgs: ["pandas", ...(more.pyPkgs ?? [])],
});
const SNS = { pyImports: ["import matplotlib.pyplot as plt", "import seaborn as sns"], pyPkgs: ["matplotlib", "seaborn"], rPkgs: ["ggplot2"] };
const saveP = (name: string) => `plt.tight_layout()\nplt.savefig("${name}", dpi=150)\nplt.close()\nprint("Saved plot to ${name}")`;
const saveR = (name: string, w = 7, h = 5) => `ggsave("${name}", p, width = ${w}, height = ${h}, dpi = 150)\ncat("Saved plot to ${name}\\n")`;

export const MODELLING: Entry[] = [
  // ============================================================ Plots
  M("box_points", "Plots", ["box ?plot of {y} by {g} with (the )?points", "box ?plots? of {y} (by|per|for each) {g} showing (the )?points"], "Box plot of a by group with points",
    { py: R`plt.figure(figsize=(6, 4.5))
sns.boxplot(data={df}, x={g}, y={y}, color="#9fc0ff", showfliers=False)
sns.stripplot(data={df}, x={g}, y={y}, color="#1f3b73", size=3, alpha=0.6)
${saveP("box_{y:txt}_by_{g:txt}.png")}`,
      r: R`library(ggplot2)
p <- ggplot({df}, aes(x = factor(.data[[{g}]]), y = .data[[{y}]])) + geom_boxplot(fill = "#9fc0ff", outlier.shape = NA) +
  geom_jitter(width = 0.15, size = 1, alpha = 0.6) + labs(x = {g}, y = {y}) + theme_minimal()
${saveR("box_{y:txt}_by_{g:txt}.png", 6, 4.5)}` }, { slots: { y: "col", g: "col" }, ...SNS }),
  M("violin", "Plots", ["violin plot of {y} by {g}"], "Violin plot of a by group",
    { py: R`plt.figure(figsize=(6, 4.5))
sns.violinplot(data={df}, x={g}, y={y}, color="#9fc0ff", inner="quartile")
${saveP("violin_{y:txt}_by_{g:txt}.png")}`,
      r: R`library(ggplot2)
p <- ggplot({df}, aes(x = factor(.data[[{g}]]), y = .data[[{y}]])) + geom_violin(fill = "#9fc0ff", draw_quantiles = c(0.25, 0.5, 0.75)) + labs(x = {g}, y = {y}) + theme_minimal()
${saveR("violin_{y:txt}_by_{g:txt}.png", 6, 4.5)}` }, { slots: { y: "col", g: "col" }, ...SNS }),
  M("bar_err", "Plots", ["bar (chart|plot|graph) of (the )?mean {y} by {g}( with error bars)?", "mean {y} by {g} as a bar (chart|plot)"], "Bar chart of the mean a by group with error bars",
    { py: R`summary = {df}.groupby({g})[{y}].agg(["mean", "sem"]).reset_index()
plt.figure(figsize=(6, 4.5))
plt.bar(summary[{g}].astype(str), summary["mean"], yerr=summary["sem"], capsize=5, color="#4f8cff")
plt.ylabel("mean {y:txt} (± standard error)")
${saveP("bar_{y:txt}_by_{g:txt}.png")}`,
      r: R`library(ggplot2)
s <- do.call(rbind, lapply(split({df}[[{y}]], {df}[[{g}]]), function(x) { x <- na.omit(x); data.frame(mean = mean(x), se = sd(x) / sqrt(length(x))) }))
s$group <- rownames(s)
p <- ggplot(s, aes(group, mean)) + geom_col(fill = "#4f8cff") + geom_errorbar(aes(ymin = mean - se, ymax = mean + se), width = 0.2) +
  labs(x = {g}, y = paste("mean", {y}, "(± standard error)")) + theme_minimal()
${saveR("bar_{y:txt}_by_{g:txt}.png", 6, 4.5)}` }, { slots: { y: "col", g: "col" }, ...SNS }),
  M("lineplot", "Plots", ["line (plot|chart|graph) of {y} (over|against|by) {x}", "plot {y} over {x} as a line"], "Line plot of a over b",
    { py: R`d = {df}.sort_values({x})
plt.figure(figsize=(7, 4.5))
plt.plot(d[{x}], d[{y}], marker="o", markersize=3)
plt.xlabel({x}); plt.ylabel({y})
${saveP("line_{y:txt}_over_{x:txt}.png")}`,
      r: R`library(ggplot2)
p <- ggplot({df}[order({df}[[{x}]]), ], aes(.data[[{x}]], .data[[{y}]])) + geom_line() + geom_point(size = 1) + theme_minimal()
${saveR("line_{y:txt}_over_{x:txt}.png")}` }, { slots: { y: "col", x: "col" }, ...SNS }),
  M("density", "Plots", ["density (plot|curve) of {y} by {g}", "density plots of {y} (for each|per) {g}"], "Density plot of a by group",
    { py: R`plt.figure(figsize=(7, 4.5))
sns.kdeplot(data={df}, x={y}, hue={g}, fill=True, common_norm=False, alpha=0.3)
${saveP("density_{y:txt}_by_{g:txt}.png")}`,
      r: R`library(ggplot2)
p <- ggplot({df}, aes(.data[[{y}]], fill = factor(.data[[{g}]]))) + geom_density(alpha = 0.3) + labs(fill = {g}) + theme_minimal()
${saveR("density_{y:txt}_by_{g:txt}.png")}` }, { slots: { y: "col", g: "col" }, ...SNS }),
  M("hist_by", "Plots", ["histogram of {y} by {g}", "histograms of {y} (for each|per) {g}"], "Histogram of a by group",
    { py: R`plt.figure(figsize=(7, 4.5))
sns.histplot(data={df}, x={y}, hue={g}, bins=30, element="step")
${saveP("hist_{y:txt}_by_{g:txt}.png")}`,
      r: R`library(ggplot2)
p <- ggplot({df}, aes(.data[[{y}]], fill = factor(.data[[{g}]]))) + geom_histogram(bins = 30, alpha = 0.5, position = "identity") + labs(fill = {g}) + theme_minimal()
${saveR("hist_{y:txt}_by_{g:txt}.png")}` }, { slots: { y: "col", g: "col" }, ...SNS }),
  M("scatter_by", "Plots", ["scatter ?plot of {y} against {x} colou?red by {g}", "plot {y} against {x} colou?red by {g}"], "Scatter plot of a against b colored by group",
    { py: R`plt.figure(figsize=(6.5, 5))
sns.scatterplot(data={df}, x={x}, y={y}, hue={g}, s=25)
${saveP("scatter_{y:txt}_{x:txt}_by_{g:txt}.png")}`,
      r: R`library(ggplot2)
p <- ggplot({df}, aes(.data[[{x}]], .data[[{y}]], colour = factor(.data[[{g}]]))) + geom_point() + labs(colour = {g}) + theme_minimal()
${saveR("scatter_{y:txt}_{x:txt}_by_{g:txt}.png", 6.5, 5)}` }, { slots: { y: "col", x: "col", g: "col" }, ...SNS }),
  M("scatter_fit", "Plots", ["scatter ?plot of {y} against {x} with a (regression|trend|fitted) line", "plot {y} against {x} with a (regression|trend|fitted) line"], "Scatter plot of a against b with a regression line",
    { py: R`plt.figure(figsize=(6.5, 5))
sns.regplot(data={df}, x={x}, y={y}, scatter_kws={"s": 15}, line_kws={"color": "red"})
${saveP("fit_{y:txt}_{x:txt}.png")}`,
      r: R`library(ggplot2)
p <- ggplot({df}, aes(.data[[{x}]], .data[[{y}]])) + geom_point(size = 1) + geom_smooth(method = "lm", colour = "red") + theme_minimal()
${saveR("fit_{y:txt}_{x:txt}.png", 6.5, 5)}` }, { slots: { y: "col", x: "col" }, ...SNS }),
  M("heatmap", "Plots", ["(clustered )?heatmap of {cols}", "heat ?map of (the columns )?{cols}"], "Heatmap of a, b and c",
    { py: R`d = {df}[{cols}].dropna()
z = (d - d.mean()) / d.std()
g = sns.clustermap(z, cmap="vlag", center=0, figsize=(6, 8), yticklabels=len(z) <= 60)
g.savefig("heatmap.png", dpi=150)
print("Saved plot to heatmap.png")`,
      r: R`d <- na.omit({df}[{cols}])
png("heatmap.png", width = 1200, height = 1600, res = 200)
pheatmap::pheatmap(as.matrix(d), scale = "column", show_rownames = nrow(d) <= 60)
invisible(dev.off()); cat("Saved plot to heatmap.png\n")` }, { slots: { cols: "cols" }, ...SNS, rPkgs: ["pheatmap"] }),
  M("corr_heatmap", "Plots", ["correlation heat ?map of {cols}", "heat ?map of the correlations (of|between) {cols}"], "Correlation heatmap of a, b and c",
    { py: R`plt.figure(figsize=(6, 5))
sns.heatmap({df}[{cols}].corr(), annot=True, fmt=".2f", cmap="vlag", vmin=-1, vmax=1, square=True)
${saveP("correlation_heatmap.png")}`,
      r: R`library(ggplot2)
cm <- cor({df}[{cols}], use = "pairwise.complete.obs")
long <- data.frame(x = rep(colnames(cm), each = ncol(cm)), y = rep(colnames(cm), ncol(cm)), r = as.vector(cm))
p <- ggplot(long, aes(x, y, fill = r)) + geom_tile() + geom_text(aes(label = sprintf("%.2f", r))) +
  scale_fill_gradient2(limits = c(-1, 1)) + coord_equal() + theme_minimal()
${saveR("correlation_heatmap.png", 6, 5)}` }, { slots: { cols: "cols" }, ...SNS }),
  M("pca_plot", "Plots", ["pca plot of {cols} colou?red by {g}", "plot the principal components of {cols} colou?red by {g}"], "PCA plot of a, b and c colored by group",
    { py: R`d = {df}[{cols} + [{g}]].dropna()
z = (d[{cols}] - d[{cols}].mean()) / d[{cols}].std()
u, s, vt = np.linalg.svd(z.values, full_matrices=False)
pcs = u * s
explained = s ** 2 / (s ** 2).sum() * 100
plt.figure(figsize=(6.5, 5))
sns.scatterplot(x=pcs[:, 0], y=pcs[:, 1], hue=d[{g}].astype(str).values, s=25)
plt.xlabel(f"PC1 ({explained[0]:.1f}%)"); plt.ylabel(f"PC2 ({explained[1]:.1f}%)")
${saveP("pca.png")}`,
      r: R`library(ggplot2)
d <- na.omit({df}[c({cols}, {g})])
pc <- prcomp(d[{cols}], scale. = TRUE)
ve <- 100 * pc$sdev^2 / sum(pc$sdev^2)
p <- ggplot(data.frame(pc$x[, 1:2], group = factor(d[[{g}]])), aes(PC1, PC2, colour = group)) + geom_point() +
  labs(x = sprintf("PC1 (%.1f%%)", ve[1]), y = sprintf("PC2 (%.1f%%)", ve[2]), colour = {g}) + theme_minimal()
${saveR("pca.png", 6.5, 5)}` }, { slots: { cols: "cols", g: "col" }, ...SNS, pyImports: [...SNS.pyImports, "import numpy as np"], pyPkgs: [...SNS.pyPkgs, "numpy"] }),
  M("volcano", "Plots", ["volcano plot (of|with|from) {fc} and {p}", "volcano plot with fold change {fc} and p(-| )?values? {p}"], "Volcano plot of log2fc and padj",
    { py: R`d = {df}[[{fc}, {p}]].dropna()
sig = (d[{p}] < 0.05) & (d[{fc}].abs() > 1)
plt.figure(figsize=(6, 5))
plt.scatter(d[{fc}], -np.log10(d[{p}].clip(lower=1e-300)), s=8, c=np.where(sig, "#d62728", "#999999"))
plt.axhline(-np.log10(0.05), ls="--", lw=0.8); plt.axvline(-1, ls="--", lw=0.8); plt.axvline(1, ls="--", lw=0.8)
plt.xlabel({fc}); plt.ylabel("-log10 " + {p})
print(int(sig.sum()), "points with", {p}, "< 0.05 and |", {fc}, "| > 1")
${saveP("volcano.png")}`,
      r: R`library(ggplot2)
d <- na.omit({df}[c({fc}, {p})]); d$significant <- d[[{p}]] < 0.05 & abs(d[[{fc}]]) > 1
cat(sum(d$significant), "points with", {p}, "< 0.05 and |", {fc}, "| > 1\n")
p <- ggplot(d, aes(.data[[{fc}]], -log10(pmax(.data[[{p}]], 1e-300)), colour = significant)) + geom_point(size = 1) +
  scale_colour_manual(values = c("grey60", "#d62728")) + geom_hline(yintercept = -log10(0.05), linetype = 2) +
  geom_vline(xintercept = c(-1, 1), linetype = 2) + labs(y = paste("-log10", {p})) + theme_minimal()
${saveR("volcano.png", 6, 5)}` }, { slots: { fc: "col", p: "col" }, ...SNS, pyImports: [...SNS.pyImports, "import numpy as np"], pyPkgs: [...SNS.pyPkgs, "numpy"] }),

  // ============================================================ Machine learning
  M("random_forest", "Machine learning", ["random forest (model )?(of|for|predicting) {y} (on|from|using|with) {xs}"], "Random forest of species from sepal_length, sepal_width and petal_length",
    { py: R`from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
d = {df}[[{y}] + {xs}].dropna()
classify = d[{y}].dtype == object or d[{y}].nunique() <= 10
Model = RandomForestClassifier if classify else RandomForestRegressor
rf = Model(n_estimators=500, oob_score=True, random_state=1, n_jobs=-1).fit(d[{xs}], d[{y}])
print(("out-of-bag accuracy:" if classify else "out-of-bag R-squared:"), round(rf.oob_score_, 4))
print("\nvariable importance:")
print(pd.Series(rf.feature_importances_, index={xs}).sort_values(ascending=False).round(4))`,
      r: R`d <- na.omit({df}[c({y}, {xs})])
if (is.character(d[[{y}]]) || length(unique(d[[{y}]])) <= 10) d[[{y}]] <- factor(d[[{y}]])
set.seed(1)
rf <- randomForest::randomForest(as.formula(paste({y}, "~ .")), data = d, ntree = 500, importance = TRUE)
print(rf)
cat("\nvariable importance:\n"); print(round(randomForest::importance(rf), 4))` }, { slots: { y: "col", xs: "cols" }, pyPkgs: ["scikit-learn"], rPkgs: ["randomForest"] }),
  M("lasso", "Machine learning", ["(lasso|ridge|elastic net) regression of {y} on {xs}"], "Lasso regression of a on b and c",
    {}, { slots: { y: "col", xs: "cols" }, pyPkgs: ["scikit-learn"], rPkgs: ["glmnet"], fn: {
      python: (s) => { const t = (s.__sentence as any)?.s ?? ""; const alpha = /ridge/i.test(t) ? 0 : /elastic/i.test(t) ? 0.5 : 1;
        return R`from sklearn.linear_model import ElasticNetCV
from sklearn.preprocessing import StandardScaler
d = {df}[[{y}] + {xs}].dropna()
X = StandardScaler().fit_transform(d[{xs}])
model = ElasticNetCV(l1_ratio=${alpha === 0 ? 0.001 : alpha}, cv=10, random_state=1).fit(X, d[{y}])
print("chosen penalty (alpha):", round(model.alpha_, 6))
print("coefficients on standardized predictors:")
print(pd.Series(model.coef_, index={xs}).round(4))`; },
      r: (s) => { const t = (s.__sentence as any)?.s ?? ""; const alpha = /ridge/i.test(t) ? 0 : /elastic/i.test(t) ? 0.5 : 1;
        return R`d <- na.omit({df}[c({y}, {xs})])
set.seed(1)
cv <- glmnet::cv.glmnet(as.matrix(d[{xs}]), d[[{y}]], alpha = ${alpha}, nfolds = 10)
cat("chosen penalty (lambda.min):", cv$lambda.min, "\n")
print(coef(cv, s = "lambda.min"))`; },
    } }),
  M("roc", "Machine learning", ["roc curve (of|for) {score} (predicting|for|against) {y}", "(auc|area under the curve) of {score} (for|predicting) {y}"], "ROC curve of a predicting response",
    { py: R`from sklearn.metrics import roc_auc_score, roc_curve
d = {df}[[{score}, {y}]].dropna()
auc = roc_auc_score(d[{y}], d[{score}])
fpr, tpr, _ = roc_curve(d[{y}], d[{score}])
print("AUC =", round(auc, 4))
plt.figure(figsize=(5, 5)); plt.plot(fpr, tpr); plt.plot([0, 1], [0, 1], "--", color="grey")
plt.xlabel("false positive rate"); plt.ylabel("true positive rate")
${saveP("roc.png")}`,
      r: R`d <- na.omit({df}[c({score}, {y})])
r <- pROC::roc(d[[{y}]], d[[{score}]], quiet = TRUE, direction = "<")
cat("AUC =", round(as.numeric(pROC::auc(r)), 4), "\n"); print(pROC::ci.auc(r))
png("roc.png", width = 1000, height = 1000, res = 200); plot(r); invisible(dev.off()); cat("Saved plot to roc.png\n")` },
    { slots: { score: "col", y: "col" }, pyImports: ["import matplotlib.pyplot as plt"], pyPkgs: ["scikit-learn", "matplotlib"], rPkgs: ["pROC"] }),
  M("silhouette", "Machine learning", ["silhouette (score|width) (of|for) {k} clusters (of|on|for) {cols}", "how good are {k} clusters (of|for) {cols}"], "Silhouette score of 3 clusters of a, b and c",
    { py: R`from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
d = {df}[{cols}].dropna()
z = (d - d.mean()) / d.std()
labels = KMeans(n_clusters={k}, n_init=25, random_state=1).fit_predict(z)
print("average silhouette width for", {k}, "clusters:", round(silhouette_score(z, labels), 4))`,
      r: R`z <- scale(na.omit({df}[{cols}]))
set.seed(1); km <- kmeans(z, {k}, nstart = 25)
s <- cluster::silhouette(km$cluster, dist(z))
cat("average silhouette width for", {k}, "clusters:", round(mean(s[, 3]), 4), "\n")` }, { slots: { k: "int", cols: "cols" }, pyPkgs: ["scikit-learn"], rPkgs: ["cluster"] }),
  M("arima", "Machine learning", ["(arima|forecast) (of|for) {y} for (the next )?{k} (steps|periods|points|values)", "forecast the next {k} values of {y}"], "Forecast of a for the next 5 steps",
    { py: R`from statsmodels.tsa.arima.model import ARIMA
x = {df}[{y}].dropna().reset_index(drop=True)
fit = ARIMA(x, order=(1, 1, 1)).fit()
fc = fit.get_forecast({k})
print(fit.summary().tables[1])
print(pd.DataFrame({"forecast": fc.predicted_mean, "low 95%": fc.conf_int().iloc[:, 0], "high 95%": fc.conf_int().iloc[:, 1]}).round(4))`,
      r: R`x <- na.omit({df}[[{y}]])
fit <- arima(x, order = c(1, 1, 1))
print(fit)
pr <- predict(fit, n.ahead = {k})
print(round(data.frame(forecast = as.numeric(pr$pred), low95 = as.numeric(pr$pred - 1.96 * pr$se), high95 = as.numeric(pr$pred + 1.96 * pr$se)), 4))` },
    { slots: { y: "col", k: "int" }, pyImports: ["import statsmodels.api as sm"], pyPkgs: ["statsmodels"] }),

  // ============================================================ Genes & tests
  M("p_adjust", "Genes & multiple testing", ["(adjust|correct) (the )?p(-| )?values (in|of) {p}( (with|using) (bonferroni|holm|fdr|bh|benjamini(-| )hochberg))?", "multiple testing correction (of|for) {p}"], "Adjust the p-values in pvalue with fdr",
    {}, { slots: { p: "col" }, pyImports: ["from statsmodels.stats.multitest import multipletests"], pyPkgs: ["statsmodels"], fn: {
      python: (s) => { const m = meth(s); return R`ok = {df}[{p}].notna()
{df}.loc[ok, "{p:txt}_adj"] = multipletests({df}.loc[ok, {p}], method="${m.py}")[1]
print(int((ok & ({df}["{p:txt}_adj"] < 0.05)).sum()), "of", int(ok.sum()), "below 0.05 after ${m.name} correction")
print({df}[[{p}, "{p:txt}_adj"]].sort_values("{p:txt}_adj").head(10))`; },
      r: (s) => { const m = meth(s); return R`{df}[["{p:txt}_adj"]] <- p.adjust({df}[[{p}]], method = "${m.r}")
cat(sum({df}[["{p:txt}_adj"]] < 0.05, na.rm = TRUE), "of", sum(!is.na({df}[[{p}]])), "below 0.05 after ${m.name} correction\n")
print(head({df}[order({df}[["{p:txt}_adj"]]), c({p}, "{p:txt}_adj")], 10))`; },
      cpp: (s) => { const m = meth(s); return R`{ auto p = {df}.num({p}); std::vector<size_t> ok; for (size_t i = 0; i < p.size(); ++i) if (!std::isnan(p[i])) ok.push_back(i); size_t m = ok.size(); std::vector<double> adj(p.size(), NAN);
  std::vector<size_t> o = ok; std::sort(o.begin(), o.end(), [&](size_t a, size_t b) { return p[a] < p[b]; }); std::string how = "${m.r}";
  if (how == "bonferroni") for (size_t i : ok) adj[i] = std::min(1.0, p[i] * m);
  else if (how == "holm") { double run = 0; for (size_t r = 0; r < m; ++r) { run = std::max(run, std::min(1.0, (m - r) * p[o[r]])); adj[o[r]] = run; } }
  else { double run = 1; for (size_t r = m; r-- > 0;) { run = std::min(run, std::min(1.0, p[o[r]] * m / (r + 1))); adj[o[r]] = run; } }
  {df}.cols.push_back("{p:txt}_adj"); size_t below = 0; for (size_t i = 0; i < p.size(); ++i) { std::ostringstream os; if (!std::isnan(adj[i])) { os << std::setprecision(8) << adj[i]; below += adj[i] < 0.05; } {df}.rows[i].push_back(os.str()); }
  std::cout << below << " of " << m << " below 0.05 after ${m.name} correction\n"; }`; },
    } }),
  M("hypergeom", "Genes & multiple testing", ["hypergeometric test with {k} (genes )?in common,? {n} (genes )?in the (set|pathway),? {m} (genes )?in (my|the) list,? (and|out of) {N} (genes )?(in total|total)", "enrichment of {k} overlapping genes with a set of {n}, a list of {m} and {N} genes in total"], "Hypergeometric test with 12 genes in common, 150 in the set, 300 in my list and 20000 in total",
    { py: R`k, n, m, N = {k}, {n}, {m}, {N}
p = stats.hypergeom.sf(k - 1, N, n, m)
print("expected overlap:", round(n * m / N, 2), " observed:", k, " fold enrichment:", round(k / (n * m / N), 2), " p =", p)`,
      r: R`k <- {k}; n <- {n}; m <- {m}; N <- {N}
p <- phyper(k - 1, n, N - n, m, lower.tail = FALSE)
cat("expected overlap:", round(n * m / N, 2), " observed:", k, " fold enrichment:", round(k / (n * m / N), 2), " p =", p, "\n")`,
      cpp: R`{ int k = {k}, n = {n}, m = {m}, N = {N}; auto lc = [](double a, double b) { return std::lgamma(a + 1) - std::lgamma(b + 1) - std::lgamma(a - b + 1); }; double p = 0;
  for (int x = k; x <= std::min(n, m); ++x) p += std::exp(lc(n, x) + lc(N - n, m - x) - lc(N, m));
  std::cout << "expected overlap: " << (double)n * m / N << "  observed: " << k << "  fold enrichment: " << k / ((double)n * m / N) << "  p = " << p << "\n"; }` },
    { slots: { k: "int", n: "int", m: "int", N: "int" }, needsTable: false, pyImports: ["from scipy import stats"], pyPkgs: ["scipy"] }),
  M("deseq", "Genes & multiple testing", ["differential expression (of|for|from) {counts} with (the )?(groups|conditions|samples) (from|in) {design} (column|by|using) {g}"], "Differential expression of \"counts.csv\" with groups from \"design.csv\" column condition",
    { py: R`from pydeseq2.dds import DeseqDataSet
from pydeseq2.ds import DeseqStats
counts = pd.read_csv({counts}, index_col=0).T          # genes are rows in the file; samples become rows here
design = pd.read_csv({design}, index_col=0).loc[counts.index]
counts = counts.loc[:, counts.sum() > 0].round().astype(int)
dds = DeseqDataSet(counts=counts, metadata=design, design="~{g:txt}")
dds.deseq2()
levels = sorted(design["{g:txt}"].astype(str).unique())
res = DeseqStats(dds, contrast=["{g:txt}", levels[1], levels[0]])
res.summary()
table = res.results_df.sort_values("padj")
table.index.name = "gene"
table.to_csv("de_results.csv")
print((table["padj"] < 0.05).sum(), "genes with padj < 0.05 (", levels[1], "vs", levels[0], "); saved de_results.csv")
print(table.head(10).round(4))`,
      r: R`suppressMessages(library(DESeq2))
counts <- as.matrix(read.csv({counts}, row.names = 1, check.names = FALSE))
design <- read.csv({design}, row.names = 1)[colnames(counts), , drop = FALSE]
design[["{g:txt}"]] <- factor(design[["{g:txt}"]])
dds <- DESeqDataSetFromMatrix(round(counts), design, ~ {g:txt})
dds <- DESeq(dds, quiet = TRUE)
res <- results(dds)
res <- res[order(res$padj), ]
write.csv(data.frame(gene = rownames(res), as.data.frame(res)), "de_results.csv", row.names = FALSE)
lv <- levels(design[["{g:txt}"]])
cat(sum(res$padj < 0.05, na.rm = TRUE), "genes with padj < 0.05 (", lv[2], "vs", lv[1], "); saved de_results.csv\n")
print(head(as.data.frame(res), 10))` },
    { slots: { counts: "path", design: "path", g: "var" }, needsTable: false, pyPkgs: ["pydeseq2"], rPkgs: ["bioc:DESeq2"] }),

  // ============================================================ Reshaping
  M("long", "Reshaping tables", ["(make|convert|reshape|turn) (it |the table )?(in)?to long format (keeping|with) {ids}", "long format (keeping|with) {ids}", "melt (the table )?(keeping|by) {ids}"], "Convert to long format keeping sample",
    { py: R`{df} = {df}.melt(id_vars={ids}, var_name="variable", value_name="value")
print(len({df}), "rows in long format"); print({df}.head())`,
      r: R`{df} <- tidyr::pivot_longer({df}, -tidyselect::all_of({ids}), names_to = "variable", values_to = "value", values_transform = as.character)
{df} <- as.data.frame({df}); cat(nrow({df}), "rows in long format\n"); print(head({df}))`,
      cpp: R`{ std::vector<std::string> ids = {ids}; std::vector<int> ix; for (auto& c : ids) ix.push_back({df}.idx(c)); Table out; out.cols = ids; out.cols.push_back("variable"); out.cols.push_back("value");
  for (size_t c = 0; c < {df}.cols.size(); ++c) { if (std::find(ix.begin(), ix.end(), (int)c) != ix.end()) continue; for (auto& r : {df}.rows) { std::vector<std::string> nr; for (int i : ix) nr.push_back(r[i]); nr.push_back({df}.cols[c]); nr.push_back(r[c]); out.rows.push_back(nr); } }
  {df} = out; std::cout << {df}.rows.size() << " rows, " << {df}.cols.size() << " columns\n"; }` }, { cppNeeds: ["table"], cppHelpers: ["mapinc", "setinc", "printrows"], slots: { ids: "cols" }, rPkgs: ["tidyr"] }),
  M("wide", "Reshaping tables", ["(make|convert|reshape|turn) (it |the table )?(in)?to wide format with {key} as columns and {val} as values", "pivot {val} by {key}"], "Convert to wide format with variable as columns and value as values",
    { py: R`ids = [c for c in {df}.columns if c not in ({key}, {val})]
{df} = {df}.pivot_table(index=ids, columns={key}, values={val}, aggfunc="first").reset_index()
{df}.columns.name = None
print(len({df}), "rows,", len({df}.columns), "columns"); print({df}.head())`,
      r: R`{df} <- as.data.frame(tidyr::pivot_wider({df}, names_from = tidyselect::all_of({key}), values_from = tidyselect::all_of({val})))
cat(nrow({df}), "rows,", ncol({df}), "columns\n"); print(head({df}))`,
      cpp: R`{ int k = {df}.idx({key}), v = {df}.idx({val}); std::vector<int> ids; for (size_t c = 0; c < {df}.cols.size(); ++c) if ((int)c != k && (int)c != v) ids.push_back((int)c);
  std::vector<std::string> keys; for (auto& r : {df}.rows) keys.push_back(r[k]); std::sort(keys.begin(), keys.end()); keys.erase(std::unique(keys.begin(), keys.end()), keys.end());
  std::map<std::vector<std::string>, std::map<std::string, std::string>> cells; std::vector<std::vector<std::string>> order;
  for (auto& r : {df}.rows) { std::vector<std::string> id; for (int i : ids) id.push_back(r[i]); if (!cells.count(id)) order.push_back(id); auto& m = cells[id]; if (!m.count(r[k])) m[r[k]] = r[v]; }
  Table out; for (int i : ids) out.cols.push_back({df}.cols[i]); for (auto& key : keys) out.cols.push_back(key);
  for (auto& id : order) { auto row = id; for (auto& key : keys) row.push_back(cells[id].count(key) ? cells[id][key] : ""); out.rows.push_back(row); }
  {df} = out; std::cout << {df}.rows.size() << " rows, " << {df}.cols.size() << " columns\n"; }` }, { cppNeeds: ["table"], cppHelpers: ["mapinc", "setinc", "printrows"], slots: { key: "col", val: "col" }, rPkgs: ["tidyr"] }),
  M("sum_by", "Reshaping tables", ["(sum|total|totals) of {cols} (by|per|for each) {g}"], "Sum of reads by tissue",
    { py: R`print({df}.groupby({g})[{cols}].sum())`, r: R`print(aggregate({df}[{cols}], list({g:txt} = {df}[[{g}]]), sum, na.rm = TRUE))`,
      cpp: R`{ auto g = {df}.str({g}); std::vector<std::string> cs = {cols}; std::map<std::string, std::vector<double>> tot;
  for (size_t j = 0; j < cs.size(); ++j) { auto x = {df}.num(cs[j]); for (size_t i = 0; i < x.size(); ++i) { auto& t = tot[g[i]]; t.resize(cs.size(), 0); if (!std::isnan(x[i])) t[j] += x[i]; } }
  std::cout << std::left << std::setw(16) << "{g:txt}" << std::right; for (auto& c : cs) std::cout << std::setw(16) << c; std::cout << "\n";
  for (auto& [k, t] : tot) { std::cout << std::left << std::setw(16) << k << std::right; for (double v : t) std::cout << std::setw(16) << std::setprecision(10) << v; std::cout << "\n"; } }` }, { cppNeeds: ["table"], cppHelpers: ["mapinc", "setinc", "printrows"], slots: { cols: "cols", g: "col" } }),
  M("topn", "Reshaping tables", ["top {k} rows by {y}", "(the )?{k} (rows|samples|genes) with the (highest|largest|biggest) {y}"], "Top 10 rows by reads",
    { py: R`print({df}.nlargest({k}, {y}))`, r: R`print(head({df}[order(-{df}[[{y}]]), ], {k}))`,
      cpp: R`{ auto x = {df}.num({y}); std::vector<size_t> o; for (size_t i = 0; i < x.size(); ++i) if (!std::isnan(x[i])) o.push_back(i); std::stable_sort(o.begin(), o.end(), [&](size_t a, size_t b) { return x[a] > x[b]; });
  std::vector<std::vector<std::string>> rows; for (size_t i = 0; i < o.size() && i < (size_t){k}; ++i) rows.push_back({df}.rows[o[i]]); {df}.rows = rows; print_rows({df}, {k}); }` }, { cppNeeds: ["table"], cppHelpers: ["mapinc", "setinc", "printrows"], slots: { k: "int", y: "col" } }),
  M("bottomn", "Reshaping tables", ["bottom {k} rows by {y}", "(the )?{k} (rows|samples|genes) with the (lowest|smallest) {y}"], "Bottom 5 rows by reads",
    { py: R`print({df}.nsmallest({k}, {y}))`, r: R`print(head({df}[order({df}[[{y}]]), ], {k}))`,
      cpp: R`{ auto x = {df}.num({y}); std::vector<size_t> o; for (size_t i = 0; i < x.size(); ++i) if (!std::isnan(x[i])) o.push_back(i); std::stable_sort(o.begin(), o.end(), [&](size_t a, size_t b) { return x[a] < x[b]; });
  std::vector<std::vector<std::string>> rows; for (size_t i = 0; i < o.size() && i < (size_t){k}; ++i) rows.push_back({df}.rows[o[i]]); {df}.rows = rows; print_rows({df}, {k}); }` }, { cppNeeds: ["table"], cppHelpers: ["mapinc", "setinc", "printrows"], slots: { k: "int", y: "col" } }),
  M("sample_rows", "Reshaping tables", ["(take a )?random sample of {k} rows", "(pick|choose) {k} random rows"], "Random sample of 10 rows",
    { py: R`{df} = {df}.sample(n=min({k}, len({df})), random_state=1)
print({df})`, r: R`set.seed(1); {df} <- {df}[sample(nrow({df}), min({k}, nrow({df}))), ]
print({df})` }, { slots: { k: "int" } }),
  M("dedup", "Reshaping tables", ["(remove|drop|delete) duplicate (rows|records|entries)"], "Remove duplicate rows",
    { py: R`n = len({df}); {df} = {df}.drop_duplicates()
print(n - len({df}), "duplicate rows removed")`, r: R`n <- nrow({df}); {df} <- unique({df})
cat(n - nrow({df}), "duplicate rows removed\n")`,
      cpp: R`{ std::set<std::vector<std::string>> seen; std::vector<std::vector<std::string>> rows; for (auto& r : {df}.rows) if (seen.insert(r).second) rows.push_back(r); std::cout << {df}.rows.size() - rows.size() << " duplicate rows removed, " << rows.size() << " left\n"; {df}.rows = rows; }` }, { cppNeeds: ["table"], cppHelpers: ["mapinc", "setinc", "printrows"] }),
  M("dedup_by", "Reshaping tables", ["(remove|drop|delete) duplicates (by|of|in) {y}", "keep one row (per|for each) {y}"], "Remove duplicates by sample",
    { py: R`n = len({df}); {df} = {df}.drop_duplicates(subset=[{y}])
print(n - len({df}), "rows removed; one row per", {y})`, r: R`n <- nrow({df}); {df} <- {df}[!duplicated({df}[[{y}]]), ]
cat(n - nrow({df}), "rows removed; one row per", {y}, "\n")`,
      cpp: R`{ int c = {df}.idx({y}); std::set<std::string> seen; std::vector<std::vector<std::string>> rows; for (auto& r : {df}.rows) if (seen.insert(r[c]).second) rows.push_back(r); std::cout << {df}.rows.size() - rows.size() << " rows removed, " << rows.size() << " left\n"; {df}.rows = rows; }` }, { cppNeeds: ["table"], cppHelpers: ["mapinc", "setinc", "printrows"], slots: { y: "col" } }),
];

function meth(s: Record<string, any>): { py: string; r: string; name: string } {
  const t = (s.__sentence?.s ?? "").toLowerCase();
  if (/bonferroni/.test(t)) return { py: "bonferroni", r: "bonferroni", name: "Bonferroni" };
  if (/holm/.test(t)) return { py: "holm", r: "holm", name: "Holm" };
  return { py: "fdr_bh", r: "BH", name: "Benjamini-Hochberg (FDR)" };
}

// ------------------------------------------------------------------ PowerShell for multiple testing and enrichment
{
  const pa = MODELLING.find((e) => e.id === "p_adjust")!;
  pa.psHelpers = ["num"];
  pa.fn = { ...pa.fn, ps: (s) => { const m = meth(s); return R`$idx = @(); $rowsArr = @({df}); for ($i = 0; $i -lt $rowsArr.Count; $i++) { if ($null -ne (ConvertTo-Number $rowsArr[$i].({p}))) { $idx += $i } }
$m = $idx.Count; $pv = @{}; foreach ($i in $idx) { $pv[$i] = ConvertTo-Number $rowsArr[$i].({p}) }; $o = @($idx | Sort-Object { $pv[$_] }, { $_ }); $adj = @{}; $how = '${m.r}'
if ($how -eq 'bonferroni') { foreach ($i in $idx) { $adj[$i] = [math]::Min(1.0, $pv[$i] * $m) } }
elseif ($how -eq 'holm') { $run = 0.0; for ($q = 0; $q -lt $m; $q++) { $run = [math]::Max($run, [math]::Min(1.0, ($m - $q) * $pv[$o[$q]])); $adj[$o[$q]] = $run } }
else { $run = 1.0; for ($q = $m - 1; $q -ge 0; $q--) { $run = [math]::Min($run, [math]::Min(1.0, $pv[$o[$q]] * $m / ($q + 1))); $adj[$o[$q]] = $run } }
for ($i = 0; $i -lt $rowsArr.Count; $i++) { $rowsArr[$i] | Add-Member -NotePropertyName '{p:txt}_adj' -NotePropertyValue $(if ($adj.ContainsKey($i)) { $adj[$i] } else { $null }) -Force }
Write-Output "$(@($adj.Values | Where-Object { $_ -lt 0.05 }).Count) of $m below 0.05 after ${m.name} correction"
$o | Select-Object -First 10 | ForEach-Object { Write-Output ("{0,-14}{1,14:G6}{2,14:G6}" -f $(if ($rowsArr[$_].PSObject.Properties.Name -contains 'gene') { $rowsArr[$_].gene } else { $_ }), $pv[$_], $adj[$_]) }`; } };
  const hg = MODELLING.find((e) => e.id === "hypergeom")!;
  hg.psHelpers = ["pdist"];
  hg.ps = R`$hk = {k}; $hn = {n}; $hm = {m}; $hTot = {N}
function Get-LnChoose($a1, $b1) { return (Get-LnGamma ($a1 + 1)) - (Get-LnGamma ($b1 + 1)) - (Get-LnGamma ($a1 - $b1 + 1)) }
$p = 0.0; for ($x = $hk; $x -le [math]::Min($hn, $hm); $x++) { $p += [math]::Exp((Get-LnChoose $hn $x) + (Get-LnChoose ($hTot - $hn) ($hm - $x)) - (Get-LnChoose $hTot $hm)) }
$ex = $hn * $hm / $hTot; Write-Output ("expected overlap: " + [math]::Round($ex, 2) + "  observed: $hk  fold enrichment: " + [math]::Round($hk / $ex, 2) + "  p = " + $p)`;
}

