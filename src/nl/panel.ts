// Side panel for Plain English (.steps) tabs: live code preview (Python / R / C++), sentence <-> code linking, Run / Open / Copy, phrase book.
import { EditorState, StateEffect, StateField, RangeSetBuilder } from "@codemirror/state";
import { EditorView, Decoration, DecorationSet, ViewPlugin, ViewUpdate, lineNumbers } from "@codemirror/view";
import { python } from "@codemirror/lang-python";
import { cpp } from "@codemirror/lang-cpp";
import { StreamLanguage } from "@codemirror/language";
import { r as rMode } from "@codemirror/legacy-modes/mode/r";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { compile, Result, Target, LANG_NAMES, PHRASEBOOK, handLangs } from "./engine";
import { dictionaryGroups, DICT } from "./dict";
import { themeExt } from "../editor";
import { isTauri, runCode } from "../platform";

const setActive = StateEffect.define<[number, number] | null>();
const activeField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(setActive)) {
      if (!e.value) return Decoration.none;
      const b = new RangeSetBuilder<Decoration>(); const [a, z] = e.value;
      for (let l = a + 1; l <= Math.min(z + 1, tr.state.doc.lines); l++) b.add(tr.state.doc.line(l).from, tr.state.doc.line(l).from, Decoration.line({ class: "nl-active" }));
      return b.finish();
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export class StepsPanel {
  root: HTMLElement; view: EditorView | null = null; res: Result | null = null; out: HTMLElement | null = null;
  lang: Target = "python"; private shownLang: Target | null = null; private book: HTMLElement | null = null;
  constructor(root: HTMLElement, private hooks: { goto: (offset: number) => void; openCode: (code: string, ext: string, lang: Target) => void; insert: (text: string) => void; toast: (m: string, k?: "" | "err" | "ok") => void; dark: () => boolean; cwd: () => string | undefined }) {
    this.root = root;
    try { const l = localStorage.getItem("biopad.stepsLang"); if (l === "python" || l === "r" || l === "cpp" || l === "ps") this.lang = l; } catch { /* ignore */ }
  }

  render(text: string) {
    this.res = compile(text, this.lang);
    const ok = this.res.blocks.filter((b) => b.ok).length, all = this.res.blocks.length;
    if (!this.view || !this.root.contains(this.view.dom)) {
      this.root.innerHTML = "";
      const bar = document.createElement("div"); bar.className = "nl-bar";
      bar.innerHTML = `<select class="nl-lang" title="Code language (a sentence like &quot;Do it in R&quot; also switches it)"><option value="python">Python</option><option value="r">R</option><option value="cpp">C++</option><option value="ps">PowerShell</option></select><span class="nl-stat"></span><span class="sp"></span><button data-a="book" title="Every sentence BioPad understands, searchable">📖 Dictionary</button><button data-a="run" title="Run on this PC">▶ Run</button><button data-a="open" title="Open the code in a new tab">Open</button><button data-a="copy">Copy</button>`;
      bar.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest("button")?.getAttribute("data-a"); if (a) this.action(a); });
      const sel = bar.querySelector(".nl-lang") as HTMLSelectElement; sel.value = this.lang;
      sel.addEventListener("change", () => { this.lang = sel.value as Target; try { localStorage.setItem("biopad.stepsLang", this.lang); } catch { /* ignore */ } this.render(this.lastText); });
      this.book = document.createElement("div"); this.book.className = "nl-book"; this.book.hidden = true;
      const groups = [...PHRASEBOOK.map((g) => ({ title: g.title, items: g.items.map((x) => ({ example: x, patterns: [] as string[], langs: handLangs(x) })) })), ...dictionaryGroups()];
      const total = groups.reduce((n, g) => n + g.items.length, 0);
      this.book.innerHTML = `<div class="nl-book-head"><input class="nl-search" type="search" placeholder="Search ${total} sentences… (e.g. derivative, percent, matrix)"><span>Click one to add it. Change the numbers, names and formulas to yours. Hover to see other ways to say it.</span></div>` +
        groups.map((g) => `<div class="nl-book-g"><b>${esc(g.title)}</b>${g.items.map((x) => `<span class="nl-ph" data-x="${esc(x.example)}" data-s="${esc((x.example + " " + x.patterns.join(" ") + " " + g.title).toLowerCase())}" title="${esc(x.patterns.length ? "Also: " + x.patterns.map(friendly).join("\n      ") + "\n" + x.langs : x.langs)}">${esc(x.example)}</span>`).join("")}</div>`).join("");
      this.book.addEventListener("click", (e) => { const x = (e.target as HTMLElement).closest(".nl-ph")?.getAttribute("data-x"); if (x) this.hooks.insert(x); });
      const search = this.book.querySelector(".nl-search") as HTMLInputElement;
      search.addEventListener("input", () => {
        const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
        this.book!.querySelectorAll<HTMLElement>(".nl-book-g").forEach((g) => {
          let any = false;
          g.querySelectorAll<HTMLElement>(".nl-ph").forEach((ph) => { const hit = words.every((w) => ph.dataset.s!.includes(w)); ph.hidden = !hit; any ||= hit; });
          g.hidden = !any;
        });
      });
      this.root.appendChild(bar); this.root.appendChild(this.book!);
      const host = document.createElement("div"); host.className = "nl-code"; this.root.appendChild(host);
      this.view = new EditorView({ parent: host, state: this.state(this.res.code, this.res.lang) }); this.shownLang = this.res.lang;
      host.addEventListener("click", (ev) => {
        const pos = this.view!.posAtCoords({ x: ev.clientX, y: ev.clientY }); if (pos == null || !this.res) return;
        const line = this.view!.state.doc.lineAt(pos).number - 1;
        const k = this.res.blockLines.findIndex(([a, z]) => line >= a && line <= z);
        if (k >= 0) this.hooks.goto(this.res.blocks[k].from);
      });
      const out = document.createElement("pre"); out.className = "nl-out"; out.textContent = isTauri ? "Output appears here after ▶ Run." : "▶ Run works in the desktop app (it uses Python, R, PowerShell or a C++ compiler on your PC). Here you can copy the code or open it in a tab."; this.out = out; this.root.appendChild(out);
    } else if (this.view.state.doc.toString() !== this.res.code || this.shownLang !== this.res.lang) {
      this.view.setState(this.state(this.res.code, this.res.lang)); this.shownLang = this.res.lang;
    }
    this.lastText = text;
    const sel = this.root.querySelector(".nl-lang") as HTMLSelectElement | null;
    if (sel) { sel.value = this.res.lang; sel.disabled = this.res.lang !== this.lang; sel.title = sel.disabled ? `Set by a sentence in the text (${LANG_NAMES[this.res.lang]})` : "Code language (a sentence like \"Do it in R\" also switches it)"; }
    (this.root.querySelector(".nl-stat") as HTMLElement).innerHTML = all ? `<b>${ok}</b>/${all} understood` : "One instruction per line";
    (this.root.querySelector('[data-a="open"]') as HTMLElement).textContent = `Open ${this.res.ext}`;
  }
  private lastText = "";
  private state(code: string, lang: Target) {
    const mode = lang === "cpp" ? cpp() : lang === "r" ? StreamLanguage.define(rMode) : lang === "ps" ? StreamLanguage.define(powerShell) : python();
    return EditorState.create({ doc: code, extensions: [lineNumbers(), mode, themeExt(this.hooks.dark()), EditorState.readOnly.of(true), EditorView.editable.of(false), activeField, EditorView.lineWrapping] });
  }
  // highlight the code block of the sentence on this editor line
  focusLine(line0: number) {
    if (!this.view || !this.res) return;
    const k = this.res.blocks.findIndex((b) => b.line === line0);
    if (k < 0) { this.view.dispatch({ effects: setActive.of(null) }); return; }
    const span = this.res.blockLines[k];
    const ln = this.view.state.doc.line(Math.min(span[0] + 1, this.view.state.doc.lines));
    this.view.dispatch({ effects: setActive.of(span) });
    // scroll only the code view (scrollIntoView would also scroll the panel around it)
    this.view.requestMeasure({ read: (v) => v.lineBlockAt(ln.from).top, write: (top, v) => { v.scrollDOM.scrollTop = Math.max(0, top - v.scrollDOM.clientHeight / 2 + 20); } });
  }
  private async action(a: string) {
    if (!this.res) return;
    const { code, lang, ext } = this.res; const name = LANG_NAMES[lang];
    if (a === "book") { if (this.book) { this.book.hidden = !this.book.hidden; if (!this.book.hidden) (this.book.querySelector(".nl-search") as HTMLInputElement)?.focus(); } return; }
    if (a === "copy") { await navigator.clipboard.writeText(code).catch(() => {}); this.hooks.toast(`${name} code copied`); }
    if (a === "open") this.hooks.openCode(code, ext, lang);
    if (a === "run") {
      if (!isTauri) { this.hooks.toast(`Run uses ${lang === "cpp" ? "a C++ compiler" : name} on your PC: it works in the desktop app`, "err"); return; }
      if (lang === "ps" && /\b(Remove-Item|Stop-Process|Stop-Service|Clear-RecycleBin|Set-ItemProperty|SetEnvironmentVariable)\b/.test(code) && !confirm("This PowerShell script deletes files, stops programs or changes settings on this PC. Run it?")) return;
      if (this.res.blocks.some((b) => !b.ok)) this.hooks.toast("Some sentences were not understood: they are skipped (TODO)");
      const out = this.out!; out.className = "nl-out running";
      out.textContent = lang === "cpp" ? "Compiling and running…" : this.res.packages.length ? `Running… (installs ${this.res.packages.join(", ")} first if they are missing)` : "Running…";
      try {
        const r = await runCode(lang, code, this.hooks.cwd(), this.res.packages);
        out.className = "nl-out " + (r.code === 0 ? "ok" : "fail");
        out.textContent = (r.stdout || "") + (r.stderr ? (r.stdout ? "\n" : "") + r.stderr : "") + `\n— exit code ${r.code}${r.tool ? " · " + r.tool : ""}`;
      } catch (e: any) { out.className = "nl-out fail"; out.textContent = String(e?.message || e); }
    }
  }
}
// pattern syntax -> something readable: {a} -> …, drop regex-ish marks
const friendly = (p: string) => p.replace(/\{\w+\}/g, "…").replace(/\\(.)/g, "$1").replace(/\(([^()]*)\)\?/g, "[$1]").replace(/\?/g, "");
void DICT;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
