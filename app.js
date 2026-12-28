import { CorteEsquerda } from './corte.js';
import { Regente, Fechamento, punhoFechado, nomeDinamica } from './regencia.js';
import { PARTES as PECA, TITULO, COMPASSOS, COM_ENTRADAS } from './peca.js';
import { Entradas, giro } from './entradas.js';
import { Orquestra } from './orquestra.js';
import { partitura } from './partitura.js';
import { Maos } from './maos.js';
import { anota, gravador, confereVersao, envia, LOCAL } from './registro.js';
import { TIPOS, aprende, confere, personaliza, Articulador } from './articulacao.js';
import { MODELO } from './modelo.js';
const $ = id => document.getElementById(id), agora = () => performance.now() / 1000;
const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14', MOD = 'https://storage.googleapis.com/mediapipe-models/';
const POSE = MOD + 'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task', MAOS = MOD + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
// a peça começa no pulso 4: antes dela há um compasso em branco, só do regente
const BR = 4, desloca = l => l.map(p => ({ ...p, notas: p.notas.map(n => ({ ...n, t: n.t + BR })) })), comeca = l => l.flatMap(p => p.notas.map(n => n.t)); let PARTES = desloca(PECA), E = null; // E: entradas por naipe, quando se treina isso
const R = new Regente(comeca(PARTES), { desenho: true }), video = $('video'), CEL = new URLSearchParams(location.search).has('cel') || matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600, DEDO = CEL ? 'Reger com o dedo' : 'Reger com o mouse', desenhaPeca = (notas, marcas) => CEL ? partitura($('partitura'), notas, COMPASSOS, 2, 520, marcas) : partitura($('partitura'), notas, COMPASSOS, 4, 1000, marcas); let cursor = desenhaPeca(PECA[0].notas, []);
if (CEL) { document.body.classList.add('cel'); $('ajustes').open = $('ajuda').open = false; } $('mouse').textContent = DEDO; $('envia').hidden = LOCAL; $('envia').onclick = envia;
// tela acesa enquanto rege: ninguém toca no aparelho
let trava = null; const acesa = async l => { try { if (!l) { const x = trava; trava = null; await x?.release(); } else if (!trava) trava = await navigator.wakeLock?.request('screen') ?? null; } catch { trava = null; } };
function palco(m, botao) { document.body.classList.toggle('rege', !!m); document.body.dataset.modo = m || ''; for (const b of ['ouvir', 'mouse', 'camera']) $(b).classList.toggle('ativo', b === botao); acesa(!!m); if (CEL) { scrollTo(0, 0); $('partitura').parentNode.scrollTop = 0; } }
 $('titulo').textContent = TITULO;
let orq = null, modo = null, vez = 0, fluxo = null, det = null, rastro = [], aviso = '', prox = PARTES.map(() => 0), soava = false;
const eventos = window.__eventos = []; // para os testes

