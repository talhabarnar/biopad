import { Diag, Fix, Lines, closest } from "./types";
import { Masked, lineEndCode } from "./scan";

const KW: Record<string, string[]> = {
  java: ["public", "private", "protected", "class", "interface", "static", "void", "int", "long", "double", "float", "boolean", "char", "byte", "short",
    "String", "return", "import", "package", "new", "final", "if", "else", "for", "while", "switch", "case", "break", "continue", "try", "catch", "finally",
    "throw", "throws", "extends", "implements", "abstract", "System", "Math", "Scanner", "ArrayList", "HashMap", "List", "Map", "Integer", "Override", "this", "super", "null", "true", "false"],
  cpp: ["include", "define", "int", "void", "return", "using", "namespace", "class", "struct", "template", "typename", "const", "if", "else", "for", "while",
    "switch", "case", "break", "continue", "public", "private", "protected", "virtual", "static", "double", "float", "char", "bool", "long", "unsigned", "auto",
    "std", "cout", "cin", "cerr", "endl", "string", "vector", "printf", "scanf", "main", "nullptr", "true", "false", "sizeof", "delete", "new"],
  c: ["include", "define", "int", "void", "return", "struct", "typedef", "const", "if", "else", "for", "while", "switch", "case", "break", "continue", "static",
    "double", "float", "char", "long", "unsigned", "printf", "scanf", "malloc", "free", "sizeof", "main", "NULL", "strlen", "strcpy", "fopen", "fclose", "fprintf"],
  csharp: ["using", "namespace", "class", "public", "private", "static", "void", "int", "string", "bool", "return", "new", "if", "else", "for", "foreach", "while",
    "Console", "WriteLine", "ReadLine", "var", "true", "false", "null", "List", "Dictionary"],
  javascript: ["function", "const", "let", "var", "return", "import", "export", "class", "if", "else", "for", "while", "async", "await", "new", "this",
    "console", "document", "window", "require", "module", "true", "false", "null", "undefined", "typeof", "instanceof", "JSON", "Math", "Promise", "setTimeout"],
  go: ["package", "import", "func", "return", "var", "const", "type", "struct", "interface", "if", "else", "for", "range", "switch", "case", "defer", "go", "chan", "fmt", "Println", "Printf", "make", "append", "len"],
  rust: ["fn", "let", "mut", "return", "use", "mod", "pub", "struct", "enum", "impl", "trait", "if", "else", "for", "while", "loop", "match", "println", "String", "Vec", "Option", "Some", "None", "Ok", "Err", "self", "Self"],
};
KW.typescript = [...KW.javascript, "interface", "type", "string", "number", "boolean", "readonly", "enum", "implements"];
KW.tsx = KW.typescript;
const MEMBERS: Record<string, string[]> = {
  java: ["println", "print", "printf", "format", "length", "charAt", "substring", "equals", "equalsIgnoreCase", "add", "size", "get", "put", "contains", "containsKey",
    "nextInt", "nextLine", "next", "nextDouble", "parseInt", "parseDouble", "toString", "valueOf", "isEmpty", "remove", "indexOf", "split", "trim", "toUpperCase", "toLowerCase", "sqrt", "pow", "abs", "max", "min", "random", "out", "err"],
  javascript: ["log", "error", "warn", "push", "pop", "shift", "unshift", "forEach", "map", "filter", "reduce", "find", "includes", "indexOf", "slice", "splice",
    "join", "split", "length", "getElementById", "querySelector", "querySelectorAll", "addEventListener", "createElement", "appendChild", "toString", "parse",
    "stringify", "then", "catch", "keys", "values", "entries", "trim", "replace", "toFixed", "floor", "ceil", "round", "random"],
  cpp: ["push_back", "pop_back", "size", "begin", "end", "length", "substr", "find", "insert", "erase", "clear", "empty", "front", "back", "at", "c_str", "emplace_back", "count", "sort"],
  csharp: ["WriteLine", "Write", "ReadLine", "Add", "Remove", "Count", "Length", "ToString", "Parse", "Contains", "Substring", "Split", "Trim", "ToUpper", "ToLower"],
  go: ["Println", "Printf", "Sprintf", "Print", "Errorf", "Atoi", "Itoa"],
  rust: ["unwrap", "expect", "push", "len", "iter", "map", "collect", "clone", "to_string", "as_str", "is_empty", "contains", "insert", "get", "split", "trim"],
};
MEMBERS.typescript = MEMBERS.javascript; MEMBERS.tsx = MEMBERS.javascript; MEMBERS.c = MEMBERS.cpp;

