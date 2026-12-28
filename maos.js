// Junta os dois detectores: o corpo dá a escala e diz qual mão é qual; a mão dá o gesto, inclusive o de punho.
export class Maos {
  constructor() { this.zera(); }
  zera() { this.o = null; this.tO = -9; this.pulso = {}; this.des = {}; this.vista = {}; }
  // p: 33 pontos do corpo, x já multiplicado pelo aspecto. visto(k) diz se o ponto k é confiável
  corpo(t, p, visto) {
    if (!p || p[11].visibility < 0.5 || p[12].visibility < 0.5) { this.pulso = {}; return false; }
    const o = [(p[11].x + p[12].x) / 2, (p[11].y + p[12].y) / 2, Math.max(0.05, Math.hypot(p[11].x - p[12].x, p[11].y - p[12].y))], k = t - this.tO > 1 ? 1 : 1 - Math.exp(-(t - this.tO) / 0.4);
    this.o = this.o && k < 1 ? this.o.map((v, i) => v + k * (o[i] - v)) : o; this.tO = t;
    for (const m of [15, 16]) this.pulso[m] = visto(m) ? { t, x: p[m].x, y: p[m].y } : null;
    return true;
  }
  // hs: mãos encontradas (21 pontos cada, x com aspecto). Devolve {16:{p,pontos}, 15:…} em larguras de ombro
  maos(t, hs) {
    const r = { 15: null, 16: null }; if (!this.o || t - this.tO > 1) return r; const [cx, cy, l] = this.o, pares = [];
    for (const h of hs) for (const m of [15, 16]) {
      const v = this.vista[m], ref = v && t - v.t < 0.25 ? v : this.pulso[m]; if (!ref) continue;
      const d = Math.hypot(h[0].x - ref.x, h[0].y - ref.y) / l; if (d < 0.75) pares.push({ d, h, m });
    }
    pares.sort((a, b) => a.d - b.d); const usadas = new Set();
    for (const { h, m } of pares) {
      if (r[m] || usadas.has(h)) continue; usadas.add(h); this.vista[m] = { t, x: h[0].x, y: h[0].y };
      const x = (h[8].x - cx) / l, y = (h[8].y - cy) / l; r[m] = { p: [x, y, (h[0].x - cx) / l, (h[0].y - cy) / l], pontos: h }; // ponta do dedo e pulso
      const q = this.pulso[m]; if (q && t - q.t < 0.05) { const n = [x - (q.x - cx) / l, y - (q.y - cy) / l], a = this.des[m] || n; this.des[m] = a.map((v, i) => v + 0.15 * (n[i] - v)); }
    }
    // mão borrada ou escondida: segue pelo pulso do corpo, somando a distância habitual até a ponta do dedo
    for (const m of [15, 16]) if (!r[m]) { const q = this.pulso[m], a = this.des[m] || [0, 0]; if (q && t - q.t < 0.2 && q.t !== this.usado?.[m]) (this.usado ??= {})[m] = q.t, r[m] = { p: [(q.x - cx) / l + a[0], (q.y - cy) / l + a[1]], pontos: null }; }
    for (const m of [15, 16]) if (r[m]) { const q = this.pulso[m], h = r[m].pontos; r[m].pulso = h ? r[m].p.slice(2) : [(q.x - cx) / l, (q.y - cy) / l]; } // o pulso, venha da mão ou do corpo
    return r;
  }
}