const poe = (id, x) => { x = String(x); if ($(id).textContent !== x) $(id).textContent = x; };
const estado = (t, erro) => { if ($('estado').textContent !== t) $('estado').textContent = t; $('estado').className = erro ? 'erro' : ''; };
async function som() { orq ??= new Orquestra(); await orq.ctx.resume(); }
function zera() { R.reinicia(); E?.zera(); R.desenho = !ens; R.branco = !ens && $('branco').checked; lados(); R.sensibilidade = +$('sens').value; prox.fill(0); atual.fill(null); A.zera(); orq?.corta(); soava = false; rastro = []; eventos.length = 0; cursor(-1); $('bpm').textContent = '–'; }
function para() { vez++; { const f = fluxo, fim = () => f?.getTracks().forEach(t => t.stop()); if (rapida) { rapida = false; Promise.race([exposicao(false), new Promise(r => setTimeout(r, 500))]).finally(fim); } else fim(); botaoRapida(false); } fluxo = null; video.srcObject = null; modo = null; pausa = 0; aviso = ''; ens = null; relato = ''; botaoEnsina(); zera(); $('vazio').hidden = false; $('recomeco').disabled = true; $('camera').textContent = 'Reger com a câmera'; $('mouse').textContent = DEDO; palco(null); $('ouvir').textContent = 'Ouvir a peça'; estado('Escolha como quer reger.'); }
// para que lado do eixo x fica o "dentro": na câmera a imagem é o espelho do regente
function lados() { const esq = $('canhoto').checked; R.dentro = (modo === 'camera') !== esq ? 1 : -1; $('diagrama').style.transform = esq ? 'scaleX(-1)' : ''; document.body.classList.toggle('canhoto', esq); }
// a música conta com o atraso da câmera e o da saída de som, mais o ajuste do regente
function acerto() { R.atraso = (modo === 'camera' ? 0.1 : 0.05) + (orq ? orq.ctx.outputLatency || orq.ctx.baseLatency || 0 : 0) + ATAQUE + +$('adianta').value; }
const ATAQUE = 0.03; // a nota leva este tempo para ser ouvida depois de começar
try { $('adianta').value = localStorage.getItem('orquestra_adianta') || 0; } catch { /* sem armazenamento */ }
$('adianta').oninput = () => { acerto(); try { localStorage.setItem('orquestra_adianta', $('adianta').value); } catch { /* idem */ } };
// Câmera rápida: em pouca luz a webcam alonga a exposição, cai para 15 imagens por segundo e borra a mão. Aqui a exposição fica curta; ao desligar, volta ao automático
let rapida = false; const trilha = () => fluxo?.getVideoTracks()[0];
async function exposicao(liga, tr = trilha()) {
  const c = tr?.getCapabilities?.(); if (!c?.exposureTime || !c.exposureMode?.includes('manual')) return false; const e = c.exposureTime;
  try { if (liga) await tr.applyConstraints({ advanced: [{ exposureMode: 'manual', exposureTime: Math.min(e.max, Math.max(e.min, 200)) }] }); else if (c.exposureMode.includes('continuous')) await tr.applyConstraints({ advanced: [{ exposureMode: 'continuous' }] }); } catch (x) { console.warn(x); return false; }
  const s = tr.getSettings(); anota('exposicao', liga, s.exposureMode || '', s.exposureTime || 0, e.min, e.max); return true;
}
function botaoRapida(pode) { $('rapida').hidden = !pode; $('rapida').textContent = rapida ? 'Câmera normal' : 'Câmera rápida (menos borrão)'; }
$('rapida').onclick = async () => { const ok = await exposicao(!rapida); if (ok) rapida = !rapida; botaoRapida(ok); };
$('branco').onchange = () => { R.branco = !ens && $('branco').checked; };
$('canhoto').onchange = () => { zera(); };
function entraModo(m, botao, texto) { modo = m; lados(); acerto(); setTimeout(acerto, 1500); anota('app', 'braco30'); anota('modo', m, det?.pose.com || '', det?.maos.com || '', video.videoWidth, video.videoHeight, fluxo?.getVideoTracks()[0]?.getSettings().frameRate || 0, orq.ctx.baseLatency, orq.ctx.outputLatency || 0); carrega(m); botaoEnsina(); $('vazio').hidden = true; $('recomeco').disabled = false; $(botao).textContent = texto; palco(m, botao); }

