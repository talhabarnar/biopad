import type { BioFormat } from "../languages";
import { parseFasta, n50, parseFastq, parseSam, parseVcf, titv, parseFeatures, parseTable, parseAlignment, parseNewick, TreeNode, Feature } from "./parse";
import { canvas, el, section, cards, bars, histogram, legend, fmtN, pct, esc, css, NT_COL, axes } from "./charts";
import { isNucleotide, featClass } from "./highlight";

export type Goto = (line: number) => void;
const FONT = "10px 'Segoe UI', system-ui, sans-serif";

export function renderViz(root: HTMLElement, fmt: BioFormat, text: string, goto: Goto) {
  root.innerHTML = "";
  const t0 = performance.now();
  try {
    switch (fmt) {
      case "fasta": fastaView(root, text, goto); break;
      case "fastq": fastqView(root, text); break;
      case "sam": samView(root, text, goto); break;
      case "vcf": vcfView(root, text, goto); break;
      case "bed": case "gff": featureView(root, text, fmt, goto); break;
      case "csv": case "tsv": tableView(root, text, fmt === "csv" ? "," : "\t", goto); break;
      case "msa": msaView(root, text, goto); break;
      case "newick": treeView(root, text); break;
    }
  } catch (e: any) { root.appendChild(el("div", "viz-err", "Could not visualise this file: " + esc(String(e && e.message || e)))); }
  root.appendChild(el("div", "viz-foot", `rendered in ${Math.round(performance.now() - t0)} ms`));
}

