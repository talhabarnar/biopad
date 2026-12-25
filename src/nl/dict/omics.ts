// Count / expression / abundance tables: rows are genes (or taxa, peaks, proteins), numeric columns are samples.
// The first text column (if any) names the rows.  Python: pandas.  R: data.frame.
import { Entry, helper } from "./core";

const R = String.raw;
const WHY = "Python and R have every omics sentence (C++ has the table ones: CPM, log2, normalizing, filtering, diversity, distances, correlations); switch the language in the panel.";
const O = (id: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "r" | "cpp">, more: Partial<Entry> = {}): Entry =>
  ({ id, group: "Omics & ecology tables", patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", needsTable: true, why: WHY,
     pyHelpers: ["numeric_matrix"], rHelpers: ["numeric_matrix"], cppHelpers: ["numeric_matrix"], cppNeeds: ["table"], pyImports: ["import numpy as np", "import pandas as pd"], pyPkgs: ["numpy", "pandas"], ...code, ...more });
const PLT = ["import matplotlib.pyplot as plt"];

helper("python", "numeric_matrix", R`def numeric_matrix(df):
    """The numeric columns (samples) of a table, with the first text column as row names."""
    num = df.select_dtypes("number")
    text = [c for c in df.columns if c not in num.columns]
    return num.set_axis(df[text[0]].astype(str).values if text else df.index.astype(str), axis=0)`);
helper("r", "numeric_matrix", R`numeric_matrix <- function(df) {
  # the numeric columns (samples) of a table, with the first text column as row names
  num <- vapply(df, is.numeric, TRUE)
  m <- as.matrix(df[num])
  rownames(m) <- if (any(!num)) make.unique(as.character(df[[which(!num)[1]]])) else rownames(df)
  m
}`);

helper("cpp", "numeric_matrix", R`struct NumMatrix { std::vector<std::string> rows, cols; std::vector<int> col_index; std::vector<std::vector<double>> v; };   // v[row][col]
static NumMatrix numeric_matrix(const Table& t) {
    // the number columns (samples) of a table; the first text column names the rows
    NumMatrix m; int name_col = -1;
    for (size_t c = 0; c < t.cols.size(); ++c) {
        bool numeric = !t.rows.empty();
        for (auto& r : t.rows) if (!r[c].empty() && r[c] != "NA" && std::isnan(to_num(r[c]))) { numeric = false; break; }
        if (numeric) { m.cols.push_back(t.cols[c]); m.col_index.push_back((int)c); } else if (name_col < 0) name_col = (int)c;
    }
    for (size_t i = 0; i < t.rows.size(); ++i) {
        m.rows.push_back(name_col >= 0 ? t.rows[i][name_col] : std::to_string(i + 1));
        std::vector<double> row; for (int c : m.col_index) row.push_back(to_num(t.rows[i][c])); m.v.push_back(row);
    }
    return m;
}
static void put_back(Table& t, const NumMatrix& m) {
    for (size_t i = 0; i < m.v.size(); ++i) for (size_t j = 0; j < m.cols.size(); ++j) { std::ostringstream o; o << std::setprecision(8) << m.v[i][j]; t.rows[i][m.col_index[j]] = o.str(); }
}
static void show_matrix(const NumMatrix& m, size_t rows = 5) {
    std::cout << std::left << std::setw(10) << ""; for (auto& c : m.cols) std::cout << std::right << std::setw(12) << c; std::cout << "\n";
    for (size_t i = 0; i < m.v.size() && i < rows; ++i) { std::cout << std::left << std::setw(10) << m.rows[i]; for (double x : m.v[i]) std::cout << std::right << std::setw(12) << std::setprecision(5) << x; std::cout << "\n"; }
}`);

