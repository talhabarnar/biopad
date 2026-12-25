import "./styles.css";
import { EditorView } from "@codemirror/view";
import { EditorState, Transaction } from "@codemirror/state";
import { setDiagnostics, forceLinting } from "@codemirror/lint";
import { makeState, toCM, langComp, langExt, bioComp, lintComp, themeComp, themeExt, wrapComp } from "./editor";
import { LANGS, langFromName, sniff } from "./languages";
import { bioHighlighter } from "./bio/highlight";
import { renderViz } from "./bio/views";
import { analyze, Diag, Sym } from "./diag";
import { parseDeep } from "./diag/deep";
import { isTauri, openFiles, openFolder, readPath, writePath, saveAs, baseName, startupFiles, detectTools, deepCheck, ToolInfo } from "./platform";
import { SAMPLES } from "./samples";
import { linter } from "@codemirror/lint";
import { StepsPanel } from "./nl/panel";
import { explain, stepsForTranslation, SrcLang } from "./nl/reverse";
import { compile, LANG_NAMES } from "./nl/engine";

export const STEPS_TEMPLATE = `# Write what you want in plain English, one instruction per line.
# The code appears on the right: pick Python, R or C++ there, or write "Do it in R".
# Click a sentence to see its code. "📖 Phrases" lists what BioPad understands.
Use the example data
Show the first 5 rows
Spearman correlation between b and c
Linear regression of a on b and c
Plot a against b
Take the derivative of x^3 + 2x
Save the result to "results.csv"
`;

// ---------------------------------------------------------------- state
interface Tab {
  id: number; title: string; path?: string; lang: string; size: number;
  text: string | null; state: EditorState | null; loader?: () => Promise<string>;
  dirty: boolean; diags: Diag[]; deep: Diag[]; deepFor?: string; outline: Sym[]; scrollTop?: number; untitled?: boolean; lastUsed: number; loadError?: string;
}
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const prefs = Object.assign({ dark: true, wrap: false, side: true, problems: true, sideW: 420, probH: 190 }, safeJSON(localStorage.getItem("biopad.prefs")) || {});
function savePrefs() { localStorage.setItem("biopad.prefs", JSON.stringify(prefs)); }
function safeJSON(s: string | null) { try { return s ? JSON.parse(s) : null; } catch { return null; } }

let tabs: Tab[] = []; let active: Tab | null = null; let nextId = 1; let useClock = 0;
const STATE_CACHE = 40;          // EditorStates kept alive (undo history); others keep plain text
const HUGE = 20 * 1024 * 1024;   // above this, a lighter editor setup is used
let tools: ToolInfo[] = [];

// ---------------------------------------------------------------- editor
let view: EditorView;
function lintSource() {
  return async (v: EditorView) => {
    const tab = active; if (!tab) return [];
    const text = v.state.doc.toString();
    const res = await analyze(tab.lang, text, tab.path || tab.title);
    if (tab !== active || v.state.doc.toString() !== text) return toCM(tab.diags);
    tab.diags = res.diags; tab.outline = res.outline;
    if (tab.deepFor !== text) tab.deep = [];
    refreshProblems(); refreshOutline(); refreshStatus();
    return toCM([...tab.diags, ...tab.deep]);
  };
}
const updates = EditorView.updateListener.of((u) => {
  if (!active) return;
  if (u.docChanged) {
    if (!active.dirty) { active.dirty = true; renderTabs(); }
    const paste = u.transactions.some((t) => t.isUserEvent("input.paste"));
    if (paste && active.untitled && active.lang === "text") {
      const l = sniff(u.state.doc.toString());
      if (l !== "text") setLang(active, l, true);
    }
    scheduleViz();
  }
  if (u.docChanged || u.selectionSet) refreshStatus();
  if ((u.selectionSet || u.docChanged) && active.lang === "steps" && prefs.side) {
    const ln = u.state.doc.lineAt(u.state.selection.main.head).number - 1;
    if (u.docChanged) setTimeout(() => steps.focusLine(ln), 320); else steps.focusLine(ln);
  }
});
function stateFor(tab: Tab, text: string) {
  return makeState({ text, lang: tab.lang, dark: prefs.dark, wrap: prefs.wrap, huge: text.length > HUGE, lintSource: lintSource() }, [updates]);
}

