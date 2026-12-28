import { tracos } from './articulacao.js';
import { parecido, folga, balanco } from './compasso.js';
import { Rastreador } from './rastreador.js';
// Transforma o movimento das mãos em posição na música, andamento, dinâmica, fermata e corte.
// Unidades: segundos; distâncias em larguras de ombro, medidas a partir do centro dos ombros, y para baixo.
const lim = (x, a, b) => Math.max(a, Math.min(b, x));

// Filtro One Euro: suaviza a tremida da câmera com a mão parada e quase não atrasa com a mão rápida.
class Suave {
  constructor() { this.t = null; }
  passa(t, p) {
    if (this.t === null || t - this.t > 0.4) { this.t = t; this.p = [...p]; this.v = [0, 0]; return this.p; }
    const dt = Math.max(1e-3, t - this.t); this.t = t;
    const a = fc => 1 / (1 + 1 / (2 * Math.PI * fc * dt)), ad = a(10);
    const v = [0, 1].map(i => this.v[i] + ad * ((p[i] - this.p[i]) / dt - this.v[i]));
    const k = a(8 + 3 * Math.hypot(...v));
    this.v = v; this.p = [0, 1].map(i => this.p[i] + k * (p[i] - this.p[i]));
    return this.p;
  }
}

const PULA = 10, CEDINHO = 0.5, CEDO = 0.75, CORRE = 0.35, SALTO = 1, FE = 0.3, SOBE = 0.2, CAI = 0.8, MEUS = 1, VEZES = 3, LIMPA = 1, JANELA = 4, PESO = 0.75, FOLGA = 0.05, ESPERA = 1.2;
export class Regente {
  // inicios: tempos (em pulsos) em que alguma nota começa
  constructor(inicios, { atraso = 0.11, sensibilidade = 1, desenho = false } = {}) {
    this.desenho = desenho; this.dentro = 1; // desenho: exige o diagrama em 4; dentro: sinal do lado de dentro (1 = x cresce para dentro)
    this.inicios = [...new Set(inicios)].sort((a, b) => a - b); this.ultimo = this.inicios.at(-1);
    this.branco = false; this.atraso = atraso; this.sensibilidade = sensibilidade; this.reinicia();
  }
  reinicia() {
    this.rast = new Rastreador(); this.fe = 0; this.contra = 0; this.tUltima = null; this.mudo = 0; // até este pulso a orquestra conta em silêncio
    // estados: esperando → pronto → tocando ⇄ fermata / cortado → fim
    this.estado = 'esperando'; this.pos = -1; this.k = -1; this.T = 0.65; this.din = 0.4;
    this.tempos = []; this.lat = []; this.fino = []; this.vy = 0; this.yb = []; this.bt = []; this.certo = false; this.feitos = 0; this.falta = null; this.perdeu = false; this.jaAlinhou = 9;
    this.preso = null; this.cru = []; this.firmes = 0; this.ti = null; this.tAnda = null; this.sd = new Suave(); this.se = new Suave();
    this.hist = []; this.histE = []; this.topo = null; this.desceu = false; this.pico = 0; this.py = null;
    this.parado = false; this.tParado = null; this.desdeParado = null; this.visto = null; this.tCorte = -9; this.armado = false; this.soltou = false;
  }
  peca(inicios) { this.inicios = [...new Set(inicios)].sort((a, b) => a - b); this.ultimo = this.inicios.at(-1); this.reinicia(); }
  get bpm() { return 60 / this.T; }
  get soando() { return this.estado === 'tocando' || this.estado === 'fermata'; }