// ---------------------------------------------------------------- FASTA
function fastaView(root: HTMLElement, text: string, goto: Goto) {
  const recs = parseFasta(text);
  if (!recs.length) { root.appendChild(el("div", "viz-empty", "No FASTA records found.")); return; }
  const lens = recs.map((r) => r.len); const tot = lens.reduce((a, b) => a + b, 0);
  const all: Record<string, number> = {}; for (const r of recs) for (const k in r.counts) all[k] = (all[k] || 0) + r.counts[k];
  const sample = recs.slice(0, 20).map((r) => r.seq || "").join("").slice(0, 5000);
  const nuc = isNucleotide(sample);
  const gc = recs.reduce((a, r) => a + r.gc, 0) / Math.max(1, tot);
  cards(root, [["sequences", fmtN(recs.length)], [nuc ? "total bases" : "total residues", fmtN(tot)], ["N50", fmtN(n50(lens))], ["shortest", fmtN(Math.min(...lens))], ["longest", fmtN(Math.max(...lens))], ...(nuc ? [["GC content", pct(gc)] as [string, string]] : [["type", "protein"] as [string, string]])]);
  // composition
  const s1 = section(root, nuc ? "Base composition" : "Amino-acid composition");
  if (nuc) {
    const keys = ["A", "C", "G", "T", "N"]; const sum = keys.reduce((a, k) => a + (all[k] || 0) + (k === "T" ? all.U || 0 : 0), 0) || 1;
    const bar = el("div", "stack"); for (const k of keys) { const v = (all[k] || 0) + (k === "T" ? all.U || 0 : 0); if (!v) continue; const i = el("i"); i.style.width = (v / sum) * 100 + "%"; i.style.background = NT_COL[k]; i.title = `${k}: ${pct(v / sum)}`; i.textContent = v / sum > 0.06 ? `${k} ${pct(v / sum)}` : ""; bar.appendChild(i); }
    s1.appendChild(bar);
  } else {
    const aa = Object.entries(all).filter(([k]) => /[A-Z]/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 22);
    bars(s1, aa.map(([k, v]) => ({ label: k, value: v, color: aaColor(k) })), 150);
  }
  // sequence list with length bars
  const s2 = section(root, "Sequences", recs.length > 300 ? `first 300 of ${fmtN(recs.length)} · click to jump` : "click to jump");
  const max = Math.max(...lens);
  const list = el("div", "seqlist");
  for (const r of recs.slice(0, 300)) {
    const row = el("div", "seqrow");
    const g = r.len ? r.gc / r.len : 0;
    row.innerHTML = `<span class="sid" title="${esc(r.desc)}">${esc(r.id)}</span><span class="track"><i style="width:${Math.max(0.5, (r.len / max) * 100)}%;background:linear-gradient(90deg, hsl(${200 - g * 160},70%,55%), hsl(${200 - g * 160},70%,40%))"></i></span><span class="val">${fmtN(r.len)}${nuc ? ` · ${pct(g)} GC` : ""}</span>`;
    row.onclick = () => goto(r.line); list.appendChild(row);
  }
  s2.appendChild(list);
  if (recs.length > 1) { const s3 = section(root, "Length distribution"); const bins = 30; const mn = Math.min(...lens), span = Math.max(1, max - mn); const h = new Array(bins).fill(0); for (const l of lens) h[Math.min(bins - 1, Math.floor(((l - mn) / span) * bins))]++; histogram(s3, h, mn, max, 130); }
  // sequence map of the first record
  const r0 = recs.find((r) => r.seq && r.seq.length) || recs[0];
  if (r0.seq) {
    const s4 = section(root, `Sequence map · ${esc(r0.id)}`, nuc ? "each column = bases, line = GC in a sliding window" : "residue classes");
    const { g, W } = canvas(s4, 0, nuc ? 96 : 48); const seq = r0.seq; const per = Math.max(1, Math.ceil(seq.length / W));
    for (let x = 0; x < W && x * per < seq.length; x++) {
      const chunk = seq.slice(x * per, (x + 1) * per).toUpperCase(); const cnt: Record<string, number> = {}; for (const c of chunk) cnt[c] = (cnt[c] || 0) + 1;
      let y = 0; const h = 40;
      for (const k of nuc ? ["A", "C", "G", "T", "N"] : Object.keys(cnt)) { const v = cnt[k] || (k === "T" ? cnt.U || 0 : 0); if (!v) continue; const hh = (v / chunk.length) * h; g.fillStyle = nuc ? NT_COL[k] : aaColor(k); g.fillRect(x, y, 1, hh + 0.5); y += hh; }
    }
    if (nuc) {
      const win = Math.max(20, Math.floor(seq.length / 120)); g.strokeStyle = css("--accent"); g.lineWidth = 1.5; g.beginPath();
      for (let x = 0; x < W; x++) { const c = Math.floor((x / W) * seq.length); const sub = seq.slice(Math.max(0, c - win / 2), c + win / 2); let k = 0; for (const ch of sub) if (ch === "G" || ch === "C" || ch === "g" || ch === "c") k++; const y = 92 - (k / Math.max(1, sub.length)) * 44; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke(); g.fillStyle = css("--muted"); g.font = FONT; g.fillText("GC", 4, 58);
      legend(s4, [[NT_COL.A, "A"], [NT_COL.C, "C"], [NT_COL.G, "G"], [NT_COL.T, "T / U"], [NT_COL.N, "N"]]);
      // ORF summary (longest open reading frame on the forward strand)
      const orf = longestOrf(seq.toUpperCase());
      if (orf) s4.appendChild(el("div", "note", `Longest ORF (+ strand): ${fmtN(orf.len)} nt at ${fmtN(orf.start + 1)}–${fmtN(orf.start + orf.len)} · frame ${orf.frame + 1}`));
    }
  }
}
function longestOrf(s: string) {
  if (s.length > 5_000_000) return null; let best: { start: number; len: number; frame: number } | null = null;
  for (let f = 0; f < 3; f++) { let st = -1; for (let i = f; i + 2 < s.length; i += 3) { const c = s.substr(i, 3); if (st < 0 && c === "ATG") st = i; else if (st >= 0 && (c === "TAA" || c === "TAG" || c === "TGA")) { const len = i + 3 - st; if (!best || len > best.len) best = { start: st, len, frame: f }; st = -1; } } }
  return best && best.len >= 30 ? best : null;
}
function aaColor(k: string) { return "AVLIMFWC".includes(k) ? "#4f8cff" : "STNQ".includes(k) ? "#3fb950" : "KRH".includes(k) ? "#ff5a5f" : "DE".includes(k) ? "#c678dd" : "GP".includes(k) ? "#f2b33d" : k === "Y" ? "#20c5c5" : "#8b93a5"; }

// ---------------------------------------------------------------- FASTQ
function fastqView(root: HTMLElement, text: string) {
  const s = parseFastq(text);
  if (!s.reads) { root.appendChild(el("div", "viz-empty", "No FASTQ reads found.")); return; }
  cards(root, [["reads" + (s.sample >= 50000 ? " (sampled)" : ""), fmtN(s.reads)], ["mean length", fmtN(s.meanLen)], ["mean quality", "Q" + s.meanQ.toFixed(1)], ["bases ≥ Q30", pct(s.q30)], ["GC content", pct(s.gc)]]);
  // per-position quality boxes
  const s1 = section(root, "Quality per position", "box = 25–75%, whiskers = 10–90%, line = mean");
  const { g, W, H } = canvas(s1, 0, 200); const pad = { l: 34, r: 8, t: 8, b: 22 }; const ph = H - pad.t - pad.b, pw = W - pad.l - pad.r;
  const y = (q: number) => pad.t + ph - (Math.min(42, q) / 42) * ph;
  g.fillStyle = "rgba(255,90,95,0.12)"; g.fillRect(pad.l, y(20), pw, y(0) - y(20));
  g.fillStyle = "rgba(242,179,61,0.12)"; g.fillRect(pad.l, y(28), pw, y(20) - y(28));
  g.fillStyle = "rgba(63,185,80,0.12)"; g.fillRect(pad.l, y(42), pw, y(28) - y(42));
  g.fillStyle = css("--muted"); g.font = FONT; g.textAlign = "right"; for (const q of [0, 10, 20, 30, 40]) g.fillText(String(q), pad.l - 4, y(q) + 3);
  const n = s.perPos.length; const bw = pw / Math.max(1, n);
  s.perPos.forEach((p, i) => {
    const x = pad.l + i * bw + bw / 2; g.strokeStyle = css("--muted"); g.beginPath(); g.moveTo(x, y(p.p10)); g.lineTo(x, y(p.p90)); g.stroke();
    g.fillStyle = p.med >= 28 ? "#3fb950" : p.med >= 20 ? "#f2b33d" : "#ff5a5f"; g.fillRect(x - Math.max(1, bw * 0.35), y(p.q3), Math.max(2, bw * 0.7), Math.max(1, y(p.q1) - y(p.q3)));
  });
  g.strokeStyle = css("--accent"); g.lineWidth = 1.6; g.beginPath(); s.perPos.forEach((p, i) => { const x = pad.l + i * bw + bw / 2; i ? g.lineTo(x, y(p.mean)) : g.moveTo(x, y(p.mean)); }); g.stroke();
  g.fillStyle = css("--muted"); g.textAlign = "center"; for (let k = 0; k <= 4; k++) g.fillText(String(Math.round((n * k) / 4)), pad.l + (pw * k) / 4, H - 6);
  // base composition per position
  const s2 = section(root, "Base composition per position");
  { const { g, W, H } = canvas(s2, 0, 140); const pad = { l: 34, r: 8, t: 8, b: 16 }; const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    axes(g, W, H, pad, 100);
    const minCov = s.reads * 0.1; const comp = s.comp.filter((c) => c.A + c.C + c.G + c.T + c.N >= minCov);
    for (const k of ["A", "C", "G", "T"] as const) { g.strokeStyle = NT_COL[k]; g.lineWidth = 1.5; g.beginPath(); comp.forEach((c, i) => { const tot = c.A + c.C + c.G + c.T + c.N || 1; const x = pad.l + (i / Math.max(1, comp.length - 1)) * pw; const yy = pad.t + ph - (c[k] / tot) * ph; i ? g.lineTo(x, yy) : g.moveTo(x, yy); }); g.stroke(); }
    legend(s2, [[NT_COL.A, "A"], [NT_COL.C, "C"], [NT_COL.G, "G"], [NT_COL.T, "T"]]); }
  const s3 = section(root, "Read length"); histogram(s3, s.lenHist, s.minLen, s.maxLen, 120);
  const s4 = section(root, "Mean quality per read"); histogram(s4, s.qHist, 0, 44, 120, "#3fb950", "Phred Q");
}

// ---------------------------------------------------------------- SAM
function samView(root: HTMLElement, text: string, goto: Goto) {
  const { reads, refs } = parseSam(text);
  if (!reads.length) { root.appendChild(el("div", "viz-empty", "No alignments found.")); return; }
  const mapped = reads.filter((r) => !(r.flag & 4)); const mq = mapped.reduce((a, r) => a + r.mapq, 0) / Math.max(1, mapped.length);
  const dup = reads.filter((r) => r.flag & 1024).length, sec = reads.filter((r) => r.flag & 256).length;
  cards(root, [["alignments", fmtN(reads.length)], ["mapped", pct(mapped.length / reads.length)], ["mean MAPQ", mq.toFixed(1)], ["references", fmtN(refs.length || new Set(reads.map((r) => r.rname)).size)], ["duplicates", fmtN(dup)], ["secondary", fmtN(sec)]]);
  // coverage of the busiest reference
  const byRef = new Map<string, number>(); for (const r of mapped) byRef.set(r.rname, (byRef.get(r.rname) || 0) + 1);
  const top = [...byRef.entries()].sort((a, b) => b[1] - a[1]);
  if (top.length) {
    const ref = top[0][0]; const rr = mapped.filter((r) => r.rname === ref);
    const lo = Math.min(...rr.map((r) => r.pos)), hi = Math.max(...rr.map((r) => r.end));
    const s1 = section(root, `Coverage · ${esc(ref)}`, `${fmtN(lo)}–${fmtN(hi)}`);
    const { g, W, H } = canvas(s1, 0, 110); const bins = Math.max(10, Math.floor(W - 44)); const cov = new Float64Array(bins); const span = Math.max(1, hi - lo + 1);
    for (const r of rr) { const a = Math.floor(((r.pos - lo) / span) * bins), b = Math.floor(((r.end - lo) / span) * bins); for (let k = a; k <= Math.min(bins - 1, b); k++) cov[k] += Math.min(1, (r.end - r.pos + 1) / (span / bins)); }
    const max = Math.max(1, ...cov); axes(g, W, H, { l: 40, r: 4, t: 6, b: 14 }, max);
    const grad = g.createLinearGradient(0, 6, 0, H - 14); grad.addColorStop(0, css("--accent")); grad.addColorStop(1, css("--accent") + "33"); g.fillStyle = grad;
    g.beginPath(); g.moveTo(40, H - 14); for (let k = 0; k < bins; k++) g.lineTo(40 + k, H - 14 - (cov[k] / max) * (H - 20)); g.lineTo(40 + bins, H - 14); g.fill();
    // pileup of the first window
    const s2 = section(root, "Read pileup", "first reads on this reference · blue = forward, pink = reverse · click a read to jump");
    const win = rr.slice(0, 400); const wlo = Math.min(...win.map((r) => r.pos)), whi = Math.max(...win.map((r) => r.end)); const ws = Math.max(1, whi - wlo + 1);
    const lanes: number[] = []; const place = win.map((r) => { let k = lanes.findIndex((e) => e < r.pos - 2); if (k < 0) { k = lanes.length; lanes.push(0); } lanes[k] = r.end; return k; });
    const lh = 6, hgt = Math.min(320, lanes.length * (lh + 1) + 20); const c = canvas(s2, 0, hgt); const scale = (c.W - 8) / ws;
    win.forEach((r, i) => {
      const yy = 4 + place[i] * (lh + 1); if (yy > hgt - 8) return; let x = 4 + (r.pos - wlo) * scale;
      const re = /(\d+)([MIDNSHP=X])/g; let m;
      while ((m = re.exec(r.cigar))) { const len = +m[1], op = m[2];
        if (op === "M" || op === "=" || op === "X") { c.g.fillStyle = r.flag & 16 ? "#ff7eb6" : "#5ab0ff"; c.g.globalAlpha = r.mapq >= 20 ? 0.9 : 0.4; c.g.fillRect(x, yy, Math.max(1, len * scale), lh); x += len * scale; }
        else if (op === "D" || op === "N") { c.g.globalAlpha = 0.8; c.g.fillStyle = op === "D" ? "#ff5a5f" : css("--muted"); c.g.fillRect(x, yy + lh / 2 - 0.5, len * scale, 1); x += len * scale; }
        else if (op === "I") { c.g.globalAlpha = 1; c.g.fillStyle = "#c678dd"; c.g.fillRect(x - 1, yy - 1, 2, lh + 2); }
      }
      c.g.globalAlpha = 1;
    });
    c.c.onclick = (ev) => { const r = c.c.getBoundingClientRect(); const lane = Math.floor((ev.clientY - r.top - 4) / (lh + 1)); const pos = wlo + (ev.clientX - r.left - 4) / scale; const hit = win.find((rd, i) => place[i] === lane && rd.pos <= pos && rd.end >= pos); if (hit) goto(hit.line); };
    legend(s2, [["#5ab0ff", "forward"], ["#ff7eb6", "reverse"], ["#c678dd", "insertion"], ["#ff5a5f", "deletion"]]);
  }
  const s3 = section(root, "Reads per reference"); bars(s3, top.slice(0, 15).map(([k, v]) => ({ label: k, value: v })), 0, { horizontal: true });
  const s4 = section(root, "MAPQ distribution"); const mh = new Array(61).fill(0); for (const r of mapped) mh[Math.min(60, r.mapq)]++; histogram(s4, mh, 0, 60, 110, "#3fb950");
  const s5 = section(root, "Flags");
  const fl: [string, number][] = [["paired", 1], ["proper pair", 2], ["unmapped", 4], ["reverse strand", 16], ["read 1", 64], ["read 2", 128], ["secondary", 256], ["QC fail", 512], ["duplicate", 1024], ["supplementary", 2048]];
  bars(s5, fl.map(([k, b]) => ({ label: k, value: reads.filter((r) => r.flag & b).length, color: b === 4 || b === 512 || b === 1024 ? "#ff5a5f" : undefined })).filter((d) => d.value), 0, { horizontal: true });
}

// ---------------------------------------------------------------- VCF
function vcfView(root: HTMLElement, text: string, goto: Goto) {
  const { vars, samples, contigs } = parseVcf(text);
  if (!vars.length) { root.appendChild(el("div", "viz-empty", "No variants found.")); return; }
  const pass = vars.filter((v) => v.filter === "PASS").length; const types: Record<string, number> = {}; for (const v of vars) types[v.type] = (types[v.type] || 0) + 1;
  cards(root, [["variants", fmtN(vars.length)], ["SNVs", fmtN(types.SNV || 0)], ["indels", fmtN((types.INS || 0) + (types.DEL || 0))], ["PASS", pct(pass / vars.length)], ["Ti/Tv", titv(vars).toFixed(2), "transitions / transversions (≈2.0–2.1 for human WGS)"], ["samples", fmtN(samples.length)]]);
  const TCOL: Record<string, string> = { SNV: "#4f8cff", INS: "#3fb950", DEL: "#ff5a5f", MNV: "#f2b33d", SV: "#c678dd", COMPLEX: "#8b93a5" };
  // chromosome density track
  const chroms = [...new Set(vars.map((v) => v.chrom))];
  const s1 = section(root, "Where the variants are", "density per chromosome · click to jump");
  const list = el("div", "chromtrack"); s1.appendChild(list);
  const maxLen = Math.max(...chroms.map((c) => contigs[c] || Math.max(...vars.filter((v) => v.chrom === c).map((v) => v.pos))));
  for (const ch of chroms.slice(0, 40)) {
    const vs = vars.filter((v) => v.chrom === ch); const len = contigs[ch] || Math.max(...vs.map((v) => v.pos));
    const row = el("div", "crow"); row.appendChild(el("span", "lbl", esc(ch)));
    const holder = el("div", "cbar"); row.appendChild(holder); row.appendChild(el("span", "val", fmtN(vs.length))); list.appendChild(row);
    const w = Math.max(60, Math.round(((s1.clientWidth || 360) - 130) * (len / maxLen)));
    const c = canvas(holder, w, 16); const bins = Math.max(1, Math.floor(w / 2)); const cnt = new Array(bins).fill(0);
    for (const v of vs) cnt[Math.min(bins - 1, Math.floor((v.pos / len) * bins))]++;
    const mx = Math.max(1, ...cnt);
    c.g.fillStyle = css("--panel2"); c.g.beginPath(); c.g.roundRect(0, 2, w, 12, 6); c.g.fill();
    cnt.forEach((k, i) => { if (!k) return; c.g.fillStyle = `hsl(${200 - (k / mx) * 200},85%,${50 + (k / mx) * 10}%)`; c.g.fillRect(i * 2, 2, 2, 12); });
    c.c.onclick = (ev) => { const r = c.c.getBoundingClientRect(); const pos = ((ev.clientX - r.left) / w) * len; let best = vs[0]; for (const v of vs) if (Math.abs(v.pos - pos) < Math.abs(best.pos - pos)) best = v; goto(best.line); };
  }
  const s2 = section(root, "Variant types"); bars(s2, Object.entries(types).map(([k, v]) => ({ label: k, value: v, color: TCOL[k] })), 0, { horizontal: true });
  const q = vars.map((v) => v.qual).filter((x) => !isNaN(x));
  if (q.length) { const s3 = section(root, "QUAL distribution"); const mx = Math.min(Math.max(...q), 2000); const h = new Array(40).fill(0); for (const x of q) h[Math.min(39, Math.floor((Math.min(x, mx) / Math.max(1, mx)) * 39.999))]++; histogram(s3, h, 0, mx, 110, "#f2b33d"); }
  // substitution spectrum
  const snv = vars.filter((v) => v.type === "SNV");
  if (snv.length) {
    const sp: Record<string, number> = {}; const comp: Record<string, string> = { A: "T", C: "G", G: "C", T: "A" };
    for (const v of snv) { let r = v.ref, a = v.alt[0]; if (r === "G" || r === "A") { r = comp[r]; a = comp[a]; } sp[`${r}>${a}`] = (sp[`${r}>${a}`] || 0) + 1; }
    const s4 = section(root, "Substitution spectrum", "strand-collapsed");
    const SC: Record<string, string> = { "C>A": "#4f8cff", "C>G": "#222c3d", "C>T": "#ff5a5f", "T>A": "#9aa4b8", "T>C": "#3fb950", "T>G": "#f2b33d" };
    bars(s4, ["C>A", "C>G", "C>T", "T>A", "T>C", "T>G"].map((k) => ({ label: k, value: sp[k] || 0, color: SC[k] === "#222c3d" ? "#7a8296" : SC[k] })), 130);
  }
  // genotype heatmap
  if (samples.length) {
    const s5 = section(root, "Genotypes", `first ${Math.min(300, vars.length)} variants × ${samples.length} samples · grey = ref, orange = het, red = hom-alt`);
    const vs = vars.slice(0, 300); const cw = Math.max(1, Math.floor(((s5.clientWidth || 360) - 10) / vs.length)); const rh = Math.max(4, Math.min(14, Math.floor(240 / samples.length)));
    const c = canvas(s5, Math.min(vs.length * cw + 2, (s5.clientWidth || 360)), samples.length * rh + 2);
    vs.forEach((v, i) => v.gts.forEach((gt, j) => { c.g.fillStyle = /^[0.][/|][0.]$/.test(gt) ? "#3a4256" : /^([1-9])[/|]\1$/.test(gt) ? "#ff5a5f" : /[1-9]/.test(gt) ? "#f2b33d" : "#1a1f2b"; c.g.fillRect(1 + i * cw, 1 + j * rh, Math.max(1, cw - (cw > 2 ? 1 : 0)), rh - 1); }));
  }
  // table
  const s6 = section(root, "Variants", "first 200 · click to jump"); const tb = el("table", "vtable");
  tb.innerHTML = `<tr><th>CHROM</th><th>POS</th><th>REF → ALT</th><th>TYPE</th><th>QUAL</th><th>FILTER</th></tr>` + vars.slice(0, 200).map((v, i) => `<tr data-i="${i}"><td>${esc(v.chrom)}</td><td>${v.pos.toLocaleString()}</td><td><span class="nt">${colorBases(v.ref)}</span> → <span class="nt">${colorBases(v.alt)}</span></td><td><b style="color:${TCOL[v.type]}">${v.type}</b></td><td>${isNaN(v.qual) ? "." : v.qual.toFixed(1)}</td><td class="${v.filter === "PASS" ? "ok" : "warn"}">${esc(v.filter)}</td></tr>`).join("");
  tb.onclick = (ev) => { const tr = (ev.target as HTMLElement).closest("tr[data-i]"); if (tr) goto(vars[+tr.getAttribute("data-i")!].line); };
  s6.appendChild(tb);
}
function colorBases(s: string) { const t = s.length > 24 ? s.slice(0, 22) + "…" : s; return [...t].map((c) => NT_COL[c.toUpperCase()] ? `<i style="color:${NT_COL[c.toUpperCase()]}">${c}</i>` : esc(c)).join(""); }

// ---------------------------------------------------------------- BED / GFF / GTF track
function featureView(root: HTMLElement, text: string, fmt: "bed" | "gff", goto: Goto) {
  const feats = parseFeatures(text, fmt);
  if (!feats.length) { root.appendChild(el("div", "viz-empty", "No features found.")); return; }
  const chroms = [...new Set(feats.map((f) => f.chrom))];
  const types: Record<string, number> = {}; for (const f of feats) types[f.type] = (types[f.type] || 0) + 1;
  const bp = feats.reduce((a, f) => a + Math.max(0, f.end - f.start), 0);
  cards(root, [["features", fmtN(feats.length)], ["chromosomes", fmtN(chroms.length)], ["covered bp", fmtN(bp)], ["mean length", fmtN(bp / feats.length)], ...(fmt === "gff" ? [["genes", fmtN(types.gene || 0)] as [string, string]] : [])]);
  const s1 = section(root, "Track", "scroll to zoom · drag to pan · click a feature to jump");
  const ctl = el("div", "trackctl"); const sel = el("select"); for (const c of chroms) sel.appendChild(new Option(`${c} (${fmtN(feats.filter((f) => f.chrom === c).length)})`, c)); ctl.appendChild(sel);
  const info = el("span", "muted"); ctl.appendChild(info); s1.appendChild(ctl);
  const holder = el("div", "trackwrap"); s1.appendChild(holder);
  const FC: Record<string, string> = { gene: "#4f8cff", exon: "#3fb950", cds: "#f2b33d", utr: "#8b93a5", rna: "#c678dd", codon: "#ff5a5f", other: "#20c5c5" };
  let view = { a: 0, b: 1 }; let cur: Feature[] = []; let lanes: number[] = []; let c: ReturnType<typeof canvas> | null = null;
  const H = 260;
  const load = () => {
    cur = feats.filter((f) => f.chrom === sel.value).sort((x, y) => x.start - y.start);
    const lo = Math.min(...cur.map((f) => f.start)), hi = Math.max(...cur.map((f) => f.end)); const pad = (hi - lo) * 0.02 + 10; view = { a: Math.max(0, lo - pad), b: hi + pad };
    const ends: number[] = []; lanes = cur.map((f) => { let k = ends.findIndex((e) => e < f.start); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = f.end; return k; });
    draw();
  };
  const draw = () => {
    holder.innerHTML = ""; c = canvas(holder, 0, H); const { g, W } = c; const span = view.b - view.a; const sx = (x: number) => ((x - view.a) / span) * W;
    // ruler
    g.fillStyle = css("--panel2"); g.fillRect(0, 0, W, 22); g.fillStyle = css("--muted"); g.font = FONT; g.textAlign = "center";
    const step = Math.pow(10, Math.floor(Math.log10(span / 5))); const st = [1, 2, 5].map((k) => k * step).find((s) => span / s <= 8) || step * 10;
    for (let x = Math.ceil(view.a / st) * st; x <= view.b; x += st) { const px = sx(x); g.fillRect(px, 16, 1, 6); g.fillText(fmtN(x), px, 12); }
    const lh = Math.max(4, Math.min(16, Math.floor((H - 30) / Math.max(1, Math.max(...lanes, 0) + 1)) - 2)); let shown = 0;
    cur.forEach((f, i) => {
      if (f.end < view.a || f.start > view.b) return; const y = 28 + lanes[i] * (lh + 2); if (y > H - lh) return; shown++;
      const x1 = sx(f.start), x2 = sx(f.end), w = Math.max(1, x2 - x1);
      const col = fmt === "gff" ? FC[featClass(f.type)] : isNaN(f.score) ? css("--accent") : `hsl(${200 - Math.min(1, f.score / 1000) * 180},80%,55%)`;
      g.fillStyle = col; g.globalAlpha = fmt === "gff" && featClass(f.type) === "gene" ? 0.45 : 0.9; g.beginPath(); g.roundRect(x1, y, w, lh, Math.min(3, lh / 3)); g.fill(); g.globalAlpha = 1;
      if (w > 14 && f.strand !== ".") { g.fillStyle = "rgba(255,255,255,.75)"; for (let ax = x1 + 6; ax < x2 - 4; ax += 12) { g.beginPath(); if (f.strand === "+") { g.moveTo(ax, y + 2); g.lineTo(ax + 4, y + lh / 2); g.lineTo(ax, y + lh - 2); } else { g.moveTo(ax + 4, y + 2); g.lineTo(ax, y + lh / 2); g.lineTo(ax + 4, y + lh - 2); } g.fill(); } }
      if (w > 50 && lh >= 10 && f.name) { g.fillStyle = "#fff"; g.textAlign = "left"; g.fillText(f.name.slice(0, Math.floor(w / 6)), x1 + 4, y + lh - 3); }
    });
    info.textContent = `${fmtN(view.a)}–${fmtN(view.b)} · ${shown} shown`;
    c.c.onclick = (ev) => { const r = c!.c.getBoundingClientRect(); const pos = view.a + ((ev.clientX - r.left) / W) * span; const lane = Math.floor((ev.clientY - r.top - 28) / (lh + 2)); const hit = cur.find((f, i) => lanes[i] === lane && f.start <= pos && f.end >= pos); if (hit) goto(hit.line); };
    c.c.onwheel = (ev) => { ev.preventDefault(); const r = c!.c.getBoundingClientRect(); const at = view.a + ((ev.clientX - r.left) / W) * span; const k = ev.deltaY > 0 ? 1.25 : 0.8; view = { a: Math.max(0, at - (at - view.a) * k), b: at + (view.b - at) * k }; draw(); };
    let drag: number | null = null; c.c.onmousedown = (ev) => { drag = ev.clientX; }; window.onmouseup = () => { drag = null; };
    c.c.onmousemove = (ev) => { if (drag == null) return; const dx = ((ev.clientX - drag) / W) * span; drag = ev.clientX; view = { a: Math.max(0, view.a - dx), b: view.b - dx }; draw(); };
  };
  sel.onchange = load; load();
  if (fmt === "gff") legend(s1, Object.entries(FC).map(([k, v]) => [v, k]));
  const s2 = section(root, "Feature types"); bars(s2, Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => ({ label: k, value: v, color: fmt === "gff" ? FC[featClass(k)] : undefined })), 0, { horizontal: true });
  const s3 = section(root, "Features per chromosome", "click to show"); const pc = chroms.map((ch) => ({ label: ch, value: feats.filter((f) => f.chrom === ch).length }));
  bars(s3, pc.slice(0, 30), 0, { horizontal: true, onClick: (i) => { sel.value = pc[i].label; load(); } });
  const lens = feats.map((f) => f.end - f.start).filter((x) => x > 0); if (lens.length) { const s4 = section(root, "Feature length (log10 bp)"); const h = new Array(30).fill(0); const mx = Math.log10(Math.max(...lens)); for (const l of lens) h[Math.min(29, Math.floor((Math.log10(l) / Math.max(0.01, mx)) * 29.99))]++; histogram(s4, h, 0, Math.pow(10, mx), 110); }
}

