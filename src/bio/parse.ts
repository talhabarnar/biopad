// Parsers + summary statistics for the visual panel. All work on plain text with hard limits so huge files stay responsive.
export interface FastaRec { id: string; desc: string; line: number; len: number; gc: number; n: number; seq?: string; counts: Record<string, number> }
export function parseFasta(text: string, keepSeq = 2_000_000, maxRecs = 200_000) {
  const recs: FastaRec[] = []; let cur: FastaRec | null = null; let kept = 0;
  let lineNo = 0, i = 0; const n = text.length; let parts: string[] = [];
  const close = () => { if (cur) { if (parts.length) { cur.seq = parts.join(""); kept += cur.seq.length; } parts = []; } };
  while (i < n && recs.length <= maxRecs) {
    let e = text.indexOf("\n", i); if (e < 0) e = n;
    let line = text.slice(i, e); if (line.endsWith("\r")) line = line.slice(0, -1);
    if (line[0] === ">") {
      close(); const sp = line.search(/\s/);
      cur = { id: line.slice(1, sp < 0 ? undefined : sp), desc: sp < 0 ? "" : line.slice(sp + 1), line: lineNo, len: 0, gc: 0, n: 0, counts: {} };
      recs.push(cur);
    } else if (cur && line) {
      const s = line.trim(); cur.len += s.length;
      for (let k = 0; k < s.length; k++) { const c = s[k].toUpperCase(); cur.counts[c] = (cur.counts[c] || 0) + 1; if (c === "G" || c === "C") cur.gc++; else if (c === "N") cur.n++; }
      if (kept < keepSeq) parts.push(s);
    }
    i = e + 1; lineNo++;
  }
  close();
  return recs;
}
export function n50(lens: number[]) { const s = [...lens].sort((a, b) => b - a); const tot = s.reduce((a, b) => a + b, 0); let acc = 0; for (const l of s) { acc += l; if (acc * 2 >= tot) return l; } return 0; }

export interface FastqStats { reads: number; bases: number; meanLen: number; meanQ: number; q30: number; gc: number; maxLen: number;
  perPos: { p10: number; q1: number; med: number; q3: number; p90: number; mean: number }[]; comp: { A: number; C: number; G: number; T: number; N: number }[];
  lenHist: number[]; qHist: number[]; sample: number; minLen: number }
export function parseFastq(text: string, maxReads = 50_000): FastqStats {
  const lines = text.split("\n", maxReads * 4 + 4);
  const qCounts: Uint32Array[] = []; const comp: { A: number; C: number; G: number; T: number; N: number }[] = [];
  const lens: number[] = []; const qHist = new Array(45).fill(0); let reads = 0, bases = 0, qSum = 0, q30 = 0, gc = 0, maxLen = 0;
  for (let i = 0; i + 3 < lines.length; i += 4) {
    if (!lines[i].startsWith("@")) { // resync
      let k = i + 1; while (k < lines.length && !lines[k].startsWith("@")) k++; i = k - 4; continue;
    }
    const seq = lines[i + 1].trim(), q = lines[i + 3].trim();
    reads++; bases += seq.length; lens.push(seq.length); if (seq.length > maxLen) maxLen = seq.length;
    let rq = 0;
    for (let p = 0; p < q.length; p++) {
      const v = Math.max(0, Math.min(44, q.charCodeAt(p) - 33)); qSum += v; rq += v; if (v >= 30) q30++;
      (qCounts[p] ||= new Uint32Array(45))[v]++;
      const c = seq[p]; const cc = (comp[p] ||= { A: 0, C: 0, G: 0, T: 0, N: 0 });
      if (c === "A" || c === "C" || c === "G" || c === "T") cc[c]++; else cc.N++;
      if (c === "G" || c === "C") gc++;
    }
    qHist[Math.round(rq / Math.max(1, q.length))]++;
  }
  const perPos = qCounts.map((h) => {
    const tot = h.reduce((a, b) => a + b, 0); const qtl = (f: number) => { let acc = 0; for (let v = 0; v < 45; v++) { acc += h[v]; if (acc >= tot * f) return v; } return 44; };
    let s = 0; for (let v = 0; v < 45; v++) s += v * h[v];
    return { p10: qtl(0.1), q1: qtl(0.25), med: qtl(0.5), q3: qtl(0.75), p90: qtl(0.9), mean: s / Math.max(1, tot) };
  });
  const bins = 40; const lenHist = new Array(bins).fill(0); let mn = maxLen; for (const l of lens) if (l < mn) mn = l; const span = Math.max(1, maxLen - mn);
  for (const l of lens) lenHist[Math.min(bins - 1, Math.floor(((l - mn) / span) * bins))]++;
  return { reads, bases, meanLen: bases / Math.max(1, reads), meanQ: qSum / Math.max(1, bases), q30: q30 / Math.max(1, bases), gc: gc / Math.max(1, bases), maxLen, perPos, comp, lenHist, qHist, sample: reads, minLen: mn };
}

