// Sequence work: on loaded FASTA/FASTQ records ({df} = the records) and on a sequence written in the sentence.
// Python: list of dicts (id, desc, seq, qual).  R: data frame (id, desc, seq, qual).  C++: std::vector<Rec>.  PowerShell: objects (id, desc, seq).
import { Entry, helper } from "./core";

const R = String.raw;
const Q = (id: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "r" | "cpp" | "ps">, more: Partial<Entry> = {}): Entry =>
  ({ id, group: "Sequences", patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", needsSeqs: true, ...code, ...more });
const ONE = (id: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "r" | "cpp" | "ps">, more: Partial<Entry> = {}): Entry =>
  ({ id, group: "A single sequence", patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", slots: { s: "seq" }, ...code, ...more });

helper("python", "orf", R`def longest_orf(seq):
    """Longest ATG...stop open reading frame on either strand: (start, end, strand, protein)."""
    best = (0, 0, "+", "")
    for strand, s in (("+", seq.upper()), ("-", reverse_complement(seq.upper()))):
        for frame in range(3):
            prot = translate(s[frame:])
            pos = 0
            for piece in prot.split("*"):
                m = piece.find("M")
                if m >= 0 and len(piece) - m > len(best[3]):
                    start = frame + 3 * (pos + m)
                    best = (start, start + 3 * (len(piece) - m) + 3, strand, piece[m:])
                pos += len(piece) + 1
    return best`);
helper("r", "orf", R`longest_orf <- function(seq) {
  # longest ATG...stop open reading frame on either strand
  best <- list(len = 0, strand = "+", frame = 0, protein = "")
  for (strand in c("+", "-")) {
    s <- if (strand == "+") toupper(seq) else reverse_complement(toupper(seq))
    for (frame in 0:2) {
      prot <- translate_dna(substring(s, frame + 1))
      for (piece in strsplit(prot, "*", fixed = TRUE)[[1]]) {
        m <- regexpr("M", piece, fixed = TRUE)
        if (m > 0 && nchar(piece) - m + 1 > best$len) best <- list(len = nchar(piece) - m + 1, strand = strand, frame = frame, protein = substring(piece, m))
      }
    }
  }
  best
}`);
helper("cpp", "orf", R`static std::string longest_orf(const std::string& seq, char& strand_out) {
    std::string best;
    for (int st = 0; st < 2; ++st) {
        std::string s = st == 0 ? seq : reverse_complement(seq);
        for (auto& c : s) c = (char)std::toupper((unsigned char)c);
        for (int frame = 0; frame < 3; ++frame) {
            std::string prot = translate_dna(s.substr(frame)), piece;
            for (size_t i = 0; i <= prot.size(); ++i) {
                if (i == prot.size() || prot[i] == '*') { size_t m = piece.find('M'); if (m != std::string::npos && piece.size() - m > best.size()) { best = piece.substr(m); strand_out = st ? '-' : '+'; } piece.clear(); }
                else piece += prot[i];
            }
        }
    }
    return best;
}`);
helper("cpp", "n50", R`static void assembly_stats(std::vector<double> len) {
    std::sort(len.rbegin(), len.rend()); double total = 0; for (double x : len) total += x;
    double acc = 0, n50 = 0; size_t l50 = 0;
    for (size_t i = 0; i < len.size(); ++i) { acc += len[i]; if (acc >= total / 2) { n50 = len[i]; l50 = i + 1; break; } }
    std::cout << "sequences " << len.size() << "\ntotal length " << (long long)total << "\nN50 " << (long long)n50 << "\nL50 " << l50
              << "\nlongest " << (long long)len.front() << "\nshortest " << (long long)len.back() << "\nmean length " << total / len.size() << "\n";
}`);
helper("python", "phred", R`def mean_quality(qual):
    """Mean Phred quality of a FASTQ quality string (Sanger / Illumina 1.8+ encoding)."""
    return sum(ord(c) - 33 for c in qual) / len(qual) if qual else 0.0`);
helper("r", "phred", R`mean_quality <- function(qual) vapply(qual, function(q) mean(utf8ToInt(q) - 33), 0, USE.NAMES = FALSE)`);

helper("ps", "translate", R`$script:Codons = @{}
& { $bases = 'T', 'C', 'A', 'G'; $aa = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG'; $i = 0
    foreach ($x in $bases) { foreach ($y in $bases) { foreach ($z in $bases) { $script:Codons["$x$y$z"] = $aa[$i]; $i++ } } } }
function Get-Protein([string]$seq) {
    $s = $seq.ToUpper().Replace('U', 'T'); $out = [System.Text.StringBuilder]::new()
    for ($k = 0; $k + 2 -lt $s.Length; $k += 3) { $c = $s.Substring($k, 3); if ($script:Codons.ContainsKey($c)) { [void]$out.Append($script:Codons[$c]) } else { [void]$out.Append('X') } }
    $out.ToString()
}`);

export const SEQUENCES: Entry[] = [
  Q("n50", ["n50( of the sequences)?", "assembly statistics", "(sequence|contig) (length )?statistics"], "N50 of the sequences",
    { py: R`lengths = sorted((len(r["seq"]) for r in {df}), reverse=True)
total, acc = sum(lengths), 0
for i, n in enumerate(lengths):
    acc += n
    if acc >= total / 2:
        n50, l50 = n, i + 1
        break
for label, value in [("sequences", len(lengths)), ("total length", total), ("N50", n50), ("L50", l50), ("longest", lengths[0]), ("shortest", lengths[-1]), ("mean length", round(total / len(lengths), 2))]:
    print(label, value)`,
      r: R`len <- sort(nchar({df}$seq), decreasing = TRUE); total <- sum(len)
i <- which(cumsum(len) >= total / 2)[1]
cat(paste(c("sequences", "total length", "N50", "L50", "longest", "shortest", "mean length"), c(length(len), total, len[i], i, len[1], tail(len, 1), round(mean(len), 2))), sep = "\n")`,
      cpp: R`{ std::vector<double> len; for (auto& r : {df}) len.push_back((double)r.seq.size()); assembly_stats(len); }`,
      ps: R`$len = @({df} | ForEach-Object { $_.seq.Length } | Sort-Object -Descending); $total = ($len | Measure-Object -Sum).Sum; $acc = 0
for ($i = 0; $i -lt $len.Count; $i++) { $acc += $len[$i]; if ($acc -ge $total / 2) { $n50 = $len[$i]; $l50 = $i + 1; break } }
Write-Output "sequences $($len.Count)"; Write-Output "total length $total"; Write-Output "N50 $n50"; Write-Output "L50 $l50"; Write-Output "longest $($len[0])"; Write-Output "shortest $($len[-1])"` },
    { cppHelpers: ["n50"] }),
  Q("composition", ["base composition( of the sequences)?", "(nucleotide|base) counts( of the sequences)?", "count the bases"], "Base composition of the sequences",
    { py: R`counts = collections.Counter()
for r in {df}:
    counts.update(r["seq"].upper())
total = sum(counts.values())
for base, n in counts.most_common():
    print(base, n, f"{100 * n / total:.2f}%")`,
      r: R`counts <- sort(table(strsplit(toupper(paste({df}$seq, collapse = "")), "")[[1]]), decreasing = TRUE)
print(data.frame(base = names(counts), count = as.vector(counts), percent = round(100 * as.vector(counts) / sum(counts), 2)))`,
      cpp: R`{ long long c[256] = {0}, total = 0; for (auto& r : {df}) for (char ch : r.seq) { c[(unsigned char)std::toupper((unsigned char)ch)]++; total++; }
  for (int b = 0; b < 256; ++b) if (c[b]) std::cout << (char)b << "\t" << c[b] << "\t" << std::fixed << std::setprecision(2) << 100.0 * c[b] / total << "%" << std::defaultfloat << "\n"; }`,
      ps: R`$all = (-join ({df} | ForEach-Object { $_.seq })).ToUpper().ToCharArray()
$all | Group-Object | Sort-Object Count -Descending | ForEach-Object { Write-Output ("{0}$([char]9){1}$([char]9){2:F2}%" -f $_.Name, $_.Count, (100 * $_.Count / $all.Count)) }` },
    { pyImports: ["import collections"] }),
  Q("kmers", ["count (the )?k-?mers of (length|size) {k}", "count {k}-?mers", "(most common|top) {k}-?mers"], "Count k-mers of length 4",
    { py: R`kmers = collections.Counter()
for r in {df}:
    s = r["seq"].upper()
    kmers.update(s[i:i + {k}] for i in range(len(s) - {k} + 1))
print(len(kmers), "different {k}-mers; the 20 most common:")
for kmer, n in kmers.most_common(20):
    print(kmer, n)`,
      r: R`kmers <- unlist(lapply(toupper({df}$seq), function(s) if (nchar(s) >= {k}) substring(s, 1:(nchar(s) - {k} + 1), {k}:nchar(s))))
counts <- sort(table(kmers), decreasing = TRUE)
cat(length(counts), "different {k}-mers; the 20 most common:\n"); print(head(counts, 20))`,
      cpp: R`{ std::map<std::string, long long> counts; for (auto& r : {df}) { std::string s = r.seq; for (auto& c : s) c = (char)std::toupper((unsigned char)c); for (size_t i = 0; i + {k} <= s.size(); ++i) counts[s.substr(i, {k})]++; }
  std::vector<std::pair<std::string, long long>> v(counts.begin(), counts.end()); std::sort(v.begin(), v.end(), [](auto& a, auto& b) { return a.second > b.second; });
  std::cout << v.size() << " different {k}-mers; the 20 most common:\n"; for (size_t i = 0; i < v.size() && i < 20; ++i) std::cout << v[i].first << "\t" << v[i].second << "\n"; }`,
      ps: R`$counts = @{}
foreach ($r in {df}) { $s = $r.seq.ToUpper(); for ($i = 0; $i + {k} -le $s.Length; $i++) { $km = $s.Substring($i, {k}); $counts[$km] = 1 + [int]$counts[$km] } }
Write-Output "$($counts.Count) different {k}-mers; the 20 most common:"
$counts.GetEnumerator() | Sort-Object -Property @{ Expression = 'Value'; Descending = $true }, @{ Expression = 'Key'; Descending = $false } | Select-Object -First 20 | ForEach-Object { Write-Output "$($_.Key)$([char]9)$($_.Value)" }` },
    { psHelpers: [], slots: { k: "int" }, pyImports: ["import collections"], cppHelpers: ["mapinc"] }),
  Q("motif", ["(find|search for|locate) (the )?motif {m}( in each sequence)?", "where (does|is) (the motif )?{m} (appear|occur)"], "Find the motif \"GAATTC\"",
    { py: R`motif = {m}.upper()
pattern = re.compile("(?=(" + motif.replace("N", ".") + "))")
rc = reverse_complement(motif)
total = 0
for r in {df}:
    s = r["seq"].upper()
    hits = [m.start() + 1 for m in pattern.finditer(s)]
    hits_rc = [m.start() + 1 for m in re.finditer("(?=(" + rc.replace("N", ".") + "))", s)] if rc != motif else []
    total += len(hits) + len(hits_rc)
    if hits or hits_rc:
        print(r["id"], "forward:", hits[:20], " reverse strand:", hits_rc[:20])
print(total, "matches of", motif, "in", len({df}), "sequences")`,
      r: R`motif <- toupper({m}); rc <- reverse_complement(motif)
total <- 0
for (i in seq_len(nrow({df}))) {
  s <- toupper({df}$seq[i])
  f <- gregexpr(paste0("(?=", gsub("N", ".", motif), ")"), s, perl = TRUE)[[1]]; f <- f[f > 0]
  b <- if (rc != motif) { x <- gregexpr(paste0("(?=", gsub("N", ".", rc), ")"), s, perl = TRUE)[[1]]; x[x > 0] } else integer(0)
  total <- total + length(f) + length(b)
  if (length(f) + length(b) > 0) cat({df}$id[i], "forward:", head(f, 20), " reverse strand:", head(b, 20), "\n")
}
cat(total, "matches of", motif, "in", nrow({df}), "sequences\n")`,
      cpp: R`{ std::string motif = {m}; for (auto& c : motif) c = (char)std::toupper((unsigned char)c); std::string rc = reverse_complement(motif); long long total = 0;
  for (auto& r : {df}) { std::string s = r.seq; for (auto& c : s) c = (char)std::toupper((unsigned char)c); long long n = 0;
    for (size_t p = s.find(motif); p != std::string::npos; p = s.find(motif, p + 1)) n++;
    if (rc != motif) for (size_t p = s.find(rc); p != std::string::npos; p = s.find(rc, p + 1)) n++;
    if (n) std::cout << r.id << "\t" << n << " matches\n"; total += n; }
  std::cout << total << " matches of " << motif << " (both strands)\n"; }`,
      ps: R`$motif = ({m}).ToUpper(); $total = 0
foreach ($r in {df}) { $n = ([regex]::Matches($r.seq.ToUpper(), "(?=$([regex]::Escape($motif)))")).Count; if ($n) { Write-Output "$($r.id)$([char]9)$n matches" }; $total += $n }
Write-Output "$total matches of $motif (forward strand)"` },
    { slots: { m: "text" }, pyImports: ["import re"], pyHelpers: ["revcomp"], rHelpers: ["revcomp"], cppNeeds: ["revcomp"] }),
  Q("orf", ["(find the )?longest (orf|open reading frame) (of|in) each sequence", "find (the )?(orfs|open reading frames)"], "Longest ORF of each sequence",
    { py: R`for r in {df}:
    start, end, strand, protein = longest_orf(r["seq"])
    print(r["id"], strand, "length", len(protein), "aa:", protein[:60] + ("..." if len(protein) > 60 else ""))`,
      r: R`for (i in seq_len(nrow({df}))) { o <- longest_orf({df}$seq[i]); cat({df}$id[i], o$strand, "length", o$len, "aa:", substr(o$protein, 1, 60), "\n") }`,
      cpp: R`for (auto& r : {df}) { char strand = '+'; std::string p = longest_orf(r.seq, strand); std::cout << r.id << " " << strand << " length " << p.size() << " aa: " << p.substr(0, 60) << "\n"; }` },
    { pyHelpers: ["revcomp", "translate", "orf"], rHelpers: ["revcomp", "translate", "orf"], cppNeeds: ["revcomp", "translate"], cppHelpers: ["orf"] }),
  Q("six_frames", ["translate (each sequence )?in (all )?(6|six) (reading )?frames"], "Translate each sequence in all six frames",
    { py: R`for r in {df}:
    s = r["seq"].upper()
    for strand, t in (("+", s), ("-", reverse_complement(s))):
        for f in range(3):
            print(r["id"], strand + str(f + 1), translate(t[f:])[:70])`,
      r: R`for (i in seq_len(nrow({df}))) { s <- toupper({df}$seq[i]); for (strand in c("+", "-")) { t <- if (strand == "+") s else reverse_complement(s); for (f in 0:2) cat({df}$id[i], paste0(strand, f + 1), substr(translate_dna(substring(t, f + 1)), 1, 70), "\n") } }`,
      cpp: R`for (auto& r : {df}) for (int st = 0; st < 2; ++st) { std::string t = st ? reverse_complement(r.seq) : r.seq; for (int f = 0; f < 3; ++f) std::cout << r.id << " " << (st ? '-' : '+') << f + 1 << " " << translate_dna(t.substr(f)).substr(0, 70) << "\n"; }`,
      ps: R`foreach ($r in {df}) { $s = $r.seq.ToUpper(); foreach ($strand in '+', '-') { $t = if ($strand -eq '+') { $s } else { Get-ReverseComplement $s }
    for ($f = 0; $f -lt 3; $f++) { $p = Get-Protein $t.Substring($f); Write-Output "$($r.id) $strand$($f + 1) $($p.Substring(0, [math]::Min(70, $p.Length)))" } } }` },
    { psHelpers: ["revcomp", "translate"], pyHelpers: ["revcomp", "translate"], rHelpers: ["revcomp", "translate"], cppNeeds: ["revcomp", "translate"] }),
  Q("dup_seqs", ["(find|show) duplicate sequences", "which sequences are identical"], "Find duplicate sequences",
    { py: R`groups = collections.defaultdict(list)
for r in {df}:
    groups[r["seq"].upper()].append(r["id"])
dups = [ids for ids in groups.values() if len(ids) > 1]
print(len(dups), "groups of identical sequences")
for ids in dups[:50]:
    print("  ", ", ".join(ids))`,
      r: R`s <- toupper({df}$seq); g <- split({df}$id, s); dups <- g[lengths(g) > 1]
cat(length(dups), "groups of identical sequences\n"); for (ids in head(dups, 50)) cat("  ", paste(ids, collapse = ", "), "\n")`,
      cpp: R`{ std::map<std::string, std::vector<std::string>> g; for (auto& r : {df}) { std::string s = r.seq; for (auto& c : s) c = (char)std::toupper((unsigned char)c); g[s].push_back(r.id); }
  int n = 0; for (auto& [s, ids] : g) if (ids.size() > 1) { ++n; std::cout << " "; for (auto& i : ids) std::cout << " " << i; std::cout << "\n"; }
  std::cout << n << " groups of identical sequences\n"; }` },
    { pyImports: ["import collections"], cppHelpers: ["mapinc"] }),
  Q("dedup_seqs", ["(remove|drop) duplicate sequences", "keep (only )?unique sequences"], "Remove duplicate sequences",
    { py: R`seen, kept = set(), []
for r in {df}:
    if r["seq"].upper() not in seen:
        seen.add(r["seq"].upper())
        kept.append(r)
print(len({df}) - len(kept), "duplicates removed,", len(kept), "left")
{df} = kept`,
      r: R`n <- nrow({df}); {df} <- {df}[!duplicated(toupper({df}$seq)), ]
cat(n - nrow({df}), "duplicates removed,", nrow({df}), "left\n")`,
      cpp: R`{ std::set<std::string> seen; std::vector<Rec> kept; for (auto& r : {df}) { std::string s = r.seq; for (auto& c : s) c = (char)std::toupper((unsigned char)c); if (seen.insert(s).second) kept.push_back(r); }
  std::cout << {df}.size() - kept.size() << " duplicates removed, " << kept.size() << " left\n"; {df} = kept; }`,
      ps: R`$n = {df}.Count; $seen = @{}
{df} = @({df} | Where-Object { $k = $_.seq.ToUpper(); if ($seen.ContainsKey($k)) { $false } else { $seen[$k] = 1; $true } })
Write-Output "$($n - {df}.Count) duplicates removed, $({df}.Count) left"` },
    { cppHelpers: ["setinc"] }),
  Q("drop_n", ["(remove|drop) sequences with (any )?(ns|n bases|ambiguous bases)"], "Remove sequences with ambiguous bases",
    { py: R`n = len({df})
{df} = [r for r in {df} if not re.search("[^ACGTUacgtu]", r["seq"])]
print(n - len({df}), "removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); {df} <- {df}[!grepl("[^ACGTUacgtu]", {df}$seq), ]
cat(n - nrow({df}), "removed,", nrow({df}), "left\n")`,
      cpp: R`{ size_t n = {df}.size(); {df}.erase(std::remove_if({df}.begin(), {df}.end(), [](const Rec& r) { return r.seq.find_first_not_of("ACGTUacgtu") != std::string::npos; }), {df}.end()); std::cout << n - {df}.size() << " removed, " << {df}.size() << " left\n"; }`,
      ps: R`$n = {df}.Count; {df} = @({df} | Where-Object { $_.seq -cnotmatch '[^ACGTUacgtu]' }); Write-Output "$($n - {df}.Count) removed, $({df}.Count) left"` },
    { pyImports: ["import re"] }),
  Q("trim", ["trim (each read|the reads|reads|the sequences|each sequence|sequences) to {k} (bases|bp|nt)", "keep (only )?the first {k} bases( of each (read|sequence))?"], "Trim the reads to 50 bases",
    { py: R`for r in {df}:
    r["seq"] = r["seq"][:{k}]
    if r.get("qual"):
        r["qual"] = r["qual"][:{k}]
print("trimmed", len({df}), "sequences to at most {k} bases")`,
      r: R`{df}$seq <- substr({df}$seq, 1, {k}); if (!is.null({df}$qual)) {df}$qual <- substr({df}$qual, 1, {k})
cat("trimmed", nrow({df}), "sequences to at most {k} bases\n")`,
      cpp: R`for (auto& r : {df}) { r.seq = r.seq.substr(0, {k}); if (!r.qual.empty()) r.qual = r.qual.substr(0, {k}); }`,
      ps: R`foreach ($r in {df}) { $r.seq = $r.seq.Substring(0, [math]::Min({k}, $r.seq.Length)) }
Write-Output "trimmed $(@({df}).Count) sequences to at most {k} bases"` },
    { slots: { k: "int" } }),
  Q("mean_qual", ["(mean|average) quality (of|for) (each|every) read", "read qualities"], "Mean quality of each read",
    { py: R`quals = [mean_quality(r["qual"]) for r in {df}]
for r, q in list(zip({df}, quals))[:20]:
    print(r["id"], round(q, 2))
print("mean of the read means:", round(sum(quals) / len(quals), 2), " reads below 20:", sum(q < 20 for q in quals))`,
      r: R`q <- mean_quality({df}$qual)
print(head(data.frame(id = {df}$id, mean_quality = round(q, 2)), 20))
cat("mean of the read means:", round(mean(q), 2), " reads below 20:", sum(q < 20), "\n")` },
    { pyHelpers: ["phred"], rHelpers: ["phred"], why: "Read qualities are available in Python and R." }),
  Q("qual_filter", ["(remove|drop|discard) reads with (a )?mean quality (below|under|less than) {q}", "keep reads with (a )?mean quality (of )?(at least|above) {q}"], "Remove reads with a mean quality below 20",
    { py: R`n = len({df})
{df} = [r for r in {df} if mean_quality(r["qual"]) >= {q}]
print(n - len({df}), "reads removed,", len({df}), "left")`,
      r: R`n <- nrow({df}); {df} <- {df}[mean_quality({df}$qual) >= {q}, ]
cat(n - nrow({df}), "reads removed,", nrow({df}), "left\n")` },
    { slots: { q: "num" }, pyHelpers: ["phred"], rHelpers: ["phred"], why: "Read qualities are available in Python and R." }),
  Q("split_fasta", ["split (the )?(sequences|fasta|records) into files of {k}( sequences)?( each)?"], "Split the sequences into files of 100 sequences",
    { py: R`for start in range(0, len({df}), {k}):
    name = f"part_{start // {k} + 1:03d}.fasta"
    write_fasta({df}[start:start + {k}], name)
print("wrote", (len({df}) + {k} - 1) // {k}, "files part_001.fasta ...")`,
      r: R`parts <- split(seq_len(nrow({df})), ceiling(seq_len(nrow({df})) / {k}))
for (i in seq_along(parts)) write_fasta({df}[parts[[i]], ], sprintf("part_%03d.fasta", i))
cat("wrote", length(parts), "files part_001.fasta ...\n")`,
      cpp: R`for (size_t start = 0, part = 1; start < {df}.size(); start += {k}, ++part) { std::string num = std::to_string(part), name = "part_" + std::string(num.size() < 3 ? 3 - num.size() : 0, '0') + num + ".fasta"; write_fasta(std::vector<Rec>({df}.begin() + start, {df}.begin() + std::min({df}.size(), (size_t)(start + {k}))), name); }
std::cout << "wrote " << ({df}.size() + {k} - 1) / {k} << " files part_001.fasta ...\n";`,
      ps: R`$part = 0; for ($i = 0; $i -lt {df}.Count; $i += {k}) { $part++; Write-Fasta ({df}[$i..([math]::Min($i + {k}, {df}.Count) - 1)]) ("part_{0:D3}.fasta" -f $part) }
Write-Output "wrote $part files part_001.fasta ..."` },
    { slots: { k: "int" }, pyHelpers: ["write_fasta"], rHelpers: ["write_fasta"], psHelpers: ["fasta"] }),
  Q("prefix_ids", ["add the prefix {p} to (each|all|every) (sequence )?(name|names|id|ids)", "prefix (the )?(sequence )?(names|ids) with {p}"], "Add the prefix \"sampleA_\" to each sequence name",
    { py: R`for r in {df}:
    r["id"] = {p} + r["id"]
print({df}[0]["id"], "...")`, r: R`{df}$id <- paste0({p}, {df}$id); cat({df}$id[1], "...\n")`, cpp: R`for (auto& r : {df}) r.id = std::string({p}) + r.id;`, ps: R`foreach ($r in {df}) { $r.id = {p} + $r.id }` },
    { slots: { p: "text" } }),
  Q("codon_usage", ["codon usage( of (the|each|all) sequences)?"], "Codon usage of the sequences",
    { py: R`codons = collections.Counter()
for r in {df}:
    s = r["seq"].upper()
    codons.update(s[i:i + 3] for i in range(0, len(s) - 2, 3))
total = sum(codons.values())
for codon, n in sorted(codons.items()):
    print(codon, translate(codon), n, f"{1000 * n / total:.1f} per 1000")`,
      r: R`cod <- unlist(lapply(toupper({df}$seq), function(s) if (nchar(s) >= 3) substring(s, seq(1, nchar(s) - 2, 3), seq(3, nchar(s), 3))))
t <- table(cod); print(data.frame(codon = names(t), amino_acid = translate_dna(names(t)), count = as.vector(t), per_1000 = round(1000 * as.vector(t) / sum(t), 1)))`,
      ps: R`$counts = @{}; $total = 0
foreach ($r in {df}) { $s = $r.seq.ToUpper(); for ($i = 0; $i + 2 -lt $s.Length; $i += 3) { $c = $s.Substring($i, 3); $counts[$c] = 1 + [int]$counts[$c]; $total++ } }
foreach ($c in ($counts.Keys | Sort-Object)) { Write-Output ("{0} {1} {2} {3:F1} per 1000" -f $c, (Get-Protein $c), $counts[$c], (1000 * $counts[$c] / $total)) }` },
    { psHelpers: ["translate"], pyImports: ["import collections"], pyHelpers: ["translate"], rHelpers: ["translate"] }),

  Q("qual_per_pos", ["(mean )?quality (per|by|at each) (position|base|cycle)", "per(-| )base quality( plot)?"], "Quality per position",
    { py: R`import matplotlib.pyplot as plt
length = max(len(r["qual"]) for r in {df})
sums, counts = [0] * length, [0] * length
for r in {df}:
    for i, ch in enumerate(r["qual"]):
        sums[i] += ord(ch) - 33
        counts[i] += 1
means = [s / c if c else 0 for s, c in zip(sums, counts)]
for i in range(0, length, max(1, length // 10)):
    print(f"position {i + 1:>4}: mean quality {means[i]:.1f}")
plt.figure(figsize=(8, 4))
plt.plot(range(1, length + 1), means)
plt.axhline(30, color="green", linestyle="--"); plt.axhline(20, color="orange", linestyle="--")
plt.xlabel("position in read"); plt.ylabel("mean Phred quality"); plt.ylim(0, max(42, max(means) + 2))
plt.tight_layout(); plt.savefig("quality_per_position.png", dpi=150); plt.close()
print("Saved plot to quality_per_position.png")`,
      r: R`q <- lapply({df}$qual, function(x) utf8ToInt(x) - 33); len <- max(lengths(q))
means <- vapply(seq_len(len), function(i) mean(vapply(q, function(v) if (length(v) >= i) v[i] else NA_real_, 0), na.rm = TRUE), 0)
for (i in seq(1, len, by = max(1, len %/% 10))) cat(sprintf("position %4d: mean quality %.1f\n", i, means[i]))
png("quality_per_position.png", width = 1200, height = 600, res = 150); plot(means, type = "l", xlab = "position in read", ylab = "mean Phred quality", ylim = c(0, max(42, max(means) + 2)))
abline(h = c(30, 20), lty = 2, col = c("darkgreen", "orange")); invisible(dev.off()); cat("Saved plot to quality_per_position.png\n")`,
      cpp: R`{ std::vector<double> sum, cnt; for (auto& r : {df}) { if (r.qual.size() > sum.size()) { sum.resize(r.qual.size(), 0); cnt.resize(r.qual.size(), 0); } for (size_t i = 0; i < r.qual.size(); ++i) { sum[i] += r.qual[i] - 33; cnt[i] += 1; } }
  for (size_t i = 0; i < sum.size(); i += std::max<size_t>(1, sum.size() / 10)) std::cout << "position " << i + 1 << ": mean quality " << std::fixed << std::setprecision(1) << sum[i] / cnt[i] << std::defaultfloat << "\n"; }` },
    { why: "Read qualities come from FASTQ files: Python, R or C++." }),
  Q("length_hist", ["(read|sequence) length (distribution|histogram)", "(histogram|distribution) of (the )?(read|sequence) lengths"], "Sequence length distribution",
    { py: R`import matplotlib.pyplot as plt
lengths = [len(r["seq"]) for r in {df}]
print("lengths: min", min(lengths), " median", sorted(lengths)[len(lengths) // 2], " max", max(lengths))
plt.figure(figsize=(7, 4)); plt.hist(lengths, bins=30)
plt.xlabel("length"); plt.ylabel("sequences"); plt.tight_layout(); plt.savefig("length_distribution.png", dpi=150); plt.close()
print("Saved plot to length_distribution.png")`,
      r: R`len <- nchar({df}$seq); cat("lengths: min", min(len), " median", median(len), " max", max(len), "\n")
png("length_distribution.png", width = 1050, height = 600, res = 150); hist(len, breaks = 30, main = "", xlab = "length", ylab = "sequences"); invisible(dev.off())
cat("Saved plot to length_distribution.png\n")` }),
  Q("gc_hist", ["gc (content )?(distribution|histogram)", "(histogram|distribution) of (the )?gc( content)?"], "GC content distribution",
    { py: R`import matplotlib.pyplot as plt
gc = [100 * gc_content(r["seq"]) for r in {df}]
print(f"GC %: mean {sum(gc) / len(gc):.2f}, min {min(gc):.2f}, max {max(gc):.2f}")
plt.figure(figsize=(7, 4)); plt.hist(gc, bins=30)
plt.xlabel("GC %"); plt.ylabel("sequences"); plt.tight_layout(); plt.savefig("gc_distribution.png", dpi=150); plt.close()
print("Saved plot to gc_distribution.png")`,
      r: R`gc <- 100 * gc_content({df}$seq); cat(sprintf("GC %%: mean %.2f, min %.2f, max %.2f\n", mean(gc), min(gc), max(gc)))
png("gc_distribution.png", width = 1050, height = 600, res = 150); hist(gc, breaks = 30, main = "", xlab = "GC %", ylab = "sequences"); invisible(dev.off())
cat("Saved plot to gc_distribution.png\n")` },
    { pyHelpers: ["gc"], rHelpers: ["gc"] }),

  Q("seq_tree", ["(build |draw |make )?(a )?(tree|phylogeny|dendrogram) of the sequences", "cluster the sequences( by k-?mers)?", "k-?mer distances between (the )?sequences"], "Build a tree of the sequences",
    { py: R`import collections, itertools
import matplotlib.pyplot as plt
from scipy.cluster.hierarchy import linkage, dendrogram, to_tree
from scipy.spatial.distance import squareform
K = 4
profiles = []
for r in {df}:
    s = r["seq"].upper()
    c = collections.Counter(s[i:i + K] for i in range(len(s) - K + 1))
    profiles.append(c)
kmers = sorted(set().union(*profiles))
n = len(profiles)
dist = [[0.0] * n for _ in range(n)]
for i, j in itertools.combinations(range(n), 2):
    a, b = profiles[i], profiles[j]
    dot = sum(a[k] * b[k] for k in a)
    na, nb = sum(v * v for v in a.values()) ** 0.5, sum(v * v for v in b.values()) ** 0.5
    dist[i][j] = dist[j][i] = 1 - dot / (na * nb)
names = [r["id"] for r in {df}]
tree = linkage(squareform(dist), method="average")
def newick(node):
    if node.is_leaf():
        return names[node.id]
    return f"({newick(node.left)}:{(node.dist - (node.left.dist)) / 2:.4f},{newick(node.right)}:{(node.dist - node.right.dist) / 2:.4f})"
text = newick(to_tree(tree)) + ";"
open("tree.nwk", "w").write(text + "\n")
print(f"{K}-mer cosine distances, average linkage (UPGMA); tree saved to tree.nwk")
print(text[:500])
plt.figure(figsize=(7, max(3, 0.3 * n))); dendrogram(tree, labels=names, orientation="left"); plt.xlabel("k-mer distance")
plt.tight_layout(); plt.savefig("sequence_tree.png", dpi=150); plt.close()
print("Saved plot to sequence_tree.png")`,
      r: R`K <- 4
prof <- lapply(toupper({df}$seq), function(s) table(substring(s, 1:(nchar(s) - K + 1), K:nchar(s))))
km <- sort(unique(unlist(lapply(prof, names)))); m <- t(sapply(prof, function(p) { v <- setNames(numeric(length(km)), km); v[names(p)] <- p; v }))
rownames(m) <- {df}$id; norm <- sqrt(rowSums(m^2)); d <- 1 - (m %*% t(m)) / (norm %o% norm); diag(d) <- 0
tree <- hclust(as.dist(d), method = "average")
to_newick <- function(h) { lab <- h$labels; node <- function(i) { if (i < 0) return(list(s = lab[-i], hgt = 0)); a <- node(h$merge[i, 1]); b <- node(h$merge[i, 2]); hh <- h$height[i]
  list(s = sprintf("(%s:%.4f,%s:%.4f)", a$s, (hh - a$hgt) / 2, b$s, (hh - b$hgt) / 2), hgt = hh) }; paste0(node(nrow(h$merge))$s, ";") }
txt <- to_newick(tree); writeLines(txt, "tree.nwk")
cat(K, "-mer cosine distances, average linkage (UPGMA); tree saved to tree.nwk\n", sep = ""); cat(substr(txt, 1, 500), "\n")
png("sequence_tree.png", width = 1050, height = max(450, 45 * nrow(m)), res = 150); plot(as.dendrogram(tree), horiz = TRUE, xlab = "k-mer distance"); invisible(dev.off())
cat("Saved plot to sequence_tree.png\n")` }),

  {
    id: "digest", group: "Sequences", out: "none", needsSeqs: true, slots: { enz: "raw" },
    patterns: ["(digest|cut) (the |each )?sequences? with {enz}", "restriction (digest|map|sites) (of the sequences )?(with|for) {enz}"],
    example: "Digest the sequences with EcoRI and BamHI",
    fn: Object.fromEntries((["python", "r", "cpp", "ps"] as const).map((lang) => [lang, (sl: Record<string, any>) => {
      const ENZ: Record<string, [string, number]> = { ecori: ["GAATTC", 1], bamhi: ["GGATCC", 1], hindiii: ["AAGCTT", 1], noti: ["GCGGCCGC", 2], xhoi: ["CTCGAG", 1], psti: ["CTGCAG", 5], smai: ["CCCGGG", 3],
        ecorv: ["GATATC", 3], ncoi: ["CCATGG", 1], ndei: ["CATATG", 2], xbai: ["TCTAGA", 1], sali: ["GTCGAC", 1], kpni: ["GGTACC", 5], saci: ["GAGCTC", 5], bglii: ["AGATCT", 1], spei: ["ACTAGT", 1], nhei: ["GCTAGC", 1], mlui: ["ACGCGT", 1], apai: ["GGGCCC", 5], scai: ["AGTACT", 3] };
      const words = String(sl.enz?.s ?? "").split(/\s*(?:,|\band\b)\s*/).map((w) => w.trim()).filter(Boolean);
      const known = words.filter((w) => ENZ[w.toLowerCase()]); const unknown = words.filter((w) => !ENZ[w.toLowerCase()]);
      if (!known.length) return { unsupported: `BioPad knows these enzymes: ${Object.keys(ENZ).map((k) => k.replace(/^(\w)(\w*?)(i+|v)$/i, (_a, a, b, c) => a.toUpperCase() + b + c.toUpperCase())).join(", ")}.` };
      const list = known.map((w) => [w, ...ENZ[w.toLowerCase()]] as [string, string, number]);
      const note = unknown.length ? `unknown enzyme(s) skipped: ${unknown.join(", ")}` : "";
      if (lang === "python") return `enzymes = [${list.map(([n, site, cut]) => `("${n}", "${site}", ${cut})`).join(", ")}]${note ? `\nprint("${note}")` : ""}
for r in {df}:
    s = r["seq"].upper()
    cuts = sorted({m.start() + cut for name, site, cut in enzymes for m in re.finditer(f"(?={site})", s)})
    edges = [0] + cuts + [len(s)]
    sizes = [b - a for a, b in zip(edges, edges[1:])]
    sites = ", ".join(f"{name} {m.start() + 1}" for name, site, cut in enzymes for m in re.finditer(f"(?={site})", s))
    print(f"{r['id']}: {len(cuts)} cuts ({sites or 'none'}); fragments {sorted(sizes, reverse=True)}")`;
      if (lang === "r") return `enzymes <- list(${list.map(([n, site, cut]) => `c("${n}", "${site}", "${cut}")`).join(", ")})${note ? `\ncat("${note}\\n")` : ""}
for (i in seq_len(nrow({df}))) {
  s <- toupper({df}$seq[i]); cuts <- integer(0); sites <- character(0)
  for (e in enzymes) { pos <- gregexpr(paste0("(?=", e[2], ")"), s, perl = TRUE)[[1]]; pos <- pos[pos > 0]
    if (length(pos)) { cuts <- c(cuts, pos - 1 + as.integer(e[3])); sites <- c(sites, paste(e[1], pos)) } }
  edges <- c(0, sort(unique(cuts)), nchar(s)); sizes <- sort(diff(edges), decreasing = TRUE)
  cat(sprintf("%s: %d cuts (%s); fragments %s\\n", {df}$id[i], length(unique(cuts)), if (length(sites)) paste(sites, collapse = ", ") else "none", paste(sizes, collapse = ", ")))
}`;
      if (lang === "cpp") return `{ std::vector<std::tuple<std::string, std::string, int>> enzymes = {${list.map(([n, site, cut]) => `{"${n}", "${site}", ${cut}}`).join(", ")}};${note ? `\n  std::cout << "${note}\\n";` : ""}
  for (auto& r : {df}) { std::string s = r.seq; for (auto& c : s) c = (char)std::toupper((unsigned char)c); std::vector<size_t> cuts; std::string sites;
    for (auto& [name, site, cut] : enzymes) for (size_t p = s.find(site); p != std::string::npos; p = s.find(site, p + 1)) { cuts.push_back(p + cut); sites += (sites.empty() ? "" : ", ") + name + " " + std::to_string(p + 1); }
    std::sort(cuts.begin(), cuts.end()); cuts.erase(std::unique(cuts.begin(), cuts.end()), cuts.end());
    std::vector<size_t> edges = {0}; edges.insert(edges.end(), cuts.begin(), cuts.end()); edges.push_back(s.size());
    std::vector<size_t> sizes; for (size_t k = 1; k < edges.size(); ++k) sizes.push_back(edges[k] - edges[k - 1]); std::sort(sizes.rbegin(), sizes.rend());
    std::cout << r.id << ": " << cuts.size() << " cuts (" << (sites.empty() ? "none" : sites) << "); fragments"; for (size_t z : sizes) std::cout << " " << z; std::cout << "\\n"; } }`;
      return `$enzymes = @(${list.map(([n, site, cut]) => `@('${n}', '${site}', ${cut})`).join(", ")})${note ? `\nWrite-Output '${note}'` : ""}
foreach ($r in {df}) { $s = $r.seq.ToUpper(); $cuts = [System.Collections.Generic.SortedSet[int]]::new(); $sites = @()
    foreach ($e in $enzymes) { $p = $s.IndexOf($e[1]); while ($p -ge 0) { [void]$cuts.Add($p + $e[2]); $sites += "$($e[0]) $($p + 1)"; $p = $s.IndexOf($e[1], $p + 1) } }
    $edges = @(0) + @($cuts) + @($s.Length); $sizes = @(for ($k = 1; $k -lt $edges.Count; $k++) { $edges[$k] - $edges[$k - 1] }) | Sort-Object -Descending
    Write-Output ("{0}: {1} cuts ({2}); fragments {3}" -f $r.id, $cuts.Count, $(if ($sites.Count) { $sites -join ', ' } else { 'none' }), ($sizes -join ', ')) }`;
    }])) as Entry["fn"],
    pyImports: ["import re"],
  },
  Q("protein_stats", ["(protein (statistics|properties|parameters)|molecular weight and (isoelectric point|pi)) (of|for) (each|every|the) (protein|sequence)s?", "isoelectric points? (of|for) (each|every|the) (protein|sequence)s?"], "Protein statistics of each sequence",
    { py: R`MASS = {"A": 71.0788, "R": 156.1875, "N": 114.1038, "D": 115.0886, "C": 103.1388, "E": 129.1155, "Q": 128.1307, "G": 57.0519, "H": 137.1411, "I": 113.1594, "L": 113.1594, "K": 128.1741, "M": 131.1926, "F": 147.1766, "P": 97.1167, "S": 87.0782, "T": 101.1051, "W": 186.2132, "Y": 163.1760, "V": 99.1326}
KD = {"A": 1.8, "R": -4.5, "N": -3.5, "D": -3.5, "C": 2.5, "E": -3.5, "Q": -3.5, "G": -0.4, "H": -3.2, "I": 4.5, "L": 3.8, "K": -3.9, "M": 1.9, "F": 2.8, "P": -1.6, "S": -0.8, "T": -0.7, "W": -0.9, "Y": -1.3, "V": 4.2}
PKA = {"Nterm": 7.5, "Cterm": 3.55, "K": 10.0, "R": 12.0, "H": 5.98, "D": 4.05, "E": 4.45, "C": 9.0, "Y": 10.0}   # ExPASy / Bjellqvist values
def charge(seq, ph):
    pos = 1 / (1 + 10 ** (ph - PKA["Nterm"])) + sum(seq.count(a) / (1 + 10 ** (ph - PKA[a])) for a in "KRH")
    neg = 1 / (1 + 10 ** (PKA["Cterm"] - ph)) + sum(seq.count(a) / (1 + 10 ** (PKA[a] - ph)) for a in "DECY")
    return pos - neg
def isoelectric(seq):
    lo, hi = 0.0, 14.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if charge(seq, mid) > 0 else (lo, mid)
    return (lo + hi) / 2
print(f"{'id':<16}{'length':>8}{'MW (Da)':>12}{'pI':>8}{'GRAVY':>8}")
for r in {df}:
    p = "".join(c for c in r["seq"].upper().rstrip("*") if c in MASS)
    mw = sum(MASS[c] for c in p) + 18.015
    print(f"{r['id']:<16}{len(p):>8}{mw:>12.1f}{isoelectric(p):>8.2f}{sum(KD[c] for c in p) / len(p):>8.3f}")`,
      r: R`MASS <- c(A = 71.0788, R = 156.1875, N = 114.1038, D = 115.0886, C = 103.1388, E = 129.1155, Q = 128.1307, G = 57.0519, H = 137.1411, I = 113.1594, L = 113.1594, K = 128.1741, M = 131.1926, F = 147.1766, P = 97.1167, S = 87.0782, T = 101.1051, W = 186.2132, Y = 163.1760, V = 99.1326); KD <- c(A = 1.8, R = -4.5, N = -3.5, D = -3.5, C = 2.5, E = -3.5, Q = -3.5, G = -0.4, H = -3.2, I = 4.5, L = 3.8, K = -3.9, M = 1.9, F = 2.8, P = -1.6, S = -0.8, T = -0.7, W = -0.9, Y = -1.3, V = 4.2)
PKA <- c(Nterm = 7.5, Cterm = 3.55, K = 10.0, R = 12.0, H = 5.98, D = 4.05, E = 4.45, C = 9.0, Y = 10.0)   # ExPASy / Bjellqvist values
charge <- function(n, ph) 1 / (1 + 10^(ph - PKA[["Nterm"]])) + sum(n[c("K", "R", "H")] / (1 + 10^(ph - PKA[c("K", "R", "H")]))) -
  1 / (1 + 10^(PKA[["Cterm"]] - ph)) - sum(n[c("D", "E", "C", "Y")] / (1 + 10^(PKA[c("D", "E", "C", "Y")] - ph)))
cat(sprintf("%-16s%8s%12s%8s%8s\n", "id", "length", "MW (Da)", "pI", "GRAVY"))
for (i in seq_len(nrow({df}))) {
  a <- strsplit(sub("\\*$", "", toupper({df}$seq[i])), "")[[1]]; a <- a[a %in% names(MASS)]
  n <- setNames(sapply(names(MASS), function(x) sum(a == x)), names(MASS)); lo <- 0; hi <- 14
  for (k in 1:60) { mid <- (lo + hi) / 2; if (charge(n, mid) > 0) lo <- mid else hi <- mid }
  cat(sprintf("%-16s%8d%12.1f%8.2f%8.3f\n", {df}$id[i], length(a), sum(MASS[a]) + 18.015, (lo + hi) / 2, mean(KD[a])))
}`,
      cpp: R`{ std::map<char, double> mass = {{'A', 71.0788}, {'R', 156.1875}, {'N', 114.1038}, {'D', 115.0886}, {'C', 103.1388}, {'E', 129.1155}, {'Q', 128.1307}, {'G', 57.0519}, {'H', 137.1411}, {'I', 113.1594}, {'L', 113.1594}, {'K', 128.1741}, {'M', 131.1926}, {'F', 147.1766}, {'P', 97.1167}, {'S', 87.0782}, {'T', 101.1051}, {'W', 186.2132}, {'Y', 163.1760}, {'V', 99.1326}}, kd = {{'A', 1.8}, {'R', -4.5}, {'N', -3.5}, {'D', -3.5}, {'C', 2.5}, {'E', -3.5}, {'Q', -3.5}, {'G', -0.4}, {'H', -3.2}, {'I', 4.5}, {'L', 3.8}, {'K', -3.9}, {'M', 1.9}, {'F', 2.8}, {'P', -1.6}, {'S', -0.8}, {'T', -0.7}, {'W', -0.9}, {'Y', -1.3}, {'V', 4.2}};
  auto charge = [](const std::map<char, int>& n, double ph) { auto c = [&](char a) { auto it = n.find(a); return it == n.end() ? 0.0 : (double)it->second; };
    double pos = 1 / (1 + std::pow(10, ph - 7.5)) + c('K') / (1 + std::pow(10, ph - 10.0)) + c('R') / (1 + std::pow(10, ph - 12.0)) + c('H') / (1 + std::pow(10, ph - 5.98));
    double neg = 1 / (1 + std::pow(10, 3.55 - ph)) + c('D') / (1 + std::pow(10, 4.05 - ph)) + c('E') / (1 + std::pow(10, 4.45 - ph)) + c('C') / (1 + std::pow(10, 9.0 - ph)) + c('Y') / (1 + std::pow(10, 10.0 - ph));
    return pos - neg; };
  std::cout << std::left << std::setw(16) << "id" << std::right << std::setw(8) << "length" << std::setw(12) << "MW (Da)" << std::setw(8) << "pI" << std::setw(8) << "GRAVY" << "\n";
  for (auto& r : {df}) { std::map<char, int> n; double mw = 18.015, g = 0; int len = 0;
    for (char ch : r.seq) { char a = (char)std::toupper((unsigned char)ch); if (!mass.count(a)) continue; n[a]++; mw += mass[a]; g += kd[a]; ++len; }
    double lo = 0, hi = 14; for (int k = 0; k < 60; ++k) { double mid = (lo + hi) / 2; if (charge(n, mid) > 0) lo = mid; else hi = mid; }
    std::cout << std::left << std::setw(16) << r.id << std::right << std::setw(8) << len << std::fixed << std::setprecision(1) << std::setw(12) << mw << std::setprecision(2) << std::setw(8) << (lo + hi) / 2 << std::setprecision(3) << std::setw(8) << g / len << std::defaultfloat << "\n"; } }` },
    { cppHelpers: ["mapinc"] }),
  Q("aa_comp", ["amino acid (composition|counts|frequencies)( of (the|each) (proteins?|sequences?))?"], "Amino acid composition of the proteins",
    { py: R`counts = collections.Counter("".join(r["seq"].upper().rstrip("*") for r in {df}))
total = sum(counts.values())
for aa, n in sorted(counts.items(), key=lambda x: -x[1]):
    print(f"{aa} {n:>8} {100 * n / total:6.2f}%")`,
      r: R`a <- strsplit(sub("\\*$", "", toupper(paste({df}$seq, collapse = ""))), "")[[1]]; t <- sort(table(a), decreasing = TRUE)
print(data.frame(amino_acid = names(t), count = as.vector(t), percent = round(100 * as.vector(t) / sum(t), 2)), row.names = FALSE)` },
    { pyImports: ["import collections"] }),

  Q("pfm", ["(position frequency matrix|pfm|position weight matrix|pwm|consensus( sequence)?|sequence logo|motif profile) (of|for) the sequences"], "Position frequency matrix of the sequences",
    { py: R`import math
import matplotlib.pyplot as plt
seqs = [r["seq"].upper() for r in {df}]
L = min(len(s) for s in seqs)
if len(set(len(s) for s in seqs)) > 1:
    print("sequences have different lengths; using the first", L, "positions")
bases = "ACGT"
counts = [[sum(s[i] == b for s in seqs) for b in bases] for i in range(L)]
print("pos   " + "".join(f"{b:>6}" for b in bases) + "  consensus  bits")
consensus, info = "", []
for i, row in enumerate(counts):
    n = sum(row)
    freqs = [c / n for c in row]
    ic = 2 + sum(f * math.log2(f) for f in freqs if f > 0)
    info.append(ic); consensus += bases[row.index(max(row))]
    print(f"{i + 1:<6}" + "".join(f"{c:>6}" for c in row) + f"  {consensus[-1]:>9}  {ic:.2f}")
print("consensus:", consensus)
plt.figure(figsize=(max(5, 0.5 * L), 3))
bottom = [0.0] * L
colors = {"A": "tab:green", "C": "tab:blue", "G": "tab:orange", "T": "tab:red"}
for j, b in enumerate(bases):
    h = [info[i] * counts[i][j] / sum(counts[i]) for i in range(L)]
    plt.bar(range(1, L + 1), h, bottom=bottom, color=colors[b], label=b); bottom = [x + y for x, y in zip(bottom, h)]
plt.ylabel("bits"); plt.xlabel("position"); plt.ylim(0, 2.5); plt.legend(ncol=4, fontsize=7, loc="upper right")
plt.tight_layout(); plt.savefig("sequence_logo.png", dpi=150); plt.close()
print("Saved plot to sequence_logo.png")`,
      r: R`seqs <- toupper({df}$seq); L <- min(nchar(seqs)); if (length(unique(nchar(seqs))) > 1) cat("sequences have different lengths; using the first", L, "positions\n")
m <- sapply(1:L, function(i) table(factor(substr(seqs, i, i), levels = c("A", "C", "G", "T"))))
f <- sweep(m, 2, colSums(m), "/"); ic <- 2 + colSums(ifelse(f > 0, f * log2(f), 0)); cons <- paste(rownames(m)[apply(m, 2, which.max)], collapse = "")
out <- data.frame(pos = 1:L, t(m), consensus = strsplit(cons, "")[[1]], bits = round(ic, 2)); print(out, row.names = FALSE); cat("consensus:", cons, "\n")
png("sequence_logo.png", width = max(750, 75 * L), height = 450, res = 150)
barplot(sweep(f, 2, ic, "*"), col = c("forestgreen", "steelblue", "orange", "firebrick"), names.arg = 1:L, ylim = c(0, 2.5), ylab = "bits", xlab = "position", border = NA, legend.text = rownames(m), args.legend = list(x = "topright", ncol = 4, cex = 0.6))
invisible(dev.off()); cat("Saved plot to sequence_logo.png\n")`,
      cpp: R`{ size_t L = SIZE_MAX; for (auto& r : {df}) L = std::min(L, r.seq.size()); const std::string bases = "ACGT"; std::string cons;
  std::cout << "pos       A     C     G     T  consensus  bits\n";
  for (size_t i = 0; i < L; ++i) { int c[4] = {0, 0, 0, 0}, n = 0; for (auto& r : {df}) { auto k = bases.find((char)std::toupper((unsigned char)r.seq[i])); if (k != std::string::npos) { c[k]++; n++; } }
    double ic = 2; int best = 0; for (int k = 0; k < 4; ++k) { if (c[k] > c[best]) best = k; if (c[k]) { double f = (double)c[k] / n; ic += f * std::log2(f); } } cons += bases[best];
    std::cout << std::left << std::setw(6) << i + 1 << std::right; for (int k = 0; k < 4; ++k) std::cout << std::setw(6) << c[k]; std::cout << std::setw(11) << bases[best] << "  " << std::fixed << std::setprecision(2) << ic << std::defaultfloat << "\n"; }
  std::cout << "consensus: " << cons << "\n"; }` }),

  // ============================================================ a sequence typed in the sentence
  ONE("one_revcomp", ["reverse complement of {s}"], "Reverse complement of ATGCGTTA",
    { py: R`print(reverse_complement({s}))`, r: R`cat(reverse_complement({s}), "\n")`, cpp: R`std::cout << reverse_complement({s}) << "\n";`, ps: R`Write-Output (Get-ReverseComplement {s})` },
    { pyHelpers: ["revcomp"], rHelpers: ["revcomp"], cppNeeds: ["revcomp"], psHelpers: ["revcomp"] }),
  ONE("one_gc", ["gc content of {s}"], "GC content of ATGCGTTA",
    { py: R`print(f"GC content: {100 * gc_content({s}):.2f}%")`, r: R`cat(sprintf("GC content: %.2f%%\n", 100 * gc_content({s})))`, cpp: R`std::cout << "GC content: " << 100 * gc_content({s}) << "%\n";`, ps: R`Write-Output ("GC content: {0:F2}%" -f (100 * (Get-GC {s})))` },
    { pyHelpers: ["gc"], rHelpers: ["gc"], cppNeeds: ["gc"], psHelpers: ["gc"] }),
  ONE("one_translate", ["translate {s}", "protein (from|of|encoded by) {s}"], "Translate ATGGCCATTGTAATGGGCCGCTGA",
    { py: R`print(translate({s}))`, r: R`cat(translate_dna({s}), "\n")`, cpp: R`std::cout << translate_dna({s}) << "\n";`,
      ps: R`Write-Output (Get-Protein {s})` },
    { psHelpers: ["translate"], pyHelpers: ["translate"], rHelpers: ["translate"], cppNeeds: ["translate"] }),
  ONE("one_tm", ["(melting temperature|tm) of {s}"], "Melting temperature of AGCTTAGCTAGGCTAGCA",
    { py: R`s = {s}
gc = s.count("G") + s.count("C")
tm = 2 * (len(s) - gc) + 4 * gc if len(s) < 14 else 64.9 + 41 * (gc - 16.4) / len(s)
print("Tm ≈", round(tm, 1), "°C (" + ("Wallace rule" if len(s) < 14 else "basic GC formula") + ")")`,
      r: R`s <- {s}; gc <- nchar(gsub("[^GC]", "", s)); n <- nchar(s)
tm <- if (n < 14) 2 * (n - gc) + 4 * gc else 64.9 + 41 * (gc - 16.4) / n
cat("Tm ≈", round(tm, 1), "°C (", if (n < 14) "Wallace rule" else "basic GC formula", ")\n")`,
      cpp: R`{ std::string s = {s}; double gc = 0; for (char c : s) if (c == 'G' || c == 'C') gc++; double n = s.size();
  double tm = n < 14 ? 2 * (n - gc) + 4 * gc : 64.9 + 41 * (gc - 16.4) / n; std::cout << "Tm = " << tm << " C\n"; }`,
      ps: R`$s = {s}; $gc = ($s.ToCharArray() | Where-Object { $_ -eq 'G' -or $_ -eq 'C' }).Count; $n = $s.Length
$tm = if ($n -lt 14) { 2 * ($n - $gc) + 4 * $gc } else { 64.9 + 41 * ($gc - 16.4) / $n }
Write-Output ("Tm = {0:F1} °C" -f $tm)` }),
  ONE("one_mw", ["molecular weight of [the] [dna] [sequence] {s}"], "Molecular weight of ATGCGTTA",
    { py: R`w = {"A": 313.21, "C": 289.18, "G": 329.21, "T": 304.2}
s = {s}
print("single-stranded DNA:", round(sum(w.get(b, 0) for b in s) - 61.96, 2), "g/mol")`,
      r: R`w <- c(A = 313.21, C = 289.18, G = 329.21, T = 304.2); b <- strsplit({s}, "")[[1]]
cat("single-stranded DNA:", round(sum(w[b], na.rm = TRUE) - 61.96, 2), "g/mol\n")`,
      cpp: R`{ double m = -61.96; for (char c : std::string({s})) m += c == 'A' ? 313.21 : c == 'C' ? 289.18 : c == 'G' ? 329.21 : c == 'T' ? 304.2 : 0; std::cout << "single-stranded DNA: " << m << " g/mol\n"; }`,
      ps: R`$w = @{ [char]'A' = 313.21; [char]'C' = 289.18; [char]'G' = 329.21; [char]'T' = 304.2 }; $m = -61.96
foreach ($c in ({s}).ToCharArray()) { if ($w.ContainsKey($c)) { $m += $w[$c] } }
Write-Output "single-stranded DNA: $([math]::Round($m, 2)) g/mol"` }),
];
helper("cpp", "mapinc", "#include <map>");
helper("cpp", "setinc", "#include <set>");

// ============================================================ two sequences typed in the sentence
helper("python", "align", R`def align(a, b, local=False, match=1, mismatch=-1, gap=-2):
    """Needleman-Wunsch (global) or Smith-Waterman (local) alignment: (aligned a, aligned b, score)."""
    n, m = len(a), len(b)
    S = [[0] * (m + 1) for _ in range(n + 1)]
    if not local:
        for i in range(1, n + 1):
            S[i][0] = i * gap
        for j in range(1, m + 1):
            S[0][j] = j * gap
    best, bi, bj = 0, 0, 0
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            s = max(S[i - 1][j - 1] + (match if a[i - 1] == b[j - 1] else mismatch), S[i - 1][j] + gap, S[i][j - 1] + gap)
            if local:
                s = max(s, 0)
                if s > best:
                    best, bi, bj = s, i, j
            S[i][j] = s
    i, j = (bi, bj) if local else (n, m)
    score = S[i][j]
    ra, rb = [], []
    while (i > 0 or j > 0) and not (local and S[i][j] == 0):
        if i > 0 and j > 0 and S[i][j] == S[i - 1][j - 1] + (match if a[i - 1] == b[j - 1] else mismatch):
            ra.append(a[i - 1]); rb.append(b[j - 1]); i -= 1; j -= 1
        elif i > 0 and S[i][j] == S[i - 1][j] + gap:
            ra.append(a[i - 1]); rb.append("-"); i -= 1
        else:
            ra.append("-"); rb.append(b[j - 1]); j -= 1
    return "".join(reversed(ra)), "".join(reversed(rb)), score


def show_alignment(x, y, score):
    bars = "".join("|" if p == q else " " if "-" in (p, q) else "." for p, q in zip(x, y))
    for k in range(0, len(x), 60):
        print(x[k:k + 60]); print(bars[k:k + 60]); print(y[k:k + 60]); print()
    same = bars.count("|")
    print(f"score {score}, identity {same}/{len(x)} ({100 * same / max(len(x), 1):.1f}%), gaps {x.count('-') + y.count('-')}")`);
helper("r", "align", R`align_seqs <- function(a, b, local = FALSE, match = 1, mismatch = -1, gap = -2) {
  # Needleman-Wunsch (global) or Smith-Waterman (local) alignment
  a <- strsplit(a, "")[[1]]; b <- strsplit(b, "")[[1]]; n <- length(a); m <- length(b)
  S <- matrix(0, n + 1, m + 1)
  if (!local) { S[, 1] <- (0:n) * gap; S[1, ] <- (0:m) * gap }
  sc <- function(i, j) if (a[i] == b[j]) match else mismatch
  best <- 0; bi <- 1; bj <- 1
  for (i in seq_len(n)) for (j in seq_len(m)) {
    s <- max(S[i, j] + sc(i, j), S[i, j + 1] + gap, S[i + 1, j] + gap)
    if (local) { s <- max(s, 0); if (s > best) { best <- s; bi <- i + 1; bj <- j + 1 } }
    S[i + 1, j + 1] <- s
  }
  i <- if (local) bi else n + 1; j <- if (local) bj else m + 1
  score <- S[i, j]; ra <- character(0); rb <- character(0)
  while ((i > 1 || j > 1) && !(local && S[i, j] == 0)) {
    if (i > 1 && j > 1 && S[i, j] == S[i - 1, j - 1] + sc(i - 1, j - 1)) { ra <- c(a[i - 1], ra); rb <- c(b[j - 1], rb); i <- i - 1; j <- j - 1 }
    else if (i > 1 && S[i, j] == S[i - 1, j] + gap) { ra <- c(a[i - 1], ra); rb <- c("-", rb); i <- i - 1 }
    else { ra <- c("-", ra); rb <- c(b[j - 1], rb); j <- j - 1 }
  }
  list(a = paste(ra, collapse = ""), b = paste(rb, collapse = ""), score = score)
}
show_alignment <- function(al) {
  x <- strsplit(al$a, "")[[1]]; y <- strsplit(al$b, "")[[1]]
  bars <- ifelse(x == y, "|", ifelse(x == "-" | y == "-", " ", "."))
  for (k in seq(1, length(x), by = 60)) { r <- k:min(k + 59, length(x)); cat(paste(x[r], collapse = ""), paste(bars[r], collapse = ""), paste(y[r], collapse = ""), "", sep = "\n") }
  same <- sum(bars == "|")
  cat(sprintf("score %g, identity %d/%d (%.1f%%), gaps %d\n", al$score, same, length(x), 100 * same / max(length(x), 1), sum(x == "-") + sum(y == "-")))
}`);
helper("cpp", "align", R`static void align_and_show(const std::string& a, const std::string& b, bool local, int match = 1, int mismatch = -1, int gap = -2) {
    size_t n = a.size(), m = b.size();
    std::vector<std::vector<int>> S(n + 1, std::vector<int>(m + 1, 0));
    if (!local) { for (size_t i = 1; i <= n; ++i) S[i][0] = (int)i * gap; for (size_t j = 1; j <= m; ++j) S[0][j] = (int)j * gap; }
    auto sc = [&](size_t i, size_t j) { return a[i - 1] == b[j - 1] ? match : mismatch; };
    int best = 0; size_t bi = 0, bj = 0;
    for (size_t i = 1; i <= n; ++i) for (size_t j = 1; j <= m; ++j) {
        int s = std::max({S[i - 1][j - 1] + sc(i, j), S[i - 1][j] + gap, S[i][j - 1] + gap});
        if (local) { s = std::max(s, 0); if (s > best) { best = s; bi = i; bj = j; } }
        S[i][j] = s;
    }
    size_t i = local ? bi : n, j = local ? bj : m; int score = S[i][j]; std::string x, y;
    while ((i > 0 || j > 0) && !(local && S[i][j] == 0)) {
        if (i > 0 && j > 0 && S[i][j] == S[i - 1][j - 1] + sc(i, j)) { x += a[i - 1]; y += b[j - 1]; --i; --j; }
        else if (i > 0 && S[i][j] == S[i - 1][j] + gap) { x += a[i - 1]; y += '-'; --i; }
        else { x += '-'; y += b[j - 1]; --j; }
    }
    std::reverse(x.begin(), x.end()); std::reverse(y.begin(), y.end());
    std::string bars; int same = 0, gaps = 0;
    for (size_t k = 0; k < x.size(); ++k) { char c = x[k] == y[k] ? '|' : (x[k] == '-' || y[k] == '-') ? ' ' : '.'; bars += c; same += c == '|'; gaps += (x[k] == '-') + (y[k] == '-'); }
    for (size_t k = 0; k < x.size(); k += 60) std::cout << x.substr(k, 60) << "\n" << bars.substr(k, 60) << "\n" << y.substr(k, 60) << "\n\n";
    std::cout << "score " << score << ", identity " << same << "/" << x.size() << " (" << std::fixed << std::setprecision(1) << 100.0 * same / std::max<size_t>(x.size(), 1) << std::defaultfloat << "%), gaps " << gaps << "\n";
}`);
helper("ps", "align", R`function Show-Alignment([string]$a, [string]$b, [bool]$local = $false, [int]$match = 1, [int]$mismatch = -1, [int]$gap = -2) {
    $n = $a.Length; $m = $b.Length
    $tab = @(foreach ($r in 0..$n) { ,(New-Object 'int[]' ($m + 1)) })
    if (-not $local) { for ($i = 1; $i -le $n; $i++) { $tab[$i][0] = $i * $gap }; for ($j = 1; $j -le $m; $j++) { $tab[0][$j] = $j * $gap } }
    $best = 0; $bi = 0; $bj = 0
    for ($i = 1; $i -le $n; $i++) {
        for ($j = 1; $j -le $m; $j++) {
            $sc = $mismatch
            if ($a[$i - 1] -ceq $b[$j - 1]) { $sc = $match }
            $d = $tab[($i - 1)][($j - 1)] + $sc
            $v = [math]::Max($d, [math]::Max($tab[($i - 1)][$j] + $gap, $tab[$i][($j - 1)] + $gap))
            if ($local) {
                $v = [math]::Max($v, 0)
                if ($v -gt $best) { $best = $v; $bi = $i; $bj = $j }
            }
            $tab[$i][$j] = $v
        }
    }
    if ($local) { $i = $bi; $j = $bj } else { $i = $n; $j = $m }
    $score = $tab[$i][$j]; $x = ''; $y = ''
    while (($i -gt 0 -or $j -gt 0) -and -not ($local -and $tab[$i][$j] -eq 0)) {
        $sc = $mismatch; if ($i -gt 0 -and $j -gt 0 -and $a[$i - 1] -ceq $b[$j - 1]) { $sc = $match }
        if ($i -gt 0 -and $j -gt 0 -and $tab[$i][$j] -eq $tab[($i - 1)][($j - 1)] + $sc) { $x = $a[$i - 1] + $x; $y = $b[$j - 1] + $y; $i--; $j-- }
        elseif ($i -gt 0 -and $tab[$i][$j] -eq $tab[($i - 1)][$j] + $gap) { $x = $a[$i - 1] + $x; $y = '-' + $y; $i-- }
        else { $x = '-' + $x; $y = $b[$j - 1] + $y; $j-- }
    }
    $bars = -join (0..($x.Length - 1) | ForEach-Object { if ($x[$_] -ceq $y[$_]) { '|' } elseif ($x[$_] -eq '-' -or $y[$_] -eq '-') { ' ' } else { '.' } })
    for ($k = 0; $k -lt $x.Length; $k += 60) { $l = [math]::Min(60, $x.Length - $k); Write-Output $x.Substring($k, $l); Write-Output $bars.Substring($k, $l); Write-Output $y.Substring($k, $l); Write-Output '' }
    $same = ($bars.ToCharArray() | Where-Object { $_ -eq '|' }).Count
    Write-Output ("score {0}, identity {1}/{2} ({3:F1}%), gaps {4}" -f $score, $same, $x.Length, (100 * $same / [math]::Max($x.Length, 1)), (($x + $y).ToCharArray() | Where-Object { $_ -eq '-' }).Count)
}`);
helper("python", "lev", R`def edit_distance(a, b):
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]`);
helper("cpp", "lev", R`static size_t edit_distance(const std::string& a, const std::string& b) {
    std::vector<size_t> prev(b.size() + 1), cur(b.size() + 1);
    for (size_t j = 0; j <= b.size(); ++j) prev[j] = j;
    for (size_t i = 1; i <= a.size(); ++i) { cur[0] = i; for (size_t j = 1; j <= b.size(); ++j) cur[j] = std::min({prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] != b[j - 1])}); std::swap(prev, cur); }
    return prev[b.size()];
}`);
helper("ps", "lev", R`function Get-EditDistance([string]$a, [string]$b) {
    $prev = 0..$b.Length
    for ($i = 1; $i -le $a.Length; $i++) { $cur = @($i); for ($j = 1; $j -le $b.Length; $j++) { $cur += [math]::Min([math]::Min($prev[$j] + 1, $cur[$j - 1] + 1), $prev[$j - 1] + [int]($a[$i - 1] -cne $b[$j - 1])) }; $prev = $cur }
    $prev[$b.Length]
}`);
const TWO = (id: string, patterns: string[], example: string, code: Pick<Entry, "py" | "r" | "cpp" | "ps">, more: Partial<Entry> = {}): Entry =>
  ({ id, group: "A single sequence", patterns, example, out: "none", slots: { a: "seq", b: "seq" }, ...code, ...more });
SEQUENCES.push(
  TWO("align_global", ["(global )?align(ment of)? {a} (and|with|to) {b}", "(needleman(-| )wunsch|global alignment) (of )?{a} (and|with) {b}"], "Align GATTACA and GCATGCA",
    { py: R`x, y, score = align({a}, {b})
show_alignment(x, y, score)`, r: R`show_alignment(align_seqs({a}, {b}))`, cpp: R`align_and_show({a}, {b}, false);`, ps: R`Show-Alignment {a} {b} $false` },
    { pyHelpers: ["align"], rHelpers: ["align"], cppHelpers: ["align"], psHelpers: ["align"] }),
  TWO("align_local", ["local(ly)? align(ment of)? {a} (and|with|to) {b}", "(smith(-| )waterman|local alignment) (of )?{a} (and|with) {b}"], "Local alignment of TTTACGTACGAAA and GGACGTACGCC",
    { py: R`x, y, score = align({a}, {b}, local=True)
show_alignment(x, y, score)`, r: R`show_alignment(align_seqs({a}, {b}, local = TRUE))`, cpp: R`align_and_show({a}, {b}, true);`, ps: R`Show-Alignment {a} {b} $true` },
    { pyHelpers: ["align"], rHelpers: ["align"], cppHelpers: ["align"], psHelpers: ["align"] }),
  TWO("hamming", ["hamming distance (between|of) {a} and {b}"], "Hamming distance between GATTACA and GACTATA",
    { py: R`a, b = {a}, {b}
if len(a) != len(b):
    raise SystemExit("The Hamming distance needs two sequences of the same length.")
d = sum(x != y for x, y in zip(a, b))
print("Hamming distance", d, f"({100 * d / len(a):.1f}% of {len(a)} positions differ)")`,
      r: R`a <- strsplit({a}, "")[[1]]; b <- strsplit({b}, "")[[1]]
if (length(a) != length(b)) stop("The Hamming distance needs two sequences of the same length.")
d <- sum(a != b); cat("Hamming distance", d, sprintf("(%.1f%% of %d positions differ)\n", 100 * d / length(a), length(a)))`,
      cpp: R`{ std::string a = {a}, b = {b}; if (a.size() != b.size()) throw std::runtime_error("The Hamming distance needs two sequences of the same length.");
  size_t d = 0; for (size_t i = 0; i < a.size(); ++i) d += a[i] != b[i]; std::cout << "Hamming distance " << d << " of " << a.size() << " positions\n"; }`,
      ps: R`$a = {a}; $b = {b}; if ($a.Length -ne $b.Length) { throw 'The Hamming distance needs two sequences of the same length.' }
$d = 0; for ($i = 0; $i -lt $a.Length; $i++) { if ($a[$i] -cne $b[$i]) { $d++ } }; Write-Output "Hamming distance $d of $($a.Length) positions"` }),
  TWO("edit_distance", ["(edit|levenshtein) distance (between|of) {a} and {b}"], "Edit distance between GATTACA and GCATGCA",
    { py: R`print("edit distance", edit_distance({a}, {b}))`, r: R`cat("edit distance", adist({a}, {b})[1, 1], "\n")`, cpp: R`std::cout << "edit distance " << edit_distance({a}, {b}) << "\n";`, ps: R`Write-Output "edit distance $(Get-EditDistance {a} {b})"` },
    { pyHelpers: ["lev"], cppHelpers: ["lev"], psHelpers: ["lev"] }),
);
SEQUENCES.push(
  ONE("transcribe", ["transcribe {s}", "(rna|mrna) (of|from) {s}"], "Transcribe ATGCGTTA",
    { py: R`print({s}.replace("T", "U"))`, r: R`cat(gsub("T", "U", {s}), "\n")`, cpp: R`{ std::string s = {s}; std::replace(s.begin(), s.end(), 'T', 'U'); std::cout << s << "\n"; }`, ps: R`Write-Output (({s}).Replace('T', 'U'))` }),
  ONE("primer_check", ["check (the )?primer {s}", "primer (check|stats|statistics|properties) (of|for) {s}"], "Check the primer AGCTTAGCTAGGCTAGCAGT",
    { py: R`p = {s}
gc = p.count("G") + p.count("C")
tm = 2 * (len(p) - gc) + 4 * gc if len(p) < 14 else 64.9 + 41 * (gc - 16.4) / len(p)
comp = str.maketrans("ACGT", "TGCA")
rc = p.translate(comp)[::-1]
def longest_match(a, b):
    best = 0
    for shift in range(-len(a) + 1, len(b)):
        run = 0
        for i in range(len(a)):
            j = i + shift
            if 0 <= j < len(b) and a[i] == b[j]:
                run += 1; best = max(best, run)
            else:
                run = 0
    return best
runs = max(len(m.group(0)) for m in __import__("re").finditer(r"(.)\1*", p))
checks = [("length", len(p), 18 <= len(p) <= 25, "18-25"), ("GC %", round(100 * gc / len(p), 1), 40 <= 100 * gc / len(p) <= 60, "40-60"),
          ("Tm (C)", round(tm, 1), 52 <= tm <= 65, "52-65"), ("GC clamp (G/C in last 5)", sum(c in "GC" for c in p[-5:]), 1 <= sum(c in "GC" for c in p[-5:]) <= 3, "1-3"),
          ("longest single-base run", runs, runs <= 4, "4 or less"), ("self-complementary stretch", longest_match(p, rc), longest_match(p, rc) <= 4, "4 or less")]
for name, value, ok, rule in checks:
    print(f"{name:<28}{str(value):>8}   {'ok' if ok else 'check'} ({rule})")`,
      r: R`p <- {s}; b <- strsplit(p, "")[[1]]; n <- length(b); gc <- sum(b %in% c("G", "C"))
tm <- if (n < 14) 2 * (n - gc) + 4 * gc else 64.9 + 41 * (gc - 16.4) / n
rc <- rev(chartr("ACGT", "TGCA", b)); longest <- 0
for (shift in (-n + 1):(n - 1)) { run <- 0; for (i in seq_len(n)) { j <- i + shift; if (j >= 1 && j <= n && b[i] == rc[j]) { run <- run + 1; longest <- max(longest, run) } else run <- 0 } }
runs <- max(rle(b)$lengths); clamp <- sum(tail(b, 5) %in% c("G", "C"))
chk <- data.frame(check = c("length", "GC %", "Tm (C)", "GC clamp (G/C in last 5)", "longest single-base run", "self-complementary stretch"),
                  value = c(n, round(100 * gc / n, 1), round(tm, 1), clamp, runs, longest),
                  ok = c(n >= 18 & n <= 25, 100 * gc / n >= 40 & 100 * gc / n <= 60, tm >= 52 & tm <= 65, clamp >= 1 & clamp <= 3, runs <= 4, longest <= 4),
                  rule = c("18-25", "40-60", "52-65", "1-3", "4 or less", "4 or less"))
for (i in seq_len(nrow(chk))) cat(sprintf("%-28s%8s   %s (%s)\n", chk$check[i], format(chk$value[i]), if (chk$ok[i]) "ok" else "check", chk$rule[i]))`,
      cpp: R`{ std::string p = {s}; int n = p.size(), gc = 0; for (char c : p) gc += c == 'G' || c == 'C';
  double tm = n < 14 ? 2.0 * (n - gc) + 4.0 * gc : 64.9 + 41.0 * (gc - 16.4) / n;
  std::string rc = reverse_complement(p); int longest = 0;
  for (int shift = -n + 1; shift < n; ++shift) { int run = 0; for (int i = 0; i < n; ++i) { int j = i + shift; if (j >= 0 && j < n && p[i] == rc[j]) { longest = std::max(longest, ++run); } else run = 0; } }
  int runs = 1, cur = 1; for (int i = 1; i < n; ++i) { cur = p[i] == p[i - 1] ? cur + 1 : 1; runs = std::max(runs, cur); }
  int clamp = 0; for (int i = std::max(0, n - 5); i < n; ++i) clamp += p[i] == 'G' || p[i] == 'C';
  auto row = [](const std::string& name, double v, bool ok, const std::string& rule) { std::cout << std::left << std::setw(28) << name << std::right << std::setw(8) << v << "   " << (ok ? "ok" : "check") << " (" << rule << ")\n"; };
  double pct = 100.0 * gc / n;
  row("length", n, n >= 18 && n <= 25, "18-25"); row("GC %", std::round(pct * 10) / 10, pct >= 40 && pct <= 60, "40-60"); row("Tm (C)", std::round(tm * 10) / 10, tm >= 52 && tm <= 65, "52-65");
  row("GC clamp (G/C in last 5)", clamp, clamp >= 1 && clamp <= 3, "1-3"); row("longest single-base run", runs, runs <= 4, "4 or less"); row("self-complementary stretch", longest, longest <= 4, "4 or less"); }` },
    { cppNeeds: ["revcomp"] }),
  ONE("one_comp", ["complement of {s}"], "Complement of ATGCGTTA",
    { py: R`print({s}.translate(str.maketrans("ACGTUN", "TGCAAN")))`, r: R`cat(chartr("ACGTUN", "TGCAAN", {s}), "\n")`,
      cpp: R`{ std::string s = {s}; for (auto& c : s) c = c == 'A' ? 'T' : c == 'T' || c == 'U' ? 'A' : c == 'C' ? 'G' : c == 'G' ? 'C' : c; std::cout << s << "\n"; }`,
      ps: R`Write-Output (-join (({s}).ToCharArray() | ForEach-Object { switch -CaseSensitive ($_) { 'A' { 'T' } 'T' { 'A' } 'U' { 'A' } 'C' { 'G' } 'G' { 'C' } default { $_ } } }))` }),
  ONE("one_orfs", ["(find the )?(open reading frames|orfs) in {s}", "longest (orf|open reading frame) (in|of) {s}"], "Longest ORF in ATGAAATGCCCTAAGGATGTTTTAG",
    { py: R`start, end, strand, protein = longest_orf({s})
print("longest ORF:", strand, "strand, length", len(protein), "aa:", protein or "(none)")`,
      r: R`o <- longest_orf({s}); cat("longest ORF:", o$strand, "strand, length", o$len, "aa:", if (o$len > 0) o$protein else "(none)", "\n")`,
      cpp: R`{ char strand = '+'; std::string p = longest_orf({s}, strand); std::cout << "longest ORF: " << strand << " strand, length " << p.size() << " aa: " << (p.empty() ? "(none)" : p) << "\n"; }` },
    { pyHelpers: ["revcomp", "translate", "orf"], rHelpers: ["revcomp", "translate", "orf"], cppNeeds: ["revcomp", "translate"], cppHelpers: ["orf"] }),
  ONE("one_count", ["count (the )?(bases|nucleotides|letters) (in|of) {s}", "(base|nucleotide) (counts|composition) of {s}"], "Count the bases in ATGCGTTAGG",
    { py: R`import collections
for base, n in sorted(collections.Counter({s}).items()):
    print(base, n)`, r: R`print(table(strsplit({s}, "")[[1]]))`,
      cpp: R`{ std::string s = {s}; long long c[256] = {0}; for (char ch : s) c[(unsigned char)ch]++; for (int b = 0; b < 256; ++b) if (c[b]) std::cout << (char)b << " " << c[b] << "\n"; }`,
      ps: R`({s}).ToCharArray() | Group-Object -CaseSensitive | Sort-Object Name | ForEach-Object { Write-Output "$($_.Name) $($_.Count)" }` }),
);