// ---------- articulação ----------
const atual = PARTES.map(() => null), A = new Articulador(null); let ens = null, relato = '', pausa = 0;
let kAnt = -1, estAnt = '';
const entra = (t, d, e) => { if (agora() > pausa) R.entra(t, d, e); anota('mao', t, d, e, cam.ms); if (R.k !== kAnt) anota('ictus', kAnt = R.k, R.T, R.pos); if (R.estado !== estAnt) anota('estado', estAnt = R.estado, R.pos, R.parado); }; // entre as etapas, ignora o gesto que ainda está terminando
const QUANTOS = 16, chave = m => 'orquestra_articulacao_' + m;
const art = () => ens ? TIPOS[ens.i] : $('escolha').value !== 'gesto' ? $('escolha').value : modo !== 'ouvir' && A.modelo ? A.atual : null;
function carrega(m) { try { const g = JSON.parse(localStorage.getItem(chave(m))); A.modelo = g?.versao === 4 ? g : MODELO; } catch { A.modelo = MODELO; } A.zera(); }
function botaoEnsina() { $('ensina').disabled = modo !== 'camera' && modo !== 'mouse'; $('ensina').textContent = ens ? 'Cancelar' : A.modelo?.versao ? 'Ensinar de novo' : 'Ensinar meu gesto'; }
// a orquestra voltou ao começo de um compasso: as notas dali em diante tocam de novo
R.aoVoltar = p => { E?.volta(p); atual.fill(null); PARTES.forEach((q, i) => { prox[i] = q.notas.findIndex(n => n.t >= p - 1e-6); if (prox[i] < 0) prox[i] = q.notas.length; }); anota('voltou', p); };
const FALTA = ['', 'O 2 vai para dentro', 'O 3 vai para fora', 'O 4 volta para o centro'];
function mostraDiagrama() { const i = R.k < 0 || !R.soando ? -1 : R.k % 4; for (let n = 0; n < 4; n++) { const c = i !== n ? '' : R.falta === n ? 'erro' : 'agora', e = $('b' + n); if (e.getAttribute('class') !== c) e.setAttribute('class', c); } }
R.aoTraco = f => {
  anota('traco', ens ? TIPOS[ens.i] : '', f, A.p, A.atual);
  if (!ens) { A.ve(f); return; } if (!f || ++ens.pula <= 1) return;
  ens.ex[TIPOS[ens.i]].push(f); if (ens.ex[TIPOS[ens.i]].length < QUANTOS) return;
  pausa = agora() + 2.5; if (++ens.i < 3) { ens.pula = 0; setTimeout(() => ens && zera()); return; }
  const c = confere(ens.ex); const bom = c.acerto >= 0.6; if (bom) A.modelo = { ...personaliza(MODELO, aprende(ens.ex)), versao: 4, acerto: c.acerto }; anota('calibrou', c.acerto, c.par || ''); A.zera(); ens = null; $('escolha').value = 'gesto';
  if (bom) try { localStorage.setItem(chave(modo), JSON.stringify(A.modelo)); } catch { /* sem armazenamento: vale só agora */ }
  relato = !bom ? `Seus três gestos saíram parecidos demais (${Math.round(100 * c.acerto)}% de acerto), então mantive o reconhecimento padrão. Tente de novo exagerando a diferença.` : c.acerto >= 0.85 ? `Aprendi. Seus três gestos ficaram bem distintos (${Math.round(100 * c.acerto)}%). Erga as mãos para reger.` : `Aprendi, mas ${c.par} ficaram parecidos (${Math.round(100 * c.acerto)}% de acerto). Se puder, ensine de novo exagerando a diferença.`;
  setTimeout(() => { zera(); botaoEnsina(); });
};
$('ensina').onclick = () => { relato = ''; pausa = 0; ens = ens ? null : { i: 0, pula: 0, ex: { legato: [], staccato: [], marcato: [] } }; zera(); botaoEnsina(); };

// ---------- laço da música ----------
function toca(pos) { let chegou = ''; if (E && !ens) { const s = E.passa(agora(), pos); if (s?.dentro) chegou = s.id; if (s) anota('entrada', s.id, s.nota, s.outro?.id || '', pos); } PARTES.forEach((p, i) => { if (E && !ens && modo !== 'ouvir' && !E.pode(p.id)) { while (prox[i] < p.notas.length && p.notas[prox[i]].t <= pos + 1e-6) prox[i]++; return; } let n = null; while (prox[i] < p.notas.length && p.notas[prox[i]].t <= pos + 1e-6) n = p.notas[prox[i]++]; if (!n && (!soava || chegou && chegou === (p.id === 'cb' ? 'vc' : p.id)) && prox[i]) { const s = p.notas[prox[i] - 1]; if (s.t + s.d > pos) n = s; } /* volta do corte no meio de uma nota longa */ if (n) { orq.toca(p.id, n.midi, art()); atual[i] = n; if (!i) anota('nota', n.t, art()), eventos.push({ t: agora(), pulso: n.t, art: art() }); }
  // quanto da nota soa; notas longas ficam quase inteiras, e a última espera o corte
  const q = atual[i], a = art(); if (q && a !== 'legato' && a && pos >= q.t + q.d * (q.d >= 2 ? 0.88 : a === 'staccato' ? 0.38 : 0.78)) { orq.solta(p.id, a === 'staccato'); atual[i] = null; } }); }
let tAuto = 0, tDin = 0, tMus = 0;
function musica() {
  if (!modo || !orq) return; const t = agora(); if (t - tMus > 0.04 && t - tMus < 5) anota('relogio', t - tMus, orq.ctx.state); tMus = t;
  if (modo === 'ouvir') { R.pos = Math.min(R.ultimo, R.pos + (t - tAuto) * 100 / 60); tAuto = t; soava = true; if (R.pos >= R.ultimo && t > fimAuto) { fimAuto = Infinity; orq.corta(); setTimeout(() => modo === 'ouvir' && para(), 1500); } else if (R.pos >= R.ultimo && fimAuto === Infinity && prox[0] < PARTES[0].notas.length) fimAuto = t + 2.5; toca(R.pos); return; }
  R.anda(t); if (R.soando && !R.contando) { toca(R.pos); soava = true; if (t - tDin > 0.04) { tDin = t; orq.dinamica(R.din); } } else if (soava) { orq.corta(); atual.fill(null); soava = false; }
}
let fimAuto = Infinity; setInterval(musica, 8);