// ---------------------------------------------------------------- tabs
function newTab(o: Partial<Tab> & { title: string }): Tab {
  const lang = o.lang || langFromName(o.title) || "text";
  const t: Tab = { id: nextId++, size: 0, text: null, state: null, dirty: false, diags: [], deep: [], outline: [], lastUsed: 0, ...o, lang } as Tab;
  tabs.push(t); return t;
}
async function activate(tab: Tab) {
  if (active === tab && view.state === tab.state) return;
  if (active && active.state) { active.state = view.state; active.scrollTop = view.scrollDOM.scrollTop; }
  active = tab; tab.lastUsed = ++useClock;
  if (!tab.state) {
    if (tab.text == null) {
      if (!tab.loader) tab.text = "";
      else {
        showLoading(tab);
        try { tab.text = await tab.loader(); } catch (e: any) { tab.text = ""; tab.loadError = String(e?.message || e); }
        if (active !== tab) return;
        if (tab.lang === "text" || tab.lang === "fasta") { const l = sniff(tab.text); if (l !== "text" && (tab.lang === "text" || l === "msa")) tab.lang = l; }
        tab.size = tab.text.length;
      }
    }
    tab.state = stateFor(tab, tab.text!); tab.text = null;
    evictStates();
  }
  view.setState(tab.state);
  requestAnimationFrame(() => { if (active === tab && tab.scrollTop) view.scrollDOM.scrollTop = tab.scrollTop; });
  hideLoading();
  renderTabs(true); refreshProblems(); refreshOutline(); refreshStatus(); scheduleViz(0); updateToolbar();
  if (tab.loadError) toast(`Could not read ${tab.title}: ${tab.loadError}`, "err");
  view.focus(); saveSession();
}
function evictStates() {
  const live = tabs.filter((t) => t.state && t !== active).sort((a, b) => a.lastUsed - b.lastUsed);
  while (live.length > STATE_CACHE - 1) { const t = live.shift()!; t.text = t.state!.doc.toString(); t.state = null; }
}
function docOf(tab: Tab) { return tab === active ? view.state.doc.toString() : tab.state ? tab.state.doc.toString() : tab.text ?? ""; }
async function closeTab(tab: Tab, ask = true) {
  if (ask && tab.dirty && !confirm(`"${tab.title}" has unsaved changes. Close anyway?`)) return;
  const i = tabs.indexOf(tab); tabs.splice(i, 1);
  if (tab === active) { active = null; const nx = tabs[Math.min(i, tabs.length - 1)]; if (nx) await activate(nx); else showWelcome(); }
  renderTabs(); saveSession();
}
function setLang(tab: Tab, lang: string, auto = false) {
  tab.lang = lang;
  if (tab === active) {
    const bio = LANGS[lang]?.bio; const huge = view.state.doc.length > HUGE;
    view.dispatch({ effects: [langComp.reconfigure(huge && !bio ? [] : langExt(lang)), bioComp.reconfigure(bio ? bioHighlighter(bio) : []), lintComp.reconfigure(huge && !bio ? [] : linter(lintSource(), { delay: bio ? 800 : 350 }))] });
    if (huge && !bio) { tab.diags = []; view.dispatch(setDiagnostics(view.state, [])); } else forceLinting(view);
    refreshProblems(); refreshOutline(); scheduleViz(0); updateToolbar();
  }
  if (auto) toast(`Detected ${LANGS[lang].name}`);
  renderTabs(); refreshStatus(); saveSession();
}

