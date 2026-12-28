// Entradas por naipe. O naipe só entra se o regente olhar para ele ANTES do tempo da entrada (ou estender a outra mão na direção dele).
// Direção da cabeça: quanto o nariz sai do meio das orelhas, em larguras de ombro; positivo = esquerda do regente.
// Medido numa aula de regência: de frente 0,01 a 0,05; ponta esquerda 0,12; centro-direita -0,06; ponta direita -0,17.
export const EJ = { firma: 0.22, antes: 4, perto: 1.6, folga: 0.12 };
const ZONA = { v1: [0.07, 9], v2: [0.035, 0.105], va: [-0.115, -0.035], vc: [-9, -0.08] };
export const giro = p => { const l = Math.hypot(p[11].x - p[12].x, p[11].y - p[12].y); return l > 0.02 && p[7] && p[8] ? (p[0].x - (p[7].x + p[8].x) / 2) / l : null; };
export class Entradas {
  // lista: [{ id, nome, t }] na ordem em que entram; t = pulso da entrada
  constructor(lista) { this.lista = lista.map(x => ({ ...x })); this.frente = []; this.zera(); }
  zera() { this.h = []; this.m = []; this.volta(-1); }
  // a música voltou ao pulso p: as entradas dali em diante valem de novo
  volta(p) { for (const s of this.lista) if (p < 0 || s.t >= p - 1e-6) { s.dentro = false; s.nota = ''; s.quando = null; } this.h = []; }
  // "de frente" é onde a cabeça passa a maior parte do ensaio. Parte do valor medido na aula, aprende sem pressa (cerca de um minuto) e nunca se afasta demais:
  // quem se prepara já olhando para os cellos não pode virar a referência
  centro() { const f = [...Array(60).fill(0.02), ...this.frente].sort((a, b) => a - b); return Math.max(-0.02, Math.min(0.06, f[f.length >> 1])); }
  olha(t, g, pos) { if (g === null) return; this.frente.push(g); if (this.frente.length > 600) this.frente.shift(); this.h.push({ t, pos, g: g - this.centro() }); this.corta(t); }
  // x, y da outra mão, em larguras de ombro (x positivo = esquerda do regente)
  // lado: 1 se a outra mão é a esquerda, -1 se é a direita (regente canhoto). d: a mão que bate
  // Apontar é estender a mão e parar ali. Mão que acompanha a regência não conta, nem a cópia que o leitor às vezes faz da mão que bate.
  aponta(t, e, pos, lado = 1, d = null) {
    if (!e || e[1] > 0.7 || d && Math.hypot(e[0] - d[0], e[1] - d[1]) < 0.5) { this.m = []; return; }
    this.m.push([t, e[0], e[1]]); while (this.m[0][0] < t - 0.3) this.m.shift(); if (t - this.m[0][0] < 0.15) return;
    const vai = k => Math.max(...this.m.map(q => q[k])) - Math.min(...this.m.map(q => q[k])); if (vai(1) > 0.25 || vai(2) > 0.25) return;
    const x = e[0] * lado, l = lado * (x > 1.1 ? 1 : x < -0.5 ? -1 : 0); if (l) { this.h.push({ t, pos, mao: l }); this.corta(t); }
  }
  corta(t) { while (this.h.length && this.h[0].t < t - 8) this.h.shift(); }
  // toque no nome do naipe (dedo) ou tecla: vale como olhar
  chama(id, t, pos) { this.h.push({ t, pos, toque: id }); }
  serve(s, o) { return o.toque ? o.toque === s.id : o.mao ? o.mao === (s.id[0] === 'v' && s.id !== 'va' && s.id !== 'vc' ? 1 : -1) : o.g >= ZONA[s.id][0] && o.g <= ZONA[s.id][1]; }
  // por quanto tempo, entre dois pulsos, o gesto serviu para o naipe s; e o último pulso em que serviu
  tempo(s, a, b) { let soma = 0, fim = -99, ant = null; for (const o of this.h) { if (o.pos < a || o.pos > b) { ant = null; continue; } if (!this.serve(s, o)) { if (!o.mao) ant = null; continue; } if (o.toque) soma += 9; if (ant && o.t - ant.t < 0.5) soma += o.t - ant.t; ant = o; fim = o.pos; } return { soma, fim }; }
  proxima(pos) { return this.lista.find(s => s.t > pos + 1e-6) || null; }
  // chamar o tempo todo; devolve o naipe que acaba de ser decidido, ou null
  passa(t, pos) {
    for (const s of this.lista) {
      if (s.dentro || pos < s.t - EJ.folga / 2) continue; if (s.livre) { s.dentro = true; s.nota = 'livre'; continue; }
      const q = this.tempo(s, s.t - EJ.antes, s.t + EJ.folga); if (!s.nota && q.soma >= EJ.firma && q.fim > s.t - EJ.perto) { s.dentro = true; s.nota = 'certa'; s.quando = t; return s; }
      if (!s.nota && pos > s.t + EJ.folga) { // passou da hora: para onde ele olhava?
        const o = this.lista.filter(x => x !== s && ZONA[x.id]).map(x => ({ x, q: this.tempo(x, s.t - EJ.perto, s.t + EJ.folga).soma })).sort((a, b) => b.q - a.q)[0]; s.outro = o && o.q > 0.35 ? o.x : null; s.nota = 'faltou'; s.quando = t; return s; }
      if (s.nota === 'faltou' && this.tempo(s, s.t + EJ.folga, 1e9).soma >= EJ.firma) { s.dentro = true; s.nota = 'tarde'; s.quando = t; return s; }
    }
    return null;
  }
  pode(id) { const s = this.lista.find(x => x.id === (id === 'cb' ? 'vc' : id)); return !s || s.dentro; }
  placar() { const l = this.lista.filter(s => !s.livre); return [l.filter(s => s.nota === 'certa').length, l.length]; }
}
