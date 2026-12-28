// Roda fora da página (Web Worker): o detector nunca segura a tela nem a música.
let lm = null, rel = 0, imagem = false; // IMAGE: sem a suavização do modo vídeo, que atrasa o pulso uns 70 ms
const le = x => imagem ? lm.detect(x) : lm.detectForVideo(x, rel);
onmessage = async ({ data }) => {
  if (data.inicia) {
    const { lib, modelo, tipo, extra } = data.inicia;
    try {
      const m = await import(lib + '/vision_bundle.mjs'), fs = await m.FilesetResolver.forVisionTasks(lib + '/wasm');
      const cria = d => m[tipo].createFromOptions(fs, { baseOptions: { modelAssetPath: modelo, delegate: d }, runningMode: 'VIDEO', ...extra });
      let com = 'GPU'; try { lm = await cria('GPU'); } catch { com = 'CPU'; lm = await cria('CPU'); }
      const c = new OffscreenCanvas(256, 256); c.getContext('2d').fillRect(0, 0, 256, 256); imagem = extra?.runningMode === 'IMAGE'; rel++; le(c); // aquece: o primeiro quadro é o mais lento
      postMessage({ pronto: true, com });
    } catch (e) { postMessage({ erro: String(e?.message || e) }); }
    return;
  }
  const { img, t } = data, a = performance.now(); let pontos = [];
  try { rel = Math.max(rel + 1, Math.round(t * 1000)); pontos = le(img).landmarks; } catch (e) { console.error(e); } finally { img.close(); }
  postMessage({ t, pontos, ms: performance.now() - a });
};