// ---------------------------------------------------------------- tab bar (virtualised: only visible tabs exist in the DOM)
const TABW = 168;
const strip = $("#tabstrip"), inner = $("#tabinner");
function renderTabs(scrollToActive = false) {
  inner.style.width = tabs.length * TABW + "px";
  if (scrollToActive && active) {
    const i = tabs.indexOf(active); const x = i * TABW;
    if (x < strip.scrollLeft) strip.scrollLeft = x; else if (x + TABW > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = x + TABW - strip.clientWidth;
  }
  const a = Math.max(0, Math.floor(strip.scrollLeft / TABW) - 2), b = Math.min(tabs.length, Math.ceil((strip.scrollLeft + strip.clientWidth) / TABW) + 2);
  const frag = document.createDocumentFragment();
  for (let i = a; i < b; i++) {
    const t = tabs[i]; const d = document.createElement("div");
    d.className = "tab" + (t === active ? " active" : "") + (t.dirty ? " dirty" : "");
    d.style.left = i * TABW + "px"; d.dataset.id = String(t.id); d.title = t.path || t.title;
    const err = t.diags.filter((x) => x.severity === "error").length;
    d.innerHTML = `<i class="ldot l-${LANGS[t.lang]?.bio ? "bio" : t.lang}"></i><span class="tname">${esc(t.title)}</span>${err ? `<b class="terr">${err}</b>` : ""}<span class="tclose" title="Close (Ctrl+W)">×</span>`;
    frag.appendChild(d);
  }
  inner.replaceChildren(frag);
  $("#tabcount").textContent = tabs.length ? `${tabs.length.toLocaleString()} tab${tabs.length > 1 ? "s" : ""}` : "";
}
strip.addEventListener("scroll", () => renderTabs());
strip.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { strip.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
inner.addEventListener("mousedown", (e) => {
  const el = (e.target as HTMLElement).closest(".tab") as HTMLElement; if (!el) return;
  const t = tabs.find((x) => x.id === +el.dataset.id!); if (!t) return;
  if (e.button === 1 || (e.target as HTMLElement).classList.contains("tclose")) { e.preventDefault(); closeTab(t); return; }
  activate(t);
});

// ---------------------------------------------------------------- opening
async function openPicked(list: Awaited<ReturnType<typeof openFiles>>) {
  if (!list.length) return;
  const t0 = performance.now(); let first: Tab | null = null;
  for (const f of list) {
    const ex = f.path ? tabs.find((t) => t.path === f.path) : null;
    if (ex) { first ||= ex; continue; }
    const t = newTab({ title: f.name, path: f.path, size: f.size, loader: f.read });
    first ||= t;
  }
  if (first) await activate(first);
  renderTabs(true); saveSession();
  if (list.length > 20) toast(`Opened ${list.length.toLocaleString()} tabs in ${Math.round(performance.now() - t0)} ms`);
}
async function openPaths(paths: string[]) {
  await openPicked(paths.map((p) => ({ path: p, name: baseName(p), size: 0, read: () => readPath(p) })));
}
function newUntitled(text = "", lang = "text") {
  let n = 1; while (tabs.some((t) => t.title === `Untitled-${n}`)) n++;
  const t = newTab({ title: `Untitled-${n}`, lang, untitled: true, text }); activate(t); return t;
}
async function save(tab = active, as = false) {
  if (!tab) return;
  const text = docOf(tab);
  try {
    if (tab.path && !as) await writePath(tab.path, text);
    else {
      const p = await saveAs(tab.untitled ? tab.title + extFor(tab.lang) : tab.title, text);
      if (p) { tab.path = p; tab.title = baseName(p); tab.untitled = false; const l = langFromName(p); if (l && l !== tab.lang) setLang(tab, l); }
      else if (isTauri) return;
    }
    tab.dirty = false; renderTabs(); saveSession(); toast(`Saved ${tab.title}`);
  } catch (e: any) { toast(`Save failed: ${e?.message || e}`, "err"); }
}
function extFor(lang: string) { return ({ python: ".py", java: ".java", cpp: ".cpp", c: ".c", javascript: ".js", typescript: ".ts", csharp: ".cs", go: ".go", rust: ".rs", fasta: ".fasta", fastq: ".fastq", vcf: ".vcf", sam: ".sam", gff: ".gff3", bed: ".bed", csv: ".csv", tsv: ".tsv", json: ".json", html: ".html", css: ".css", markdown: ".md" } as Record<string, string>)[lang] || ".txt"; }

// ---------------------------------------------------------------- problems panel
const probList = $("#problist");
function refreshProblems() {
  const tab = active; const ds = tab ? [...tab.diags, ...tab.deep].sort((a, b) => a.from - b.from) : [];
  const e = ds.filter((d) => d.severity === "error").length, w = ds.filter((d) => d.severity === "warning").length, i = ds.length - e - w;
  $("#probcount").innerHTML = ds.length ? `<b class="e">${e}</b> errors · <b class="w">${w}</b> warnings · <b class="i">${i}</b> hints` : (tab && tab.lang !== "text" ? (LANGS[tab.lang]?.bio ? `${LANGS[tab.lang].name} format looks valid ✓` : tab.lang === "steps" ? "Every sentence understood ✓" : "No problems found ✓") : "");
  $("#fixall").toggleAttribute("disabled", !ds.some((d) => d.fixes.length && d.severity === "error"));
  if (!ds.length) { probList.innerHTML = tab && LANGS[tab.lang]?.bio ? `<div class="empty">No format problems. Charts and tracks are in the Visual panel →</div>` : `<div class="empty">${tab && tab.lang === "text" ? "Plain text. Pick a language (bottom right) or paste code to get checks." : "Nothing to fix."}</div>`; return; }
  const doc = view.state.doc;
  probList.innerHTML = ds.slice(0, 400).map((d, k) => {
    const ln = doc.lineAt(Math.min(d.from, doc.length)); const col = d.from - ln.from + 1;
    return `<div class="prob ${d.severity}" data-k="${k}"><span class="sev"></span><span class="msg">${esc(d.message)}${d.why ? `<small>${esc(d.why)}</small>` : ""}</span><span class="loc">${ln.number}:${col}</span><span class="src">${esc(d.source)}</span>
      <span class="fixes">${d.fixes.slice(0, 4).map((f, j) => `<button class="fix" data-k="${k}" data-j="${j}">${esc(f.label)}</button>`).join("")}</span></div>`;
  }).join("");
  (probList as any)._ds = ds;
}
probList.addEventListener("click", (e) => {
  const tgt = e.target as HTMLElement; const ds: Diag[] = (probList as any)._ds || [];
  const fb = tgt.closest(".fix") as HTMLElement;
  if (fb) { const d = ds[+fb.dataset.k!]; applyFix(d.fixes[+fb.dataset.j!]); hidePreview(); return; }
  const row = tgt.closest(".prob") as HTMLElement; if (!row) return;
  const d = ds[+row.dataset.k!]; view.dispatch({ selection: { anchor: Math.min(d.from, view.state.doc.length), head: Math.min(d.to, view.state.doc.length) }, scrollIntoView: true }); view.focus();
});
probList.addEventListener("mouseover", (e) => {
  const fb = (e.target as HTMLElement).closest(".fix") as HTMLElement; if (!fb) return;
  const ds: Diag[] = (probList as any)._ds || []; const d = ds[+fb.dataset.k!]; showPreview(d.fixes[+fb.dataset.j!], fb);
});
probList.addEventListener("mouseout", (e) => { if ((e.target as HTMLElement).closest(".fix")) hidePreview(); });
function applyFix(f: Diag["fixes"][number]) {
  const len = view.state.doc.length;
  const changes = f.changes.map((c) => ({ from: Math.min(c.from, len), to: Math.min(c.to, len), insert: c.insert })).sort((a, b) => a.from - b.from);
  view.dispatch({ changes, userEvent: "input.fix", annotations: Transaction.addToHistory.of(true) });
  toast(`Applied: ${f.label}`); view.focus();
}
function fixAll() {
  const tab = active; if (!tab) return;
  const ds = [...tab.diags, ...tab.deep].filter((d) => d.severity === "error" && d.fixes.length);
  const taken: [number, number][] = []; const changes: { from: number; to: number; insert: string }[] = [];
  for (const d of ds) {
    const f = d.fixes[0]; if (f.changes.some((c) => c.to - c.from > 2000)) continue;
    if (f.changes.some((c) => taken.some(([a, b]) => c.from <= b && c.to >= a))) continue;
    for (const c of f.changes) { taken.push([c.from, c.to]); changes.push(c); }
  }
  if (!changes.length) return;
  changes.sort((a, b) => a.from - b.from);
  view.dispatch({ changes, userEvent: "input.fix" });
  toast(`Applied ${changes.length} fix${changes.length > 1 ? "es" : ""} · Ctrl+Z to undo`);
}
// before / after preview of a fix
const pv = $("#preview");
function showPreview(f: Diag["fixes"][number], anchor: HTMLElement) {
  const doc = view.state.doc; const len = doc.length;
  const ch = f.changes.map((c) => ({ from: Math.min(c.from, len), to: Math.min(c.to, len), insert: c.insert }));
  if (!ch.length) return;
  const a = doc.lineAt(Math.min(...ch.map((c) => c.from))).number, b = doc.lineAt(Math.max(...ch.map((c) => c.to))).number;
  if (b - a > 30) { pv.innerHTML = `<div class="pvh">${esc(f.label)}</div><div class="pvn">Changes ${b - a + 1} lines</div>`; }
  else {
    const from = doc.line(a).from, to = doc.line(b).to;
    const before = doc.sliceString(from, to);
    let after = before; for (const c of [...ch].sort((x, y) => y.from - x.from)) after = after.slice(0, c.from - from) + c.insert + after.slice(c.to - from);
    const ctx = (n: number) => n >= 1 && n <= doc.lines ? `<div class="pvc"><i>${n}</i>${esc(doc.line(n).text)}</div>` : "";
    pv.innerHTML = `<div class="pvh">${esc(f.label)}</div>${ctx(a - 1)}${before.split("\n").map((l, k) => `<div class="pvd"><i>${a + k}</i>${esc(l) || " "}</div>`).join("")}${after.split("\n").map((l) => `<div class="pva"><i>+</i>${esc(l) || " "}</div>`).join("")}${ctx(b + 1)}`;
  }
  const r = anchor.getBoundingClientRect(); pv.style.display = "block";
  pv.style.left = Math.min(window.innerWidth - pv.offsetWidth - 10, r.left) + "px"; pv.style.top = Math.max(8, r.top - pv.offsetHeight - 8) + "px";
}
function hidePreview() { pv.style.display = "none"; }

// ---------------------------------------------------------------- side panel: visual / outline
const side = $("#side"), vizBox = $("#viz");
let vizTimer = 0; let vizFor: { tab: Tab; len: number } | null = null;
function scheduleViz(delay = 700) {
  clearTimeout(vizTimer);
  vizTimer = window.setTimeout(() => {
    const tab = active; if (!tab || !prefs.side) return;
    const bio = LANGS[tab.lang]?.bio;
    if (tab.lang === "steps") {
      $("#sidetitle").textContent = "Generated code";
      vizFor = null; steps.render(view.state.doc.toString());
      steps.focusLine(view.state.doc.lineAt(view.state.selection.main.head).number - 1);
      return;
    }
    $("#sidetitle").textContent = bio ? `Visual · ${LANGS[tab.lang].name}` : "Outline";
    if (!bio) { steps.view = null; refreshOutline(); return; }
    const text = view.state.doc.toString();
    if (vizFor && vizFor.tab === tab && vizFor.len === text.length && vizBox.childElementCount) return;
    vizFor = { tab, len: text.length }; steps.view = null;
    renderViz(vizBox, bio, text, gotoLine);
  }, active && active.lang === "steps" ? Math.min(delay, 300) : delay);
}
const steps = new StepsPanel(vizBox, {
  goto: (off) => { const p = Math.min(off, view.state.doc.length); view.dispatch({ selection: { anchor: p }, effects: EditorView.scrollIntoView(p, { y: "center" }) }); view.focus(); },
  openCode: (code, ext, lang) => { const base = active ? active.title.replace(/\.steps$/i, "").replace(/^Untitled-/, "script") : "script"; const t = newTab({ title: base + ext, lang: lang === "ps" ? "powershell" : lang, text: code, untitled: true }); activate(t); },
  insert: (text) => {
    // add the sentence on its own line after the cursor's line
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    const ins = line.text.trim() ? "\n" + text : text; const at = line.text.trim() ? line.to : line.from;
    view.dispatch({ changes: { from: at, to: line.text.trim() ? at : line.to, insert: ins }, selection: { anchor: at + ins.length } }); view.focus();
  },
  toast: (m, k) => toast(m, k || ""),
  dark: () => prefs.dark,
  cwd: () => active && active.path ? active.path.replace(/[\\/][^\\/]*$/, "") : undefined,
});
function refreshOutline() {
  const tab = active; if (!tab || LANGS[tab.lang]?.bio || tab.lang === "steps" || !prefs.side) return;
  $("#sidetitle").textContent = "Outline";
  if (!tab.outline.length) { vizBox.innerHTML = `<div class="viz-empty">${tab.lang === "text" ? "Open a code or bioinformatics file to see its structure here." : "No functions or classes found."}</div>`; vizFor = null; return; }
  vizFor = null;
  vizBox.innerHTML = `<div class="outline">${tab.outline.map((s) => `<div class="sym k-${s.kind}" data-l="${s.line}" style="padding-left:${10 + s.depth * 16}px"><i>${s.kind[0]?.toUpperCase() || "·"}</i>${esc(s.name)}<span>${s.line + 1}</span></div>`).join("")}</div>`;
}
vizBox.addEventListener("click", (e) => { const s = (e.target as HTMLElement).closest(".sym") as HTMLElement; if (s) gotoLine(+s.dataset.l!); });
function gotoLine(line0: number) {
  const doc = view.state.doc; const ln = doc.line(Math.max(1, Math.min(doc.lines, line0 + 1)));
  view.dispatch({ selection: { anchor: ln.from, head: ln.to }, effects: EditorView.scrollIntoView(ln.from, { y: "center" }) }); view.focus();
}

// ---------------------------------------------------------------- deep check (real compilers on this PC)
async function runDeep() {
  const tab = active; if (!tab) return;
  if (!isTauri) { toast("Deep check uses compilers installed on your PC. It works in the desktop app.", "err"); return; }
  const text = view.state.doc.toString();
  const btn = $("#deep"); btn.classList.add("busy");
  try {
    const pub = tab.lang === "java" ? /\bpublic\s+(?:final\s+|abstract\s+)*class\s+(\w+)/.exec(text) : null;
    const fname = tab.path ? baseName(tab.path) : pub ? pub[1] + ".java" : /\.\w+$/.test(tab.title) ? tab.title : tab.title + extFor(tab.lang);
    const out = await deepCheck(tab.lang, text, fname);
    if (!out) return;
    if (out.code === -1) { toast(out.stderr || "No compiler found for this language", "err"); return; }
    tab.deep = parseDeep(out, text); tab.deepFor = text;
    view.dispatch(setDiagnostics(view.state, toCM([...tab.diags, ...tab.deep])));
    refreshProblems();
    toast(tab.deep.length ? `${out.tool}: ${tab.deep.length} message${tab.deep.length > 1 ? "s" : ""}` : `${out.tool}: no errors ✓`, tab.deep.length ? "" : "ok");
  } catch (e: any) { toast("Deep check failed: " + (e?.message || e), "err"); }
  finally { btn.classList.remove("busy"); }
}

// ---------------------------------------------------------------- quick switcher (Ctrl+P), works with thousands of tabs
const sw = $("#switcher"), swIn = $<HTMLInputElement>("#swinput"), swList = $("#swlist");
let swItems: Tab[] = []; let swSel = 0;
function openSwitcher() { sw.style.display = "flex"; swIn.value = ""; filterSwitcher(); swIn.focus(); }
function closeSwitcher() { sw.style.display = "none"; view.focus(); }
function score(q: string, s: string) { if (!q) return 1; s = s.toLowerCase(); let i = 0, sc = 0, last = -2; for (const c of q.toLowerCase()) { const k = s.indexOf(c, i); if (k < 0) return 0; sc += k === last + 1 ? 3 : 1; last = k; i = k + 1; } return sc + (s.includes(q.toLowerCase()) ? 10 : 0); }
function filterSwitcher() {
  const q = swIn.value.trim();
  const scored = q ? tabs.map((t) => [score(q, t.title) * 2 + score(q, t.path || "") * 0.5, t] as [number, Tab]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).map((x) => x[1])
    : [...tabs].sort((a, b) => b.lastUsed - a.lastUsed);
  swItems = scored; swSel = 0; drawSwitcher();
}
function drawSwitcher() {
  const show = swItems.slice(0, 200);
  swList.innerHTML = show.map((t, i) => `<div class="swi${i === swSel ? " sel" : ""}" data-i="${i}"><i class="ldot l-${LANGS[t.lang]?.bio ? "bio" : t.lang}"></i><b>${esc(t.title)}</b><span>${esc(t.path || LANGS[t.lang]?.name || "")}</span>${t.dirty ? "<em>●</em>" : ""}</div>`).join("")
    + (swItems.length > 200 ? `<div class="swmore">+ ${(swItems.length - 200).toLocaleString()} more. Keep typing to narrow down.</div>` : "");
  swList.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
}
swIn.addEventListener("input", filterSwitcher);
swIn.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { swSel = Math.min(Math.min(199, swItems.length - 1), swSel + 1); drawSwitcher(); e.preventDefault(); }
  else if (e.key === "ArrowUp") { swSel = Math.max(0, swSel - 1); drawSwitcher(); e.preventDefault(); }
  else if (e.key === "Enter") { const t = swItems[swSel]; closeSwitcher(); if (t) activate(t); }
  else if (e.key === "Escape") closeSwitcher();
});
swList.addEventListener("click", (e) => { const r = (e.target as HTMLElement).closest(".swi") as HTMLElement; if (!r) return; const t = swItems[+r.dataset.i!]; closeSwitcher(); if (t) activate(t); });
sw.addEventListener("mousedown", (e) => { if (e.target === sw) closeSwitcher(); });

