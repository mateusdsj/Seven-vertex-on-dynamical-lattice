/* Monte Carlo of the gravitational seven-vertex model, eq. (2.17), plus a live 3D drawing of the dual triangulation.
   Port of jkl_mc/mc7v.c: planar cubic maps (half-edges, no tadpoles) carrying self- and mutually-avoiding loops,
   weight T^(-V_loops) prod_loops 2 cos(pi lambda (L-R)/2). Moves: Whitehead flips of loop-free edges, face toggles. */
(function (G) {
  "use strict";
  const sg = (h) => 3 * ((h / 3) | 0) + ((h + 1) % 3);

  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  class Sim {
    constructor(N, seed) {
      N = Math.max(8, N - (N % 2)); this.N = N; this.H = 3 * N; this.rand = rng(seed || 7);
      this.al = new Int32Array(this.H); this.oc = new Uint8Array(this.H); this.stamp = new Int32Array(N); this.cur = 1;
      const K = N / 2, al = this.al;   // prism graph: outer ring 0..K-1, inner ring K..N-1
      for (let i = 0; i < K; i++) {
        const o = i, inn = K + i, op = (i + 1) % K, inp = K + (i + 1) % K;
        al[3 * o] = 3 * op + 2; al[3 * op + 2] = 3 * o; al[3 * o + 1] = 3 * inn + 1; al[3 * inn + 1] = 3 * o + 1; al[3 * inn + 2] = 3 * inp; al[3 * inp] = 3 * inn + 2;
      }
      this.T = 1.45; this.lam = 0.05; this.sign = 1; this.sweeps = 0; this.tries = 0;
      this.faceBuf = new Int32Array(this.H); this.vBuf = new Int32Array(this.N);
    }
    vdeg(v) { const o = this.oc; return o[3 * v] + o[3 * v + 1] + o[3 * v + 2]; }
    traceLoop(v, st, info) {
      const oc = this.oc, al = this.al;
      const h0 = oc[3 * v] ? 3 * v : oc[3 * v + 1] ? 3 * v + 1 : 3 * v + 2; let x = h0, m = 0, L = 0;
      do { const y = al[x]; this.stamp[(y / 3) | 0] = st; L++; const a = sg(y), b = sg(a); if (oc[a]) { x = a; m--; } else { x = b; m++; } } while (x !== h0);
      if (info) { info.len = L; info.m = m; }
      return 2 * Math.cos(Math.PI * this.lam * m / 2);
    }
    loopsThrough(vs, nv) {
      let p = 1; const st = ++this.cur;
      for (let i = 0; i < nv; i++) { const v = vs[i]; if (this.vdeg(v) && this.stamp[v] !== st) p *= this.traceLoop(v, st); }
      return p;
    }
    faceMove() {
      const al = this.al, oc = this.oc, fb = this.faceBuf, vb = this.vBuf;
      const h = (this.rand() * this.H) | 0; let nf = 0, x = h;
      do { fb[nf++] = x; x = sg(al[x]); } while (x !== h);
      const st = ++this.cur; let nv = 0;
      for (let i = 0; i < nf; i++) { const a = (fb[i] / 3) | 0, b = (al[fb[i]] / 3) | 0; if (this.stamp[a] !== st) { this.stamp[a] = st; vb[nv++] = a; } if (this.stamp[b] !== st) { this.stamp[b] = st; vb[nv++] = b; } }
      let occB = 0; for (let i = 0; i < nv; i++) if (this.vdeg(vb[i])) occB++;
      const wB = this.loopsThrough(vb, nv);
      for (let i = 0; i < nf; i++) { const y = fb[i]; oc[y] ^= 1; oc[al[y]] = oc[y]; }
      let occA = 0; for (let i = 0; i < nv; i++) if (this.vdeg(vb[i])) occA++;
      const wA = this.loopsThrough(vb, nv);
      let r = Math.pow(this.T, -(occA - occB)) * (wA / wB); if (wB === 0) r = 1;
      if (this.rand() < Math.abs(r)) { if (r < 0) this.sign = -this.sign; return true; }
      for (let i = 0; i < nf; i++) { const y = fb[i]; oc[y] ^= 1; oc[al[y]] = oc[y]; }
      return false;
    }
    flipMove() {
      const al = this.al, h = (this.rand() * this.H) | 0, hp = al[h], u = (h / 3) | 0, v = (hp / 3) | 0;
      if (u === v || this.vdeg(u) || this.vdeg(v)) return false;
      const h1 = sg(h), h2 = sg(h1), k1 = sg(hp), k2 = sg(k1), A = al[h1], B = al[h2], Cc = al[k1], D = al[k2];
      const q = (z) => (z / 3) | 0;
      if (A === h2 || A === k1 || A === k2 || B === k1 || B === k2 || Cc === k2 || q(A) === u || q(B) === u || q(Cc) === v || q(D) === v || q(A) === v || q(B) === v || q(Cc) === u || q(D) === u) return false;
      al[h1] = D; al[D] = h1; al[h2] = A; al[A] = h2; al[k1] = B; al[B] = k1; al[k2] = Cc; al[Cc] = k2;
      return true;
    }
    /* forget the prism start: randomise the graph at very high T (almost no loops, flips are free), then cool */
    thermalize(sweepsHot, sweepsCold) { const T = this.T; this.T = 60; for (let i = 0; i < sweepsHot; i++) this.run(this.H); this.T = T; for (let i = 0; i < sweepsCold; i++) this.run(this.H); this.tries = 0; this.sweeps = 0; }
    run(moves) { for (let k = 0; k < moves; k++) { if (this.rand() < 0.5) this.flipMove(); else this.faceMove(); } this.tries += moves; this.sweeps = this.tries / this.H; }
    /* faces of the cubic map = vertices of the dual triangulation */
    faces() {
      const H = this.H, al = this.al, f = new Int32Array(H).fill(-1); let F = 0;
      for (let h = 0; h < H; h++) if (f[h] < 0) { let x = h; do { f[x] = F; x = sg(al[x]); } while (x !== h); F++; }
      return { f, F };
    }
    /* every loop: its vertices, length and turning number m = L - R (orientation is arbitrary) */
    loops() {
      const out = [], loopOf = new Int32Array(this.N).fill(-1), oc = this.oc, al = this.al;
      for (let v = 0; v < this.N; v++) if (this.vdeg(v) && loopOf[v] < 0) {
        const id = out.length, h0 = oc[3 * v] ? 3 * v : oc[3 * v + 1] ? 3 * v + 1 : 3 * v + 2; let x = h0, m = 0, L = 0;
        do { const y = al[x]; loopOf[(y / 3) | 0] = id; L++; const a = sg(y), b = sg(a); if (oc[a]) { x = a; m--; } else { x = b; m++; } } while (x !== h0);
        out.push({ len: L, m, w: 2 * Math.cos(Math.PI * this.lam * m / 2) });
      }
      return { list: out, loopOf };
    }
    occupied() { let c = 0; for (let v = 0; v < this.N; v++) if (this.vdeg(v)) c++; return c; }
  }

  /* ---------- persistent dual-vertex labels + force-directed 3D layout ---------- */
  class Layout {
    constructor(sim) { this.sim = sim; const { f, F } = sim.faces(); this.lab = f; this.F = F; this.pos = new Float64Array(3 * F); this.vel = new Float64Array(3 * F); const r = rng(3);
      for (let i = 0; i < F; i++) { const z = 2 * r() - 1, t = 2 * Math.PI * r(), s = Math.sqrt(1 - z * z), R = Math.sqrt(F) * 0.6; this.pos[3 * i] = R * s * Math.cos(t); this.pos[3 * i + 1] = R * s * Math.sin(t); this.pos[3 * i + 2] = R * z; } }
    /* re-identify faces after flips by majority vote of their half-edges' old labels */
    relabel() {
      const { f, F } = this.sim.faces(), H = this.sim.H, old = this.lab, map = new Int32Array(F).fill(-1), used = new Uint8Array(this.F);
      const counts = new Map(), members = Array.from({ length: F }, () => []);
      for (let h = 0; h < H; h++) members[f[h]].push(h);
      const order = members.map((m, i) => i).sort((a, b) => members[b].length - members[a].length);
      for (const nf of order) { counts.clear(); let best = -1, bc = 0; for (const h of members[nf]) { const o = old[h]; const c = (counts.get(o) || 0) + 1; counts.set(o, c); if (c > bc && !used[o]) { bc = c; best = o; } } if (best >= 0) { map[nf] = best; used[best] = 1; } }
      const free = []; for (let i = 0; i < this.F; i++) if (!used[i]) free.push(i);
      const fresh = [];
      for (let nf = 0; nf < F; nf++) if (map[nf] < 0) { map[nf] = free.pop(); fresh.push(map[nf]); }
      const lab = new Int32Array(H); for (let h = 0; h < H; h++) lab[h] = map[f[h]];
      this.lab = lab;
      for (const i of fresh) this.place(i);
    }
    place(i) {   // put a re-created dual vertex at the mean of its neighbours
      const lab = this.lab, al = this.sim.al; let sx = 0, sy = 0, sz = 0, n = 0;
      for (let h = 0; h < this.sim.H; h++) if (lab[h] === i) { const j = lab[al[h]]; if (j !== i) { sx += this.pos[3 * j]; sy += this.pos[3 * j + 1]; sz += this.pos[3 * j + 2]; n++; } }
      if (n) { this.pos[3 * i] = sx / n + 0.1; this.pos[3 * i + 1] = sy / n; this.pos[3 * i + 2] = sz / n; }
    }
    /* spring-electrical embedding: linear springs on dual edges, repulsion ~ d^-3 between all pairs (the
       short-range repulsion keeps triangles evenly sized); each vertex moves along its force by at most `step` */
    step(iters, step) {
      step = step || 0.15;
      const F = this.F, P = this.pos, al = this.sim.al, lab = this.lab, H = this.sim.H, f = this.vel;
      for (let it = 0; it < iters; it++) {
        f.fill(0);
        for (let i = 0; i < F; i++) { const xi = P[3 * i], yi = P[3 * i + 1], zi = P[3 * i + 2]; let fx = 0, fy = 0, fz = 0;
          for (let j = i + 1; j < F; j++) {
            const dx = xi - P[3 * j], dy = yi - P[3 * j + 1], dz = zi - P[3 * j + 2], r2 = dx * dx + dy * dy + dz * dz + 1e-4, k = 1 / (r2 * r2);
            fx += k * dx; fy += k * dy; fz += k * dz; f[3 * j] -= k * dx; f[3 * j + 1] -= k * dy; f[3 * j + 2] -= k * dz;
          }
          f[3 * i] += fx; f[3 * i + 1] += fy; f[3 * i + 2] += fz; }
        for (let h = 0; h < H; h++) { const h2 = al[h]; if (h2 < h) continue; const i = lab[h], j = lab[h2]; if (i === j) continue;
          const dx = P[3 * j] - P[3 * i], dy = P[3 * j + 1] - P[3 * i + 1], dz = P[3 * j + 2] - P[3 * i + 2];
          f[3 * i] += dx; f[3 * i + 1] += dy; f[3 * i + 2] += dz; f[3 * j] -= dx; f[3 * j + 1] -= dy; f[3 * j + 2] -= dz; }
        let cx = 0, cy = 0, cz = 0;
        for (let i = 0; i < F; i++) { const fx = f[3 * i], fy = f[3 * i + 1], fz = f[3 * i + 2], n = Math.hypot(fx, fy, fz) + 1e-12, s = Math.min(step, n) / n;
          P[3 * i] += s * fx; P[3 * i + 1] += s * fy; P[3 * i + 2] += s * fz; cx += P[3 * i]; cy += P[3 * i + 1]; cz += P[3 * i + 2]; }
        cx /= F; cy /= F; cz /= F; for (let i = 0; i < F; i++) { P[3 * i] -= cx; P[3 * i + 1] -= cy; P[3 * i + 2] -= cz; }
      }
    }
    anneal() { for (const st of [1, 0.5, 0.25, 0.12, 0.06]) this.step(80, st); }
  }

  /* ---------- canvas renderer ---------- */
  const LOOPCOLS = [[59, 31, 92], [181, 23, 158], [247, 127, 0], [252, 191, 73]];
  function grad(t) { t = Math.max(0, Math.min(1, t)) * 3; const i = Math.min(2, Math.floor(t)), f = t - i, a = LOOPCOLS[i], b = LOOPCOLS[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }

  function render(ctx, W, H, sim, lay, view, loopsInfo, opts) {
    const P = lay.pos, F = lay.F, lab = lay.lab, al = sim.al, oc = sim.oc;
    const rr = new Float64Array(F); for (let i = 0; i < F; i++) rr[i] = Math.hypot(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
    rr.sort(); const rms = rr[Math.floor(0.92 * (F - 1))] || 1;
    const cy = Math.cos(view.yaw), syw = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const S = Math.min(W, H) * 0.44 * view.zoom / rms, cam = 3.2 * rms;
    const X = new Float64Array(F), Y = new Float64Array(F), Z = new Float64Array(F), R3 = new Float64Array(3 * F);
    for (let i = 0; i < F; i++) {
      const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
      const x1 = cy * x + syw * z, z1 = -syw * x + cy * z, y2 = cp * y - sp * z1, z2 = sp * y + cp * z1;
      R3[3 * i] = x1; R3[3 * i + 1] = y2; R3[3 * i + 2] = z2;
      const pf = cam / (cam + z2); X[i] = W / 2 + S * x1 * pf; Y[i] = H / 2 - S * y2 * pf; Z[i] = z2;
    }
    const N = sim.N, order = []; for (let u = 0; u < N; u++) { const a = lab[3 * u], b = lab[3 * u + 1], c = lab[3 * u + 2]; if (a !== b && b !== c && a !== c) order.push(u); }
    const depth = new Float64Array(N); for (const u of order) depth[u] = Z[lab[3 * u]] + Z[lab[3 * u + 1]] + Z[lab[3 * u + 2]];
    order.sort((p, q) => depth[q] - depth[p]);
    const base = opts.surface, light = [-0.35, 0.55, -0.76];
    const { list, loopOf } = loopsInfo; let lmax = 4; for (const L of list) lmax = Math.max(lmax, L.len);
    const mid = (h) => { const i = lab[h], j = lab[al[h]]; return [(X[i] + X[j]) / 2, (Y[i] + Y[j]) / 2]; };
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    for (const u of order) {
      const a = lab[3 * u], b = lab[3 * u + 1], c = lab[3 * u + 2];
      const ux = R3[3 * b] - R3[3 * a], uy = R3[3 * b + 1] - R3[3 * a + 1], uz = R3[3 * b + 2] - R3[3 * a + 2];
      const vx = R3[3 * c] - R3[3 * a], vy = R3[3 * c + 1] - R3[3 * a + 1], vz = R3[3 * c + 2] - R3[3 * a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nn = Math.hypot(nx, ny, nz) || 1;
      const lit = Math.abs((nx * light[0] + ny * light[1] + nz * light[2]) / nn), fog = Math.max(0, Math.min(1, 0.5 + 0.5 * Z[a] / (2 * rms)));
      const occ = oc[3 * u] + oc[3 * u + 1] + oc[3 * u + 2] > 0, col = occ ? opts.surfaceLoop : base, k = (0.62 + 0.38 * lit) * (1 - 0.25 * fog);
      ctx.beginPath(); ctx.moveTo(X[a], Y[a]); ctx.lineTo(X[b], Y[b]); ctx.lineTo(X[c], Y[c]); ctx.closePath();
      ctx.fillStyle = `rgb(${col[0] * k | 0},${col[1] * k | 0},${col[2] * k | 0})`; ctx.fill();
      ctx.strokeStyle = opts.edge; ctx.lineWidth = 0.6; ctx.stroke();
      if (occ) {
        const hs = []; for (let d = 0; d < 3; d++) if (oc[3 * u + d]) hs.push(3 * u + d);
        const L = list[loopOf[u]]; let rgb;
        if (opts.colorBy === "sign") rgb = L.w < 0 ? [0, 190, 220] : grad(0.35 + 0.65 * Math.min(1, Math.log(L.len) / Math.log(lmax)));
        else rgb = grad(Math.min(1, Math.max(0, (Math.log(L.len) - Math.log(3)) / (Math.log(lmax) - Math.log(3) + 1e-9))));
        const p = mid(hs[0]), q = mid(hs[1]), cx = (X[a] + X[b] + X[c]) / 3, cyy = (Y[a] + Y[b] + Y[c]) / 3;
        const wpx = Math.max(1.2, Math.min(4.5, S * 0.07 * (1 + 1.6 * L.len / lmax)));
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(cx, cyy, q[0], q[1]);
        ctx.strokeStyle = `rgb(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0})`; ctx.lineWidth = wpx; ctx.stroke();
      }
    }
  }

  G.Surf = { Sim, Layout, render, grad };
})(typeof window !== "undefined" ? window : globalThis);
