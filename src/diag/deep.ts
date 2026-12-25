// Parse real compiler / interpreter output (python, javac, g++/clang, gcc, node, go, rustc) into diagnostics.
import { Diag, Fix, Lines } from "./types";
import type { CheckOutput } from "../platform";

export function parseDeep(out: CheckOutput, text: string): Diag[] {
  const L = new Lines(text); const ds: Diag[] = [];
  const all = (out.stderr + "\n" + out.stdout).replace(/\r/g, "");
  const lines = all.split("\n");
  const pos = (ln: number, col: number) => L.offset(Math.max(0, ln - 1), Math.max(0, col - 1));
  const span = (ln: number, col: number) => {
    const a = pos(ln, col); const lineEnd = L.end(Math.max(0, Math.min(ln - 1, L.count - 1)));
    let b = a; while (b < lineEnd && /[\w$]/.test(text[b])) b++;
    return [a, Math.max(b, Math.min(a + 1, lineEnd))] as [number, number];
  };
  const fixits: { ln: number; c1: number; l2: number; c2: number; text: string }[] = [];
  for (const l of lines) {
    const fm = /^fix-it:".*?":\{(\d+):(\d+)-(\d+):(\d+)\}:"(.*)"$/.exec(l);
    if (fm) fixits.push({ ln: +fm[1], c1: +fm[2], l2: +fm[3], c2: +fm[4], text: JSON.parse(`"${fm[5]}"`) });
  }
  if (out.tool === "python") {
    // File "x.py", line 3 ... caret ... SyntaxError: msg
    let ln = 0, caret = -1;
    for (let i = 0; i < lines.length; i++) {
      const m = /File ".*", line (\d+)/.exec(lines[i]); if (m) { ln = +m[1]; caret = -1; }
      if (/^\s*\^+\s*$/.test(lines[i]) && i > 0) { const code = lines[i - 1]; const ind = code.length - code.trimStart().length; caret = lines[i].indexOf("^") - ind; }
      const e = /^(\w*Error|\w*Warning): (.*)$/.exec(lines[i]);
      if (e && ln) {
        const src = L.line(ln - 1); const ind = src.length - src.trimStart().length;
        const col = caret >= 0 ? ind + caret + 1 : ind + 1;
        const [a, b] = span(ln, col);
        const fixes: Fix[] = [];
        if (/expected ':'/.test(e[2])) { const at = L.end(ln - 1); fixes.push({ label: "Add ':'", changes: [{ from: at, to: at, insert: ":" }] }); }
        ds.push({ from: a, to: b, severity: e[1].includes("Warning") ? "warning" : "error", source: "python (deep)", message: `${e[1]}: ${e[2]}`, fixes });
      }
    }
    return ds;
  }
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // gcc / clang / go / rustc --error-format=short: file:line:col: error: msg
    let m = /^(?:.*?[\\/])?[^:\\/]+:(\d+):(\d+):\s*(fatal error|error|warning|note)?(?:\[\w+\])?:?\s*(.*)$/.exec(l);
    if (m && out.tool !== "javac") {
      if (m[3] === "note") continue;
      const ln = +m[1], col = +m[2]; const [a, b] = span(ln, col);
      const fixes: Fix[] = [];
      for (const f of fixits.filter((f) => f.ln === ln)) fixes.push({ label: f.text ? `Insert '${f.text}'` : "Apply compiler fix", changes: [{ from: pos(f.ln, f.c1), to: pos(f.l2, f.c2), insert: f.text }] });
      const em = /expected [‘'`"](.{1,2}?)[’'`"](?: or [‘'`"](.{1,2}?)[’'`"])?/.exec(m[4]);
      const exp = em ? [em[0], em[2] === ";" ? ";" : em[1]] : null;
      if (!fixes.length && exp && exp[1].length <= 2) {
        // usually belongs at the end of the previous token
        let at = a; while (at > 0 && /\s/.test(text[at - 1])) at--;
        fixes.push({ label: `Insert '${exp[1]}'`, changes: [{ from: at, to: at, insert: exp[1] }] });
      }
      ds.push({ from: a, to: b, severity: m[3] === "warning" ? "warning" : "error", source: `${out.tool} (deep)`, message: m[4] || l, fixes });
      continue;
    }
    // tsc: file.ts(3,5): error TS1005: ';' expected.
    m = /^(?:.*?[\\/])?[^\\/(]+\((\d+),(\d+)\): (error|warning) (TS\d+): (.*)$/.exec(l);
    if (m) {
      const [a, b] = span(+m[1], +m[2]); const ex = /^'(.+)' expected/.exec(m[5]);
      ds.push({ from: a, to: b, severity: m[3] === "warning" ? "warning" : "error", source: "tsc (deep)", message: `${m[5]} (${m[4]})`, fixes: ex ? [{ label: `Insert '${ex[1]}'`, changes: [{ from: a, to: a, insert: ex[1] }] }] : [] });
      continue;
    }
    // javac: File.java:5: error: ';' expected   (next lines: code, caret)
    m = /^(?:.*?[\\/])?[^:\\/]+\.java:(\d+): (error|warning): (.*)$/.exec(l);
    if (m) {
      const ln = +m[1]; let col = 1;
      if (lines[i + 2] && /^\s*\^\s*$/.test(lines[i + 2])) col = lines[i + 2].indexOf("^") + 1;
      const [a, b] = span(ln, col);
      const fixes: Fix[] = [];
      const ex = /^'(.+)' expected$/.exec(m[3]);
      if (ex) fixes.push({ label: `Insert '${ex[1]}'`, changes: [{ from: a, to: a, insert: ex[1] }] });
      ds.push({ from: a, to: b, severity: m[2] === "warning" ? "warning" : "error", source: "javac (deep)", message: m[3], fixes });
      continue;
    }
    // node --check: file:line \n code \n caret \n\n SyntaxError: msg
    m = /^(?:.*?[\\/])?[^:\\/]+:(\d+)$/.exec(l);
    if (m && out.tool === "node") {
      let col = 1; if (lines[i + 2] && /^\s*\^+/.test(lines[i + 2])) col = lines[i + 2].indexOf("^") + 1;
      const err = lines.slice(i).find((x) => /^\w*Error: /.test(x)) || "SyntaxError";
      const [a, b] = span(+m[1], col);
      ds.push({ from: a, to: b, severity: "error", source: "node (deep)", message: err, fixes: [] });
    }
  }
  return ds;
}