export interface SamRead { qname: string; flag: number; rname: string; pos: number; mapq: number; cigar: string; end: number; line: number; seqLen: number }
export function parseSam(text: string, maxReads = 200_000) {
  const reads: SamRead[] = []; const refs: { name: string; len: number }[] = [];
  let i = 0, ln = 0; const n = text.length;
  while (i < n && reads.length < maxReads) {
    let e = text.indexOf("\n", i); if (e < 0) e = n; const line = text.slice(i, e).replace(/\r$/, "");
    if (line[0] === "@") { if (line.startsWith("@SQ")) { const sn = /SN:(\S+)/.exec(line), l = /LN:(\d+)/.exec(line); if (sn) refs.push({ name: sn[1], len: l ? +l[1] : 0 }); } }
    else if (line) {
      const f = line.split("\t", 11);
      if (f.length >= 10) { const pos = +f[3]; reads.push({ qname: f[0], flag: +f[1], rname: f[2], pos, mapq: +f[4], cigar: f[5], end: pos + refLen(f[5]) - 1, line: ln, seqLen: f[9] === "*" ? 0 : f[9].length }); }
    }
    i = e + 1; ln++;
  }
  return { reads, refs };
}
export function refLen(cigar: string) { let s = 0; const re = /(\d+)([MDN=X])/g; let m; while ((m = re.exec(cigar))) s += +m[1]; return Math.max(1, s); }

export interface Variant { chrom: string; pos: number; id: string; ref: string; alt: string; qual: number; filter: string; line: number; type: string; gts: string[] }
export function parseVcf(text: string, maxVar = 300_000) {
  const vars: Variant[] = []; let samples: string[] = []; const contigs: Record<string, number> = {};
  let i = 0, ln = 0; const n = text.length;
  while (i < n && vars.length < maxVar) {
    let e = text.indexOf("\n", i); if (e < 0) e = n; const line = text.slice(i, e).replace(/\r$/, "");
    if (line.startsWith("##contig")) { const id = /ID=([^,>]+)/.exec(line), l = /length=(\d+)/.exec(line); if (id) contigs[id[1]] = l ? +l[1] : 0; }
    else if (line.startsWith("#CHROM")) samples = line.split("\t").slice(9);
    else if (line && line[0] !== "#") {
      const f = line.split("\t");
      const ref = f[3] || "", alt = f[4] || "";
      const alts = alt.split(",");
      const type = alts.some((a) => a.startsWith("<")) ? "SV" : alts.every((a) => a.length === 1 && ref.length === 1) ? "SNV" : alts.every((a) => a.length === ref.length) ? "MNV" : alts.every((a) => a.length > ref.length) ? "INS" : alts.every((a) => a.length < ref.length) ? "DEL" : "COMPLEX";
      vars.push({ chrom: f[0], pos: +f[1], id: f[2], ref, alt, qual: f[5] === "." ? NaN : +f[5], filter: f[6], line: ln, type, gts: f.slice(9).map((s) => s.split(":")[0]) });
    }
    i = e + 1; ln++;
  }
  return { vars, samples, contigs };
}
const TS = new Set(["AG", "GA", "CT", "TC"]);
export function titv(vars: Variant[]) { let ti = 0, tv = 0; for (const v of vars) if (v.type === "SNV") { if (TS.has(v.ref + v.alt[0])) ti++; else tv++; } return tv ? ti / tv : 0; }