const FRASES = { esperando: 'Erga as mãos e pare um instante. A peça é em 4.', pronto: 'Pronto. Dê o levare.', tocando: 'Tocando', contando: 'Compasso em branco: reja o 4 no andamento que quer. A orquestra entra no próximo 1.', fermata: 'Fermata: segurando a nota', cortado: 'Corte. Pare e dê um novo levare no 1 para continuar.', fim: 'Fim. Toque em Recomeçar para reger de novo.' };
let tMed = 0;
function mostra() {
  requestAnimationFrame(mostra); if (!modo) return;
  const linha = cursor(R.pos - BR); if (CEL && linha >= 0) { const f = $('partitura').parentNode, s = $('partitura'); f.scrollTo({ top: s.offsetTop - f.offsetTop + linha * s.getBoundingClientRect().height / Math.ceil(COMPASSOS / 2), behavior: 'smooth' }); }
  mostraDiagrama(); mostraNaipes(); if (CEL) { poe('conta', R.soando && R.k >= 0 ? R.k % 4 + 1 : ''); const c = R.falta ? 'erro' : R.contando ? 'mudo' : ''; if ($('conta').className !== c) $('conta').className = c; }
  poe('bpm', modo === 'ouvir' ? 100 : R.k < 0 ? '–' : Math.round(R.bpm)); poe('din', nomeDinamica(R.din)); $('nivel').style.transform = `scaleX(${R.din})`;
  const a = art(); poe('art', a || 'neutra'); if (R.soando) relato = '';
  if (modo === 'ouvir') return estado('Tocando sozinha a 100, para você conhecer a peça.');
  if (carregando) return; const fim = R.soando && R.pos >= R.ultimo;
  const frase = ens && agora() < pausa ? `Muito bem. Pare as mãos. A próxima é ${TIPOS[ens.i]}.` : ens ? `Reja em 4, em ${TIPOS[ens.i]} (${ens.i + 1} de 3), variando um pouco o tamanho: ${ens.ex[TIPOS[ens.i]].length} de ${QUANTOS}. ${R.soando ? '' : FRASES[R.estado]}` : relato && R.estado !== 'tocando' ? relato : '';
  estado(aviso || frase || (R.perdeu && R.estado === 'cortado' && !R.armado ? `Parei: ${R.falta ? FALTA[R.falta].replace('O ', 'o tempo ').replace(' vai', ' não foi').replace(' volta', ' não voltou') : 'não vi o desenho em 4'}. Pare um instante e recomece do compasso ${Math.max(1, Math.floor((R.k + 1 - BR) / 4) + 1)}.` : R.estado === 'tocando' && R.falta ? FALTA[R.falta] + '.' : '') || fraseNaipe() || (fim ? 'Última nota: segure e corte.' : R.estado === 'cortado' && R.armado ? 'Pronto. Dê o levare para continuar.' : R.estado === 'fim' && E ? `Fim. Entradas dadas na hora: ${E.placar().join(' de ')}. Toque em Recomeçar para reger de novo.` : FRASES[R.contando ? 'contando' : R.estado]), !!aviso);
  if (modo === 'mouse') desenhaRastro(tela()); else desenhaCamera();
  const l = modo === 'camera' && cam.fps ? `câmera ${Math.round(cam.fps)} quadros/s, leitura ${Math.round(cam.ms)} ms${cam.fps < 22 ? ` (câmera lenta: acenda uma luz à sua frente${$('rapida').hidden ? '' : ' ou use a Câmera rápida'})` : ''}${!LOCAL || gravador.ok === null ? '' : gravador.ok ? ', ensaio gravado para análise' : '. O ensaio NÃO está sendo gravado: feche a janela preta e abra o INICIAR de novo'}` : ''; if (!$('medida').textContent.startsWith(l || '\0') && agora() - tMed > 1) { $('medida').textContent = l && LOCAL && !window.MediaStreamTrackProcessor ? l + '. Este navegador lê a câmera mais devagar: use o Chrome ou o Edge' : l; tMed = agora(); }
}
requestAnimationFrame(mostra);
confereVersao(() => !modo); setInterval(() => confereVersao(() => !modo && !carregando), 5000);

