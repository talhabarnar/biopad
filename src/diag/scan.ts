import { Diag, Lines } from "./types";

// Language families for lexical scanning
export type Family = "py" | "c" | "js" | "rust" | "go" | "hash" | "lua" | "css" | "json" | "none";
export function familyOf(lang: string): Family {
  switch (lang) {
    case "python": return "py";
    case "java": case "c": case "cpp": case "csharp": case "kotlin": case "swift": case "scala": case "dart": case "php": return "c";
    case "javascript": case "typescript": case "tsx": return "js";
    case "rust": return "rust";
    case "go": return "go";
    case "ruby": case "bash": case "r": case "perl": case "powershell": case "yaml": case "toml": return "hash";
    case "lua": return "lua";
    case "css": return "css";
    case "json": return "json";
    default: return "none";
  }
}

export interface Masked { code: string; unclosed: { from: number; to: number; quote: string }[]; comments: [number, number][] }

// Replace the inside of strings and comments with spaces so structure checks don't trip on them.
export function mask(text: string, fam: Family): Masked {
  const out = text.split(""); const unclosed: Masked["unclosed"] = []; const comments: [number, number][] = [];
  const n = text.length; let i = 0;
  const blank = (a: number, b: number) => { for (let k = a; k < b; k++) if (out[k] !== "\n" && out[k] !== "\r") out[k] = " "; };
  const lineComment = fam === "py" || fam === "hash" ? "#" : fam === "lua" ? "--" : fam === "none" || fam === "json" || fam === "css" ? null : "//";
  const block = fam === "c" || fam === "js" || fam === "rust" || fam === "go" || fam === "css" ? ["/*", "*/"] : fam === "lua" ? ["--[[", "]]"] : null;
  while (i < n) {
    const ch = text[i];
    if (block && text.startsWith(block[0], i)) {
      const e = text.indexOf(block[1], i + block[0].length); const end = e < 0 ? n : e + block[1].length;
      blank(i, end); comments.push([i, end]); i = end; continue;
    }
    if (lineComment && text.startsWith(lineComment, i) && (fam !== "hash" || i === 0 || /[\s;(]/.test(text[i - 1]))) {
      let e = text.indexOf("\n", i); if (e < 0) e = n; blank(i, e); comments.push([i, e]); i = e; continue;
    }
    if (fam === "py" && (text.startsWith('"""', i) || text.startsWith("'''", i))) {
      const q = text.substr(i, 3); const e = text.indexOf(q, i + 3); const end = e < 0 ? n : e + 3;
      if (e < 0) unclosed.push({ from: i, to: Math.min(n, i + 3), quote: q });
      blank(i + 3, Math.max(i + 3, end - 3)); i = end; continue;
    }
    const multiline = (fam === "js" && ch === "`") || (fam === "go" && ch === "`");
    if (ch === '"' || ch === "'" || multiline) {
      if (ch === "'" && fam === "rust" && !/^'(\\.|[^\\'\n])'/.test(text.slice(i, i + 12))) { i++; continue; } // lifetime
      if (ch === "'" && (fam === "hash") && /\w/.test(text[i - 1] || "")) { i++; continue; } // e.g. don't
      let j = i + 1; let closed = false;
      while (j < n) {
        const c = text[j];
        if (c === "\\" && !(fam === "go" && multiline)) { j += 2; continue; }
        if (c === ch) { closed = true; break; }
        if (c === "\n" && !multiline) break;
        if (multiline && fam === "js" && c === "$" && text[j + 1] === "{") { // template expression: skip balanced
          let d = 0; for (j += 1; j < n; j++) { if (text[j] === "{") d++; else if (text[j] === "}" && --d === 0) break; }
        }
        j++;
      }
      if (!closed) { let e = j; while (e > i && (text[e - 1] === "\r")) e--; unclosed.push({ from: i, to: e, quote: ch }); blank(i + 1, j); i = j; continue; }
      blank(i + 1, j); i = j + 1; continue;
    }
    i++;
  }
  return { code: out.join(""), unclosed, comments };
}

