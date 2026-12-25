// Genomic files read as tables: VCF (CHROM POS ID REF ALT QUAL FILTER INFO [FORMAT samples...]),
// BED (chrom start end [name score strand ...], 0-based half-open) and GFF3/GTF (seqid source type start end score strand phase attributes, 1-based).
// Python: pandas DataFrame.  R: data.frame.  PowerShell: objects from Import-Csv/ConvertFrom-Csv.
import { Entry, helper } from "./core";

const R = String.raw;
const CPP_WHY = "Genomic file sentences are written for Python, R and PowerShell; switch the language to one of those (C++ can still read VCF files as a table).";
const G = (id: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "r" | "ps">, more: Partial<Entry> = {}): Entry =>
  ({ id, group: "Genomic files (VCF, BED, GFF)", patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", needsTable: true, why: CPP_WHY, ...code, ...more });

// --- shared helpers: find the chromosome column, start/end of each row whatever the format
helper("python", "gcols", R`def chrom_column(df):
    return next(c for c in ("CHROM", "chrom", "seqid", "seqnames", "chr") if c in df.columns)


def row_span(df):
    """(start, end) of every row as 0-based half-open coordinates, for VCF, BED or GFF tables."""
    if "POS" in df.columns:
        start = df["POS"].astype(int) - 1
        return start, start + df["REF"].str.len()
    if "seqid" in df.columns:
        return df["start"].astype(int) - 1, df["end"].astype(int)
    return df["start"].astype(int), df["end"].astype(int)`);
helper("r", "gcols", R`chrom_column <- function(df) intersect(c("CHROM", "chrom", "seqid", "seqnames", "chr"), names(df))[1]
row_span <- function(df) {
  # 0-based half-open start/end of every row, for VCF, BED or GFF tables
  if ("POS" %in% names(df)) { s <- as.numeric(df$POS) - 1; return(list(start = s, end = s + nchar(df$REF))) }
  if ("seqid" %in% names(df)) return(list(start = as.numeric(df$start) - 1, end = as.numeric(df$end)))
  list(start = as.numeric(df$start), end = as.numeric(df$end))
}`);
helper("ps", "gcols", R`function Get-ChromColumn($rows) { foreach ($c in 'CHROM', 'chrom', 'seqid', 'seqnames', 'chr') { if ($rows[0].PSObject.Properties.Name -contains $c) { return $c } } }
function Get-Span($r) {
    # 0-based half-open start/end of a VCF, BED or GFF row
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
  G("per_chrom", ["count (the )?(variants|features|intervals|rows) (per|by|on each|for each) (chromosome|contig|seqid|chrom)", "(variants|features|intervals) per (chromosome|contig)"], "Count the variants per chromosome",
    { py: R`counts = {df}[chrom_column({df})].value_counts()
print(counts.sort_index().to_string())`,
      r: R`print(table({df}[[chrom_column({df})]]))`,
      ps: R`{df} | Group-Object (Get-ChromColumn {df}) | Sort-Object Name | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }` },
    { pyHelpers: ["gcols"], rHelpers: ["gcols"], psHelpers: ["gcols"] }),
  G("per_strand", ["count (the )?(features|intervals|genes|rows) (per|by|on each) strand"], "Count the features per strand",
    { py: R`print({df}["strand"].value_counts().to_string())`, r: R`print(table({df}$strand))`,
      ps: R`{df} | Group-Object strand | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }` }),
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
Write-Output ("transitions {0}  transversions {1}  Ti/Tv {2}" -f $ti, $tv, $(if ($tv) { [math]::Round($ti / $tv, 3) } else { 'n/a' }))` }),
  G("var_types", ["(count )?(the )?variant types", "count (the )?snps? and indels?", "how many snps? and indels?"], "Count the variant types",
    { py: R`types = [variant_type(ref, alt) for ref, alts in zip({df}["REF"], {df}["ALT"]) for alt in alts.split(",")]
print(pd.Series(types).value_counts().to_string())`,
      r: R`alt <- strsplit({df}$ALT, ",", fixed = TRUE); ref <- rep({df}$REF, lengths(alt))
print(table(variant_type(ref, unlist(alt))))`,
      ps: R`$types = foreach ($r in {df}) { foreach ($alt in $r.ALT.Split(',')) { if ($alt -eq '.' -or $alt -eq '*' -or $alt.StartsWith('<')) { 'other' } elseif ($alt.Length -eq $r.REF.Length) { if ($alt.Length -eq 1) { 'SNV' } else { 'MNV' } } elseif ($alt.Length -gt $r.REF.Length) { 'insertion' } else { 'deletion' } } }
$types | Group-Object | Sort-Object Count -Descending | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }` },
    { pyHelpers: ["vtype"], rHelpers: ["vtype"], pyImports: ["import pandas as pd"] }),
  G("pass_only", ["keep (only )?(the )?(pass|passing|passed) variants", "keep (only )?(the )?variants that pass(ed)?( the| all)?( filters?)?", "remove (the )?filtered variants"], "Keep only the PASS variants",
    { py: R`n = len({df})
{df} = {df}[{df}["FILTER"].isin(["PASS", "."])]
print(n - len({df}), "filtered variants removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); {df} <- {df}[{df}$FILTER %in% c("PASS", "."), ]
cat(n - nrow({df}), "filtered variants removed,", nrow({df}), "left\n")`,
      ps: R`$n = {df}.Count; {df} = @({df} | Where-Object { $_.FILTER -eq 'PASS' -or $_.FILTER -eq '.' }); Write-Output "$($n - {df}.Count) filtered variants removed, $({df}.Count) left"` }),
  G("qual_min", ["keep (the )?variants with (a )?(qual|quality)( score)? (of )?(at least|above|over|greater than|>=?) {q}", "(remove|drop) (the )?variants with (a )?(qual|quality) (below|under|less than) {q}"], "Keep the variants with a quality of at least 30",
    { py: R`n = len({df})
{df} = {df}[pd.to_numeric({df}["QUAL"], errors="coerce") >= {q}]
print(n - len({df}), "variants removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); q <- suppressWarnings(as.numeric({df}$QUAL)); {df} <- {df}[!is.na(q) & q >= {q}, ]
cat(n - nrow({df}), "variants removed,", nrow({df}), "left\n")`,
      ps: R`$n = {df}.Count; $q = 0.0; {df} = @({df} | Where-Object { [double]::TryParse($_.QUAL, [ref]$q) -and $q -ge {q} }); Write-Output "$($n - {df}.Count) variants removed, $({df}.Count) left"` },
    { slots: { q: "num" }, pyImports: ["import pandas as pd"] }),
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
  G("region", ["(keep )?(the )?(variants|features|intervals|rows) on {c} between {a} and {b}", "(keep )?(the )?(variants|features|intervals|rows) in (the region )?{c}:{a}-{b}"], "Keep the variants on chr1 between 10000 and 50000",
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
Write-Output "$({df}.Count) of $n rows lie in {c:txt}:{a}-{b}"` },
    { slots: { c: "var", a: "int", b: "int" }, pyHelpers: ["gcols"], rHelpers: ["gcols"], psHelpers: ["gcols"] }),
  G("interval_len", ["(total |the )?length of (the |all )?(intervals|features|regions|genes)", "(interval|feature|region) lengths", "how many bases (do the|are in the) (intervals|regions|features)( cover)?"], "Total length of the intervals",
    { py: R`start, end = row_span({df})
lengths = end - start
for label, value in [("intervals", len(lengths)), ("total bases", int(lengths.sum())), ("mean", round(lengths.mean(), 1)), ("median", lengths.median()), ("shortest", int(lengths.min())), ("longest", int(lengths.max()))]:
    print(label, value)`,
      r: R`sp <- row_span({df}); len <- sp$end - sp$start
cat(paste(c("intervals", "total bases", "mean", "median", "shortest", "longest"), c(length(len), sum(len), round(mean(len), 1), median(len), min(len), max(len))), sep = "\n")`,
      ps: R`$len = @({df} | ForEach-Object { $sp = Get-Span $_; $sp[1] - $sp[0] }); $m = $len | Measure-Object -Sum -Average -Minimum -Maximum
Write-Output "intervals $($m.Count)"; Write-Output "total bases $($m.Sum)"; Write-Output ("mean {0:N1}" -f $m.Average); Write-Output "shortest $($m.Minimum)"; Write-Output "longest $($m.Maximum)"` },
    { pyHelpers: ["gcols"], rHelpers: ["gcols"], psHelpers: ["gcols"] }),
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
      ps: R`{df} | Group-Object type | Sort-Object Count -Descending | ForEach-Object { Write-Output "$($_.Name)$([char]9)$($_.Count)" }` }),
  G("keep_type", ["keep (only )?(the )?{t} features", "keep (only )?(the )?features of type {t}"], "Keep only the gene features",
    { py: R`n = len({df})
{df} = {df}[{df}["type"] == "{t:txt}"]
print(len({df}), "of", n, "features are {t:txt}")`,
      r: R`n <- nrow({df}); {df} <- {df}[{df}$type == "{t:txt}", ]; cat(nrow({df}), "of", n, "features are {t:txt}\n")`,
      ps: R`$n = {df}.Count; {df} = @({df} | Where-Object { $_.type -eq '{t:txt}' }); Write-Output "$({df}.Count) of $n features are {t:txt}"` },
    { slots: { t: "var" } }),
  G("gff_attr", ["extract {k} from (the )?attributes( column)?", "(get|add) (the )?{k} (attribute|from the attributes)"], "Extract gene_id from the attributes",
    { py: R`{df}["{k:txt}"] = {df}["attributes"].str.extract(r'(?:^|;)\s*{k:txt}[= ]"?([^";]+)"?', expand=False)
print({df}[["seqid", "type", "start", "end", "{k:txt}"]].head(10).to_string(index=False))`,
      r: R`m <- regmatches({df}$attributes, regexec('(^|;)\\s*{k:txt}[= ]"?([^";]+)"?', {df}$attributes))
{df}[["{k:txt}"]] <- vapply(m, function(x) if (length(x)) x[3] else NA_character_, "")
print(head({df}[, c("seqid", "type", "start", "end", "{k:txt}")], 10))`,
      ps: R`foreach ($r in {df}) { $m = [regex]::Match($r.attributes, '(?:^|;)\s*{k:txt}[= ]"?([^";]+)"?'); $r | Add-Member -NotePropertyName '{k:txt}' -NotePropertyValue $(if ($m.Success) { $m.Groups[1].Value } else { $null }) -Force }
{df} | Select-Object -First 10 seqid, type, start, end, '{k:txt}' | Format-Table -AutoSize | Out-String -Width 200 | Write-Output` },
    { slots: { k: "var" } }),
  G("to_bed", "(save|write|export) (the )?(variants|features|intervals|regions|rows) (as|to) (a )?bed( file)? {p}", "Save the features as a BED file \"genes.bed\"",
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
];
