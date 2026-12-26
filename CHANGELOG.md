# Changelog

## 0.19.0 (in progress)
- **Ten one-column summary sentences** in Python, R, C++ and PowerShell: coefficient of variation, standard error, geometric mean, harmonic mean, interquartile range, median absolute deviation, skewness, kurtosis, range and mode (`Skewness of gc`, `Mode of tissue`, …). All four languages give the same numbers.

## 0.18.0
- **C++ for the file, program, system and network sentences** (zip, run a program, time it, save its output, PATH search, environment variables, disk space, services, network checks, …). Standard C++ does what it can; steps with no standard API (zip files, services, network tests) run a small PowerShell script.
- **PowerShell**: hierarchical clustering (Ward linkage; same clusters as Python, R and C++) and Poisson regression (same coefficients and deviance as Python and R).
- Fixed: `run "analysis.py" with python` was read as a language switch instead of running the script.
- **FASTQ in PowerShell**: reading FASTQ files, mean quality per read, removing low-quality reads, quality per position and trimming reads with their qualities.
- **C++**: mean quality per read and removing low-quality reads.

## 0.17.0

- **PowerShell for 66 more math sentences**: number theory, list summaries, percentiles and quartiles, sequences and vectors, binomial/Poisson/normal probabilities, t and chi-square critical values, confidence intervals, complex numbers and sample-size planning. Each was checked against the Python output.
- **PowerShell for 31 table sentences**: computed columns (`Compute ratio = reads / 1000000`), recoding values, merging with another CSV by a key, filling missing values (mean, median, forward), converting to numbers, dropping missing rows, ranks, z-scores, keeping/dropping/renaming columns, moving averages, running totals, 0–1 rescaling, removing outliers, sums by group, top/bottom rows, removing duplicates, long and wide formats, random samples, Cohen's d, the Wilcoxon signed-rank test, Cramér's V and the Kolmogorov-Smirnov test.
- **PowerShell core statistics**: Shapiro-Wilk (also by group), Pearson, Spearman and Kendall correlation, Welch, paired and one-sample t-tests, Mann-Whitney U, Wilcoxon signed-rank, one-way ANOVA, chi-square (with Yates' correction for 2 x 2), linear, polynomial and logistic regression. Same numbers as SciPy and statsmodels.
- **Matrices in PowerShell**: typing a matrix, multiply, inverse, determinant, transpose, rank, eigenvalues and solving A x = b, plus identity/zero matrices, trace, powers, sums, scaling, Frobenius norm, outer products, Cholesky, QR, LU, singular values, condition number and the pseudo-inverse.
- **PowerShell algebra, calculus and gene sets**: Newton's method, bisection, area between curves, double integrals, Runge-Kutta for dy/dx, series sums, value tables, tangent lines, critical points, quadratic roots (complex too), parabola vertex, two linear equations, evaluating a formula, Bonferroni/Holm/FDR p-value adjustment and the hypergeometric enrichment test.
- **PowerShell count tables**: CPM, log2, row z-scores, quantile normalization, low-count filtering, the most variable genes, alpha diversity, Bray-Curtis distances and sample correlations.
- **Dates in PowerShell and C++**: converting a column to dates, keeping rows before/after a date and adding the year, month or weekday.
- **PowerShell models**: k-means clustering (k-means++ with 25 starts), principal components (Jacobi eigen-decomposition), bootstrap confidence intervals, two-way ANOVA with interaction, ANCOVA, Spearman correlation matrix, partial correlation, standardized regression coefficients, VIF, odds ratios with confidence intervals and fixed/random-effects meta-analysis.
- **PowerShell survival**: Kaplan-Meier tables, the log-rank test between groups and Cox regression (Efron ties, same estimates as lifelines).
- A new check stops PowerShell templates that spell one variable two ways (`$d` and `$D` are the same variable in PowerShell).
- **PowerShell lab curves**: standard curves with unknowns, 4-parameter dose-response, Michaelis-Menten and growth-rate fits, with a Levenberg-Marquardt fitter that gives the same estimates and standard errors as Python.
- **PowerShell genomics**: Hardy-Weinberg test per variant, coverage per chromosome, annotating rows with overlapping genes and the nearest gene/TSS distance from a GFF file.
- **PowerShell sequence tools**: longest ORF (loaded or typed sequences), duplicate sequences, length and GC summaries, amino-acid composition, codon usage, protein MW/pI/GRAVY and the primer check.
- **PowerShell group comparisons and agreement**: Tukey's HSD (studentized range by Gauss-Legendre quadrature, matching R's ptukey), Friedman, Fisher's exact (2 x 2), Dunn's test with Holm, repeated-measures ANOVA, intraclass correlation, Fleiss' kappa, Bland-Altman limits and the Mann-Kendall trend test with Sen's slope, all matching the Python numbers.
- **More C++**: codon usage, amino-acid composition, length and GC summaries, standard curves with unknowns, Shapiro-Wilk by group, Hardy-Weinberg per variant, coverage per chromosome, gene annotation and nearest gene from a GFF, insert sizes, MAPQ distribution, GFF attributes, INFO fields, genotype counts per sample and merging overlapping intervals; t and chi-square critical values, confidence intervals for a mean, removing outliers, the Wilcoxon signed-rank test, the Kolmogorov-Smirnov test, random row samples and values as a percent of control.
- The Kolmogorov-Smirnov p-value in C++ and PowerShell uses the exact distribution of D (Marsaglia, Tsang & Wang).
- **Crosstabs in PowerShell** now report the chi-square test and Cramer's V; interval and insert-size summaries add the median and SD.
- The C++ studentized range now integrates over the variance up to 100,000 degrees of freedom (it used the infinite-df formula above 5,000), so very large samples match R more closely.
- PowerShell tables are always printed 200 characters wide, so they don't come out empty when the script runs without a console window.
- Fixed: the PowerShell binomial test printed p = 0 (integer `Min` overload); PowerShell tables no longer use thousands separators that ran columns together.