// ---------------------------------------------------------------- status bar, toolbar
function refreshStatus() {
  const tab = active; if (!tab) { $("#status").innerHTML = ""; return; }
  const st = view.state; const sel = st.selection.main; const ln = st.doc.lineAt(sel.head);
  const selLen = Math.abs(sel.to - sel.from);
  const crlf = st.doc.lines > 1 && st.doc.line(1).text.endsWith("\r");
  $("#status").innerHTML = `<span>Ln ${ln.number.toLocaleString()}, Col ${sel.head - ln.from + 1}${selLen ? ` (${selLen.toLocaleString()} selected)` : ""}</span><span>${st.doc.lines.toLocaleString()} lines</span><span>${fmtSize(st.doc.length)}</span><span>${crlf ? "CRLF" : "LF"}</span><span>UTF-8</span>`;
  const sel2 = $<HTMLSelectElement>("#langsel"); if (sel2.value !== tab.lang) sel2.value = tab.lang;
}
function fmtSize(n: number) { return n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : n > 1e3 ? (n / 1e3).toFixed(1) + " KB" : n + " B"; }
function updateToolbar() {
  const tab = active; const lang = tab?.lang || "text";
  const canDeep = ["python", "java", "cpp", "c", "javascript", "go", "rust", "typescript"].includes(lang);
  const tool = tools.find((t) => t.found && toolLang(t.name).includes(lang));
  const d = $("#deep"); d.toggleAttribute("disabled", !canDeep);
  const canTrans = ["python", "r", "cpp", "powershell"].includes(lang);
  const tb = $("#btrans"); tb.toggleAttribute("disabled", !canTrans);
  tb.title = canTrans ? "Explain this code in plain English, or translate it to another language" : "Open a Python, R, C++ or PowerShell file to translate it";
  d.title = !isTauri ? "Deep check: runs the real compiler (desktop app)" : tool ? `Deep check with ${tool.name} ${tool.version}` : canDeep ? "No compiler for this language found on PATH" : "Not available for this file type";
}
function toolLang(n: string) { return ({ python: ["python"], javac: ["java"], "g++": ["cpp"], "clang++": ["cpp"], gcc: ["c"], clang: ["c"], node: ["javascript"], go: ["go"], rustc: ["rust"], tsc: ["typescript"] } as Record<string, string[]>)[n] || []; }
const langSel = $<HTMLSelectElement>("#langsel");
for (const [id, l] of Object.entries(LANGS)) langSel.appendChild(new Option(l.name, id));
langSel.onchange = () => { if (active) setLang(active, langSel.value); };

