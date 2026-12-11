{
  "use strict";
  const J = window.JKL, Surf = window.Surf, plot = window.Plot.plot, esc = window.Plot.esc;
  const $ = (id) => document.getElementById(id);
  const PI = Math.PI;
  const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
  const fmt = (v, d = 3) => { if (v === null || v === undefined || !isFinite(v)) return "–"; const a = Math.abs(v); const s = a !== 0 && (a >= 1e5 || a < 1e-3) ? v.toExponential(2) : String(+v.toFixed(d)); return s.replace("-", "−"); };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const state = { lam: 0.2 };

  /* =================== 1. live Monte Carlo surface =================== */
  const SIMU = (() => {
    const cv = $("surf"), stage = $("stage"), ctx = cv.getContext("2d");
    let sim, lay, loopsInfo = { list: [], loopOf: new Int32Array(0) }, running = true, spin = !reduced;
    const view = { yaw: 0.6, pitch: 0.35, zoom: 1 };
    let series = [], signSum = 0, signN = 0, mCounts = new Float64Array(41), lastPanel = 0;
    const T = () => Math.exp(+$("simT").value), lam = () => +$("simLam").value;
    const opts = { surface: [157, 180, 192], surfaceLoop: [222, 231, 238], edge: "rgba(18,20,40,0.38)", colorBy: "len" };
    function resetStats() { series = []; signSum = 0; signN = 0; mCounts.fill(0); }
    function make() {
      sim = new Surf.Sim(+$("simN").value, (Math.random() * 1e9) | 0); sim.T = T(); sim.lam = lam();
      sim.thermalize(300, 150); lay = new Surf.Layout(sim); lay.anneal(); loopsInfo = sim.loops(); resetStats(); label();
    }
    function label() {
      const t = T(); let title;
      if (t > 1.75) title = "Pure gravity: small massive loops"; else if (t >= 1.25) title = "Dilute: near T* ≈ 1.45"; else title = "Dense: loops pack the surface";
      $("hudTitle").textContent = title;
      $("hudSub").textContent = `T = ${t.toFixed(2)}, λ = ${lam().toFixed(2)}, N = ${sim.N}`;
      $("simTo").textContent = t.toFixed(2); $("simLamo").textContent = lam().toFixed(2);
      for (const [id, lo, hi] of [["pPure", 1.75, 99], ["pDilute", 1.25, 1.75], ["pDense", 0, 1.25]]) $(id).classList.toggle("on", t >= lo && t < hi);
    }
    function onParams() { sim.T = T(); sim.lam = lam(); resetStats(); label(); }
    $("simT").addEventListener("input", onParams); $("simLam").addEventListener("input", onParams);
    $("simN").addEventListener("change", make); $("simReset").addEventListener("click", make);
    $("simColor").addEventListener("change", (e) => { opts.colorBy = e.target.value; });
    $("simRun").addEventListener("click", () => { running = !running; $("simRun").textContent = running ? "Pause" : "Run"; $("simRun").classList.toggle("on", running); });
    const spinBtn = $("simSpin"); const setSpin = () => { spinBtn.textContent = spin ? "Stop spin" : "Spin"; spinBtn.classList.toggle("on", spin); }; setSpin();
    spinBtn.addEventListener("click", () => { spin = !spin; setSpin(); });
    const preset = (t) => () => { $("simT").value = Math.log(t); if (lam() > 0.1) $("simLam").value = 0.05; onParams(); };
    $("pPure").addEventListener("click", preset(5)); $("pDilute").addEventListener("click", preset(1.45)); $("pDense").addEventListener("click", preset(0.5));
    // rotation and zoom
    const ptrs = new Map(); let pinch0 = 0, zoom0 = 1;
    stage.addEventListener("pointerdown", (e) => { stage.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = view.zoom; } stage.style.cursor = "grabbing"; });
    stage.addEventListener("pointermove", (e) => {
      if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId);
      if (ptrs.size === 1) { view.yaw += (e.clientX - p[0]) * 0.008; view.pitch = Math.max(-1.5, Math.min(1.5, view.pitch + (e.clientY - p[1]) * 0.008)); }
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; view.zoom = Math.max(0.4, Math.min(4, zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0)); }
    });
    const up = (e) => { ptrs.delete(e.pointerId); stage.style.cursor = "grab"; };
    stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
    stage.addEventListener("wheel", (e) => { e.preventDefault(); view.zoom = Math.max(0.4, Math.min(4, view.zoom * Math.exp(-e.deltaY * 0.0012))); }, { passive: false });

    function panel() {
      const occ = sim.occupied() / sim.N, L = loopsInfo.list; let longest = 0; for (const l of L) longest = Math.max(longest, l.len);
      $("stRho").textContent = (100 * occ).toFixed(1) + "%"; $("stLoops").textContent = L.length; $("stLong").textContent = longest;
      $("stSign").textContent = signN ? (signSum / signN).toFixed(3).replace("-", "−") : "–"; $("stSweeps").textContent = Math.round(sim.sweeps);
      const xs = series.length ? [series[0][0], Math.max(series[0][0] + 1, series[series.length - 1][0])] : [0, 1];
      plot($("spark"), () => ({ id: "sp", x: xs, y: [0, 1], margin: { l: 34, r: 6, t: 6, b: 20 }, series: [{ pts: series, color: "var(--accent)", w: 2 }] }));
      drawHist();
    }
    function drawHist() {
      const el = $("hist"), W = el.clientWidth, H = el.clientHeight; if (!W) return;
      let mx = 12; for (let m = 0; m < 41; m++) if (mCounts[m] > 0) mx = Math.max(mx, m + 1);
      mx = Math.min(40, mx); let cmax = 0; for (let m = 0; m <= mx; m++) cmax = Math.max(cmax, mCounts[m]);
      const l = 26, r = 6, t = 6, b = 18, bw = (W - l - r) / (mx + 1), mid = t + (H - t - b) / 2, lamv = lam();
      let s = `<line class="grid" x1="${l}" x2="${W - r}" y1="${mid}" y2="${mid}"/>`;
      for (let m = 0; m <= mx; m++) {
        const h = cmax ? (mCounts[m] / cmax) * (H - t - b) : 0, w = 2 * Math.cos(PI * lamv * m / 2);
        s += `<rect x="${l + m * bw + 1}" y="${H - b - h}" width="${Math.max(1, bw - 2)}" height="${h}" fill="${w < 0 ? "#00bcd4" : "var(--accent)"}" opacity="0.55"/>`;
        if (m % (mx > 24 ? 6 : 3) === 0) s += `<text class="tick" x="${l + (m + 0.5) * bw}" y="${H - 4}" text-anchor="middle">${m}</text>`;
      }
      let d = ""; for (let m = 0; m <= mx; m += 0.25) { const w = 2 * Math.cos(PI * lamv * m / 2); d += `${d ? "L" : "M"}${(l + (m + 0.5) * bw).toFixed(1)},${(mid - w / 2 * (H - t - b) / 2).toFixed(1)}`; }
      s += `<path d="${d}" fill="none" stroke="var(--orange)" stroke-width="2"/>`;
      s += `<text class="tick" x="${l - 4}" y="${t + 9}" text-anchor="end">+2</text><text class="tick" x="${l - 4}" y="${mid + 4}" text-anchor="end">0</text><text class="tick" x="${l - 4}" y="${H - b}" text-anchor="end">−2</text>`;
      el.innerHTML = `<svg width="${W}" height="${H}">${s}</svg>`;
    }
    function frame(now) {
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = stage.clientWidth, H = stage.clientHeight;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      if (running && document.visibilityState === "visible") {
        if ($("simSpeed").value === "fast") { const t0 = performance.now(); while (performance.now() - t0 < 9) sim.run(150); lay.relabel(); lay.step(6); }
        else { sim.run((sim.H * 0.25) | 0); lay.relabel(); lay.step(4); }
        loopsInfo = sim.loops(); signSum += sim.sign; signN++;
        for (const L of loopsInfo.list) mCounts[Math.min(40, Math.abs(L.m))] += 1;
        const last = series.length ? series[series.length - 1][0] : -1;
        if (sim.sweeps - last >= 0.5) { series.push([sim.sweeps, sim.occupied() / sim.N]); if (series.length > 240) series.shift(); }
      } else if (!loopsInfo.list.length && sim.occupied()) loopsInfo = sim.loops();
      else lay.step(1);
      if (spin) view.yaw += 0.0035;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      Surf.render(ctx, W, H, sim, lay, view, loopsInfo, opts);
      if (now - lastPanel > 300) { panel(); lastPanel = now; }
      requestAnimationFrame(frame);
    }
    make(); requestAnimationFrame(frame);
    return { get sim() { return sim; } };
  })();

  /* =================== 2. seven vertices + honeycomb =================== */
  (() => {
    const mk = (kind) => {
      const c = [60, 58], R = 44, ang = [90, 210, 330].map((a) => a * PI / 180), end = ang.map((a) => [c[0] + R * Math.cos(a), c[1] - R * Math.sin(a)]);
      let s = end.map((e) => `<line x1="${c[0]}" y1="${c[1]}" x2="${e[0]}" y2="${e[1]}" stroke="var(--muted)" stroke-width="3" stroke-linecap="round" opacity="0.55"/>`).join("");
      s += `<circle cx="${c[0]}" cy="${c[1]}" r="4.5" fill="var(--ink)"/>`;
      if (kind !== "empty") {
        // enter along arm 1 (lower left), leave along arm 0 (top) = right turn, or arm 2 (lower right) = left turn
        const a = end[1], b = kind === "left" ? end[2] : end[0];
        s += `<path d="M${a[0]},${a[1]} L${c[0]},${c[1]} L${b[0]},${b[1]}" fill="none" stroke="#b5179e" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`;
        const mx = (c[0] + b[0]) / 2, my = (c[1] + b[1]) / 2, dx = b[0] - c[0], dy = b[1] - c[1], n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n;
        s += `<path d="M${mx + 8 * ux},${my + 8 * uy} L${mx - 6 * ux - 6 * uy},${my - 6 * uy + 6 * ux} L${mx - 6 * ux + 6 * uy},${my - 6 * uy - 6 * ux}Z" fill="#b5179e"/>`;
      }
      return `<svg viewBox="0 0 120 110" aria-hidden="true">${s}</svg>`;
    };
    $("verts").innerHTML = [["empty", "empty vertex · weight T"], ["left", "left turn · w (×3)"], ["right", "right turn · w⁻¹ (×3)"]]
      .map(([k, t]) => `<figure>${mk(k)}<figcaption>${t}</figcaption></figure>`).join("");

    const svg = $("honey"), size = 26, Rg = 4, cells = [], key = (q, r) => q + "," + r, sel = new Set();
    for (let q = -Rg; q <= Rg; q++) for (let r = Math.max(-Rg, -q - Rg); r <= Math.min(Rg, -q + Rg); r++) cells.push([q, r]);
    const center = (q, r) => [260 + size * 1.5 * q, 215 + size * Math.sqrt(3) * (r + q / 2)];
    const corner = (q, r, i) => { const [x, y] = center(q, r), a = PI / 3 * i; return [x + size * Math.cos(a), y + size * Math.sin(a)]; };
    // neighbour across edge i (between corners i and i+1) for flat-top hexes
    const nb = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
    const ck = (p) => Math.round(p[0] * 10) + ":" + Math.round(p[1] * 10);
    [[0, 0], [1, 0], [0, 1], [-1, 1], [1, -1], [2, -1], [2, 0], [-1, 0], [0, -1], [-2, 2], [-2, 1], [3, -2], [1, 1]].forEach(([q, r]) => sel.add(key(q, r)));
    sel.delete(key(0, 0));                       // a hole: gives one loop with L-R = -6
    sel.add(key(-3, 0)); sel.add(key(-3, -1));    // a separate island
    function update() {
      const lamv = +$("hxLam").value, Tv = +$("hxT").value; $("hxLamo").textContent = lamv.toFixed(2); $("hxTo").textContent = Tv.toFixed(2);
      // directed boundary edges with the selected cell on the left (screen y points down, so "left" means cross < 0)
      const out = new Map(), pts = new Map();
      for (const [q, r] of cells) if (sel.has(key(q, r))) for (let i = 0; i < 6; i++) {
        const n = [q + nb[i][0], r + nb[i][1]]; if (sel.has(key(n[0], n[1]))) continue;
        let a = corner(q, r, i), b = corner(q, r, (i + 1) % 6); const c = center(q, r);
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) [a, b] = [b, a];
        out.set(ck(a), ck(b)); pts.set(ck(a), a); pts.set(ck(b), b);
      }
      const loops = [], seen = new Set();
      for (const start of out.keys()) if (!seen.has(start)) {
        const path = []; let k = start;
        while (!seen.has(k)) { seen.add(k); path.push(pts.get(k)); k = out.get(k); }
        let turn = 0; for (let i = 0; i < path.length; i++) { const p = path[(i - 1 + path.length) % path.length], c = path[i], n = path[(i + 1) % path.length]; const cr = (c[0] - p[0]) * (n[1] - c[1]) - (c[1] - p[1]) * (n[0] - c[0]); turn += cr < 0 ? 1 : -1; }
        loops.push({ path, turn });
      }
      const V = loops.reduce((a, l) => a + l.path.length, 0), n = 2 * Math.cos(3 * PI * lamv), W = Math.pow(Tv, -V) * Math.pow(n, loops.length);
      let s = "";
      for (const [q, r] of cells) { const on = sel.has(key(q, r)); const pts6 = [0, 1, 2, 3, 4, 5].map((i) => corner(q, r, i).map((v) => v.toFixed(1)).join(",")).join(" ");
        s += `<polygon data-k="${key(q, r)}" points="${pts6}" fill="${on ? "color-mix(in srgb,#b5179e 16%,var(--bg))" : "var(--panel)"}" stroke="color-mix(in srgb,var(--ink) 22%,transparent)" stroke-width="1"/>`; }
      loops.forEach((L, i) => {
        const col = Surf.grad(loops.length > 1 ? i / (loops.length - 1) * 0.8 + 0.2 : 0.6), c = `rgb(${col.map((v) => v | 0).join(",")})`;
        s += `<path d="M${L.path.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join("L")}Z" fill="none" stroke="${c}" stroke-width="5" stroke-linejoin="round" pointer-events="none"/>`;
        const p0 = L.path[0], p1 = L.path[1], mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, dx = p1[0] - p0[0], dy = p1[1] - p0[1], nn = Math.hypot(dx, dy), ux = dx / nn, uy = dy / nn;
        s += `<path d="M${mx + 7 * ux},${my + 7 * uy} L${mx - 6 * ux - 6 * uy},${my - 6 * uy + 6 * ux} L${mx - 6 * ux + 6 * uy},${my - 6 * uy - 6 * ux}Z" fill="${c}" pointer-events="none"/>`;
        s += `<text x="${mx - 14 * uy}" y="${my + 14 * ux + 4}" font-size="13" font-weight="600" text-anchor="middle" fill="var(--ink)" pointer-events="none" style="paint-order:stroke;stroke:var(--bg);stroke-width:4px">${L.turn > 0 ? "+" : "−"}${Math.abs(L.turn)}</text>`;
      });
      svg.innerHTML = s;
      $("hxLoops").textContent = loops.length; $("hxV").textContent = V;
      $("hxTurn").textContent = loops.length ? loops.map((l) => (l.turn > 0 ? "+" : "−") + Math.abs(l.turn)).join(", ") : "–";
      $("hxN").textContent = "2cos3πλ = " + fmt(n, 3); $("hxW").textContent = loops.length ? fmt(W, 4) : "1";
    }
    svg.addEventListener("click", (e) => { const k = e.target.getAttribute && e.target.getAttribute("data-k"); if (!k) return; sel.has(k) ? sel.delete(k) : sel.add(k); update(); });
    $("hxClear").addEventListener("click", () => { sel.clear(); update(); });
    $("hxBlob").addEventListener("click", () => { sel.clear(); for (const [q, r] of cells) if (Math.random() < 0.42) sel.add(key(q, r)); update(); });
    $("hxLam").addEventListener("input", update); $("hxT").addEventListener("input", update);
    update();
  })();

  /* =================== shared λ =================== */
  const lamListeners = [];
  function setLam(v, src) {
    state.lam = v;
    document.querySelectorAll("input.lam").forEach((el) => { if (el !== src) el.value = v; });
    document.querySelectorAll(".lamo").forEach((el) => { el.textContent = v.toFixed(2); });
    document.querySelectorAll(".lamv").forEach((el) => { el.textContent = v.toFixed(2); });
    lamListeners.forEach((f) => f());
  }
  document.querySelectorAll("input.lam").forEach((el) => el.addEventListener("input", () => setLam(+el.value, el)));
  const branchOf = (T, l) => { const to = J.tCirc(l), ts = J.tStar(l); return T < to ? "I · pure gravity" : T < ts ? "II · dense loops" : "III · pure gravity"; };

  /* =================== 3. potential =================== */
  (() => {
    const draw = () => {
      const T = +$("potT").value, l = state.lam; $("potTo").textContent = T.toFixed(2);
      const V = (x) => (1 - T) * x + (0.5 - T) * x * x - T * x ** 3 / 3, xr = [-3, 1.5], pts = [];
      for (let i = 0; i <= 300; i++) { const x = xr[0] + (xr[1] - xr[0]) * i / 300; pts.push([x, V(x)]); }
      const vals = pts.map((p) => p[1]).filter((v) => Math.abs(v) < 50), lo = Math.min(...vals), hi = Math.max(...vals), pad = 0.1 * (hi - lo + 0.5);
      const ymin = Math.max(lo - pad, V(-1) - 2.5), ymax = Math.min(hi + pad, V(-1) + 4);
      const xm = T !== 0 ? (1 - T) / T : NaN; $("potMax").textContent = isFinite(xm) ? "x = " + fmt(xm, 2) : "none (T = 0)";
      $("potPhase").textContent = branchOf(T, l);
      plot($("potPlot"), () => ({ id: "pot", x: xr, y: [ymin, ymax], xlabel: "eigenvalue x", ylabel: "V(x)",
        series: [{ pts, color: "var(--accent)", w: 2.6, fill: false }], vlines: [{ x: 0, color: "var(--dense)" }],
        points: [{ x: -1, y: V(-1), color: "var(--ink)" }, { x: xm, y: V(xm), color: "var(--orange)" }],
        labels: [{ x: 0, y: ymax, text: "pole at x = 0", dx: 6, dy: 16, color: "var(--dense)" }, { x: -1, y: V(-1), text: "minimum", dy: 20, anchor: "middle" }, { x: xm, y: V(xm), text: "maximum", dy: -12, anchor: "middle", color: "var(--orange)" }] }));
    };
    $("potT").addEventListener("input", draw); lamListeners.push(draw); draw();
  })();

  /* =================== 4. exact solution explorer =================== */
  const EX = (() => {
    const ex = { T: 0.3, tau: 4, S: null, view: null, samp: null, sImg: null, xImg: null, sGeom: null };
    const sC = $("sPlane"), xC = $("xPlane"), sx = sC.getContext("2d"), xx = xC.getContext("2d");
    function hsv(h, s, v) { const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s); const m = i % 6; return m === 0 ? [v, t, p] : m === 1 ? [q, v, p] : m === 2 ? [p, v, t] : m === 3 ? [p, q, v] : m === 4 ? [t, p, v] : [v, p, q]; }
    function colY(y) {
      const ar = Math.atan2(y[1], y[0]), mod = Math.hypot(y[0], y[1]);
      const h = ((ar / (2 * PI) + 0.08) % 1 + 1) % 1, ring = 0.5 + 0.5 * Math.cos(2 * PI * Math.log2(mod + 1e-12)), ln = Math.exp(-((Math.sin(6 * ar) / 0.045) ** 2));
      const c = hsv(h, 0.62, 0.70 + 0.26 * ring), k = 0.7 * ln;
      return [255 * (c[0] * (1 - k) + k), 255 * (c[1] * (1 - k) + k), 255 * (c[2] * (1 - k) + k)];
    }
    function compute() {
      const l = state.lam, T = ex.T, tau = ex.tau;
      $("exTo").textContent = T.toFixed(2); $("exTauo").textContent = tau.toFixed(2);
      const S = J.ellSol(l, T, tau); ex.S = S;
      if (!S) {
        $("exMsg").textContent = "For these values the square root in (B.4) is imaginary: (T, τ) lies beyond the critical line, where no physical solution exists. Lower τ or move T.";
        [sx, xx].forEach((c) => { c.fillStyle = "#888"; c.fillRect(0, 0, c.canvas.width, c.canvas.height); }); $("exRead").innerHTML = ""; drawSide(null); return;
      }
      $("exMsg").textContent = "";
      // cut extent and view
      const cut = []; let R = 0, bmin = Infinity;
      for (let i = 0; i <= 240; i++) { const u = -PI * tau / 2 + PI * tau * i / 240; const x = S.x([u, PI / 2]); cut.push(x); const a = Math.hypot(x[0], x[1]); R = Math.max(R, a); bmin = Math.min(bmin, a); }
      ex.view = { x0: -1.55 * R, x1: 0.6 * R, y0: -1.075 * R, y1: 1.075 * R }; ex.cut = cut; ex.R = R; ex.bmin = bmin;
      // samples of the rectangle for the pull-back
      const nu = 300, nv = 80, n = (nu + 1) * (nv + 1), sr = new Float64Array(n), si = new Float64Array(n), xr = new Float64Array(n), xi = new Float64Array(n), pr = new Float64Array(n), pi_ = new Float64Array(n);
      let k = 0; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const s = [-PI * tau / 2 + PI * tau * i / nu, -PI / 2 + PI * j / nv]; const r = S.all(s); sr[k] = s[0]; si[k] = s[1]; xr[k] = r.x[0]; xi[k] = r.x[1]; pr[k] = r.xp[0]; pi_[k] = r.xp[1]; k++; }
      const NB = 64, v = ex.view, buckets = Array.from({ length: NB * NB }, () => []);
      for (let q = 0; q < n; q++) { if (!isFinite(xr[q])) continue; const bx = Math.floor((xr[q] - v.x0) / (v.x1 - v.x0) * NB), by = Math.floor((xi[q] - v.y0) / (v.y1 - v.y0) * NB); if (bx >= 0 && bx < NB && by >= 0 && by < NB) buckets[by * NB + bx].push(q); }
      ex.samp = { sr, si, xr, xi, pr, pi: pi_, buckets, NB };
      drawPlanes(); drawSide(S);
    }
    function pullback(X, Y) {
      const v = ex.view, sp = ex.samp, NB = sp.NB, bx = Math.floor((X - v.x0) / (v.x1 - v.x0) * NB), by = Math.floor((Y - v.y0) / (v.y1 - v.y0) * NB);
      let best = -1, bd = Infinity;
      for (let rad = 0; rad < 6 && best < 0; rad++) for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue; const cx = bx + dx, cy = by + dy; if (cx < 0 || cy < 0 || cx >= NB || cy >= NB) continue;
        for (const q of sp.buckets[cy * NB + cx]) { const d = (sp.xr[q] - X) ** 2 + (sp.xi[q] - Y) ** 2; if (d < bd) { bd = d; best = q; } }
      }
      if (best < 0) return null;
      const s0 = [sp.sr[best], sp.si[best]], dxv = J.C.div([X - sp.xr[best], Y - sp.xi[best]], [sp.pr[best], sp.pi[best]]), s1 = [s0[0] + dxv[0], s0[1] + dxv[1]];
      return Math.abs(s1[1]) <= PI / 2 && Math.hypot(dxv[0], dxv[1]) < 0.3 ? s1 : s0;
    }
    function drawPlanes() {
      const S = ex.S, tau = ex.tau, v = ex.view;
      // s-plane canvas geometry: the rectangle keeps its true aspect ratio tau : 1
      const W = 520, h = Math.round(Math.min(300, Math.max(80, W / tau))), w = Math.round(Math.min(W, h * tau));
      sC.width = w; sC.height = h; ex.sGeom = { w, h }; sC.style.width = (100 * w / W).toFixed(2) + "%"; sC.style.margin = "0 auto";
      const rw = Math.max(2, Math.round(w / 2)), rh = Math.max(2, Math.round(h / 2)), off = new OffscreenCanvasShim(rw, rh), oc = off.ctx, img = oc.createImageData(rw, rh);
      for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
        const s = [-PI * tau / 2 + PI * tau * (i + 0.5) / rw, PI / 2 - PI * (j + 0.5) / rh], c = colY(S.all(s).y), o = 4 * (j * rw + i);
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      }
      oc.putImageData(img, 0, 0); ex.sImg = off.canvas;
      const NX = 240, off2 = new OffscreenCanvasShim(NX, NX), oc2 = off2.ctx, img2 = oc2.createImageData(NX, NX);
      for (let j = 0; j < NX; j++) for (let i = 0; i < NX; i++) {
        const X = v.x0 + (v.x1 - v.x0) * (i + 0.5) / NX, Y = v.y1 - (v.y1 - v.y0) * (j + 0.5) / NX, s = pullback(X, Y), o = 4 * (j * NX + i);
        const c = s ? colY(S.all(s).y) : [128, 128, 128]; img2.data[o] = c[0]; img2.data[o + 1] = c[1]; img2.data[o + 2] = c[2]; img2.data[o + 3] = 255;
      }
      oc2.putImageData(img2, 0, 0); ex.xImg = off2.canvas;
      // images of the grid lines Re s = const and Im s = const
      const lines = [];
      for (let a = 1; a < 12; a++) { const u = -PI * tau / 2 + PI * tau * a / 12; if (Math.abs(u) < 0.15) continue; const L = []; for (let j = 0; j <= 60; j++) L.push(S.x([u, -PI / 2 + PI * j / 60])); lines.push(L); }
      for (let b = 1; b < 6; b++) { const vv = -PI / 2 + PI * b / 6, L = []; for (let i = 0; i <= 240; i++) { const u = -PI * tau / 2 + PI * tau * i / 240; L.push(Math.hypot(u, vv) < 0.12 ? null : S.x([u, vv])); } lines.push(L); }
      ex.gridLines = lines;
      overlay(null, null);
    }
    function sToPix(s) { const { w, h } = ex.sGeom; return [(s[0] + PI * ex.tau / 2) / (PI * ex.tau) * w, (PI / 2 - s[1]) / PI * h]; }
    function xToPix(x) { const v = ex.view, W = xC.width; return [(x[0] - v.x0) / (v.x1 - v.x0) * W, (v.y1 - x[1]) / (v.y1 - v.y0) * W]; }
    function overlay(sMark, xMark) {
      const { w, h } = ex.sGeom, tau = ex.tau;
      sx.imageSmoothingEnabled = true; sx.drawImage(ex.sImg, 0, 0, w, h);
      sx.strokeStyle = "rgba(255,255,255,0.45)"; sx.lineWidth = 1;
      for (let a = 1; a < 12; a++) { const X = w * a / 12; sx.beginPath(); sx.moveTo(X, 0); sx.lineTo(X, h); sx.stroke(); }
      for (let b = 1; b < 6; b++) { const Y = h * b / 6; sx.beginPath(); sx.moveTo(0, Y); sx.lineTo(w, Y); sx.stroke(); }
      sx.strokeStyle = "#111"; sx.lineWidth = 5; sx.beginPath(); sx.moveTo(0, 1.5); sx.lineTo(w, 1.5); sx.moveTo(0, h - 1.5); sx.lineTo(w, h - 1.5); sx.stroke();
      const dot = (c, p, col, r) => { c.beginPath(); c.arc(p[0], p[1], r, 0, 2 * PI); c.fillStyle = col; c.fill(); c.lineWidth = 2; c.strokeStyle = "#fff"; c.stroke(); };
      dot(sx, sToPix([0, 0]), "#111", 4.5); dot(sx, sToPix([ex.S.h, 0]), "#111", 4.5);
      sx.font = "600 12px Inter,system-ui,sans-serif"; sx.fillStyle = "#111"; sx.strokeStyle = "rgba(255,255,255,0.85)"; sx.lineWidth = 3;
      const lab = (t, p) => { const x = Math.min(p[0] + 7, w - sx.measureText(t).width - 3); sx.strokeText(t, x, p[1] - 6); sx.fillText(t, x, p[1] - 6); };
      lab("x = ∞", sToPix([0, 0])); lab("x = 0", sToPix([ex.S.h, 0]));
      const W = xC.width; xx.imageSmoothingEnabled = true; xx.drawImage(ex.xImg, 0, 0, W, W);
      xx.strokeStyle = "rgba(255,255,255,0.45)"; xx.lineWidth = 1;
      for (const L of ex.gridLines) { xx.beginPath(); let pen = false; for (const x of L) { if (!x || !isFinite(x[0])) { pen = false; continue; } const p = xToPix(x); if (Math.abs(p[0]) > 4 * W || Math.abs(p[1]) > 4 * W) { pen = false; continue; } pen ? xx.lineTo(p[0], p[1]) : xx.moveTo(p[0], p[1]); pen = true; } xx.stroke(); }
      xx.strokeStyle = "#111"; xx.lineWidth = 4.5; xx.lineCap = "round";
      for (const sgn of [1, -1]) { xx.beginPath(); for (let i = 0; i <= 240; i++) { const x = ex.cut[i], p = xToPix([x[0], sgn * x[1]]); i ? xx.lineTo(p[0], p[1]) : xx.moveTo(p[0], p[1]); } xx.stroke(); }
      dot(xx, xToPix([0, 0]), "#111", 4.5);
      if (sMark) { dot(sx, sToPix(sMark), "#fcbf49", 7); }
      if (xMark) { const p = xToPix(xMark); if (p[0] > -20 && p[0] < W + 20 && p[1] > -20 && p[1] < W + 20) dot(xx, p, "#fcbf49", 7); }
    }
    function evPos(e, c) { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * c.width, (e.clientY - r.top) / r.height * c.height]; }
    sC.addEventListener("pointermove", (e) => { if (!ex.S) return; const [px, py] = evPos(e, sC), { w, h } = ex.sGeom, s = [-PI * ex.tau / 2 + PI * ex.tau * px / w, PI / 2 - PI * py / h]; overlay(s, ex.S.x(s)); });
    xC.addEventListener("pointermove", (e) => { if (!ex.S) return; const [px, py] = evPos(e, xC), v = ex.view, W = xC.width, X = v.x0 + (v.x1 - v.x0) * px / W, Y = v.y1 - (v.y1 - v.y0) * py / W; const s = pullback(X, Y); overlay(s, [X, Y]); });
    [sC, xC].forEach((c) => c.addEventListener("pointerleave", () => { if (ex.S) overlay(null, null); }));

    function drawSide(S) {
      const l = state.lam, T = ex.T, tau = ex.tau;
      const kap = S ? J.kappaTau(l, T, tau, 500) : NaN; ex.kappa = kap;
      const to = J.tCirc(l), ts = J.tStar(l);
      if (S) $("exRead").innerHTML = [["κ(τ, T)", fmt(kap, 5)], ["x₀", fmt(S.x0, 4)], ["outer edge a", fmt(ex.R, 4)], ["inner edge b", fmt(ex.bmin, 4)], ["∂²F₀/∂κ² = −2π/τ", fmt(-2 * PI / tau, 4)], ["branch of T", branchOf(T, l)], ["T∘, T*", fmt(to, 3) + ", " + fmt(ts, 3)]]
        .map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("");
      const d = S ? J.density(l, T, tau) : null;
      plot($("exRho"), () => ({ id: "rho", x: d ? [d.lo - 0.03 * (d.hi - d.lo), Math.min(0, d.hi + 0.05 * (d.hi - d.lo))] : [-1, 0], y: [0, d ? 1.12 * Math.max(...d.pts.map((p) => p[1])) : 1],
        xlabel: "−|x| along the cut", ylabel: "ρ", series: d ? [{ pts: d.pts, color: "var(--accent)", w: 2.6, fill: true }] : [] }));
      const kc = []; for (let t = 0.3; t <= 9.001; t += 0.15) { const k = J.kappaTau(l, T, t, 260); if (isFinite(k)) kc.push([t, k]); }
      const inII = T > to && T < ts, plat = inII ? J.kappaII(l, T) : NaN, kmax = Math.max(...kc.map((p) => p[1]), isFinite(plat) ? plat : 0, isFinite(kap) ? kap : 0) || 0.1;
      plot($("exKap"), () => ({ id: "kap", x: [0.3, 9], y: [0, 1.15 * kmax], xlabel: "modulus τ", ylabel: "κ",
        series: [{ pts: kc, color: inII ? "var(--dense)" : "var(--pure)", w: 2.4 }], hlines: isFinite(plat) ? [{ y: plat, color: "var(--dense)" }] : [],
        points: isFinite(kap) ? [{ x: tau, y: kap, color: "#fcbf49", r: 6 }] : [],
        labels: isFinite(plat) ? [{ x: 9, y: plat, text: "closed-form plateau κ_II(T)", anchor: "end", dy: -8, color: "var(--dense)" }] : [] }));
      PH.mark(T, kap);
    }
    const recompute = debounce(compute, 90);
    $("exT").addEventListener("input", () => { ex.T = +$("exT").value; $("exTo").textContent = ex.T.toFixed(2); recompute(); });
    $("exTau").addEventListener("input", () => { ex.tau = +$("exTau").value; $("exTauo").textContent = ex.tau.toFixed(2); recompute(); });
    function preset(name) {
      const l = state.lam; let T, tau;
      if (name === "pure") { T = -1; const m = J.kappaMax(l, T); tau = m ? m.tau : 1.6; } else if (name === "dilute") { T = J.tStar(l); tau = 9; } else { T = 0.3; tau = 4; }
      ex.T = T; ex.tau = tau; $("exT").value = T; $("exTau").value = tau;
      ["ePure", "eDilute", "eDense"].forEach((id) => $(id).classList.toggle("on", id === { pure: "ePure", dilute: "eDilute", dense: "eDense" }[name]));
      compute();
    }
    $("ePure").addEventListener("click", () => preset("pure")); $("eDilute").addEventListener("click", () => preset("dilute")); $("eDense").addEventListener("click", () => preset("dense"));
    lamListeners.push(debounce(compute, 150));
    return { compute, get T() { return ex.T; }, get kappa() { return ex.kappa; } };
  })();

  /* tiny offscreen canvas helper (works where OffscreenCanvas is missing) */
  function OffscreenCanvasShim(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; this.canvas = c; this.ctx = c.getContext("2d"); }

  /* =================== 5. phase diagram =================== */
  var PH = (() => {
    const cache = new Map(); let job = 0, mark = null;
    function data(l) {
      if (cache.has(l)) return cache.get(l);
      const to = J.tCirc(l), ts = J.tStar(l), II = [];
      for (let i = 0; i <= 80; i++) { const T = to + (ts - to) * i / 80; II.push([T, J.kappaII(l, T)]); }
      const d = { to, ts, II, I: [], III: [], done: false }; cache.set(l, d); return d;
    }
    function fill(l) {
      const d = data(l); if (d.done) return; const my = ++job;
      const Ts = [];
      for (let T = -3; T < d.to - 0.03; T += 0.15) Ts.push(["I", T]);
      for (let T = d.ts + 0.03; T <= 3.0001; T += 0.12) if (Math.abs(T - 1) > 0.04) Ts.push(["III", T]);
      let i = 0;
      const stepf = () => {
        if (my !== job) return; const t0 = performance.now();
        while (i < Ts.length && performance.now() - t0 < 30) { const [b, T] = Ts[i++]; const m = J.kappaMax(l, T); if (m && m.kappa > 0) d[b].push([T, m.kappa]); }
        draw(); if (i < Ts.length) setTimeout(stepf, 0); else { d.done = true; d.I.sort((a, b) => a[0] - b[0]); d.III.sort((a, b) => a[0] - b[0]); draw(); }
      };
      $("phMsg").textContent = "computing branches I and III from the exact solution…"; setTimeout(stepf, 30);
    }
    function draw() {
      const l = state.lam, d = data(l), asym = [], asym2 = [];
      for (let T = 0.8; T <= 3; T += 0.05) asym.push([T, 1 / (12 * Math.sqrt(3) * T * T)]);
      for (let T = -3; T <= -0.8; T += 0.05) asym2.push([T, 1 / (12 * Math.sqrt(3) * T * T)]);
      const kstar = J.kappaII(l, d.ts), ymax = 1.35 * Math.max(...d.II.map((p) => p[1]), kstar);
      const III = [[d.ts, kstar]].concat(d.III), I = d.I.concat(d.I.length ? [[d.to, J.kappaII(l, d.to)]] : []);
      if (d.done) $("phMsg").textContent = d.I.length ? "" : "Branch I: no real root of (B.4) was found on this grid, so only its asymptote is shown.";
      plot($("phasePlot"), () => ({ id: "ph", x: [-3, 3], y: [0, ymax], xlabel: "temperature T", ylabel: "κ",
        bands: [{ x: [d.to, d.ts], color: "var(--dense)", opacity: 0.06 }],
        series: [{ pts: asym, color: "var(--muted)", w: 1.4, dash: "5 4" }, { pts: asym2, color: "var(--muted)", w: 1.4, dash: "5 4" },
          { pts: I, color: "var(--pure)", w: 2.6, fill: true }, { pts: III, color: "var(--pure)", w: 2.6, fill: true }, { pts: d.II, color: "var(--dense)", w: 3.4, fill: true }],
        vlines: [{ x: d.to, color: "var(--muted)", dash: "2 4" }, { x: d.ts, color: "var(--muted)", dash: "2 4" }],
        points: [{ x: d.ts, y: kstar, color: "var(--tri)", r: 6.5 }].concat(mark && isFinite(mark[1]) ? [{ x: mark[0], y: mark[1], color: "#fcbf49", r: 6 }] : []),
        labels: [{ x: d.to, y: ymax, text: "T∘", dy: 16, dx: -6, anchor: "end" }, { x: d.ts, y: ymax, text: "T*", dy: 16, dx: 6 },
          { x: (d.to + d.ts) / 2, y: ymax * 0.93, text: "II dense", dy: 4, anchor: "middle", color: "var(--dense)" },
          { x: 2.2, y: 1 / (12 * Math.sqrt(3) * 4.84), text: "III", dy: -14, anchor: "middle", color: "var(--pure)" }, { x: -2.2, y: 1 / (12 * Math.sqrt(3) * 4.84), text: "I", dy: -14, anchor: "middle", color: "var(--pure)" },
          { x: d.ts, y: kstar, text: "tricritical", dx: 10, dy: -8, color: "var(--tri)" }] }));
    }
    function drawTemps() {
      const l = state.lam, a = [], b = [];
      for (let x = 0.01; x <= 0.95; x += 0.005) { if (Math.abs(x - 1 / 3) < 0.004) { a.push([NaN, NaN]); b.push([NaN, NaN]); continue; } a.push([x, J.tCirc(x)]); b.push([x, J.tStar(x)]); }
      plot($("tempPlot"), () => ({ id: "tp", x: [0, 0.95], y: [-1.2, 1.2], xlabel: "λ", ylabel: "T", series: [{ pts: a, color: "var(--dilute)", w: 2.4 }, { pts: b, color: "var(--tri)", w: 2.4 }],
        vlines: [{ x: l, color: "var(--accent)", dash: "3 3" }], points: [{ x: l, y: J.tCirc(l), color: "var(--dilute)" }, { x: l, y: J.tStar(l), color: "var(--tri)" }] }));
    }
    const all = () => { draw(); fill(state.lam); drawTemps(); };
    lamListeners.push(debounce(all, 200));
    return { all, mark(T, k) { mark = [T, k]; draw(); } };
  })();

  /* =================== 6. dictionary and exponents =================== */
  (() => {
    function draw() {
      const l = state.lam, b2 = (1 - l) / (1 + l), nuS = Math.min((1 + l) / (1 - l), (3 - l) / (1 + l)), th = l < 1 / 3 ? 2 * l / (1 + l) : 0.5;
      const rows = [
        ["β²_SG / 8π", "1/(1+λ)", 1 / (1 + l)], ["Zamolodchikov p", "1/λ", 1 / l], ["b", "√((1−λ)/(1+λ))", Math.sqrt(b2)],
        ["R_UV, R_IR (flat)", "√(1+λ), √(1−λ)", [Math.sqrt(1 + l), Math.sqrt(1 - l)]], ["R_UV, R_IR (gravity)", "(1+λ)/2, (1−λ)/2", [(1 + l) / 2, (1 - l) / 2]],
        ["loop fugacity on the honeycomb", "n = 2cos 3πλ", 2 * Math.cos(3 * PI * l)], ["dense exponent", "ν = b²", b2],
        ["tricritical exponent", "ν* = min((1+λ)/(1−λ), (3−λ)/(1+λ))", nuS], ["temperature dimension", l < 1 / 3 ? "θ = 2λ/(1+λ)" : "θ = 1/2", th],
        ["special temperatures", "T∘, T*", [J.tCirc(l), J.tStar(l)]], ["tricritical coupling", "κ* = κ_II(T*)", J.kappaII(l, J.tStar(l))], ["six-vertex point", "κ_c(T = 0)", J.kappaII(l, 0)],
        ["scaling limit at T*", "", l < 1 / 3 ? "sine-Liouville gravity, (6.32)" : "new scaling, (6.40)"]];
      $("dictTable").innerHTML = `<tr><th>quantity</th><th>formula</th><th>value at λ = ${l.toFixed(2)}</th></tr>` + rows.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td class="num">${typeof r[2] === "string" ? esc(r[2]) : Array.isArray(r[2]) ? r[2].map((v) => fmt(v, 4)).join(", ") : fmt(r[2], 4)}</td></tr>`).join("");
      const dD = [], dS = [], dA = [], dB = [], tt = [];
      for (let x = 0; x <= 0.95; x += 0.005) { dD.push([x, (1 - x) / (1 + x)]); dS.push([x, Math.min((1 + x) / (1 - x), (3 - x) / (1 + x))]); dA.push([x, (1 + x) / (1 - x)]); dB.push([x, (3 - x) / (1 + x)]); tt.push([x, x < 1 / 3 ? 2 * x / (1 + x) : 0.5]); }
      plot($("expPlot"), () => ({ id: "ep", x: [0, 0.95], y: [0, 4.2], xlabel: "λ", ylabel: "ν",
        series: [{ pts: dA, color: "var(--tri)", w: 1.2, dash: "2 4" }, { pts: dB, color: "var(--tri)", w: 1.2, dash: "2 4" }, { pts: dD, color: "var(--dense)", w: 2.6 }, { pts: dS, color: "var(--tri)", w: 3 }],
        vlines: [{ x: 1 / 3, color: "var(--muted)", dash: "4 4" }, { x: l, color: "var(--accent)", dash: "2 3" }],
        points: [{ x: l, y: b2, color: "var(--dense)" }, { x: l, y: nuS, color: "var(--tri)" }, { x: 1 / 3, y: 2, color: "var(--ink)", r: 4 }],
        labels: [{ x: 1 / 3, y: 2, text: "(1/3, 2)", dx: 8, dy: 18 }] }));
      plot($("thetaPlot"), () => ({ id: "th", x: [0, 0.95], y: [0, 0.6], xlabel: "λ", ylabel: "θ", series: [{ pts: tt, color: "var(--dilute)", w: 3 }],
        vlines: [{ x: 1 / 3, color: "var(--muted)", dash: "4 4" }, { x: l, color: "var(--accent)", dash: "2 3" }], points: [{ x: l, y: th, color: "var(--dilute)" }],
        labels: [{ x: 0.36, y: 0.5, text: "kink at λ = 1/3", dy: 22 }] }));
    }
    lamListeners.push(draw); draw();
  })();

  /* =================== 7. scaling limit =================== */
  (() => {
    const tList = [-1e5, -1e4, -1e3, -300, -100, -30, -10, -3, -1, -0.3, 0, 0.3, 1, 3], crossTs = [-1e5, -1e3, -30, -3, 0, 3];
    const crossCols = ["#c2334a", "#0b3c5d", "#00798c", "#3e8914", "#edae49", "#6a4c93"];
    const tLabel = (t) => Math.abs(t) >= 1000 ? "−10" + String(Math.round(Math.log10(-t))).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]) : String(t).replace("-", "−");
    const cache = new Map();
    function draw() {
      const l = state.lam, t = tList[+$("scT").value], b2 = (1 - l) / (1 + l), nuS = Math.min((1 + l) / (1 - l), (3 - l) / (1 + l)), sb = J.sB(l);
      $("scTo").textContent = tLabel(t);
      // x' in units of the scale M; each curve's Y divided by its largest |Y| on the window, so different t compare
      const curve = (tt) => { const M = J.MofL(l, 1, tt), raw = [];
        for (let s = sb - 3.2; s <= sb + 2.2; s += 0.02) { const x = J.xS(l, M, s) / M; if (x >= -10) raw.push([x, J.yS(l, M, tt, s)]); }
        const nY = Math.max(...raw.map((p) => Math.abs(p[1]))) || 1;
        return { pts: raw.map((p) => [p[0], p[1] / nY]), bp: [J.xS(l, M, sb) / M, J.yS(l, M, tt, sb) / nY] }; };
      const c0 = curve(0), c1 = curve(t);
      plot($("scCurve"), () => ({ id: "scc", x: [-10, 0], y: [-1.1, 1.1], xlabel: "x′ / M", ylabel: "Ỹ (normalised)",
        series: [{ pts: c0.pts, color: "var(--muted)", w: 1.4, dash: "4 4" }, { pts: c1.pts, color: "var(--accent)", w: 2.6 }],
        points: [{ x: c1.bp[0], y: c1.bp[1], color: "var(--orange)" }] }));
      const r1 = J.rhoScaling(l, t, 7, 0.08), r0 = J.rhoScaling(l, 0, 7, 0.08), rr = r1.concat(r0).filter((p) => p[1] > 0);
      plot($("scRho"), () => ({ id: "scr", logx: true, logy: true, x: [Math.min(...rr.map((p) => p[0])), Math.max(...rr.map((p) => p[0]))], y: [Math.min(...rr.map((p) => p[1])) * 0.8, Math.max(...rr.map((p) => p[1])) * 1.3],
        xlabel: "|x|", ylabel: "ρ", series: [{ pts: r0, color: "var(--muted)", w: 1.4, dash: "4 4" }, { pts: r1, color: "var(--accent)", w: 2.6 }] }));
      const smax = l < 1 / 3 ? 40 : 75, key = l + ":" + smax;
      if (!cache.has(key)) cache.set(key, crossTs.map((tt) => J.localExp(l, tt, smax).filter((p) => p[1] > 0 && p[1] < 3)));
      const cur = J.localExp(l, t, smax).filter((p) => p[1] > 0 && p[1] < 3);
      plot($("scExp"), () => ({ id: "sce", x: [-4, 8], y: [0, 2.6], xlabel: "log₁₀|x|", ylabel: "ν_loc",
        series: cache.get(key).map((pts, i) => ({ pts, color: crossCols[i], w: 1.3 })).concat([{ pts: cur, color: "var(--ink)", w: 3 }]),
        hlines: [{ y: b2, color: "var(--dense)" }, { y: nuS, color: "var(--tri)" }],
        labels: [{ x: -3.8, y: b2, text: "dense b² = " + fmt(b2, 3), dy: -7, color: "var(--dense)" }, { x: 7.8, y: nuS, text: "tricritical ν* = " + fmt(nuS, 3), dy: -7, anchor: "end", color: "var(--tri)" }] }));
    }
    const d = debounce(draw, 120); $("scT").addEventListener("input", () => { $("scTo").textContent = tLabel(tList[+$("scT").value]); d(); }); lamListeners.push(d); draw();
  })();

  /* =================== 8. running radius =================== */
  (() => {
    const flow = (l) => { const out = []; for (let u = -4; u <= 5.0001; u += 0.1) { const t = -(10 ** u), M = J.MofL(l, 1, t), R = J.Reff(l, M, t), th = J.thatL(l, M, t); if (isFinite(R)) out.push([Math.log10(Math.abs(th)), R]); } return out; };
    const refs = [0.1, 0.3, 0.5, 0.7], cols = ["#0b3c5d", "#00798c", "#edae49", "#c2334a"], cache = new Map();
    const get = (l) => { if (!cache.has(l)) cache.set(l, flow(l)); return cache.get(l); };
    function draw() {
      const l = state.lam, cur = get(l), uv = J.Reff(l, J.MofL(l, 1, 0), 0);
      const series = refs.filter((r) => Math.abs(r - l) > 0.005).map((r) => ({ pts: get(r), color: cols[refs.indexOf(r)], w: 1.4, dash: r > 1 / 3 ? "6 4" : null }));
      series.push({ pts: cur, color: "var(--accent)", w: 3.2, dash: l > 1 / 3 ? "8 4" : null });
      plot($("reffPlot"), () => ({ id: "rf", x: [-4.2, 5.2], y: [0, 0.72], xlabel: "log₁₀|t̂|  (t < 0)", ylabel: "R_eff", series,
        hlines: [{ y: (1 - l) / 2, color: "var(--accent)", dash: "2 4" }],
        labels: [{ x: -4.1, y: 0.02, text: "UV (t̂ → 0)", dy: -6 }, { x: 5.1, y: 0.02, text: "IR (t̂ → −∞)", dy: -6, anchor: "end" }] }));
      $("reffKey").innerHTML = refs.filter((r) => Math.abs(r - l) > 0.005).map((r) => `<span><i style="background:${cols[refs.indexOf(r)]}"></i>λ = ${r}</span>`).join("") +
        `<span><i style="background:var(--accent);height:4px"></i>λ = ${l.toFixed(2)}: ${fmt(uv, 3)} → ${fmt((1 - l) / 2, 3)}${l < 1 / 3 ? ` (expected ${fmt((1 + l) / 2, 3)} → ${fmt((1 - l) / 2, 3)})` : " (UV value anomalous)"}</span><span>dashed: λ > 1/3</span>`;
    }
    lamListeners.push(debounce(draw, 120)); draw();
  })();

  /* =================== 9. fixed-length disk =================== */
  (() => {
    const ts = [0, -1, -3, -10], cols = ["#6a4c93", "#00798c", "#0b3c5d", "#c2334a"];
    function draw() {
      const l = state.lam, c = J.cOf(l), b2 = (1 - l) / (1 + l);
      const data = ts.map((t) => { const out = []; for (let e = -1.5; e <= 0.8001; e += 0.05) { const ell = 10 ** e, W = J.Wfix(l, t, ell); if (W > 0) out.push([ell, W]); } return out; });
      const all = data.flat(), ymin = Math.min(...all.map((p) => p[1])), ymax = Math.max(...all.map((p) => p[1]));
      plot($("wPlot"), () => ({ id: "w1", logy: true, x: [0, 6.3], y: [ymin * 0.5, ymax * 2], xlabel: "boundary length ℓ", ylabel: "W̃(ℓ)", series: data.map((pts, i) => ({ pts, color: cols[i], w: 2.4 })) }));
      const scaled = data.map((pts, i) => { const M = J.MofL(l, 1, ts[i]); return pts.map((p) => [p[0], p[1] * Math.exp(2 * c * M * p[0])]); });
      const s2 = scaled.flat(), sy0 = Math.min(...s2.map((p) => p[1])), sy1 = Math.max(...s2.map((p) => p[1])), slope = -(1 + 1 / b2), x0 = 0.04, y0 = sy1 / 2;
      const ref = [[x0, y0], [x0 * 8, y0 * 8 ** slope]];
      plot($("wPlot2"), () => ({ id: "w2", logx: true, logy: true, x: [10 ** -1.5, 10 ** 0.8], y: [sy0 * 0.5, sy1 * 2], xlabel: "ℓ", ylabel: "W̃ e^{2cMℓ}",
        series: scaled.map((pts, i) => ({ pts, color: cols[i], w: 2.4 })).concat([{ pts: ref, color: "var(--muted)", w: 1.4, dash: "5 4" }]),
        labels: [{ x: x0 * 2.8, y: y0 * 2.8 ** slope, text: "slope −(1 + 1/b²) = " + fmt(slope, 3), dx: 8, dy: -6 }] }));
      $("wKey").innerHTML = ts.map((t, i) => `<span><i style="background:${cols[i]}"></i>t = ${String(t).replace("-", "−")}</span>`).join("") + `<span>decay rate 2cM, c = ${fmt(c, 4)}</span>`;
    }
    lamListeners.push(debounce(draw, 160)); draw();
  })();

  /* =================== 10. checks =================== */
  setTimeout(() => {
    const rows = [], C = J.C, sci = (v) => (v === 0 ? "0" : Math.abs(v).toExponential(1));
    const add = (sec, what, val, ok, kind) => rows.push([sec, what, val, ok, kind]);
    { const l = 0.2, T = 0.3, tau = 2, S = J.ellSol(l, T, tau), s0 = [0.37, 0.21], q = [Math.cos(PI * (1 - l)), Math.sin(PI * (1 - l))], a = S.all(s0);
      const r1 = C.abs(C.sub(S.x([s0[0] + PI * tau, s0[1]]), a.x)), r2 = C.abs(C.sub(S.x([s0[0], s0[1] + PI]), C.mul(q, a.x))), r3 = C.abs(C.sub(S.all([s0[0], s0[1] + PI]).y, C.mul(C.conj(q), a.y)));
      const r4 = C.abs(C.sub(C.mul(a.x, S.x([PI * (1 - l) * tau / 2 - s0[0], -s0[1]])), [S.x0 * S.x0, 0]));
      add("exact", "x(s + πτ) = x(s)   (4.32)", sci(r1), r1 < 1e-9, "identity"); add("exact", "x(s + iπ) = q x(s)   (4.32)", sci(r2), r2 < 1e-9, "identity");
      add("exact", "y(s + iπ) = q̄ y(s)   (4.32)", sci(r3), r3 < 1e-9, "identity"); add("exact", "x(s) x(βτ/2 − s) = x₀²   (4.43)", sci(r4), r4 < 1e-9, "identity");
      const dm = C.abs(C.sub(a.x, [2.466290098820603, -1.6496892372075795])); add("exact", "x(0.37 + 0.21i) at λ = 0.2, T = 0.3, τ = 2: this page vs Mathematica", sci(dm), dm < 1e-9, "cross-check");
      const k = J.kappaTau(l, T, tau, 800), dk = Math.abs(k - 0.07309350838317498); add("exact", "κ(τ = 2, T = 0.3), λ = 0.2: " + k.toFixed(10) + " vs Mathematica 0.0730935084", sci(dk), dk < 1e-8, "cross-check"); }
    { const d = J.density(0.1, 0.3, 4); let I = 0; for (let i = 1; i < d.pts.length; i++) I += (d.pts[i][0] - d.pts[i - 1][0]) * (d.pts[i][1] + d.pts[i - 1][1]) / 2; const k = J.kappaTau(0.1, 0.3, 4, 800), r = Math.abs(I / k - 1);
      add("exact", "∫ρ dx = κ   (λ = 0.1, T = 0.3, τ = 4), relative", sci(r), r < 1e-3, "consistency"); }
    { const k = J.kappaTau(0.2, 0, 6, 800), r = 1 - k / J.kappaII(0.2, 0); add("phases", "κ(τ = 6, T = 0) against the closed form κ_II(0), λ = 0.2 (gap closes like e^{−π(1−λ)τ})", sci(r), Math.abs(r) < 1e-3, "consistency"); }
    { let m = 0; for (const l of [0.1, 0.2, 0.3, 0.5, 0.8]) m = Math.max(m, Math.abs(J.ycMinus(l, J.tStar(l)))); add("phases", "y₋ᶜ(T*) = 0, the tricritical condition (6.9), max over λ ∈ {0.1 … 0.8}", sci(m), m < 1e-10, "identity"); }
    { const m = J.kappaMax(0.2, 3); const v = 9 * m.kappa, ref = 1 / (12 * Math.sqrt(3)); add("phases", "T² κ_III at T = 3 against the pure-gravity limit 1/(12√3) = " + ref.toFixed(4), v.toFixed(4), Math.abs(v / ref - 1) < 0.1, "consistency (asymptotic)"); }
    { let m = 0; for (const l of [0.2, 0.6]) for (const t of [-100, -3, 0, 3]) m = Math.max(m, Math.abs(J.muL(l, J.MofL(l, 1, t), t) - 1)); add("scaling", "equation of state |μ(M) − 1| after root-finding", sci(m), m < 1e-10, "identity"); }
    { const uv = J.Reff(0.2, J.MofL(0.2, 1, 0), 0), ir = J.Reff(0.2, J.MofL(0.2, 1, -1e5), -1e5); add("radius", "R_eff endpoints (UV, IR) at λ = 0.2 against (0.6, 0.4)", fmt(uv, 5) + ", " + fmt(ir, 5), Math.abs(uv - 0.6) < 1e-6 && Math.abs(ir - 0.4) < 0.01, "consistency"); }
    { const b = Math.sqrt(0.8 / 1.2), a1 = J.Kgen(b, -0.5, 1.1), a2 = J.Kgen(1 / b, 0.5, 1.1); add("disk", "reflection K^(b)_(−α) = K^(1/b)_α   (6.55)", sci(Math.abs(a1 - a2)), Math.abs(a1 - a2) < 1e-10, "identity"); }
    { const s = (Math.log(J.Wfix(0.2, 0, 1.1e-4)) - Math.log(J.Wfix(0.2, 0, 1e-4))) / Math.log(1.1); add("disk", "small-ℓ slope of W̃ against −(1 + 1/b²) = −2.5 (λ = 0.2)", fmt(s, 4), Math.abs(s + 2.5) < 0.02, "consistency"); }
    { const sim = SIMU.sim, F = sim.faces().F; add("simulator", `planarity of the live surface: faces = N/2 + 2 (N = ${sim.N})`, `${F} = ${sim.N / 2 + 2}`, F === sim.N / 2 + 2, "identity"); }
    $("checkTable").innerHTML = `<tr><th>topic</th><th>check</th><th>result</th><th>status</th></tr>` + rows.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td class="num">${esc(r[2])}</td><td class="${r[3] ? "ok" : "bad"}">${r[3] ? "✓ " : "✗ "}${esc(r[4])}</td></tr>`).join("");
  }, 400);

  /* initial state: the shared λ is 0.2 in the markup; compute the two heavy sections once */
  PH.all();
  EX.compute();
}