// ---------------------------------------------------------------- CSV / TSV
function tableView(root: HTMLElement, text: string, sep: string, goto: Goto) {
  const rows = parseTable(text, sep);
  if (!rows.length) return;
  const head = rows[0]; const body = rows.slice(1); const ncol = Math.max(...rows.slice(0, 50).map((r) => r.length));
  cards(root, [["rows" + (rows.length > 5000 ? " (first 5000)" : ""), fmtN(body.length)], ["columns", fmtN(ncol)]]);
  const s1 = section(root, "Columns");
  const grid = el("div", "colgrid"); s1.appendChild(grid);
  for (let c = 0; c < Math.min(ncol, 40); c++) {
    const vals = body.map((r) => r[c] ?? "").filter((v) => v !== ""); const nums = vals.map(Number).filter((x) => !isNaN(x));
    const card = el("div", "colcard"); card.innerHTML = `<b class="rb-${c % 8}">${esc(head[c] || `col ${c + 1}`)}</b>`;
    if (nums.length > vals.length * 0.8 && nums.length) {
      const mn = Math.min(...nums), mx = Math.max(...nums), mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      card.appendChild(el("div", "muted", `numeric · min ${fmtN(mn)} · mean ${fmtN(mean)} · max ${fmtN(mx)}`));
      const h = new Array(24).fill(0); for (const x of nums) h[Math.min(23, Math.floor(((x - mn) / Math.max(1e-12, mx - mn)) * 23.999))]++;
      const cv = canvas(card, 220, 40); const m = Math.max(1, ...h); cv.g.fillStyle = css("--accent"); h.forEach((v, i) => cv.g.fillRect(i * (220 / 24), 40 - (v / m) * 38, 220 / 24 - 1, (v / m) * 38));
    } else {
      const cnt = new Map<string, number>(); for (const v of vals) cnt.set(v, (cnt.get(v) || 0) + 1);
      const top = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      card.appendChild(el("div", "muted", `${fmtN(cnt.size)} distinct`));
      card.appendChild(el("div", "chips", top.map(([k, v]) => `<span>${esc(k.slice(0, 18))} <i>${v}</i></span>`).join("")));
    }
    grid.appendChild(card);
  }
  const s2 = section(root, "Preview", "first 300 rows · click to jump");
  const tb = el("table", "vtable");
  tb.innerHTML = `<tr>${head.map((h, i) => `<th class="rb-${i % 8}">${esc(h)}</th>`).join("")}</tr>` + body.slice(0, 300).map((r, i) => `<tr data-l="${i + 1}">${r.map((v, j) => `<td class="rb-${j % 8}">${esc(v.slice(0, 60))}</td>`).join("")}</tr>`).join("");
  tb.onclick = (ev) => { const tr = (ev.target as HTMLElement).closest("tr[data-l]"); if (tr) goto(+tr.getAttribute("data-l")!); };
  const wrap = el("div", "tablewrap"); wrap.appendChild(tb); s2.appendChild(wrap);
}