function setTheme(dark: boolean) {
  prefs.dark = dark; savePrefs(); document.documentElement.dataset.theme = dark ? "dark" : "light";
  view.dispatch({ effects: themeComp.reconfigure(themeExt(dark)) });
  for (const t of tabs) if (t.state && t !== active) { t.text = t.state.doc.toString(); t.state = null; } // rebuilt with the new theme when shown
  if (active) { active.state = view.state; }
  vizFor = null; steps.view = null; scheduleViz(0);
}
function setWrap(on: boolean) { prefs.wrap = on; savePrefs(); view.dispatch({ effects: wrapComp.reconfigure(on ? EditorView.lineWrapping : []) }); $("#wrap").classList.toggle("on", on); }
function layout() {
  document.body.classList.toggle("noside", !prefs.side); document.body.classList.toggle("noprob", !prefs.problems);
  side.style.width = prefs.sideW + "px"; $("#problems").style.height = prefs.probH + "px";
  $("#toggleside").classList.toggle("on", prefs.side); $("#toggleprob").classList.toggle("on", prefs.problems);
}
function dragResize(handle: HTMLElement, onMove: (dx: number, dy: number) => void) {
  handle.addEventListener("mousedown", (e) => { e.preventDefault(); let x = e.clientX, y = e.clientY; document.body.classList.add("resizing");
    const mv = (ev: MouseEvent) => { onMove(ev.clientX - x, ev.clientY - y); x = ev.clientX; y = ev.clientY; layout(); };
    const up = () => { document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); document.body.classList.remove("resizing"); savePrefs(); vizFor = null; scheduleViz(0); };
    document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up); });
}
dragResize($("#sidegrip"), (dx) => { prefs.sideW = Math.max(240, Math.min(window.innerWidth - 300, prefs.sideW - dx)); });
dragResize($("#probgrip"), (_dx, dy) => { prefs.probH = Math.max(60, Math.min(window.innerHeight - 200, prefs.probH - dy)); });

