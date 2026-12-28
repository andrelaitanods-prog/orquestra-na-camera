// Desenha a melodia (Violinos I) em SVG e o cursor de posição.
const NS = 'http://www.w3.org/2000/svg', LET = 'CDEFGAB';
const el = (p, n, a, txt) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (txt) e.textContent = txt; p.append(e); return e; };
export function partitura(svg, notas, compassos, porLinha = 4, W = 1000, marcas = []) {
  const HL = 104, E = 9, M0 = 82, CW = (W - M0 - 8) / porLinha, linhas = Math.ceil(compassos / porLinha);
  svg.setAttribute('viewBox', `0 0 ${W} ${linhas * HL}`); svg.replaceChildren();
  const pauta = l => l * HL + 38, xDe = t => { const c = Math.min(compassos - 1, Math.floor(t / 4)); return M0 + (c % porLinha) * CW + 20 + (t - c * 4) / 4 * (CW - 22); };
  const cursor = el(svg, 'rect', { class: 'cursor', width: 26, height: 72, rx: 5, x: 0, y: 0, visibility: 'hidden' });
  for (let l = 0; l < linhas; l++) {
    const y = pauta(l); for (let i = 0; i < 5; i++) el(svg, 'path', { class: 'pauta', d: `M4 ${y + i * E}H${W - 4}` });
    el(svg, 'text', { class: 'clave', x: 8, y: y + 3.75 * E, 'font-size': 44 }, '\u{1D11E}');
    el(svg, 'text', { class: 'acid', x: 40, y: y + 5, 'font-size': 20 }, '♯'); el(svg, 'text', { class: 'acid', x: 50, y: y + 1.5 * E + 5, 'font-size': 20 }, '♯');
    if (!l) for (const d of [0, 2]) el(svg, 'text', { class: 'formula', x: 62, y: y + (d + 1.75) * E, 'font-size': 23 }, '4');
    for (let c = 0; c < porLinha && l * porLinha + c < compassos; c++) { const x = M0 + (c + 1) * CW; el(svg, 'path', { class: 'barra', d: `M${x} ${y}V${y + 4 * E}` }); el(svg, 'text', { class: 'num', x: M0 + c * CW + 4, y: y - 13, 'font-size': 11 }, l * porLinha + c + 1); }
  }
  for (const m of marcas) el(svg, 'text', { class: 'entrada', x: xDe(m.t) + 2, y: pauta(Math.floor(m.t / 4 / porLinha)) - 13, 'font-size': 13 }, m.nome);
  const xf = M0 + porLinha * CW + 4; el(svg, 'path', { class: 'fim', d: `M${xf} ${pauta(linhas - 1)}v${4 * E}` });
  const cab = []; // cabeças, com as notas que atravessam a barra partidas e ligadas
  for (const n of notas) { let t = n.t, r = n.d, ant = null; while (r > 1e-6) { const d = Math.min(r, (Math.floor(t / 4) + 1) * 4 - t); const h = { t, d, nome: n.nome, liga: ant, nota: n }; cab.push(h); ant = h; t += d; r -= d; } }
  cab.forEach((h, i) => {
    const y0 = pauta(Math.floor(h.t / 4 / porLinha)), passo = LET.indexOf(h.nome[0]) + 7 * (+h.nome.at(-1)) - 30; // 0 = mi4, primeira linha
    h.x = xDe(h.t); h.y = y0 + 4 * E - passo * E / 2; const sobe = passo < 4;
    const g = h.g = el(svg, 'g', { class: 'nota' }); el(g, 'ellipse', { class: h.d >= 2 ? 'oca' : 'cheia', cx: h.x, cy: h.y, rx: 6, ry: 4.3, transform: `rotate(-20 ${h.x} ${h.y})` });
    const hx = h.x + (sobe ? 5.5 : -5.5), ponta = h.y + (sobe ? -30 : 30); h.hx = hx; h.ponta = ponta;
    el(g, 'path', { class: 'haste', d: `M${hx} ${h.y}V${ponta}` });
    if (h.d === 1.5) el(g, 'circle', { class: 'cheia', cx: h.x + 11, cy: h.y - (passo % 2 ? 0 : 4), r: 1.8 });
    if (h.d === 0.5) { const a = cab[i - 1]; if (a && a.d === 0.5 && Math.floor(a.t) === Math.floor(h.t)) { a.band?.remove(); el(g, 'path', { class: 'trave', d: `M${a.hx} ${a.ponta}L${hx} ${ponta}` }); } else h.band = el(g, 'path', { class: 'band', d: `M${hx} ${ponta}q${sobe ? '9 8 5 18' : '9 -8 5 -18'}` }); }
    if (h.liga) { const a = h.liga, m = (l1, x1, x2, y) => el(svg, 'path', { class: 'liga', d: `M${x1} ${y}Q${(x1 + x2) / 2} ${y - 14} ${x2} ${y}` }); if (a.y === h.y) m(0, a.x, h.x, h.y - 8); else { m(0, a.x, a.x + 30, a.y - 8); m(0, h.x - 26, h.x, h.y - 8); } }
  });
  const u = cab.at(-1); el(svg, 'path', { class: 'liga', d: `M${u.x - 11} ${pauta(linhas - 1) - 8}a11 11 0 0 1 22 0` }); el(svg, 'circle', { class: 'cheia', cx: u.x, cy: pauta(linhas - 1) - 9, r: 2 });
  let linhaAnt = -1, feitas = 0;
  return pos => {
    if (pos < 0) { cursor.setAttribute('visibility', 'hidden'); if (feitas) cab.forEach(h => h.g.classList.remove('ja')); feitas = 0; linhaAnt = -1; return -1; }
    const l = Math.floor(pos / 4 / porLinha); cursor.setAttribute('visibility', 'visible'); cursor.setAttribute('transform', `translate(${xDe(pos) - 13} ${pauta(l) - 18})`);
    while (feitas < cab.length && cab[feitas].t <= pos + 1e-6) cab[feitas++].g.classList.add('ja');
    const mudou = l !== linhaAnt; linhaAnt = l; return mudou ? l : -1;
  };
}
