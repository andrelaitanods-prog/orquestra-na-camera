// Reconhece a articulação pelo jeito do gesto entre dois ictus, comparando com os exemplos do próprio regente.
export const TIPOS = ['legato', 'staccato', 'marcato'];
// h = [{t, p:[x,y]}] de um ictus ao outro. Tudo é relativo ao andamento e à velocidade média do próprio gesto.
// em que fase do tempo a mão chega ao alto: cedo no rebote de staccato, no meio no legato
const topoFase = P => { let a = 0, b = 1e-6; const y = P.map(q => q[1]), mx = Math.max(...y), mn = Math.min(...y); y.forEach((v, i) => { const w = ((mx - v) / (mx - mn + 1e-3)) ** 4; a += w * i; b += w; }); return a / b / (P.length - 1); };
export function tracos(h) {
  if (h.length < 6) return null; const t0 = h[0].t, T = h.at(-1).t - t0; if (T < 0.2) return null;
  // refaz o caminho em 32 fases iguais, com média ponderada no tempo: o resultado não depende dos quadros por segundo
  const N = 32, w = Math.max(0.025, 0.03 * T), refaz = (de) => Array.from({ length: N + 1 }, (_, i) => { const t = t0 + T * i / N; let a = 0, x = 0, y = 0; for (const q of h) { const p = de(q); if (!p) continue; const g = Math.exp(-(((q.t - t) / w) ** 2) / 2) + 1e-9; a += g; x += g * p[0]; y += g * p[1]; } return [x / a, y / a]; });
  const P = refaz(q => q.p), v = P.slice(1).map((q, i) => [(q[0] - P[i][0]) * N, (q[1] - P[i][1]) * N]), r = v.map(q => Math.hypot(...q)), media = med(r); if (media < 0.05) return null;
  const ord = [...r].sort((a, b) => a - b), faixa = (L, k) => Math.max(...L.map(q => q[k])) - Math.min(...L.map(q => q[k])), alt = faixa(P, 1), topo = Math.min(...P.map(q => q[1]));
  const desce = v.filter(q => q[1] > 0).map(q => q[1]), sobe = v.filter(q => q[1] < 0).map(q => -q[1]), forte = L => L.length ? Math.max(...L) : 0.01;
  // punho: quanto a ponta anda além do pulso. Cresce quando o gesto é só de punho
  const Q = h.filter(q => q.q).length > h.length * 0.6 ? refaz(q => q.q) : null, punho = Q ? Math.log((Math.hypot(faixa(P, 0), alt) + 0.02) / (Math.hypot(faixa(Q, 0), faixa(Q, 1)) + 0.02)) : null;
  return [Math.log((ord[N - 2] + ord[N - 1]) / 2 / media), ord[Math.floor(N * 0.25)] / media, 0.5 * Math.log(forte(desce) / forte(sobe)), med(P.map(q => (q[1] - topo) / (alt + 0.02))), punho, 0.35 * Math.log(alt + 0.03), 0.35 * Math.log(media / T), topoFase(P)];
}
const med = a => a.reduce((x, y) => x + y, 0) / a.length;
export function aprende(ex) { // ex = {legato:[traços…], …}; um traço ausente (null) não conta
  const n = ex[TIPOS[0]][0].length, c = {}, vr = Array(n).fill(0), tot = Array(n).fill(0);
  for (const k of TIPOS) c[k] = Array.from({ length: n }, (_, i) => { const x = ex[k].map(f => f[i]).filter(y => y !== null); return x.length > 2 ? med(x) : null; });
  for (const k of TIPOS) for (const f of ex[k]) f.forEach((x, i) => { if (x !== null && c[k][i] !== null) { vr[i] += (x - c[k][i]) ** 2; tot[i]++; } });
  return { c, s: vr.map((x, i) => Math.sqrt(x / Math.max(1, tot[i] - 3)) + 0.08) };
}
// m.escolas: cada uma com médias (c) e variação (s). Maestros fazem a mesma articulação de jeitos diferentes,
// então cada articulação vale pelo padrão mais próximo, não pela média de todos.
export function chances(m, f) {
  const d = TIPOS.map(k => Math.min(...(m.escolas || [m]).map(e => { let s = 0, n = 0; f.forEach((x, i) => { if (x === null || e.c[k][i] === null) return; const v = e.s[k]?.[i] ?? e.s[i]; s += Math.min(3, Math.abs(x - e.c[k][i]) / v) ** 2 / 2 + Math.log(v); n++; }); return n ? s * f.length / n : 99; })));
  const min = Math.min(...d), e = d.map(x => Math.exp(-(x - min) / 1.5)), t = e.reduce((a, b) => a + b, 0); return e.map(x => x / t);
}
// Une o ponto de partida ao gesto do próprio regente: depois de ensinado, valem os padrões dele
export const personaliza = (base, meu) => ({ c: meu.c, s: meu.s.map((x, i) => Math.max(x, 0.7 * (base.piso?.[i] ?? 0.1))) });
export const melhor = p => TIPOS[p.indexOf(Math.max(...p))];
// Refaz o aprendizado deixando um exemplo de fora por vez: diz quais gestos se confundem
export function confere(ex) {
  const erros = {}; let certos = 0, tot = 0;
  for (const k of TIPOS) ex[k].forEach((f, i) => { const g = melhor(chances(aprende({ ...ex, [k]: ex[k].filter((_, j) => j !== i) }), f)); tot++; if (g === k) certos++; else { const par = [k, g].sort().join(' e '); erros[par] = (erros[par] || 0) + 1; } });
  const pior = Object.entries(erros).sort((a, b) => b[1] - a[1])[0]; return { acerto: certos / tot, par: pior?.[0] };
}
// Decide tempo a tempo; um gesto isolado duvidoso não troca a articulação
export class Articulador {
  constructor(modelo) { this.modelo = modelo; this.zera(); }
  zera() { this.p = [0.4, 0.3, 0.3]; this.atual = this.modelo ? 'legato' : null; }
  ve(f) { if (!this.modelo || !f) return this.atual; const q = chances(this.modelo, f); this.p = this.p.map((x, i) => 0.45 * x + 0.55 * q[i]); const m = melhor(this.p); if (this.p[TIPOS.indexOf(m)] > 0.55) this.atual = m; return this.atual; }
}