export const OMICS: Entry[] = [
  O("cpm", ["(convert|normali(s|z)e) (the )?counts to (cpm|counts per million)", "counts per million", "cpm normali(s|z)(e|ation)"], "Convert the counts to CPM",
    { py: R`m = numeric_matrix({df})
{df}[m.columns] = (m / m.sum(axis=0) * 1e6).values
print("library sizes:", m.sum(axis=0).astype(int).to_dict())
print({df}.head().to_string())`,
      r: R`m <- numeric_matrix({df}); cat("library sizes:", paste(colnames(m), colSums(m), sep = "=", collapse = " "), "\n")
{df}[colnames(m)] <- sweep(m, 2, colSums(m), "/") * 1e6
print(head({df}))`,
      cpp: R`{ auto m = numeric_matrix({df}); std::cout << "library sizes:";
  for (size_t j = 0; j < m.cols.size(); ++j) { double tot = 0; for (auto& r : m.v) tot += r[j]; std::cout << " " << m.cols[j] << "=" << (long long)tot; for (auto& r : m.v) r[j] = r[j] / tot * 1e6; }
  std::cout << "\n"; put_back({df}, m); show_matrix(m); }` }),
  O("log2", ["log2(-| )transform (the )?(counts|values|data|matrix|table)", "take (the )?log2 of (the )?(counts|values|data)"], "Log2 transform the counts",
    { py: R`m = numeric_matrix({df})
{df}[m.columns] = np.log2(m + 1).values
print("log2(x + 1) applied to", len(m.columns), "columns")
print({df}.head().round(3).to_string())`,
      r: R`m <- numeric_matrix({df}); {df}[colnames(m)] <- log2(m + 1)
cat("log2(x + 1) applied to", ncol(m), "columns\n"); print(head({df}), digits = 4)`,
      cpp: R`{ auto m = numeric_matrix({df}); for (auto& r : m.v) for (auto& x : r) x = std::log2(x + 1); put_back({df}, m);
  std::cout << "log2(x + 1) applied to " << m.cols.size() << " columns\n"; show_matrix(m); }` }),
  O("quantile_norm", ["quantile(-| )normali(s|z)e (the )?(counts|values|data|samples|matrix|table)", "quantile normali(s|z)ation"], "Quantile normalize the values",
    { py: R`m = numeric_matrix({df})
ranks = m.rank(method="first").astype(int) - 1
mean_sorted = np.sort(m.values, axis=0).mean(axis=1)
{df}[m.columns] = np.column_stack([mean_sorted[ranks[c].values] for c in m.columns])
print("every column now has the same distribution; first rows:")
print({df}.head().round(3).to_string())`,
      r: R`m <- numeric_matrix({df}); r <- apply(m, 2, rank, ties.method = "first"); means <- rowMeans(apply(m, 2, sort))
{df}[colnames(m)] <- apply(r, 2, function(i) means[i])
cat("every column now has the same distribution; first rows:\n"); print(head({df}), digits = 4)`,
      cpp: R`{ auto m = numeric_matrix({df}); size_t n = m.v.size(), k = m.cols.size(); std::vector<double> mean_sorted(n, 0.0);
  std::vector<std::vector<size_t>> order(k);
  for (size_t j = 0; j < k; ++j) { std::vector<size_t> o(n); for (size_t i = 0; i < n; ++i) o[i] = i;
    std::stable_sort(o.begin(), o.end(), [&](size_t a, size_t b) { return m.v[a][j] < m.v[b][j]; }); for (size_t r = 0; r < n; ++r) mean_sorted[r] += m.v[o[r]][j] / k; order[j] = o; }
  for (size_t j = 0; j < k; ++j) for (size_t r = 0; r < n; ++r) m.v[order[j][r]][j] = mean_sorted[r];
  put_back({df}, m); std::cout << "every column now has the same distribution; first rows:\n"; show_matrix(m); }` }),
  O("zscore_rows", ["z-?score (each|every|the) (gene|row|feature|taxon)s?", "scale (each|every|the) (gene|row|feature)s?( to z-?scores)?", "standardi(s|z)e (each|every|the) (gene|row|feature)s?"], "Z-score each gene",
    { py: R`m = numeric_matrix({df})
z = m.sub(m.mean(axis=1), axis=0).div(m.std(axis=1).replace(0, np.nan), axis=0)
{df}[m.columns] = z.values
print({df}.head().round(3).to_string())`,
      r: R`m <- numeric_matrix({df}); s <- apply(m, 1, sd); s[s == 0] <- NA
{df}[colnames(m)] <- (m - rowMeans(m)) / s
print(head({df}), digits = 4)`,
      cpp: R`{ auto m = numeric_matrix({df}); for (auto& r : m.v) { double mu = 0, ss = 0; for (double x : r) mu += x; mu /= r.size(); for (double x : r) ss += (x - mu) * (x - mu);
    double sd = std::sqrt(ss / (r.size() - 1)); for (auto& x : r) x = sd > 0 ? (x - mu) / sd : NAN; }
  put_back({df}, m); show_matrix(m); }` }),
  O("filter_low", ["keep (the )?(genes|rows|features|taxa|peaks) with at least {n} (counts|reads) in (at least )?{k} samples", "(remove|drop) (the )?low(-| )count (genes|rows|features|taxa)"], "Keep the genes with at least 10 counts in 3 samples",
    { py: R`m = numeric_matrix({df})
keep = ((m >= {n}).sum(axis=1) >= {k}).values
print(int(keep.sum()), "of", len(m), "rows kept")
{df} = {df}[keep]`,
      r: R`m <- numeric_matrix({df}); keep <- rowSums(m >= {n}) >= {k}
cat(sum(keep), "of", nrow(m), "rows kept\n"); {df} <- {df}[keep, ]`,
      cpp: R`{ auto m = numeric_matrix({df}); std::vector<std::vector<std::string>> kept;
  for (size_t i = 0; i < m.v.size(); ++i) { int c = 0; for (double x : m.v[i]) c += x >= {n}; if (c >= {k}) kept.push_back({df}.rows[i]); }
  std::cout << kept.size() << " of " << m.v.size() << " rows kept\n"; {df}.rows = kept; }` },
    { slots: { n: "num", k: "int" }, defaults: { n: "10", k: "2" } }),
  O("top_var", ["keep (the |only the )?{n} most variable (genes|rows|features|taxa)", "top {n} most variable (genes|rows|features)"], "Keep the 50 most variable genes",
    { py: R`m = numeric_matrix({df})
order = np.argsort(-m.var(axis=1).values)[:{n}]
{df} = {df}.iloc[np.sort(order)]
print("kept the", len({df}), "rows with the highest variance")`,
      r: R`m <- numeric_matrix({df}); keep <- sort(order(apply(m, 1, var), decreasing = TRUE)[seq_len(min({n}, nrow(m)))])
{df} <- {df}[keep, ]; cat("kept the", nrow({df}), "rows with the highest variance\n")`,
      cpp: R`{ auto m = numeric_matrix({df}); std::vector<std::pair<double, size_t>> var;
  for (size_t i = 0; i < m.v.size(); ++i) { double mu = 0, ss = 0; for (double x : m.v[i]) mu += x; mu /= m.v[i].size(); for (double x : m.v[i]) ss += (x - mu) * (x - mu); var.push_back({-ss, i}); }
  std::sort(var.begin(), var.end()); std::vector<size_t> keep; for (size_t r = 0; r < var.size() && r < (size_t){n}; ++r) keep.push_back(var[r].second);
  std::sort(keep.begin(), keep.end()); std::vector<std::vector<std::string>> rows; for (size_t i : keep) rows.push_back({df}.rows[i]);
  {df}.rows = rows; std::cout << "kept the " << rows.size() << " rows with the highest variance\n"; }` },
    { slots: { n: "int" } }),
  O("alpha_div", ["alpha diversity( of (each|every|the) samples?)?", "shannon (diversity|index)( of (each|every|the) samples?)?", "(simpson|species) (diversity|richness)( of (each|every|the) samples?)?", "diversity of (each|every|the) samples?"], "Alpha diversity of each sample",
    { py: R`m = numeric_matrix({df})
p = m / m.sum(axis=0)
logs = np.log(p.where(p > 0))
shannon = -(p * logs).sum(axis=0)
richness = (m > 0).sum(axis=0)
out = pd.DataFrame({"richness": richness, "shannon": shannon, "simpson": 1 - (p ** 2).sum(axis=0), "evenness": shannon / np.log(richness.where(richness > 1))})
print(out.round(4).to_string())`,
      r: R`m <- numeric_matrix({df}); p <- sweep(m, 2, colSums(m), "/")
shannon <- -colSums(ifelse(p > 0, p * log(p), 0)); richness <- colSums(m > 0)
print(round(data.frame(richness = richness, shannon = shannon, simpson = 1 - colSums(p^2), evenness = shannon / log(ifelse(richness > 1, richness, NA))), 4))`,
      cpp: R`{ auto m = numeric_matrix({df}); std::cout << std::left << std::setw(10) << "" << std::right << std::setw(10) << "richness" << std::setw(10) << "shannon" << std::setw(10) << "simpson" << std::setw(10) << "evenness" << "\n";
  for (size_t j = 0; j < m.cols.size(); ++j) { double tot = 0; int rich = 0; for (auto& r : m.v) { tot += r[j]; rich += r[j] > 0; }
    double h = 0, simp = 0; for (auto& r : m.v) { double p = r[j] / tot; if (p > 0) h -= p * std::log(p); simp += p * p; }
    std::cout << std::left << std::setw(10) << m.cols[j] << std::right << std::fixed << std::setprecision(4) << std::setw(10) << rich << std::setw(10) << h << std::setw(10) << 1 - simp << std::setw(10) << (rich > 1 ? h / std::log((double)rich) : NAN) << std::defaultfloat << "\n"; } }` }),
  O("bray", ["bray(-| )curtis( distances?| dissimilarit(y|ies))?( between (the )?samples)?", "beta diversity( between (the )?samples)?"], "Bray-Curtis distances between the samples",
    { py: R`m = numeric_matrix({df}).T
d = pd.DataFrame([[np.abs(m.loc[a] - m.loc[b]).sum() / (m.loc[a] + m.loc[b]).sum() for b in m.index] for a in m.index], index=m.index, columns=m.index)
print(d.round(4).to_string())`,
      r: R`m <- t(numeric_matrix({df})); n <- nrow(m)
d <- matrix(0, n, n, dimnames = list(rownames(m), rownames(m)))
for (i in seq_len(n)) for (j in seq_len(n)) d[i, j] <- sum(abs(m[i, ] - m[j, ])) / sum(m[i, ] + m[j, ])
print(round(d, 4))`,
      cpp: R`{ auto m = numeric_matrix({df}); size_t k = m.cols.size(); std::cout << std::setw(8) << ""; for (auto& c : m.cols) std::cout << std::setw(9) << c; std::cout << "\n";
  for (size_t a = 0; a < k; ++a) { std::cout << std::setw(8) << m.cols[a]; for (size_t b = 0; b < k; ++b) { double num = 0, den = 0; for (auto& r : m.v) { num += std::fabs(r[a] - r[b]); den += r[a] + r[b]; }
      std::cout << std::setw(9) << std::fixed << std::setprecision(4) << num / den << std::defaultfloat; } std::cout << "\n"; } }` }),
  O("sample_corr", ["correlation (between|of|among) (the )?samples", "sample(-| )(to(-| )sample )?correlations?"], "Correlation between the samples",
    { py: R`m = numeric_matrix({df})
print(m.corr(method="pearson").round(3).to_string())`,
      r: R`print(round(cor(numeric_matrix({df})), 3))`,
      cpp: R`{ auto m = numeric_matrix({df}); size_t k = m.cols.size(), n = m.v.size(); std::cout << std::setw(8) << ""; for (auto& c : m.cols) std::cout << std::setw(8) << c; std::cout << "\n";
  for (size_t a = 0; a < k; ++a) { std::cout << std::setw(8) << m.cols[a]; for (size_t b = 0; b < k; ++b) { double ma = 0, mb = 0; for (auto& r : m.v) { ma += r[a]; mb += r[b]; } ma /= n; mb /= n;
      double sab = 0, saa = 0, sbb = 0; for (auto& r : m.v) { sab += (r[a] - ma) * (r[b] - mb); saa += (r[a] - ma) * (r[a] - ma); sbb += (r[b] - mb) * (r[b] - mb); }
      std::cout << std::setw(8) << std::fixed << std::setprecision(3) << sab / std::sqrt(saa * sbb) << std::defaultfloat; } std::cout << "\n"; } }` }),
  O("sample_tree", ["cluster (the )?samples", "(dendrogram|hierarchical clustering) of (the )?samples", "sample (dendrogram|tree)"], "Cluster the samples",
    { py: R`from scipy.cluster.hierarchy import linkage, dendrogram
from scipy.spatial.distance import squareform
m = numeric_matrix({df})
dist = 1 - m.corr().values
np.fill_diagonal(dist, 0)
tree = linkage(squareform(dist, checks=False), method="average")
plt.figure(figsize=(7, 4))
dendrogram(tree, labels=list(m.columns))
plt.ylabel("1 - Pearson correlation")
plt.tight_layout()
plt.savefig("sample_tree.png", dpi=150)
plt.close()
print("Saved plot to sample_tree.png")`,
      r: R`m <- numeric_matrix({df}); tree <- hclust(as.dist(1 - cor(m)), method = "average")
png("sample_tree.png", width = 1050, height = 600, res = 150); plot(tree, main = "", xlab = "", sub = "", ylab = "1 - Pearson correlation"); invisible(dev.off())
cat("Saved plot to sample_tree.png\n")` },
    { pyImports: ["import numpy as np", "import pandas as pd", ...PLT], pyPkgs: ["numpy", "pandas", "scipy", "matplotlib"] }),
  ...(["tsne", "umap"] as const).map((kind): Entry => {
    const name = kind === "tsne" ? "t-SNE" : "UMAP";
    const pyFit = kind === "tsne"
      ? `from sklearn.manifold import TSNE\nxy = TSNE(n_components=2, perplexity=min(30, (len(d) - 1) / 3), random_state=1).fit_transform(z.values)`
      : `import umap\nxy = umap.UMAP(n_neighbors=min(15, len(d) - 1), random_state=1).fit_transform(z.values)`;
    const rFit = kind === "tsne"
      ? `library(Rtsne)\nxy <- Rtsne(z, perplexity = min(30, floor((nrow(d) - 1) / 3)), check_duplicates = FALSE)$Y`
      : `library(umap)\nxy <- umap(z, n_neighbors = min(15, nrow(d) - 1))$layout`;
    const py = (hasG: boolean) => `d = {df}.dropna(subset={cols})
z = (d[{cols}] - d[{cols}].mean()) / d[{cols}].std()
${pyFit}
plt.figure(figsize=(6.5, 5))
` + (hasG ? `for name, idx in pd.Series(range(len(d))).groupby(d[{g}].astype(str).values):
    plt.scatter(xy[idx.values, 0], xy[idx.values, 1], s=18, label=name)
plt.legend(fontsize=8)
` : `plt.scatter(xy[:, 0], xy[:, 1], s=18)
`) + `plt.xlabel("${name} 1"); plt.ylabel("${name} 2")
plt.tight_layout()
plt.savefig("${kind}.png", dpi=150)
plt.close()
print("Saved plot to ${kind}.png")`;
    const r = (hasG: boolean) => `d <- {df}[complete.cases({df}[{cols}]), ]; z <- scale(as.matrix(d[{cols}])); set.seed(1)
${rFit}
grp <- ${hasG ? "factor(d[[{g}]])" : `factor(rep("all", nrow(d)))`}
png("${kind}.png", width = 975, height = 750, res = 150)
plot(xy, col = as.integer(grp), pch = 19, cex = 0.6, xlab = "${name} 1", ylab = "${name} 2")
${hasG ? `legend("topright", legend = levels(grp), col = seq_along(levels(grp)), pch = 19, cex = 0.7)\n` : ""}invisible(dev.off())
cat("Saved plot to ${kind}.png\\n")`;
    const words = kind === "tsne" ? "t-?sne" : "umap";
    return O(kind + "_plot", [`${words} (plot )?of {cols}( colou?red by {g})?`, `${words} (plot )?of {cols} by {g}`], `${name} plot of a, b and c colored by group`, {},
      { slots: { cols: "cols", g: "col" }, optional: ["g"], pyImports: ["import numpy as np", "import pandas as pd", ...PLT],
        pyPkgs: ["numpy", "pandas", kind === "tsne" ? "scikit-learn" : "umap-learn", "matplotlib"], rPkgs: [kind === "tsne" ? "Rtsne" : "umap"], pyHelpers: [], rHelpers: [],
        fn: { python: (slots) => py(!!slots.g), r: (slots) => r(!!slots.g) } });
  }),
];

