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

The latest build from `main` is also available on the [Actions](https://github.com/talhabarnar/biopad/actions) page, under *Artifacts*.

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

### Plain English → Python, R or C++
- Click **✎ English → Code** (or open/save a `.steps` file). Write one instruction per line; `#` lines are comments.
- The code appears in the side panel as you type, one commented block per sentence. Clicking a sentence highlights its code; clicking code jumps back to the sentence.
- **Pick the language** in the panel (Python, R or C++), or write it in the text: `Do it in R`, `Do it in C++`, `Do it in Python`. A sentence can also end with `… in R`.
- **📖 Dictionary** lists every sentence it understands (about 300, grouped and searchable); click one to add it to your text. The same list is in [DICTIONARY.md](DICTIONARY.md).
- The dictionary is data: each entry is a sentence pattern with slots (numbers, formulas, lists, matrices, names) and the code for each language, in `src/nl/dict/`. New sentences are added there without touching the parser.
- It is a fixed grammar, not AI: no thinking, no internet, and the same sentences always give the same code. A sentence it doesn't understand is underlined with suggested phrasings and becomes a `TODO` comment instead of a guess.

What you can write:

| Area | Examples |
|---|---|
| Files & data | `Open the downloads folder` · `Load a.csv` · `Read the fasta file` · `Take the file name from the command line` · `Use the example data` · `Load the iris data` |
| Tables | `Show the first 5 rows` · `Summarize the data` · `Count rows by tissue` · `Keep rows where reads > 1000000` · `Sort by reads descending` · `Calculate the mean of gc` |
| Sequences | `Keep sequences longer than 500` · `Calculate the GC content of each sequence` · `Reverse complement each sequence` · `Translate each sequence` |
| Statistics | `Spearman correlation between b and c` · `Linear regression of a on b and c` · `a ~ b + c` · `Logistic regression of outcome on age and dose` · `Quadratic regression of y on x` · `T-test of a by group` · `Paired t-test between before and after` · `Mann-Whitney test of reads by tissue` · `ANOVA of yield by fertilizer` · `Chi-square test of tissue and batch` · `Test whether gc is normally distributed` |
| Arithmetic | `Let x be 5` · `y = 3x^2 + 2x - 1` · `Calculate 2 plus 3 times 4` · `What is the square root of 144` · `x squared plus 1 where x is 3` · `Add 5 to x` · `Double x` |
| Loops & conditions | `For i from 1 to 10, add i to total` · `Repeat 3 times: print "hello"` · `While x < 100, double x` · `If x > 10, print "big" otherwise print "small"` · `Sum of i^2 for i from 1 to 100` |
| Calculus & algebra | `Define f(x) = x^2 + 3x` · `Take the derivative of x^3 + 2x` · `Second derivative of sin(x) * x` · `Derivative of f at x = 2` · `Integrate x^2 from 0 to 3` · `Integral of cos(x)` · `Solve x^2 - 5x + 6 = 0` · `Limit of sin(x)/x as x approaches 0` · `Simplify / Expand / Factor …` |
| Matrices | `Let A be [[1, 2], [3, 4]]` · `Inverse of A` · `Determinant of A` · `Eigenvalues of A` · `Multiply A by B` · `Solve A x = b` |
| More math (dictionary) | `15 percent of 80` · `percent change from 40 to 50` · `log base 2 of 1024` · `prime factors of 360` · `10 choose 3` · `convert 42 to binary` · `z-scores of 2, 4, 4, 5` · `90th percentile of …` · `95% confidence interval for the mean of …` · `dot product of [1, 2, 3] and [4, 5, 6]` · `area of a circle with radius 3` · `sine of 30 degrees` · `quadratic with a = 1, b = -3, c = 2` · `solve x + y = 10 and x - y = 2 together` · `partial derivative of x^2*y with respect to y` · `gradient of …` · `hessian of …` · `taylor series of exp(x) around x = 0 up to order 5` · `tangent line to x^3 - 2x at x = 1` · `critical points of x^3 - 3x` · `double integral of x*y for x from 0 to 1 and y from 0 to 2` · `solve dy/dx = x - y with y(0) = 1 to x = 2` · `newton's method for x^3 - 2x - 5 starting at 2` · `identity matrix of size 3` · `singular values of A` · `probability of exactly 3 successes in 10 trials with p = 0.5` · `probability below 130 with mean 100 and sd 15` · `p-value for t = 2.3 with 15 degrees of freedom` · `compound interest on 1000 at 5 percent for 10 years` · `convert 37 celsius to fahrenheit` · `modulus of 3 + 4i` |
| Statistics procedures | **Files:** `Read "survey.sav"` · `Save the data to "cleaned.sav" as a sav file` · `Merge with "clinical.csv" by sample` · **Preparing:** `Remove rows with missing values` · `Compute ratio = reads / 1000000` · `Recode tissue into organ with liver = digestive, brain = nervous` · `Split age into 4 groups` · `Rank reads` · `Standardize reads` · `Keep only the columns …` · `Rename gc to gc_content` · **Describing:** `Frequencies of tissue` · `Descriptive statistics of reads and gc` · `Means of reads and gc by tissue` · `Crosstab of tissue by batch` · `Q-Q plot of gc` · `Scatter matrix of a, b and c` · **Comparing groups:** `Independent samples t-test of a by group` (Levene, both t-tests, Cohen's d) · `One-way ANOVA of yield by fertilizer with post hoc tests` · `Two-way ANOVA of yield by fertilizer and water` · `ANCOVA of a by group controlling for b` · `Kruskal-Wallis test of a by group` · `Friedman test of a, b and c` · `McNemar test of before and after` · `Fisher's exact test of treated and response` · `Chi-square goodness of fit test of tissue` · `Kolmogorov-Smirnov test of gc` · `Binomial test of 7 successes out of 20 against p = 0.5` · **Models:** `Correlation matrix of a, b and c` · `Partial correlation between a and b controlling for c` · `Regression of a on b and c with standardized coefficients` · `VIF of a, b and c` · `Stepwise regression of a on b, c and group` · `Poisson regression of visits on age and dose` · `Multinomial regression of …` · `Ordinal regression of rating on age and dose` · `Mixed model of a on b with random intercept for group` · **Scales & groups:** `Cronbach's alpha of q1, q2, q3 and q4` · `Principal component analysis of …` · `Factor analysis of q1 … q6 with 2 factors` · `Cluster a, b and c into 3 groups` · `Hierarchical clustering of … into 3 clusters` · `Discriminant analysis of species from …` · **Survival:** `Kaplan-Meier of time with event status by group` (with log-rank) · `Cox regression of time with event status on age and dose` · **Planning:** `Sample size for a t-test with effect size 0.5 and power 0.8` · `Power of a t-test with effect size 0.5 and 30 per group` |
| Numbers | `Primes up to 100` · `First 15 fibonacci numbers` · `Is 97 prime` · `Generate 100 random numbers from a normal distribution with mean 5 and sd 2 called noise` · `Set the seed to 42` |
| Plots & output | `Plot a histogram of gc` · `Plot reads against gc` · `Make a bar chart of counts by tissue` · `Plot sin(x) from 0 to 10` · `Save the result to "filtered.csv"` · `Print "done"` |

For example `Load a.csv. Do spearman on b and c, then linear regression abc.` gives a pandas + SciPy + statsmodels script in Python, `cor.test` + `lm` in R, and a self-contained C++17 program with its own statistics code. All three print the same numbers.

How each language does it:
- **Python** uses the standard library where it can, and pandas, SciPy, statsmodels, SymPy, NumPy and matplotlib only when a sentence needs them.
- **Statistics procedures** (the "Statistics procedures" row above) work on the loaded table in Python (pandas, SciPy, statsmodels, scikit-learn, lifelines) and R (base R plus the survival, MASS, nnet, nlme and haven packages). C++ does frequencies, descriptives, group means, crosstabs with chi-square, correlations and Cohen's d. `.sav` files are read as numbers; the comment in the code shows how to get the value labels instead.
- **R** uses base R (`cor.test`, `lm`, `glm`, `t.test`, `D()`, `integrate`, `solve`, `eigen`, base graphics saved as PNG). Simplify/expand/factor and antiderivatives use the Ryacas package; scripts install missing packages into your personal R library.
- **C++** produces one C++17 file with no libraries: CSV/FASTA readers, statistics with p-values, regression, matrix algebra, numerical integration and root finding. Derivatives are worked out symbolically by BioPad. C++ has no plotting or computer algebra, so those sentences become a `TODO` saying to switch to Python or R.
- The made-up "example data" uses each language's own random numbers, so its values differ between languages; your own files give identical results.

**▶ Run** (desktop app) runs the code on your PC and shows the output: Python (missing packages are installed first with `pip install --user`), R with `Rscript` (also found in `C:\Program Files\R` when it isn't on PATH), or C++ compiled with g++ or clang++. **Open .py / .R / .cpp** turns the code into a normal tab with all the code checks.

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
- Plain English: more sentences (merging tables, group summaries, survival analysis, sequence alignment), more output languages

## Code signing

Windows releases are being prepared for signing through the [SignPath Foundation](https://signpath.org) open-source program. Until signing is active, Windows SmartScreen may show "Windows protected your PC" for the installer: click **More info → Run anyway**. The files are built by GitHub Actions from this repository. See the [code signing policy](CODE_SIGNING_POLICY.md).

## License

MIT, see [LICENSE](LICENSE).

**Disclaimer:** BioPad is provided "as is", without warranty of any kind. Its error checks, suggested fixes, format validation and visualisations are heuristic and may be wrong or incomplete. Always review changes before saving, keep backups of important files, and verify scientific results with established tools. Code generated from plain English is a starting point: check that it does what you meant before relying on its results. The author is not responsible for lost or damaged files, incorrect code changes, incorrect analyses, or any other consequence of using this software.
