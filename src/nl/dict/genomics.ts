// Genomic files read as tables: VCF (CHROM POS ID REF ALT QUAL FILTER INFO [FORMAT samples...]),
// BED (chrom start end [name score strand ...], 0-based half-open) and GFF3/GTF (seqid source type start end score strand phase attributes, 1-based).
// Python: pandas DataFrame.  R: data.frame.  PowerShell: objects from Import-Csv/ConvertFrom-Csv.
import { Entry, helper } from "./core";

const R = String.raw;
const CPP_WHY = "Genomic file sentences are written for Python, R and PowerShell; switch the language to one of those (C++ can still read VCF files as a table).";
const G = (id: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "r" | "ps"> & Partial<Pick<Entry, "cpp">>, more: Partial<Entry> = {}): Entry =>
  ({ id, group: "Genomic files (VCF, BED, GFF, SAM)", patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", needsTable: true, why: CPP_WHY, ...code, ...more });

helper("cpp", "gcols", R`static std::string chrom_column(const Table& t) { for (const char* c : {"CHROM", "chrom", "seqid", "RNAME", "seqnames", "chr"}) for (auto& x : t.cols) if (x == c) return c; throw std::runtime_error("no chromosome column"); }
static bool has_col(const Table& t, const std::string& c) { for (auto& x : t.cols) if (x == c) return true; return false; }
static std::vector<std::pair<double, double>> row_span(const Table& t) {
    // 0-based half-open start/end of every row, for VCF, BED, GFF or SAM tables
    std::vector<std::pair<double, double>> out;
    if (has_col(t, "CIGAR")) { auto pos = t.num("POS"); auto cig = t.str("CIGAR");
        for (size_t i = 0; i < pos.size(); ++i) { double len = 0, n = 0; for (char c : cig[i]) { if (std::isdigit((unsigned char)c)) n = n * 10 + (c - '0'); else { if (std::string("MDN=X").find(c) != std::string::npos) len += n; n = 0; } } out.push_back({pos[i] - 1, pos[i] - 1 + len}); }
        return out; }
    if (has_col(t, "POS")) { auto pos = t.num("POS"); auto ref = t.str("REF"); for (size_t i = 0; i < pos.size(); ++i) out.push_back({pos[i] - 1, pos[i] - 1 + ref[i].size()}); return out; }
    auto a = t.num("start"), b = t.num("end"); bool gff = has_col(t, "seqid"); for (size_t i = 0; i < a.size(); ++i) out.push_back({gff ? a[i] - 1 : a[i], b[i]}); return out;
}
static void count_by(const Table& t, const std::string& col) { std::map<std::string, long long> c; for (auto& v : t.str(col)) c[v]++; for (auto& [k, n] : c) std::cout << k << "\t" << n << "\n"; }
static void keep_rows(Table& t, const std::function<bool(size_t)>& keep, const std::string& what) {
    std::vector<std::vector<std::string>> rows; for (size_t i = 0; i < t.rows.size(); ++i) if (keep(i)) rows.push_back(t.rows[i]);
    std::cout << t.rows.size() - rows.size() << " " << what << " removed, " << rows.size() << " left\n"; t.rows = rows; }`);
// --- shared helpers: find the chromosome column, start/end of each row whatever the format
helper("python", "gcols", R`import re


def chrom_column(df):
    return next(c for c in ("CHROM", "chrom", "seqid", "RNAME", "seqnames", "chr") if c in df.columns)


def row_span(df):
    """(start, end) of every row as 0-based half-open coordinates, for VCF, BED or GFF tables."""
    if "CIGAR" in df.columns:
        start = df["POS"].astype(int) - 1
        ref_len = df["CIGAR"].map(lambda c: sum(int(n) for n, op in re.findall(r"(\d+)([MDN=X])", c)))
        return start, start + ref_len
    if "POS" in df.columns:
        start = df["POS"].astype(int) - 1
        return start, start + df["REF"].str.len()
    if "seqid" in df.columns:
        return df["start"].astype(int) - 1, df["end"].astype(int)
    return df["start"].astype(int), df["end"].astype(int)`);
helper("r", "gcols", R`chrom_column <- function(df) intersect(c("CHROM", "chrom", "seqid", "RNAME", "seqnames", "chr"), names(df))[1]
row_span <- function(df) {
  # 0-based half-open start/end of every row, for VCF, BED or GFF tables
  if ("CIGAR" %in% names(df)) { s <- as.numeric(df$POS) - 1
    len <- vapply(regmatches(df$CIGAR, gregexpr("[0-9]+[MDN=X]", df$CIGAR)), function(x) sum(as.numeric(sub("[MDN=X]$", "", x))), 0)
    return(list(start = s, end = s + len)) }
  if ("POS" %in% names(df)) { s <- as.numeric(df$POS) - 1; return(list(start = s, end = s + nchar(df$REF))) }
  if ("seqid" %in% names(df)) return(list(start = as.numeric(df$start) - 1, end = as.numeric(df$end)))
  list(start = as.numeric(df$start), end = as.numeric(df$end))
}`);
helper("ps", "gcols", R`function Get-ChromColumn($rows) { foreach ($c in 'CHROM', 'chrom', 'seqid', 'RNAME', 'seqnames', 'chr') { if ($rows[0].PSObject.Properties.Name -contains $c) { return $c } } }
function Get-Span($r) {
    # 0-based half-open start/end of a VCF, BED or GFF row
    if ($r.PSObject.Properties.Name -contains 'CIGAR') { $s = [long]$r.POS - 1; $len = 0; foreach ($m in [regex]::Matches($r.CIGAR, '(\d+)[MDN=X]')) { $len += [long]$m.Groups[1].Value }; return @($s, ($s + $len)) }
    if ($r.PSObject.Properties.Name -contains 'POS') { $s = [long]$r.POS - 1; return @($s, ($s + $r.REF.Length)) }
    if ($r.PSObject.Properties.Name -contains 'seqid') { return @(([long]$r.start - 1), [long]$r.end) }
    return @([long]$r.start, [long]$r.end)
}`);
helper("python", "vtype", R`def variant_type(ref, alt):
    if alt in (".", "*") or alt.startswith("<"):
        return "other"
    if len(ref) == len(alt):
        return "SNV" if len(ref) == 1 else "MNV"
    return "insertion" if len(alt) > len(ref) else "deletion"`);
helper("r", "vtype", R`variant_type <- function(ref, alt) {
  ifelse(alt %in% c(".", "*") | startsWith(alt, "<"), "other",
    ifelse(nchar(ref) == nchar(alt), ifelse(nchar(ref) == 1, "SNV", "MNV"), ifelse(nchar(alt) > nchar(ref), "insertion", "deletion")))
}`);

export const GENOMICS: Entry[] = [
  G("per_chrom", ["count (the )?(variants|features|intervals|reads|alignments|rows) (per|by|on each|for each) (chromosome|contig|seqid|chrom|reference)", "(variants|features|intervals|reads) per (chromosome|contig|reference)"], "Count the variants per chromosome",
    { py: R`counts = {df}[chrom_column({df})].value_counts()
print(counts.sort_index().to_string())`,
      r: R`print(table({df}[[chrom_column({df})]]))`,
      ps: R`{df} | Group-Object (Get-ChromColumn {df}) | Sort-Object Name | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }`,
      cpp: R`count_by({df}, chrom_column({df}));` },
    { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"], pyHelpers: ["gcols"], rHelpers: ["gcols"], psHelpers: ["gcols"] }),
  G("per_strand", ["count (the )?(features|intervals|genes|rows) (per|by|on each) strand"], "Count the features per strand",
    { py: R`print({df}["strand"].value_counts().to_string())`, r: R`print(table({df}$strand))`,
      ps: R`{df} | Group-Object strand | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }`,
      cpp: R`count_by({df}, "strand");` }, { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"] }),
  G("titv", ["(ti/tv|titv|transition/transversion|transition-transversion|transition to transversion)( ratio)?"], "Transition/transversion ratio",
    { py: R`pairs = [(ref.upper(), alt.upper()) for ref, alts in zip({df}["REF"], {df}["ALT"]) for alt in alts.split(",") if len(ref) == 1 and len(alt) == 1]
transitions = {("A", "G"), ("G", "A"), ("C", "T"), ("T", "C")}
ti = sum(p in transitions for p in pairs)
tv = len(pairs) - ti
print("transitions", ti, " transversions", tv, " Ti/Tv", round(ti / tv, 3) if tv else "n/a")`,
      r: R`alt <- strsplit({df}$ALT, ",", fixed = TRUE); ref <- rep(toupper({df}$REF), lengths(alt)); alt <- toupper(unlist(alt))
snv <- nchar(ref) == 1 & nchar(alt) == 1
pair <- paste0(ref[snv], alt[snv])
ti <- sum(pair %in% c("AG", "GA", "CT", "TC")); tv <- length(pair) - ti
cat("transitions", ti, " transversions", tv, " Ti/Tv", if (tv > 0) round(ti / tv, 3) else "n/a", "\n")`,
      ps: R`$ti = 0; $tv = 0
foreach ($r in {df}) { foreach ($alt in $r.ALT.Split(',')) { if ($r.REF.Length -eq 1 -and $alt.Length -eq 1) { if ("AG GA CT TC".Contains(($r.REF + $alt).ToUpper())) { $ti++ } else { $tv++ } } } }
Write-Output ("transitions {0}  transversions {1}  Ti/Tv {2}" -f $ti, $tv, $(if ($tv) { [math]::Round($ti / $tv, 3) } else { 'n/a' }))`,
      cpp: R`{ auto ref = {df}.str("REF"), alt = {df}.str("ALT"); long long ti = 0, tv = 0;
  for (size_t i = 0; i < ref.size(); ++i) { std::stringstream ss(alt[i]); std::string a; while (std::getline(ss, a, ',')) if (ref[i].size() == 1 && a.size() == 1) { std::string p = ref[i] + a; for (auto& c : p) c = (char)std::toupper((unsigned char)c); (p == "AG" || p == "GA" || p == "CT" || p == "TC" ? ti : tv)++; } }
  std::cout << "transitions " << ti << "  transversions " << tv << "  Ti/Tv " << (tv ? std::to_string(std::round(1000.0 * ti / tv) / 1000).substr(0, 5) : std::string("n/a")) << "\n"; }` }, { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"] }),
  G("var_types", ["(count )?(the )?variant types", "count (the )?snps? and indels?", "how many snps? and indels?"], "Count the variant types",
    { py: R`types = [variant_type(ref, alt) for ref, alts in zip({df}["REF"], {df}["ALT"]) for alt in alts.split(",")]
print(pd.Series(types).value_counts().to_string())`,
      r: R`alt <- strsplit({df}$ALT, ",", fixed = TRUE); ref <- rep({df}$REF, lengths(alt))
print(table(variant_type(ref, unlist(alt))))`,
      ps: R`$types = foreach ($r in {df}) { foreach ($alt in $r.ALT.Split(',')) { if ($alt -eq '.' -or $alt -eq '*' -or $alt.StartsWith('<')) { 'other' } elseif ($alt.Length -eq $r.REF.Length) { if ($alt.Length -eq 1) { 'SNV' } else { 'MNV' } } elseif ($alt.Length -gt $r.REF.Length) { 'insertion' } else { 'deletion' } } }
$types | Group-Object | Sort-Object Count -Descending | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }`,
      cpp: R`{ auto ref = {df}.str("REF"), alt = {df}.str("ALT"); std::map<std::string, long long> c;
  for (size_t i = 0; i < ref.size(); ++i) { std::stringstream ss(alt[i]); std::string a; while (std::getline(ss, a, ',')) { std::string ty = a == "." || a == "*" || a[0] == '<' ? "other" : a.size() == ref[i].size() ? (a.size() == 1 ? "SNV" : "MNV") : a.size() > ref[i].size() ? "insertion" : "deletion"; c[ty]++; } }
  for (auto& [k, n] : c) std::cout << k << "\t" << n << "\n"; }` },
    { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"], pyHelpers: ["vtype"], rHelpers: ["vtype"], pyImports: ["import pandas as pd"] }),
  G("pass_only", ["keep (only )?(the )?(pass|passing|passed) variants", "keep (only )?(the )?variants that pass(ed)?( the| all)?( filters?)?", "remove (the )?filtered variants"], "Keep only the PASS variants",
    { py: R`n = len({df})
{df} = {df}[{df}["FILTER"].isin(["PASS", "."])]
print(n - len({df}), "filtered variants removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); {df} <- {df}[{df}$FILTER %in% c("PASS", "."), ]
cat(n - nrow({df}), "filtered variants removed,", nrow({df}), "left\n")`,
      ps: R`$n = {df}.Count; {df} = @({df} | Where-Object { $_.FILTER -eq 'PASS' -or $_.FILTER -eq '.' }); Write-Output "$($n - {df}.Count) filtered variants removed, $({df}.Count) left"`,
      cpp: R`{ auto f = {df}.str("FILTER"); keep_rows({df}, [&](size_t i) { return f[i] == "PASS" || f[i] == "."; }, "filtered variants"); }` }, { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"] }),
  G("qual_min", ["keep (the )?variants with (a )?(qual|quality)( score)? (of )?(at least|above|over|greater than|>=?) {q}", "(remove|drop) (the )?variants with (a )?(qual|quality) (below|under|less than) {q}"], "Keep the variants with a quality of at least 30",
    { py: R`n = len({df})
{df} = {df}[pd.to_numeric({df}["QUAL"], errors="coerce") >= {q}]
print(n - len({df}), "variants removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); q <- suppressWarnings(as.numeric({df}$QUAL)); {df} <- {df}[!is.na(q) & q >= {q}, ]
cat(n - nrow({df}), "variants removed,", nrow({df}), "left\n")`,
      ps: R`$n = {df}.Count; $q = 0.0; {df} = @({df} | Where-Object { [double]::TryParse($_.QUAL, [ref]$q) -and $q -ge {q} }); Write-Output "$($n - {df}.Count) variants removed, $({df}.Count) left"`,
      cpp: R`{ auto q = {df}.num("QUAL"); keep_rows({df}, [&](size_t i) { return !std::isnan(q[i]) && q[i] >= {q}; }, "variants"); }` },
    { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"], slots: { q: "num" }, pyImports: ["import pandas as pd"] }),
  G("info_field", ["extract {k} from (the )?info( column| field)?", "(get|add) (the )?{k} (value|field) from (the )?info( column| field)?"], "Extract DP from the INFO column",
    { py: R`{df}["{k:txt}"] = {df}["INFO"].str.extract(r"(?:^|;){k:txt}=([^;]*)", expand=False)
if {df}["{k:txt}"].notna().any():
    numbers = pd.to_numeric({df}["{k:txt}"], errors="coerce")
    if numbers.notna().sum() == {df}["{k:txt}"].notna().sum():
        {df}["{k:txt}"] = numbers
else:  # a flag such as DB or SOMATIC
    {df}["{k:txt}"] = {df}["INFO"].str.contains(r"(?:^|;){k:txt}(?:;|$)")
print({df}[[chrom_column({df}), "POS", "{k:txt}"]].head(10).to_string(index=False))`,
      r: R`m <- regmatches({df}$INFO, regexpr("(^|;){k:txt}=[^;]*", {df}$INFO)); v <- rep(NA_character_, nrow({df}))
v[grepl("(^|;){k:txt}=", {df}$INFO)] <- sub("^;?{k:txt}=", "", m)
num <- suppressWarnings(as.numeric(v)); {df}[["{k:txt}"]] <- if (all(is.na(num) == is.na(v))) num else v
print(head({df}[, c(chrom_column({df}), "POS", "{k:txt}")], 10))`,
      ps: R`foreach ($r in {df}) { $m = [regex]::Match($r.INFO, '(?:^|;){k:txt}=([^;]*)'); $r | Add-Member -NotePropertyName '{k:txt}' -NotePropertyValue $(if ($m.Success) { $m.Groups[1].Value } else { $null }) -Force }
{df} | Select-Object -First 10 CHROM, POS, '{k:txt}' | Format-Table -AutoSize | Out-String -Width 200 | Write-Output` },
    { slots: { k: "var" }, pyHelpers: ["gcols"], rHelpers: ["gcols"], pyImports: ["import pandas as pd"] }),
  G("genotypes", ["count (the )?genotypes( per sample)?", "genotype counts( per sample)?", "(het|heterozygous) and (hom|homozygous) (counts|calls)( per sample)?"], "Count the genotypes per sample",
    { py: R`samples = [c for c in list({df}.columns)[list({df}.columns).index("FORMAT") + 1:] if not pd.api.types.is_numeric_dtype({df}[c]) and {df}[c].astype(str).str.contains(r"[:/|]|^\.$").all()]
def call(gt):
    gt = gt.split(":")[0].replace("|", "/")
    if "." in gt:
        return "missing"
    alleles = gt.split("/")
    return "hom ref" if set(alleles) == {"0"} else "het" if len(set(alleles)) > 1 else "hom alt"
table = pd.DataFrame({s: {df}[s].map(call).value_counts() for s in samples}).fillna(0).astype(int)
print(table.to_string())`,
      r: R`samples <- names({df})[(which(names({df}) == "FORMAT") + 1):ncol({df})]
samples <- samples[vapply(samples, function(s) is.character({df}[[s]]) && all(grepl("[:/|]|^\\.$", {df}[[s]])), TRUE)]
call <- function(gt) { gt <- gsub("|", "/", sub(":.*$", "", gt), fixed = TRUE)
  ifelse(grepl(".", gt, fixed = TRUE), "missing", vapply(strsplit(gt, "/", fixed = TRUE), function(a) if (all(a == "0")) "hom ref" else if (length(unique(a)) > 1) "het" else "hom alt", "")) }
print(sapply(samples, function(s) table(factor(call({df}[[s]]), levels = c("hom ref", "het", "hom alt", "missing")))))`,
      ps: R`$names = @({df}[0].PSObject.Properties.Name); $samples = @($names[([array]::IndexOf($names, 'FORMAT') + 1)..($names.Count - 1)] | Where-Object { $s = $_; @({df} | Where-Object { [string]$_.$s -notmatch '[:/|]|^\.$' }).Count -eq 0 })
foreach ($s in $samples) {
    $c = [ordered]@{ 'hom ref' = 0; 'het' = 0; 'hom alt' = 0; 'missing' = 0 }
    foreach ($r in {df}) { $gt = $r.$s.Split(':')[0].Replace('|', '/'); if ($gt.Contains('.')) { $c['missing']++ } else { $a = @($gt.Split('/') | Select-Object -Unique); if ($a.Count -gt 1) { $c['het']++ } elseif ($a[0] -eq '0') { $c['hom ref']++ } else { $c['hom alt']++ } } }
    Write-Output ("{0}: hom ref {1}, het {2}, hom alt {3}, missing {4}" -f $s, $c['hom ref'], $c['het'], $c['hom alt'], $c['missing'])
}` },
    { pyImports: ["import pandas as pd"] }),
  G("region", ["(keep )?(the )?(variants|features|intervals|reads|alignments|rows) on {c} between {a} and {b}", "(keep )?(the )?(variants|features|intervals|reads|alignments|rows) in (the region )?{c}:{a}-{b}"], "Keep the variants on chr1 between 10000 and 50000",
    { py: R`start, end = row_span({df})
inside = ({df}[chrom_column({df})].astype(str) == "{c:txt}") & (end > {a} - 1) & (start < {b})
n = len({df})
{df} = {df}[inside]
print(len({df}), "of", n, "rows lie in {c:txt}:{a}-{b}")`,
      r: R`sp <- row_span({df}); inside <- as.character({df}[[chrom_column({df})]]) == "{c:txt}" & sp$end > {a} - 1 & sp$start < {b}
n <- nrow({df}); {df} <- {df}[inside, ]
cat(nrow({df}), "of", n, "rows lie in {c:txt}:{a}-{b}\n")`,
      ps: R`$col = Get-ChromColumn {df}; $n = {df}.Count
{df} = @({df} | Where-Object { $sp = Get-Span $_; $_.$col -eq '{c:txt}' -and $sp[1] -gt ({a} - 1) -and $sp[0] -lt {b} })
Write-Output "$({df}.Count) of $n rows lie in {c:txt}:{a}-{b}"`,
      cpp: R`{ auto sp = row_span({df}); auto ch = {df}.str(chrom_column({df})); size_t n = ch.size(); keep_rows({df}, [&](size_t i) { return ch[i] == "{c:txt}" && sp[i].second > {a} - 1 && sp[i].first < {b}; }, "rows outside the region"); std::cout << {df}.rows.size() << " of " << n << " rows lie in {c:txt}:{a}-{b}\n"; }` },
    { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"], slots: { c: "var", a: "int", b: "int" }, pyHelpers: ["gcols"], rHelpers: ["gcols"], psHelpers: ["gcols"] }),
  G("interval_len", ["(total |the )?length of (the |all )?(intervals|features|regions|genes)", "(interval|feature|region) lengths", "how many bases (do the|are in the) (intervals|regions|features)( cover)?"], "Total length of the intervals",
    { py: R`start, end = row_span({df})
lengths = end - start
for label, value in [("intervals", len(lengths)), ("total bases", int(lengths.sum())), ("mean", round(lengths.mean(), 1)), ("median", lengths.median()), ("shortest", int(lengths.min())), ("longest", int(lengths.max()))]:
    print(label, value)`,
      r: R`sp <- row_span({df}); len <- sp$end - sp$start
cat(paste(c("intervals", "total bases", "mean", "median", "shortest", "longest"), c(length(len), sum(len), round(mean(len), 1), median(len), min(len), max(len))), sep = "\n")`,
      ps: R`$len = @({df} | ForEach-Object { $sp = Get-Span $_; $sp[1] - $sp[0] }); $m = $len | Measure-Object -Sum -Average -Minimum -Maximum
Write-Output "intervals $($m.Count)"; Write-Output "total bases $($m.Sum)"; Write-Output ("mean {0:F1}" -f $m.Average); $ls = @($len | Sort-Object); $lc = $ls.Count; Write-Output ("median {0:F1}" -f $(if ($lc % 2) { $ls[($lc - 1) / 2] } else { ($ls[$lc / 2 - 1] + $ls[$lc / 2]) / 2 })); Write-Output "shortest $($m.Minimum)"; Write-Output "longest $($m.Maximum)"`,
      cpp: R`{ auto sp = row_span({df}); std::vector<double> len; for (auto& [a, b] : sp) len.push_back(b - a); std::sort(len.begin(), len.end()); double tot = 0; for (double x : len) tot += x;
  std::cout << "intervals " << len.size() << "\ntotal bases " << (long long)tot << "\nmean " << tot / len.size() << "\nmedian " << (len.size() % 2 ? len[len.size() / 2] : (len[len.size() / 2 - 1] + len[len.size() / 2]) / 2) << "\nshortest " << len.front() << "\nlongest " << len.back() << "\n"; }` },
    { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"], pyHelpers: ["gcols"], rHelpers: ["gcols"], psHelpers: ["gcols"] }),
  G("merge_iv", ["merge (the )?overlapping (intervals|features|regions)", "merge (the )?(intervals|regions)"], "Merge the overlapping intervals",
    { py: R`start, end = row_span({df})
iv = pd.DataFrame({"chrom": {df}[chrom_column({df})].astype(str).values, "start": start.values, "end": end.values}).sort_values(["chrom", "start"])
merged = []
for chrom, s, e in iv.itertuples(index=False):
    if merged and merged[-1][0] == chrom and s <= merged[-1][2]:
        merged[-1][2] = max(merged[-1][2], e)
    else:
        merged.append([chrom, s, e])
print(len(iv), "intervals merged into", len(merged), "covering", sum(e - s for _, s, e in merged), "bases")
{df} = pd.DataFrame(merged, columns=["chrom", "start", "end"])`,
      r: R`sp <- row_span({df}); iv <- data.frame(chrom = as.character({df}[[chrom_column({df})]]), start = sp$start, end = sp$end)
iv <- iv[order(iv$chrom, iv$start), ]; out <- list()
for (i in seq_len(nrow(iv))) { k <- length(out)
  if (k > 0 && out[[k]]$chrom == iv$chrom[i] && iv$start[i] <= out[[k]]$end) out[[k]]$end <- max(out[[k]]$end, iv$end[i]) else out[[k + 1]] <- iv[i, ] }
merged <- do.call(rbind, out); rownames(merged) <- NULL
cat(nrow(iv), "intervals merged into", nrow(merged), "covering", sum(merged$end - merged$start), "bases\n")
{df} <- merged`,
      ps: R`$col = Get-ChromColumn {df}
$iv = @({df} | ForEach-Object { $sp = Get-Span $_; [pscustomobject]@{ chrom = [string]$_.$col; start = $sp[0]; end = $sp[1] } } | Sort-Object chrom, start)
$merged = [System.Collections.Generic.List[object]]::new()
foreach ($x in $iv) { $last = if ($merged.Count) { $merged[$merged.Count - 1] } else { $null }
    if ($last -and $last.chrom -eq $x.chrom -and $x.start -le $last.end) { $last.end = [math]::Max($last.end, $x.end) } else { $merged.Add([pscustomobject]@{ chrom = $x.chrom; start = $x.start; end = $x.end }) } }
Write-Output "$($iv.Count) intervals merged into $($merged.Count) covering $(($merged | ForEach-Object { $_.end - $_.start } | Measure-Object -Sum).Sum) bases"
{df} = @($merged)` },
    { pyHelpers: ["gcols"], rHelpers: ["gcols"], psHelpers: ["gcols"], pyImports: ["import pandas as pd"] }),
  G("by_type", ["count (the )?features (by|per) type", "(feature|annotation) types", "how many (genes|exons|features) of each type"], "Count the features by type",
    { py: R`print({df}["type"].value_counts().to_string())`, r: R`print(sort(table({df}$type), decreasing = TRUE))`,
      ps: R`{df} | Group-Object type | Sort-Object Count -Descending | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }`,
      cpp: R`count_by({df}, "type");` }, { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"] }),
  G("keep_type", ["keep (only )?(the )?{t} features", "keep (only )?(the )?features of type {t}"], "Keep only the gene features",
    { py: R`n = len({df})
{df} = {df}[{df}["type"] == "{t:txt}"]
print(len({df}), "of", n, "features are {t:txt}")`,
      r: R`n <- nrow({df}); {df} <- {df}[{df}$type == "{t:txt}", ]; cat(nrow({df}), "of", n, "features are {t:txt}\n")`,
      ps: R`$n = {df}.Count; {df} = @({df} | Where-Object { $_.type -eq '{t:txt}' }); Write-Output "$({df}.Count) of $n features are {t:txt}"`,
      cpp: R`{ auto ty = {df}.str("type"); size_t n = ty.size(); keep_rows({df}, [&](size_t i) { return ty[i] == "{t:txt}"; }, "other features"); std::cout << {df}.rows.size() << " of " << n << " features are {t:txt}\n"; }` },
    { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"], slots: { t: "var" } }),
  G("gff_attr", ["extract {k} from (the )?attributes( column)?", "(get|add) (the )?{k} (attribute|from the attributes)"], "Extract gene_id from the attributes",
    { py: R`{df}["{k:txt}"] = {df}["attributes"].str.extract(r'(?:^|;)\s*{k:txt}[= ]"?([^";]+)"?', expand=False)
print({df}[["seqid", "type", "start", "end", "{k:txt}"]].head(10).to_string(index=False))`,
      r: R`m <- regmatches({df}$attributes, regexec('(^|;)\\s*{k:txt}[= ]"?([^";]+)"?', {df}$attributes))
{df}[["{k:txt}"]] <- vapply(m, function(x) if (length(x)) x[3] else NA_character_, "")
print(head({df}[, c("seqid", "type", "start", "end", "{k:txt}")], 10))`,
      ps: R`foreach ($r in {df}) { $m = [regex]::Match($r.attributes, '(?:^|;)\s*{k:txt}[= ]"?([^";]+)"?'); $r | Add-Member -NotePropertyName '{k:txt}' -NotePropertyValue $(if ($m.Success) { $m.Groups[1].Value } else { $null }) -Force }
{df} | Select-Object -First 10 seqid, type, start, end, '{k:txt}' | Format-Table -AutoSize | Out-String -Width 200 | Write-Output` },
    { slots: { k: "var" } }),
  G("to_bed", "(save|write|export) (the )?(variants|features|intervals|regions|reads|alignments|rows) (as|to) (a )?bed( file)? {p}", "Save the features as a BED file \"genes.bed\"",
    { py: R`start, end = row_span({df})
name_col = next((c for c in ("name", "ID", "gene_id", "gene_name") if c in {df}.columns), None)
bed = pd.DataFrame({"chrom": {df}[chrom_column({df})].values, "start": start.values, "end": end.values})
if name_col:
    bed["name"] = {df}[name_col].values
bed.to_csv({p}, sep="\t", header=False, index=False)
print("wrote", len(bed), "intervals to", {p})`,
      r: R`sp <- row_span({df}); bed <- data.frame(chrom = {df}[[chrom_column({df})]], start = format(sp$start, scientific = FALSE, trim = TRUE), end = format(sp$end, scientific = FALSE, trim = TRUE))
nm <- intersect(c("name", "ID", "gene_id", "gene_name"), names({df}))[1]; if (!is.na(nm)) bed$name <- {df}[[nm]]
write.table(bed, {p}, sep = "\t", quote = FALSE, row.names = FALSE, col.names = FALSE)
cat("wrote", nrow(bed), "intervals to", {p}, "\n")`,
      ps: R`$col = Get-ChromColumn {df}
$out = foreach ($r in {df}) { $sp = Get-Span $r; "{0}$([char]9){1}$([char]9){2}" -f $r.$col, $sp[0], $sp[1] }
[System.IO.File]::WriteAllLines((Join-Path (Get-Location) {p}), [string[]]$out)
Write-Output "wrote $(@($out).Count) intervals to $({p})"` },
    { slots: { p: "path" }, pyHelpers: ["gcols"], rHelpers: ["gcols"], psHelpers: ["gcols"], pyImports: ["import pandas as pd"] }),
  G("flagstat", ["(mapping|alignment) (statistics|summary|stats)", "flag (summary|statistics|stats)", "flagstat", "how many reads (are|were) mapped"], "Mapping statistics",
    { py: R`flag = {df}["FLAG"].astype(int)
total = len(flag)
primary = flag[(flag & 0x900) == 0]
counts = [("alignments", total), ("primary", len(primary)), ("secondary", int(((flag & 0x100) > 0).sum())), ("supplementary", int(((flag & 0x800) > 0).sum())),
          ("duplicates", int(((flag & 0x400) > 0).sum())), ("mapped (primary)", int(((primary & 0x4) == 0).sum())), ("paired", int(((primary & 0x1) > 0).sum())),
          ("properly paired", int(((primary & 0x2) > 0).sum())), ("QC failed", int(((flag & 0x200) > 0).sum()))]
for label, n in counts:
    print(f"{label:<18}{n:>10}" + (f"  ({100 * n / len(primary):.2f}%)" if label in ("mapped (primary)", "properly paired") and len(primary) else ""))`,
      r: R`flag <- as.integer({df}$FLAG); has <- function(bit) bitwAnd(flag, bit) > 0; primary <- !has(0x900)
n <- c(alignments = length(flag), primary = sum(primary), secondary = sum(has(0x100)), supplementary = sum(has(0x800)), duplicates = sum(has(0x400)),
       "mapped (primary)" = sum(primary & !has(0x4)), paired = sum(primary & has(0x1)), "properly paired" = sum(primary & has(0x2)), "QC failed" = sum(has(0x200)))
for (k in names(n)) cat(sprintf("%-18s%10d%s\n", k, n[[k]], if (k %in% c("mapped (primary)", "properly paired") && n[["primary"]] > 0) sprintf("  (%.2f%%)", 100 * n[[k]] / n[["primary"]]) else ""))`,
      ps: R`$f = @({df} | ForEach-Object { [int]$_.FLAG }); $p = @($f | Where-Object { ($_ -band 0x900) -eq 0 })
$c = [ordered]@{ 'alignments' = $f.Count; 'primary' = $p.Count; 'secondary' = @($f | Where-Object { $_ -band 0x100 }).Count; 'supplementary' = @($f | Where-Object { $_ -band 0x800 }).Count
  'duplicates' = @($f | Where-Object { $_ -band 0x400 }).Count; 'mapped (primary)' = @($p | Where-Object { -not ($_ -band 0x4) }).Count; 'paired' = @($p | Where-Object { $_ -band 0x1 }).Count
  'properly paired' = @($p | Where-Object { $_ -band 0x2 }).Count; 'QC failed' = @($f | Where-Object { $_ -band 0x200 }).Count }
foreach ($k in $c.Keys) { $pct = if (($k -eq 'mapped (primary)' -or $k -eq 'properly paired') -and $p.Count) { "  ({0:F2}%)" -f (100 * $c[$k] / $p.Count) } else { '' }; Write-Output ("{0,-18}{1,10}{2}" -f $k, $c[$k], $pct) }`,
      cpp: R`{ auto f = {df}.num("FLAG"); long long total = f.size(), primary = 0, sec = 0, sup = 0, dup = 0, mapped = 0, paired = 0, proper = 0, qc = 0;
  for (double x : f) { int v = (int)x; bool pr = (v & 0x900) == 0; primary += pr; sec += (v & 0x100) > 0; sup += (v & 0x800) > 0; dup += (v & 0x400) > 0; qc += (v & 0x200) > 0; if (pr) { mapped += (v & 0x4) == 0; paired += (v & 0x1) > 0; proper += (v & 0x2) > 0; } }
  auto row = [&](const char* k, long long n, bool pct) { std::cout << std::left << std::setw(18) << k << std::right << std::setw(10) << n; if (pct && primary) std::cout << "  (" << std::fixed << std::setprecision(2) << 100.0 * n / primary << "%)" << std::defaultfloat; std::cout << "\n"; };
  row("alignments", total, false); row("primary", primary, false); row("secondary", sec, false); row("supplementary", sup, false); row("duplicates", dup, false); row("mapped (primary)", mapped, true); row("paired", paired, false); row("properly paired", proper, true); row("QC failed", qc, false); }` }, { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"] }),
  G("mapped_only", ["keep (only )?(the )?mapped reads", "remove (the )?unmapped reads"], "Keep only the mapped reads",
    { py: R`n = len({df})
{df} = {df}[({df}["FLAG"].astype(int) & 0x4) == 0]
print(n - len({df}), "unmapped removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); {df} <- {df}[bitwAnd(as.integer({df}$FLAG), 4L) == 0, ]; cat(n - nrow({df}), "unmapped removed,", nrow({df}), "left\n")`,
      ps: R`$n = {df}.Count; {df} = @({df} | Where-Object { -not ([int]$_.FLAG -band 4) }); Write-Output "$($n - {df}.Count) unmapped removed, $({df}.Count) left"`,
      cpp: R`{ auto f = {df}.num("FLAG"); keep_rows({df}, [&](size_t i) { return ((int)f[i] & 0x4) == 0; }, "unmapped"); }` }, { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"] }),
  G("primary_only", ["keep (only )?(the )?primary (alignments|reads)", "remove (the )?(secondary|supplementary)( and (secondary|supplementary))? alignments"], "Keep only the primary alignments",
    { py: R`n = len({df})
{df} = {df}[({df}["FLAG"].astype(int) & 0x900) == 0]
print(n - len({df}), "secondary/supplementary removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); {df} <- {df}[bitwAnd(as.integer({df}$FLAG), 0x900L) == 0, ]; cat(n - nrow({df}), "secondary/supplementary removed,", nrow({df}), "left\n")`,
      ps: R`$n = {df}.Count; {df} = @({df} | Where-Object { -not ([int]$_.FLAG -band 0x900) }); Write-Output "$($n - {df}.Count) secondary/supplementary removed, $({df}.Count) left"`,
      cpp: R`{ auto f = {df}.num("FLAG"); keep_rows({df}, [&](size_t i) { return ((int)f[i] & 0x900) == 0; }, "secondary/supplementary"); }` }, { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"] }),
  G("mapq_min", ["keep (the )?(reads|alignments) with (a )?mapping quality (of )?(at least|above|over|>=?) {q}", "(remove|drop) (the )?(reads|alignments) with (a )?mapping quality (below|under|less than) {q}"], "Keep the reads with a mapping quality of at least 30",
    { py: R`n = len({df})
{df} = {df}[{df}["MAPQ"].astype(int) >= {q}]
print(n - len({df}), "removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); {df} <- {df}[as.integer({df}$MAPQ) >= {q}, ]; cat(n - nrow({df}), "removed,", nrow({df}), "left\n")`,
      ps: R`$n = {df}.Count; {df} = @({df} | Where-Object { [int]$_.MAPQ -ge {q} }); Write-Output "$($n - {df}.Count) removed, $({df}.Count) left"`,
      cpp: R`{ auto q = {df}.num("MAPQ"); keep_rows({df}, [&](size_t i) { return q[i] >= {q}; }, "alignments"); }` },
    { cppHelpers: ["mapinc", "fninc", "gcols"], cppNeeds: ["table"], slots: { q: "num" } }),
  G("mapq_dist", ["mapping quality (distribution|histogram|summary)", "(distribution|histogram|summary) of (the )?mapping qualit(y|ies)"], "Mapping quality distribution",
    { py: R`bins = pd.cut({df}["MAPQ"].astype(int), [-1, 0, 9, 19, 29, 39, 10 ** 6], labels=["0", "1-9", "10-19", "20-29", "30-39", "40+"])
print(bins.value_counts(sort=False).to_string())
print("mean MAPQ", round({df}["MAPQ"].astype(int).mean(), 2))`,
      r: R`q <- as.integer({df}$MAPQ); print(table(cut(q, c(-1, 0, 9, 19, 29, 39, Inf), labels = c("0", "1-9", "10-19", "20-29", "30-39", "40+")))); cat("mean MAPQ", round(mean(q), 2), "\n")`,
      ps: R`$labels = '0', '1-9', '10-19', '20-29', '30-39', '40+'; $counts = [ordered]@{}; foreach ($l in $labels) { $counts[$l] = 0 }
foreach ($r in {df}) { $q = [int]$r.MAPQ; $l = if ($q -eq 0) { '0' } elseif ($q -lt 10) { '1-9' } elseif ($q -lt 20) { '10-19' } elseif ($q -lt 30) { '20-29' } elseif ($q -lt 40) { '30-39' } else { '40+' }; $counts[$l]++ }
foreach ($l in $labels) { Write-Output "$l$([char]9)$($counts[$l])" }` },
    { pyImports: ["import pandas as pd"] }),
  G("insert_size", ["insert size (statistics|distribution|summary)", "(fragment|insert) sizes?"], "Insert size statistics",
    { py: R`flag = {df}["FLAG"].astype(int)
tlen = {df}.loc[((flag & 0x2) > 0) & ((flag & 0x900) == 0) & ({df}["TLEN"].astype(int) > 0), "TLEN"].astype(int)
if tlen.empty:
    print("no properly paired reads with an insert size")
else:
    for label, value in [("pairs", len(tlen)), ("mean", round(tlen.mean(), 1)), ("median", tlen.median()), ("sd", round(tlen.std(), 1)), ("min", tlen.min()), ("max", tlen.max())]:
        print(label, value)`,
      r: R`flag <- as.integer({df}$FLAG); t <- as.integer({df}$TLEN)[bitwAnd(flag, 2L) > 0 & bitwAnd(flag, 0x900L) == 0 & as.integer({df}$TLEN) > 0]
if (length(t) == 0) cat("no properly paired reads with an insert size\n") else cat(paste(c("pairs", "mean", "median", "sd", "min", "max"), c(length(t), round(mean(t), 1), median(t), round(sd(t), 1), min(t), max(t))), sep = "\n")`,
      ps: R`$t = @({df} | Where-Object { ([int]$_.FLAG -band 2) -and -not ([int]$_.FLAG -band 0x900) -and [long]$_.TLEN -gt 0 } | ForEach-Object { [long]$_.TLEN })
if (-not $t.Count) { Write-Output 'no properly paired reads with an insert size' } else { $m = $t | Measure-Object -Average -Minimum -Maximum; Write-Output "pairs $($t.Count)"; Write-Output ("mean {0:F1}" -f $m.Average); $ts = @($t | Sort-Object); $tc = $ts.Count; Write-Output ("median {0:F1}" -f $(if ($tc % 2) { $ts[($tc - 1) / 2] } else { ($ts[$tc / 2 - 1] + $ts[$tc / 2]) / 2 })); $tv = 0; foreach ($x in $t) { $tv += ($x - $m.Average) * ($x - $m.Average) }; Write-Output ("sd {0:F1}" -f [math]::Sqrt($tv / [math]::Max(1, $tc - 1))); Write-Output "min $($m.Minimum)"; Write-Output "max $($m.Maximum)" }` }),
  G("coverage", ["(read )?(coverage|depth)( per (chromosome|reference))?", "(coverage|depth) (along|across|on) {c}", "how (well|deeply) (is|are) (the )?(genome|reference) covered"], "Coverage per chromosome",
    { py: R`import matplotlib.pyplot as plt
start, end = row_span({df})
mapped = ({df}["FLAG"].astype(int) & 0x904) == 0 if "FLAG" in {df}.columns else pd.Series(True, index={df}.index)
chrom = {df}[chrom_column({df})].astype(str)
for name in sorted(chrom[mapped].unique()):
    sel = mapped & (chrom == name)
    s, e = start[sel].astype(int).values, end[sel].astype(int).values
    depth = np.zeros(int(e.max()) + 1, dtype=np.int64)
    np.add.at(depth, s, 1); np.add.at(depth, e, -1)
    depth = np.cumsum(depth)[:-1]
    span = depth[s.min():]
    print(f"{name}: reads {sel.sum()}, region {s.min() + 1}-{e.max()}, mean depth {span.mean():.2f}, max {span.max()}, covered {100 * (span > 0).mean():.1f}%")
    if name == "{c:txt}" or ("{c:txt}" == "" and name == sorted(chrom[mapped].unique())[0]):
        plt.figure(figsize=(9, 3)); plt.plot(np.arange(s.min(), len(depth)) + 1, span, linewidth=0.8)
        plt.xlabel(f"position on {name}"); plt.ylabel("depth"); plt.tight_layout(); plt.savefig("coverage.png", dpi=150); plt.close()
        print("Saved plot of", name, "to coverage.png")`,
      r: R`sp <- row_span({df}); chrom <- as.character({df}[[chrom_column({df})]])
mapped <- if ("FLAG" %in% names({df})) bitwAnd(as.integer({df}$FLAG), 0x904L) == 0 else rep(TRUE, nrow({df}))
first <- TRUE
for (name in sort(unique(chrom[mapped]))) {
  sel <- mapped & chrom == name; s <- sp$start[sel]; e <- sp$end[sel]
  d <- numeric(max(e) + 1); for (i in seq_along(s)) { d[s[i] + 1] <- d[s[i] + 1] + 1; d[e[i] + 1] <- d[e[i] + 1] - 1 }
  depth <- cumsum(d)[-length(d)]; span <- depth[(min(s) + 1):length(depth)]
  cat(sprintf("%s: reads %d, region %d-%d, mean depth %.2f, max %d, covered %.1f%%\n", name, sum(sel), min(s) + 1, max(e), mean(span), max(span), 100 * mean(span > 0)))
  if (name == "{c:txt}" || ("{c:txt}" == "" && first)) {
    png("coverage.png", width = 1350, height = 450, res = 150); plot((min(s) + 1):length(depth), span, type = "l", xlab = paste("position on", name), ylab = "depth"); invisible(dev.off())
    cat("Saved plot of", name, "to coverage.png\n") }
  first <- FALSE
}` },
    { slots: { c: "var" }, optional: ["c"], pyHelpers: ["gcols"], rHelpers: ["gcols"], pyImports: ["import numpy as np", "import pandas as pd"] }),
  G("hwe", ["hardy(-| )weinberg( equilibrium)?( test)?( for each variant| of (the )?(variants|genotypes))?", "(allele|alt allele) frequenc(y|ies)( of each variant| per variant)?"], "Hardy-Weinberg test for each variant",
    { py: R`from scipy import stats
samples = [c for c in list({df}.columns)[list({df}.columns).index("FORMAT") + 1:] if not pd.api.types.is_numeric_dtype({df}[c]) and {df}[c].astype(str).str.contains(r"[:/|]|^\.$").all()]
def counts(row):
    rr = ra = aa = 0
    for s in samples:
        gt = str(row[s]).split(":")[0].replace("|", "/")
        if "." in gt:
            continue
        alt = sum(a != "0" for a in gt.split("/"))
        rr, ra, aa = rr + (alt == 0), ra + (alt == 1), aa + (alt == 2)
    return rr, ra, aa
rows = []
for _, row in {df}.iterrows():
    rr, ra, aa = counts(row); n = rr + ra + aa
    if n == 0:
        continue
    q = (ra + 2 * aa) / (2 * n); p_ = 1 - q
    exp = [n * p_ ** 2, 2 * n * p_ * q, n * q ** 2]
    chi2 = sum((o - e) ** 2 / e for o, e in zip((rr, ra, aa), exp) if e > 0)
    rows.append((row["CHROM"], row["POS"], rr, ra, aa, round(q, 4), round(chi2, 4), stats.chi2.sf(chi2, 1)))
res = pd.DataFrame(rows, columns=["CHROM", "POS", "hom_ref", "het", "hom_alt", "alt_freq", "chi2", "p_hwe"])
print(res.head(20).to_string(index=False))
print((res["p_hwe"] < 0.05).sum(), "of", len(res), "variants deviate from Hardy-Weinberg at p < 0.05 (chi-square, 1 df)")`,
      r: R`samples <- names({df})[(which(names({df}) == "FORMAT") + 1):ncol({df})]
samples <- samples[vapply(samples, function(s) is.character({df}[[s]]) && all(grepl("[:/|]|^\\.$", {df}[[s]])), TRUE)]
res <- do.call(rbind, lapply(seq_len(nrow({df})), function(i) {
  gt <- gsub("|", "/", sub(":.*$", "", unlist({df}[i, samples])), fixed = TRUE); gt <- gt[!grepl(".", gt, fixed = TRUE)]
  alt <- vapply(strsplit(gt, "/", fixed = TRUE), function(a) sum(a != "0"), 0); rr <- sum(alt == 0); ra <- sum(alt == 1); aa <- sum(alt == 2); n <- rr + ra + aa
  if (n == 0) return(NULL); q <- (ra + 2 * aa) / (2 * n); p <- 1 - q; e <- c(n * p^2, 2 * n * p * q, n * q^2); o <- c(rr, ra, aa)
  chi2 <- sum(ifelse(e > 0, (o - e)^2 / e, 0))
  data.frame(CHROM = {df}$CHROM[i], POS = {df}$POS[i], hom_ref = rr, het = ra, hom_alt = aa, alt_freq = round(q, 4), chi2 = round(chi2, 4), p_hwe = pchisq(chi2, 1, lower.tail = FALSE)) }))
print(head(res, 20), row.names = FALSE)
cat(sum(res$p_hwe < 0.05), "of", nrow(res), "variants deviate from Hardy-Weinberg at p < 0.05 (chi-square, 1 df)\n")` },
    { pyImports: ["import pandas as pd"], pyPkgs: ["pandas", "scipy"] }),
  G("annotate", ["annotate (the )?(variants|intervals|peaks|reads|rows) with (the )?(genes|features) (from|in) {gff}", "(which|what) genes? (do|are) (the )?(variants|intervals|peaks) (fall )?in(side)? (from|using) {gff}", "overlap (the )?(variants|intervals|peaks) with {gff}"], "Annotate the variants with the genes from \"genes.gff3\"",
    { py: R`genes = read_gff({gff})
genes = genes[genes["type"].isin(["gene"])] if (genes["type"] == "gene").any() else genes
name = None
for key in ("Name", "gene_name", "gene_id", "ID"):          # the first of these the file has
    found = genes["attributes"].str.extract(r'(?:^|;)\s*' + key + r'[= ]"?([^";]+)', expand=False)
    name = found if name is None else name.where(name.notna(), found)
genes = genes.assign(name=name.fillna(genes["start"].astype(str)))
start, end = row_span({df})
chrom = {df}[chrom_column({df})].astype(str).values
hits = []
for c, s, e in zip(chrom, start.values, end.values):
    g = genes[(genes["seqid"].astype(str) == c) & (genes["start"] - 1 < e) & (genes["end"] > s)]
    hits.append(",".join(g["name"].astype(str)) if len(g) else "")
{df} = {df}.assign(gene=hits)
print((({df}["gene"] != "")).sum(), "of", len({df}), "rows overlap a gene")
print({df}[{df}["gene"] != ""]["gene"].str.split(",").explode().value_counts().head(15).to_string())`,
      r: R`genes <- read_gff({gff}); if (any(genes$type == "gene")) genes <- genes[genes$type == "gene", ]
genes$name <- NA_character_
for (key in c("Name", "gene_name", "gene_id", "ID")) { m <- regmatches(genes$attributes, regexec(paste0('(^|;)\\s*', key, '[= ]"?([^";]+)'), genes$attributes)); v <- vapply(m, function(x) if (length(x)) x[3] else NA_character_, ""); genes$name <- ifelse(is.na(genes$name), v, genes$name) }
sp <- row_span({df}); chrom <- as.character({df}[[chrom_column({df})]])
{df}$gene <- vapply(seq_along(chrom), function(i) { g <- genes[as.character(genes$seqid) == chrom[i] & genes$start - 1 < sp$end[i] & genes$end > sp$start[i], ]; paste(g$name, collapse = ",") }, "")
cat(sum({df}$gene != ""), "of", nrow({df}), "rows overlap a gene\n"); print(head(sort(table(unlist(strsplit({df}$gene[{df}$gene != ""], ","))), decreasing = TRUE), 15))` },
    { slots: { gff: "path" }, pyHelpers: ["gcols", "read_gff"], rHelpers: ["gcols", "read_gff"], pyImports: ["import pandas as pd", "import gzip"] }),
  G("nearest_gene", ["(nearest|closest) genes? (to|for) (each|every|the) (peaks?|intervals?|variants?|rows?) (from|in|using) {gff}", "distance (of|from) (each|every|the) (peaks?|intervals?|variants?) to the (nearest|closest) (gene|tss) (from|in|using) {gff}"], "Nearest gene to each peak from \"genes.gff3\"",
    { py: R`genes = read_gff({gff})
genes = genes[genes["type"] == "gene"] if (genes["type"] == "gene").any() else genes
name = None
for key in ("Name", "gene_name", "gene_id", "ID"):          # the first of these the file has
    found = genes["attributes"].str.extract(r'(?:^|;)\s*' + key + r'[= ]"?([^";]+)', expand=False)
    name = found if name is None else name.where(name.notna(), found)
genes = genes.assign(name=name.fillna(genes["start"].astype(str)))
genes = genes.assign(tss=np.where(genes["strand"] == "-", genes["end"], genes["start"]))
start, end = row_span({df})
mid = ((start + end) // 2).values
chrom = {df}[chrom_column({df})].astype(str).values
near, dist = [], []
for c, m in zip(chrom, mid):
    g = genes[genes["seqid"].astype(str) == c]
    if g.empty:
        near.append(""); dist.append(np.nan); continue
    d = m - g["tss"].values
    k = int(np.argmin(np.abs(d)))
    sign = -1 if g["strand"].values[k] == "-" else 1
    near.append(g["name"].values[k]); dist.append(int(sign * d[k]))
{df} = {df}.assign(nearest_gene=near, distance_to_tss=dist)
print({df}[[chrom_column({df}), "nearest_gene", "distance_to_tss"]].head(15).to_string(index=False))
within = ({df}["distance_to_tss"].abs() <= 1000).sum()
print(within, "of", len({df}), "rows lie within 1 kb of a TSS (negative = upstream)")`,
      r: R`genes <- read_gff({gff}); if (any(genes$type == "gene")) genes <- genes[genes$type == "gene", ]
genes$name <- NA_character_
for (key in c("Name", "gene_name", "gene_id", "ID")) { m <- regmatches(genes$attributes, regexec(paste0('(^|;)\\s*', key, '[= ]"?([^";]+)'), genes$attributes)); v <- vapply(m, function(x) if (length(x)) x[3] else NA_character_, ""); genes$name <- ifelse(is.na(genes$name), v, genes$name) }
genes$tss <- ifelse(genes$strand == "-", genes$end, genes$start)
sp <- row_span({df}); mid <- (sp$start + sp$end) %/% 2; chrom <- as.character({df}[[chrom_column({df})]])
res <- lapply(seq_along(chrom), function(i) { g <- genes[as.character(genes$seqid) == chrom[i], ]; if (!nrow(g)) return(list("", NA))
  d <- mid[i] - g$tss; k <- which.min(abs(d)); list(g$name[k], if (g$strand[k] == "-") -d[k] else d[k]) })
{df}$nearest_gene <- vapply(res, function(x) x[[1]], ""); {df}$distance_to_tss <- vapply(res, function(x) as.numeric(x[[2]]), 0)
print(head({df}[c(chrom_column({df}), "nearest_gene", "distance_to_tss")], 15), row.names = FALSE)
cat(sum(abs({df}$distance_to_tss) <= 1000, na.rm = TRUE), "of", nrow({df}), "rows lie within 1 kb of a TSS (negative = upstream)\n")` },
    { slots: { gff: "path" }, pyHelpers: ["gcols", "read_gff"], rHelpers: ["gcols", "read_gff"], pyImports: ["import pandas as pd", "import numpy as np", "import gzip"] }),
];
