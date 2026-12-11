/* Minimal SVG line-plot helper sized to its container (redraws on resize). */
(function (G) {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function niceTicks(a, b, n) {
    const span = b - a; if (!(span > 0)) return [a];
    const step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0)), r = step0 / mag;
    const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag, out = [];
    for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9 * span; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return out;
  }
  const fmt = (v) => { const a = Math.abs(v); if (a === 0) return "0"; if (a >= 1e4 || a < 1e-3) return v.toExponential(0).replace("+", ""); return String(+v.toPrecision(4)).replace("-", "−"); };

  function draw(el, o) {
    const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const m = Object.assign({ l: 56, r: 16, t: 14, b: 44 }, o.margin || {});
    const fx = o.logx ? Math.log10 : (v) => v, fy = o.logy ? Math.log10 : (v) => v;
    const [x0, x1] = o.x.map(fx), [y0, y1] = o.y.map(fy);
    const X = (v) => m.l + (fx(v) - x0) / (x1 - x0) * (W - m.l - m.r), Y = (v) => H - m.b - (fy(v) - y0) / (y1 - y0) * (H - m.t - m.b);
    const nT = Math.max(2, Math.round((W - m.l - m.r) / 90)), nY = Math.max(2, Math.round((H - m.t - m.b) / 55));
    let s = `<defs><clipPath id="${o.id}c"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs>`;
    const xt = o.logx ? decades(o.x) : niceTicks(o.x[0], o.x[1], nT), yt = o.logy ? decades(o.y) : niceTicks(o.y[0], o.y[1], nY);
    for (const v of xt) s += `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}"/><text class="tick" x="${X(v)}" y="${H - m.b + 17}" text-anchor="middle">${o.logx ? "10" : fmt(v)}${o.logx ? `<tspan dy="-6" font-size="10">${Math.round(Math.log10(v))}</tspan>` : ""}</text>`;
    for (const v of yt) s += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="tick" x="${m.l - 7}" y="${Y(v) + 4}" text-anchor="end">${o.logy ? "10" : fmt(v)}${o.logy ? `<tspan dy="-6" font-size="10">${Math.round(Math.log10(v))}</tspan>` : ""}</text>`;
    s += `<rect class="frame" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/>`;
    s += `<g clip-path="url(#${o.id}c)">`;
    for (const b of o.bands || []) s += `<rect x="${X(b.x[0])}" y="${m.t}" width="${X(b.x[1]) - X(b.x[0])}" height="${H - m.t - m.b}" fill="${b.color}" opacity="${b.opacity || 0.12}"/>`;
    for (const h of o.hlines || []) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(h.y)}" y2="${Y(h.y)}" stroke="${h.color}" stroke-width="1.3" stroke-dasharray="${h.dash || "5 4"}"/>`;
    for (const v of o.vlines || []) s += `<line x1="${X(v.x)}" x2="${X(v.x)}" y1="${m.t}" y2="${H - m.b}" stroke="${v.color}" stroke-width="1.3" stroke-dasharray="${v.dash || "5 4"}"/>`;
    for (const se of o.series || []) {
      const pts = se.pts.filter((p) => isFinite(p[0]) && isFinite(p[1]) && (!o.logx || p[0] > 0) && (!o.logy || p[1] > 0));
      if (pts.length < 2) continue;
      const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(Math.max(o.logy ? 1e-300 : -1e300, p[1])).toFixed(1)}`).join("");
      if (se.fill) s += `<path d="${d}L${X(pts[pts.length - 1][0])},${Y(o.logy ? o.y[0] : Math.max(o.y[0], 0))}L${X(pts[0][0])},${Y(o.logy ? o.y[0] : Math.max(o.y[0], 0))}Z" fill="${se.color}" opacity="0.1"/>`;
      s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.w || 2.2}" ${se.dash ? `stroke-dasharray="${se.dash}"` : ""} stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    for (const p of o.points || []) if (isFinite(p.x) && isFinite(p.y)) s += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${p.r || 5}" fill="${p.color}" stroke="var(--bg)" stroke-width="2"/>`;
    s += `</g>`;
    const inX = (v) => fx(v) >= Math.min(x0, x1) - 1e-9 && fx(v) <= Math.max(x0, x1) + 1e-9, inY = (v) => fy(v) >= Math.min(y0, y1) - 1e-9 && fy(v) <= Math.max(y0, y1) + 1e-9;
    for (const t of o.labels || []) if (isFinite(t.x) && isFinite(t.y) && inX(t.x) && inY(t.y)) s += `<text class="lab" x="${X(t.x) + (t.dx || 0)}" y="${Y(t.y) + (t.dy || 0)}" text-anchor="${t.anchor || "start"}" fill="${t.color || "var(--ink)"}">${esc(t.text)}</text>`;
    if (o.xlabel) s += `<text class="axl" x="${(m.l + W - m.r) / 2}" y="${H - 6}" text-anchor="middle">${esc(o.xlabel)}</text>`;
    if (o.ylabel) s += `<text class="axl" transform="translate(14,${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle">${esc(o.ylabel)}</text>`;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${s}</svg>`;
  }
  function decades(r) { const out = []; for (let e = Math.ceil(Math.log10(r[0]) - 1e-9); e <= Math.floor(Math.log10(r[1]) + 1e-9); e++) out.push(10 ** e); return out; }

  /* plot(el, () => options): stores the option factory and redraws on resize */
  function plot(el, factory) {
    el._factory = factory;
    if (!el._ro) { el._ro = new ResizeObserver(() => { if (el._factory) draw(el, el._factory()); }); el._ro.observe(el); }
    draw(el, factory());
  }
  G.Plot = { plot, niceTicks, esc };
})(window);
