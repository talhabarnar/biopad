// Lazy tree-sitter (WASM) loader: one parser per grammar, loaded on first use.
import Parser from "web-tree-sitter";
import { Diag, Lines } from "./types";

let ready: Promise<void> | null = null;
const langs = new Map<string, Promise<any>>();
const base = new URL("./", document.baseURI).href;

function init() {
  if (!ready) ready = Parser.init({ locateFile: (f: string) => base + f });
  return ready;
}
export async function parserFor(grammar: string): Promise<any | null> {
  try {
    await init();
    if (!langs.has(grammar)) langs.set(grammar, Parser.Language.load(`${base}grammars/tree-sitter-${grammar}.wasm`));
    const lang = await langs.get(grammar);
    const p = new Parser(); p.setLanguage(lang); return p;
  } catch (e) { console.warn("tree-sitter unavailable for", grammar, e); return null; }
}

const parsers = new Map<string, any>();
export async function parse(grammar: string, text: string): Promise<any | null> {
  let p = parsers.get(grammar);
  if (!p) { p = await parserFor(grammar); if (!p) return null; parsers.set(grammar, p); }
  return p.parse(text);
}

export interface TSErr { from: number; to: number; missing?: string; text: string }
export function syntaxErrors(tree: any, text: string): TSErr[] {
  const out: TSErr[] = [];
  const byteToChar = makeByteMap(text);
  const walk = (n: any) => {
    if (!n.hasError() && !n.isMissing()) return;
    if (n.isMissing()) { const at = byteToChar(n.startIndex); out.push({ from: at, to: at, missing: n.type, text: "" }); return; }
    if (n.type === "ERROR") {
      const from = byteToChar(n.startIndex), to = byteToChar(n.endIndex);
      out.push({ from, to, text: text.slice(from, to) });
      // still descend: there may be MISSING nodes inside
    }
    for (let i = 0; i < n.childCount; i++) walk(n.child(i));
  };
  walk(tree.rootNode);
  return out;
}

// tree-sitter reports UTF-8 byte offsets; editor offsets are UTF-16 code units
function makeByteMap(text: string) {
  let ascii = true;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 127) { ascii = false; break; }
  if (ascii) return (b: number) => b;
  const enc = new TextEncoder(); const map: number[] = [];
  let b = 0;
  for (let i = 0; i < text.length; i++) {
    const cp = text.codePointAt(i)!; const len = enc.encode(String.fromCodePoint(cp)).length;
    for (let k = 0; k < len; k++) map[b + k] = i;
    b += len; if (cp > 0xffff) i++;
  }
  map[b] = text.length;
  return (x: number) => map[x] ?? text.length;
}

export function tsDiags(errs: TSErr[], L: Lines): Diag[] {
  return errs.map((e) => {
    if (e.missing) {
      const ins = /^[^\w]+$/.test(e.missing) ? e.missing : null;
      // put a missing ';' right after the previous token, not at the next one
      let at = e.from; while (at > 0 && /\s/.test(L.text[at - 1])) at--;
      return { from: Math.max(0, at - 1), to: at, severity: "error" as const, source: "syntax",
        message: ins ? `Missing '${ins}'` : `Missing ${e.missing}`, why: `The parser expected ${ins ? `'${ins}'` : e.missing} here.`,
        fixes: ins ? [{ label: `Insert '${ins}'`, changes: [{ from: at, to: at, insert: ins }] }] : [] };
    }
    const ln = L.lineAt(e.from);
    const to = Math.min(e.to, L.end(ln)) > e.from ? Math.min(e.to, L.end(ln)) : Math.min(e.from + 1, L.text.length);
    const snippet = e.text.trim().split("\n")[0].slice(0, 40);
    return { from: e.from, to, severity: "error" as const, source: "syntax", message: snippet ? `Syntax error near '${snippet}'` : "Syntax error", fixes: [] };
  });
}

// functions / classes for the Outline view
export interface Sym { name: string; kind: string; line: number; depth: number }
const SYM_TYPES: Record<string, string> = {
  function_definition: "function", function_declaration: "function", method_declaration: "method", method_definition: "method",
  class_definition: "class", class_declaration: "class", class_specifier: "class", struct_specifier: "struct", interface_declaration: "interface",
  enum_declaration: "enum", enum_specifier: "enum", function_item: "function", impl_item: "impl", struct_item: "struct", enum_item: "enum",
  trait_item: "trait", constructor_declaration: "constructor", namespace_definition: "namespace", arrow_function: "",
  method: "method", class: "class", module: "module", function: "function", type_declaration: "type",
};
export function outline(tree: any, text: string): Sym[] {
  const out: Sym[] = []; const byteToChar = makeByteMap(text);
  const L = new Lines(text);
  const nameOf = (n: any): string | null => {
    const f = n.childForFieldName && (n.childForFieldName("name") || n.childForFieldName("declarator"));
    if (f) {
      let d = f; while (d && d.childForFieldName && d.childForFieldName("declarator")) d = d.childForFieldName("declarator");
      const t = (d || f).text; return t.split("(")[0].trim().slice(0, 60);
    }
    return null;
  };
  const walk = (n: any, depth: number) => {
    const k = SYM_TYPES[n.type];
    let d = depth;
    if (k) { const nm = nameOf(n); if (nm) { out.push({ name: nm, kind: k, line: L.lineAt(byteToChar(n.startIndex)), depth }); d++; } }
    if (out.length > 5000) return;
    for (let i = 0; i < n.namedChildCount; i++) walk(n.namedChild(i), d);
  };
  walk(tree.rootNode, 0);
  return out;
}
