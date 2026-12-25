import type { Op, Cond, ECond, PathSpec } from "./ops";
import { Expr, emit, derive, vars } from "./expr";
import { Backend, BlockOut, inlineFuncs } from "./gen_common";
import { BY_ID } from "./dict";
import { render, HELPERS, Env, SlotVal } from "./dict/core";

const S = JSON.stringify;
const R_RESERVED = new Set("if else repeat while function for next break TRUE FALSE NULL Inf NaN NA NA_integer_ NA_real_ NA_character_ in".split(" "));
const q = (c: string) => (/^[A-Za-z.][\w.]*$/.test(c) && !R_RESERVED.has(c) ? c : "`" + c.replace(/`/g, "") + "`");
const HELP: Record<string, string> = {
  read_sam: `read_sam <- function(path) {
  # the alignment lines of a SAM file; optional tags are kept together in TAGS
  lines <- readLines(path, warn = FALSE)
  lines <- lines[nzchar(lines) & !startsWith(lines, "@")]
  parts <- lapply(strsplit(lines, "\\t", fixed = TRUE), function(p) c(p[1:min(11, length(p))], rep("", max(0, 11 - length(p))), paste(p[-(1:11)], collapse = "\\t")))
  df <- as.data.frame(do.call(rbind, parts), stringsAsFactors = FALSE)
  names(df) <- c("QNAME", "FLAG", "RNAME", "POS", "MAPQ", "CIGAR", "RNEXT", "PNEXT", "TLEN", "SEQ", "QUAL", "TAGS")
  for (c in c("FLAG", "POS", "MAPQ", "PNEXT", "TLEN")) df[[c]] <- as.integer(df[[c]])
  df
}`,
  read_bed: `read_bed <- function(path) {
  # BED -> data frame; start is 0-based, end is exclusive
  lines <- readLines(path, warn = FALSE)
  lines <- lines[nzchar(trimws(lines)) & !grepl("^(#|track|browser)", lines)]
  parts <- strsplit(lines, "\\t", fixed = TRUE)
  width <- max(lengths(parts))
  cols <- c("chrom", "start", "end", "name", "score", "strand", "thickStart", "thickEnd", "itemRgb", "blockCount", "blockSizes", "blockStarts")[seq_len(width)]
  df <- as.data.frame(do.call(rbind, lapply(parts, function(p) c(p, rep("", width - length(p))))), stringsAsFactors = FALSE)
  names(df) <- cols
  df$start <- as.integer(df$start); df$end <- as.integer(df$end)
  df
}`,
  read_gff: `read_gff <- function(path) {
  # GFF3 / GTF -> data frame; start and end are 1-based and inclusive
  df <- read.delim(path, header = FALSE, comment.char = "#", quote = "", stringsAsFactors = FALSE,
                   col.names = c("seqid", "source", "type", "start", "end", "score", "strand", "phase", "attributes"))
  df
}`,
  home: `home_dir <- function() normalizePath(Sys.getenv(if (.Platform$OS.type == "windows") "USERPROFILE" else "HOME"), winslash = "/")`,
  read_fasta: `read_fasta <- function(path) {
  # FASTA -> data frame with id, desc, seq
  lines <- readLines(path, warn = FALSE)
  starts <- which(startsWith(lines, ">"))
  ends <- c(starts[-1] - 1, length(lines))
  header <- substring(lines[starts], 2)
  id <- sub(" .*$", "", header)
  desc <- ifelse(grepl(" ", header), sub("^[^ ]* ", "", header), "")
  seq <- mapply(function(a, b) if (b > a) paste(trimws(lines[(a + 1):b]), collapse = "") else "", starts, ends)
  data.frame(id = id, desc = desc, seq = unname(seq), stringsAsFactors = FALSE)
}`,
  read_fastq: `read_fastq <- function(path) {
  # FASTQ (plain or .gz) -> data frame with id, seq, qual
  lines <- readLines(path, warn = FALSE)
  n <- length(lines) %/% 4
  i <- (seq_len(n) - 1) * 4
  data.frame(id = sub(" .*$", "", substring(lines[i + 1], 2)), desc = "", seq = lines[i + 2], qual = lines[i + 4], stringsAsFactors = FALSE)
}`,
  read_vcf: `read_vcf <- function(path) {
  # the variant lines of a VCF file as a data frame
  lines <- readLines(path, warn = FALSE)
  lines <- lines[!startsWith(lines, "##")]
  header <- sub("^#", "", strsplit(lines[1], "\\t")[[1]])
  df <- read.table(text = lines[-1], sep = "\\t", header = FALSE, col.names = header, quote = "", comment.char = "", stringsAsFactors = FALSE, check.names = FALSE)
  df
}`,
  gc: `gc_content <- function(seq) {
  s <- toupper(seq)
  n <- nchar(s)
  ifelse(n > 0, (nchar(gsub("[^GC]", "", s))) / n, 0)
}`,
  revcomp: `reverse_complement <- function(seq) {
  vapply(seq, function(s) paste(rev(strsplit(chartr("ACGTUNacgtun", "TGCAANtgcaan", s), "")[[1]]), collapse = ""), "", USE.NAMES = FALSE)
}`,
  translate: `CODONS <- local({
  b <- c("T", "C", "A", "G")
  codons <- paste0(rep(b, each = 16), rep(rep(b, each = 4), 4), rep(b, 16))
  setNames(strsplit("FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG", "")[[1]], codons)
})
translate_dna <- function(seq) {
  vapply(seq, function(s) {
    s <- gsub("U", "T", toupper(s))
    n <- nchar(s) %/% 3
    if (n == 0) return("")
    cod <- substring(s, seq(1, by = 3, length.out = n), seq(3, by = 3, length.out = n))
    aa <- CODONS[cod]
    aa[is.na(aa)] <- "X"
    paste(aa, collapse = "")
  }, "", USE.NAMES = FALSE)
}`,
  write_fasta: `write_fasta <- function(df, path, width = 70) {
  con <- file(path, "w")
  on.exit(close(con))
  for (i in seq_len(nrow(df))) {
    writeLines(paste0(">", df$id[i], ifelse(nzchar(df$desc[i]), paste0(" ", df$desc[i]), "")), con)
    s <- df$seq[i]
    if (nchar(s) > 0) writeLines(substring(s, seq(1, nchar(s), width), pmin(seq(width, nchar(s) + width - 1, width), nchar(s))), con)
  }
}`,
  primes: `primes_up_to <- function(n) {
  if (n < 2) return(integer(0))
  is_p <- rep(TRUE, n)
  is_p[1] <- FALSE
  for (i in 2:floor(sqrt(n))) if (i <= n && is_p[i]) is_p[seq(i * i, n, by = i)] <- i * i > n
  which(is_p)
}`,
  isprime: `is_prime <- function(n) {
  if (n < 2) return(FALSE)
  if (n < 4) return(TRUE)
  all(n %% 2:floor(sqrt(n)) != 0)
}`,
  fib: `fibonacci <- function(n) {
  out <- numeric(n)
  a <- 0; b <- 1
  for (i in seq_len(n)) { out[i] <- a; t <- a + b; a <- b; b <- t }
  out
}`,
  gcd: `gcd_ <- function(a, b) { a <- abs(a); b <- abs(b); while (b > 0) { t <- b; b <- a %% b; a <- t }; a }
lcm_ <- function(a, b) abs(a * b) / gcd_(a, b)`,
  demo: `example_data <- function(n = 60, seed = 1) {
  # a small made-up table: a depends on b and c, group is a category
  set.seed(seed)
  b <- runif(n, 0, 10)
  c <- runif(n, 0, 5)
  group <- sample(c("control", "treated"), n, replace = TRUE)
  a <- 2 + 1.5 * b - 0.8 * c + ifelse(group == "treated", 1, 0) + rnorm(n)
  data.frame(id = paste0("s", seq_len(n)), a = round(a, 3), b = round(b, 3), c = round(c, 3), group = group)
}`,
  solve: `find_roots <- function(f, lo = -100, hi = 100, n = 20000) {
  # every sign change on a fine grid, refined with uniroot
  x <- seq(lo, hi, length.out = n)
  y <- sapply(x, f)
  roots <- x[!is.na(y) & y == 0]
  for (i in which(!is.na(y[-n]) & !is.na(y[-1]) & y[-n] * y[-1] < 0)) roots <- c(roots, uniroot(f, c(x[i], x[i + 1]), tol = 1e-12)$root)
  sort(unique(round(roots, 10)))
}`,
  limit: `numeric_limit <- function(f, a) {
  # approach the point from both sides with shrinking steps
  if (is.infinite(a)) { xs <- sign(a) * 10^(3:8); v <- sapply(xs, f); return(tail(v, 1)) }
  h <- 10^-(2:7)
  left <- sapply(a - h, f); right <- sapply(a + h, f)
  l <- tail(left, 1); r <- tail(right, 1)
  if (abs(l - r) > 1e-4 * max(1, abs(l))) { cat("left limit:", signif(l, 8), " right limit:", signif(r, 8), "\\n"); return(NA) }
  round((l + r) / 2, 8)
}`,
};
const D_OK = new Set(["exp", "log", "sin", "cos", "tan", "sinh", "cosh", "sqrt", "asin", "acos", "atan", "log2", "log10"]);
type DK = "none" | "df" | "seqs" | "lines" | "json" | "files" | "tables";

export class RGen implements Backend {
  lang = "r" as const; ext = ".R"; comment = "#";
  helpers = new Set<string>(); packages = new Set<string>(); libs = new Set<string>();
  data: DK = "none"; v = ""; unit = ""; folder: string | null = null; argv = false; counts: string | null = null; plotN = 0;
  funcs = new Map<string, { params: string[]; body: Expr }>(); vectors = new Set<string>(); matrices = new Set<string>();

  private help(h: string) { this.helpers.add(h); }
  extra = new Map<string, string>();
  private dictEnv(): Env {
    return {
      str: (t: string) => JSON.stringify(t), lang: "r", ex: (e) => this.e(e), sym: (e) => this.e(e), symDecl: () => [],
      table: () => this.v || "df", fname: (n) => q(n), strs: (ns) => `c(${ns.map((n) => S(n)).join(", ")})`,
      list: (v: SlotVal) => v.k !== "list" ? "c()" : v.ref ? v.ref : v.col ? `as.numeric(na.omit(as.numeric(${this.v}$${q(v.col)})))` : `c(${v.items!.map((e) => this.e(e)).join(", ")})`,
      need: (kind, name) => { if (kind === "rPkg") this.lib(name); else if (kind === "rHelper") { if (HELP[name]) this.help(name); else this.extra.set(name, HELPERS.r[name]); } },
    };
  }
  private lib(p: string) { this.packages.add(p); this.libs.add(p); }
  private e(x: Expr) { const s = emit(x, "r"); if (/\b(gcd_|lcm_)\(/.test(s)) this.help("gcd"); return s; }
  private path(p: PathSpec) { if (p.kind === "abs") return S(p.value!.replace(/\\/g, "/")); if (p.kind === "cwd") return "getwd()"; this.help("home"); return p.kind === "home" ? "home_dir()" : `file.path(home_dir(), ${S(p.kind === "downloads" ? "Downloads" : p.kind === "desktop" ? "Desktop" : "Documents")})`; }
  private target(name: string) { return this.folder ? `file.path(${this.folder}, ${S(name)})` : S(name); }
  private col(c: string) { if (this.vectors.has(c)) return c; if (this.data === "seqs") return /^gc$/i.test(c) ? (this.help("gc"), `gc_content(${this.v}$seq)`) : /^(length|len)$/i.test(c) ? `nchar(${this.v}$seq)` : `${this.v}$${q(c)}`; return `${this.v}$${q(c)}`; }
  private num(c: string) { return this.vectors.has(c) || this.data === "seqs" ? this.col(c) : `as.numeric(${this.col(c)})`; }
  private cmp(c: ECond) { return `${this.e(c.a)} ${c.op} ${this.e(c.b)}`; }
  private fn(x: Expr, v: string) { return `function(${v}) ${this.e(x)}`; }
  private yacas(x: Expr) {
    this.lib("Ryacas");
    const s = emit(inlineFuncs(x, this.funcs, true), "r").replace(/exp\(1\)/g, "Exp(1)").replace(/\bpi\b/g, "Pi")
      .replace(/\b(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|exp|log|sqrt|abs|factorial)\(/g, (_m, f: string) => {
        const special: Record<string, string> = { asin: "ArcSin", acos: "ArcCos", atan: "ArcTan", log: "Ln", factorial: "Factorial" };
        return (special[f] ?? f[0].toUpperCase() + f.slice(1)) + "(";
      });
    return s;
  }
  private plotOut(o: { out?: string }) { const name = o.out && /\.(png|pdf|svg)$/i.test(o.out) ? o.out : `plot_${++this.plotN}.png`; return this.target(name); }

  op(o: Op): BlockOut {
    const L: string[] = []; const v = this.v;
    switch (o.t) {
      case "lang": return { lines: [], note: "Code language: R" };
      case "note": return { lines: o.text.split("\n").map((l) => "# " + l) };
      case "dict": { const ent = BY_ID.get(o.id)!; const r = render(ent, o.slots, o.out, this.dictEnv()); if (!Array.isArray(r)) return r; if (ent.out === "vector") this.vectors.add(o.out); if (ent.out === "matrix") this.matrices.add(o.out); return { lines: r }; }
      case "print": L.push(`cat(${S(o.text)}, "\\n")`); break;
      case "argv": L.push(`args <- commandArgs(trailingOnly = TRUE)`, `if (length(args) < 1) stop("Usage: Rscript script.R <file>")`, `path <- args[1]`); this.argv = true; break;
      case "ask": L.push(`cat(${S(o.prompt + ": ")})`, `${o.name} <- ${o.num ? "as.numeric(" : ""}readLines(if (interactive()) stdin() else file("stdin"), n = 1)${o.num ? ")" : ""}`); break;
      case "seed": L.push(`set.seed(${o.n})`); break;
      case "folder": L.push(`folder <- ${this.path(o.path)}`, `if (!dir.exists(folder)) stop("Folder not found: ", folder)`); this.folder = "folder"; break;
      case "list": {
        if (o.folder) { L.push(`folder <- ${this.path(o.folder)}`); this.folder = "folder"; }
        L.push(`files <- list.files(${this.folder || "getwd()"}, pattern = glob2rx(${S(o.glob)}), recursive = ${o.rec ? "TRUE" : "FALSE"}, full.names = TRUE)`, `cat("Found", length(files), "file(s)\\n")`, `for (p in files) cat(" ", basename(p), "\\n")`);
        this.data = "files"; this.v = "files"; this.unit = "files"; break;
      }
      case "read": {
        if (o.folder) { L.push(`folder <- ${this.path(o.folder)}`); this.folder = "folder"; }
        const base = this.folder || "getwd()"; const type = o.ftype;
        if (o.file) L.push(`path <- ${/[\\/]|^[A-Za-z]:/.test(o.file) ? S(o.file.replace(/\\/g, "/")) : `file.path(${base}, ${S(o.file)})`}`);
        else if (!this.argv && !o.all) L.push(`matches <- sort(list.files(${base}, pattern = glob2rx(${S(o.glob)}), full.names = TRUE))`, `if (length(matches) == 0) stop("No ${type.toUpperCase()} file found in ", ${base})`, `path <- matches[1]`, `cat("Reading", basename(path), "\\n")`);
        const reader = (pv: string): string => {
          switch (type) {
            case "csv": return `read.csv(${pv}, stringsAsFactors = FALSE, check.names = FALSE)`;
            case "tsv": return `read.delim(${pv}, stringsAsFactors = FALSE, check.names = FALSE)`;
            case "excel": this.lib("readxl"); return `as.data.frame(readxl::read_excel(${pv}))`;
            case "sav": this.lib("haven"); return `as.data.frame(haven::zap_labels(haven::read_sav(${pv})))  # numbers; haven::as_factor() gives the value labels instead`;
            case "fasta": this.help("read_fasta"); return `read_fasta(${pv})`;
            case "fastq": this.help("read_fastq"); return `read_fastq(${pv})`;
            case "vcf": this.help("read_vcf"); return `read_vcf(${pv})`;
            case "bed": case "gff": case "sam": this.help("read_" + type); return `read_${type}(${pv})`;
            case "json": this.lib("jsonlite"); return `jsonlite::fromJSON(${pv})`;
            default: return `readLines(${pv}, warn = FALSE)`;
          }
        };
        if (o.all) { L.push(`tables <- list()`, `for (p in list.files(${base}, pattern = glob2rx(${S(o.glob)}), full.names = TRUE)) tables[[basename(p)]] <- ${reader("p")}`, `cat("Read", length(tables), "file(s)\\n")`); this.data = "tables"; this.v = "tables"; break; }
        const kind: DK = type === "fasta" || type === "fastq" ? "seqs" : type === "json" ? "json" : type === "text" ? "lines" : "df";
        const out = kind === "seqs" ? (type === "fastq" ? "reads" : "records") : kind === "lines" ? "lines" : kind === "json" ? "data" : type === "vcf" ? "variants" : "df";
        L.push(`${out} <- ${reader("path")}`);
        this.unit = kind === "seqs" ? (type === "fastq" ? "reads" : "sequences") : kind === "lines" ? "lines" : type === "vcf" ? "variants" : type === "bed" ? "intervals" : type === "gff" ? "features" : type === "sam" ? "alignments" : "rows";
        L.push(kind === "lines" ? `cat(length(${out}), "lines\\n")` : kind === "json" ? `str(${out}, max.level = 1)` : kind === "seqs" ? `cat(nrow(${out}), ${S(this.unit + "\n")})` : `cat(nrow(${out}), "rows,", ncol(${out}), "columns\\n")`);
        this.data = kind; this.v = out; break;
      }
      case "example": {
        if (o.name === "iris") L.push(`df <- iris`, `names(df) <- tolower(gsub(".", "_", names(df), fixed = TRUE))`);
        else if (o.name === "mtcars") L.push(`df <- mtcars`);
        else { this.help("demo"); L.push(`df <- example_data()`); }
        L.push(`cat(nrow(df), "rows, columns:", paste(names(df), collapse = ", "), "\\n")`); this.data = "df"; this.v = "df"; this.unit = "rows"; break;
      }
      case "showcols": L.push(`print(names(${v}))`); break;
      case "describe": L.push(this.data === "lines" ? `cat(length(${v}), "lines\\n")` : `print(summary(${v}))`); break;
      case "show": {
        if (this.data === "seqs") { L.push(`shown <- ${o.n === null ? v : `${o.last ? "tail" : "head"}(${v}, ${o.n})`}`, `for (i in seq_len(nrow(shown))) cat(shown$id[i], nchar(shown$seq[i]), substr(shown$seq[i], 1, 60), "\\n")`); break; }
        if (this.data === "json") { L.push(`str(${v})`); break; }
        L.push(o.n === null ? `print(${v})` : `print(${o.last ? "tail" : "head"}(${v}, ${o.n}))`); break;
      }
      case "count": L.push(this.data === "lines" || this.data === "files" ? `cat(length(${v}), ${S(this.unit + "\n")})` : `cat(nrow(${v}), ${S(this.unit + "\n")})`); break;
      case "countby": L.push(`counts <- sort(table(${this.col(o.col)}), decreasing = TRUE)`, `print(counts)`); this.counts = "counts"; break;
      case "filterlines": L.push(`${v} <- ${v}[${o.neg ? "!" : ""}grepl(${S(o.text)}, ${v}, fixed = TRUE)]`, `cat(length(${v}), "lines left\\n")`); break;
      case "filter": L.push(`keep <- ${this.cond(o.cond)}`, `keep[is.na(keep)] <- FALSE`, `${v} <- ${v}[${o.neg ? "!" : ""}keep, , drop = FALSE]`, `cat(nrow(${v}), ${S(this.unit + " left\n")})`); break;
      case "sort": {
        if (this.data === "seqs") { const key = o.key === "gc" ? (this.help("gc"), `gc_content(${v}$seq)`) : o.key === "id" ? `${v}$id` : `nchar(${v}$seq)`; L.push(`${v} <- ${v}[order(${key}, decreasing = ${o.desc ? "TRUE" : "FALSE"}), ]`); break; }
        if (this.data === "lines") { L.push(`${v} <- sort(${v}, decreasing = ${o.desc ? "TRUE" : "FALSE"})`); break; }
        L.push(`${v} <- ${v}[order(${this.col(o.col!)}, decreasing = ${o.desc ? "TRUE" : "FALSE"}), , drop = FALSE]`); break;
      }
      case "unique": L.push(`values <- sort(unique(${this.col(o.col)}))`, `cat(length(values), "unique values:", paste(values, collapse = ", "), "\\n")`); break;
      case "stat": {
        const f = { mean: "mean", median: "median", sd: "sd", var: "var", sum: "sum", max: "max", min: "min" }[o.fn];
        const label = { mean: "mean", median: "median", sd: "standard deviation", var: "variance", sum: "sum", max: "maximum", min: "minimum" }[o.fn];
        const src = o.v ? o.v : this.data === "seqs" ? (o.field === "gc" ? (this.help("gc"), `gc_content(${v}$seq)`) : `nchar(${v}$seq)`) : this.num(o.col!);
        const what = o.v || (this.data === "seqs" ? (o.field === "gc" ? "GC content" : "length") : o.col);
        L.push(`result <- ${f}(${src}, na.rm = TRUE)`, `cat(${S(`${label} of ${what}:`)}, result, "\\n")`); break;
      }
      case "getcol": L.push(`${o.name} <- ${this.col(o.col)}`, `print(head(${o.name}, 10))`); this.vectors.add(o.name); break;
      case "gc": this.help("gc"); L.push(`${v}$gc <- gc_content(${v}$seq)`, `for (i in seq_len(nrow(${v}))) cat(${v}$id[i], sprintf("%.1f%%", 100 * ${v}$gc[i]), "\\n")`); break;
      case "revcomp": this.help("revcomp"); L.push(`${v}$seq <- reverse_complement(${v}$seq)`); break;
      case "translate": this.help("translate"); L.push(`${v}$protein <- translate_dna(${v}$seq)`, `for (i in seq_len(nrow(${v}))) cat(${v}$id[i], substr(${v}$protein[i], 1, 60), "\\n")`); break;
      case "plot": {
        const out = this.plotOut(o);
        L.push(`png(${out}, width = 1400, height = 900, res = 200)`);
        if (o.kind === "line" && o.fx) L.push(`curve(${this.e(inlineFuncs(o.fx, this.funcs, false)).replace(/\bx\b/g, "x")}, from = ${o.from}, to = ${o.to}, n = 400, xlab = "x", ylab = "y", col = "#2f6fe0", lwd = 2)`, `abline(h = 0, col = "grey")`);
        else if (o.kind === "scatter") L.push(`plot(${this.num(o.x!)}, ${this.num(o.y!)}, xlab = ${S(o.x)}, ylab = ${S(o.y)}, pch = 19, col = "#2f6fe0AA")`);
        else if (o.kind === "box") L.push(o.x ? `boxplot(${q(o.col!)} ~ ${q(o.x)}, data = ${v}, col = "#9fc0ff")` : `boxplot(${this.num(o.col!)}, ylab = ${S(o.col)}, col = "#9fc0ff")`);
        else if (o.kind === "bar") {
          if (!o.col && this.counts) L.push(`barplot(${this.counts}, col = "#4f8cff", las = 2)`);
          else if (o.col) L.push(`barplot(sort(table(${this.col(o.col)}), decreasing = TRUE), col = "#4f8cff", las = 2, ylab = "count")`);
          else return { unsupported: "Say which column to count, e.g. \"bar chart of counts by tissue\"." };
        } else L.push(`hist(${this.num(o.col!)}, breaks = 30, col = "#4f8cff", border = "white", main = "", xlab = ${S(o.col)})`);
        L.push(`invisible(dev.off())`, `cat("Saved plot to", ${out}, "\\n")`); break;
      }
      case "save": {
        const name = o.file || (this.data === "seqs" ? "output.fasta" : this.data === "lines" ? "output.txt" : "output.csv"); const t = this.target(name);
        if (o.counts && this.counts) L.push(`write.table(as.data.frame(${this.counts}), ${t}, sep = "\\t", quote = FALSE, row.names = FALSE)`);
        else if (this.data === "seqs" && !/\.(csv|tsv)$/i.test(name)) { this.help("write_fasta"); L.push(`write_fasta(${v}, ${t})`); }
        else if (this.data === "lines") L.push(`writeLines(${v}, ${t})`);
        else if (this.data === "json") { this.lib("jsonlite"); L.push(`jsonlite::write_json(${v}, ${t}, pretty = TRUE)`); }
        else L.push(/\.(tsv|tab)$/i.test(name) ? `write.table(${v}, ${t}, sep = "\\t", quote = FALSE, row.names = FALSE)` : `write.csv(${v}, ${t}, row.names = FALSE)`);
        L.push(`cat("Saved", ${t}, "\\n")`); break;
      }
      // ---------------- math
      case "assign": L.push(`${o.name} <- ${this.e(o.expr)}`, `cat(${S(o.name + " =")}, ${o.name}, "\\n")`); break;
      case "vector":
        if (o.values) L.push(`${o.name} <- c(${o.values.join(", ")})`);
        else { const [a, b, st] = o.range!; L.push(`${o.name} <- seq(${this.e(a)}, ${this.e(b)}${st ? `, by = ${this.e(st)}` : ""})`); }
        L.push(`cat(${S(o.name + " =")}, ${o.name}, "\\n")`); this.vectors.add(o.name); break;
      case "matrix": L.push(`${o.name} <- matrix(c(${o.rows.flat().join(", ")}), nrow = ${o.rows.length}, byrow = TRUE)`, `cat(${S(o.name + " =\n")})`, `print(${o.name})`); this.matrices.add(o.name); break;
      case "update": L.push(`${o.name} <- ${o.name} ${o.op} ${this.e(o.expr)}`, `cat(${S(o.name + " =")}, ${o.name}, "\\n")`); break;
      case "calc": L.push(`result <- ${this.e(o.expr)}`, `cat(${S(o.text.trim() + " =")}, result, "\\n")`); break;
      case "printexpr": L.push(`print(${this.e(o.expr)})`); break;
      case "printvar": L.push(this.funcs.has(o.name) ? `print(${o.name})` : this.matrices.has(o.name) ? `print(${o.name})` : `cat(${S(o.name + " =")}, ${o.name}, "\\n")`); break;
      case "loop":
        if (o.overVec) L.push(`for (${o.v} in ${o.overVec}) {`, ...this.body(o.body), `}`);
        else L.push(`for (${o.v} in seq(${this.e(o.from)}, ${this.e(o.to)}${o.step ? `, by = ${this.e(o.step)}` : ""})) {`, ...this.body(o.body), `}`);
        break;
      case "repeat": L.push(`for (step in seq_len(${this.e(o.n)})) {`, ...this.body(o.body), `}`); break;
      case "while": L.push(`while (${this.cmp(o.cond)}) {`, ...this.body(o.body), `}`); break;
      case "if": L.push(`if (${this.cmp(o.cond)}) {`, ...this.body(o.then), ...(o.else ? [`} else {`, ...this.body(o.else)] : []), `}`); break;
      case "sumrange": L.push(`result <- ${o.fn === "sum" ? "sum" : "prod"}(sapply(seq(${this.e(o.from)}, ${this.e(o.to)}), function(${o.v}) ${this.e(o.expr)}))`, `cat(${S(o.text + " =")}, result, "\\n")`); break;
      case "func": this.funcs.set(o.name, { params: o.params, body: o.body }); L.push(`${o.name} <- function(${o.params.join(", ")}) ${this.e(o.body)}`); break;
      case "deriv": {
        const ex = inlineFuncs(o.expr, this.funcs, true);
        const funcsUsed: string[] = []; const walk = (x: Expr) => { if (x.k === "call") { funcsUsed.push(x.f); x.args.forEach(walk); } if (x.k === "bin") { walk(x.a); walk(x.b); } if (x.k === "neg") walk(x.a); }; walk(ex);
        if (funcsUsed.every((f) => D_OK.has(f) || f === "ln") && !JSON.stringify(ex).includes('"op":"%"')) {
          L.push(`expr <- quote(${this.e(ex)})`, `derivative <- expr`, `for (k in seq_len(${o.order})) derivative <- D(derivative, ${S(o.v)})`, `cat(${S(`d${o.order > 1 ? "^" + o.order : ""}/d${o.v}${o.order > 1 ? "^" + o.order : ""} =`)}, deparse(derivative), "\\n")`);
          if (o.at) L.push(`cat(${S(`at ${o.v} =`)}, ${this.e(o.at)}, ":", eval(derivative, list(${o.v} = ${this.e(o.at)})), "\\n")`);
        } else {
          let d = ex; for (let k = 0; k < o.order; k++) d = derive(d, o.v);
          L.push(`# R's D() can't differentiate this, so the derivative was worked out by BioPad:`, `derivative <- quote(${this.e(d)})`, `cat("derivative =", deparse(derivative), "\\n")`);
          if (o.at) L.push(`cat(${S(`at ${o.v} =`)}, ${this.e(o.at)}, ":", eval(derivative, list(${o.v} = ${this.e(o.at)})), "\\n")`);
        }
        break;
      }
      case "integral": {
        const ex = inlineFuncs(o.expr, this.funcs, true);
        if (o.from && o.to) L.push(`f <- function(${o.v}) sapply(${o.v}, function(${o.v}) ${this.e(ex)})`, `area <- integrate(f, ${this.e(o.from).replace(/^Inf$|^oo$/, "Inf")}, ${this.e(o.to).replace(/^oo$/, "Inf")})`, `print(area)`);
        else { this.lib("Ryacas"); L.push(`antiderivative <- Ryacas::yac_str(${S(`Integrate(${o.v}) ${this.yacas(ex)}`)})`, `cat("integral =", antiderivative, "+ C\\n")`); }
        break;
      }
      case "solve": {
        this.help("solve"); const ex = inlineFuncs({ k: "bin", op: "-", a: o.lhs, b: o.rhs }, this.funcs, true);
        const others = [...vars(ex)].filter((x) => x !== o.v);
        if (others.length) L.push(`# uses the current values of ${others.join(", ")}`);
        L.push(`f <- ${this.fn(ex, o.v)}`, `roots <- find_roots(f)`, `if (length(roots) == 0) cat("no real solution between -100 and 100\\n") else cat(${S(o.v + " =")}, roots, "\\n")`); break;
      }
      case "limit": { this.help("limit"); const to = o.to.k === "var" && o.to.n === "oo" ? "Inf" : this.e(o.to); L.push(`f <- ${this.fn(inlineFuncs(o.expr, this.funcs, true), o.v)}`, `cat("limit =", numeric_limit(f, ${to}), "\\n")`); break; }
      case "algebra": { this.lib("Ryacas"); const fn = { simplify: "Simplify", expand: "Expand", factor: "Factor" }[o.fn]; L.push(`result <- Ryacas::yac_str(${S(`${fn}(${this.yacas(o.expr)})`)})`, `cat(${S(o.fn + ":")}, result, "\\n")`); break; }
      case "matop": {
        if (o.op === "eigen") { L.push(`e <- eigen(${o.a})`, `cat("eigenvalues:", e$values, "\\n")`, `cat("eigenvectors:\\n")`, `print(e$vectors)`); break; }
        const m: Record<string, string> = { inverse: `solve(${o.a})`, det: `det(${o.a})`, transpose: `t(${o.a})`, mul: `${o.a} %*% ${o.b}`, solve: `solve(${o.a}, ${o.b})`, rank: `qr(${o.a})$rank` };
        L.push(`result <- ${m[o.op]}`, `cat(${S(o.op === "mul" ? `${o.a} × ${o.b} =\n` : o.op + ":\n")})`, `print(result)`); break;
      }
      case "primes": this.help("primes"); L.push(`primes <- primes_up_to(${o.upto})`, `cat(length(primes), "primes up to ${o.upto}:", primes, "\\n")`); break;
      case "fib": this.help("fib"); L.push(`print(fibonacci(${o.n}))`); break;
      case "isprime": this.help("isprime"); L.push(`n <- ${this.e(o.n)}`, `cat(n, if (is_prime(n)) "is prime" else "is not prime", "\\n")`); break;
      case "random": L.push(o.dist === "normal" ? `${o.name} <- rnorm(${o.n}, mean = ${o.p1}, sd = ${o.p2})` : o.dist === "int" ? `${o.name} <- sample(${Math.round(o.p1)}:${Math.round(o.p2)}, ${o.n}, replace = TRUE)` : `${o.name} <- runif(${o.n}, ${o.p1}, ${o.p2})`, `print(head(${o.name}, 10))`); this.vectors.add(o.name); break;
      case "round": L.push(`${o.name} <- round(${o.name}, ${o.digits})`, `print(${o.name})`); break;
      // ---------------- statistics
      case "corr": L.push(`test <- cor.test(${this.num(o.x)}, ${this.num(o.y)}, method = ${S(o.method)}${o.method === "pearson" ? "" : ", exact = FALSE"})`, `cat(${S(`${o.method} correlation between ${o.x} and ${o.y}:`)}, sprintf("%.4f", test$estimate), " p =", signif(test$p.value, 4), "\\n")`); break;
      case "regress": {
        if (this.data !== "df") return { unsupported: "Regression needs a table. Read a CSV first, or \"use the example data\"." };
        const rhs = o.kind === "poly" ? [q(o.xs[0]), ...Array.from({ length: (o.degree || 2) - 1 }, (_, i) => `I(${q(o.xs[0])}^${i + 2})`)].join(" + ") : o.xs.map(q).join(" + ");
        if (o.guessed) L.push(`# assumed: ${o.y} is the outcome, ${o.xs.join(", ")} are the predictors`);
        L.push(o.kind === "logistic" ? `model <- glm(${q(o.y)} ~ ${rhs}, data = ${v}, family = binomial)` : `model <- lm(${q(o.y)} ~ ${rhs}, data = ${v})`, `print(summary(model))`); break;
      }
      case "ttest":
        if (o.group) L.push(`print(t.test(${q(o.a)} ~ ${q(o.group)}, data = ${v}))`);
        else if (o.b) L.push(`print(t.test(${this.num(o.a)}, ${this.num(o.b)}${o.paired ? ", paired = TRUE" : ""}))`);
        else L.push(`print(t.test(${this.num(o.a)}, mu = ${o.mu ?? 0}))`);
        break;
      case "wilcox":
        if (o.group) L.push(`print(wilcox.test(${q(o.a)} ~ ${q(o.group)}, data = ${v}, exact = FALSE))`);
        else L.push(`print(wilcox.test(${this.num(o.a)}, ${this.num(o.b!)}${o.paired ? ", paired = TRUE" : ""}, exact = FALSE))`);
        break;
      case "anova": L.push(`model <- aov(${q(o.y)} ~ factor(${q(o.group)}), data = ${v})`, `print(summary(model))`); break;
      case "chisq": L.push(`tab <- table(${this.col(o.a)}, ${this.col(o.b)})`, `print(tab)`, `print(suppressWarnings(chisq.test(tab)))`); break;
      case "normal": L.push(`print(shapiro.test(${this.num(o.col)}))`); break;
    }
    return { lines: L };
  }
  private body(ops: Op[]): string[] {
    const out: string[] = [];
    for (const o of ops) { const r = this.op(o); if ("unsupported" in r) out.push(`# not supported here: ${r.unsupported}`); else out.push(...r.lines); }
    return out.flatMap((l) => l.split("\n")).map((l) => "  " + l);
  }
  private cond(c: Cond): string {
    const v = this.v; const seq = this.data === "seqs";
    const field = (col: string, f?: string) => seq ? (f === "gc" ? (this.help("gc"), `gc_content(${v}$seq)`) : f === "len" ? `nchar(${v}$seq)` : f === "id" ? `${v}$id` : f === "seq" ? `${v}$seq` : `${v}$${q(col)}`) : `${v}$${q(col)}`;
    if (c.k === "text") { const f = `as.character(${field(c.col, c.field)})`; return c.how === "contains" ? `grepl(${S(c.str)}, ${f}, fixed = TRUE)` : c.how === "starts" ? `startsWith(${f}, ${S(c.str)})` : `endsWith(${f}, ${S(c.str)})`; }
    if (c.k === "empty") { const f = field(c.col); return c.not ? `!(is.na(${f}) | trimws(as.character(${f})) == "")` : `is.na(${f}) | trimws(as.character(${f})) == ""`; }
    const f = field(c.col, c.field);
    return c.num !== undefined ? `${seq ? f : `as.numeric(${f})`} ${c.op} ${c.num}` : `${f} ${c.op} ${S(c.str)}`;
  }
  assemble(blocks: { header: string; out: BlockOut }[]): { code: string; spans: [number, number][] } {
    const out: string[] = ["# Generated by BioPad from plain English. Edit freely.", "# Run with: Rscript script.R"];
    const cran = [...this.libs].filter((x) => !x.startsWith("bioc:")), bioc = [...this.libs].filter((x) => x.startsWith("bioc:")).map((x) => x.slice(5));
    if (this.libs.size) out.push(
      `# install missing packages into your personal library`,
      `user_lib <- Sys.getenv("R_LIBS_USER")`,
      `if (nzchar(user_lib)) { dir.create(user_lib, recursive = TRUE, showWarnings = FALSE); .libPaths(c(user_lib, .libPaths())) }`,
      ...(cran.length ? [`for (pkg in c(${cran.map((x) => S(x)).join(", ")})) {`, `  if (!requireNamespace(pkg, quietly = TRUE)) install.packages(pkg, lib = .libPaths()[1], repos = "https://cloud.r-project.org")`, `}`] : []),
      ...(bioc.length ? [`for (pkg in c(${bioc.map((x) => S(x)).join(", ")})) {`, `  if (!requireNamespace(pkg, quietly = TRUE)) {`, `    if (!requireNamespace("BiocManager", quietly = TRUE)) install.packages("BiocManager", lib = .libPaths()[1], repos = "https://cloud.r-project.org")`, `    BiocManager::install(pkg, lib = .libPaths()[1], ask = FALSE, update = FALSE)`, `  }`, `}`] : []));    out.push("");
    for (const h of ["home", "gc", "revcomp", "translate", "read_fasta", "read_fastq", "read_vcf", "read_bed", "read_gff", "read_sam", "write_fasta", "primes", "isprime", "fib", "gcd", "demo", "solve", "limit"]) if (this.helpers.has(h)) out.push(...HELP[h].split("\n"), "");
    for (const code of this.extra.values()) out.push(...code.split("\n"), "");
    const spans: [number, number][] = [];
    for (const b of blocks) {
      const start = out.length; out.push(`# ${b.header}`);
      if ("unsupported" in b.out) out.push(`# TODO: ${b.out.unsupported}`); else { if (b.out.note) out.push(`# ${b.out.note}`); out.push(...b.out.lines.flatMap((l) => l.split("\n"))); }
      out.push(""); spans.push([start, out.length - 2]);
    }
    return { code: out.join("\n").trimEnd() + "\n", spans };
  }
}