function tela() { const c = $('tela'), r = c.getBoundingClientRect(), d = devicePixelRatio || 1, w = Math.round(r.width * d), h = Math.round(r.height * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.clearRect(0, 0, w, h); return g; }
function desenhaRastro(g) { const t = agora(); while (rastro.length && rastro[0].t < t - 0.7) rastro.shift(); g.lineCap = 'round'; g.strokeStyle = '#ffb454'; for (let i = 1; i < rastro.length; i++) { g.globalAlpha = i / rastro.length; g.lineWidth = 2 + 8 * i / rastro.length; g.beginPath(); g.moveTo(rastro[i - 1].x, rastro[i - 1].y); g.lineTo(rastro[i].x, rastro[i].y); g.stroke(); } g.globalAlpha = 1; }

// ---------- mouse ----------
let rato = null;
$('cena').onpointermove = e => { if (modo !== 'mouse') return; const r = $('cena').getBoundingClientRect(), d = devicePixelRatio || 1; rato = [(e.clientX - r.left) / r.height * 2.6, (e.clientY - r.top) / r.height * 2.1 - 0.6]; rastro.push({ t: agora(), x: (e.clientX - r.left) * d, y: (e.clientY - r.top) * d }); };
$('cena').onpointerleave = $('cena').onpointercancel = () => { rato = null; };
setInterval(() => { if (modo === 'mouse') entra(agora(), rato, null); }, 25);
$('mouse').onclick = async () => { if (modo === 'mouse') return para(); para(); await som(); entraModo('mouse', 'mouse', 'Parar'); rato = null; };

// ---------- câmera ----------
let carregando = false;
function leitor(tipo, modelo, extra) {
  const w = new Worker('leitor.js'), L = { w, livre: false, aoLer: null };
  return new Promise((ok, falha) => {
    w.onerror = e => falha(new Error(e.message)); w.onmessage = ({ data }) => {
      if (data.erro) return falha(new Error(data.erro)); if (data.pronto) { L.livre = true; L.com = data.com; return ok(L); }
      L.livre = true; L.aoLer?.(data);
    };
    w.postMessage({ inicia: { lib: LIB, modelo, tipo, extra } });
  });
}
async function detectores() {
  if (det) return det;
  try { const [pose, maos] = await Promise.all([leitor('PoseLandmarker', POSE, { numPoses: 1, runningMode: 'IMAGE', minPoseDetectionConfidence: 0.3, minPosePresenceConfidence: 0.3 }), leitor('HandLandmarker', MAOS, { numHands: 2, minHandDetectionConfidence: 0.3, minHandPresenceConfidence: 0.3, minTrackingConfidence: 0.3 })]); return det = { pose, maos }; }
  catch (e) { console.error(e); throw new Error('Não consegui carregar o detector de movimentos. Confira a internet e tente de novo.'); }
}
$('camera').onclick = async () => {
  if (modo === 'camera') return para(); para(); const id = vez; $('camera').disabled = true; carregando = true;
  try {
    estado('Ligando a câmera…'); await som(); let f;
    try { f = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'A câmera está bloqueada. Permita o uso no ícone ao lado do endereço.' : e.name === 'NotFoundError' ? 'Nenhuma câmera encontrada. Você pode ' + DEDO.toLowerCase() + '.' : 'Não consegui abrir a câmera. Veja se outro programa está usando.'); }
    if (id !== vez) { f.getTracks().forEach(t => t.stop()); return; }
    fluxo = f; f.getVideoTracks()[0].onended = () => { if (id === vez) { para(); estado('A câmera foi desligada. Ligue de novo.', true); } }; video.srcObject = f; await video.play(); $('vazio').hidden = true; estado('Carregando o detector de movimentos (demora mais na primeira vez)…'); await detectores();
    if (id !== vez) return; entraModo('camera', 'camera', 'Desligar câmera'); exposicao(false).then(p => { if (id === vez) botaoRapida(p); }); lacoCamera(id);
  } catch (e) { if (id === vez) { console.error(e); para(); estado(e.message || 'Algo deu errado. Tente de novo.', true); } } finally { carregando = false; $('camera').disabled = false; }
};
const cam = { p: null, vis: null, d: null, e: null, D: 16, fps: 0, ms: 0, asp: 4 / 3, ponta: null, esq: null }, M = new Maos();
function lacoCamera(id) {
  const corteE = new CorteEsquerda(), fecha = new Fechamento(5);
  let segurava = false; const tempos = [], inicio = agora(); let foraDe = null, tv = -1, tUlt = -1, tCorpo = -1, tPose = -1, espera = null; // o corpo é lido três vezes por segundo, ou mais quando a mão some: sobra máquina para a mão
  Object.assign(cam, { p: null, vis: null, d: null, e: null, fps: 0, ponta: null, esq: null }); M.zera(); det.pose.livre = det.maos.livre = true;
  const visto = p => k => p[k].visibility > 0.05 && p[k].x > -0.15 && p[k].x < 1.15 && p[k].y > -0.15 && p[k].y < 1.25;
  // corpo: escala, e qual mão é qual. Muda devagar, basta ler de vez em quando
  det.pose.aoLer = ({ t, pontos, ms }) => {
    if (id !== vez) return; const p = pontos[0] || null, asp = cam.asp; cam.p = p; cam.D = $('canhoto').checked ? 15 : 16; if (p) cam.ve = visto(p);
    anota('corpo', t, p ? p[cam.D].visibility : -1, ms);
    M.corpo(t, p && p.map(q => ({ x: q.x * asp, y: q.y, visibility: q.visibility })), k => cam.ve(k));
    if (E && p) { const g = giro(p.map(q => ({ x: q.x * asp, y: q.y }))); E.olha(t, g, R.pos); anota('cabeca', t, g, E.centro()); }
    const fora = p && !R.soando && (p[cam.D].x < 0.02 || p[cam.D].x > 0.98); foraDe = fora ? foraDe ?? t : null;
    aviso = !p ? 'Não estou vendo você. Fique de frente para a câmera.' : foraDe !== null && t - foraDe > 0.4 ? 'Sua mão sai da imagem. Afaste-se' + (CEL && cam.asp < 1 ? ' ou deite o celular.' : '.') : R.estado === 'esperando' && !cam.d ? 'Erga a mão que bate, dentro da imagem.' : agora() - inicio > 4 && cam.fps < 10 && R.estado === 'esperando' ? `A câmera está lenta (${Math.round(cam.fps)} quadros por segundo). Acenda mais luz e feche outros programas.` : '';
    if (espera && espera.t <= t) { const e = espera; espera = null; leMao(e); }
  };
  // mão: é ela que rege. Lida em todos os quadros
  // se a mão borrou e o corpo do mesmo quadro ainda está sendo lido, espera por ele: o pulso do corpo cobre a falha
  det.maos.aoLer = d => { if (id !== vez) return larga(); if (guardada) { const g = guardada; guardada = null; manda(g.f, g.t); } if (espera) { const e = espera; espera = null; leMao(e); } if (d.pontos.length < 2 && !det.pose.livre && tPose === d.t) espera = d; else leMao(d); };
  const leMao = ({ t, pontos, ms }) => {
    if (t <= tUlt) return; tUlt = t; const asp = cam.asp, D = cam.D;
    tempos.push(agora()); while (tempos[0] < agora() - 2) tempos.shift(); cam.fps = tempos.length / Math.min(2, Math.max(0.3, agora() - inicio)); cam.ms += (ms - cam.ms) * 0.1;
    const m = M.maos(t, pontos.map(h => h.map(q => ({ x: q.x * asp, y: q.y })))), d = m[D], e = m[31 - D];
    cam.d = d?.p || null; cam.e = e?.p || null; cam.dedo = !!d?.pontos; if (E && e) E.aponta(t, e.p, R.pos, D === 16 ? 1 : -1, cam.d); entra(t, cam.d, cam.e);
    const naImagem = q => [(q[0] * M.o[2] + M.o[0]) / asp, q[1] * M.o[2] + M.o[1]]; cam.ponta = d && M.o ? naImagem(d.p) : null; cam.esq = e && M.o ? naImagem(e.p) : null;
    cam.punho = {}; for (const [k, m] of [[D, d], [31 - D, e]]) if (m?.pontos && M.o) cam.punho[k] = naImagem([m.p[2], m.p[3]]); // pulsos na velocidade da mão: a figura não anda aos trancos
    const solto = R.segura(t); fecha.leituras = solto ? 2 : cam.fps < 24 ? 3 : 5; if (solto !== segurava) { segurava = solto; corteE.h.length = 0; }
    const fechou = e?.pontos && e.p[1] < 1.15 && fecha.ve(t, punhoFechado(e.pontos)), golpe = corteE.ve(t, e?.pulso, d?.pulso, solto);
    if (R.soando && !R.contando && (fechou || golpe)) { anota('corte', golpe ? 'gesto' : 'mao fechada', solto); R.corta(agora()); corteE.zera(); }
  };
  // imagem que chega com a leitura ocupada fica guardada (só a mais nova) e segue assim que a leitura termina: menos quadros perdidos
  let guardada = null; const larga = () => { guardada?.f.close(); guardada = null; };
  const manda = (f, t) => { // f: quadro da câmera; quem o recebe também o fecha
    const t0 = agora(), falta = !cam.d || !cam.dedo, corpo = det.pose.livre && t0 - tCorpo > (E && R.soando ? 0.1 : cam.fps < 24 ? CEL && cam.ms > 55 ? 0.12 : 0 : !cam.p || falta ? 0.06 : 0.33), mao = det.maos.livre;
    if (corpo) { tCorpo = t0; tPose = t; det.pose.livre = false; if (mao && !f.clone) det.pose.w.postMessage({ img: f, t }); else { const g = mao ? f.clone() : f; det.pose.w.postMessage({ img: g, t }, [g]); } } // o Firefox manda ImageBitmap, que o postMessage copia sozinho
    if (mao) { det.maos.livre = false; det.maos.w.postMessage({ img: f, t }, [f]); } else { larga(); if (!corpo) guardada = { f, t }; }
  };
  // Chrome e Edge entregam os quadros direto da câmera, sem depender do redesenho da tela
  if (window.MediaStreamTrackProcessor) {
    const leitura = new MediaStreamTrackProcessor({ track: fluxo.getVideoTracks()[0], maxBufferSize: 1 }).readable.getReader();
    (async () => {
      for (;;) { const { value: f, done } = await leitura.read(); if (done) return; if (id !== vez) { f.close(); leitura.cancel(); return; } cam.asp = f.displayWidth / f.displayHeight; manda(f, agora()); }
    })().catch(e => { console.error(e); if (id === vez) { para(); estado('A câmera parou de enviar imagem. Ligue de novo.', true); } });
    return;
  }
  const pede = () => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(quadro) : requestAnimationFrame(quadro);
  const quadro = async () => {
    if (id !== vez) return; pede(); if (video.currentTime === tv || video.readyState < 2) return; tv = video.currentTime; cam.asp = video.videoWidth / video.videoHeight; const t = agora();
    const f = await createImageBitmap(video); if (id !== vez) return f.close(); manda(f, t); // mesmo caminho do Chrome: o corpo cobre a mão que some com a batuta
  };
  pede();
}
// Desenho a cada quadro da tela, com os pontos deslizando até a última leitura
function desenhaCamera() {
  const g = tela(), c = $('tela'), { p, ve, D, asp } = cam, w = Math.min(c.width, c.height * asp), h = w / asp, X = (c.width - w) / 2, Y = (c.height - h) / 2;
  if (!p) { cam.vis = null; return; } if (window.__fig) window.__fig.push([agora(), cam.vis?.[D][1], cam.ponta?.[1]]); // __fig: só nos testes
  cam.vis ??= p.map(q => [q.x, q.y]);
  // o corpo é lido poucas vezes por segundo; o pulso vem da leitura da mão, e o cotovelo acompanha metade do caminho dele
  const agr = agora(), k1 = 1 - Math.exp(-Math.min(0.1, agr - (cam.tVis || agr)) / 0.03); cam.tVis = agr;
  for (const k of [11, 12, 13, 14, 15, 16]) { const w = k > 14 ? k : k > 12 ? k + 2 : 0, u = w && cam.punho?.[w], dx = u ? u[0] - p[w].x : 0, dy = u ? u[1] - p[w].y : 0, f = k > 14 ? 1 : 0.5, v = cam.vis[k]; v[0] += (p[k].x + f * dx - v[0]) * k1; v[1] += (p[k].y + f * dy - v[1]) * k1; }
  const px = k => [X + w - cam.vis[k][0] * w, Y + cam.vis[k][1] * h];
  g.lineCap = 'round'; g.lineWidth = 4; g.strokeStyle = '#6fb1ff'; g.beginPath();
  for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16]]) if (ve(a) && ve(b)) { g.moveTo(...px(a)); g.lineTo(...px(b)); } g.stroke();
  if (cam.ponta) { const q = cam.ponta; if (q) rastro.push({ t: agora(), x: X + w - q[0] * w, y: Y + q[1] * h }); }
  if (cam.esq && R.esquerda !== null) { g.fillStyle = '#6fb1ff'; g.beginPath(); g.arc(X + w - cam.esq[0] * w, Y + cam.esq[1] * h, 9 + 16 * R.esquerda, 0, 7); g.fill(); }
  desenhaRastro(g);
}

