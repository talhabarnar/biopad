import type { Extension } from "@codemirror/state";
import { StreamLanguage } from "@codemirror/language";
import { python } from "@codemirror/lang-python";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { javascript } from "@codemirror/lang-javascript";
import { rust } from "@codemirror/lang-rust";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { php } from "@codemirror/lang-php";
import { sql } from "@codemirror/lang-sql";
import { markdown } from "@codemirror/lang-markdown";
import { go } from "@codemirror/lang-go";
import { xml } from "@codemirror/lang-xml";
import { yaml } from "@codemirror/lang-yaml";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { csharp, kotlin, scala, dart } from "@codemirror/legacy-modes/mode/clike";
import { r } from "@codemirror/legacy-modes/mode/r";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { perl } from "@codemirror/legacy-modes/mode/perl";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { stepsHighlighter } from "./nl/highlight";

export type BioFormat = "fasta" | "fastq" | "sam" | "vcf" | "bed" | "gff" | "csv" | "tsv" | "newick" | "msa";

export interface Lang {
  id: string; name: string;
  cm?: () => Extension;
  ts?: string;            // tree-sitter grammar file stem
  bio?: BioFormat;
}

const L = (id: string, name: string, cm?: () => Extension, ts?: string, bio?: BioFormat): Lang => ({ id, name, cm, ts, bio });
const SL = (m: any) => () => StreamLanguage.define(m);

export const LANGS: Record<string, Lang> = {
  text: L("text", "Plain text"),
  steps: L("steps", "Plain English → Python", () => stepsHighlighter),
  python: L("python", "Python", () => python(), "python"),
  java: L("java", "Java", () => java(), "java"),
  cpp: L("cpp", "C++", () => cpp(), "cpp"),
  c: L("c", "C", () => cpp(), "c"),
  javascript: L("javascript", "JavaScript", () => javascript({ jsx: true }), "javascript"),
  typescript: L("typescript", "TypeScript", () => javascript({ typescript: true }), "typescript"),
  tsx: L("tsx", "TSX", () => javascript({ typescript: true, jsx: true }), "tsx"),
  csharp: L("csharp", "C#", SL(csharp), "c_sharp"),
  go: L("go", "Go", () => go(), "go"),
  rust: L("rust", "Rust", () => rust(), "rust"),
  php: L("php", "PHP", () => php(), "php"),
  ruby: L("ruby", "Ruby", SL(ruby), "ruby"),
  bash: L("bash", "Shell", SL(shell), "bash"),
  kotlin: L("kotlin", "Kotlin", SL(kotlin), "kotlin"),
  swift: L("swift", "Swift", SL(swift), "swift"),
  scala: L("scala", "Scala", SL(scala), "scala"),
  lua: L("lua", "Lua", SL(lua), "lua"),
  dart: L("dart", "Dart", SL(dart)),
  r: L("r", "R", SL(r)),
  perl: L("perl", "Perl", SL(perl)),
  powershell: L("powershell", "PowerShell", SL(powerShell)),
  json: L("json", "JSON", () => json(), "json"),
  html: L("html", "HTML", () => html(), "html"),
  css: L("css", "CSS", () => css(), "css"),
  sql: L("sql", "SQL", () => sql()),
  markdown: L("markdown", "Markdown", () => markdown()),
  xml: L("xml", "XML", () => xml()),
  yaml: L("yaml", "YAML", () => yaml()),
  toml: L("toml", "TOML", SL(toml)),
  fasta: L("fasta", "FASTA", undefined, undefined, "fasta"),
  fastq: L("fastq", "FASTQ", undefined, undefined, "fastq"),
  sam: L("sam", "SAM", undefined, undefined, "sam"),
  vcf: L("vcf", "VCF", undefined, undefined, "vcf"),
  bed: L("bed", "BED", undefined, undefined, "bed"),
  gff: L("gff", "GFF / GTF", undefined, undefined, "gff"),
  csv: L("csv", "CSV", undefined, undefined, "csv"),
  tsv: L("tsv", "TSV", undefined, undefined, "tsv"),
  newick: L("newick", "Newick tree", undefined, undefined, "newick"),
  msa: L("msa", "Alignment", undefined, undefined, "msa"),
};

