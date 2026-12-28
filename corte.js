// Corte da mão esquerda pelo movimento do pulso, que a câmera vê mesmo quando os dedos borram: a mão se prepara no alto,
// faz um gesto decidido (golpe para baixo ou para o lado, ou o laço que fecha) e para de repente.
// Unidades: larguras de ombro e segundos; x cresce para fora (lado da mão esquerda), y para baixo.
// solto: a música está numa nota segurada ou na última; ali qualquer gesto decidido da esquerda que termina parando é corte.
// Com a música andando é preciso mais: preparo parado no alto, golpe forte, e a esquerda não pode estar só espelhando a direita.
export const CJ = { alto: 0.95, vSolto: 2.6, vFirme: 3.8, cSolto: 0.6, cFirme: 0.7, para: 0.55, junta: 0.6 };
export class CorteEsquerda {
  constructor() { this.zera(); }
  zera() { this.h = []; this.t0 = -9; }
  // e, d: [x, y] do pulso esquerdo e do direito (ou null). Devolve true no instante do corte
  ve(t, e, d, solto) {
    if (!e) return false; const h = this.h, u = h.at(-1); if (u && t - u.t > 0.35) h.length = 0; if (u && t <= u.t) return false;
    h.push({ t, x: e[0], y: e[1], d: d ? d[1] : null }); while (h[0].t < t - 1.6) h.shift(); if (h.length < 5 || t - this.t0 < 1.2) return false;
    const n = h.length - 1, v = i => { const a = h[Math.max(0, i - 1)], b = h[Math.min(n, i + 1)]; return Math.hypot(b.x - a.x, b.y - a.y) / Math.max(0.02, b.t - a.t); }; // média de dois quadros: uma leitura torta não faz golpe
    // o pico de velocidade recente e onde o golpe começou
    let p = -1, V = 0; for (let i = 1; i < n; i++) if (h[i].t > t - 0.55 && v(i) > V) { V = v(i); p = i; } if (V < (solto ? CJ.vSolto : CJ.vFirme)) return false;
    const agora = Math.hypot(h[n].x - h[n - 1].x, h[n].y - h[n - 1].y) / (h[n].t - h[n - 1].t); if (agora > CJ.para * V) return false; // ainda não parou
    let i0 = p; while (i0 > 0 && v(i0 - 1) > 0.3 * V && h[p].t - h[i0].t < 0.6) i0--; const a = h[i0], b = h[n], dy = b.y - a.y, dx = b.x - a.x; let c = 0; for (let i = i0 + 1; i <= n; i++) c += Math.hypot(h[i].x - h[i - 1].x, h[i].y - h[i - 1].y);
    const topo = Math.min(...h.slice(0, p + 1).map(o => o.y)); if (topo > CJ.alto || c < (solto ? CJ.cSolto : CJ.cFirme)) return false;
    if (dy < -0.35 && Math.abs(dx) < -1.2 * dy) return false; // subir a mão é preparar, não cortar
    if (!solto) { if (dy < 0.45 && Math.abs(dx) < 0.7) return false; if (!this.firme(i0)) return false; if (this.espelha()) return false; }
    this.t0 = t; h.length = 0; return true;
  }
  // antes do golpe a mão ficou parada no alto por um instante?
  firme(i0) { const h = this.h, w = h.filter(o => o.t <= h[i0].t && o.t > h[i0].t - 0.35); if (w.length < 3 || w.at(-1).t - w[0].t < 0.18) return false; const f = k => Math.max(...w.map(o => o[k])) - Math.min(...w.map(o => o[k])); return Math.hypot(f('x'), f('y')) < 0.35 && w.every(o => o.y < CJ.alto); }
  // as duas mãos sobem e descem juntas: é a esquerda batendo o compasso também
  espelha() { const w = this.h.filter(o => o.d !== null); if (w.length < 8) return false; const m = k => w.reduce((s, o) => s + o[k], 0) / w.length, a = m('y'), b = m('d'); let s = 0, p = 0, q = 0; for (const o of w) { s += (o.y - a) * (o.d - b); p += (o.y - a) ** 2; q += (o.d - b) ** 2; } return q / w.length > 0.02 && s / Math.sqrt(p * q + 1e-9) > CJ.junta; }
}
