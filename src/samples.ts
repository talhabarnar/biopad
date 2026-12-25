// Example documents for the welcome screen. They double as test inputs.
function rnd(seed: number) { return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }
function dna(r: () => number, n: number, gc = 0.5) { let s = ""; for (let i = 0; i < n; i++) { const x = r(); s += x < gc / 2 ? "G" : x < gc ? "C" : x < gc + (1 - gc) / 2 ? "A" : "T"; } return s; }
const wrap = (s: string, w = 70) => s.match(new RegExp(`.{1,${w}}`, "g"))!.join("\n");

export const SAMPLES: { name: string; label: string; text: () => string }[] = [
  { name: "analysis.steps", label: "English → code", text: () => `# Write instructions in plain English. The code appears on the right.
# Switch the language there, or add a line like "Do it in R".
Open the downloads folder
Read the csv file and show the first 5 rows
Keep rows where tissue is liver
Sort by reads descending
Calculate the mean of gc
Count rows by batch
Plot a histogram of gc to "gc.png"
Save the result to "liver.csv"
Make the coffee
` },
  { name: "math.steps", label: "Math & stats in English", text: () => `# Math, calculus and statistics in words. Try "Do it in R" or "Do it in C++" at the end.
Let x be 5
y = 3x^2 + 2x - 1
Calculate the square root of 2 times pi
For i from 1 to 5, print i squared
Define f(x) = x^3 - 6x
Take the derivative of f
Solve x^2 - 5x + 6 = 0
Integrate sin(x) from 0 to pi
Let A be [[2, 1], [1, 3]]
Eigenvalues of A
Use the example data
Spearman correlation between b and c
Linear regression of a on b and c
T-test of a by group
` },
  { name: "statistics.steps", label: "Statistics procedures", text: () => `# Statistics procedures in plain English. Try "Do it in R" at the end.
# Read your own table with e.g. Read "survey.sav" or Read "results.csv".
Use the example data
Frequencies of group
Descriptive statistics of a, b and c
Independent samples t-test of a by group
Correlation matrix of a, b and c
Regression of a on b and c with standardized coefficients
Split b into 3 groups
One-way ANOVA of a by b_group with post hoc tests
Cluster a, b and c into 3 groups
Principal component analysis of a, b and c
` },
  { name: "sequences.steps", label: "Sequences & genomic files", text: () => `# Sequence work in plain English. Try "Do it in R" or "Do it in C++" at the end.
Reverse complement of ATGCGTTAGC
GC content of ATGCGTTAGC
Translate ATGGCCATTGTAATGGGCCGCTGA
Melting temperature of AGCTTAGCTAGGCTAGCA
# With your own files, for example:
#   Read "reads.fasta"  then  N50 of the sequences / Count k-mers of length 4 / Find the motif "GAATTC" / Longest ORF of each sequence
#   Read "reads.fastq"  then  Mean quality of each read / Remove reads with a mean quality below 20
#   Read "calls.vcf"    then  Keep only the PASS variants / Transition/transversion ratio / Count the genotypes per sample
#   Read "genes.gff3"   then  Count the features by type / Keep only the gene features / Save the features as a BED file "genes.bed"
#   Read "peaks.bed"    then  Merge the overlapping intervals / Total length of the intervals
` },
  { name: "rnaseq.steps", label: "RNA-seq in English", text: () => `# RNA-seq differential expression in plain English. Try "Do it in R" at the end.
# Needs counts.csv (genes as rows, samples as columns), design.csv (samples as rows, a condition column)
# and a gene set file such as pathways.gmt (from MSigDB, Reactome or your own lists).
Differential expression of "counts.csv" with groups from "design.csv" column condition
Read "de_results.csv"
Volcano plot of log2FoldChange and padj
MA plot of log2FoldChange and baseMean
Keep the significant genes with padj below 0.05 and log2FoldChange above 1
Save the result to "significant_genes.csv"
Enrichment of gene in "pathways.gmt"
` },
  { name: "lab.steps", label: "Lab calculations", text: () => `# Everyday lab calculations in plain English. Try "Do it in C++" or "Do it in PowerShell" at the end.
how much of a 10 stock to make 50 of 1
molarity of 5 g in 250 ml with molar mass 58.44
grams needed for 100 ml of 0.5 M with molar mass 58.44
pH of a buffer with pKa 4.76, acid 0.1 and base 0.2
copies in 10 ng of a 3000 bp plasmid
DNA concentration from A260 of 0.5 with a dilution of 10
cells per ml from 120 cells counted in 4 squares with a dilution of 2
rcf at 3000 rpm with a radius of 10 cm
insert mass for 50 ng of a 3000 bp vector and a 1000 bp insert at 3:1
Hardy-Weinberg test with 360 AA, 480 Aa and 160 aa
# With a table of measurements, for example:
#   Read "qpcr.csv"  then  Delta delta Ct of target_ct normalized to gapdh_ct by group with control as the control
#   Read "dose.csv"  then  Dose-response curve of response by dose
` },
  { name: "broken.py", label: "Python with mistakes", text: () => `# BioPad finds these mistakes and offers fixes (Problems panel, or click the lightbulb)
import math

def gc_content(seq)
    gc = seq.count("G") + seq.count("C")
    return gc / len(seq)

class Read:
    def length():
        return len(self.seq)

def main():
    seqs = ["ATGCGC", "TTAA"]
    for s in seqs:
        if gc_content(s) = 0.5:
            pritn("balanced", s)
        else if s == "":
            print "empty"
      total = 0
    seqs.appned("GGG")
    return true

if __name__ == "__main__":
    main(
` },
  { name: "Main.java", label: "Java with mistakes", text: () => `public class Hello {
    public static void main(String[] args) {
        string name = "BioPad";
        int count = 3
        for (int i = 0; i < count; i++) {
            System.out.prinln("Hello " + name);
        }
        if (name == "BioPad") {
            System.out.println("same object?");
        }
    }
}
` },
  { name: "reads.cpp", label: "C++ with mistakes", text: () => `#include <vector>

class Counter {
public:
    int n = 0;
    void add() { n++; }
}

int main() {
    vector<int> lengths = {150, 151, 149};
    Counter c;
    for (int x : lengths) {
        c.add()
    }
    cout << "reads: " << c.n << endl;
    if (c.n = 3) cout << "ok" << endl;
    return 0;
}
` },
  { name: "app.js", label: "JavaScript with mistakes", text: () => `function mean(xs) {
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}
const data = [1, 2, 3;
if (mean(data) == "2") consle.log("two");
` },
  { name: "genes.fasta", label: "FASTA (DNA)", text: () => { const r = rnd(7); return Array.from({ length: 24 }, (_, i) => `>gene_${i + 1} sample=${["liver", "brain", "kidney"][i % 3]} len=${0}\n${wrap(dna(r, 200 + Math.floor(r() * 2400), 0.35 + r() * 0.3))}`).join("\n").replace(/len=0\n([ACGT\n]+)/g, (_, s) => `len=${s.replace(/\n/g, "").length}\n${s}`) + "\n"; } },
  { name: "proteins.faa", label: "FASTA (protein)", text: () => { const r = rnd(3); const aa = "ACDEFGHIKLMNPQRSTVWY"; return Array.from({ length: 10 }, (_, i) => `>sp|P${10000 + i}|PROT${i}_HUMAN Example protein ${i}\n${wrap("M" + Array.from({ length: 120 + Math.floor(r() * 500) }, () => aa[Math.floor(r() * 20)]).join(""), 60)}`).join("\n") + "\n"; } },
  { name: "run1.fastq", label: "FASTQ reads", text: () => { const r = rnd(11); let o = ""; for (let i = 0; i < 3000; i++) { const L = 140 + Math.floor(r() * 11); const s = dna(r, L, 0.46); let q = ""; for (let p = 0; p < L; p++) { const base = 38 - (p / L) * 14 - (r() < 0.06 ? 18 : 0) + (r() - 0.5) * 6; q += String.fromCharCode(33 + Math.max(2, Math.min(41, Math.round(base)))); } o += `@read_${i + 1} 1:N:0:ACGT\n${s}\n+\n${q}\n`; } return o; } },
  { name: "calls.vcf", label: "VCF variants", text: () => { const r = rnd(5); const chr = [["chr1", 248956422], ["chr2", 242193529], ["chr3", 198295559], ["chr7", 159345973], ["chr17", 83257441], ["chrX", 156040895]] as const; let o = "##fileformat=VCFv4.2\n##source=BioPadExample\n" + chr.map(([c, l]) => `##contig=<ID=${c},length=${l}>`).join("\n") + '\n##INFO=<ID=DP,Number=1,Type=Integer,Description="Depth">\n##FORMAT=<ID=GT,Number=1,Type=String,Description="Genotype">\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tNA12878\tNA12891\tNA12892\n'; const B = "ACGT"; const rows: string[] = []; for (const [c, l] of chr) { const n = 60 + Math.floor(r() * 120); const ps = Array.from({ length: n }, () => Math.floor(Math.pow(r(), 0.8) * l)).sort((a, b) => a - b); for (const p of ps) { const ref = B[Math.floor(r() * 4)]; const t = r(); const alt = t < 0.8 ? ({ A: "G", G: "A", C: "T", T: "C" } as any)[ref] === undefined ? "T" : r() < 0.68 ? ({ A: "G", G: "A", C: "T", T: "C" } as any)[ref] : B.replace(ref, "")[Math.floor(r() * 3)] : t < 0.9 ? ref + dna(r, 1 + Math.floor(r() * 4)) : ""; const refS = alt === "" ? ref + dna(r, 2) : ref; const altS = alt === "" ? ref : alt; const gts = Array.from({ length: 3 }, () => { const x = r(); return x < 0.35 ? "0/0" : x < 0.8 ? "0/1" : "1/1"; }); rows.push(`${c}\t${p + 1}\t${r() < 0.4 ? "rs" + Math.floor(r() * 9e7) : "."}\t${refS}\t${altS}\t${(20 + r() * 900).toFixed(1)}\t${r() < 0.85 ? "PASS" : "LowQual"}\tDP=${10 + Math.floor(r() * 90)}\tGT\t${gts.join("\t")}`); } } return o + rows.join("\n") + "\n"; } },
  { name: "annotation.gff3", label: "GFF3 genes", text: () => { const r = rnd(9); let o = "##gff-version 3\n"; let pos = 1000; for (let g = 1; g <= 28; g++) { const st = pos + Math.floor(r() * 4000); const ex = 2 + Math.floor(r() * 5); let p = st; const parts: string[] = []; const strand = r() < 0.5 ? "+" : "-"; for (let e = 0; e < ex; e++) { const a = p, b = p + 80 + Math.floor(r() * 400); parts.push(`chr1\tBioPad\texon\t${a}\t${b}\t.\t${strand}\t.\tParent=tx${g}`); parts.push(`chr1\tBioPad\tCDS\t${a + 20}\t${b - 10}\t.\t${strand}\t0\tParent=tx${g}`); p = b + 200 + Math.floor(r() * 900); } o += `chr1\tBioPad\tgene\t${st}\t${p}\t.\t${strand}\t.\tID=gene${g};Name=GENE${g}\nchr1\tBioPad\tmRNA\t${st}\t${p}\t.\t${strand}\t.\tID=tx${g};Parent=gene${g}\n` + parts.join("\n") + "\n"; pos = p + Math.floor(r() * 3000); } return o; } },
  { name: "peaks.bed", label: "BED peaks", text: () => { const r = rnd(4); let o = "track name=peaks description=\"example peaks\"\n"; for (const c of ["chr1", "chr2", "chr5"]) { let p = 10000; for (let i = 0; i < 120; i++) { p += Math.floor(r() * 30000); const l = 150 + Math.floor(r() * 1500); o += `${c}\t${p}\t${p + l}\tpeak_${c}_${i}\t${Math.floor(r() * 1000)}\t${r() < 0.5 ? "+" : "-"}\n`; } } return o; } },
  { name: "aligned.sam", label: "SAM alignments", text: () => { const r = rnd(2); const ref = dna(r, 6000); let o = "@HD\tVN:1.6\tSO:coordinate\n@SQ\tSN:contig1\tLN:6000\n@PG\tID:bwa\tPN:bwa\n"; const rows: [number, string][] = []; for (let i = 0; i < 900; i++) { const pos = 1 + Math.floor(Math.pow(r(), 0.9) * 5800); const L = 100; let seq = ref.slice(pos - 1, pos - 1 + L); let cig = `${L}M`; const x = r(); if (x < 0.08) { cig = `40M2I58M`; seq = seq.slice(0, 40) + "AC" + seq.slice(40, 98); } else if (x < 0.14) { cig = `50M3D50M`; } else if (x < 0.22) { cig = `10S90M`; } const flag = (r() < 0.5 ? 16 : 0) | (r() < 0.03 ? 1024 : 0) | 1 | 2 | (i % 2 ? 128 : 64); const q = Array.from({ length: seq.length }, () => String.fromCharCode(33 + 25 + Math.floor(r() * 15))).join(""); rows.push([pos, `r${i}\t${flag}\tcontig1\t${pos}\t${r() < 0.1 ? Math.floor(r() * 10) : 60}\t${cig}\t=\t${pos + 200}\t300\t${seq}\t${q}\tNM:i:${Math.floor(r() * 3)}\tAS:i:${90 + Math.floor(r() * 10)}`]); } rows.sort((a, b) => a[0] - b[0]); for (let i = 0; i < 40; i++) rows.push([1e9, `u${i}\t4\t*\t0\t0\t*\t*\t0\t0\t${dna(r, 100)}\t${"I".repeat(100)}`]); return o + rows.map((x) => x[1]).join("\n") + "\n"; } },
  { name: "family.aln.fasta", label: "Multiple alignment", text: () => { const r = rnd(8); const aa = "ACDEFGHIKLMNPQRSTVWY"; const base = Array.from({ length: 140 }, () => aa[Math.floor(r() * 20)]); return Array.from({ length: 14 }, (_, i) => `>species_${i + 1}\n` + wrap(base.map((c, j) => (j > 60 && j < 70 && r() < 0.6 ? "-" : r() < 0.12 + (j % 37 < 6 ? 0.4 : 0) ? aa[Math.floor(r() * 20)] : c)).join(""), 60)).join("\n") + "\n"; } },
  { name: "samples.csv", label: "CSV table", text: () => { const r = rnd(6); let o = "sample,tissue,reads,gc,mapped_pct,batch\n"; for (let i = 1; i <= 400; i++) o += `S${String(i).padStart(3, "0")},${["liver", "brain", "kidney", "heart"][Math.floor(r() * 4)]},${Math.floor(2e6 + r() * 4e7)},${(0.38 + r() * 0.12).toFixed(3)},${(80 + r() * 19).toFixed(1)},B${1 + Math.floor(r() * 5)}\n`; return o; } },
  { name: "tree.nwk", label: "Newick tree", text: () => "((((Human:0.006,Chimp:0.007):0.002,Gorilla:0.009):0.008,Orangutan:0.018):0.011,(Macaque:0.03,Baboon:0.028):0.012,((Mouse:0.08,Rat:0.085):0.06,Rabbit:0.11):0.02);\n" },
];
