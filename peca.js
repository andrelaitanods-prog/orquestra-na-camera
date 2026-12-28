// Beethoven, tema da Ode à Alegria (domínio público), harmonização simples para cordas.
// Nota = nome+oitava, ":" duração em tempos (padrão 1). "|" separa compassos, só para leitura.
export const TITULO = 'Beethoven: Ode à Alegria (cordas)', COMPASSOS = 16;
const A = {
  v1: 'F#5 F#5 G5 A5 | A5 G5 F#5 E5 | D5 D5 E5 F#5',
  v2: 'A4 A4 C#5 D5 | D5 B4 A4 A4 | B4 B4 C#5 D5',
  va: 'D4 D4 E4 F#4 | F#4 D4 D4 C#4 | F#4 G4 E4 F#4',
  vc: 'D3 F#3 A2 D3 | F#3 G3 A3 A2 | B2 G2 A2 D3',
};
const aberto = { v1: 'F#5:1.5 E5:.5 E5:2', v2: 'D5:1.5 C#5:.5 C#5:2', va: 'A4:2 A4:2', vc: 'A2:2 A2 C#3' };
const fechado = { v1: 'E5:1.5 D5:.5 D5:2', v2: 'A4:1.5 G4:.5 F#4:2', va: 'C#4:2 D4:2', vc: 'A2:2 D3:2' };
const B = {
  v1: 'E5 E5 F#5 D5 | E5 F#5:.5 G5:.5 F#5 D5 | E5 F#5:.5 G5:.5 F#5 E5 | D5 E5 A4 F#5:2', // o fá# antecipado e ligado, como em Beethoven
  v2: 'C#5 C#5 D5 B4 | C#5 C#5 D5 B4 | C#5 C#5 D5 D5 | G#4 G#4 E4:2',
  va: 'A4 A4 A4 F#4 | A4 A4 A4 F#4 | A4 A4 B4 B4 | B3 D4 C#4:2',
  vc: 'A2 A2 D3 B2 | A2 A2 D3 B2 | A2 A2 B2 G#2 | E3 E3 A2:2',
};
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = n => 12 * (+n.at(-1) + 1) + SEMI[n[0]] + (n[1] === '#' ? 1 : 0);
function le(txt) { let t = 0; return txt.replace(/\|/g, ' ').trim().split(/\s+/).map(x => { const [n, d = 1] = x.split(':'), r = { t, d: +d, nome: n, midi: midi(n) }; t += +d; return r; }); }
const linha = v => le([A[v], aberto[v], A[v], fechado[v], B[v], v === 'v1' ? A[v].replace('F#5 ', '') : A[v], fechado[v]].join(' | '));
const vc = linha('vc');
export const PARTES = [
  { nome: 'Violinos I', id: 'v1', notas: linha('v1') }, { nome: 'Violinos II', id: 'v2', notas: linha('v2') },
  { nome: 'Violas', id: 'va', notas: linha('va') }, { nome: 'Violoncelos', id: 'vc', notas: vc },
  { nome: 'Contrabaixos', id: 'cb', notas: vc.map(n => ({ ...n, midi: n.midi - 12 })) },
];
export const INICIOS = [...new Set(PARTES.flatMap(p => p.notas.map(n => n.t)))].sort((a, b) => a - b);
