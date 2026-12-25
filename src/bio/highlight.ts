// Viewport-only colouring for bioinformatics formats: only visible lines are decorated, so huge files stay fast.
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { RangeSetBuilder } from "@codemirror/state";
import type { BioFormat } from "../languages";

const mk = (cls: string) => Decoration.mark({ class: cls });
const M: Record<string, Decoration> = {};
const deco = (cls: string) => (M[cls] ||= mk(cls));

const NUC = new Set("ACGTUNacgtun".split(""));
export function isNucleotide(s: string) { let n = 0, k = 0; for (const c of s) { if (c === "-" || c === "." || c === "*") continue; k++; if (NUC.has(c)) n++; } return k === 0 || n / k > 0.9; }
// amino acid classes (Clustal-like)
const AA: Record<string, string> = {};
for (const c of "AVLIMFWC") AA[c] = "aa-h"; for (const c of "STNQ") AA[c] = "aa-p"; for (const c of "KRH") AA[c] = "aa-pos";
for (const c of "DE") AA[c] = "aa-neg"; for (const c of "GP") AA[c] = "aa-gp"; for (const c of "YH") AA[c] ||= "aa-ar"; AA.Y = "aa-ar";

function baseClass(c: string): string | null {
  switch (c) { case "A": case "a": return "nt-a"; case "C": case "c": return "nt-c"; case "G": case "g": return "nt-g";
    case "T": case "t": case "U": case "u": return "nt-t"; case "N": case "n": return "nt-n"; case "-": case ".": return "nt-gap"; default: return null; }
}
function seqRuns(b: RangeSetBuilder<Decoration>, from: number, s: string, protein: boolean, bg = false) {
  let i = 0;
  while (i < s.length) {
    const c = s[i]; const cls = protein ? (AA[c.toUpperCase()] || (c === "-" ? "nt-gap" : null)) : baseClass(c);
    let j = i + 1;
    while (j < s.length) { const d = s[j]; const k = protein ? (AA[d.toUpperCase()] || (d === "-" ? "nt-gap" : null)) : baseClass(d); if (k !== cls) break; j++; }
    if (cls) b.add(from + i, from + j, deco(bg ? cls + " bg" : cls));
    i = j;
  }
}
function qualRuns(b: RangeSetBuilder<Decoration>, from: number, s: string) {
  let i = 0;
  const bucket = (c: number) => { const q = c - 33; return q < 10 ? 0 : q < 20 ? 1 : q < 28 ? 2 : q < 35 ? 3 : 4; };
  while (i < s.length) { const k = bucket(s.charCodeAt(i)); let j = i + 1; while (j < s.length && bucket(s.charCodeAt(j)) === k) j++; b.add(from + i, from + j, deco("q" + k)); i = j; }
}
function cigarRuns(b: RangeSetBuilder<Decoration>, from: number, s: string) {
  const re = /(\d+)([MIDNSHP=X])/g; let m: RegExpExecArray | null;
  while ((m = re.exec(s))) b.add(from + m.index, from + m.index + m[0].length, deco("cg-" + ({ M: "m", "=": "m", X: "x", I: "i", D: "d", N: "n", S: "s", H: "s", P: "s" } as any)[m[2]]));
}
function cols(text: string, sep: string) { const out: [number, number][] = []; let s = 0; for (let i = 0; i <= text.length; i++) if (i === text.length || text[i] === sep) { out.push([s, i]); s = i + 1; } return out; }

