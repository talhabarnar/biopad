export interface Change { from: number; to: number; insert: string }
export interface Fix { label: string; changes: Change[] }
export type Severity = "error" | "warning" | "info";
export interface Diag {
  from: number; to: number; severity: Severity; message: string; source: string;
  fixes: Fix[];
  why?: string;      // a short plain-language explanation shown in the Problems panel
}

// Line index helper: fast offset <-> line/col on a plain string.
export class Lines {
  starts: number[] = [0];
  constructor(public text: string) {
    for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) this.starts.push(i + 1);
  }
  get count() { return this.starts.length; }
  line(n: number) { // 0-based
    const s = this.starts[n], e = n + 1 < this.starts.length ? this.starts[n + 1] - 1 : this.text.length;
    return this.text.slice(s, e > s && this.text.charCodeAt(e - 1) === 13 ? e - 1 : e);
  }
  start(n: number) { return this.starts[n]; }
  end(n: number) { return this.starts[n] + this.line(n).length; }
  lineAt(pos: number) { // binary search
    let lo = 0, hi = this.starts.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.starts[m] <= pos) lo = m; else hi = m - 1; }
    return lo;
  }
  offset(line: number, col: number) { return Math.min(this.start(Math.max(0, Math.min(line, this.count - 1))) + col, this.text.length); }
}

export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const m = a.length, n = b.length;
  let prev2: number[] = [], prev = Array.from({ length: n + 1 }, (_, j) => j), cur: number[] = [];
  for (let i = 1; i <= m; i++) {
    cur = [i]; let best = i;
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1); // transposition
      cur[j] = v; if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[n];
}

export function closest(word: string, dict: Iterable<string>): string | null {
  if (word.length < 3) return null;
  const lim = word.length >= 7 ? 2 : 1;
  let best: string | null = null, bd = lim + 1;
  for (const d of dict) {
    if (d === word) return null;
    if (Math.abs(d.length - word.length) > lim) continue;
    const dist = editDistance(word, d, lim);
    if (dist < bd || (dist === bd && best && d.toLowerCase() === word.toLowerCase())) { bd = dist; best = d; }
  }
  return bd <= lim ? best : null;
}
