// Segue a mão pelo desenho do compasso inteiro, como quem acompanha a partitura com o dedo: a posição e a direção dizem em que ponto do
// compasso o regente está, mesmo quando a câmera não viu o ictus. Todas as hipóteses (64 pontos do compasso x 18 andamentos) são pesadas a cada imagem; ganham as que combinam com a mão.
// Desenho médio de um compasso em 4 (32 pontos; x para dentro, y para baixo), só como ponto de partida: depois vale o do próprio regente
const FORMA = [[-0.82,0.77],[-0.85,0.65],[-0.85,0.44],[-0.84,0.27],[-0.82,0.22],[-0.79,0.3],[-0.74,0.47],[-0.68,0.65],[-0.66,0.69],[-0.67,0.55],[-0.64,0.32],[-0.56,0.12],[-0.5,0.04],[-0.52,0.08],[-0.61,0.21],[-0.78,0.34],[-0.99,0.35],[-1.17,0.26],[-1.27,0.16],[-1.33,0.12],[-1.36,0.15],[-1.37,0.21],[-1.35,0.21],[-1.29,0.15],[-1.22,0.09],[-1.13,0.05],[-1,-0.02],[-0.87,-0.07],[-0.8,-0.01],[-0.79,0.21],[-0.79,0.49],[-0.8,0.71]];
const N = FORMA.length, POR = N / 4, lim = (x, a, b) => Math.max(a, Math.min(b, x)), pct = (a, p) => a[Math.floor((a.length - 1) * p)];
export const AJ = { s: 0.22, sc: 0.34, v: 1, tT: 1, tF: 0.35, fora: 0.08, apr: 0.05 };
const F = 64, A = 18, TS = Array.from({ length: A }, (_, i) => 0.36 * Math.exp(i * Math.log(1.4 / 0.36) / (A - 1))); // andamentos de 167 a 43
export class Rastreador {
  constructor() { this.zera(); }
  zera() { this.f = FORMA.map(q => [...q]); this.meus = 0; this.h = []; this.p = null; this.t = null; this.ant = null; this.mx = this.my = undefined; this.fase = null; this.T = 0.7; this.certeza = 0; }
  em(f, k) { f = ((f % 4) + 4) % 4 * POR; const i = Math.floor(f), u = f - i; return this.f[i % N][k] * (1 - u) + this.f[(i + 1) % N][k] * u; }
  // ponto do compasso conhecido (0 = o 1), andamento aproximado
  comeca(t, T, fase = 0) { this.p = new Float64Array(F * A); let W = 0; for (let a = 0; a < A; a++) for (let i = 0; i < F; i++) { let d = i / F * 4 - fase; d -= 4 * Math.round(d / 4); W += this.p[a * F + i] = Math.exp(-((d / 0.2) ** 2) / 2 - (Math.log(TS[a] / T) / 0.25) ** 2 / 2); } for (let i = 0; i < F * A; i++) this.p[i] /= W; this.t = t; this.resume(); }
  // Um compasso que este regente desenhou certo: b = horas dos 4 ictus e do 1 seguinte; h = caminho da mão. O desenho dele toma o lugar do médio
  compasso(b, h) {
    const S = Array.from({ length: N }, () => [0, 0, 0]); for (const o of h) { let i = 0; while (i < 3 && o.t >= b[i + 1]) i++; if (o.t < b[0] || o.t >= b[4]) continue; const f = (i + (o.t - b[i]) / (b[i + 1] - b[i])) * POR, j = Math.floor(f), u = f - j; for (const [k, w] of [[j % N, 1 - u], [(j + 1) % N, u]]) { S[k][0] += w * o.x; S[k][1] += w * o.y; S[k][2] += w; } }
    const tem = S.map((q, i) => q[2] > 0.15 ? i : -1).filter(i => i >= 0); if (tem.length < N * 0.4) return; const em = i => { if (S[i][2] > 0.15) return [S[i][0] / S[i][2], S[i][1] / S[i][2]]; const a = tem.findLast(j => j < i) ?? tem.at(-1) - N, c = tem.find(j => j > i) ?? tem[0] + N, u = (i - a) / (c - a), P = S[(a + N) % N], Q = S[c % N]; return [0, 1].map(k => P[k] / P[2] * (1 - u) + Q[k] / Q[2] * u); };
    const k = this.meus++ ? 0.3 : 1; this.f = this.f.map((q, i) => { const e = em(i); return [q[0] + k * (e[0] - q[0]), q[1] + k * (e[1] - q[1])]; });
  }
  // borrada: leitura pelo corpo, menos exata
  ve(t, x, y, borrada) {
    this.h.push({ t, x, y }); while (this.h[0].t < t - 7) this.h.shift(); if (!this.p) return;
    // escala do gesto deste regente, agora: o tamanho muda com a dinâmica
    const o = k => this.h.map(q => q[k]).sort((a, b) => a - b), X = o('x'), Y = o('y'), fx = this.f.map(q => q[0]).sort((a, b) => a - b), fy = this.f.map(q => q[1]).sort((a, b) => a - b), cheio = this.h.length > 25 && t - this.h[0].t > 2.2;
    const e = (Z, f) => cheio ? lim((pct(Z, 0.93) - pct(Z, 0.07)) / (pct(f, 0.95) - pct(f, 0.05)), 0.2, 3) : 1, ex = e(X, fx), ey = e(Y, fy);
    this.mx ??= x - this.em(this.fase, 0); this.my ??= y - this.em(this.fase, 1); if (cheio) { this.mx = pct(X, 0.5) - ex * pct(fx, 0.5); this.my = pct(Y, 0.5) - ey * pct(fy, 0.5); }
    const u = (x - this.mx) / ex, v = (y - this.my) / ey, a = this.ant && t - this.ant.t < 0.2 ? this.ant : null, dt = a ? t - a.t : 0; this.ant = { t, u, v };
    this.anda(t, true); const s = borrada ? AJ.sc : AJ.s, c1 = 1 / (2 * s * s), c2 = c1 / (AJ.v * AJ.v), p = this.p, EX = new Float64Array(F), EY = new Float64Array(F), Z = new Float64Array(F); let W = 0; for (let i = 0; i < F; i++) { const f = i / F * 4; EX[i] = this.em(f, 0); EY[i] = this.em(f, 1); Z[i] = ((u - EX[i]) ** 2 + (v - EY[i]) ** 2) * c1; }
    for (let j = 0; j < A; j++) { const d = dt / TS[j] * F / 4, m = Math.floor(d), r = d - m; for (let i = 0; i < F; i++) { const w = p[j * F + i]; if (w < 1e-9) continue; let z = Z[i]; if (a) { const g = (i - m + F) % F, h = (g + F - 1) % F; z += ((u - a.u - EX[i] + EX[g] * (1 - r) + EX[h] * r) ** 2 + (v - a.v - EY[i] + EY[g] * (1 - r) + EY[h] * r) ** 2) * c2; } W += p[j * F + i] = w * (Math.exp(-z) + AJ.fora); } }
    for (let i = 0; i < p.length; i++) p[i] /= W; this.resume();
    // aprende o desenho deste regente, só quando sabe bem onde está
    if (this.certeza > 0.8 && !borrada) { const i = Math.round(this.fase * POR) % N; for (const [j, w] of [[i, 1], [(i + 1) % N, 0.5], [(i + N - 1) % N, 0.5]]) { this.f[j][0] += AJ.apr * w * (u - this.f[j][0]); this.f[j][1] += AJ.apr * w * (v - this.f[j][1]); } }
  }
  anda(t, meio) {
    if (!this.p) return; let dt = t - this.t; if (dt <= 0) return; this.t = t; if (dt > 0.12) { const n = Math.ceil(dt / 0.07); this.t = t - dt; for (let i = 1; i <= n; i++) this.anda(t - dt + dt * i / n, i < n); return; }
    const p = this.p, q = new Float64Array(F * A), k = lim(AJ.tT * dt, 0, 0.3), g = lim(AJ.tF * dt * F / 4 / 0.7 / 4, 0, 0.3); // acelera ou retarda um degrau; hesita um pouco
    for (let j = 0; j < A; j++) { const d = dt / TS[j] * F / 4, m = Math.floor(d), u = d - m; for (let i = 0; i < F; i++) { const w = p[j * F + i]; if (w < 1e-7) continue; const a = (i + m) % F, b = (a + 1) % F, z = (a + F - 1) % F, y = (b + 1) % F, w1 = w * (1 - u), w2 = w * u; for (let e = -1; e < 2; e++) { const h = e ? k : 1 - 2 * k, o = lim(j + e, 0, A - 1) * F; q[o + a] += h * (w1 * (1 - 2 * g) + w2 * g); q[o + b] += h * (w2 * (1 - 2 * g) + w1 * g); q[o + z] += h * w1 * g; q[o + y] += h * w2 * g; } } }
    this.p = q; if (!meio) this.resume();
  }
  // média circular das hipóteses: ponto do compasso, certeza de 0 a 1 e andamento
  resume() { let c = 0, s = 0, T = 0, W = 0; for (let j = 0; j < A; j++) for (let i = 0; i < F; i++) { const w = this.p[j * F + i], a = i / F * 2 * Math.PI; W += w; c += w * Math.cos(a); s += w * Math.sin(a); T += w * Math.log(TS[j]); } this.certeza = Math.hypot(c, s) / W; this.fase = (Math.atan2(s, c) * 2 / Math.PI + 4) % 4; this.T = Math.exp(T / W); }
}