// ---------------------------------------------------------------- welcome screen
function showWelcome() {
  $("#welcome").style.display = "flex";
  $("#samples").innerHTML = SAMPLES.map((s, i) => `<button data-i="${i}"><i class="ldot l-${LANGS[langFromName(s.name) || sniff(s.text().slice(0, 2000))]?.bio ? "bio" : langFromName(s.name)}"></i>${esc(s.label)}<span>${esc(s.name)}</span></button>`).join("");
}
function hideWelcome() { $("#welcome").style.display = "none"; }
$("#samples").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button") as HTMLElement; if (!b) return; const s = SAMPLES[+b.dataset.i!]; const t = newTab({ title: s.name, text: s.text(), untitled: true }); const sn = sniff(t.text!); if (t.lang === "text" || (t.lang === "fasta" && sn === "msa")) t.lang = sn; hideWelcome(); activate(t); });
let loadingEl: HTMLElement | null = null;
function showLoading(t: Tab) { hideWelcome(); loadingEl ||= $("#loading"); loadingEl.textContent = `Loading ${t.title}…`; loadingEl.style.display = "block"; }
function hideLoading() { if (loadingEl) loadingEl.style.display = "none"; if (tabs.length) hideWelcome(); }

// ---------------------------------------------------------------- toast
let toastT = 0;
function toast(msg: string, kind: "" | "err" | "ok" = "") { const t = $("#toast"); t.textContent = msg; t.className = "show " + kind; clearTimeout(toastT); toastT = window.setTimeout(() => (t.className = ""), 2600); }
function esc(s: string) { return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!)); }

