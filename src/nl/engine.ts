// Plain English -> Python / R / C++. Each sentence becomes one language-neutral step (ops.ts),
// then a code writer turns the steps into a program. Deterministic: same words, same code.
import { dictCouldMatch, DICT } from "./dict";
import { parseSentence, applyCtx, newPCtx, stripLang, langStatement, Op, Target } from "./ops";
import { PyGen } from "./gen_py";
import { RGen } from "./gen_r";
import { CppGen } from "./gen_cpp";
import { PsGen } from "./gen_ps";
import type { Backend, BlockOut } from "./gen_common";

export type { Target };
export interface Block { index: number; sentence: string; line: number; from: number; to: number; ok: boolean; note?: string; suggestions?: string[]; op?: Op }
export interface Result { lang: Target; code: string; ext: string; packages: string[]; blocks: Block[]; blockLines: [number, number][] /* code line span per block */ }

export const LANG_NAMES: Record<Target, string> = { python: "Python", r: "R", cpp: "C++", ps: "PowerShell" };

// ---------------------------------------------------------------- phrase book (also used for suggestions)
export const PHRASEBOOK: { title: string; items: string[] }[] = [
  { title: "Files & data", items: [
    "Open the downloads folder",
    "Open the folder \"C:\\Users\\me\\data\"",
    "Take the file name from the command line",
    "List all csv files",
    "Find all fastq files in subfolders",
    "Read the csv file",
    "Load a.csv",
    "Use the example data",
    "Load the iris data",
  ] },
  { title: "Tables", items: [
    "Show the first 5 rows",
    "Show the column names",
    "Summarize the data",
    "Count the rows",
    "Count rows by tissue",
    "Keep rows where tissue is liver",
    "Keep rows where reads > 1000000",
    "Remove rows where gc is empty",
    "Sort by reads descending",
    "Calculate the mean of gc",
    "Show unique values of batch",
  ] },
  { title: "Sequences (FASTA / FASTQ / VCF)", items: [
    "Read the fasta file",
    "Read the fastq file",
    "Read the vcf file",
    "Calculate the GC content of each sequence",
    "Keep sequences longer than 500",
    "Reverse complement each sequence",
    "Translate each sequence",
  ] },
  { title: "Statistics", items: [
    "Spearman correlation between b and c",
    "Pearson correlation of height and weight",
    "Linear regression of a on b and c",
    "Fit a ~ b + c",
    "Logistic regression of outcome on age and dose",
    "Quadratic regression of y on x",
    "T-test of reads by tissue",
    "Paired t-test between before and after",
    "Mann-Whitney test of reads by tissue",
    "ANOVA of yield by fertilizer",
    "Chi-square test of tissue and batch",
    "Test whether gc is normally distributed",
  ] },
  { title: "Plots & saving", items: [
    "Plot a histogram of gc",
    "Plot reads against gc",
    "Make a bar chart of counts by tissue",
    "Plot sin(x) from 0 to 10",
    "Save the result to \"filtered.csv\"",
  ] },
  { title: "Variables & arithmetic", items: [
    "Let x be 5",
    "Set total to 0",
    "y = 3x^2 + 2x - 1",
    "Calculate 2 plus 3 times 4",
    "What is the square root of 144",
    "Add 5 to x",
    "Multiply total by 2",
    "Let v be the numbers from 1 to 10",
  ] },
  { title: "Loops & conditions", items: [
    "For i from 1 to 10, add i to total",
    "Repeat 3 times: print \"hello\"",
    "While x < 100, double x",
    "If x > 10, print \"big\" otherwise print \"small\"",
    "Sum of i^2 for i from 1 to 100",
  ] },
  { title: "Calculus & algebra", items: [
    "Define f(x) = x^2 + 3x",
    "Take the derivative of x^3 + 2x",
    "Second derivative of sin(x) * x",
    "Derivative of f at x = 2",
    "Integrate x^2 from 0 to 3",
    "Integral of cos(x)",
    "Solve x^2 - 5x + 6 = 0",
    "Limit of sin(x)/x as x approaches 0",
    "Simplify (x^2 - 1)/(x - 1)",
    "Expand (x + 1)^3",
  ] },
  { title: "Matrices", items: [
    "Let A be [[1, 2], [3, 4]]",
    "Inverse of A",
    "Determinant of A",
    "Eigenvalues of A",
    "Multiply A by B",
  ] },
  { title: "Numbers & random", items: [
    "Primes up to 100",
    "First 15 fibonacci numbers",
    "Is 97 prime",
    "Generate 100 random numbers from a normal distribution with mean 5 and sd 2 called noise",
    "Set the seed to 42",
  ] },
  { title: "Program", items: [
    "Ask the user for a minimum length",
    "Print \"done\"",
  ] },
  { title: "Language", items: [
    "Do it in R",
    "Do it in C++",
    "Do it in Python",
  ] },
];
export const EXAMPLES = [...PHRASEBOOK.flatMap((g) => g.items), ...DICT.map((e) => e.example)];
/** which languages a built-in phrase works in (C++ has no plots, computer algebra or built-in data sets) */
export const handLangs = (example: string) => /\b(plot|chart|histogram|iris|simplify|expand|factor|integral of|json|excel)\b/i.test(example) ? "Py · R" : /\b(correlation|regression|t-test|whitney|anova|chi-square|normally|\[\[|inverse|determinant|eigen|multiply a by b|translate|fastq|vcf)\b/i.test(example) ? "Py · R · C++" : "Py · R · C++ · PS";

// ---------------------------------------------------------------- splitting
const VERBS = /^(let|set|define|solve|integrate|differentiate|derivative|run|do|fit|test|generate|double|halve|increase|decrease|multiply|divide|subtract|if|while|open|use|go|select|choose|pick|work|list|find|get|read|load|import|pull|take|parse|show|print|display|count|keep|filter|remove|drop|exclude|sort|order|calculate|compute|average|sum|plot|draw|make|create|save|write|export|ask|reverse|translate|add|say|repeat|for)\b/i;
export function splitSentences(text: string): { s: string; line: number; from: number; to: number }[] {
  const out: { s: string; line: number; from: number; to: number }[] = [];
  let off = 0;
  text.split("\n").forEach((rawLine, ln) => {
    const line = rawLine.replace(/\r$/, "");
    if (/^\s*(#|\/\/)/.test(line)) { off += rawLine.length + 1; return; }
    if (/^\s*note:/i.test(line)) { const lead = line.search(/\S/); out.push({ s: line.trim(), line: ln, from: off + lead, to: off + lead + line.trim().length }); off += rawLine.length + 1; return; }
    // protect quoted strings and paths while splitting
    const masked = line.replace(/"[^"]*"|'[^']*'|`[^`]*`/g, (m) => "\u0001".repeat(m.length)).replace(/[A-Za-z]:\\[^\s]*|~?\/[^\s]+/g, (m) => "\u0001".repeat(m.length));
    const cuts: number[] = [0];
    const control = /^\s*(for|while|if|repeat)\b/i.test(line);
    const re = control ? /(\.\s+|\.$)/g : /(\.\s+|\.$|;\s*|,?\s+then\s+|,?\s+and then\s+)/gi; let m: RegExpExecArray | null;
    while ((m = re.exec(masked))) {
      if (/^\.\d/.test(masked.slice(m.index, m.index + 2))) continue; // decimal number
      cuts.push(m.index, m.index + m[0].length);
    }
    cuts.push(line.length);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      let a = cuts[i], b = cuts[i + 1];
      // "and <verb>" also starts a new sentence
      const seg = masked.slice(a, b); const andRe = /\s+and\s+(?=[a-z])/gi; let am: RegExpExecArray | null; let start = a;
      const whole = dictCouldMatch(line.slice(a, b).trim());   // a dictionary sentence that contains "and <verb>" stays whole
      while (!control && !whole && (am = andRe.exec(seg))) {
        const rest = line.slice(a + am.index + am[0].length);
        if (VERBS.test(rest)) { push(start, a + am.index); start = a + am.index + am[0].length; }
      }
      push(start, b);
    }
    function push(x: number, y: number) {
      const s = line.slice(x, y).trim().replace(/[.;]+$/, "");
      if (!s || /^(#|\/\/)/.test(s)) return;
      const lead = line.slice(x, y).search(/\S/);
      out.push({ s, line: ln, from: off + x + Math.max(0, lead), to: off + x + Math.max(0, lead) + s.length });
    }
    off += rawLine.length + 1;
  });
  return out;
}


const HINT: Record<string, string> = {
  "need-data": "There is nothing loaded yet. Read a file first (e.g. \"Read the csv file\" or \"Use the example data\").",
  "need-seqs": "This works on sequences. Read a FASTA or FASTQ file first.",
  unclear: "I recognised the action but not which column or value. Put the column name in quotes, e.g. Keep rows where \"tissue\" is liver.",
  expr: "I couldn't read the math. Write it like 3x^2 + 2x, sqrt(x), or \"x squared plus 1\".",
};

function backend(lang: Target, ops: Op[]): Backend { return lang === "r" ? new RGen() : lang === "cpp" ? new CppGen(ops) : lang === "ps" ? new PsGen(ops) : new PyGen(ops); }

/** Turn plain English into code. The language is the last "do it in …" sentence, a trailing "… in R", or `preferred`. */
export function compile(text: string, preferred: Target = "python"): Result {
  const ctx = newPCtx(); const blocks: Block[] = []; let lang: Target = preferred;
  splitSentences(text).forEach((sen, i) => {
    const whole = langStatement(sen.s);
    const runsScript = /^run\s+(?:the script\s+)?"?[^"]*\.(?:py|r)"?\s+(?:with|in|using)\s+(?:python|r|rscript)$/i.test(sen.s);   // "run "a.py" with python" runs the script; it is not a language switch
    const [s, inLang] = whole || runsScript ? [sen.s, null] : stripLang(sen.s); if (inLang) lang = inLang;
    const r = parseSentence(s, ctx);
    const b: Block = { index: i, sentence: sen.s, line: sen.line, from: sen.from, to: sen.to, ok: false };
    if ("op" in r) { b.ok = true; b.op = r.op; applyCtx(r.op, ctx); if (r.op.t === "lang") lang = r.op.lang; }
    else { b.note = r.err || (r.hint ? HINT[r.hint] : undefined); if (!r.hint || r.hint === "unclear" || r.hint === "expr") b.suggestions = suggest(sen.s); }
    blocks.push(b);
  });
  const ops = blocks.filter((b) => b.op).map((b) => b.op!);
  const g = backend(lang, ops);
  const outs: { header: string; out: BlockOut }[] = blocks.map((b) => {
    if (!b.op) return { header: `${b.index + 1}. ${b.sentence}`, out: { unsupported: `not understood${b.note ? " – " + b.note : ""}` } };
    let out: BlockOut;
    try { out = g.op(b.op); } catch (e) { out = { unsupported: String((e as Error).message || e) }; }
    if ("unsupported" in out) { b.ok = false; b.note = out.unsupported; }
    return { header: `${b.index + 1}. ${b.sentence}`, out };
  });
  const { code, spans } = g.assemble(outs);
  return { lang, code, ext: g.ext, packages: [...g.packages], blocks, blockLines: spans };
}
/** kept for older callers */
export const toPython = (text: string) => compile(text, "python");

// closest example phrases for a sentence that wasn't understood
const STOP = new Set(["the", "a", "an", "of", "to", "in", "by", "and", "for", "on", "with", "it", "my", "all", "each", "file", "from", "is", "this", "that"]);
export function suggest(s: string): string[] {
  const words = new Set((s.toLowerCase().match(/[a-z]+/g) || []).filter((w) => !STOP.has(w)));
  const scored = EXAMPLES.map((e) => { const ew = e.toLowerCase().match(/[a-z]+/g) || []; let k = 0; ew.forEach((w, i) => { if (words.has(w)) k += (i === 0 ? 3 : 0) + (w.length > 3 ? 2 : 1); }); return [k, e] as [number, string]; });
  return scored.filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]);
}