function decorateLine(fmt: BioFormat, b: RangeSetBuilder<Decoration>, from: number, text: string, lineNo: number, state: { protein: boolean }) {
  if (!text) return;
  switch (fmt) {
    case "fasta": case "msa": {
      if (text[0] === ">") { const sp = text.search(/\s/); const e = sp < 0 ? text.length : sp; b.add(from, from + e, deco("bio-id")); if (e < text.length) b.add(from + e, from + text.length, deco("bio-desc")); return; }
      if (text[0] === ";" || text.startsWith("CLUSTAL") || text.startsWith("#")) { b.add(from, from + text.length, deco("bio-meta")); return; }
      if (fmt === "msa" && /^\S+\s+\S/.test(text) && !/^[A-Za-z*.-]+$/.test(text)) { // CLUSTAL / Stockholm rows: name  sequence
        const m = /^(\S+)(\s+)(\S+)/.exec(text)!; b.add(from, from + m[1].length, deco("bio-id")); seqRuns(b, from + m[1].length + m[2].length, m[3], state.protein, true); return;
      }
      seqRuns(b, from, text, state.protein, fmt === "msa"); return;
    }
    case "fastq": {
      const k = (lineNo - 1) % 4;
      if (k === 0) { b.add(from, from + text.length, deco("bio-id")); return; }
      if (k === 1) { seqRuns(b, from, text, false); return; }
      if (k === 2) { b.add(from, from + text.length, deco("bio-meta")); return; }
      qualRuns(b, from, text); return;
    }
    case "sam": {
      if (text[0] === "@") { b.add(from, from + 3, deco("bio-key")); b.add(from + 3, from + text.length, deco("bio-meta")); return; }
      const c = cols(text, "\t");
      c.forEach(([s, e], i) => {
        if (e <= s) return;
        if (i === 0) b.add(from + s, from + e, deco("bio-id"));
        else if (i === 1) b.add(from + s, from + e, deco((+text.slice(s, e) & 4) ? "col-bad" : "col-1"));
        else if (i === 2 || i === 6) b.add(from + s, from + e, deco("col-2"));
        else if (i === 3 || i === 7) b.add(from + s, from + e, deco("col-3"));
        else if (i === 4) { const q = +text.slice(s, e); b.add(from + s, from + e, deco(q >= 30 ? "q4" : q >= 10 ? "q2" : "q0")); }
        else if (i === 5) cigarRuns(b, from + s, text.slice(s, e));
        else if (i === 8) b.add(from + s, from + e, deco("bio-meta"));
        else if (i === 9) seqRuns(b, from + s, text.slice(s, e), false);
        else if (i === 10) qualRuns(b, from + s, text.slice(s, e));
        else { const t = text.slice(s, e); const p = t.indexOf(":", 3); b.add(from + s, from + s + Math.min(5, p < 0 ? e - s : p + 1), deco("bio-key")); if (p > 0 && s + p + 1 < e) b.add(from + s + p + 1, from + e, deco("bio-desc")); }
      });
      return;
    }
    case "vcf": {
      if (text.startsWith("##")) { const eq = text.indexOf("="); b.add(from, from + (eq < 0 ? text.length : eq + 1), deco("bio-key")); if (eq >= 0) b.add(from + eq + 1, from + text.length, deco("bio-meta")); return; }
      if (text[0] === "#") { b.add(from, from + text.length, deco("bio-head")); return; }
      const c = cols(text, "\t");
      c.forEach(([s, e], i) => {
        if (e <= s) return; const t = text.slice(s, e);
        if (i === 0) b.add(from + s, from + e, deco("col-2"));
        else if (i === 1) b.add(from + s, from + e, deco("col-3"));
        else if (i === 2) b.add(from + s, from + e, deco("bio-id"));
        else if (i === 3 || i === 4) seqRuns(b, from + s, t, false, true);
        else if (i === 5) b.add(from + s, from + e, deco("col-1"));
        else if (i === 6) b.add(from + s, from + e, deco(t === "PASS" ? "ok" : "warn"));
        else if (i === 7) { const re = /([^;=]+)(=[^;]*)?/g; let m: RegExpExecArray | null; while ((m = re.exec(t))) { b.add(from + s + m.index, from + s + m.index + m[1].length, deco("bio-key")); if (m[2]) b.add(from + s + m.index + m[1].length, from + s + m.index + m[0].length, deco("bio-desc")); if (re.lastIndex === m.index) re.lastIndex++; } }
        else if (i === 8) b.add(from + s, from + e, deco("bio-meta"));
        else { const gt = t.split(":")[0]; const cl = /^[0.][/|][0.]$/.test(gt) ? "gt-ref" : /^([1-9])[/|]\1$/.test(gt) ? "gt-hom" : /[1-9]/.test(gt) ? "gt-het" : "bio-meta"; b.add(from + s, from + s + gt.length, deco(cl)); if (gt.length < t.length) b.add(from + s + gt.length, from + e, deco("bio-meta")); }
      });
      return;
    }
    case "bed": case "gff": {
      if (text[0] === "#" || text.startsWith("track") || text.startsWith("browser")) { b.add(from, from + text.length, deco("bio-meta")); return; }
      const c = cols(text, "\t");
      c.forEach(([s, e], i) => {
        if (e <= s) return; const t = text.slice(s, e);
        if (i === 0) b.add(from + s, from + e, deco("col-2"));
        else if (fmt === "gff" && i === 2) b.add(from + s, from + e, deco("ft ft-" + featClass(t)));
        else if ((fmt === "bed" && (i === 1 || i === 2)) || (fmt === "gff" && (i === 3 || i === 4))) b.add(from + s, from + e, deco("col-3"));
        else if ((fmt === "bed" && i === 5) || (fmt === "gff" && i === 6)) b.add(from + s, from + e, deco(t === "+" ? "strand-p" : t === "-" ? "strand-m" : "bio-meta"));
        else if (fmt === "gff" && i === 8) { const re = /(\w+)(\s*[= ]\s*)("[^"]*"|[^;]*)/g; let m: RegExpExecArray | null; while ((m = re.exec(t))) { b.add(from + s + m.index, from + s + m.index + m[1].length, deco("bio-key")); b.add(from + s + m.index + m[1].length + m[2].length, from + s + m.index + m[0].length, deco("bio-desc")); } }
        else if (fmt === "bed" && i === 3) b.add(from + s, from + e, deco("bio-id"));
        else b.add(from + s, from + e, deco("col-" + (4 + (i % 4))));
      });
      return;
    }
    case "csv": case "tsv": {
      const sep = fmt === "csv" ? "," : "\t";
      cols(text, sep).forEach(([s, e], i) => { if (e > s) b.add(from + s, from + e, deco((lineNo === 1 ? "hdr " : "") + "rb-" + (i % 8))); });
      return;
    }
    case "newick": {
      let d = 0; for (let i = 0; i < text.length; i++) { const c = text[i]; if (c === "(") { b.add(from + i, from + i + 1, deco("rb-" + (d % 8))); d++; } else if (c === ")") { d = Math.max(0, d - 1); b.add(from + i, from + i + 1, deco("rb-" + (d % 8))); } else if (c === ":") { let j = i + 1; while (j < text.length && /[\d.eE+-]/.test(text[j])) j++; b.add(from + i, from + j, deco("bio-meta")); i = j - 1; } }
      return;
    }
  }
}
export function featClass(t: string) {
  const k = t.toLowerCase();
  if (k === "gene") return "gene"; if (k === "exon") return "exon"; if (k === "cds") return "cds"; if (/utr/.test(k)) return "utr";
  if (/rna|transcript/.test(k)) return "rna"; if (/codon/.test(k)) return "codon"; return "other";
}

export function bioHighlighter(fmt: BioFormat) {
  return ViewPlugin.fromClass(class {
    decorations: DecorationSet; state = { protein: false };
    constructor(view: EditorView) { this.state.protein = detectProtein(view, fmt); this.decorations = this.build(view); }
    update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view); }
    build(view: EditorView) {
      const b = new RangeSetBuilder<Decoration>(); const doc = view.state.doc;
      for (const { from, to } of view.visibleRanges) {
        let pos = from;
        while (pos <= to) {
          const line = doc.lineAt(pos);
          const text = line.length > 20000 ? line.text.slice(0, 20000) : line.text;
          decorateLine(fmt, b, line.from, text, line.number, this.state);
          pos = line.to + 1;
        }
      }
      return b.finish();
    }
  }, { decorations: (v) => v.decorations });
}
function detectProtein(view: EditorView, fmt: BioFormat) {
  if (fmt !== "fasta" && fmt !== "msa") return false;
  const doc = view.state.doc; let s = "";
  for (let i = 1; i <= Math.min(doc.lines, 60) && s.length < 4000; i++) { const t = doc.line(i).text; if (!t.startsWith(">") && !t.startsWith("CLUSTAL")) s += t.replace(/^\S+\s+(?=\S)/, (x) => (fmt === "msa" && /\s/.test(x) ? "" : x)); }
  return !isNucleotide(s);
}