// ---------------------------------------------------------------- community composition (samples = number columns; groups from a design file)
OMICS.push(
  O("rel_abundance", ["(stacked )?bar (chart|plot) of (the )?relative abundances?( of the top {n})?", "relative abundance (bar )?(chart|plot)( of the top {n})?", "composition (bar )?(chart|plot)( of the top {n})?"], "Stacked bar chart of the relative abundance of the top 8",
    { py: R`import matplotlib.pyplot as plt
m = numeric_matrix({df})
rel = m / m.sum(axis=0) * 100
top = rel.mean(axis=1).sort_values(ascending=False).index[:{n}]
shown = rel.loc[top]
shown.loc["Other"] = 100 - shown.sum(axis=0)
print(shown.round(2).to_string())
ax = shown.T.plot(kind="bar", stacked=True, figsize=(8, 4.5), width=0.85, colormap="tab20")
ax.set_ylabel("relative abundance (%)"); ax.legend(bbox_to_anchor=(1.02, 1), loc="upper left", fontsize=7)
plt.tight_layout(); plt.savefig("relative_abundance.png", dpi=150); plt.close()
print("Saved plot to relative_abundance.png")`,
      r: R`m <- numeric_matrix({df}); rel <- sweep(m, 2, colSums(m), "/") * 100
top <- names(sort(rowMeans(rel), decreasing = TRUE))[seq_len(min({n}, nrow(rel)))]; shown <- rel[top, , drop = FALSE]; shown <- rbind(shown, Other = 100 - colSums(shown))
print(round(shown, 2))
png("relative_abundance.png", width = 1350, height = 750, res = 150); par(mar = c(5, 4, 1, 9), xpd = TRUE)
barplot(shown, col = hcl.colors(nrow(shown), "Set 3"), ylab = "relative abundance (%)", las = 2, border = NA)
legend("topright", inset = c(-0.28, 0), legend = rownames(shown), fill = hcl.colors(nrow(shown), "Set 3"), cex = 0.6, bty = "n"); invisible(dev.off())
cat("Saved plot to relative_abundance.png\n")` },
    { slots: { n: "int" }, defaults: { n: "10" }, pyImports: ["import numpy as np", "import pandas as pd", "import matplotlib.pyplot as plt"], pyPkgs: ["numpy", "pandas", "matplotlib"] }),
  O("pcoa", ["pcoa( plot)?( of the samples)?( colou?red by {g} from {design})?", "principal coordinates( analysis| plot)?( of the samples)?( colou?red by {g} from {design})?"], "PCoA plot of the samples colored by condition from \"design.csv\"",
    {},
    { slots: { g: "var", design: "path" }, optional: ["g", "design"], pyImports: ["import numpy as np", "import pandas as pd", "import matplotlib.pyplot as plt"], pyPkgs: ["numpy", "pandas", "matplotlib"],
      fn: {
        python: (sl) => R`m = numeric_matrix({df}).T
X = m.values.astype(float)
D = np.array([[np.abs(a - b).sum() / (a + b).sum() for b in X] for a in X])       # Bray-Curtis
n = len(D); J = np.eye(n) - np.ones((n, n)) / n
B = -0.5 * J @ (D ** 2) @ J
vals, vecs = np.linalg.eigh(B); order = np.argsort(vals)[::-1]; vals, vecs = vals[order], vecs[:, order]
pos = vals > 1e-10
coords = vecs[:, :2] * np.sqrt(vals[:2])
explained = 100 * vals[:2] / vals[pos].sum()
print(f"PCoA on Bray-Curtis: axis 1 {explained[0]:.1f}%, axis 2 {explained[1]:.1f}%")
plt.figure(figsize=(6, 5))
` + (sl.g ? R`groups = pd.read_csv({design}, index_col=0).loc[m.index, "{g:txt}"].astype(str)
for name in sorted(groups.unique()):
    sel = (groups == name).values
    plt.scatter(coords[sel, 0], coords[sel, 1], label=name)
plt.legend()
` : R`plt.scatter(coords[:, 0], coords[:, 1])
`) + R`for label, (x, y) in zip(m.index, coords):
    plt.annotate(label, (x, y), fontsize=7)
plt.xlabel(f"PCoA 1 ({explained[0]:.1f}%)"); plt.ylabel(f"PCoA 2 ({explained[1]:.1f}%)")
plt.tight_layout(); plt.savefig("pcoa.png", dpi=150); plt.close()
print("Saved plot to pcoa.png")`,
        r: (sl) => R`m <- t(numeric_matrix({df})); n <- nrow(m)
D <- matrix(0, n, n, dimnames = list(rownames(m), rownames(m))); for (i in seq_len(n)) for (j in seq_len(n)) D[i, j] <- sum(abs(m[i, ] - m[j, ])) / sum(m[i, ] + m[j, ])
pc <- cmdscale(D, k = 2, eig = TRUE); ev <- pc$eig[pc$eig > 1e-10]; explained <- 100 * pc$eig[1:2] / sum(ev)
cat(sprintf("PCoA on Bray-Curtis: axis 1 %.1f%%, axis 2 %.1f%%\n", explained[1], explained[2]))
` + (sl.g ? R`grp <- factor(read.csv({design}, row.names = 1)[rownames(m), "{g:txt}"])
` : R`grp <- factor(rep("all", n))
`) + R`png("pcoa.png", width = 900, height = 750, res = 150)
plot(pc$points, col = as.integer(grp), pch = 19, xlab = sprintf("PCoA 1 (%.1f%%)", explained[1]), ylab = sprintf("PCoA 2 (%.1f%%)", explained[2]))
text(pc$points, labels = rownames(m), pos = 3, cex = 0.6)
` + (sl.g ? R`legend("topright", legend = levels(grp), col = seq_along(levels(grp)), pch = 19, cex = 0.8)
` : "") + R`invisible(dev.off()); cat("Saved plot to pcoa.png\n")`,
      } }),
  O("permanova", ["permanova (of the samples )?by {g} (from|in) {design}( with {k} permutations)?", "(adonis|permutational anova) (of the samples )?by {g} (from|in) {design}"], "PERMANOVA of the samples by condition from \"design.csv\"",
    { py: R`m = numeric_matrix({df}).T
X = m.values.astype(float)
D = np.array([[np.abs(a - b).sum() / (a + b).sum() for b in X] for a in X])
groups = pd.read_csv({design}, index_col=0).loc[m.index, "{g:txt}"].astype(str).values
def pseudo_f(labels):
    n, levels = len(labels), np.unique(labels)
    ss_total = (D[np.triu_indices(n, 1)] ** 2).sum() / n
    ss_within = sum((D[np.ix_(labels == l, labels == l)][np.triu_indices((labels == l).sum(), 1)] ** 2).sum() / (labels == l).sum() for l in levels)
    a = len(levels)
    return ((ss_total - ss_within) / (a - 1)) / (ss_within / (n - a)), (ss_total - ss_within) / ss_total
F, r2 = pseudo_f(groups)
rng = np.random.default_rng(1)
perms = [pseudo_f(rng.permutation(groups))[0] for _ in range({k})]
p = (1 + sum(f >= F for f in perms)) / ({k} + 1)
print(f"PERMANOVA on Bray-Curtis by {g:txt}: pseudo-F = {F:.4f}, R^2 = {r2:.4f}, p = {p:.4f} ({k} permutations; p varies a little between runs and languages)")`,
      r: R`m <- t(numeric_matrix({df})); n <- nrow(m)
D <- matrix(0, n, n); for (i in seq_len(n)) for (j in seq_len(n)) D[i, j] <- sum(abs(m[i, ] - m[j, ])) / sum(m[i, ] + m[j, ])
groups <- as.character(read.csv({design}, row.names = 1)[rownames(m), "{g:txt}"])
pseudo_f <- function(lab) { lv <- unique(lab); sst <- sum(D[upper.tri(D)]^2) / n
  ssw <- sum(sapply(lv, function(l) { s <- D[lab == l, lab == l, drop = FALSE]; sum(s[upper.tri(s)]^2) / sum(lab == l) })); a <- length(lv)
  c(F = ((sst - ssw) / (a - 1)) / (ssw / (n - a)), R2 = (sst - ssw) / sst) }
obs <- pseudo_f(groups); set.seed(1); perms <- replicate({k}, pseudo_f(sample(groups))[["F"]]); p <- (1 + sum(perms >= obs[["F"]])) / ({k} + 1)
cat(sprintf("PERMANOVA on Bray-Curtis by {g:txt}: pseudo-F = %.4f, R^2 = %.4f, p = %.4f (%d permutations; p varies a little between runs and languages)\n", obs[["F"]], obs[["R2"]], p, {k}))` },
    { slots: { g: "var", design: "path", k: "int" }, defaults: { k: "999" } }),
);

