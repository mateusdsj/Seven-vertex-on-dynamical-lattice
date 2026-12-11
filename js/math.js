/* Seven-vertex matrix model: exact elliptic solution and scaling limit.
   Ports of the Wolfram functions in JKLPaper.wb (equation numbers refer to the JHEP draft). */
(function (G) {
  "use strict";
  const PI = Math.PI;

  /* ---------- complex numbers as [re, im] ---------- */
  const C = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
    mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
    div: (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; },
    scale: (a, k) => [a[0] * k, a[1] * k],
    abs: (a) => Math.hypot(a[0], a[1]),
    arg: (a) => Math.atan2(a[1], a[0]),
    conj: (a) => [a[0], -a[1]],
  };

  /* ---------- theta function of eq. (4.34) ----------
     thS(s) = i sqrt(tau) e^{-s^2/(pi tau)} theta_1(-i s, e^{-pi tau})
            = 2 sqrt(tau) e^{-s^2/(pi tau)} sum_n (-1)^n e^{-pi tau (n+1/2)^2} sinh((2n+1) s)            */
  function thetaCoefs(tau) {
    const nmax = Math.ceil(4 / Math.sqrt(tau)) + 2, c = [], k = [];
    for (let n = 0; n <= nmax; n++) { c.push((n % 2 ? -1 : 1) * Math.exp(-PI * tau * (n + 0.5) ** 2)); k.push(2 * n + 1); }
    return { c, k, a: 1 / (PI * tau), pre: 2 * Math.sqrt(tau) };
  }
  /* real derivatives d^m thS / ds^m at real s, m = 0..3 */
  function thetaRealDer(tc, s, m) {
    const a = tc.a, E = Math.exp(-a * s * s);
    const Ed = [E, -2 * a * s * E, (4 * a * a * s * s - 2 * a) * E, (-8 * a ** 3 * s ** 3 + 12 * a * a * s) * E];
    const Gd = [0, 0, 0, 0];
    for (let i = 0; i < tc.c.length; i++) {
      const k = tc.k[i], sh = Math.sinh(k * s), ch = Math.cosh(k * s);
      Gd[0] += tc.c[i] * sh; Gd[1] += tc.c[i] * k * ch; Gd[2] += tc.c[i] * k * k * sh; Gd[3] += tc.c[i] * k * k * k * ch;
    }
    const binom = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]];
    let r = 0; for (let j = 0; j <= m; j++) r += binom[m][j] * Ed[j] * Gd[m - j];
    return tc.pre * r;
  }
  /* complex thS and thS' at complex z = [x, y] -> [th_re, th_im, dth_re, dth_im] */
  function thetaC(tc, zr, zi) {
    // E = exp(-a z^2)
    const a = tc.a, er = -a * (zr * zr - zi * zi), ei = -a * 2 * zr * zi;
    const em = Math.exp(er), Er = em * Math.cos(ei), Ei = em * Math.sin(ei);
    let Sr = 0, Si = 0, Dr = 0, Di = 0;
    for (let i = 0; i < tc.c.length; i++) {
      const k = tc.k[i], c = tc.c[i], x = k * zr, y = k * zi;
      const shx = Math.sinh(x), chx = Math.cosh(x), cy = Math.cos(y), sy = Math.sin(y);
      // sinh(x+iy) = sinh x cos y + i cosh x sin y ; cosh(x+iy) = cosh x cos y + i sinh x sin y
      Sr += c * shx * cy; Si += c * chx * sy;
      Dr += c * k * chx * cy; Di += c * k * shx * sy;
    }
    // th = pre E S ; th' = pre (E' S + E S') with E' = -2 a z E
    const thr = Er * Sr - Ei * Si, thi = Er * Si + Ei * Sr;
    const Epr = -2 * a * (zr * Er - zi * Ei), Epi = -2 * a * (zr * Ei + zi * Er);
    const dr = Epr * Sr - Epi * Si + Er * Dr - Ei * Di, di = Epr * Si + Epi * Sr + Er * Di + Ei * Dr;
    return [tc.pre * thr, tc.pre * thi, tc.pre * dr, tc.pre * di];
  }

  /* ---------- the exact solution (4.33) with constants from (B.4) ---------- */
  const tCoef = (l, T) => [(1 - T) / 2 / Math.cos(PI * l / 2), (0.5 - T) / Math.sin(PI * l), T / 2 / Math.cos(3 * PI * l / 2)];
  function cFun(l, tau, tc) {
    tc = tc || thetaCoefs(tau);
    const h = PI * (1 - l) * tau / 2, d10 = thetaRealDer(tc, 0, 1);
    const th = thetaRealDer(tc, h, 0);
    return [th / d10, -thetaRealDer(tc, h, 1) / d10, thetaRealDer(tc, h, 2) / (2 * d10) - th * thetaRealDer(tc, 0, 3) / (6 * d10 * d10)];
  }
  function disc(l, T, tau) {
    const [c1, c2, c3] = cFun(l, tau), [t1, t2, t3] = tCoef(l, T);
    return t2 * t2 - 3 * (1 + c1 * c3 / (c2 * c2)) * t1 * t3;
  }
  /* returns an object with x(z), y(z), xp(z) for complex z = [re, im], or null if the root (B.4) is complex */
  function ellSol(l, T, tau) {
    const tc = thetaCoefs(tau), [c1, c2, c3] = cFun(l, tau, tc), [t1, t2, t3] = tCoef(l, T);
    const D = t2 * t2 - 3 * (1 + c1 * c3 / (c2 * c2)) * t1 * t3;
    if (!(D > 0)) return null;
    const x0 = -(t1 / c2) / (t2 + Math.sqrt(D));
    const y1 = c1 * x0 * x0 * t3, y0 = -t2 * x0 - 2 * c2 * t3 * x0 * x0, h = PI * (1 - l) * tau / 2;
    function all(z) {
      const A = thetaC(tc, z[0], z[1]);              // th(z), th'(z)
      const Bm = thetaC(tc, h - z[0], -z[1]);        // th(h - z), th'(h - z)
      const Bp = thetaC(tc, h + z[0], z[1]);         // th(h + z), th'(h + z)
      const th = [A[0], A[1]], dth = [A[2], A[3]], th2 = C.mul(th, th);
      const x = C.scale(C.div([Bm[0], Bm[1]], th), x0);
      // x' = x0 ( -th'(h-z) th(z) - th(h-z) th'(z) ) / th(z)^2
      const xp = C.scale(C.div(C.sub(C.scale(C.mul([Bm[2], Bm[3]], th), -1), C.mul([Bm[0], Bm[1]], dth)), th2), x0);
      const ratio = C.div([Bp[0], Bp[1]], th);
      const dratio = C.div(C.sub(C.mul([Bp[2], Bp[3]], th), C.mul([Bp[0], Bp[1]], dth)), th2);
      const y = C.sub(C.scale(ratio, -y0), C.scale(dratio, y1));
      return { x, y, xp };
    }
    return { l, T, tau, x0, y0, y1, h, all, x: (z) => all(z).x };
  }
  /* normalisation (4.46): kappa = (1/2pi) Re int x'(s+i pi/2) y(s+i pi/2) ds, Simpson rule */
  function kappaTau(l, T, tau, n) {
    const S = ellSol(l, T, tau); if (!S) return NaN;
    n = n || 600; const a = -PI * tau / 2, b = PI * tau / 2, hh = (b - a) / n;
    let sum = 0;
    for (let i = 0; i <= n; i++) {
      const r = S.all([a + i * hh, PI / 2]), f = r.xp[0] * r.y[0] - r.xp[1] * r.y[1];
      sum += f * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2);
    }
    return sum * hh / 3 / (2 * PI);
  }
  /* eigenvalue density on the cut, as {pts:[[-|x|, rho]], lo, hi}; both banks come from Im s = pi/2 */
  function density(l, T, tau, n) {
    const S = ellSol(l, T, tau); if (!S) return null;
    n = n || 1200; const pts = [];
    for (let i = 0; i < n; i++) {
      const u = -PI * tau / 2 + (i + 0.5) * PI * tau / n, r = S.all([u, PI / 2]);
      const ax = C.abs(r.x), X = -ax;
      const dXdu = -(r.xp[0] * r.x[0] + r.xp[1] * r.x[1]) / ax;
      const g = (r.y[0] * r.xp[0] - r.y[1] * r.xp[1]) / (2 * PI) / dXdu;
      pts.push([X, g]);
    }
    // split into the two banks between the extreme points of X
    let kmin = 0; for (let i = 1; i < n; i++) if (pts[i][0] < pts[kmin][0]) kmin = i;
    const rot = pts.slice(kmin).concat(pts.slice(0, kmin));
    let kmax = 0; for (let i = 1; i < n; i++) if (rot[i][0] > rot[kmax][0]) kmax = i;
    const b1 = rot.slice(0, kmax + 1).sort((p, q) => p[0] - q[0]), b2 = rot.slice(kmax).concat([rot[0]]).sort((p, q) => p[0] - q[0]);
    const lo = Math.max(b1[0][0], b2[0][0]), hi = Math.min(b1[b1.length - 1][0], b2[b2.length - 1][0]);
    const interp = (B, x) => { let i = 1; while (i < B.length - 1 && B[i][0] < x) i++; const p = B[i - 1], q = B[i]; return q[0] === p[0] ? p[1] : p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); };
    const out = []; const m = 300;
    for (let i = 0; i <= m; i++) { const x = lo + (hi - lo) * i / m; out.push([x, Math.abs(interp(b1, x) - interp(b2, x))]); }
    return { pts: out, lo, hi };
  }

  /* ---------- closed forms on the critical line, eqs. (6.2)-(6.10) ---------- */
  const tcPM = (l, sg) => 0.5 + sg * Math.sin(PI * l / 2) / 2 * Math.sqrt((1 - 9 * l * l) / ((1 - l * l) * Math.sin(PI * l / 2) ** 2 - 2 * l * l));
  const tStar = (l) => 0.5 + 0.5 * Math.sqrt(2 * (1 - 3 * l) * Math.sin(PI * l / 2) ** 2 / ((1 + l) * Math.cos(PI * l) - 2 * l));
  const tCirc = (l) => tcPM(l, -1);
  function xc0(l, T) { const p = tcPM(l, 1), m = tcPM(l, -1); return 4 * (1 - T) * Math.sin(PI * l / 2) / (l * (1 - 2 * T + Math.sqrt((T - p) * (T - m) / (p * m)))); }
  function kappaII(l, T) {
    const x = xc0(l, T), y1 = 0.25 / Math.cos(3 * PI * l / 2) * T * x * x;
    const y0 = -(0.5 - T) / Math.sin(PI * l) * x + 0.5 * l / Math.cos(3 * PI * l / 2) * T * x * x;
    return -x * (3 * l * y0 + (3 * l * l - 1) * y1) / (12 * PI);
  }
  function ycMinus(l, T) {
    const x = xc0(l, T), y1 = 0.25 / Math.cos(3 * PI * l / 2) * T * x * x;
    const y0 = -(0.5 - T) / Math.sin(PI * l) * x + 0.5 * l / Math.cos(3 * PI * l / 2) * T * x * x;
    return y0 + (l - 1) * y1;
  }
  /* max over tau of kappa(tau, T): pure-gravity branches I and III */
  function kappaMax(l, T) {
    let best = [NaN, -1];
    for (let tau = 0.4; tau <= 5.0001; tau += 0.1) { const k = kappaTau(l, T, tau, 300); if (k > best[1]) best = [tau, k]; }
    if (!(best[1] > 0)) return null;
    let a = Math.max(0.3, best[0] - 0.1), b = best[0] + 0.1;           // golden-section refinement
    const g = (Math.sqrt(5) - 1) / 2, f = (t) => { const k = kappaTau(l, T, t, 400); return isNaN(k) ? -1 : k; };
    let c = b - g * (b - a), d = a + g * (b - a), fc = f(c), fd = f(d);
    for (let i = 0; i < 18; i++) { if (fc > fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); } else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); } }
    return { tau: (a + b) / 2, kappa: Math.max(fc, fd) };
  }

  /* ---------- the scaling limit, section 6 ---------- */
  const b2Of = (l) => (1 - l) / (1 + l);
  function muL(l, M, t) {
    return l < 1 / 3 ? (1 + l) / 2 * M ** (2 / (1 - l)) - (1 - l) / 2 * t * M ** (2 / (1 + l))
      : (1 - l) * (3 - l) / (2 * (1 + l)) * M ** (4 / (1 + l)) - (1 - l) / 2 * t * M ** (2 / (1 + l));
  }
  function MofL(l, mu, t) {        // unique positive root, bisection in log M
    let a = -25, b = 25;
    for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (muL(l, Math.exp(m), t) > mu) b = m; else a = m; }
    return Math.exp((a + b) / 2);
  }
  const xS = (l, M, s) => -2 * M * Math.exp(-l * s) * Math.cosh(s);
  function yS(l, M, t, s) {
    const b2 = b2Of(l);
    return l < 1 / 3 ? M ** (1 / b2) * Math.exp((1 + l) * s) + t * M ** b2 * Math.exp(-(1 - l) * s)
      : M ** (1 + 2 * b2) * ((1 + 2 * b2) * Math.exp(-(1 - l) * s) + Math.exp(-(3 - l) * s)) - t * M ** b2 * Math.exp(-(1 - l) * s);
  }
  const sB = (l) => Math.atanh(l);
  const lxS = (l, s) => -l * s + Math.abs(s) + Math.log1p(Math.exp(-2 * Math.abs(s))) - Math.log(2);
  /* density points [|x|, rho] on the cut of the scaling curve, pairing s2 > s_b with its partner s1 < s_b */
  function rhoScaling(l, t, smax, ds) {
    const M = MofL(l, 1, t), sb = sB(l), out = [];
    for (let s2 = sb + 0.02; s2 <= sb + smax; s2 += ds) {
      const target = lxS(l, s2); let a = sb - 2 * (s2 - sb) - 5, b = sb;
      for (let i = 0; i < 90; i++) { const m = (a + b) / 2; if (lxS(l, m) > target) a = m; else b = m; }
      const s1 = (a + b) / 2;
      out.push([-xS(l, M, s2), Math.abs(yS(l, M, t, s1) - yS(l, M, t, s2)) / (2 * PI)]);
    }
    return out;
  }
  function localExp(l, t, smax) {
    const p = rhoScaling(l, t, smax, 0.1), out = [];
    for (let i = 0; i + 1 < p.length; i++) out.push([Math.log10(p[i][0]), (Math.log(p[i + 1][1]) - Math.log(p[i][1])) / (Math.log(p[i + 1][0]) - Math.log(p[i][0]))]);
    return out;
  }
  /* effective radius, eqs. (7.2)-(7.3); derivatives of mu(M) taken analytically */
  function Reff(l, M, t) {
    let A, p; if (l < 1 / 3) { A = (1 + l) / 2; p = 2 / (1 - l); } else { A = (1 - l) * (3 - l) / (2 * (1 + l)); p = 4 / (1 + l); }
    const B = (1 - l) / 2 * t, q = 2 / (1 + l);
    const mu = A * M ** p - B * M ** q, mu1 = A * p * M ** (p - 1) - B * q * M ** (q - 1), mu2 = A * p * (p - 1) * M ** (p - 2) - B * q * (q - 1) * M ** (q - 2);
    const X = (4 / ((1 - l * l) * M) + mu2 / mu1) * mu / mu1;
    return (X - Math.sqrt(X * X - 4)) / 2;
  }
  function thatL(l, M, t) { const mu = muL(l, M, t); return l < 1 / 3 ? (1 - l) / (1 + l) * t / (2 * mu / (1 + l)) ** (2 * l / (1 + l)) : t / Math.sqrt(mu); }
  /* generalised Macdonald function K^{(b)}_alpha(z), eq. (6.55), trapezoid in u = log omega */
  function Kgen(b, a, z) {
    let s = 0; const du = 0.01;
    for (let u = -60; u <= 60; u += du) { const e = -z / 2 * (Math.exp(u / b) + Math.exp(-b * u)) + a * u; if (e > -700) s += Math.exp(e); }
    return 0.5 * s * du;
  }
  function Wfix(l, t, ell) {
    const b = Math.sqrt((1 - l) / (1 + l)), M = MofL(l, 1, t);
    return 1 / (PI * ell) * (1 / b * M ** (1 / (b * b)) * Kgen(1 / b, 1 / b, 2 * M * ell) - t * b * M ** (b * b) * Kgen(b, b, 2 * M * ell));
  }
  const cOf = (l) => (1 + l) ** (-(1 + l) / 2) * (1 - l) ** (-(1 - l) / 2);

  G.JKL = { C, thetaCoefs, thetaRealDer, thetaC, tCoef, cFun, disc, ellSol, kappaTau, density, tcPM, tStar, tCirc, kappaII, ycMinus, kappaMax,
    b2Of, muL, MofL, xS, yS, sB, rhoScaling, localExp, Reff, thatL, Kgen, Wfix, cOf };
})(typeof window !== "undefined" ? window : globalThis);
