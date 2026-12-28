// Registro para diagnóstico: só números (posição das mãos, tempos, atrasos). Nenhuma imagem. Fica na pasta "registros".
const sessao = new Date().toISOString().replace(/\D/g, '').slice(0, 14); let fila = [], total = 0;
const n = x => typeof x === 'number' ? Math.round(x * 1000) / 1000 : Array.isArray(x) ? x.map(n) : x;
export function anota(tipo, ...v) { if (total++ < 200000) fila.push(JSON.stringify([tipo, n(performance.now() / 1000), ...v.map(n)])); }
// aberto pelo INICIAR (computador) ou publicado na internet (celular)? Só o primeiro tem servidor para guardar o ensaio
export const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname) && !new URLSearchParams(location.search).has('fora');
export const gravador = { ok: null };
// no celular o registro fica na memória até o regente mandar ou fechar a página
export async function envia() { const f = new File([fila.join('\n') + '\n'], `ensaio-${sessao}.txt`, { type: 'text/plain' }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Ensaio' }); return; } catch (e) { if (e.name === 'AbortError') return; } } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
async function manda() { if (!LOCAL || !fila.length) return; const corpo = fila.join('\n') + '\n'; fila = []; try { const r = await fetch('registro', { method: 'POST', headers: { 'Content-Type': 'application/x-registro', 'X-Sessao': sessao }, body: corpo }); gravador.ok = r.ok; } catch { gravador.ok = false; /* o app funciona sem o registro */ } }
// versão nova dos arquivos: a página parada se atualiza sozinha, para nunca reger com uma versão velha
let versao = null; export async function confereVersao(livre) { if (!LOCAL) return; try { const r = await fetch('versao'); if (!r.ok) { document.body.innerHTML = '<p style="font-size:1.4rem;max-width:36rem;margin:4rem auto;padding:0 1rem">Esta é uma janela antiga do app. Feche esta aba e a janela preta "Orquestra na Camera" e abra o INICIAR.bat de novo.</p>'; return; } const v = await r.text(); if (versao && v !== versao && livre()) location.reload(); versao ??= v; } catch { gravador.ok = false; } }
setInterval(manda, 4000); addEventListener('pagehide', manda);
// travadas da página: tela, relógio da música e tarefas longas
let q = 0; const f = t => { if (q && t - q > 50 && !document.hidden) anota('tela', t - q); q = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
try { new PerformanceObserver(l => l.getEntries().forEach(e => anota('longa', e.duration))).observe({ entryTypes: ['longtask'] }); } catch { /* navegador sem suporte */ }