// ---------------------------------------------------------------- session (reopen tabs on start)
let sessT = 0;
function saveSession() {
  clearTimeout(sessT);
  sessT = window.setTimeout(() => {
    try {
      let budget = 2_000_000;
      const list = tabs.map((t) => {
        const o: any = { title: t.title, lang: t.lang, path: t.path };
        if (!t.path) { const d = docOf(t); if (d.length < budget) { o.text = d; budget -= d.length; } }
        return o;
      });
      localStorage.setItem("biopad.session", JSON.stringify({ tabs: list, active: active ? tabs.indexOf(active) : 0 }));
    } catch { /* storage full: ignore */ }
  }, 800);
}
async function restoreSession() {
  const s = safeJSON(localStorage.getItem("biopad.session"));
  if (!s || !s.tabs?.length) return false;
  for (const o of s.tabs) {
    if (o.path && isTauri) newTab({ title: o.title, lang: o.lang, path: o.path, loader: () => readPath(o.path) });
    else if (o.text != null) newTab({ title: o.title, lang: o.lang, text: o.text, untitled: !o.path });
  }
  if (!tabs.length) return false;
  await activate(tabs[Math.max(0, Math.min(tabs.length - 1, s.active || 0))]);
  return true;
}

// ---------------------------------------------------------------- keyboard + buttons
document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase(); const mod = e.ctrlKey || e.metaKey;
  if (mod && k === "s") { e.preventDefault(); save(active, e.shiftKey); }
  else if (mod && k === "o") { e.preventDefault(); openFiles().then(openPicked); }
  else if (mod && k === "n") { e.preventDefault(); newUntitled(); }
  else if (mod && k === "w") { e.preventDefault(); if (active) closeTab(active); }
  else if (mod && k === "p") { e.preventDefault(); openSwitcher(); }
  else if (mod && e.key === "Tab") { e.preventDefault(); if (!tabs.length || !active) return; const i = tabs.indexOf(active); activate(tabs[(i + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length]); }
  else if (mod && e.shiftKey && k === "f") { e.preventDefault(); fixAll(); }
  else if (e.key === "F7") { e.preventDefault(); runDeep(); }
  else if (mod && k === "b") { e.preventDefault(); prefs.side = !prefs.side; savePrefs(); layout(); scheduleViz(0); }
  else if (mod && k === "j") { e.preventDefault(); prefs.problems = !prefs.problems; savePrefs(); layout(); }
});
$("#bnew").onclick = () => newUntitled();
// ---------------------------------------------------------------- code -> English / code -> code
const transMenu = $("#transmenu");
$("#btrans").onclick = (e) => { e.stopPropagation(); transMenu.hidden = !transMenu.hidden; };
document.addEventListener("click", () => (transMenu.hidden = true));
transMenu.addEventListener("click", (e) => {
  const to = (e.target as HTMLElement).closest("button")?.getAttribute("data-to"); if (!to || !active) return;
  transMenu.hidden = true;
  const src = active.lang === "powershell" ? "powershell" : (active.lang as SrcLang);
  if (!["python", "r", "cpp", "powershell"].includes(src)) { toast("Translate works on Python, R, C++ and PowerShell files", "err"); return; }
  const code = view.state.doc.toString(); const base = active.title.replace(/\.[^.]+$/, "");
  if (to === "english") {
    const r = explain(code, src);
    const t = newTab({ title: base + ".english.steps", lang: "steps", text: r.text, untitled: true }); activate(t);
    toast(`${r.sentences} of ${r.statements} statements have a sentence; the rest are # notes`, "ok"); return;
  }
  const want = to as "python" | "r" | "cpp" | "ps";
  if ((src === "powershell" ? "ps" : src) === want) { toast("That is already the language of this file"); return; }
  const tr = stepsForTranslation(code, src);
  const out = compile(tr.steps, want);
  const ext = out.ext; const t = newTab({ title: base + ext, lang: want === "ps" ? "powershell" : want, text: out.code, untitled: true }); activate(t);
  const lost = out.blocks.filter((b) => !b.ok && b.op?.t !== "note").length;
  toast(`Translated ${tr.translated} statements to ${LANG_NAMES[want]}${tr.kept ? `; ${tr.kept} kept as comments` : ""}${lost ? `; ${lost} need another language (TODO)` : ""}`, tr.kept || lost ? "" : "ok");
});
$("#bsteps").onclick = () => { const t = newUntitled(STEPS_TEMPLATE, "steps"); t.title = t.title + ".steps"; renderTabs(); };
$("#wsteps").onclick = () => { hideWelcome(); const t = newUntitled(STEPS_TEMPLATE, "steps"); t.title = t.title + ".steps"; renderTabs(); };
$("#bopen").onclick = () => openFiles().then(openPicked);
$("#bfolder").onclick = () => openFolder().then(openPicked);
$("#wopen").onclick = () => openFiles().then(openPicked);
$("#wnew").onclick = () => newUntitled();
$("#bsave").onclick = () => save();
$("#deep").onclick = runDeep;
$("#fixall").onclick = fixAll;
$("#bswitch").onclick = openSwitcher;
$("#wrap").onclick = () => setWrap(!prefs.wrap);
$("#theme").onclick = () => setTheme(!prefs.dark);
$("#toggleside").onclick = () => { prefs.side = !prefs.side; savePrefs(); layout(); scheduleViz(0); };
$("#toggleprob").onclick = () => { prefs.problems = !prefs.problems; savePrefs(); layout(); };
window.addEventListener("resize", () => { renderTabs(); vizFor = null; scheduleViz(300); });
window.addEventListener("beforeunload", (e) => { saveSessionNow(); if (!isTauri && tabs.some((t) => t.dirty && t.path)) e.preventDefault(); });
function saveSessionNow() { clearTimeout(sessT); sessT = 0; try { saveSession(); } catch { /* */ } }

