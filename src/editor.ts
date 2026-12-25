import { EditorState, Compartment, Extension } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightSpecialChars, drawSelection, dropCursor,
  rectangularSelection, crosshairCursor, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { foldGutter, indentOnInput, syntaxHighlighting, bracketMatching, foldKeymap, HighlightStyle, indentUnit } from "@codemirror/language";
import { searchKeymap, highlightSelectionMatches, search } from "@codemirror/search";
import { autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { lintGutter, linter, lintKeymap, Diagnostic as CMDiag } from "@codemirror/lint";
import { tags as t } from "@lezer/highlight";
import { LANGS } from "./languages";
import { bioHighlighter } from "./bio/highlight";
import type { Diag } from "./diag/types";

export const langComp = new Compartment(), lintComp = new Compartment(), themeComp = new Compartment(), wrapComp = new Compartment(), bioComp = new Compartment();

const darkStyle = HighlightStyle.define([
  { tag: t.keyword, color: "#c792ea" }, { tag: [t.controlKeyword, t.moduleKeyword], color: "#c792ea", fontWeight: "600" },
  { tag: [t.name, t.deleted, t.character, t.macroName], color: "#e6edf3" }, { tag: [t.propertyName], color: "#82aaff" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: "#82aaff" },
  { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: "#ffcb6b" }, { tag: [t.definition(t.name), t.separator], color: "#e6edf3" },
  { tag: [t.typeName, t.className, t.changed, t.annotation, t.modifier, t.self, t.namespace], color: "#ffcb6b" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "#f78c6c" }, { tag: [t.operator, t.operatorKeyword], color: "#89ddff" },
  { tag: [t.url, t.escape, t.regexp, t.link, t.special(t.string)], color: "#89ddff" }, { tag: [t.meta, t.comment], color: "#6b7891", fontStyle: "italic" },
  { tag: t.string, color: "#c3e88d" }, { tag: t.heading, color: "#82aaff", fontWeight: "700" }, { tag: t.invalid, color: "#ff5370" },
  { tag: t.tagName, color: "#f07178" }, { tag: t.attributeName, color: "#ffcb6b" }, { tag: t.processingInstruction, color: "#c792ea" },
]);
const lightStyle = HighlightStyle.define([
  { tag: t.keyword, color: "#8e24aa" }, { tag: [t.controlKeyword, t.moduleKeyword], color: "#8e24aa", fontWeight: "600" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "#1565c0" }, { tag: [t.propertyName], color: "#1e63b0" },
  { tag: [t.typeName, t.className, t.namespace, t.annotation, t.self], color: "#b26a00" }, { tag: [t.number, t.bool, t.null, t.atom], color: "#d84315" },
  { tag: [t.operator, t.operatorKeyword], color: "#0277bd" }, { tag: [t.meta, t.comment], color: "#8a93a6", fontStyle: "italic" },
  { tag: t.string, color: "#2e7d32" }, { tag: t.heading, color: "#1565c0", fontWeight: "700" }, { tag: t.invalid, color: "#d50000" },
  { tag: t.tagName, color: "#c62828" }, { tag: t.attributeName, color: "#b26a00" },
]);
const darkTheme = EditorView.theme({
  "&": { color: "#e6edf3", backgroundColor: "var(--ed-bg)", height: "100%" },
  ".cm-content": { caretColor: "#7fdbff", fontFamily: "var(--mono)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#7fdbff", borderLeftWidth: "2px" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": { backgroundColor: "#264f78 !important" },
  ".cm-gutters": { backgroundColor: "var(--ed-bg)", color: "#4b566b", border: "none" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "#c9d1d9" },
  ".cm-activeLine": { backgroundColor: "rgba(130,170,255,0.06)" },
  ".cm-selectionMatch": { backgroundColor: "rgba(127,219,255,0.15)" },
  ".cm-matchingBracket": { backgroundColor: "rgba(127,219,255,0.25)", outline: "1px solid rgba(127,219,255,0.5)" },
  ".cm-tooltip": { backgroundColor: "#161b26", border: "1px solid #2a3245", color: "#e6edf3" },
  ".cm-panels": { backgroundColor: "#121722", color: "#e6edf3" },
  ".cm-foldPlaceholder": { backgroundColor: "#2a3245", border: "none", color: "#9aa4b8" },
}, { dark: true });
const lightTheme = EditorView.theme({
  "&": { color: "#1d2433", backgroundColor: "var(--ed-bg)", height: "100%" },
  ".cm-content": { caretColor: "#1565c0", fontFamily: "var(--mono)" },
  ".cm-gutters": { backgroundColor: "var(--ed-bg)", color: "#a0a8b8", border: "none" },
  ".cm-activeLine": { backgroundColor: "rgba(21,101,192,0.05)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "#1d2433" },
}, { dark: false });
export function themeExt(dark: boolean): Extension { return dark ? [darkTheme, syntaxHighlighting(darkStyle)] : [lightTheme, syntaxHighlighting(lightStyle)]; }

export function langExt(lang: string): Extension {
  const l = LANGS[lang];
  try { return l && l.cm ? l.cm() : []; } catch { return []; }
}

export function toCM(ds: Diag[]): CMDiag[] {
  return ds.map((d) => ({
    from: d.from, to: d.to, severity: d.severity, source: d.source, message: d.message,
    actions: d.fixes.slice(0, 4).map((f) => ({ name: f.label, apply: (view: EditorView) => view.dispatch({ changes: f.changes, userEvent: "input.fix" }) })),
  }));
}

export interface StateOpts { text: string; lang: string; dark: boolean; wrap: boolean; huge: boolean; lintSource: (view: EditorView) => Promise<CMDiag[]> }
export function makeState(o: StateOpts, extra: Extension[]): EditorState {
  const bio = LANGS[o.lang]?.bio;
  const base: Extension[] = [
    lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(), drawSelection(), dropCursor(),
    EditorState.allowMultipleSelections.of(true), rectangularSelection(), crosshairCursor(), highlightActiveLine(),
    search({ top: true }), keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, ...lintKeymap, indentWithTab]),
    indentUnit.of("    "), EditorState.tabSize.of(4),
  ];
  if (!o.huge) base.push(foldGutter(), indentOnInput(), bracketMatching(), closeBrackets(), autocompletion(), highlightSelectionMatches());
  return EditorState.create({
    doc: o.text,
    extensions: [
      base,
      langComp.of(o.huge && !bio ? [] : langExt(o.lang)),
      bioComp.of(bio ? bioHighlighter(bio) : []),
      themeComp.of(themeExt(o.dark)),
      wrapComp.of(o.wrap ? EditorView.lineWrapping : []),
      lintGutter(),
      lintComp.of(o.huge && !bio ? [] : linter(o.lintSource, { delay: bio ? 800 : 350 })),
      ...extra,
    ],
  });
}
