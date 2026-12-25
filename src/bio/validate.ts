// Format checks for bioinformatics files, with fixes where the right answer is clear.
import type { Diag } from "../diag/types";
import type { BioFormat } from "../languages";

const MAX_LINES = 300_000, MAX_DIAGS = 300;
const IUPAC = /^[ACGTUNRYSWKMBDHVacgtunryswkmbdhv.*-]*$/;
const AAS = /^[A-Za-z*.-]*$/;

export function validateBio(fmt: BioFormat, text: string): Diag[] {
  const ds: Diag[] = [];
  const push = (d: Diag) => { if (ds.length < MAX_DIAGS) ds.push(d); };
  let pos = 0, ln = 0;
  const lines: { s: number; t: string }[] = [];
  while (pos <= text.length && ln < MAX_LINES) { let e = text.indexOf("\n", pos); if (e < 0) e = text.length; let t = text.slice(pos, e); if (t.endsWith("\r")) t = t.slice(0, -1); lines.push({ s: pos, t }); pos = e + 1; ln++; if (e === text.length) break; }
  const tabsFix = (l: { s: number; t: string }, n: number): Diag => ({ from: l.s, to: l.s + l.t.length, severity: "error", source: fmt, message: `Columns are separated by spaces, not tabs`, why: `${fmt.toUpperCase()} columns must be tab-separated.`,
    fixes: [{ label: "Convert spaces to tabs", changes: [{ from: l.s, to: l.s + l.t.length, insert: l.t.trim().split(/\s+/).slice(0, n).join("\t") + (l.t.trim().split(/\s+/).length > n ? "\t" + l.t.trim().split(/\s+/).slice(n).join(" ") : "") }] }] });
  switch (fmt) {
    case "fasta": {
      let seen = new Map<string, number>(); let inRec = false, recLen = 0, recLine = -1; let protein: boolean | null = null;
      const endRec = () => { if (recLine >= 0 && recLen === 0) { const l = lines[recLine]; push({ from: l.s, to: l.s + l.t.length, severity: "warning", source: "fasta", message: "Record has no sequence", fixes: [] }); } };
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i]; if (!l.t) continue;
        if (l.t[0] === ">") {
          endRec(); inRec = true; recLen = 0; recLine = i;
          const id = l.t.slice(1).split(/\s/)[0];
          if (!id) push({ from: l.s, to: l.s + l.t.length, severity: "error", source: "fasta", message: "Header has no sequence ID", fixes: [{ label: "Add an ID", changes: [{ from: l.s + 1, to: l.s + 1, insert: `seq_${i + 1}` }] }] });
          else if (seen.has(id)) push({ from: l.s + 1, to: l.s + 1 + id.length, severity: "warning", source: "fasta", message: `Duplicate ID '${id}' (first on line ${seen.get(id)! + 1})`, why: "Many tools need unique IDs.", fixes: [{ label: `Rename to '${id}_${i + 1}'`, changes: [{ from: l.s + 1 + id.length, to: l.s + 1 + id.length, insert: `_${i + 1}` }] }] });
          else seen.set(id, i);
          continue;
        }
        if (!inRec) { push({ from: l.s, to: l.s + l.t.length, severity: "error", source: "fasta", message: "Sequence before the first '>' header", fixes: [{ label: "Add a header above", changes: [{ from: l.s, to: l.s, insert: ">sequence_1\n" }] }] }); inRec = true; recLine = -1; }
        const s = l.t.replace(/\s+$/, ""); recLen += s.length;
        if (protein === null && s.length >= 20) protein = !/^[ACGTUN-]+$/i.test(s.slice(0, 200)) && /[EFILPQ]/i.test(s);
        if (protein ? !AAS.test(s) : !IUPAC.test(s)) {
          const bad = protein ? /[^A-Za-z*.-]/ : /[^ACGTUNRYSWKMBDHVacgtunryswkmbdhv.*-]/; const k = s.search(bad);
          push({ from: l.s + k, to: l.s + k + 1, severity: "error", source: "fasta", message: `Invalid ${protein ? "residue" : "base"} '${s[k]}'`, fixes: [{ label: "Remove invalid characters on this line", changes: [{ from: l.s, to: l.s + s.length, insert: s.replace(new RegExp(bad.source, "g"), "") }] }, ...(!protein ? [{ label: "Replace them with N", changes: [{ from: l.s, to: l.s + s.length, insert: s.replace(new RegExp(bad.source, "g"), "N") }] }] : [])] });
        }
      }
      endRec(); break;
    }
    case "fastq": {
      let i = 0;
      while (i < lines.length && ds.length < MAX_DIAGS) {
        const h = lines[i]; if (!h.t) { i++; continue; }
        if (h.t[0] !== "@") {
          push({ from: h.s, to: h.s + h.t.length, severity: "error", source: "fastq", message: "Record must start with '@'", fixes: [{ label: "Add '@'", changes: [{ from: h.s, to: h.s, insert: "@" }] }] });
          if (!(lines[i + 2] && lines[i + 2].t[0] === "+")) { i++; while (i < lines.length && !(lines[i].t[0] === "@" && lines[i + 2] && lines[i + 2].t[0] === "+")) i++; continue; }
        }
        const sq = lines[i + 1], pl = lines[i + 2], ql = lines[i + 3];
        if (!sq || !pl || !ql) { push({ from: h.s, to: h.s + h.t.length, severity: "error", source: "fastq", message: "Incomplete record (needs 4 lines)", fixes: [] }); break; }
        if (pl.t[0] !== "+") push({ from: pl.s, to: pl.s + Math.max(1, pl.t.length), severity: "error", source: "fastq", message: "Third line of a record must start with '+'", fixes: [{ label: "Insert '+' line", changes: [{ from: pl.s, to: pl.s, insert: "+\n" }] }] });
        if (!/^[ACGTNacgtn.]*$/.test(sq.t)) { const k = sq.t.search(/[^ACGTNacgtn.]/); push({ from: sq.s + k, to: sq.s + k + 1, severity: "error", source: "fastq", message: `Invalid base '${sq.t[k]}'`, fixes: [{ label: "Replace invalid bases with N", changes: [{ from: sq.s, to: sq.s + sq.t.length, insert: sq.t.replace(/[^ACGTNacgtn.]/g, "N") }] }] }); }
        if (ql.t.length !== sq.t.length) {
          const fixes = ql.t.length > sq.t.length ? [{ label: `Trim quality to ${sq.t.length}`, changes: [{ from: ql.s + sq.t.length, to: ql.s + ql.t.length, insert: "" }] }]
            : [{ label: `Pad quality with '#' to ${sq.t.length}`, changes: [{ from: ql.s + ql.t.length, to: ql.s + ql.t.length, insert: "#".repeat(sq.t.length - ql.t.length) }] }, { label: `Trim sequence to ${ql.t.length}`, changes: [{ from: sq.s + ql.t.length, to: sq.s + sq.t.length, insert: "" }] }];
          push({ from: ql.s, to: ql.s + Math.max(1, ql.t.length), severity: "error", source: "fastq", message: `Quality length ${ql.t.length} ≠ sequence length ${sq.t.length}`, fixes });
        }
        const badQ = ql.t.search(/[^!-~]/); if (badQ >= 0) push({ from: ql.s + badQ, to: ql.s + badQ + 1, severity: "error", source: "fastq", message: "Quality character outside '!'..'~'", fixes: [] });
        i += 4;
      }
      break;
    }
    case "sam": {
      let inHeader = true;
      for (const l of lines) {
        if (!l.t) continue;
        if (l.t[0] === "@") { if (!inHeader) push({ from: l.s, to: l.s + 3, severity: "warning", source: "sam", message: "Header line after alignments", fixes: [] }); if (!/^@(HD|SQ|RG|PG|CO)(\t|$)/.test(l.t)) push({ from: l.s, to: l.s + Math.min(3, l.t.length), severity: "error", source: "sam", message: "Unknown header record type", why: "Header lines start with @HD, @SQ, @RG, @PG or @CO.", fixes: [] }); continue; }
        inHeader = false;
        const f = l.t.split("\t");
        if (f.length < 11) { push(f.length === 1 && /\s{1,}/.test(l.t) ? tabsFix(l, 11) : { from: l.s, to: l.s + l.t.length, severity: "error", source: "sam", message: `Alignment has ${f.length} fields (needs 11)`, fixes: [] }); continue; }
        const off = (k: number) => l.s + f.slice(0, k).reduce((a, x) => a + x.length + 1, 0);
        for (const [k, nm] of [[1, "FLAG"], [3, "POS"], [4, "MAPQ"], [7, "PNEXT"]] as [number, string][]) if (!/^-?\d+$/.test(f[k])) push({ from: off(k), to: off(k) + f[k].length, severity: "error", source: "sam", message: `${nm} must be an integer`, fixes: [] });
        const cig = f[5], seq = f[9], q = f[10];
        if (cig !== "*" && !/^(\d+[MIDNSHP=X])+$/.test(cig)) push({ from: off(5), to: off(5) + cig.length, severity: "error", source: "sam", message: "Malformed CIGAR", fixes: [] });
        else if (cig !== "*" && seq !== "*") {
          let qlen = 0; for (const m of cig.matchAll(/(\d+)([MIS=X])/g)) qlen += +m[1];
          if (qlen !== seq.length) push({ from: off(5), to: off(5) + cig.length, severity: "error", source: "sam", message: `CIGAR covers ${qlen} bases but SEQ has ${seq.length}`, why: "M, I, S, = and X operations must add up to the read length.", fixes: [] });
        }
        if (seq !== "*" && q !== "*" && q.length !== seq.length) push({ from: off(10), to: off(10) + q.length, severity: "error", source: "sam", message: `QUAL length ${q.length} ≠ SEQ length ${seq.length}`, fixes: [] });
        if ((+f[1] & 4) === 0 && f[2] === "*") push({ from: off(1), to: off(1) + f[1].length, severity: "warning", source: "sam", message: "Mapped flag but RNAME is '*'", fixes: [] });
      }
      break;
    }
    case "vcf": {
      if (lines[0] && !lines[0].t.startsWith("##fileformat=VCF")) push({ from: 0, to: Math.max(1, lines[0].t.length), severity: "error", source: "vcf", message: "First line must be ##fileformat=VCFv4.x", fixes: [{ label: "Insert ##fileformat=VCFv4.2", changes: [{ from: 0, to: 0, insert: "##fileformat=VCFv4.2\n" }] }] });
      let header: string[] | null = null; const last = new Map<string, number>(); const done = new Set<string>(); let prevChrom = "";
      for (const l of lines) {
        if (!l.t || l.t.startsWith("##")) continue;
        if (l.t[0] === "#") { header = l.t.split("\t"); if (header.length < 8) push(header.length === 1 ? tabsFix(l, 99) : { from: l.s, to: l.s + l.t.length, severity: "error", source: "vcf", message: "#CHROM header needs at least 8 columns", fixes: [] }); continue; }
        if (!header) { push({ from: l.s, to: l.s + l.t.length, severity: "error", source: "vcf", message: "Data line before the #CHROM header", fixes: [{ label: "Insert #CHROM header", changes: [{ from: l.s, to: l.s, insert: "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n" }] }] }); header = ["#CHROM"]; }
        const f = l.t.split("\t");
        if (f.length < 8) { push(f.length < 3 && /\s/.test(l.t) ? tabsFix(l, 99) : { from: l.s, to: l.s + l.t.length, severity: "error", source: "vcf", message: `Variant line has ${f.length} columns (needs 8+)`, fixes: [] }); continue; }
        const off = (k: number) => l.s + f.slice(0, k).reduce((a, x) => a + x.length + 1, 0);
        if (!/^\d+$/.test(f[1])) { push({ from: off(1), to: off(1) + f[1].length, severity: "error", source: "vcf", message: "POS must be a positive integer", fixes: [] }); continue; }
        if (!/^[ACGTNacgtn]+$/.test(f[3])) push({ from: off(3), to: off(3) + f[3].length, severity: "error", source: "vcf", message: "REF must contain only A, C, G, T or N", fixes: /^[a-z]+$/.test(f[3]) ? [] : [] });
        if (!/^([ACGTNacgtn]+|\*|\.|<[^>]+>|[ACGTN]*[[\]].*)(,([ACGTNacgtn]+|\*|<[^>]+>))*$/.test(f[4])) push({ from: off(4), to: off(4) + f[4].length, severity: "error", source: "vcf", message: "ALT is not a valid allele list", fixes: [] });
        const p = +f[1];
        if (f[0] !== prevChrom) { if (done.has(f[0])) push({ from: off(0), to: off(0) + f[0].length, severity: "warning", source: "vcf", message: `Chromosome ${f[0]} appears again after other chromosomes`, why: "Indexing (tabix/bcftools) needs a sorted file.", fixes: [] }); if (prevChrom) done.add(prevChrom); prevChrom = f[0]; }
        else if (p < (last.get(f[0]) || 0)) push({ from: off(1), to: off(1) + f[1].length, severity: "warning", source: "vcf", message: `Not sorted: ${p} comes after ${last.get(f[0])}`, why: "Indexing (tabix/bcftools) needs a sorted file.", fixes: [] });
        last.set(f[0], p);
        if (header.length > 9 && f.length !== header.length) push({ from: l.s, to: l.s + l.t.length, severity: "error", source: "vcf", message: `${f.length - 9} sample columns, header has ${header.length - 9}`, fixes: [] });
      }
      if (!header) push({ from: 0, to: Math.min(1, text.length), severity: "error", source: "vcf", message: "Missing #CHROM header line", fixes: [] });
      break;
    }
    case "bed": case "gff": {
      const need = fmt === "bed" ? 3 : 9;
      for (const l of lines) {
        if (!l.t || l.t[0] === "#" || l.t.startsWith("track") || l.t.startsWith("browser")) continue;
        const f = l.t.split("\t");
        if (f.length < need) { push(/ {1,}/.test(l.t) && l.t.trim().split(/\s+/).length >= need ? tabsFix(l, fmt === "gff" ? 8 : 99) : { from: l.s, to: l.s + l.t.length, severity: "error", source: fmt, message: `Line has ${f.length} columns (needs ${need})`, fixes: [] }); continue; }
        const off = (k: number) => l.s + f.slice(0, k).reduce((a, x) => a + x.length + 1, 0);
        const [si, ei] = fmt === "bed" ? [1, 2] : [3, 4];
        if (!/^\d+$/.test(f[si]) || !/^\d+$/.test(f[ei])) { push({ from: off(si), to: off(ei) + f[ei].length, severity: "error", source: fmt, message: "Start and end must be non-negative integers", fixes: [] }); continue; }
        if (+f[si] > +f[ei]) push({ from: off(si), to: off(ei) + f[ei].length, severity: "error", source: fmt, message: `Start (${f[si]}) is after end (${f[ei]})`, fixes: [{ label: "Swap start and end", changes: [{ from: off(si), to: off(ei) + f[ei].length, insert: `${f[ei]}\t${f[si]}` }] }] });
        if (fmt === "gff") {
          if (!/^[+\-.?]$/.test(f[6])) push({ from: off(6), to: off(6) + f[6].length, severity: "error", source: "gff", message: "Strand must be +, -, . or ?", fixes: [] });
          if (/^cds$/i.test(f[2]) && !/^[012]$/.test(f[7])) push({ from: off(7), to: off(7) + f[7].length, severity: "error", source: "gff", message: "CDS phase must be 0, 1 or 2", fixes: [{ label: "Set phase to 0", changes: [{ from: off(7), to: off(7) + f[7].length, insert: "0" }] }] });
          if (+f[3] === 0) push({ from: off(3), to: off(3) + 1, severity: "error", source: "gff", message: "GFF coordinates are 1-based (start cannot be 0)", why: "Did this come from a BED file? BED is 0-based.", fixes: [{ label: "Set start to 1", changes: [{ from: off(3), to: off(3) + 1, insert: "1" }] }] });
        } else if (f.length >= 6 && !/^[+\-.]$/.test(f[5])) push({ from: off(5), to: off(5) + f[5].length, severity: "warning", source: "bed", message: "Strand (column 6) should be +, - or .", fixes: [] });
      }
      break;
    }
    case "csv": case "tsv": {
      const sep = fmt === "csv" ? "," : "\t"; const count = (t: string) => { if (sep === "\t") return t.split("\t").length; let n = 1, q = false; for (const c of t) { if (c === '"') q = !q; else if (c === "," && !q) n++; } return n; };
      const first = lines.find((l) => l.t); if (!first) break; const n = count(first.t);
      for (const l of lines) if (l.t && count(l.t) !== n) push({ from: l.s, to: l.s + l.t.length, severity: "warning", source: fmt, message: `Row has ${count(l.t)} columns, header has ${n}`, fixes: [] });
      break;
    }
  }
  return ds;
}
