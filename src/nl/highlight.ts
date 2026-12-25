import { RangeSetBuilder } from "@codemirror/state";
import { EditorView, Decoration, DecorationSet, ViewPlugin, ViewUpdate } from "@codemirror/view";

// colouring for .steps documents
const mk = (c: string) => Decoration.mark({ class: c });
const VERB = mk("nl-verb"), STR = mk("nl-str"), NUM = mk("nl-num"), FILE = mk("nl-file"), COMMENT = mk("nl-comment");
const VERB_RE = /\b(open|use|go to|select|choose|pick|list|find|get|read|load|import|pull|take|parse|show|print|display|count|keep|filter|remove|drop|exclude|sort|order|calculate|compute|plot|draw|make|create|save|write|export|ask|reverse complement|translate|say)\b/gi;
export const stepsHighlighter = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(v: EditorView) { this.decorations = this.build(v); }
  update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view); }
  build(v: EditorView) {
    const b = new RangeSetBuilder<Decoration>();
    for (const { from, to } of v.visibleRanges) {
      let pos = from;
      while (pos <= to) {
        const line = v.state.doc.lineAt(pos); const t = line.text;
        if (/^\s*(#|\/\/)/.test(t)) b.add(line.from, line.to, COMMENT);
        else {
          const marks: [number, number, Decoration][] = [];
          for (const m of t.matchAll(VERB_RE)) marks.push([m.index!, m.index! + m[0].length, VERB]);
          for (const m of t.matchAll(/"[^"]*"|'[^']*'/g)) marks.push([m.index!, m.index! + m[0].length, STR]);
          for (const m of t.matchAll(/\b[\w\-]+\.(csv|tsv|txt|fa|fasta|fq|fastq|vcf|json|png|pdf|gz)\b/gi)) marks.push([m.index!, m.index! + m[0].length, FILE]);
          for (const m of t.matchAll(/\b\d+(\.\d+)?\s*(k|m|million)?\b/gi)) marks.push([m.index!, m.index! + m[0].length, NUM]);
          marks.sort((a, c) => a[0] - c[0]); let last = -1;
          for (const [a, z, d] of marks) { if (a < last) continue; b.add(line.from + a, line.from + z, d); last = z; }
        }
        pos = line.to + 1;
      }
    }
    return b.finish();
  }
}, { decorations: (v) => v.decorations });
