import { Diag, Lines, closest } from "./types";
import { Masked } from "./scan";

const BLOCK = /^(\s*)(if|elif|else|for|while|def|class|try|except|finally|with|async\s+def|async\s+for|async\s+with|match|case)\b(.*)$/;
export const PY_WORDS = ["def", "class", "import", "from", "return", "if", "elif", "else", "for", "while", "try", "except", "finally", "with", "as", "pass", "break",
  "continue", "lambda", "yield", "raise", "global", "nonlocal", "assert", "del", "print", "True", "False", "None", "and", "or", "not", "in", "is",
  "len", "range", "input", "open", "str", "int", "float", "list", "dict", "set", "tuple", "enumerate", "zip", "sorted", "reversed", "sum", "min", "max",
  "abs", "round", "isinstance", "super", "self", "format", "append", "extend", "insert", "remove", "items", "keys", "values", "split", "join", "strip",
  "replace", "lower", "upper", "startswith", "endswith", "readlines", "readline", "write", "close", "__init__", "__name__", "__main__", "numpy", "pandas", "matplotlib"];

export function pythonDiags(text: string, m: Masked, L: Lines): Diag[] {
  const ds: Diag[] = []; const code = m.code;
  const defined = new Set<string>();
  for (const mm of code.matchAll(/\b(?:def|class)\s+([A-Za-z_]\w*)|\b([A-Za-z_]\w*)\s*(?:=(?!=)|\bin\b)|import\s+([\w.]+)|\bas\s+(\w+)|for\s+(\w+)/g))
    for (const g of mm.slice(1)) if (g) defined.add(g.split(".")[0]);
  // parameter names
  for (const mm of code.matchAll(/def\s+\w+\s*\(([^)]*)\)/g)) for (const p of mm[1].split(",")) { const n = p.trim().replace(/^\*+/, "").split(/[:=\s]/)[0]; if (n) defined.add(n); }

  let depth = 0; let prevIndent = 0; let prevOpensBlock = false; let prevLine = -1; let usesTabs = false, usesSpaces = false;
  let classIndent = -1; const stack: number[] = [0];
  for (let ln = 0; ln < L.count; ln++) {
    const s = L.start(ln); const raw = code.slice(s, L.end(ln));
    const startDepth = depth;
    for (const c of raw) { if ("([{".includes(c)) depth++; else if (")]}".includes(c)) depth = Math.max(0, depth - 1); }
    if (!raw.trim()) continue;
    const contPrev = startDepth > 0 || (prevLine >= 0 && /\\\s*$/.test(code.slice(L.start(prevLine), L.end(prevLine))));
    const ind = (raw.match(/^[ \t]*/) || [""])[0];
    if (ind.includes("\t")) usesTabs = true; if (ind.includes(" ")) usesSpaces = true;
    const width = ind.replace(/\t/g, "    ").length;
    const body = raw.trim();
    if (!contPrev) {
      // indentation
      if (prevOpensBlock && width <= prevIndent) {
        ds.push({ from: s, to: L.end(ln), severity: "error", source: "python", message: "Expected an indented block",
          why: `Line ${prevLine + 1} ends with ':' so the next line must be indented.`,
          fixes: [{ label: "Indent this line", changes: [{ from: s, to: s + ind.length, insert: " ".repeat(prevIndent + 4) }] },
                  { label: "Insert 'pass' block", changes: [{ from: L.end(prevLine), to: L.end(prevLine), insert: "\n" + " ".repeat(prevIndent + 4) + "pass" }] }] });
      } else if (width < prevIndent && !stack.includes(width)) {
        const levels = stack.filter((x) => x < prevIndent); const near = levels.reduce((a, b) => Math.abs(b - width) < Math.abs(a - width) ? b : a, levels[0] ?? 0);
        ds.push({ from: s, to: s + Math.max(1, ind.length), severity: "error", source: "python", message: "Unindent does not match any outer indentation level",
          why: `Dedented lines must line up with an earlier block (${levels.join(", ")} spaces).`,
          fixes: [...new Set([near, ...levels.slice().reverse()])].slice(0, 3).map((lv) => ({ label: `Indent to ${lv} spaces`, changes: [{ from: s, to: s + ind.length, insert: " ".repeat(lv) }] })) });
      } else if (!prevOpensBlock && width > prevIndent && prevLine >= 0) {
        ds.push({ from: s, to: s + Math.max(1, ind.length), severity: "error", source: "python", message: "Unexpected indent",
          why: "This line is indented more than the line before it, but that line does not start a block.",
          fixes: [{ label: `Dedent to ${prevIndent} spaces`, changes: [{ from: s, to: s + ind.length, insert: " ".repeat(prevIndent) }] }] });
      }
      if (classIndent >= 0 && width <= classIndent && !/^class\b/.test(body)) classIndent = -1;
      // block statements need ':'
      const bm = BLOCK.exec(raw);
      if (bm && depth === 0) {
        const kw = bm[2];
        const opensBlock = /:\s*$/.test(raw.replace(/\s+$/, ""));
        const oneLiner = /:\s*\S/.test(raw) && !/\[[^\]]*:/.test(raw) && !/lambda/.test(raw) && !/\{[^}]*:/.test(raw);
        if (!opensBlock && !oneLiner && !(kw === "else" && /\belse\s+if\b/.test(raw)) && !(kw === "case" && !/^\s*case\s/.test(raw)) && !(kw === "match" && !/^\s*match\s+\S/.test(raw))) {
          const at = s + raw.replace(/\s+$/, "").length;
          ds.push({ from: Math.max(s, at - 1), to: at, severity: "error", source: "python", message: `Missing ':' after ${kw.replace(/\s+/, " ")} statement`,
            why: `In Python, '${kw}' lines end with a colon before the indented block.`,
            fixes: [{ label: "Add ':'", changes: [{ from: at, to: at, insert: ":" }] }] });
        }
        if (kw === "def" && classIndent >= 0 && width > classIndent) {
          const pm = /def\s+(\w+)\s*\(\s*([^),\s]*)/.exec(raw);
          const prevText = prevLine >= 0 ? L.line(prevLine) : "";
          if (pm && pm[2] !== "self" && pm[2] !== "cls" && !/@(staticmethod|classmethod)/.test(prevText)) {
            const at = s + raw.indexOf("(", raw.indexOf(pm[1])) + 1;
            ds.push({ from: s + raw.indexOf(pm[1]), to: s + raw.indexOf(pm[1]) + pm[1].length, severity: "warning", source: "python", message: `Method '${pm[1]}' has no 'self' parameter`,
              why: "Methods defined in a class receive the instance as their first argument.",
              fixes: [{ label: "Add 'self' parameter", changes: [{ from: at, to: at, insert: pm[2] ? "self, " : "self" }] },
                      { label: "Mark as @staticmethod", changes: [{ from: s, to: s, insert: ind + "@staticmethod\n" }] }] });
          }
        }
        if (kw === "class") classIndent = width;
      }
      const bmm = BLOCK.exec(raw);
      prevOpensBlock = depth === 0 && (/:\s*$/.test(raw.replace(/\s+$/, "")) || (!!bmm && !/:\s*\S/.test(raw) && !/\belse\s+if\b/.test(raw) && /^\s*(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(raw)));
      while (stack.length && stack[stack.length - 1] > width) stack.pop();
      if (stack[stack.length - 1] !== width) stack.push(width);
      prevIndent = width;
    } else if (depth === 0 && /:\s*$/.test(raw)) prevOpensBlock = true;
    prevLine = ln;

    // else if -> elif
    const ei = /\belse\s+if\b/.exec(raw);
    if (ei) ds.push({ from: s + ei.index, to: s + ei.index + ei[0].length, severity: "error", source: "python", message: "Use 'elif' instead of 'else if'",
      fixes: [{ label: "Change to 'elif'", changes: [{ from: s + ei.index, to: s + ei.index + ei[0].length, insert: "elif" }] }] });
    // Python 2 print
    const pr = /^(\s*)print\s+(?![=(])(\S.*)$/.exec(raw);
    if (pr && !defined.has("print")) {
      const a = s + pr[1].length, b = L.end(ln); const arg = text.slice(a + 5, b).trim();
      ds.push({ from: a, to: a + 5, severity: "error", source: "python", message: "print is a function in Python 3", why: "Python 3 needs parentheses: print(...).",
        fixes: [{ label: `Change to print(${arg.length > 24 ? "…" : arg})`, changes: [{ from: a, to: b, insert: `print(${arg})` }] }] });
    }
    // assignment inside a condition
    const cm = /^(\s*)(if|elif|while)\b/.exec(raw);
    if (cm) {
      let d2 = 0;
      for (let k = cm[0].length; k < raw.length; k++) {
        const c = raw[k]; if ("([{".includes(c)) d2++; else if (")]}".includes(c)) d2--;
        else if (c === "=" && d2 === 0 && !"=!<>:".includes(raw[k - 1]) && raw[k + 1] !== "=") {
          const at = s + k;
          ds.push({ from: at, to: at + 1, severity: "error", source: "python", message: "Assignment '=' used in a condition", why: "Use '==' to compare. A single '=' assigns a value.",
            fixes: [{ label: "Change to '=='", changes: [{ from: at, to: at + 1, insert: "==" }] }, { label: "Use walrus ':='", changes: [{ from: at, to: at + 1, insert: ":=" }] }] });
          break;
        } else if (c === ":" && d2 === 0) break;
      }
    }
    // C-style operators
    for (const [re, rep, msg] of [[/&&/g, "and", "'&&' is not Python"], [/\|\|/g, "or", "'||' is not Python"], [/!(?!=)/g, "not ", "'!' is not Python"], [/(\w)\+\+/g, "", "'++' does not exist in Python"]] as [RegExp, string, string][]) {
      for (const om of raw.matchAll(re)) {
        const a = s + om.index!; const len = om[0].length;
        if (rep === "") {
          ds.push({ from: a + 1, to: a + len, severity: "error", source: "python", message: msg, fixes: [{ label: "Change to '+= 1'", changes: [{ from: a + 1, to: a + len, insert: " += 1" }] }] });
        } else {
          const pre = raw[om.index! - 1] === " " || om.index === 0 ? "" : " ", post = raw[om.index! + len] === " " ? "" : " ";
          ds.push({ from: a, to: a + len, severity: "error", source: "python", message: msg, fixes: [{ label: `Change to '${rep.trim()}'`, changes: [{ from: a, to: a + len, insert: rep === "not " ? "not " : pre + rep + post }] }] });
        }
      }
    }
    // true / false / null / none
    for (const bm of raw.matchAll(/\b(true|false|null|none|nil|TRUE|FALSE|NULL)\b/g)) {
      if (defined.has(bm[1])) continue;
      const rep = { true: "True", false: "False", TRUE: "True", FALSE: "False", null: "None", none: "None", nil: "None", NULL: "None" }[bm[1]]!;
      const a = s + bm.index!;
      ds.push({ from: a, to: a + bm[1].length, severity: "error", source: "python", message: `'${bm[1]}' is not defined. Did you mean '${rep}'?`, fixes: [{ label: `Change to '${rep}'`, changes: [{ from: a, to: a + bm[1].length, insert: rep }] }] });
    }
  }
  if (usesTabs && usesSpaces) {
    const fixed = text.replace(/^[ \t]+/gm, (w) => w.replace(/\t/g, "    "));
    ds.push({ from: 0, to: Math.min(1, text.length), severity: "warning", source: "python", message: "Tabs and spaces are mixed in indentation", why: "Python can raise TabError. Use spaces only.",
      fixes: [{ label: "Convert tabs to 4 spaces", changes: [{ from: 0, to: text.length, insert: fixed }] }] });
  }
  // misspelled names: called or used at line start, never defined in the file
  const dict = new Set([...PY_WORDS, ...defined]);
  for (const mm of code.matchAll(/(^|[^.\w])([A-Za-z_]\w*)(\s*\(|\s+(?=[\w"'(]))/gm)) {
    const w = mm[2]; if (defined.has(w) || PY_WORDS.includes(w) || w.length < 4) continue;
    const at = mm.index! + mm[1].length;
    const isStart = /^\s*$/.test(code.slice(L.start(L.lineAt(at)), at));
    if (!mm[3].includes("(") && !isStart) continue;
    const sug = closest(w, dict);
    if (sug) ds.push({ from: at, to: at + w.length, severity: "error", source: "python", message: `'${w}' is not defined. Did you mean '${sug}'?`,
      fixes: [{ label: `Change to '${sug}'`, changes: [{ from: at, to: at + w.length, insert: sug }] }] });
  }
  // .appnd() style method typos
  const METHODS = ["append", "extend", "insert", "remove", "pop", "sort", "reverse", "index", "count", "keys", "values", "items", "get", "update", "split",
    "join", "strip", "lstrip", "rstrip", "replace", "lower", "upper", "startswith", "endswith", "format", "read", "readline", "readlines", "write", "close", "copy", "clear", "find"];
  for (const mm of code.matchAll(/\.([A-Za-z_]\w*)\s*\(/g)) {
    const w = mm[1]; if (METHODS.includes(w) || w.length < 4 || defined.has(w)) continue;
    const sug = closest(w, METHODS);
    if (sug && w.length >= 5) { const at = mm.index! + 1; ds.push({ from: at, to: at + w.length, severity: "warning", source: "python", message: `Unknown method '${w}'. Did you mean '${sug}'?`, fixes: [{ label: `Change to '${sug}'`, changes: [{ from: at, to: at + w.length, insert: sug }] }] }); }
  }
  return ds;
}