OMICS.push(
  O("var_heatmap", ["(clustered )?heatmap of the {n} most variable (genes|rows|features|taxa)", "heatmap of the top {n} (genes|rows|features)( by variance)?"], "Heatmap of the 30 most variable genes",
    { py: R`import seaborn as sns
import matplotlib.pyplot as plt
m = numeric_matrix({df})
logged = m.values.min() >= 0 and m.values.max() > 50
m = np.log2(m + 1) if logged else m
top = m.loc[m.var(axis=1).sort_values(ascending=False).index[:{n}]]
z = top.sub(top.mean(axis=1), axis=0).div(top.std(axis=1).replace(0, 1), axis=0)
g = sns.clustermap(z, cmap="RdBu_r", center=0, figsize=(7, max(4, 0.2 * len(z) + 2)), yticklabels=len(z) <= 60)
g.savefig("variable_heatmap.png", dpi=150); plt.close()
print("rows scaled to z-scores" + (" after log2(x + 1)" if logged else "") + "; saved variable_heatmap.png")`,
      r: R`library(pheatmap)
m <- numeric_matrix({df}); if (min(m) >= 0 && max(m) > 50) m <- log2(m + 1)
top <- m[order(apply(m, 1, var), decreasing = TRUE)[seq_len(min({n}, nrow(m)))], , drop = FALSE]
pheatmap(top, scale = "row", color = colorRampPalette(c("steelblue", "white", "firebrick"))(100), show_rownames = nrow(top) <= 60, filename = "variable_heatmap.png", width = 7, height = max(4, 0.2 * nrow(top) + 2))
cat("rows scaled to z-scores; saved variable_heatmap.png\n")` },
    { slots: { n: "int" }, pyImports: ["import numpy as np", "import pandas as pd"], pyPkgs: ["numpy", "pandas", "seaborn", "matplotlib"], rPkgs: ["pheatmap"] }),
);