export interface Feature { chrom: string; start: number; end: number; name: string; type: string; strand: string; score: number; line: number; parent?: string }
export function parseFeatures(text: string, fmt: "bed" | "gff", max = 300_000) {
  const out: Feature[] = []; let i = 0, ln = 0; const n = text.length;
  while (i < n && out.length < max) {
    let e = text.indexOf("\n", i); if (e < 0) e = n; const line = text.slice(i, e).replace(/\r$/, "");
    if (line && line[0] !== "#" && !line.startsWith("track") && !line.startsWith("browser")) {
      const f = line.split("\t");
      if (fmt === "bed" && f.length >= 3) out.push({ chrom: f[0], start: +f[1], end: +f[2], name: f[3] || "", type: "feature", strand: f[5] || ".", score: f[4] && f[4] !== "." ? +f[4] : NaN, line: ln });
      else if (fmt === "gff" && f.length >= 8) {
        const attr = f[8] || ""; const nm = /(?:Name|gene_name|gene_id|ID)[= ]"?([^";]+)/.exec(attr); const par = /Parent=([^;]+)|transcript_id "([^"]+)"/.exec(attr);
        out.push({ chrom: f[0], start: +f[3] - 1, end: +f[4], name: nm ? nm[1] : "", type: f[2], strand: f[6], score: f[5] === "." ? NaN : +f[5], line: ln, parent: par ? par[1] || par[2] : undefined });
      }
    }
    i = e + 1; ln++;
  }
  return out;
}

export function parseTable(text: string, sep: string, maxRows = 5000) {
  const rows: string[][] = []; let i = 0; const n = text.length;
  while (i < n && rows.length <= maxRows) {
    let e = text.indexOf("\n", i); if (e < 0) e = n; const line = text.slice(i, e).replace(/\r$/, "");
    if (line) rows.push(sep === "," ? splitCsv(line) : line.split(sep));
    i = e + 1;
  }
  return rows;
}
function splitCsv(line: string) { const out: string[] = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ",") { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; }

export function parseAlignment(text: string): { names: string[]; seqs: string[]; lines: number[] } {
  const t = text.trimStart();
  if (t.startsWith(">")) { const r = parseFasta(text, 50_000_000, 5000); return { names: r.map((x) => x.id), seqs: r.map((x) => x.seq || ""), lines: r.map((x) => x.line) }; }
  // CLUSTAL / Stockholm / PHYLIP-interleaved: "name  SEQ"
  const map = new Map<string, string[]>(); const first = new Map<string, number>();
  text.split("\n").forEach((l, ln) => {
    if (!l.trim() || /^(CLUSTAL|MUSCLE|#|\/\/|\s)/.test(l)) return;
    const m = /^(\S+)\s+([A-Za-z*.\-]+)\s*\d*\s*$/.exec(l.replace(/\r$/, "")); if (!m) return;
    if (!map.has(m[1])) { map.set(m[1], []); first.set(m[1], ln); }
    map.get(m[1])!.push(m[2]);
  });
  const names = [...map.keys()];
  return { names, seqs: names.map((n) => map.get(n)!.join("")), lines: names.map((n) => first.get(n)!) };
}

export interface TreeNode { name: string; len: number; kids: TreeNode[] }
export function parseNewick(s: string): TreeNode | null {
  let i = 0; s = s.trim();
  const node = (): TreeNode => {
    const n: TreeNode = { name: "", len: 0, kids: [] };
    if (s[i] === "(") { i++; n.kids.push(node()); while (s[i] === ",") { i++; n.kids.push(node()); } if (s[i] === ")") i++; }
    let name = ""; while (i < s.length && !",():;".includes(s[i])) name += s[i++]; n.name = name.trim().replace(/^'|'$/g, "");
    if (s[i] === ":") { i++; let num = ""; while (i < s.length && /[\d.eE+-]/.test(s[i])) num += s[i++]; n.len = +num || 0; }
    return n;
  };
  try { return node(); } catch { return null; }
}