// drag & drop
document.addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dropping"); });
document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dropping"); });
document.addEventListener("drop", (e) => {
  e.preventDefault(); document.body.classList.remove("dropping");
  if (isTauri) return; // handled by the native drop event (gives real paths)
  const fs = [...(e.dataTransfer?.files || [])]; openPicked(fs.map((f) => ({ name: f.name, size: f.size, read: () => f.text() })));
});

// ---------------------------------------------------------------- boot
async function boot() {
  document.documentElement.dataset.theme = prefs.dark ? "dark" : "light";
  view = new EditorView({ parent: $("#editor"), state: EditorState.create({ doc: "" }) });
  layout(); setWrap(prefs.wrap);
  if (isTauri) {
    try {
      const { getCurrentWebview } = await import("@tauri-apps/api/webview");
      await getCurrentWebview().onDragDropEvent((ev: any) => { if (ev.payload.type === "drop") { document.body.classList.remove("dropping"); openPaths(ev.payload.paths); } });
      const { listen } = await import("@tauri-apps/api/event");
      await listen<string[]>("open-files", (ev) => openPaths(ev.payload)); // second launch (file double-clicked while running)
    } catch (e) { console.warn(e); }
    detectTools().then((t) => { tools = t; updateToolbar(); });
  } else document.body.classList.add("web");
  const restored = await restoreSession();
  const args = await startupFiles();
  if (args.length) await openPaths(args);
  if (!restored && !args.length) showWelcome();
  renderTabs();
  (window as any).__biopad = { tabs: () => tabs, newTab, activate, openMany: (n: number) => { const t0 = performance.now(); for (let i = 0; i < n; i++) newTab({ title: `file_${i}.txt`, text: `line ${i}\n` }); renderTabs(); return performance.now() - t0; }, view: () => view, analyze, fixAll, openSwitcher, parseDeep };
}
boot();
