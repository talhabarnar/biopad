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

### Plain English → Python
- Click **✎ English → Python** (or open/save a `.steps` file). Write one instruction per line; `#` lines are comments.
- The Python appears in the side panel as you type, with each sentence turned into its own commented block. Clicking a sentence highlights its code, and clicking code jumps back to the sentence.
- Imports (`sys`, `csv`, `pathlib`, `statistics`, `collections`, `pandas`, `matplotlib`…) and small helper functions (FASTA/FASTQ/VCF readers, GC content, reverse complement, translation) are added only when needed.
- It understands things like: open a folder (Downloads, Desktop, a path), take a file from the command line, list/find files, read CSV/TSV/FASTA/FASTQ/VCF/JSON/text (optionally `with pandas`), show rows or columns, count (also *by* a column), keep/remove rows or sequences *where …*, sort, mean/sum/min/max/median, unique values, GC content, reverse complement, translate, histogram/scatter/bar plots, save results, ask the user for a value.
- It is a fixed phrase grammar, not AI: the same sentence always gives the same code. A sentence it doesn't understand is underlined in the Problems panel with suggested phrasings, and becomes a `# TODO` comment instead of a guess.
- **▶ Run** (desktop app) runs the script with your Python and shows the output. **Open as .py** turns it into a normal Python tab with all the code checks.

![Plain English to Python](docs/english-to-python.jpg)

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

## Code signing

Windows releases are being prepared for signing through the [SignPath Foundation](https://signpath.org) open-source program. Until signing is active, Windows SmartScreen may show "Windows protected your PC" for the installer: click **More info → Run anyway**. The files are built by GitHub Actions from this repository. See the [code signing policy](CODE_SIGNING_POLICY.md).

## License

MIT, see [LICENSE](LICENSE).

**Disclaimer:** BioPad is provided "as is", without warranty of any kind. Its error checks, suggested fixes, format validation and visualisations are heuristic and may be wrong or incomplete. Always review changes before saving, keep backups of important files, and verify scientific results with established tools. The author is not responsible for lost or damaged files, incorrect code changes, incorrect analyses, or any other consequence of using this software.
