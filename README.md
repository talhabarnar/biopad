# BioPad

**A fast notepad that finds mistakes in your code and draws your bioinformatics files.**

BioPad is a lightweight text editor for Windows (Mac and Linux are planned). It opens files about as fast as a plain notepad and stays fast with thousands of tabs. It also does two things a notepad can't:

1. **Finds errors in code and offers fixes.** Paste or open Python, Java, C++, C, JavaScript, TypeScript, C#, Go, Rust, PHP, Ruby, Kotlin, Swift, Bash, JSON and more. Mistakes are underlined and listed in a Problems panel with a short explanation and one or more fixes. Hover a fix to see a before/after preview, then click to apply. *Deep check* (F7) also runs the real compiler or interpreter installed on your PC (python, javac, g++/clang, gcc, node, tsc, go, rustc).
2. **Shows bioinformatics data visually.** FASTA, FASTQ, SAM, VCF, BED, GFF/GTF, alignments, CSV/TSV and Newick trees get colour-coded text plus a Visual panel with charts and tracks. It also checks the file's format and offers fixes (for example quality/sequence length mismatches, unsorted VCFs, BED start > end, spaces instead of tabs).

3. **Turns plain English into Python.** Write instructions like *"Open the downloads folder. Read the csv file. Keep rows where tissue is liver. Plot a histogram of gc."* in a `.steps` file and BioPad writes the Python next to it, imports included. Click a sentence to see its code. Press **▶ Run** to run it with the Python on your PC.

![Code with problems and a fix preview](docs/code-fixes.jpg)

## Download

