// Side panel for Plain English (.steps) tabs: live Python preview, sentence <-> code linking, Run / Open as .py / Copy.
import { EditorState, StateEffect, StateField, RangeSetBuilder } from "@codemirror/state";
import { EditorView, Decoration, DecorationSet, ViewPlugin, ViewUpdate, lineNumbers } from "@codemirror/view";
import { python } from "@codemirror/lang-python";
import { toPython, Result } from "./engine";
import { themeExt } from "../editor";
import { isTauri, runPython } from "../platform";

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
  constructor(root: HTMLElement, private hooks: { goto: (offset: number) => void; openPython: (code: string) => void; toast: (m: string, k?: "" | "err" | "ok") => void; dark: () => boolean; cwd: () => string | undefined }) { this.root = root; }

  render(text: string) {
    this.res = toPython(text);
    const ok = this.res.blocks.filter((b) => b.ok).length, all = this.res.blocks.length;
    if (!this.view || !this.root.contains(this.view.dom)) {
      this.root.innerHTML = "";
      const bar = document.createElement("div"); bar.className = "nl-bar";
      bar.innerHTML = `<span class="nl-stat"></span><span class="sp"></span><button data-a="run" title="Run with Python on this PC">▶ Run</button><button data-a="open" title="Open the code as a Python tab">Open as .py</button><button data-a="copy">Copy</button>`;
      bar.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest("button")?.getAttribute("data-a"); if (a) this.action(a); });
      this.root.appendChild(bar);
      const host = document.createElement("div"); host.className = "nl-code"; this.root.appendChild(host);
      this.view = new EditorView({ parent: host, state: this.state(this.res.code) });
      host.addEventListener("click", (ev) => {
        const pos = this.view!.posAtCoords({ x: ev.clientX, y: ev.clientY }); if (pos == null || !this.res) return;
        const line = this.view!.state.doc.lineAt(pos).number - 1;
        const k = this.res.blockLines.findIndex(([a, z]) => line >= a && line <= z);
        if (k >= 0) this.hooks.goto(this.res.blocks[k].from);
      });
      const out = document.createElement("pre"); out.className = "nl-out"; out.textContent = isTauri ? "Output appears here after ▶ Run." : "▶ Run works in the desktop app (it uses Python on your PC). Here you can copy the code or open it as a .py tab."; this.out = out; this.root.appendChild(out);
    } else if (this.view.state.doc.toString() !== this.res.code) {
      this.view.setState(this.state(this.res.code));
    }
    (this.root.querySelector(".nl-stat") as HTMLElement).innerHTML = all ? `<b>${ok}</b>/${all} sentences understood` : "Write one instruction per line";
  }
  private state(code: string) {
    return EditorState.create({ doc: code, extensions: [lineNumbers(), python(), themeExt(this.hooks.dark()), EditorState.readOnly.of(true), EditorView.editable.of(false), activeField, EditorView.lineWrapping] });
  }
  // highlight the code block of the sentence on this editor line
  focusLine(line0: number) {
    if (!this.view || !this.res) return;
    const k = this.res.blocks.findIndex((b) => b.line === line0);
    if (k < 0) { this.view.dispatch({ effects: setActive.of(null) }); return; }
    const span = this.res.blockLines[k];
    const ln = this.view.state.doc.line(Math.min(span[0] + 1, this.view.state.doc.lines));
    this.view.dispatch({ effects: [setActive.of(span), EditorView.scrollIntoView(ln.from, { y: "center" })] });
  }
  private async action(a: string) {
    if (!this.res) return;
    const code = this.res.code;
    if (a === "copy") { await navigator.clipboard.writeText(code).catch(() => {}); this.hooks.toast("Python code copied"); }
    if (a === "open") this.hooks.openPython(code);
    if (a === "run") {
      if (!isTauri) { this.hooks.toast("Run uses Python on your PC: it works in the desktop app", "err"); return; }
      if (this.res.blocks.some((b) => !b.ok)) this.hooks.toast("Some sentences were not understood: they are skipped (# TODO)");
      const out = this.out!; out.className = "nl-out running"; out.textContent = "Running…";
      try {
        const r = await runPython(code, this.hooks.cwd());
        out.className = "nl-out " + (r.code === 0 ? "ok" : "fail");
        out.textContent = (r.stdout || "") + (r.stderr ? (r.stdout ? "\n" : "") + r.stderr : "") + `\n— exit code ${r.code}${r.tool ? " · " + r.tool : ""}`;
      } catch (e: any) { out.className = "nl-out fail"; out.textContent = String(e?.message || e); }
    }
  }
}

