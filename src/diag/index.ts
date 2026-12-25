import { Diag, Lines } from "./types";
import { familyOf, mask, bracketDiags, stringDiags } from "./scan";
import { parse, syntaxErrors, tsDiags, outline, Sym } from "./treesitter";
import { pythonDiags } from "./python";
import { clikeDiags } from "./clike";
import { LANGS } from "../languages";
import { validateBio } from "../bio/validate";
import { compile } from "../nl/engine";

export type { Diag, Sym };
export const MAX_CHECK = 3_000_000;

export async function analyze(lang: string, text: string, fileName?: string): Promise<{ diags: Diag[]; outline: Sym[] }> {
  const info = LANGS[lang];
  if (lang === "steps") {
    let pref: "python" | "r" | "cpp" | "ps" = "python"; try { const l = localStorage.getItem("biopad.stepsLang"); if (l === "r" || l === "cpp" || l === "ps") pref = l; } catch { /* ignore */ }
    const r = compile(text, pref);
    return { outline: [], diags: r.blocks.filter((b) => !b.ok).map((b) => ({
      from: b.from, to: b.to, severity: b.note ? "warning" as const : "error" as const, source: "plain english",
      message: b.note ? b.note : `Not understood: "${b.sentence.length > 50 ? b.sentence.slice(0, 50) + "…" : b.sentence}"`,
      why: b.note ? undefined : b.suggestions && b.suggestions.length ? "Try one of these phrasings, or rewrite the sentence:" : "Try a simpler sentence, e.g. \"Read the csv file\" or \"Keep rows where reads > 1000\".",
      fixes: (b.suggestions || []).map((x) => ({ label: `Use: ${x}`, changes: [{ from: b.from, to: b.to, insert: x }] })),
    })) };
  }
  if (info?.bio) return { diags: text.length > 80_000_000 ? [] : validateBio(info.bio, text), outline: [] };
  if (!info || lang === "text" || text.length > MAX_CHECK) return { diags: [], outline: [] };
  const fam = familyOf(lang);
  const L = new Lines(text);
  const ds: Diag[] = [];
  const m = fam !== "none" ? mask(text, fam) : null;
  let tsErrs: ReturnType<typeof syntaxErrors> = []; let syms: Sym[] = [];
  let tree: any = null;
  if (info.ts) {
    tree = await parse(info.ts, text);
    if (tree) { tsErrs = syntaxErrors(tree, text); syms = outline(tree, text); }
  }
  if (lang === "json") {
    try { JSON.parse(text); } catch (e: any) {
      const pm = /position (\d+)/.exec(e.message) || /line (\d+) column (\d+)/.exec(e.message);
      let at = 0; if (pm && pm.length === 2) at = +pm[1]; else if (pm) at = L.offset(+pm[1] - 1, +pm[2] - 1);
      const fixes = [];
      const before = text.slice(0, at).replace(/\s+$/, "");
      if (/,$/.test(before) && /^\s*[}\]]/.test(text.slice(at))) fixes.push({ label: "Remove trailing comma", changes: [{ from: before.length - 1, to: before.length, insert: "" }] });
      if (/'/.test(text) && !/"/.test(text.slice(0, 200))) fixes.push({ label: "Convert single quotes to double quotes", changes: [{ from: 0, to: text.length, insert: text.replace(/'/g, '"') }] });
      ds.push({ from: Math.min(at, text.length - 1), to: Math.min(at + 1, text.length), severity: "error", source: "json", message: e.message.replace(/^JSON\.parse: /, ""), fixes });
    }
  }
  if (m) {
    ds.push(...stringDiags(m, L));
    if (fam !== "json") ds.push(...bracketDiags(text, m, L, fam));
    if (lang === "python") ds.push(...pythonDiags(text, m, L));
    else if (fam === "c" || fam === "js" || fam === "rust" || fam === "go") {
      const errLines = tree ? new Set(tsErrs.flatMap((e) => { const a = L.lineAt(e.from); const b = L.lineAt(Math.max(e.from, e.to - 1)); return a === b ? [a, a - 1] : [a, b, a - 1]; })) : null;
      ds.push(...clikeDiags(lang, text, m, L, errLines, fileName));
    }
  }
  // tree-sitter errors not already explained by a specific rule on the same lines
  const covered = new Set<number>();
  for (const d of ds) if (d.severity === "error") { const a = L.lineAt(d.from), b = L.lineAt(Math.max(d.from, d.to - 1)); for (let k = a - 1; k <= b + 1; k++) covered.add(k); }
  const generic = tsDiags(tsErrs, L).filter((d) => {
    const ln = L.lineAt(d.from);
    if (covered.has(ln)) return false;
    // a big ERROR node starting far before an explained line is usually the same problem
    return true;
  });
  // keep at most a few generic parser errors: after the first, the rest are often noise
  ds.push(...generic.slice(0, 5));
  // de-duplicate
  const seen = new Set<string>();
  const byRange = new Map<string, Diag>();
  const out = ds.filter((d) => {
    const k = `${d.from}:${d.message}`, k2 = `${d.from}-${d.to}:${d.severity}`;
    if (seen.has(k)) return false;
    const prev = byRange.get(k2);
    if (prev) { for (const f of d.fixes) if (!prev.fixes.some((x) => x.label === f.label)) prev.fixes.push(f); if (!prev.why && d.why) prev.why = d.why; return false; }
    seen.add(k); byRange.set(k2, d); return true;
  })
    .sort((a, b) => a.from - b.from || sev(a) - sev(b));
  return { diags: out.slice(0, 500), outline: syms };
}
const sev = (d: Diag) => (d.severity === "error" ? 0 : d.severity === "warning" ? 1 : 2);
