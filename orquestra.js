// Orquestra de cordas sintetizada: cada naipe é um grupo de osciladores desafinados que nunca para,
// por isso dinâmica, fermata e corte podem mudar a qualquer instante, no meio da nota.
const NAIPES = {
  v1: { n: 6, vol: 0.30, pan: -0.55, corte: 5200 }, v2: { n: 5, vol: 0.22, pan: -0.2, corte: 4600 },
  va: { n: 4, vol: 0.24, pan: 0.2, corte: 3800 }, vc: { n: 4, vol: 0.30, pan: 0.5, corte: 3000 }, cb: { n: 3, vol: 0.30, pan: 0.65, corte: 1500 },
};
const hz = m => 440 * 2 ** ((m - 69) / 12);
function sala(ctx, s = 2.4) {
  const n = ctx.sampleRate * s, b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const q = i / n; y += (Math.random() * 2 - 1 - y) * (0.55 - 0.45 * q); d[i] = y * (1 - q) ** 3 * Math.min(1, i / 900); } }
  return b;
}
export class Orquestra {
  constructor() {
    const ctx = this.ctx = new AudioContext({ latencyHint: 0.025 /* folga contra estalos, ainda imperceptível */ });
    const limite = ctx.createDynamicsCompressor(); limite.threshold.value = -10; limite.ratio.value = 6; limite.connect(ctx.destination);
    this.saida = ctx.createGain(); this.saida.gain.value = 0.9; this.saida.connect(limite);
    const rev = ctx.createConvolver(), mol = ctx.createGain(); rev.buffer = sala(ctx); mol.gain.value = 0.5; this.saida.connect(rev).connect(mol).connect(limite);
    this.v = {};
    for (const [id, c] of Object.entries(NAIPES)) {
      const env = ctx.createGain(), dina = ctx.createGain(), brilho = ctx.createBiquadFilter(), pan = ctx.createStereoPanner();
      env.gain.value = 0; dina.gain.value = 0.2; brilho.type = 'lowpass'; brilho.Q.value = 0.3; pan.pan.value = c.pan;
      // ressonâncias aproximadas da caixa dos instrumentos
      let fim = brilho; for (const [f, g, q] of [[280, 3, 1.2], [520, 3, 1.5], [1100, -4, 1], [2600, 4, 1.2]]) { const k = ctx.createBiquadFilter(); k.type = 'peaking'; k.frequency.value = f * (id === 'vc' || id === 'cb' ? 0.55 : id === 'va' ? 0.8 : 1); k.gain.value = g; k.Q.value = q; fim.connect(k); fim = k; }
      fim.connect(env).connect(dina).connect(pan).connect(this.saida);
      const osc = Array.from({ length: c.n }, (_, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain(), vib = ctx.createOscillator(), prof = ctx.createGain();
        o.type = 'sawtooth'; o.detune.value = c.n > 1 ? (i / (c.n - 1) - 0.5) * 17 : 0; g.gain.value = 1 / Math.sqrt(c.n);
        vib.frequency.value = 4.9 + Math.random() * 1.1; prof.gain.value = id === 'cb' ? 4 : 8 + Math.random() * 5; vib.connect(prof).connect(o.detune);
        o.connect(g).connect(brilho); o.start(); vib.start(ctx.currentTime + Math.random() * 0.2); return o;
      });
      this.v[id] = { c, env, dina, brilho, osc, midi: null };
    }
    this.dinamica(0.4);
  }
  // art: legato liga as notas; staccato morde e solta logo; marcato ataca com peso e recua; null é o toque neutro
  toca(id, midi, art = null) {
    const v = this.v[id], t = this.ctx.currentTime, g = v.env.gain, b = v.brilho.detune, soava = v.midi !== null, igual = v.midi === midi;
    for (const o of v.osc) { o.frequency.cancelScheduledValues(t); o.frequency.setTargetAtTime(hz(midi), t, !soava ? 0.001 : art === 'legato' ? 0.02 + Math.random() * 0.01 : 0.007 + Math.random() * 0.008); }
    g.cancelScheduledValues(t); b.cancelScheduledValues(t);
    const [fundo, sobe, pico, desce, fica, luz] = { legato: [igual ? 0.55 : 0.88, 0.028, 1, 0.1, 1, 0], staccato: [0.05, 0.007, 1.25, 0.09, 0.75, 700], marcato: [0.08, 0.01, 1.6, 0.11, 0.85, 1100] }[art] || [igual ? 0.25 : 0.6, 0.03, 1, 0.1, 1, 0];
    let ini = t; if (soava) { g.setTargetAtTime(fundo, t, art === 'legato' ? 0.012 : 0.01); ini = t + (art === 'legato' ? 0.022 : 0.02); }
    g.setTargetAtTime(pico, ini, sobe); if (fica !== pico) g.setTargetAtTime(fica, ini + sobe * 5, desce);
    b.setTargetAtTime(luz, ini, 0.005); if (luz) b.setTargetAtTime(0, ini + 0.05, 0.08);
    v.midi = midi;
  }
  // fim da nota antes da próxima (staccato e marcato)
  solta(id, rapido) { const v = this.v[id], t = this.ctx.currentTime; v.env.gain.cancelScheduledValues(t); v.env.gain.setTargetAtTime(0, t, rapido ? 0.035 : 0.05); v.midi = null; }
  corta() { const t = this.ctx.currentTime; for (const v of Object.values(this.v)) { v.env.gain.cancelScheduledValues(t); v.env.gain.setTargetAtTime(0, t, 0.045); v.midi = null; } }
  // d de 0 (pp) a 1 (ff): muda o volume e também o brilho do som
  dinamica(d) {
    const t = this.ctx.currentTime;
    for (const v of Object.values(this.v)) { v.dina.gain.setTargetAtTime(v.c.vol * 10 ** ((-21 + 21 * d) / 20), t, 0.05); v.brilho.frequency.setTargetAtTime(v.c.corte * (0.18 + 1.1 * d ** 1.4), t, 0.05); }
  }
}