const INCLUDES_CPP: [RegExp, string][] = [
  [/\b(cout|cin|cerr|endl)\b/, "iostream"], [/\bvector\s*</, "vector"], [/\b(std::)?string\b/, "string"], [/\bmap\s*</, "map"],
  [/\bunordered_map\s*</, "unordered_map"], [/\bset\s*</, "set"], [/\b(sort|reverse|max_element|min_element|find_if)\s*\(/, "algorithm"],
  [/\b(sqrt|pow|fabs|floor|ceil|sin|cos)\s*\(/, "cmath"], [/\b(printf|scanf|fopen)\s*\(/, "cstdio"], [/\b(strlen|strcpy|strcmp|memset)\s*\(/, "cstring"],
  [/\b(ifstream|ofstream|fstream)\b/, "fstream"], [/\b(stringstream|istringstream|ostringstream)\b/, "sstream"], [/\b(queue|priority_queue)\s*</, "queue"], [/\bstack\s*</, "stack"],
];
const INCLUDES_C: [RegExp, string][] = [
  [/\b(printf|scanf|fopen|fprintf|puts|getchar)\s*\(/, "stdio.h"], [/\b(malloc|free|calloc|realloc|exit|atoi)\s*\(/, "stdlib.h"],
  [/\b(strlen|strcpy|strcmp|strcat|memset|memcpy)\s*\(/, "string.h"], [/\b(sqrt|pow|fabs|floor|ceil)\s*\(/, "math.h"], [/\bbool\b/, "stdbool.h"],
];
const STD_NAMES = ["cout", "cin", "cerr", "endl", "string", "vector", "map", "set", "unordered_map", "sort", "swap", "max", "min", "pair", "make_pair", "getline", "to_string", "stoi"];

function lineOf(L: Lines, pos: number) { return L.lineAt(pos); }
function insertInclude(text: string, L: Lines, header: string): Fix {
  // after the last #include, or at the top
  let at = 0; for (let i = 0; i < L.count; i++) if (/^\s*#\s*include/.test(L.line(i))) at = L.end(i) + 1;
  const ins = `#include <${header}>\n`;
  return { label: `Add #include <${header}>`, changes: [{ from: Math.min(at, text.length), to: Math.min(at, text.length), insert: at > text.length ? "\n" + ins : ins }] };
}

export function clikeDiags(lang: string, text: string, m: Masked, L: Lines, tsErrLines: Set<number> | null, fileName?: string): Diag[] {
  const ds: Diag[] = []; const code = m.code;
  const semis = lang === "java" || lang === "c" || lang === "cpp" || lang === "csharp" || lang === "php" || lang === "dart" || lang === "rust";
  // ---------- missing semicolons (confirmed by the parser when available)
  if (semis) {
    let depth = 0; // paren depth
    const lineDepth: number[] = [];
    for (let ln = 0; ln < L.count; ln++) {
      lineDepth[ln] = depth;
      for (const c of code.slice(L.start(ln), L.end(ln))) { if (c === "(" || c === "[") depth++; else if (c === ")" || c === "]") depth = Math.max(0, depth - 1); }
    }
    for (let ln = 0; ln < L.count; ln++) {
      const raw = code.slice(L.start(ln), L.end(ln)); const t = raw.trim();
      if (!t || /^[#@*]/.test(t) || /^(\/\/|\/\*)/.test(t)) continue;
      const endDepth = ln + 1 < L.count ? lineDepth[ln + 1] : 0;
      if (endDepth !== 0) continue;
      if (/[;{},(\[:?=+\-*/%<>!&|.\\^~]$/.test(t)) continue;
      if (/^(if|for|while|else|do|switch|try|catch|finally|case|default|template|namespace|extern|public:|private:|protected:)\b/.test(t)) continue;
      if (/^(public|private|protected|static|final|abstract|class|interface|enum|struct|impl|fn|pub|union)\b.*[^)]$/.test(t) && !/=/.test(t)) continue;
      if (/\)\s*(const|override|noexcept|throws\s+[\w, .]+)?\s*$/.test(t) && /^[\w<>,:*&\s\[\].]+\s+[\w:~]+\s*\(.*\)/.test(t) && !/=/.test(t)) {
        // looks like a function header
        let nx = ln + 1; while (nx < L.count && !code.slice(L.start(nx), L.end(nx)).trim()) nx++;
        if (nx >= L.count || /^\s*[{:]/.test(code.slice(L.start(nx), L.end(nx)))) continue;
      }
      let nx = ln + 1; while (nx < L.count && !code.slice(L.start(nx), L.end(nx)).trim()) nx++;
      const next = nx < L.count ? code.slice(L.start(nx), L.end(nx)).trim() : "";
      if (/^[{.?:)\]]|^(&&|\|\||\+|-|\*|\/|<<|>>|=|else\b|catch\b|finally\b|while\b.*;\s*$)/.test(next)) continue;
      if (lang === "rust" && (/^\}/.test(next) || /^(fn|pub|impl|struct|enum|use|mod)\b/.test(t))) continue; // tail expressions
      if (tsErrLines && !tsErrLines.has(ln) && !tsErrLines.has(nx)) continue;
      const at = lineEndCode(L, ln, m);
      ds.push({ from: Math.max(L.start(ln), at - 1), to: at, severity: "error", source: lang, message: "Missing ';' at end of statement", why: "Each statement must end with a semicolon.",
        fixes: [{ label: "Insert ';'", changes: [{ from: at, to: at, insert: ";" }] }] });
    }
  }
  // ---------- assignment in a condition
  for (const mm of code.matchAll(/\b(if|while)\s*\(([^()]*?[\w\])]\s*)=(?![=])([^=][^()]*)\)/g)) {
    if (/[!<>=+\-*/%&|^]$/.test(mm[2].trim())) continue;
    const at = mm.index! + mm[0].indexOf("(") + 1 + mm[2].length;
    ds.push({ from: at, to: at + 1, severity: lang === "java" || lang === "csharp" ? "error" : "warning", source: lang, message: "Assignment '=' inside a condition", why: "Did you mean to compare? '==' compares, '=' assigns.",
      fixes: [{ label: "Change to '=='", changes: [{ from: at, to: at + 1, insert: lang.startsWith("ty") || lang === "javascript" || lang === "tsx" ? "===" : "==" }] }, { label: "Keep it (wrap in extra parentheses)", changes: [{ from: mm.index! + mm[0].indexOf("(") + 1, to: mm.index! + mm[0].indexOf("(") + 1, insert: "(" }, { from: mm.index! + mm[0].length - 1, to: mm.index! + mm[0].length - 1, insert: ")" }] }] });
  }
  // ---------- language specific
  if (lang === "java") javaRules(text, code, L, ds, fileName);
  if (lang === "cpp" || lang === "c") cRules(lang, text, code, L, ds);
  if (lang === "javascript" || lang === "typescript" || lang === "tsx") {
    for (const mm of code.matchAll(/[^=!<>]==(?!=)/g)) {
      const at = mm.index! + 1;
      ds.push({ from: at, to: at + 2, severity: "info", source: lang, message: "Loose equality '=='", why: "'==' converts types before comparing ('0' == 0 is true). '===' is stricter.",
        fixes: [{ label: "Change to '==='", changes: [{ from: at, to: at + 2, insert: "===" }] }] });
    }
  }
  // ---------- misspelled keywords / API names
  const kw = KW[lang] || [];
  const mem = MEMBERS[lang] || [];
  if (kw.length || mem.length) {
    const declared = new Set<string>();
    for (const mm of code.matchAll(/\b([A-Za-z_]\w*)\b/g)) declared.add(mm[1]);
    const counts = new Map<string, number>();
    for (const mm of code.matchAll(/\b([A-Za-z_]\w*)\b/g)) counts.set(mm[1], (counts.get(mm[1]) || 0) + 1);
    const seen = new Set<number>();
    // first word of a statement, or a called name, or a type before a variable
    for (const mm of code.matchAll(/(^|[;{}(\s])([A-Za-z_]\w*)(?=\s*[(<.]|\s+[A-Za-z_*&])/gm)) {
      const w = mm[2]; const at = mm.index! + mm[1].length;
      if (kw.includes(w) || w.length < 4 || (counts.get(w) || 0) > 2) continue;
      if (/\b(class|struct|interface|enum|new|def|function|fn|func|type)\s+$/.test(code.slice(Math.max(0, at - 12), at))) continue;
      if (/^\s*[A-Za-z_][\w<>,\s]*\s+$/.test(code.slice(L.start(L.lineAt(at)), at)) && !/^\s*(return|else)\s+$/.test(code.slice(L.start(L.lineAt(at)), at))) continue; // a name being declared
      const sug = closest(w, kw);
      if (sug && !declared.has(sug + "_")) { seen.add(at); ds.push({ from: at, to: at + w.length, severity: "error", source: lang, message: `Unknown name '${w}'. Did you mean '${sug}'?`, fixes: [{ label: `Change to '${sug}'`, changes: [{ from: at, to: at + w.length, insert: sug }] }] }); }
    }
    for (const mm of code.matchAll(/(\.|::|->)([A-Za-z_]\w*)\b/g)) {
      const w = mm[2]; const at = mm.index! + mm[1].length;
      if (mem.includes(w) || kw.includes(w) || w.length < 4 || (counts.get(w) || 0) > 1) continue;
      const sug = closest(w, mem);
      if (sug) ds.push({ from: at, to: at + w.length, severity: "error", source: lang, message: `Unknown member '${w}'. Did you mean '${sug}'?`, fixes: [{ label: `Change to '${sug}'`, changes: [{ from: at, to: at + w.length, insert: sug }] }] });
    }
  }
  return ds;
}

function javaRules(text: string, code: string, L: Lines, ds: Diag[], fileName?: string) {
  // System.out typos
  for (const mm of code.matchAll(/\bSystem\s*\.\s*(\w+)\s*\.\s*(\w+)/g)) {
    const stream = mm[1], meth = mm[2]; const sAt = mm.index! + mm[0].indexOf(stream, 6); const mAt = mm.index! + mm[0].lastIndexOf(meth);
    if (!["out", "err", "in"].includes(stream)) {
      const sug = closest(stream, ["out", "err"]) || "out";
      ds.push({ from: sAt, to: sAt + stream.length, severity: "error", source: "java", message: `System has no field '${stream}'`, fixes: [{ label: `Change to 'System.${sug}'`, changes: [{ from: sAt, to: sAt + stream.length, insert: sug }] }] });
    }
    const ok = ["println", "print", "printf", "format", "flush", "write", "read", "close"];
    if (!ok.includes(meth)) {
      const sug = closest(meth, ok) || "println";
      ds.push({ from: mAt, to: mAt + meth.length, severity: "error", source: "java", message: `Unknown method '${meth}'. Did you mean '${sug}'?`, fixes: [{ label: `Change to '${sug}'`, changes: [{ from: mAt, to: mAt + meth.length, insert: sug }] }, ...(sug !== "println" ? [{ label: "Change to 'println'", changes: [{ from: mAt, to: mAt + meth.length, insert: "println" }] }] : [])] });
    }
  }
  // lowercase string type
  for (const mm of code.matchAll(/(^|[(,;{\s])(string)(\s*(\[\])?\s+[A-Za-z_]\w*\s*[=;,)])/gm)) {
    const at = mm.index! + mm[1].length;
    ds.push({ from: at, to: at + 6, severity: "error", source: "java", message: "'string' is not a Java type. Use 'String'", why: "Java class names are case sensitive.", fixes: [{ label: "Change to 'String'", changes: [{ from: at, to: at + 6, insert: "String" }] }] });
  }
  for (const mm of code.matchAll(/(^|[(,;{\s])(bool)(\s+[A-Za-z_]\w*\s*[=;,)])/gm)) {
    const at = mm.index! + mm[1].length;
    ds.push({ from: at, to: at + 4, severity: "error", source: "java", message: "'bool' is not a Java type. Use 'boolean'", fixes: [{ label: "Change to 'boolean'", changes: [{ from: at, to: at + 4, insert: "boolean" }] }] });
  }
  // comparing strings with ==
  const strVars = new Set<string>(); for (const mm of code.matchAll(/\b[Ss]tring\s+(\w+)/g)) strVars.add(mm[1]);
  for (const mm of code.matchAll(/(\b\w+\b|"[^"\n]*")\s*(==|!=)\s*(\b\w+\b|"[^"\n]*")/g)) {
    const s = mm.index!, e = s + mm[0].length; const g = mm[0];
    const ia = 0, ib = g.lastIndexOf(mm[3]);
    const a = text.slice(s + ia, s + ia + mm[1].length), b = text.slice(s + ib, s + ib + mm[3].length);
    const isStr = (x: string) => x.startsWith('"') || strVars.has(x);
    if (!(isStr(a) && isStr(b))) continue;
    if (a === "null" || b === "null") continue;
    const neg = mm[2] === "!=";
    const left = a.startsWith('"') ? b : a, right = a.startsWith('"') ? a : b;
    ds.push({ from: s, to: e, severity: "warning", source: "java", message: `Strings compared with '${mm[2]}'`, why: "'==' checks if both are the same object, not the same text. Use .equals().",
      fixes: [{ label: `Use ${neg ? "!" : ""}${left}.equals(${right})`, changes: [{ from: s, to: e, insert: `${neg ? "!" : ""}${left}.equals(${right})` }] },
              { label: `Use Objects.equals(${a}, ${b})`, changes: [{ from: s, to: e, insert: `${neg ? "!" : ""}java.util.Objects.equals(${a}, ${b})` }] }] });
  }
  // public class name must match the file name
  const pc = /\bpublic\s+(?:final\s+|abstract\s+)*class\s+(\w+)/.exec(code);
  if (pc && fileName && /\.java$/i.test(fileName)) {
    const want = fileName.replace(/\.java$/i, "").split(/[\\/]/).pop()!;
    if (want && pc[1] !== want && /^[A-Za-z_]\w*$/.test(want)) {
      const at = pc.index! + pc[0].length - pc[1].length;
      ds.push({ from: at, to: at + pc[1].length, severity: "error", source: "java", message: `Public class '${pc[1]}' must be in a file named ${pc[1]}.java`,
        fixes: [{ label: `Rename class to '${want}'`, changes: [...code.matchAll(new RegExp(`\\b${pc[1]}\\b`, "g"))].map((x) => ({ from: x.index!, to: x.index! + pc[1].length, insert: want })) },
                { label: "Remove 'public'", changes: [{ from: pc.index!, to: pc.index! + 7, insert: "" }] }] });
    }
  }
  // main method signature
  const mm2 = /\bstatic\s+void\s+main\s*\(\s*(\w+)(\s*\[\s*\])?\s+(\w+)\s*\)/.exec(code);
  if (mm2 && (mm2[1] !== "String" || !mm2[2])) {
    const s = mm2.index! + mm2[0].indexOf("(") + 1, e = mm2.index! + mm2[0].length - 1;
    ds.push({ from: s, to: e, severity: "warning", source: "java", message: "main should take (String[] args)", fixes: [{ label: "Change to (String[] args)", changes: [{ from: s, to: e, insert: `String[] ${mm2[3]}` }] }] });
  }
}

function cRules(lang: string, text: string, code: string, L: Lines, ds: Diag[]) {
  const includes = new Set([...text.matchAll(/#\s*include\s*[<"]([^>"]+)[>"]/g)].map((x) => x[1]));
  const hasUsingStd = /using\s+namespace\s+std\s*;/.test(code);
  // old-style headers
  for (const mm of text.matchAll(/#\s*include\s*<(iostream|fstream|string|vector)\.h>/g)) {
    const at = mm.index! + mm[0].indexOf("<");
    ds.push({ from: at, to: at + mm[1].length + 4, severity: "error", source: lang, message: `<${mm[1]}.h> is pre-standard C++`, fixes: [{ label: `Change to <${mm[1]}>`, changes: [{ from: at, to: at + mm[1].length + 4, insert: `<${mm[1]}>` }] }] });
  }
  // missing includes
  const table = lang === "cpp" ? INCLUDES_CPP : INCLUDES_C;
  for (const [re, h] of table) {
    if (includes.has(h) || (lang === "cpp" && (includes.has(h.replace(/^c/, "") + ".h") || includes.has("bits/stdc++.h")))) continue;
    const mm = re.exec(code); if (!mm) continue;
    if (h === "string" && (includes.has("iostream") || !/\bstd::string\b|\bstring\s+\w/.test(code))) continue;
    if (h === "stdbool.h" && lang !== "c") continue;
    const at = mm.index!;
    ds.push({ from: at, to: at + mm[0].replace(/[\s(<]+$/, "").length, severity: "error", source: lang, message: `'${mm[0].replace(/[\s(<]+$/, "")}' needs #include <${h}>`, why: `This name is declared in the <${h}> header.`, fixes: [insertInclude(text, L, h)] });
  }
  if (lang === "cpp" && !hasUsingStd) {
    let usingFixAdded = false; const reported = new Set<string>();
    for (const mm of code.matchAll(new RegExp(`(^|[^:\\w.>])(${STD_NAMES.join("|")})\\b`, "gm"))) {
      const w = mm[2]; const at = mm.index! + mm[1].length;
      if (reported.has(w) || /^\s*#/.test(code.slice(L.start(L.lineAt(at)), at))) continue;
      if (new RegExp(`\\b(int|void|auto|double|char|bool|string)\\s+${w}\\b|\\b${w}\\s*=`).test(code) && !["cout", "cin", "endl", "cerr"].includes(w)) continue;
      if (w === "max" || w === "min" || w === "swap") continue;
      const fixes: Fix[] = [{ label: `Change to 'std::${w}'`, changes: [{ from: at, to: at, insert: "std::" }] }];
      {
        let pos = 0; for (let i = 0; i < L.count; i++) if (/^\s*#\s*include/.test(L.line(i))) pos = L.end(i) + 1;
        fixes.push({ label: "Add 'using namespace std;'", changes: [{ from: Math.min(pos, text.length), to: Math.min(pos, text.length), insert: "using namespace std;\n" }] });
        const all = [...code.matchAll(new RegExp(`(^|[^:\\w.>])(${STD_NAMES.filter((x) => !["max", "min", "swap"].includes(x)).join("|")})\\b`, "gm"))].filter((x) => !/^\s*#/.test(code.slice(L.start(L.lineAt(x.index!)), x.index!))).map((x) => x.index! + x[1].length);
        if (all.length > 1) fixes.push({ label: `Prefix all ${all.length} uses with std::`, changes: all.map((p) => ({ from: p, to: p, insert: "std::" })) });
      }
      if (!["cout", "cin", "endl", "cerr", "string", "vector", "map"].includes(w)) continue;
      reported.add(w); usingFixAdded = true;
      const n = [...code.matchAll(new RegExp(`(^|[^:\\w.>])${w}\\b`, "gm"))].length;
      ds.push({ from: at, to: at + w.length, severity: "error", source: lang, message: `'${w}' was not declared in this scope${n > 1 ? ` (used ${n} times)` : ""}`, why: `'${w}' lives in the std namespace.`, fixes });
    }
  }
  // stream operator direction
  for (const mm of code.matchAll(/\b(std::)?(cout|cerr)\s*(>>)/g)) {
    const at = mm.index! + mm[0].length - 2; ds.push({ from: at, to: at + 2, severity: "error", source: lang, message: "Output streams use '<<'", fixes: [{ label: "Change to '<<'", changes: [{ from: at, to: at + 2, insert: "<<" }] }] });
  }
  for (const mm of code.matchAll(/\b(std::)?cin\s*(<<)/g)) {
    const at = mm.index! + mm[0].length - 2; ds.push({ from: at, to: at + 2, severity: "error", source: lang, message: "Input streams use '>>'", fixes: [{ label: "Change to '>>'", changes: [{ from: at, to: at + 2, insert: ">>" }] }] });
  }
  // class / struct missing trailing ';'
  for (const mm of code.matchAll(/\b(class|struct|enum|union)\s+\w+[^;{()]*\{/g)) {
    let d = 0, i = mm.index! + mm[0].length - 1;
    for (; i < code.length; i++) { if (code[i] === "{") d++; else if (code[i] === "}" && --d === 0) break; }
    if (i >= code.length) continue;
    const rest = code.slice(i + 1);
    if (!/^\s*([A-Za-z_]\w*\s*(=[^;]*)?[;,]|;|\*|\[)/.test(rest) && /\S/.test(rest.slice(0, 400)) || !/\S/.test(rest) && !/;/.test(rest)) {
      ds.push({ from: i, to: i + 1, severity: "error", source: lang, message: `Missing ';' after ${mm[1]} definition`, why: `In C/C++ a ${mm[1]} definition ends with '};'.`, fixes: [{ label: "Insert ';'", changes: [{ from: i + 1, to: i + 1, insert: ";" }] }] });
    }
  }
  if (lang === "cpp") {
    const vm = /\bvoid\s+main\s*\(/.exec(code);
    if (vm) ds.push({ from: vm.index!, to: vm.index! + 4, severity: "warning", source: lang, message: "main must return int", fixes: [{ label: "Change to 'int main'", changes: [{ from: vm.index!, to: vm.index! + 4, insert: "int" }] }] });
  }
}