// ---------------------------------------------------------------- Multiple sequence alignment
function msaView(root: HTMLElement, text: string, goto: Goto) {
  const { names, seqs, lines } = parseAlignment(text);
  if (!seqs.length) { root.appendChild(el("div", "viz-empty", "No alignment found.")); return; }
  const len = Math.max(...seqs.map((s) => s.length)); const nuc = isNucleotide(seqs.slice(0, 5).join("").slice(0, 3000));
  const cons: string[] = []; const consv: number[] = [];
  for (let i = 0; i < len; i++) { const cnt: Record<string, number> = {}; let k = 0; for (const s of seqs) { const c = (s[i] || "-").toUpperCase(); if (c !== "-" && c !== ".") { cnt[c] = (cnt[c] || 0) + 1; k++; } } const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; cons.push(top ? top[0] : "-"); consv.push(top ? top[1] / seqs.length : 0); }
  const ident = consv.filter((x) => x === 1).length;
  cards(root, [["sequences", fmtN(seqs.length)], ["columns", fmtN(len)], ["fully conserved", pct(ident / len)], ["gaps", pct(seqs.reduce((a, s) => a + (s.match(/[-.]/g) || []).length, 0) / Math.max(1, seqs.length * len))]]);
  const col = (c: string) => nuc ? NT_COL[c === "U" ? "T" : c] || "#2a3245" : c === "-" || c === "." ? "#1a1f2b" : aaColor(c);
  const s1 = section(root, "Overview", "whole alignment · colour = residue");
  { const W0 = s1.clientWidth || 360; const c = canvas(s1, 0, Math.min(260, Math.max(40, seqs.length * 3))); const cw = c.W / len, rh = c.H / seqs.length;
    seqs.forEach((s, j) => { for (let i = 0; i < len; i++) { const ch = (s[i] || "-").toUpperCase(); c.g.fillStyle = ch === "-" || ch === "." ? "#141822" : col(ch); c.g.fillRect(i * cw, j * rh, Math.max(cw, 0.6), Math.max(rh - (rh > 3 ? 0.5 : 0), 0.6)); } }); void W0; }
  const s2 = section(root, "Conservation"); { const c = canvas(s2, 0, 60); const w = c.W / len; consv.forEach((v, i) => { c.g.fillStyle = `hsl(${v * 130},75%,50%)`; c.g.fillRect(i * w, 60 - v * 56, Math.max(w, 0.6), v * 56); }); }
  const s3 = section(root, "Alignment", "first 120 columns · click a name to jump");
  const box = el("div", "msa"); const show = Math.min(len, 120);
  const row = (name: string, s: string, line: number | null) => { const r = el("div", "msarow"); const n = el("span", "msaname", esc(name.slice(0, 18))); if (line != null) { n.onclick = () => goto(line); n.classList.add("click"); } r.appendChild(n); const q = el("span", "msaseq"); q.innerHTML = [...s.slice(0, show)].map((c) => `<i style="background:${c === "-" || c === "." ? "transparent" : col(c.toUpperCase())}">${c}</i>`).join(""); r.appendChild(q); box.appendChild(r); };
  seqs.slice(0, 60).forEach((s, i) => row(names[i], s, lines[i]));
  row("consensus", cons.join(""), null);
  const wrap = el("div", "tablewrap"); wrap.appendChild(box); s3.appendChild(wrap);
}