## 0.16.0
- **C++ reshaping**: long and wide format, sums by group, top/bottom rows, duplicate removal, merging with another CSV/TSV file, recoding values, k-means clustering (k-means++ with 25 starts), linear discriminant analysis.
- **PowerShell statistics** with its own t, F and chi-square distributions: t-test report, one-way ANOVA, Welch ANOVA, eta squared, Kruskal-Wallis, goodness of fit, Levene, binomial test, McNemar, Cronbach's alpha, correlation matrix with p-values, quantile groups.

## 0.15.0
- **More C++**: quantile groups, partial correlation, VIF, full t-test and ANOVA reports, Tukey HSD (its own studentized range distribution, matching R), two-way ANOVA, ANCOVA, standardized regression, Poisson regression (IRLS), principal component analysis (Jacobi eigen decomposition), Ward hierarchical clustering, Kaplan-Meier by group with the log-rank test, Cox regression (Efron ties, matching R exactly), p-value adjustment, hypergeometric test.

## 0.14.0
- **More C++**: cleaning sentences, missing-row and column handling, ranks, z-scores, Kruskal-Wallis, Friedman, goodness of fit, binomial test, Cronbach's alpha, Levene's test, McNemar, Fisher's exact (2x2), Kaplan-Meier, computed columns.
- **C++ file and folder sentences** (copy, move, rename, delete, create, size, find, recent, count, folders, search, replace, prefix, extension, compare, lines, head, tail, current folder) with `std::filesystem`.
- Translate reads PowerShell system commands.

