// Count / expression / abundance tables: rows are genes (or taxa, peaks, proteins), numeric columns are samples.
// The first text column (if any) names the rows.  Python: pandas.  R: data.frame.
import { Entry, helper } from "./core";

const R = String.raw;
const WHY = "These sentences are written for Python and R; switch the language to one of those.";
const O = (id: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "r">, more: Partial<Entry> = {}): Entry =>
  ({ id, group: "Omics & ecology tables", patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", needsTable: true, why: WHY,
     pyHelpers: ["numeric_matrix"], rHelpers: ["numeric_matrix"], pyImports: ["import numpy as np", "import pandas as pd"], pyPkgs: ["numpy", "pandas"], ...code, ...more });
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

export const OMICS: Entry[] = [
  O("cpm", ["(convert|normali(s|z)e) (the )?counts to (cpm|counts per million)", "counts per million", "cpm normali(s|z)(e|ation)"], "Convert the counts to CPM",
    { py: R`m = numeric_matrix({df})
{df}[m.columns] = (m / m.sum(axis=0) * 1e6).values
print("library sizes:", m.sum(axis=0).astype(int).to_dict())
print({df}.head().to_string())`,
      r: R`m <- numeric_matrix({df}); cat("library sizes:", paste(colnames(m), colSums(m), sep = "=", collapse = " "), "\n")
{df}[colnames(m)] <- sweep(m, 2, colSums(m), "/") * 1e6
print(head({df}))` }),
  O("log2", ["log2(-| )transform (the )?(counts|values|data|matrix|table)", "take (the )?log2 of (the )?(counts|values|data)"], "Log2 transform the counts",
    { py: R`m = numeric_matrix({df})
{df}[m.columns] = np.log2(m + 1).values
print("log2(x + 1) applied to", len(m.columns), "columns")
print({df}.head().round(3).to_string())`,
      r: R`m <- numeric_matrix({df}); {df}[colnames(m)] <- log2(m + 1)
cat("log2(x + 1) applied to", ncol(m), "columns\n"); print(head({df}), digits = 4)` }),
  O("quantile_norm", ["quantile(-| )normali(s|z)e (the )?(counts|values|data|samples|matrix|table)", "quantile normali(s|z)ation"], "Quantile normalize the values",
    { py: R`m = numeric_matrix({df})
ranks = m.rank(method="first").astype(int) - 1
mean_sorted = np.sort(m.values, axis=0).mean(axis=1)
{df}[m.columns] = np.column_stack([mean_sorted[ranks[c].values] for c in m.columns])
print("every column now has the same distribution; first rows:")
print({df}.head().round(3).to_string())`,
      r: R`m <- numeric_matrix({df}); r <- apply(m, 2, rank, ties.method = "first"); means <- rowMeans(apply(m, 2, sort))
{df}[colnames(m)] <- apply(r, 2, function(i) means[i])
cat("every column now has the same distribution; first rows:\n"); print(head({df}), digits = 4)` }),
  O("zscore_rows", ["z-?score (each|every|the) (gene|row|feature|taxon)s?", "scale (each|every|the) (gene|row|feature)s?( to z-?scores)?", "standardi(s|z)e (each|every|the) (gene|row|feature)s?"], "Z-score each gene",
    { py: R`m = numeric_matrix({df})
z = m.sub(m.mean(axis=1), axis=0).div(m.std(axis=1).replace(0, np.nan), axis=0)
{df}[m.columns] = z.values
print({df}.head().round(3).to_string())`,
      r: R`m <- numeric_matrix({df}); s <- apply(m, 1, sd); s[s == 0] <- NA
{df}[colnames(m)] <- (m - rowMeans(m)) / s
print(head({df}), digits = 4)` }),
  O("filter_low", ["keep (the )?(genes|rows|features|taxa|peaks) with at least {n} (counts|reads) in (at least )?{k} samples", "(remove|drop) (the )?low(-| )count (genes|rows|features|taxa)"], "Keep the genes with at least 10 counts in 3 samples",
    { py: R`m = numeric_matrix({df})
keep = ((m >= {n}).sum(axis=1) >= {k}).values
print(int(keep.sum()), "of", len(m), "rows kept")
{df} = {df}[keep]`,
      r: R`m <- numeric_matrix({df}); keep <- rowSums(m >= {n}) >= {k}
cat(sum(keep), "of", nrow(m), "rows kept\n"); {df} <- {df}[keep, ]` },
    { slots: { n: "num", k: "int" }, defaults: { n: "10", k: "2" } }),
  O("top_var", ["keep (the |only the )?{n} most variable (genes|rows|features|taxa)", "top {n} most variable (genes|rows|features)"], "Keep the 50 most variable genes",
    { py: R`m = numeric_matrix({df})
order = np.argsort(-m.var(axis=1).values)[:{n}]
{df} = {df}.iloc[np.sort(order)]
print("kept the", len({df}), "rows with the highest variance")`,
      r: R`m <- numeric_matrix({df}); keep <- sort(order(apply(m, 1, var), decreasing = TRUE)[seq_len(min({n}, nrow(m)))])
{df} <- {df}[keep, ]; cat("kept the", nrow({df}), "rows with the highest variance\n")` },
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
print(round(data.frame(richness = richness, shannon = shannon, simpson = 1 - colSums(p^2), evenness = shannon / log(ifelse(richness > 1, richness, NA))), 4))` }),
  O("bray", ["bray(-| )curtis( distances?| dissimilarit(y|ies))?( between (the )?samples)?", "beta diversity( between (the )?samples)?"], "Bray-Curtis distances between the samples",
    { py: R`m = numeric_matrix({df}).T
d = pd.DataFrame([[np.abs(m.loc[a] - m.loc[b]).sum() / (m.loc[a] + m.loc[b]).sum() for b in m.index] for a in m.index], index=m.index, columns=m.index)
print(d.round(4).to_string())`,
      r: R`m <- t(numeric_matrix({df})); n <- nrow(m)
d <- matrix(0, n, n, dimnames = list(rownames(m), rownames(m)))
for (i in seq_len(n)) for (j in seq_len(n)) d[i, j] <- sum(abs(m[i, ] - m[j, ])) / sum(m[i, ] + m[j, ])
print(round(d, 4))` }),
  O("sample_corr", ["correlation (between|of|among) (the )?samples", "sample(-| )(to(-| )sample )?correlations?"], "Correlation between the samples",
    { py: R`m = numeric_matrix({df})
print(m.corr(method="pearson").round(3).to_string())`,
      r: R`print(round(cor(numeric_matrix({df})), 3))` }),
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