// ---------- botões ----------
$('ouvir').onclick = async () => { if (modo === 'ouvir') return para(); para(); await som(); entraModo('ouvir', 'ouvir', 'Parar'); orq.dinamica(0.55); R.din = 0.55; R.pos = BR; tAuto = agora(); fimAuto = Infinity; };
$('recomeco').onclick = () => { zera(); if (modo === 'ouvir') { R.pos = BR; R.din = 0.55; tAuto = agora(); fimAuto = Infinity; } };
$('sens').oninput = e => { R.sensibilidade = +e.target.value; };
addEventListener('keydown', e => { if (e.code === 'Space' && modo && modo !== 'ouvir') { e.preventDefault(); R.corta(agora()); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && modo) para(); });
window.__R = R; window.__A = A; botaoEnsina(); window.__orq = () => orq;
// ---------- entradas por naipe ----------
// do pódio, da esquerda para a direita. No espelho da tela os lados são os mesmos do regente
const POSTOS = [['v1', 'Violinos I', 'à sua esquerda'], ['v2', 'Violinos II', 'à esquerda do centro'], ['va', 'Violas', 'à direita do centro'], ['vc', 'Cellos e baixos', 'à sua direita']];
$('naipes').replaceChildren(...POSTOS.map(([id, nome], i) => { const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.append(nome, s); b.onpointerdown = () => chama(i); b.onclick = e => { if (!e.detail) chama(i); }; return b; }));
function chama(i) { if (E && modo && modo !== 'ouvir') E.chama(POSTOS[i][0], agora(), R.pos); }
function mostraNaipes() {
  if (!E || $('naipes').hidden) return; const v = E.proxima(R.pos - 0.5), falta = v ? Math.ceil(v.t - R.pos - 1e-6) : 99;
  POSTOS.forEach(([id], i) => { const s = E.lista.find(x => x.id === id), b = $('naipes').children[i], vem = R.soando && s === v && !s.dentro && !s.livre && falta <= 4 && falta > 0, c = modo === 'ouvir' ? (R.pos >= s.t ? 'toca' : '') : s.dentro ? 'toca' : s.nota === 'faltou' ? 'faltou' : vem ? 'vem' : '', x = s.dentro ? (s.nota === 'tarde' ? 'entrou atrasado' : 'tocando') : s.nota === 'faltou' ? 'esperando você' : vem ? `em ${falta}` : `compasso ${(s.t - BR) / 4 + 1}`; if (b.className !== c) b.className = c; if (b.lastChild.textContent !== x) b.lastChild.textContent = x; });
}
function fraseNaipe() {
  if (!E || ens || R.estado !== 'tocando' && R.estado !== 'fermata') return ''; const t = agora(), u = E.lista.filter(s => s.quando !== null && t - s.quando < 3).at(-1), onde = s => POSTOS.find(p => p[0] === s.id)[2];
  const v = E.proxima(R.pos - 0.2); if (u) { if (u.nota === 'certa') return `${u.nome}: entrada na hora.`; if (u.nota === 'tarde') return `${u.nome}: entrada atrasada. Olhe antes do 1.`; return u.outro ? `${u.nome} não entraram: você olhou para ${u.outro.nome}.` : `${u.nome} não entraram: olhe para o naipe, ${onde(u)}, antes do 1.`; }
  return v && !v.livre && !v.dentro && v.t - R.pos <= 4 ? `${v.nome} no próximo 1: olhe agora, ${onde(v)}.` : '';
}
function escolhePeca(q) {
  para(); const e = q === 'entradas'; PARTES = desloca(e ? COM_ENTRADAS.partes : PECA); E = e ? new Entradas(COM_ENTRADAS.entradas.map(s => ({ ...s, t: s.t + BR }))) : null; R.peca(comeca(PARTES)); $('naipes').hidden = !e; $('titulo').textContent = e ? COM_ENTRADAS.titulo : TITULO;
  cursor = desenhaPeca(e ? COM_ENTRADAS.tema : PECA[0].notas, e ? COM_ENTRADAS.entradas : []); zera(); mostraNaipes(); window.__E = E;
}
$('peca').onchange = () => escolhePeca($('peca').value); if ($('peca').value === 'entradas') escolhePeca('entradas'); // o navegador pode lembrar a escolha ao recarregar
addEventListener('keydown', e => { const i = '1234'.indexOf(e.key); if (E && modo && i >= 0 && !e.repeat) chama(i); });
// instalável, e abre sem internet depois do primeiro uso. No computador os arquivos vêm do INICIAR, sempre os mais novos
if (!LOCAL && 'serviceWorker' in navigator) { if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!modo && !carregando) location.reload(); }, { once: true }); navigator.serviceWorker.register('sw.js').catch(e => console.warn(e)); }