## 0.13.0
- **C++ reads BED, GFF/GTF and SAM** files, and does per-chromosome/strand/type counts, filters (PASS, quality, type, mapped, primary, mapping quality, region), interval lengths, Ti/Tv, variant types and mapping statistics.
- Nearest gene and distance to the TSS.
- **Annotation**: overlap variants, intervals, peaks or reads with the genes of a GFF/GTF file.
- Position frequency matrix with consensus and sequence logo; trend test (Kendall tau, Sen's slope).
- **Proteins**: molecular weight, isoelectric point, GRAVY and amino acid composition.
- **Restriction digests** of loaded sequences with 20 common enzymes.

## 0.12.0
- Sample sizes for two proportions and for a correlation; primer check; PowerShell Hardy-Weinberg; C++ meta-analysis; lab calculations sample; Windows PowerShell 5.1 alignment fix; R packages cached in the test runs.
- **Meta-analysis** (inverse-variance fixed effect, DerSimonian-Laird random effects, Q, I², forest plot) and **survival at a time point** by group.
- Translate reads ggplot2 code.
- **Community composition**: relative abundance bar charts, PCoA on Bray-Curtis, PERMANOVA.

## 0.11.0
- PowerShell: k-mers, six-frame translation, codon usage; alignment fixed for Windows PowerShell 5.1.
- **Hardy-Weinberg**: per-variant test from VCF genotypes (with alt allele frequency) and from typed genotype counts.
- **Sequence trees**: alignment-free k-mer distance tree (UPGMA) saved as Newick with a plot.
- C++ curve fitting (Levenberg-Marquardt) for Michaelis-Menten and dose-response; C++ and PowerShell delta-delta Ct.
- **Lab data analysis**: qPCR delta-delta Ct, PCR efficiency from a standard curve, dose-response curves (4PL, IC50/EC50), standard curves with unknowns, growth rate and doubling time, Michaelis-Menten fits, percent of control.
- **Coverage** of SAM/BED tables per chromosome with a depth plot.

## 0.10.0
- **Read QC plots**: quality per position, length distribution, GC distribution.
- **More statistics**: intraclass correlation (ICC 1,1 / 2,1 / 3,1), Fleiss' kappa, Cramér's V, eta and omega squared, regression diagnostic plots.
- **Cleaning data**: missing-value counts, filling with mean / median / a value / forward, lower- and uppercase, trimming, replacing values, numbers from text, text to numbers, dates (convert, filter by date, year / month / weekday), unique values, row numbers.
- **Lab calculations**: dilutions (C1V1 = C2V2), molarity, grams needed, buffer pH (Henderson–Hasselbalch), Michaelis–Menten rate, half-life and doubling time, hemocytometer counts, DNA copy number, A260 concentration (DNA, RNA, oligo), Beer–Lambert, rcf ↔ rpm, ligation insert mass, BMI. Python, R, C++ and PowerShell.
- **Any package function**: `Apply psych::describe to reads and gc` (R installs the package if needed), `Apply scipy.stats.skew to each of reads and gc` (Python).
- **Gene results**: significance filter, MA plot, offline gene set enrichment from `.gmt` files (hypergeometric test with FDR), limma-voom differential expression (R).
- **C++** now also does odds ratio / relative risk / NNT, diagnostic accuracy, Cohen's kappa, outliers, Bland–Altman limits, CPM, log2, quantile normalization, row z-scores, count filters, most variable rows, alpha diversity, Bray–Curtis and sample correlations.
- **PowerShell** now also does frequencies, descriptives, means by group, crosstabs, Cohen's kappa, odds ratio / relative risk, diagnostic accuracy and outliers.
- **Translate** reads more real code: pandas idioms, dplyr pipelines, base R `aggregate`/`tapply`, C++ `<algorithm>`/`<numeric>` calls, arrays and `printf`, Python/R list built-ins, Biopython and Biostrings.

## 0.9.0
- Welch and repeated-measures ANOVA, Dunn's test (Holm), Wilcoxon signed-rank, normality by group, outliers, bootstrap intervals, Cohen's kappa, Bland–Altman, odds ratio / relative risk / risk difference / NNT, sensitivity / specificity / predictive values / likelihood ratios, logistic odds ratios, moving averages, cumulative sums, 0–1 rescaling.

## 0.8.0
- Pairwise alignment (global and local), Hamming and edit distance.
- SAM files: mapping statistics, mapping quality, insert sizes, mapped / primary / quality filters; PowerShell reads VCF files.
- Omics tables: CPM, log2, quantile normalization, z-scores, count filters, alpha and beta diversity, sample clustering, t-SNE and UMAP plots.

## 0.7.0
- Sequence tools: N50, base composition, k-mers, motifs, ORFs, six-frame translation, codon usage, duplicates, read quality, trimming, splitting, renaming; sentences on a typed sequence.
- VCF, BED and GFF/GTF files as tables: per-chromosome counts, Ti/Tv, variant types, PASS and quality filters, INFO fields, genotypes, regions, interval lengths, merging, attributes, BED export.

## 0.6.0
- PowerShell output; file, program, system and network sentences; C++ with Microsoft's compiler; Translate (code → plain English, code → code); plots, machine learning, differential expression, reshaping.