const OPEN = "([{", CLOSE = ")]}";
// Unmatched brackets, with fixes that close or remove them
export function bracketDiags(text: string, m: Masked, L: Lines, fam: Family): Diag[] {
  const ds: Diag[] = []; const st: { ch: string; pos: number }[] = [];
  const code = m.code;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (OPEN.includes(c)) st.push({ ch: c, pos: i });
    else if (CLOSE.includes(c)) {
      const want = OPEN[CLOSE.indexOf(c)];
      if (st.length && st[st.length - 1].ch === want) { st.pop(); continue; }
      // mismatch: is it closing something deeper in the stack (an opener left unclosed)?
      const k = st.map((s) => s.ch).lastIndexOf(want);
      if (k >= 0) {
        const lost = st[st.length - 1];
        const closer = CLOSE[OPEN.indexOf(lost.ch)];
        ds.push({ from: lost.pos, to: lost.pos + 1, severity: "error", source: "brackets", message: `'${lost.ch}' is never closed`,
          why: `The '${lost.ch}' opened here has no matching '${closer}' before the '${c}' on line ${L.lineAt(i) + 1}.`,
          fixes: [
            { label: `Insert '${closer}' before '${c}'`, changes: [{ from: i, to: i, insert: closer }] },
            { label: `Insert '${closer}' at end of line ${L.lineAt(lost.pos) + 1}`, changes: [{ from: lineEndCode(L, L.lineAt(lost.pos), m), to: lineEndCode(L, L.lineAt(lost.pos), m), insert: closer }] },
            { label: `Remove '${lost.ch}'`, changes: [{ from: lost.pos, to: lost.pos + 1, insert: "" }] },
          ] });
        st.length = k; continue;
      }
      const top = st[st.length - 1];
      const fixes = [{ label: `Remove '${c}'`, changes: [{ from: i, to: i + 1, insert: "" }] }];
      if (top) fixes.unshift({ label: `Change to '${CLOSE[OPEN.indexOf(top.ch)]}'`, changes: [{ from: i, to: i + 1, insert: CLOSE[OPEN.indexOf(top.ch)] }] });
      ds.push({ from: i, to: i + 1, severity: "error", source: "brackets", message: `Unexpected '${c}'`, why: top ? `The innermost open bracket is '${top.ch}' (line ${L.lineAt(top.pos) + 1}), which needs '${CLOSE[OPEN.indexOf(top.ch)]}'.` : `There is no open '${want}' for this '${c}' to close.`, fixes });
    }
  }
  for (const s of st) {
    const closer = CLOSE[OPEN.indexOf(s.ch)], ln = L.lineAt(s.pos);
    const fixes = [];
    let eol = lineEndCode(L, ln, m); while (eol > s.pos + 1 && (m.code[eol - 1] === ";" || m.code[eol - 1] === " ")) eol--;
    if (s.ch !== "{" || fam === "json") fixes.push({ label: `Insert '${closer}' at end of line ${ln + 1}`, changes: [{ from: eol, to: eol, insert: closer }] });
    if (s.ch === "{") {
      const ind = (L.line(ln).match(/^\s*/) || [""])[0];
      fixes.push({ label: `Insert '}' at end of file`, changes: [{ from: text.length, to: text.length, insert: (text.endsWith("\n") ? "" : "\n") + ind + "}\n" }] });
    } else fixes.push({ label: `Insert '${closer}' at end of file`, changes: [{ from: text.length, to: text.length, insert: closer }] });
    fixes.push({ label: `Remove '${s.ch}'`, changes: [{ from: s.pos, to: s.pos + 1, insert: "" }] });
    ds.push({ from: s.pos, to: s.pos + 1, severity: "error", source: "brackets", message: `'${s.ch}' is never closed`, why: `No matching '${closer}' was found after line ${ln + 1}.`, fixes });
  }
  return ds;
}

// end of a line's code, before a trailing comment
export function lineEndCode(L: Lines, ln: number, m: Masked) {
  const s = L.start(ln); let e = L.end(ln);
  const seg = m.code.slice(s, e);
  const trimmed = seg.replace(/\s+$/, "");
  return s + trimmed.length;
}

export function stringDiags(m: Masked, L: Lines): Diag[] {
  return m.unclosed.map((u) => {
    const ln = L.lineAt(u.from);
    const close = u.quote;
    const end = u.quote.length === 3 ? L.text.length : u.to;
    return {
      from: u.from, to: Math.max(u.from + 1, Math.min(end, L.end(ln))), severity: "error" as const, source: "strings",
      message: u.quote.length === 3 ? `Triple-quoted string is never closed` : `String is never closed`,
      why: u.quote.length === 3 ? `A ${close} string must end with ${close}.` : `This ${close}…${close} string reaches the end of line ${ln + 1} without its closing ${close}.`,
      fixes: [{ label: `Add closing ${close} ${u.quote.length === 3 ? "at end of file" : "at end of line"}`, changes: [{ from: end, to: end, insert: close }] }],
    };
  });
}

// identifiers in masked code with positions
export function* idents(code: string): Generator<[string, number]> {
  const re = /[A-Za-z_$][\w$]*/g; let m: RegExpExecArray | null;
  while ((m = re.exec(code))) { if (m.index > 0 && /[\d]/.test(code[m.index - 1]) ) continue; yield [m[0], m.index]; }
}