  // Um quadro da câmera: d = mão que bate, e = outra mão (ou null se não aparecem)
  entra(t, d, e) {
    if (d && d[1] > 1.85) d = null; // braço solto ao lado do corpo
    if (!d) {
      this.parado = false; this.desdeParado = null; if (this.visto === null || t - this.visto > 0.25) this.desceu = false; this.duvida = true;
      // a mão que some por um instante não para a orquestra: ela segue no andamento
      if (this.visto !== null && t - this.visto > (this.soando ? 1.7 : 0.6)) {
        if (this.soando) this.corta(t);
        if (this.estado === 'pronto') this.estado = 'esperando';
        this.armado = false; this.desdeParado = null; this.hist = []; this.topo = null; this.desceu = false;
      }
      return;
    }
    if (this.visto === null || t - this.visto > 0.4) { this.topo = null; this.desceu = false; this.py = null; this.hist = []; }
    if (this.visto !== null && t - this.visto > 0.2) this.duvida = true;
    this.visto = t; this.cru.push(d[1]); if (this.cru.length > 45) this.cru.shift();
    if (!(t <= this.fino.at(-1)?.t)) this.fino.push({ t, y: d[1] }); if (this.fino.length > 40) this.fino.shift();
    const p = [...this.sd.passa(t, d)], vy = this.sd.v[1];
    this.hist.push({ t, p, q: d.length > 2 ? [d[2], d[3]] : null, v: Math.hypot(...this.sd.v) }); while (this.hist[0].t < t - 2.6) this.hist.shift();
    if (e && e[1] < 1.5) { this.histE.push({ t, p: [...this.se.passa(t, e)] }); }
    while (this.histE.length && this.histE[0].t < t - 1.2) this.histE.shift();

    this.vePausa(t); this.veDinamica(t); this.veIctus(t, p, vy); if (this.desenho) { this.lat.push({ t, x: this.dentro * p[0], y: p[1] }); this.vy = vy; while (this.lat[0].t < t - 9) this.lat.shift(); if (this.estado !== 'fermata') this.rast.ve(t, this.dentro * d[0], d[1], d.length === 2 && this.mista); if (d.length > 2) this.mista = true; this.olha(t); this.veDesenho(t); }
  }
  vePausa(t) {
    const j = this.hist.filter(h => h.t > t - 0.25);
    this.parado = t - this.hist[0].t > 0.2 && (j.reduce((s, h) => s + h.v, 0) / j.length < 0.28 || this.caixa(j) < 0.085); // a caixa pequena separa tremida de movimento
    if (this.parado) { this.desdeParado ??= t; if (t - this.desdeParado > (this.armado ? 0.3 : 0.12)) this.tParado = t; /* o alto do levare não conta como repouso */ } else this.desdeParado = null;
    if (this.parado && t - this.desdeParado > (this.perdeu ? 0.6 : 0.12) && !this.armado && !this.soando && this.estado !== 'fim') { this.armado = true; if (this.k < 0) this.estado = 'pronto'; }
    if (this.estado === 'tocando' && this.parado && t - this.desdeParado > 0.12 && t - this.ti > Math.max(0.4, 1.3 * this.T)) this.estado = 'fermata';
  }
  // quanto a leitura treme de um quadro para o outro: imagem boa permite enxergar gestos menores
  ruido() { const c = this.cru; if (c.length < 8) return 0.02; const s = []; for (let i = 2; i < c.length; i++) s.push(Math.abs(c[i] - 2 * c[i - 1] + c[i - 2])); return s.sort((a, b) => a - b)[s.length >> 1]; }
  caixa(h) { const x = h.map(q => q.p[0]), y = h.map(q => q.p[1]); return Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)); }
  veDinamica(t) {
    const w = lim(this.T * 1.15, 0.5, 1.7), h = this.hist.filter(q => q.t > t - w), dt = this.dtD ? Math.min(0.1, t - this.dtD) : 0.03; this.dtD = t;
    const amp = this.caixa(h); this.amp = amp;
    let alvo = this.parado || this.estado === 'fermata' ? null : lim((amp * this.sensibilidade - 0.22) / 1.25, 0, 1);
    // A outra mão só manda na dinâmica se estiver erguida e não estiver espelhando a batida.
    this.esquerda = null;
    const he = this.histE.filter(q => q.t > t - w);
    if (he.length > 5 && t - he.at(-1).t < 0.2) {
      const y = he.at(-1).p[1], ae = this.caixa(he);
      if (y < 1.15 && (this.parado || this.estado === 'fermata' || ae < 0.5 * amp)) { this.esquerda = lim((1.15 - y) / 1.35, 0, 1); alvo = alvo === null ? this.esquerda : 0.35 * alvo + 0.65 * this.esquerda; }
    }
    if (alvo !== null) this.din += (alvo - this.din) * (1 - Math.exp(-dt / 0.28));
  }
  veIctus(t, p, vy) {
    const y = p[1];
    if (this.topo === null || y < this.topo) { if (!this.desceu) this.topo = y; }
    // depois de um ictus a mão precisa subir de verdade; se continua descendo, ainda é o mesmo ictus
    if (!this.desceu && this.preso) { const b = this.preso; if (y > b.y) { b.y = y; this.topo = y; } if (b.y - this.topo >= 0.2 * b.queda || t - b.t > 1) this.preso = null; else return; }
    const queda = y - this.topo, minimo = Math.max(0.035, Math.min(0.1, 3.5 * this.ruido()), 0.16 * (this.amp || 0));
    if (!this.desceu) { if (vy > 0.25 && queda > 0.6 * minimo) { this.desceu = true; this.pico = vy; this.tLento = null; this.fundo = y; } return; }
    this.pico = Math.max(this.pico, vy);
    // câmera em pouca luz repete quadros e a mão parece congelar na descida: só vale se continuar lenta ou se já voltar
    if (vy >= 0.2 * this.pico) { this.tLento = null; this.fundo = y; return; }
    this.tLento ??= t; this.fundo = Math.max(this.fundo ?? y, y);
    if (t - this.tLento < 0.05 && y > this.fundo - 0.012) return;
    if (queda >= minimo || this.fundo - this.topo >= minimo) this.ictus(this.tLento, t); else this.duvida = true;
    this.preso = { y: this.fundo, queda: this.fundo - this.topo, t };
    this.topo = y; this.desceu = false; this.pico = 0; this.tLento = null; this.fundo = null;
  }
  // Andamento pela reta que passa nos últimos ictus: um ictus mal lido quase não mexe nela.
  // Se os dois últimos intervalos concordam que mudou, segue os dois na hora
  andamento(t, n, novo) {
    const b = this.bt.slice(-JANELA), a = b.at(-1); if (a === undefined) return novo; for (let i = 1; i <= n; i++) b.push(a + (t - a) * i / n);
    if (b.length < 3) return lim(this.T + (novo - this.T) * 0.65, 0.25, 2.2);
    let sw = 0, si = 0, st = 0; b.forEach((x, i) => { const w = PESO ** (b.length - 1 - i); sw += w; si += w * i; st += w * x; }); const mi = si / sw, mt = st / sw; let c = 0, v = 0; b.forEach((x, i) => { const w = PESO ** (b.length - 1 - i); c += w * (i - mi) * (x - mt); v += w * (i - mi) ** 2; });
    let T = c / v; const u = b.at(-1) - b.at(-2), p = b.at(-2) - b.at(-3); if (n === 1 && Math.abs(u / p - 1) < 0.15 && (u / T - 1) * (p / T - 1) > 0 && Math.min(Math.abs(u / T - 1), Math.abs(p / T - 1)) > 0.08) T = (u + p) / 2;
    return lim(T, 0.25, 2.2);
  }
  // Hora em que a mão bateu de fato, e não a hora em que o app percebeu: o fundo da curva entre as imagens
  fundoReal(t) {
    const h = this.fino.filter(o => o.t > t - 0.45 && o.t > (this.ti ?? -9) + 0.12); if (h.length < 2) return t; let j = 0; h.forEach((o, i) => { if (o.y >= h[j].y) j = i; });
    const a = h[j - 1], b = h[j], c = h[j + 1]; if (!a || !c) return b.t; const u = (b.y - a.y) / (b.t - a.t), v = (c.y - b.y) / (c.t - b.t), m = v - u; // onde a velocidade passa por zero
    return m >= -1e-6 ? b.t : lim((a.t + b.t) / 2 - u * ((c.t - a.t) / 2) / m, (a.t + b.t) / 2, (b.t + c.t) / 2);
  }
  // Anota cada ictus e, meio tempo depois, para que lado a mão foi
  marca(t) {
    const a = this.tempos.at(-1), h = a ? this.hist.filter(q => q.t >= a.t && q.t <= t).map(q => q.p[1]) : [];
    if (a && a.x === undefined) this.mede(a, t); // tempo curto demais para ter sido medido no meio
    this.tempos.push({ t, alt: h.length ? Math.max(...h) - Math.min(...h) : a?.alt ?? this.amp ?? 0.5 }); if (this.tempos.length > 8) this.tempos.shift();
  }
  mede(q, t) {
    const h = this.hist.filter(o => o.t >= q.t && o.t <= t); if (!h.length) { q.x = null; return; }
    q.x = this.dentro * h.reduce((s, o) => s + o.p[0], 0) / h.length;
    const v = this.hist.filter(o => Math.abs(o.t - q.t) < 0.07); if (v.length) q.p = this.dentro * v.reduce((s, o) => s + o.p[0], 0) / v.length;
  }
  // ---- O desenho é julgado pelo caminho inteiro da mão, em relação ao lugar onde ESTE regente bate o 1 e ao tamanho do gesto dele.
  // O tempo é aceito assim que a mão vai para o lado certo; só é erro se o ictus seguinte chega sem que ela tenha ido.
  trecho(a, b) { return this.lat.filter(o => o.t >= a && o.t <= b); }
  passo() { const h = this.lat.filter(o => o.t > (this.bt.at(-2) ?? this.bt.at(-1)) - 0.1).map(o => o.y); return Math.max(0.12, 0.17 * (h.length ? Math.max(...h) - Math.min(...h) : 0.5)); }
  foi(i, t) { // a mão já fez o que o tempo i pede? null = a câmera viu pouco demais
    const b = this.bt, n = b.length - 1, um = b[n - i], ant = b[n - 1], ini = b[n]; if (i === 0 || um === undefined) return null;
    const c = this.trecho(um - 0.08, um + 0.08); if (!c.length) return null; const c0 = c.reduce((q, o) => q + o.x, 0) / c.length, g = this.passo();
    const w = this.trecho(ini - 0.5 * (ini - ant), t); if (w.length < 3) return null;
    if (i === 1) { const r = this.trecho(um, t), M = Math.max(...r.map(o => o.x)), antes = r.slice(0, r.findIndex(o => o.x === M) + 1); return M - c0 >= g && c0 - Math.min(...antes.map(o => o.x)) <= 0.6 * (M - c0); } // para dentro, e não primeiro para fora
    const m = Math.min(...w.map(o => o.x)), tm = w.find(o => o.x === m).t, M = Math.max(...this.trecho(um, tm).map(o => o.x)); // o mais para dentro ANTES de abrir
    if (i === 2) return M - m >= 2.2 * g && (c0 - m >= 0.5 * g || (M - m >= 5 * g && c0 - m >= -g)); // há quem abra bastante já no 1
    const f = w.findIndex(o => o.x === m); return Math.max(...w.slice(f).map(o => o.x)) - m >= Math.max(g, 0.2 * (M - m));
  }
  // quantos tempos este ictus vale: se a mão já foi para dentro e está fora, o 2 passou sem ser visto; idem do 2 para o 4
  salto(t, x) {
    const i = this.k % 4, um = this.bt.at(-1 - i); if (i > 1 || um === undefined) return 1; const c = this.trecho(um - 0.08, um + 0.08); if (!c.length) return 1;
    const c0 = c.reduce((q, o) => q + o.x, 0) / c.length, g = this.passo(), w = this.trecho(this.bt.at(-1), t).map(o => o.x); if (!w.length) return 1;
    if (i === 0) return c0 - Math.min(...w.slice(0, w.indexOf(Math.max(...w)) + 1)) <= 0.6 * (Math.max(...w) - c0) && Math.max(...w) - c0 >= 1.5 * g && c0 - x >= g ? 2 : 1;
    const m = Math.min(...w), tm = this.lat.find(o => o.t >= um && o.x === m)?.t ?? t, M = Math.max(...this.trecho(um, tm).map(o => o.x)); return M - c0 >= g && c0 - m >= g && x - m >= 0.45 * (M - m) ? 2 : 1;
  }
  olha(t) { // a cada quadro: aceita o tempo assim que o gesto aparece
    if (!this.soando || this.certo) return; const i = this.k % 4; if (this.foi(i, t)) { this.certo = true; this.falta = null; if (i === 3 && this.contando && this.feitos >= 1 && !this.notas.includes(false) && !this.confere4(t)) this.provado = true; } else if (i && t - this.ti > 0.95 * this.T && this.foi(i, t) === false) this.falta = i;
  }
  julga(t) { // chegou o ictus seguinte: o tempo que termina foi desenhado? devolve false se a orquestra parou
    const i = this.k % 4; if (!i) return true; const c = this.certo || this.foi(i, t); this.feitos = i === 1 ? +!!c : this.feitos + !!c;
    const fora = i === 3 && this.feitos === 3 ? this.confere4(t) : 0; if (fora === 2) { if (!this.provado || ++this.emDois > 1) { this.falta = null; this.perde(t); return false; } } else if (i === 3) this.emDois = 0;
    if (fora === 1 && this.k - this.ajuste >= 10) { this.k--; this.fixo = true; this.ajuste = this.k; this.certo = false; return true; }
    if (i === 3 && this.feitos === 3) { this.provado = true; if (!fora && this.bt.length > 3) this.rast.compasso([...this.bt.slice(-4), t], this.lat); }
    this.cegos = c === null ? this.cegos + 1 : 0; const certo = c === null && this.cegos < 2 ? null : !!c;
    if (certo !== null) { this.notas.push(certo); if (this.notas.length > 4) this.notas.shift(); } if (certo !== false) return true;
    this.falta = i; if (!this.provado) { this.perde(t); return false; }
    // desenha certo, mas em outro tempo: um ictus escapou ou sobrou. A orquestra vai para o tempo que a mão mostra
    const b = this.bt; for (const d of [1, -1]) { const u = (i + d + 4) % 4; if (u && this.k + d >= 0 && b.length > u && this.foi(u, t) && (u < 2 || this.foiAntes(u, t))) { this.k += d; this.fixo = true; this.notas = []; this.falta = null; if (++this.alinhadas > 2 || this.k - this.ajuste < 10) { this.perde(t); return false; } this.ajuste = this.k; return true; } }
    if (this.notas.filter(x => !x).length < 2) return true; this.perde(t); return false;
  }
  // No fim do compasso: os extremos caíram perto do 2 e do 3? 1 = a orquestra está um tempo à frente da mão; 2 = isto é um compasso em 2; 0 = certo
  confere4(t) {
    const b = this.bt, n = b.length - 1; if (n < 3) return 0; const w = this.trecho(b[n - 3] + 0.1, t), T = (b[n] - b[n - 3]) / 3, onde = q => { const c = this.trecho(q - 0.08, q + 0.08); return c.length ? c.reduce((s, o) => s + o.x, 0) / c.length : null; };
    const i2 = w.filter(o => o.t < b[n] + 0.1), m = i2.reduce((a, o) => o.x < a.x ? o : a, i2[0] || {}), M = i2.filter(o => o.t <= m.t).reduce((a, o) => o.x > a.x ? o : a, i2[0] || {}); if (m.t === undefined) return 0;
    const f3 = w.reduce((a, o) => o.x < a.x ? o : a, w[0]); const R = M.x - m.x, um = onde(b[n - 3]), quatro = onde(b[n]); if (um !== null && quatro !== null && um - m.x < 0.25 * R && quatro - m.x > 0.85 * R) return 2;
    return ((M.t - b[n - 2]) + (f3.t - b[n - 1])) / 2 / T > 0.8 ? 1 : 0;
  }
  foiAntes(u) { const b = this.bt, f = b.at(-1); this.bt = b.slice(0, -1); const r = this.foi(u - 1, f); this.bt = b; return r; }
  // sem o diagrama a orquestra para, e não ganha compassos por insistência: volta ao começo de onde o desenho se perdeu
  // (e quem se perde nos dois primeiros compassos volta para onde entrou)
  perde(t) { let b = Math.max(0, Math.floor((this.k - (this.provado ? 2 : 0)) / 4) * 4); if (this.k - this.entrada < 8) b = Math.min(b, Math.max(0, Math.floor(this.entrada / 4) * 4)); b = Math.max(b, this.mudo); this.corta(t); if (this.estado !== 'cortado') return; this.perdeu = true; this.pos = b - 1e-3; this.k = b - 1; this.aoVoltar?.(b); }
  veDesenho(t) { const q = this.tempos.at(-1); if (q && q.x === undefined && t - q.t >= 0.5 * lim(this.ritmo(), 0.35, 1.6)) this.mede(q, t); }
  ritmo() { if (this.soando) return this.T; const q = this.tempos; return q.length > 1 ? q.at(-1).t - q.at(-2).t : 0.6; }
  ictus(t, agora = t) {
    if (this.desenho) t = this.fundoReal(agora);
    if (this.desenho) {
      const u = this.tempos.at(-1); if (u && t - u.t > 2.4 && !this.soando) this.tempos = []; else if (u && t - u.t < 0.2) return;
      this.marca(t);
      // chegou regendo sem parar: entra no primeiro 1 depois de um compasso inteiro bem desenhado
      if (this.estado === 'esperando' || (this.estado === 'cortado' && !this.armado)) {
        const c = this.tempos.slice(-5, -1), i = this.tempos.slice(-5).map(q => q.t); if (c.length < 4) return; const m = (i[4] - i[0]) / 4;
        if (m < 0.3 || m > 2 || i.slice(1).some((x, j) => Math.abs((x - i[j]) / m - 1) > 0.45) || parecido(c, 3) < 0.8 || balanco(c, 4) < 2 * folga(c) || (c[0].x - c[2].x < 0.25 * balanco(c, 4) && c[3].x - c[2].x > 0.7 * balanco(c, 4))) return; // o último: compasso em 2 disfarçado
        this.tParado = null; this.T = m; this.comeca(t, true); this.firmes = 2; return;
      }
    }
    // quem já chega regendo, sem parar antes: três intervalos parecidos bastam para a orquestra entrar
    if (this.estado === 'esperando' || (this.estado === 'cortado' && !this.armado && t - this.tCorte > 1.2)) {
      const c = this.chegando = [...(this.chegando || []).filter(x => t - x < 8), t].slice(-4); if (c.length < 4) return;
      const d = [c[1] - c[0], c[2] - c[1], c[3] - c[2]], m = (c[3] - c[0]) / 3; if (m < 0.3 || m > 2 || d.some(x => Math.abs(x / m - 1) > 0.2)) return;
      this.chegando = []; this.tParado = null; this.T = m; this.comeca(t, true); this.firmes = 2; return;
    }
    const dt = this.ti === null ? 0 : t - this.ti;
    if (this.estado === 'pronto' || this.estado === 'cortado') {
      if (this.estado === 'cortado' && t - this.tCorte < 0.4) return;
      // o levare dá o andamento: do começo do movimento até o ictus
      if (this.tParado !== null) { const l = t - this.tParado - 0.03; if (l < 2) this.T = lim(l, 0.4, 1.4); }
      this.firmes = 0; this.tempos = this.tempos.slice(-1);
      this.comeca(t, false); return;
    }
    // parada curta entre dois ictus é staccato ou rallentando, não fermata
    if (this.estado === 'fermata' && dt < (this.firmes >= 2 ? 1.7 * this.T : 1.6)) this.estado = 'tocando';
    if (this.estado === 'fermata') { if (this.k >= Math.floor(this.ultimo)) return; const n = this.desenho ? this.julgaE(t) : 1; if (n) this.vaiPara(this.k + n, t, n); return; }
    if (this.estado !== 'tocando' || dt < Math.max(0.2, 0.45 * this.T)) return; const c = this.desenho ? this.conselho(t, dt) : null; if (c === 0) return;
    // só supõe ictus perdido com o andamento já firme; senão um levare apressado prenderia o dobro da velocidade
    let n = this.desenho ? this.julgaE(t) : 1; if (!n) return; if (c === 2 && n === 1) { n = 2; this.fixo = true; } if (n === 1 && !this.fixo && this.duvida && this.firmes >= 2 && (!this.desenho || this.provado && this.notas.at(-1) !== false && dt > 1.6 * this.T)) n = Math.max(1, Math.round(this.pos - this.k)); // um ictus não visto no meio do caminho
    const novo = lim(dt / n, 0.25, 2.2);
    if (n === 1 && !this.duvida) this.aoTraco?.(tracos(this.hist.filter(h => h.t >= this.ti && h.t <= t)));
    this.firmes = n > 1 ? 1 : this.firmes + (Math.abs(dt / this.T - 1) < 0.25 ? 2 : 1); this.T = this.desenho ? this.andamento(t, n, novo) : this.T + (novo - this.T) * (n > 1 ? 0.35 : 0.65);
    this.vaiPara(this.k + n, t, n);
  }
  // Segunda opinião: o ponto do compasso pelo desenho inteiro. Só é ouvida depois de acertar vários tempos com este regente.
  // Devolve quantos tempos este ictus vale (0 = não era ictus, 2 = um passou sem ser visto), ou null se não tem o que dizer
  conselho(t, dt) {
    const r = this.rast; if (!r.p || !this.provado || r.meus < MEUS) return null; let d = r.fase + lim(t - r.t, -0.2, 0.2) / r.T - (this.k + 1); d -= 4 * Math.round(d / 4); const sabe = r.certeza > 0.75, ouve = this.fe > FE && sabe;
    if (dt > CEDO * this.T || !ouve) this.fe = sabe && Math.abs(d) < 0.45 ? this.fe + SOBE * (1 - this.fe) : this.fe * CAI; /* confiança custa a ganhar e é fácil de perder */ if (!ouve) { this.contra = 0; return null; }
    if (d < -0.5 && dt < CEDO * this.T && this.sobra !== this.k) { this.sobra = this.k; return 0; } if (d > 0.55 && d < 1.5 && dt > 1.35 * this.T) return 2;
    const lado = d < -0.6 && d > -1.5 ? -1 : d > 0.6 && d < 1.5 ? 1 : 0; this.contra = lado && Math.sign(this.contra) === lado ? this.contra + lado : lado; if (Math.abs(this.contra) < 2) return null;
    this.contra = 0; if (this.k - this.ajuste < VEZES || (LIMPA < 2 && this.notas.filter(x => x === false).length > LIMPA)) return null; this.ajuste = this.k; if (LIMPA > 1) this.notas = []; this.certo = true; this.fixo = true; if (lado > 0) return 2; this.k--; return null; // duas vezes seguidas o desenho diz o mesmo: a contagem é que estava errada
  }
  // Com o compasso em branco, a orquestra conta um compasso em silêncio: aprende o andamento e confere o desenho; só então toca.
  // Quem já chegou desenhando um compasso inteiro (visto) entra direto
  comeca(t, visto) {
    const p = this.proximo(); if (!this.branco) return this.vaiPara(p, t);
    const b = p - p % 4; this.mudo = b; if (visto) { this.vaiPara(b, t); this.provado = true; return; }
    this.pos = b - 4; this.vaiPara(b - 4, t); this.entrada = b;
  }
  get contando() { return this.soando && this.pos < this.mudo - 1e-6; }
  proximo() { const o = this.inicios.find(x => x > this.pos + 1e-6); return o === undefined ? Math.floor(this.ultimo) : Math.ceil(o); }
  julgaE(t) { const n = this.salto(t, this.lat.at(-1).x); if (n > 1) { this.notas.push(true); this.feitos = this.k % 4 ? 2 : 1; return n; } return this.julga(t) ? 1 : 0; }
  vaiPara(k, t, n = 1) { if (!this.soando) { if (this.desenho) this.rast.comeca(t, this.T, ((k % 4) + 4) % 4); this.contra = 0; this.entrada = k; this.ajuste = -99; this.emDois = 0; this.bt = []; this.feitos = 0; this.falta = null; this.perdeu = false; this.jaAlinhou = 9; this.notas = []; this.cegos = 0; this.provado = false; this.alinhadas = 0; } this.k = Math.min(k, Math.floor(this.ultimo)); this.tUltima = this.k >= Math.floor(this.ultimo) ? this.tUltima ?? t : null; /* quando a última nota começou */ for (let i = 1, a = this.bt.at(-1); i < n && a; i++) this.bt.push(a + (t - a) * i / n); this.bt.push(t); if (this.bt.length > 8) this.bt.shift(); this.certo = false; if (this.fino.length) this.yb[this.k % 4] = Math.max(...this.fino.filter((o, i, a) => o.t > t - 0.15 || i === a.length - 1).map(o => o.y)); this.ti = t; this.fixo = false; this.duvida = false; this.estado = 'tocando'; this.armado = false; this.pos = Math.max(this.pos, this.desenho && this.provado && this.k > this.entrada ? this.k - 1 + SALTO : this.k); }
  // nota segurada: numa fermata, ou na última nota depois que ela já soou um pouco
  segura(t) { return this.soando && !this.contando && (this.tUltima !== null ? t - this.tUltima > 0.6 : this.estado === 'fermata' && t - this.ti > 0.6); }
  corta(t) { if (!this.soando) return; if (this.pos < this.mudo) { this.pos = this.mudo - 1e-3; this.k = this.mudo - 1; } this.estado = this.pos >= this.ultimo ? 'fim' : 'cortado'; this.tCorte = t; this.armado = false; this.desdeParado = null; this.desceu = false; this.topo = null;
    // com o diagrama, a volta é sempre no 1: do compasso seguinte, se nada mais entra neste, ou do começo deste
    if (this.desenho && this.estado === 'cortado') { const p = this.proximo(), b = p % 4 ? p - p % 4 : p; if (b <= this.pos) { this.pos = b - 1e-3; this.aoVoltar?.(b); } this.k = b - 1; }
  }

  // Como o músico: com o andamento estabelecido, entra junto com a mão que desce (ou que borrou), sem esperar o fundo do gesto.
  // Se a mão ainda está no alto na hora prevista, é um rallentando: espera
  junto(t) { return this.desenho && this.provado && this.firmes >= 2 && !this.parado && t - this.ti > 0.5 * this.T && this.chega(t); }
  // a mão chega ao fundo dentro do atraso da câmera e do som? O fundo é o do mesmo tempo no compasso anterior
  chega(t, folga = FOLGA) {
    const f = this.fino.at(-1), idade = t - this.visto; if (idade > 0.17) return true; // sumiu: segue no andamento
    if (this.vy < 0.25) return false; const y = this.yb[(this.k + 1) % 4] ?? this.yb[this.k % 4] ?? f.y; return (y - f.y) / this.vy - idade < this.atraso + folga;
  }

  // a mão está mesmo descendo e o fundo cai agora: quem acelera é obedecido já, sem esperar o andamento calculado
  vem(t) { return this.desenho && this.provado && this.firmes >= 2 && !this.parado && this.pos < this.k + 1 && this.pos > this.k + 0.5 && t - this.visto < 0.12 && this.vy > 0.8 && t - this.ti > CEDINHO * this.T && this.chega(t, 0.025); }
  // Avança o relógio musical; chamar o tempo todo. Devolve a posição em pulsos.
  anda(t) {
    const dt = this.tAnda === null ? 0 : lim(t - this.tAnda, 0, 0.1); this.tAnda = t;
    if (this.estado !== 'tocando') return this.pos;
    const linha = this.k + (t - this.ti + this.atraso) / this.T;
    const passo = dt / this.T * (1 + lim(3 * (linha - this.pos), -0.6, this.desenho && this.provado ? CORRE : 1)) + (this.vem(t) ? dt / this.T * PULA : 0);
    // passou da hora do ictus e a mão continua em movimento: ele não foi visto, a música segue
    if (this.firmes >= 2 && !this.parado && !this.desceu && t - this.ti > (this.provado ? ESPERA : 0.95) * this.T) this.duvida = true;
    // mão parada: a nota dura, mas o tempo seguinte não entra. Descendo: pode entrar junto com o ictus.
    const teto = this.parado ? Math.floor(this.pos + 1e-9) + 0.999 : this.junto(t) ? this.k + 1.35 : this.duvida ? this.k + (!this.desenho ? 8 : !this.provado ? 0.999 : t - this.visto > 0.2 ? 8 : 1.999) : this.k + (this.desceu && !this.provado ? 1.3 : 0.999);
    this.pos = Math.max(this.pos, Math.min(this.pos + passo, teto, this.ultimo, this.contando && !this.provado ? this.mudo - 1e-3 : Infinity));
    return this.pos;
  }
}

// Mão fechada a partir dos 21 pontos do detector de mãos
export function punhoFechado(m, asp = 1) {
  const d = k => Math.hypot((m[k].x - m[0].x) * asp, m[k].y - m[0].y);
  return [[8, 6], [12, 10], [16, 14], [20, 18]].filter(([ponta, junta]) => d(ponta) < d(junta)).length >= 3;
}
// Corte = a mão ficou aberta (3 leituras) e em seguida fechou e continuou fechada (3 leituras)
export class Fechamento {
  constructor(leituras = 3) { this.leituras = leituras; this.aberta = -9; this.a = 0; this.n = 0; }
  ve(t, fechada) { if (!fechada) { if (this.n || t - this.aberta > 0.5) this.a = 0; this.a++; this.aberta = t; this.n = 0; return false; }
    this.n++; return this.n === this.leituras && this.a >= this.leituras && t - this.aberta < 0.8; }
}
export const NOMES = ['pp', 'p', 'mp', 'mf', 'f', 'ff'];
export const nomeDinamica = d => NOMES[Math.min(5, Math.floor(d * 6))];
