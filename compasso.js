// O diagrama do compasso em 4: 1 no centro, 2 para dentro, 3 para fora, 4 de volta ao centro.
// Vale para o padrão móvel (cada ictus num lugar) e para o fixo (ictus no mesmo ponto, o rebote é que aponta):
// nos dois, o que separa os tempos é para que lado a mão está na primeira metade do tempo, logo depois do ictus.
// quanto a mão está "para dentro" depois de cada ictus; em andamento lento o rebote do 1 já abre um pouco para fora
const FORMAS = [[0.1, 1, -1, -0.1], [-0.3, 1, -1, -0.1]];
const media = a => a.reduce((s, x) => s + x, 0) / a.length;
// tempos: { x: quanto está para dentro, alt: altura do gesto }. Folga: o deslocamento mínimo que conta como direção
export const folga = tempos => Math.max(0.1, 0.21 * media(tempos.slice(-4).map(q => q.alt)));
// Semelhança dos últimos 4 tempos com o diagrama, supondo que o último seja o tempo i (0 a 3)
export function parecido(tempos, i) {
  const q = tempos.slice(-4); if (q.length < 4) return 0; const m = media(q.map(a => a.x));
  const a = Math.sqrt(q.reduce((s, b) => s + (b.x - m) ** 2, 0)); return a ? Math.max(...FORMAS.map(F => { const mf = media(F), n = Math.sqrt(F.reduce((s, v) => s + (v - mf) ** 2, 0)); return q.reduce((s, b, j) => s + (b.x - m) * F[(i + j + 1) % 4], 0) / a / n; })) : 0;
}
export const balanco = (tempos, n = 3) => { const x = tempos.slice(-n).map(q => q.x).filter(v => v != null); return !x.length ? 0 : Math.max(...x) - Math.min(...x); };
// O último tempo foi para o lado certo? null = não dá para saber (x nulo: tempo que a câmera não viu).
// Vale pelo caminho depois do ictus (x) ou pelo lugar do próprio ictus (p), este com exigência maior
export function confereTempo(tempos, i) {
  const f = folga(tempos), por = (v, g) => { const [d, c, a, u] = [-4, -3, -2, -1].map(n => tempos.at(n)?.[v] ?? null); if (u === null) return null;
    if (i === 0) return a === null || c === null || d === null ? null : Math.abs(u - a) <= 0.7 * (Math.max(a, c, d) - Math.min(a, c, d)) + g;
    if (i === 1) return a === null ? null : u - a >= g;
    if (i === 2) return a === null ? (c === null ? null : c - u >= 0.7 * g) : a - u >= 1.5 * g && (c === null || c - u >= 0.6 * g || (a - u >= 4 * g && c - u >= -g)); // há quem abra bastante já no 1
    return a === null ? null : u - a >= g && (c === null || c - u >= 0.25 * (c - a)); }; // o 4 volta ao centro, não até o 2
  const r = por('x', f); return r === false && por('p', 1.6 * f) ? true : r;
}