- **Windows:** go to [Releases](https://github.com/talhabarnar/biopad/releases) and download `BioPad_x.y.z_x64-setup.exe` (installer, no admin rights needed) or `BioPad-portable.exe` (runs without installing). Windows 10/11 already include the WebView2 runtime BioPad uses.
- **Try it in the browser:** https://talhabarnar.github.io/biopad/ (the web version can't save to disk in place or run Deep check, but everything else works).

The latest build from `main` is also available on the [Actions](https://github.com/talhabarnar/biopad/actions) page, under *Artifacts*. What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## Features

### Editor
- Opens files lazily: a tab is just a name until you look at it, so 10,000 tabs open in milliseconds. Only the visible tabs are drawn.
- <kbd>Ctrl</kbd>+<kbd>P</kbd> finds any tab by name, <kbd>Ctrl</kbd>+<kbd>Tab</kbd> cycles, middle-click closes.
- Opens whole folders, drag-and-drop, and gzip files (`reads.fastq.gz`) transparently.
- Big files (tens of MB) stay smooth: syntax colouring and checks only work on what's on screen.
- Session restore, light/dark theme, word wrap, multi-cursor, search & replace, code folding.
- Paste code into a new tab and BioPad detects the language.

### Code checks (offline, built in)
- Syntax errors in 20+ languages via [tree-sitter](https://tree-sitter.github.io/).
- Readable messages with fixes for common mistakes, for example:
  - **Python:** missing `:`, wrong indentation, `else if`, Python 2 `print`, `=` in conditions, `&&`/`||`, `true`/`null`, misspelt names (`pritn` → `print`), missing `self`.
  - **Java:** missing `;`, `string` → `String`, `System.out.prinln`, comparing strings with `==`, public class name vs file name.
  - **C/C++:** missing `;` (also after `class {}`), missing `#include`, `cout` without `std::`, `cin <<`/`cout >>`, `if (x = 5)`.
  - **JavaScript/TypeScript:** unclosed brackets, `==` vs `===`, misspelt `console`.
- **Fix all** (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>) applies the first fix of every error in one undoable step.
- Outline panel lists functions and classes.

### Plain English → Python, R, C++ or PowerShell
- Click **✎ English → Code** (or open/save a `.steps` file). Write one instruction per line; `#` lines are comments.
- The code appears in the side panel as you type, one commented block per sentence. Clicking a sentence highlights its code; clicking code jumps back to the sentence.
- **Pick the language** in the panel (Python, R, C++ or PowerShell), or write it in the text: `Do it in R`, `Do it in C++`, `Do it in PowerShell`, `Do it in Python`. A sentence can also end with `… in R`.
- **📖 Dictionary** lists every sentence it understands (about 545, grouped and searchable); click one to add it to your text. The same list is in [DICTIONARY.md](DICTIONARY.md).
- The dictionary is data: each entry is a sentence pattern with slots (numbers, formulas, lists, matrices, names) and the code for each language, in `src/nl/dict/`. New sentences are added there without touching the parser.
- It is a fixed grammar, not AI: no thinking, no internet, and the same sentences always give the same code. A sentence it doesn't understand is underlined with suggested phrasings and becomes a `TODO` comment instead of a guess.

What you can write:

| Area | Examples |
|---|---|
| Files & data | `Open the downloads folder` · `Load a.csv` · `Read the fasta file` · `Take the file name from the command line` · `Use the example data` · `Load the iris data` |
| Tables | `Show the first 5 rows` · `Summarize the data` · `Count rows by tissue` · `Keep rows where reads > 1000000` · `Sort by reads descending` · `Calculate the mean of gc` |
| Sequences | `Keep sequences longer than 500` · `Calculate the GC content of each sequence` · `Reverse complement each sequence` · `Translate each sequence` |
| Sequence tools | **On FASTA/FASTQ:** `N50 of the sequences` (with L50, total and mean length) · `Base composition of the sequences` · `Count k-mers of length 4` · `Find the motif "GAATTC"` (both strands) · `Longest ORF of each sequence` · `Translate each sequence in all six frames` · `Codon usage of the sequences` · `Protein statistics of each sequence` (length, molecular weight, pI, GRAVY) · `Amino acid composition of the proteins` · `Digest the sequences with EcoRI and BamHI` (cut sites and fragment sizes, 20 common enzymes) · `Position frequency matrix of the sequences` (consensus, information content, sequence logo) · `Build a tree of the sequences` (alignment-free k-mer UPGMA tree, Newick file and plot) · `Find duplicate sequences` · `Remove duplicate sequences` · `Remove sequences with ambiguous bases` · `Trim the reads to 50 bases` · `Quality per position` (per-base quality plot) · `Sequence length distribution` · `GC content distribution` · `Mean quality of each read` · `Remove reads with a mean quality below 20` · `Split the sequences into files of 100 sequences` · `Add the prefix "sampleA_" to each sequence name` · **On a sequence you type:** `Reverse complement of ATGCGTTA` · `GC content of …` · `Translate ATGGCCATTGTAATGGGCCGCTGA` · `Melting temperature of AGCTTAGCTAGGCTAGCA` · `Molecular weight of …` · `Check the primer AGCTTAGCTAGGCTAGCAGT` (length, GC, Tm, GC clamp, runs, self-complementarity) · `Transcribe …` · `Complement of …` · `Count the bases in …` · `Longest ORF in …` · **Two sequences:** `Align GATTACA and GCATGCA` (global) · `Local alignment of … and …` · `Hamming distance between … and …` · `Edit distance between … and …` |
| VCF, BED, GFF, SAM | `Read "calls.vcf"` · `Read "peaks.bed"` · `Read "genes.gff3"` (GTF too) · `Count the variants per chromosome` · `Transition/transversion ratio` · `Count the variant types` · `Keep only the PASS variants` · `Keep the variants with a quality of at least 30` · `Extract DP from the INFO column` · `Count the genotypes per sample` · `Hardy-Weinberg test for each variant` (alt allele frequency, chi-square) · `Annotate the variants with the genes from "genes.gff3"` (also intervals, peaks, reads) · `Nearest gene to each peak from "genes.gff3"` (strand-aware distance to the TSS) · `Keep the variants on chr1 between 10000 and 50000` · `Count the features by type` · `Keep only the gene features` · `Extract gene_id from the attributes` · `Count the features per strand` · `Total length of the intervals` · `Merge the overlapping intervals` · `Save the features as a BED file "genes.bed"` · **SAM:** `Read "aligned.sam"` · `Mapping statistics` (flagstat) · `Count the reads per chromosome` · `Keep only the mapped reads` · `Keep only the primary alignments` · `Keep the reads with a mapping quality of at least 30` · `Mapping quality distribution` · `Insert size statistics` · `Coverage per chromosome` (depth plot; `Coverage along chr1`) (Python, R and PowerShell; counts, filters, lengths, regions, Ti/Tv, variant types and mapping statistics also in C++) |
| Omics & ecology tables | Rows are genes/taxa, number columns are samples: `Convert the counts to CPM` · `Log2 transform the counts` · `Quantile normalize the values` · `Z-score each gene` · `Keep the genes with at least 10 counts in 3 samples` · `Keep the 500 most variable genes` · `Alpha diversity of each sample` (richness, Shannon, Simpson, evenness) · `Bray-Curtis distances between the samples` · `Correlation between the samples` · `Cluster the samples` (dendrogram) · `Heatmap of the 30 most variable genes` (clustered, row z-scores) · `Stacked bar chart of the relative abundance of the top 8` · `PCoA plot of the samples colored by condition from "design.csv"` (Bray-Curtis) · `PERMANOVA of the samples by condition from "design.csv"` · `t-SNE plot of a, b and c colored by group` · `UMAP plot of …` |
| Statistics | `Spearman correlation between b and c` · `Linear regression of a on b and c` · `a ~ b + c` · `Logistic regression of outcome on age and dose` · `Quadratic regression of y on x` · `T-test of a by group` · `Paired t-test between before and after` · `Mann-Whitney test of reads by tissue` · `ANOVA of yield by fertilizer` · `Chi-square test of tissue and batch` · `Test whether gc is normally distributed` |
| Arithmetic | `Let x be 5` · `y = 3x^2 + 2x - 1` · `Calculate 2 plus 3 times 4` · `What is the square root of 144` · `x squared plus 1 where x is 3` · `Add 5 to x` · `Double x` |
| Loops & conditions | `For i from 1 to 10, add i to total` · `Repeat 3 times: print "hello"` · `While x < 100, double x` · `If x > 10, print "big" otherwise print "small"` · `Sum of i^2 for i from 1 to 100` |
| Calculus & algebra | `Define f(x) = x^2 + 3x` · `Take the derivative of x^3 + 2x` · `Second derivative of sin(x) * x` · `Derivative of f at x = 2` · `Integrate x^2 from 0 to 3` · `Integral of cos(x)` · `Solve x^2 - 5x + 6 = 0` · `Limit of sin(x)/x as x approaches 0` · `Simplify / Expand / Factor …` |
| Matrices | `Let A be [[1, 2], [3, 4]]` · `Inverse of A` · `Determinant of A` · `Eigenvalues of A` · `Multiply A by B` · `Solve A x = b` |
| More math (dictionary) | `15 percent of 80` · `percent change from 40 to 50` · `log base 2 of 1024` · `prime factors of 360` · `10 choose 3` · `convert 42 to binary` · `z-scores of 2, 4, 4, 5` · `90th percentile of …` · `95% confidence interval for the mean of …` · `dot product of [1, 2, 3] and [4, 5, 6]` · `area of a circle with radius 3` · `sine of 30 degrees` · `quadratic with a = 1, b = -3, c = 2` · `solve x + y = 10 and x - y = 2 together` · `partial derivative of x^2*y with respect to y` · `gradient of …` · `hessian of …` · `taylor series of exp(x) around x = 0 up to order 5` · `tangent line to x^3 - 2x at x = 1` · `critical points of x^3 - 3x` · `double integral of x*y for x from 0 to 1 and y from 0 to 2` · `solve dy/dx = x - y with y(0) = 1 to x = 2` · `newton's method for x^3 - 2x - 5 starting at 2` · `identity matrix of size 3` · `singular values of A` · `probability of exactly 3 successes in 10 trials with p = 0.5` · `probability below 130 with mean 100 and sd 15` · `p-value for t = 2.3 with 15 degrees of freedom` · `compound interest on 1000 at 5 percent for 10 years` · `convert 37 celsius to fahrenheit` · `modulus of 3 + 4i` |
| Lab calculations | `how much of a 10 stock to make 50 of 1` (C1V1 = C2V2; also `dilute 10 to 2 with a final volume of 50`) · `molarity of 5 g in 250 ml with molar mass 58.44` · `grams needed for 100 ml of 0.5 M with molar mass 58.44` · `pH of a buffer with pKa 4.76, acid 0.1 and base 0.2` · `Michaelis-Menten rate at substrate 5 with Vmax 10 and Km 2` · `amount left of 100 after 10 hours with a half-life of 3 hours` · `doubling time from 1000 to 8000 in 6 hours` · `cells per ml from 120 cells counted in 4 squares with a dilution of 2` · `copies in 10 ng of a 3000 bp plasmid` · `DNA concentration from A260 of 0.5 with a dilution of 10` (RNA and oligo factors too) · `concentration from absorbance 0.8 with epsilon 6220` · `rcf at 3000 rpm with a radius of 10 cm` · `rpm for 1000 x g with a radius of 10 cm` · `insert mass for 50 ng of a 3000 bp vector and a 1000 bp insert at 3:1` · `BMI of 70 kg and 1.75 m` · `Hardy-Weinberg test with 360 AA, 480 Aa and 160 aa` |
| Lab data analysis | `Delta delta Ct of target_ct normalized to gapdh_ct by group with control as the control` (fold changes with ranges) · `PCR efficiency from ct and conc` (standard curve) · `Dose-response curve of response by dose` (4-parameter logistic, IC50/EC50 with SE, plot) · `Standard curve of absorbance on conc and predict the unknowns` (ELISA, Bradford) · `Growth rate of od over time` (doubling time) · `Michaelis-Menten fit of rate by substrate` (Vmax, Km) · `Normalize viability to group control as percent` |
| Statistics procedures | **Files:** `Read "survey.sav"` · `Save the data to "cleaned.sav" as a sav file` · `Merge with "clinical.csv" by sample` · **Preparing:** `Remove rows with missing values` · `Compute ratio = reads / 1000000` · `Recode tissue into organ with liver = digestive, brain = nervous` · `Split age into 4 groups` · `Rank reads` · `Standardize reads` · `Keep only the columns …` · `Rename gc to gc_content` · **Describing:** `Frequencies of tissue` · `Descriptive statistics of reads and gc` · `Means of reads and gc by tissue` · `Crosstab of tissue by batch` · `Q-Q plot of gc` · `Scatter matrix of a, b and c` · **Comparing groups:** `Independent samples t-test of a by group` (Levene, both t-tests, Cohen's d) · `One-way ANOVA of yield by fertilizer with post hoc tests` · `Two-way ANOVA of yield by fertilizer and water` · `ANCOVA of a by group controlling for b` · `Kruskal-Wallis test of a by group` · `Friedman test of a, b and c` · `McNemar test of before and after` · `Fisher's exact test of treated and response` · `Chi-square goodness of fit test of tissue` · `Kolmogorov-Smirnov test of gc` · `Binomial test of 7 successes out of 20 against p = 0.5` · **Models:** `Correlation matrix of a, b and c` · `Partial correlation between a and b controlling for c` · `Regression of a on b and c with standardized coefficients` · `VIF of a, b and c` · `Stepwise regression of a on b, c and group` · `Poisson regression of visits on age and dose` · `Multinomial regression of …` · `Ordinal regression of rating on age and dose` · `Mixed model of a on b with random intercept for group` · **Scales & groups:** `Cronbach's alpha of q1, q2, q3 and q4` · `Principal component analysis of …` · `Factor analysis of q1 … q6 with 2 factors` · `Cluster a, b and c into 3 groups` · `Hierarchical clustering of … into 3 clusters` · `Discriminant analysis of species from …` · **Survival:** `Kaplan-Meier of time with event status by group` (with log-rank) · `Cox regression of time with event status on age and dose` · `Survival at 12 for time with event status by group` (with 95% CI) · **Meta-analysis:** `Meta-analysis of logor with standard errors se labelled by study` (fixed and random effects, I², forest plot) · **More tests:** `Welch ANOVA of yield by fertilizer` · `Repeated measures ANOVA of q1, q2 and q3` · `Dunn's test of a by tissue` (Holm-adjusted) · `Wilcoxon signed-rank test between a and b` · `Test the normality of a by group` · `Trend test of yield over age` (Kendall tau, Sen's slope) · `Find the outliers in a` · `Remove the outliers from a` · `Bootstrap confidence interval for the median of a` · **Agreement & 2x2 tables:** `Cohen's kappa between rater1 and rater2` · `Bland-Altman plot of method1 and method2` · `Intraclass correlation of r1, r2 and r3` (ICC 1,1 / 2,1 / 3,1) · `Fleiss' kappa of r1, r2 and r3` · `Cramér's V of tissue and batch` · `Eta squared of yield by fertilizer` · `Diagnostic plots of a on b and c` · `Odds ratio of treated and response` (with relative risk, risk difference, number needed to treat) · `Sensitivity and specificity of test against disease` (PPV, NPV, likelihood ratios) · `Odds ratios of response on age and dose` · **New columns:** `5-point moving average of a` · `Cumulative sum of reads` · `Rescale a to 0 to 1` · **Planning:** `Sample size for a t-test with effect size 0.5 and power 0.8` · `Power of a t-test with effect size 0.5 and 30 per group` · `sample size to compare proportions 0.3 and 0.5 with power 0.8` · `sample size to detect a correlation of 0.3 with power 0.8` |
| Any R or Python function | `Apply psych::describe to reads and gc` (R installs the package if needed) · `Apply scipy.stats.skew to each of reads and gc` · `Apply np.median to each of …` · `Apply summary to the table` (R) — `package::function` is called in R, `module.function` in Python, on the columns you name |
| Plots | `Box plot of a by group with points` · `Violin plot of …` · `Bar chart of the mean a by group with error bars` · `Line plot of a over b` · `Density plot of a by group` · `Scatter plot of a against b colored by group` · `… with a regression line` · `Heatmap of a, b and c` · `Correlation heatmap of …` · `PCA plot of a, b and c colored by group` · `Volcano plot of log2fc and padj` |
| Machine learning & genes | `Random forest of species from …` · `Lasso regression of a on b and c` (ridge, elastic net) · `ROC curve of score predicting response` · `Silhouette score of 3 clusters of …` · `Forecast of a for the next 5 steps` · `Adjust the p-values in pvalue with fdr` · `Hypergeometric test with 12 genes in common, 150 in the set, 300 in my list and 20000 in total` · `Differential expression of "counts.csv" with groups from "design.csv" column condition` (DESeq2 / PyDESeq2) · `Limma of "counts.csv" with groups from "design.csv" column condition` (limma-voom, R) · `Keep the significant genes with padj below 0.05 and log2fc above 1` · `MA plot of log2fc and baseMean` · `Enrichment of gene in "pathways.gmt"` (over-representation with FDR, offline) |
| Cleaning data | `Count the missing values per column` · `Fill the missing values in a with the mean` (median, a number, or forward) · `Make tissue lowercase` · `Trim the spaces in tissue` · `Replace "lung" with "lungs" in the column tissue` · `Extract the numbers from sample` · `Convert reads to a number` (handles 1,234) · `Convert visit_date to a date` · `Keep the rows where visit_date is after 2024-01-01` · `Add the year from visit_date` (month, weekday) · `Unique values of tissue` · `Add row numbers` |
| Reshaping | `Convert to long format keeping sample` · `Convert to wide format with variable as columns and value as values` · `Sum of reads by tissue` · `Top 10 rows by reads` · `Random sample of 10 rows` · `Remove duplicate rows` · `Remove duplicates by sample` |
| Files & folders | `copy "results.csv" to "D:\backup"` · `move …` · `rename the file …` · `delete the file "temp.txt"` · `create a folder "results\plots"` · `zip "results" into "results.zip"` · `unzip …` · `decompress "reads.fastq.gz"` · `gzip "reads.fastq"` · `size of "D:\data"` · `find files named "*.bam" in "D:\runs"` · `find files larger than 500 MB` · `find files changed in the last 7 days` · `count the files in …` · `search for "BRCA1" in all *.txt files` · `replace "chr" with "" in "calls.bed"` · `add the prefix "run1_" to all *.fastq files` · `sha256 checksum of "reads.fastq.gz"` · `compare "a.bam" and "b.bam"` · `how many lines in "reads.fastq"` · `first 8 lines of …` · `last 5 lines of …` · `watch "run.log"` · `back up "thesis" to "E:\backups"` · `download "https://…/data.csv" to "data.csv"` |
| Running programs | `run "fastqc --version"` · `run "samtools flagstat a.bam" and save the output to "flagstat.txt"` · `time how long "python align.py" takes` · `run "gzip -k {}" on every *.fastq file with 8 jobs at once` · `run "analysis.py" with python` · `run "analysis.R" with Rscript` · `install the python package biopython` · `install the R package ggplot2` · `install Git.Git with winget` · `is samtools installed` · `wait 5 seconds` |
| System & network | `show the running processes by memory` · `stop the process notepad` · `is chrome running` · `show the free disk space` · `show the memory usage` · `show the CPU usage` · `show the system information` · `show the GPU` · `show the GPU temperature` · `show the uptime` · `list the running services` · `restart the service Spooler` · `list the installed programs` · `show the environment variable PATH` · `set the environment variable OMP_NUM_THREADS to 30` · `add "C:\tools\bin" to the PATH` · `show my IP address` · `ping github.com` · `is port 443 open on github.com` · `is "https://github.com" up` · `show the open connections` |
| Numbers | `Primes up to 100` · `First 15 fibonacci numbers` · `Is 97 prime` · `Generate 100 random numbers from a normal distribution with mean 5 and sd 2 called noise` · `Set the seed to 42` |
| Plots & output | `Plot a histogram of gc` · `Plot reads against gc` · `Make a bar chart of counts by tissue` · `Plot sin(x) from 0 to 10` · `Save the result to "filtered.csv"` · `Print "done"` |

For example `Load a.csv. Do spearman on b and c, then linear regression abc.` gives a pandas + SciPy + statsmodels script in Python, `cor.test` + `lm` in R, and a self-contained C++17 program with its own statistics code. All three print the same numbers.

How each language does it:
- **Python** uses the standard library where it can, and pandas, SciPy, statsmodels, SymPy, NumPy and matplotlib only when a sentence needs them.
- **Statistics procedures** (the "Statistics procedures" row above) work on the loaded table in Python (pandas, SciPy, statsmodels, scikit-learn, lifelines) and R (base R plus the survival, MASS, nnet, nlme and haven packages). C++ does frequencies, descriptives, group means, crosstabs with chi-square, correlations and Cohen's d. `.sav` files are read as numbers; the comment in the code shows how to get the value labels instead.
- **R** uses base R (`cor.test`, `lm`, `glm`, `t.test`, `D()`, `integrate`, `solve`, `eigen`, base graphics saved as PNG). Simplify/expand/factor and antiderivatives use the Ryacas package; scripts install missing packages into your personal R library.
- **PowerShell** scripts work in Windows PowerShell 5.1 and PowerShell 7. Tables, sequences (FASTA), VCF/BED/GFF/SAM files, arithmetic, loops, functions, calculus (derivatives, integrals, roots, ODEs), matrices, lab calculations and curve fits, data cleaning and reshaping, count tables, descriptive statistics, correlation, t-tests, rank tests, ANOVA (one-way, two-way, repeated measures, ANCOVA), Tukey and Dunn post hoc tests, chi-square and Fisher tests, agreement statistics, linear, logistic and Poisson regression, PCA, k-means, hierarchical clustering, survival (Kaplan-Meier, log-rank, Cox) and the file, program and system sentences all work, with their own t, F, chi-square, normal and studentized-range distributions. Plots and machine learning don't, and become a `TODO` that says which language can do them. Files and system sentences are also available in Python (and many in R); the file, folder, program, system and network sentences are also written in C++ (`std::filesystem` and `std::system`; zip files, services and network checks run a small PowerShell script from the C++ program). ▶ Run asks before running a script that deletes files, stops programs or changes settings.
- **C++** produces one C++17 file with no libraries: CSV/FASTA/FASTQ/VCF/BED/GFF/SAM readers, statistics with p-values (t-tests, ANOVA with Tukey HSD, two-way ANOVA, ANCOVA, nonparametric tests, chi-square and Fisher tests, regression including Poisson and Cox, Kaplan-Meier with log-rank, PCA, Ward clustering, curve fitting by Levenberg-Marquardt, meta-analysis), sequence and genomic tools, file and folder commands with `std::filesystem`, matrix algebra, numerical integration and root finding. The numbers match Python and R. Derivatives are worked out symbolically by BioPad. C++ has no plotting or computer algebra, so those sentences become a `TODO` saying to switch to Python or R.
- The made-up "example data" uses each language's own random numbers, so its values differ between languages; your own files give identical results.

**▶ Run** (desktop app) runs the code on your PC and shows the output: Python (missing packages are installed first with `pip install --user`), R with `Rscript` (also found in `C:\Program Files\R` when it isn't on PATH), C++ compiled with g++, clang++ or Microsoft's compiler (Visual Studio or its Build Tools, found automatically), or PowerShell (7 if installed, else Windows PowerShell). **Open .py / .R / .cpp** turns the code into a normal tab with all the code checks.

### Translate code
**⇄ Translate** on a Python, R, C++ or PowerShell file:
- **Explain in plain English** opens a `.steps` tab that reads the code statement by statement. Lines BioPad has a sentence for become sentences (so they can be turned into code again, in any language); the rest become `#` notes that say what the line does.
- **To Python / R / C++ / PowerShell** translates through those sentences: the code is read into sentences, then written in the other language. Lines without a sentence are kept as comments with the original code, so nothing is lost silently. It works best on analysis scripts (reading tables, filtering, sorting, summaries, tests, regressions, plots, loops, arithmetic, functions with one formula, file commands); general programs with classes or complex logic are only partly translated.

Every dictionary example and the test scripts in `tests/engine` are turned into all four languages and run on Windows (Python, R, Microsoft C++, PowerShell 7 and 5.1) by the `engine-tests` workflow on every change.

| Python | R |
|---|---|
| ![Plain English to Python](docs/english-math-python.jpg) | ![Plain English to R](docs/english-math-r.jpg) |

### Bioinformatics views

| Format | Visual panel |
|---|---|
| FASTA | sequence count, N50, GC, base or amino-acid composition, length bars per sequence, sequence map with GC curve, longest ORF |
| FASTQ | FastQC-style quality per position, base composition per position, read length and mean quality histograms |
| SAM | mapped %, MAPQ, coverage track, read pileup (strand, insertions, deletions), flag breakdown |
| VCF | SNV/indel counts, Ti/Tv, density per chromosome, substitution spectrum, genotype heatmap, variant table |
| BED / GFF / GTF | zoomable, draggable feature track with strands and feature types, counts and length distribution |
| Alignment | whole-alignment overview, conservation bar, coloured residues and consensus |
| CSV / TSV | column types, numeric histograms, top values, table preview |
| Newick | tree drawing with branch lengths |

Click any item in the Visual panel to jump to that line in the file.

| VCF | GFF track | SAM pileup |
|---|---|---|
| ![VCF](docs/vcf.jpg) | ![GFF](docs/gff.jpg) | ![SAM](docs/sam.jpg) |

## Keyboard

| Keys | Action |
|---|---|
| Ctrl+N / Ctrl+O / Ctrl+S | New / Open / Save (Ctrl+Shift+S: Save as) |
| Ctrl+W | Close tab |
| Ctrl+P | Find a tab |
| Ctrl+Tab | Next tab |
| Ctrl+Shift+F | Fix all errors |
| F7 | Deep check with the real compiler |
| Ctrl+B / Ctrl+J | Toggle Visual panel / Problems panel |
| Ctrl+F / Ctrl+H | Find / Replace |

## Build from source

You need [Node.js](https://nodejs.org/) 20+ and [Rust](https://rustup.rs/). On Windows, also install the *Desktop development with C++* workload of Visual Studio Build Tools.

```bash
npm install
npm run tauri dev      # run the app with live reload
npm run tauri build    # build the installer (src-tauri/target/release/bundle)
npm run dev            # browser-only version at http://localhost:1420
```

Every push to `main` builds the Windows app on GitHub Actions and updates the web demo. Changing the version in `src-tauri/tauri.conf.json` publishes a new release automatically.

## How it is built

- **Tauri 2** (Rust) for the desktop app: small download, starts quickly, uses the WebView2 runtime already on Windows.
- **CodeMirror 6** editor, which only renders the visible part of a document.
- **web-tree-sitter** grammars (WebAssembly) for syntax errors and the outline, plus hand-written rules for messages and fixes.
- Canvas charts written for BioPad, with no charting library.

## Roadmap

- macOS and Linux builds
- More languages and deeper checks (undefined variables, type hints)
- BAM/CRAM and indexed VCF (`.tbi`) reading, larger-than-memory files
- Compare two files (diff view)
- Plain English: more sentences (BAM files, more R and Bioconductor procedures), more output languages

## Code signing

Windows releases are being prepared for signing through the [SignPath Foundation](https://signpath.org) open-source program. Until signing is active, Windows SmartScreen may show "Windows protected your PC" for the installer: click **More info → Run anyway**. The files are built by GitHub Actions from this repository. See the [code signing policy](CODE_SIGNING_POLICY.md).

## License

MIT, see [LICENSE](LICENSE).

**Disclaimer:** BioPad is provided "as is", without warranty of any kind. Its error checks, suggested fixes, format validation and visualisations are heuristic and may be wrong or incomplete. Always review changes before saving, keep backups of important files, and verify scientific results with established tools. Code generated from plain English is a starting point: check that it does what you meant before relying on its results. The author is not responsible for lost or damaged files, incorrect code changes, incorrect analyses, or any other consequence of using this software.