// ---------------------------------------------------------------- results tables and gene sets
const D = (id: string, patterns: string[], example: string, code: Pick<Entry, "py" | "r">, more: Partial<Entry> = {}): Entry =>
  ({ id, group: "Genes & multiple testing", patterns, example, out: "none", needsTable: true, why: WHY, pyImports: ["import numpy as np", "import pandas as pd"], pyPkgs: ["numpy", "pandas"], ...code, ...more });
helper("python", "gmt", R`def read_gmt(path):
    """Gene sets from a .gmt file: {set name: set of genes}."""
    sets = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) > 2:
                sets[parts[0]] = {g for g in parts[2:] if g}
    return sets`);
helper("r", "gmt", R`read_gmt <- function(path) {
  # gene sets from a .gmt file: named list of gene vectors
  lines <- strsplit(readLines(path, warn = FALSE), "\t", fixed = TRUE)
  lines <- lines[lengths(lines) > 2]
  setNames(lapply(lines, function(x) unique(x[-(1:2)][nzchar(x[-(1:2)])])), vapply(lines, "[", "", 1))
}`);
OMICS.push(
  D("sig_genes", ["keep (the )?significant (genes|rows|features) with {p} (below|under|less than|<) {a} and (absolute )?{fc} (above|over|greater than|>) {b}", "keep (the )?significant (genes|rows|features) with {p} (below|under|less than|<) {a}"], "Keep the significant genes with padj below 0.05 and log2fc above 1",
    {},
    { slots: { p: "col", a: "num", fc: "col", b: "num" }, optional: ["fc", "b"],
      fn: {
        python: (sl) => sl.fc ? R`n = len({df})
{df} = {df}[({df}[{p}] < {a}) & ({df}[{fc}].abs() > {b})]
print(len({df}), "of", n, "rows are significant:", ({df}[{fc}] > 0).sum(), "up,", ({df}[{fc}] < 0).sum(), "down")` : R`n = len({df})
{df} = {df}[{df}[{p}] < {a}]
print(len({df}), "of", n, "rows are significant")`,
        r: (sl) => sl.fc ? R`n <- nrow({df}); {df} <- {df}[!is.na({df}[[{p}]]) & {df}[[{p}]] < {a} & abs({df}[[{fc}]]) > {b}, ]
cat(nrow({df}), "of", n, "rows are significant:", sum({df}[[{fc}]] > 0), "up,", sum({df}[[{fc}]] < 0), "down\n")` : R`n <- nrow({df}); {df} <- {df}[!is.na({df}[[{p}]]) & {df}[[{p}]] < {a}, ]
cat(nrow({df}), "of", n, "rows are significant\n")`,
      } }),
  D("ma_plot", ["ma plot (of|for|with) {fc} (and|against|over) {mean}"], "MA plot of log2fc and baseMean",
    { py: R`import matplotlib.pyplot as plt
d = {df}[[{fc}, {mean}]].dropna()
plt.figure(figsize=(6.5, 4.5))
plt.scatter(np.log10(d[{mean}].clip(lower=1e-3)), d[{fc}], s=8, alpha=0.6)
plt.axhline(0, color="grey")
plt.xlabel("log10 {mean:txt}"); plt.ylabel("{fc:txt}")
plt.tight_layout()
plt.savefig("ma_plot.png", dpi=150)
plt.close()
print("Saved plot to ma_plot.png")`,
      r: R`d <- na.omit({df}[c({fc}, {mean})])
png("ma_plot.png", width = 975, height = 675, res = 150); plot(log10(pmax(d[[{mean}]], 1e-3)), d[[{fc}]], pch = 19, cex = 0.4, xlab = "log10 {mean:txt}", ylab = "{fc:txt}"); abline(h = 0, col = "grey"); invisible(dev.off())
cat("Saved plot to ma_plot.png\n")` },
    { slots: { fc: "col", mean: "col" }, pyPkgs: ["numpy", "pandas", "matplotlib"] }),
  D("ora", ["(gene set |pathway )?enrichment (of|for) (the genes in )?{genes} (in|against|using) (the gene sets (in|from) )?{gmt}", "over(-| )representation (analysis )?(of|for) {genes} (in|against|using) {gmt}"], "Enrichment of gene in \"sets.gmt\"",
    { py: R`from scipy import stats
sets = read_gmt({gmt})
universe = set().union(*sets.values())
mine = set({df}[{genes}].dropna().astype(str)) & universe
N, n = len(universe), len(mine)
rows = []
for name, members in sets.items():
    k = len(members & mine)
    rows.append((name, len(members), k, stats.hypergeom.sf(k - 1, N, len(members), n)))
res = pd.DataFrame(rows, columns=["set", "size", "overlap", "p"]).sort_values("p")
ranked = res["p"].values * len(res) / (np.arange(len(res)) + 1)
res["FDR"] = np.minimum(1, np.minimum.accumulate(ranked[::-1])[::-1])
print(n, "of your genes are in the", N, "genes of", len(sets), "sets")
print(res.head(15).round(6).to_string(index=False))
res.to_csv("enrichment.csv", index=False)
print("saved enrichment.csv")`,
      r: R`sets <- read_gmt({gmt}); universe <- unique(unlist(sets)); mine <- intersect(unique(as.character(na.omit({df}[[{genes}]]))), universe)
N <- length(universe); n <- length(mine)
res <- data.frame(set = names(sets), size = lengths(sets), overlap = vapply(sets, function(s) length(intersect(s, mine)), 0L), row.names = NULL)
res$p <- phyper(res$overlap - 1, res$size, N - res$size, n, lower.tail = FALSE)
res <- res[order(res$p), ]; res$FDR <- p.adjust(res$p, "BH")
cat(n, "of your genes are in the", N, "genes of", length(sets), "sets\n"); print(head(res, 15), row.names = FALSE, digits = 4)
write.csv(res, "enrichment.csv", row.names = FALSE); cat("saved enrichment.csv\n")` },
    { slots: { genes: "col", gmt: "path" }, pyHelpers: ["gmt"], rHelpers: ["gmt"], pyPkgs: ["numpy", "pandas", "scipy"] }),
  D("limma", ["limma (differential expression )?(of|for|from) {counts} with (the )?(groups|conditions|samples) (from|in) {design} (column|by|using) {g}"], "Limma of \"counts.csv\" with groups from \"design.csv\" column condition",
    { r: R`suppressMessages({ library(limma); library(edgeR) })
counts <- as.matrix(read.csv({counts}, row.names = 1, check.names = FALSE))
design_table <- read.csv({design}, row.names = 1)[colnames(counts), , drop = FALSE]
group <- factor(design_table[["{g:txt}"]])
y <- calcNormFactors(DGEList(counts))
keep <- filterByExpr(y, group = group); y <- y[keep, , keep.lib.sizes = FALSE]
mm <- model.matrix(~ group)
fit <- eBayes(lmFit(voom(y, mm), mm))
res <- topTable(fit, coef = 2, number = Inf)
write.csv(data.frame(gene = rownames(res), res), "limma_results.csv", row.names = FALSE)
cat(sum(res$adj.P.Val < 0.05), "genes with adjusted p < 0.05 (", levels(group)[2], "vs", levels(group)[1], "); saved limma_results.csv\n")
print(head(res, 10), digits = 4)` },
    { slots: { counts: "path", design: "path", g: "var" }, needsTable: false, rPkgs: ["bioc:limma", "bioc:edgeR"], why: "limma-voom is an R (Bioconductor) method; switch the language to R, or use \"Differential expression of …\" (DESeq2) in Python." }),
);