// ---------------------------------------------------------------- Newick tree
function treeView(root: HTMLElement, text: string) {
  const tree = parseNewick(text.replace(/\s+/g, " ").trim().replace(/;$/, ""));
  if (!tree) { root.appendChild(el("div", "viz-empty", "Could not parse the tree.")); return; }
  const leaves: TreeNode[] = []; const walk = (n: TreeNode) => { if (!n.kids.length) leaves.push(n); n.kids.forEach(walk); }; walk(tree);
  const depthOf = (n: TreeNode, d: number): number => Math.max(d + n.len, ...n.kids.map((k) => depthOf(k, d + n.len)));
  const useLen = leaves.some((l) => l.len > 0); const maxD = useLen ? depthOf(tree, 0) : 0;
  cards(root, [["leaves", fmtN(leaves.length)], ["branch lengths", useLen ? "yes" : "no"]]);
  const s = section(root, "Tree");
  const rh = 16; const c = canvas(s, 0, Math.max(60, leaves.length * rh + 20)); const { g, W } = c; const labelW = 140; const tw = W - labelW - 20;
  let li = 0; const levels = (n: TreeNode): number => n.kids.length ? 1 + Math.max(...n.kids.map(levels)) : 0; const L = levels(tree);
  g.font = FONT; g.lineWidth = 1.4;
  const draw = (n: TreeNode, x0: number, depth: number): number => {
    const x = useLen ? x0 + (n.len / maxD) * tw : ((depth) / Math.max(1, L)) * tw;
    let y: number;
    if (!n.kids.length) { y = 14 + li++ * rh; g.fillStyle = css("--text"); g.textAlign = "left"; g.fillText(n.name, 14 + (useLen ? x : tw) + 6, y + 3); if (!useLen) { g.strokeStyle = css("--grid"); g.beginPath(); g.moveTo(10 + x, y); g.lineTo(10 + tw, y); g.stroke(); } }
    else { const ys = n.kids.map((k) => draw(k, x, depth + 1)); y = (ys[0] + ys[ys.length - 1]) / 2; g.strokeStyle = `hsl(${190 + depth * 25},70%,60%)`; g.beginPath(); g.moveTo(10 + x, ys[0]); g.lineTo(10 + x, ys[ys.length - 1]); g.stroke();
      n.kids.forEach((k, i) => { const kx = useLen ? x + (k.len / maxD) * tw : ((depth + 1) / Math.max(1, L)) * tw; g.beginPath(); g.moveTo(10 + x, ys[i]); g.lineTo(10 + kx, ys[i]); g.stroke(); }); }
    g.fillStyle = css("--accent"); g.beginPath(); g.arc(10 + x, y, 2, 0, 7); g.fill();
    return y;
  };
  draw(tree, 0, 0);
}
