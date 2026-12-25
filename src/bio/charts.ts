// Small canvas chart helpers (crisp on HiDPI, themed through CSS variables).
export const NT_COL: Record<string, string> = { A: "#3fb950", C: "#4f8cff", G: "#f2b33d", T: "#ff5a5f", N: "#8b93a5" };
export function css(v: string) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim() || "#888"; }

export function canvas(parent: HTMLElement, w: number, h: number, cls = "chart") {
  const c = document.createElement("canvas"); const dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = w || Math.max(200, parent.clientWidth - 2);
  c.width = Math.round(W * dpr); c.height = Math.round(h * dpr); c.style.width = W + "px"; c.style.height = h + "px"; c.className = cls;
  parent.appendChild(c); const g = c.getContext("2d")!; g.scale(dpr, dpr);
  return { c, g, W, H: h };
}
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", html = ""): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
export function section(root: HTMLElement, title: string, sub = "") { const s = el("section", "viz-sec"); s.appendChild(el("h3", "", `${title}${sub ? `<span>${sub}</span>` : ""}`)); root.appendChild(s); return s; }
export function cards(root: HTMLElement, items: [string, string, string?][]) {
  const row = el("div", "cards");
  for (const [k, v, hint] of items) { const c = el("div", "card"); c.innerHTML = `<b>${v}</b><span>${k}</span>`; if (hint) c.title = hint; row.appendChild(c); }
  root.appendChild(row);
}
export const fmtN = (n: number) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e4 ? (n / 1e3).toFixed(1) + " k" : String(Math.round(n * 100) / 100);
export const pct = (x: number) => (x * 100).toFixed(1) + "%";
export function esc(s: string) { return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!)); }

export function axes(g: CanvasRenderingContext2D, W: number, H: number, pad: { l: number; r: number; t: number; b: number }, ymax: number, ylabel = "", xlabels?: [number, string][]) {
  g.strokeStyle = css("--grid"); g.fillStyle = css("--muted"); g.font = "10px 'Segoe UI', system-ui, sans-serif"; g.lineWidth = 1;
  const ph = H - pad.t - pad.b;
  for (let k = 0; k <= 4; k++) {
    const y = pad.t + ph - (ph * k) / 4; g.beginPath(); g.moveTo(pad.l, y + 0.5); g.lineTo(W - pad.r, y + 0.5); g.stroke();
    g.textAlign = "right"; g.fillText(fmtN((ymax * k) / 4), pad.l - 4, y + 3);
  }
  if (ylabel) { g.save(); g.translate(10, pad.t + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillText(ylabel, 0, 0); g.restore(); }
  if (xlabels) { g.textAlign = "center"; for (const [x, s] of xlabels) g.fillText(s, x, H - pad.b + 12); }
}

export function bars(parent: HTMLElement, data: { label: string; value: number; color?: string }[], h = 150, opts: { horizontal?: boolean; onClick?: (i: number) => void } = {}) {
  if (opts.horizontal) {
    const list = el("div", "hbars"); const max = Math.max(1, ...data.map((d) => d.value));
    data.forEach((d, i) => {
      const r = el("div", "hbar"); r.innerHTML = `<span class="lbl">${esc(d.label)}</span><span class="track"><i style="width:${(d.value / max) * 100}%;background:${d.color || css("--accent")}"></i></span><span class="val">${fmtN(d.value)}</span>`;
      if (opts.onClick) { r.classList.add("click"); r.onclick = () => opts.onClick!(i); }
      list.appendChild(r);
    });
    parent.appendChild(list); return;
  }
  const { g, W, H } = canvas(parent, 0, h); const pad = { l: 40, r: 8, t: 8, b: 20 };
  const max = Math.max(1, ...data.map((d) => d.value)); axes(g, W, H, pad, max);
  const bw = (W - pad.l - pad.r) / Math.max(1, data.length);
  data.forEach((d, i) => {
    const bh = ((H - pad.t - pad.b) * d.value) / max; g.fillStyle = d.color || css("--accent");
    g.beginPath(); g.roundRect(pad.l + i * bw + bw * 0.12, H - pad.b - bh, bw * 0.76, bh, [3, 3, 0, 0]); g.fill();
    if (data.length <= 24) { g.fillStyle = css("--muted"); g.textAlign = "center"; g.fillText(d.label.slice(0, 8), pad.l + i * bw + bw / 2, H - pad.b + 12); }
  });
}
export function histogram(parent: HTMLElement, counts: number[], x0: number, x1: number, h = 140, color?: string, xlabel = "") {
  const { g, W, H } = canvas(parent, 0, h); const pad = { l: 40, r: 8, t: 8, b: 22 };
  const max = Math.max(1, ...counts); const n = counts.length; const pw = W - pad.l - pad.r;
  axes(g, W, H, pad, max, "", [[pad.l, fmtN(x0)], [pad.l + pw / 2, fmtN((x0 + x1) / 2)], [W - pad.r, fmtN(x1)]]);
  const grad = g.createLinearGradient(0, pad.t, 0, H - pad.b); const c = color || css("--accent"); grad.addColorStop(0, c); grad.addColorStop(1, c + "55");
  g.fillStyle = grad;
  counts.forEach((v, i) => { const bh = ((H - pad.t - pad.b) * v) / max; g.fillRect(pad.l + (i * pw) / n + 0.5, H - pad.b - bh, Math.max(1, pw / n - 1), bh); });
  if (xlabel) { g.fillStyle = css("--muted"); g.textAlign = "right"; g.fillText(xlabel, W - pad.r, pad.t + 8); }
}
export function legend(parent: HTMLElement, items: [string, string][]) {
  const l = el("div", "legend"); for (const [c, t] of items) l.appendChild(el("span", "", `<i style="background:${c}"></i>${esc(t)}`)); parent.appendChild(l);
}