const EXT: Record<string, string> = {
  py: "python", pyw: "python", pyi: "python", java: "java",
  cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", hh: "cpp", hxx: "cpp", ino: "cpp", cu: "cpp", c: "c", h: "c",
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript", ts: "typescript", mts: "typescript", tsx: "tsx",
  cs: "csharp", go: "go", rs: "rust", php: "php", rb: "ruby", sh: "bash", bash: "bash", zsh: "bash",
  kt: "kotlin", kts: "kotlin", swift: "swift", scala: "scala", lua: "lua", dart: "dart", r: "r", R: "r", pl: "perl", pm: "perl",
  ps1: "powershell", json: "json", html: "html", htm: "html", css: "css", sql: "sql", md: "markdown", markdown: "markdown",
  xml: "xml", svg: "xml", yaml: "yaml", yml: "yaml", toml: "toml",
  fa: "fasta", fasta: "fasta", fna: "fasta", ffn: "fasta", faa: "fasta", frn: "fasta", fas: "fasta", seq: "fasta",
  fq: "fastq", fastq: "fastq", sam: "sam", vcf: "vcf", bed: "bed", bedgraph: "bed", narrowpeak: "bed", broadpeak: "bed",
  gff: "gff", gff3: "gff", gtf: "gff", csv: "csv", tsv: "tsv", tab: "tsv", nwk: "newick", newick: "newick", tree: "newick",
  steps: "steps", aln: "msa", clustal: "msa", sto: "msa", phy: "msa",
};

export function langFromName(name: string): string | null {
  const m = /\.([A-Za-z0-9]+)(\.gz)?$/.exec(name);
  if (!m) return null;
  return EXT[m[1]] || EXT[m[1].toLowerCase()] || null;
}

// content sniffing for unnamed / unknown files (e.g. pasted text)
export function sniff(text: string): string {
  const head = text.slice(0, 4000);
  const lines = head.split(/\r?\n/).filter((l) => l.length);
  if (!lines.length) return "text";
  const l0 = lines[0];
  if (l0.startsWith("##fileformat=VCF")) return "vcf";
  if (l0.startsWith("##gff-version")) return "gff";
  if (/^@(HD|SQ|RG|PG)\t/.test(l0)) return "sam";
  if (l0.startsWith("@") && lines[2] && lines[2].startsWith("+") && /^[ACGTN]+$/i.test(lines[1] || "")) return "fastq";
  if (l0.startsWith(">")) {
    // aligned FASTA (many gaps, equal lengths) is shown as an alignment
    const seqs = parseFastaQuick(head);
    if (seqs.length >= 3 && seqs.every((s) => s === seqs[0]) && /-/.test(head)) return "msa";
    return "fasta";
  }
  if (/^CLUSTAL/.test(l0) || l0.startsWith("# STOCKHOLM")) return "msa";
  if (/^\(.*\)[^()]*;\s*$/.test(head.trim()) && head.trim().length < 1e6 && !/\n\s*\w+\s*\(/.test(head)) return "newick";
  if (lines.length > 2 && lines.slice(0, 5).every((l) => /^(chr)?[\w.]+\t\d+\t\d+/.test(l) || l.startsWith("track") || l.startsWith("#"))) return "bed";
  if (/^#!.*python/.test(l0)) return "python";
  if (/^#!.*(bash|sh)\b/.test(l0)) return "bash";
  if (/^\s*(def |import |from \w+ import|class \w+.*:\s*$|if __name__)/m.test(head) && !/[;{}]\s*$/m.test(head)) return "python";
  if (/^\s*#include\s*[<"]/m.test(head)) return /std::|iostream|cout|template\s*</.test(head) ? "cpp" : "c";
  if (/^\s*(public\s+)?(final\s+)?class\s+\w+/m.test(head) && /System\.out|public static void main|import java\./.test(head)) return "java";
  if (/^\s*package\s+main\b/m.test(head)) return "go";
  if (/^\s*fn\s+main\s*\(|let\s+mut\s/m.test(head)) return "rust";
  if (/^\s*using\s+System;|namespace\s+\w+\s*{/m.test(head)) return "csharp";
  if (/^\s*<\?php/.test(head)) return "php";
  if (/^\s*[{[]/.test(head) && /[}\]]\s*$/.test(text.trim().slice(-50))) { try { JSON.parse(text.length < 2e6 ? text : "x"); return "json"; } catch { /* not json */ } }
  if (/^\s*<!doctype html|<html/i.test(head)) return "html";
  if (/^\s*(const|let|var|function|import|export)\s/m.test(head) && /[;{}]/.test(head)) return /:\s*(string|number|boolean)\b|interface\s+\w+/.test(head) ? "typescript" : "javascript";
  const tabs = lines.slice(0, 6).map((l) => l.split("\t").length);
  if (tabs[0] > 2 && tabs.every((n) => n === tabs[0])) return "tsv";
  const commas = lines.slice(0, 6).map((l) => l.split(",").length);
  if (commas[0] > 2 && commas.every((n) => n === commas[0])) return "csv";
  return "text";
}
function parseFastaQuick(t: string): number[] {
  const out: number[] = []; let n = -1;
  for (const line of t.split(/\r?\n/)) { if (line.startsWith(">")) { if (n >= 0) out.push(n); n = 0; } else if (n >= 0) n += line.trim().length; }
  return out;
}
