// 🐍 Montagem do Reel — v5.0
// Roteiro da pauta → telas 9:16 (arte.js) + voz (voz.js) → um MP4 1080×1920 pelo ffmpeg.
// Cada tela fica no ar exatamente o tempo da fala dela, com um zoom lento para o vídeo
// não parecer uma apresentação de slides parada.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const log = (...a) => console.log(new Date().toISOString(), ...a);
const L = 1080, A = 1920, FPS = 30;
const RESPIRO = 0.45;   // silêncio no fim de cada trecho, para a fala não emendar na seguinte

const ff = (args, segundos) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args),
  { stdio: ['ignore', 'ignore', 'pipe'], timeout: (segundos || 300) * 1000 });

// opções do Reel a partir do config.yml, com o motor/voz/estilo escolhidos no botão de teste por cima (puro, testável)
// voz_motor: gemini (com Kokoro de reserva) ou kokoro · a voz escolhida vale para o motor escolhido
function opcoesDoConfig(cfg, motor, voz, estilo) {
  const c = Object.assign({}, cfg || {});
  if (motor) c.voz_motor = motor;
  if (voz) { if ((c.voz_motor || 'gemini') === 'gemini') c.voz_gemini = voz; else c.voz = voz; }
  return { cfg: c, estilo: estilo || c.reel_estilo || 'simples' };
}

// FFmpeg e o Kokoro só são instalados quando há Reel para montar: rodada de clique sem vídeo não paga esse tempo.
// No GitHub Actions o sudo não pede senha; fora dele, avisa o que falta em vez de tentar instalar.
function temComando(cmd, args) {
  try { execFileSync(cmd, args, { stdio: 'ignore', timeout: 60000 }); return true; } catch (e) { return false; }
}
function prepararFerramentas(motor) {
  const noActions = !!process.env.GITHUB_ACTIONS;
  if (!temComando('ffmpeg', ['-version'])) {
    if (!noActions) throw new Error('falta o FFmpeg (instale: sudo apt-get install ffmpeg)');
    log('instalando o FFmpeg (só nas rodadas com Reel)');
    // v12.3: o apt-get update às vezes passa de 5 min (espelho lento). O binário estático do GitHub baixa em segundos;
    // o apt fica de reserva.
    const pasta = require('path').join(require('os').homedir(), 'ffmpeg-estatico');
    try {
      execFileSync('bash', ['-c', 'mkdir -p "' + pasta + '" && curl -fsSL --retry 3 --max-time 180 '
        + 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz'
        + ' | tar -xJ --strip-components=2 -C "' + pasta + '" --wildcards "*/bin/ffmpeg" "*/bin/ffprobe"'], { stdio: 'inherit', timeout: 240000 });
      process.env.PATH = pasta + require('path').delimiter + process.env.PATH;
      if (!temComando('ffmpeg', ['-version'])) throw new Error('binário estático não rodou');
      log('FFmpeg estático pronto');
    } catch (e) {
      log('FFmpeg estático falhou (' + e.message + '): indo pelo apt');
      execFileSync('bash', ['-c', 'sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg'], { stdio: 'inherit', timeout: 420000 });
    }
  }
  // 'efeitos' = numpy + soundfile para a trilha/efeitos do Reel dinâmico (ferramentas/trilha.py)
  const pacotes = motor === 'kokoro' ? ['kokoro-onnx', 'soundfile'] : motor === 'edge' ? ['edge-tts'] : motor === 'efeitos' ? ['numpy', 'soundfile'] : [];
  const teste = motor === 'kokoro' ? 'import kokoro_onnx, soundfile' : motor === 'edge' ? 'import edge_tts' : motor === 'efeitos' ? 'import numpy, soundfile' : '';
  if (teste && !temComando('python3', ['-c', teste])) {
    if (!noActions) throw new Error('falta o Python com ' + pacotes.join(' e ') + ' (pip install ' + pacotes.join(' ') + ')');
    log('instalando ' + pacotes.join(', '));
    execFileSync('python3', ['-m', 'pip', 'install', '--quiet'].concat(pacotes), { stdio: 'inherit', timeout: 300000 });
  }
}

// um trecho = imagem parada + áudio, com zoom lento (puro ffmpeg, sem dependência)
function trechoEmVideo(imagem, audio, segundos, saida, sentido) {
  const quadros = Math.max(2, Math.round((segundos + RESPIRO) * FPS));
  // zoompan trabalha quadro a quadro; de 1.0 a 1.06 ao longo do trecho, alternando a direção
  const zoom = sentido % 2 === 0
    ? "zoompan=z='1.0+0.06*on/" + quadros + "'"
    : "zoompan=z='1.06-0.06*on/" + quadros + "'";
  ff(['-loop', '1', '-framerate', String(FPS), '-i', imagem, '-i', audio,
    '-filter_complex', '[0:v]' + zoom + ":d=" + quadros + ":s=" + L + "x" + A + ":fps=" + FPS + "[v];"
      + '[1:a]apad=pad_dur=' + RESPIRO + '[a]',
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    '-t', String(segundos + RESPIRO), '-movflags', '+faststart', saida], 240);
}

// junta os trechos na ordem (concat demuxer: não recodifica, é rápido)
function juntar(partes, dir, saida) {
  const lista = path.join(dir, 'partes.txt');
  fs.writeFileSync(lista, partes.map(p => "file '" + path.resolve(p).replace(/'/g, "'\\''") + "'").join('\n') + '\n');
  // vídeo copiado; áudio nivelado em -14 LUFS, o volume dos Reels/Shorts/TikTok (a voz saía em -23, baixa demais)
  ff(['-f', 'concat', '-safe', '0', '-i', lista, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', saida], 240);
}

// gera o MP4 de uma pauta de Reel. Devolve { arquivo, segundos, trechos }
// opcoes = opcoesDoConfig(...) → { cfg, estilo }
async function gerarReel(pauta, raiz, opcoes) {
  const arte = require('./arte');
  const { narrarRoteiro } = require('./voz');
  const o = opcoes || {};
  const cfg = o.cfg || {};
  prepararFerramentas('gemini');   // FFmpeg; o Kokoro só é instalado se precisar entrar de reserva
  // estilo "dinamico" (v8.0): cortes por frase, fundo em vídeo, legenda, contagem e trilha — robo/reel2.js
  if (pauta.formato === 'youtube_longo') return require('./reel2').gerarReelDinamico(pauta, raiz, Object.assign({}, o, { horizontal: true }));
  if (o.estilo === 'dinamico') return require('./reel2').gerarReelDinamico(pauta, raiz, o);
  // estilo "hyperframes" (v11.0): animação contínua em HTML+GSAP renderizada pelo HyperFrames — robo/reel3.js
  // estilo "animado" (24/12/2026): "Quanto custa?" com bonecos 2D em cenário 3D (robo/animado.js). Mesma regra do 3D: se falhar,
  // sai o Reel de sempre, então o vídeo do dia não se perde.
  if (o.estilo === 'animado' || (o.estilo === 'hyperframes' && require('./animado').usarAnimado(pauta, cfg))) {
    try { return await require('./animado').gerarAnimado(pauta, raiz, o); }
    catch (e) {
      log('reel animado falhou (' + String(e.message).slice(0, 200) + ') — montando o Reel de sempre');
      const r = await gerarReel(pauta, raiz, { cfg: Object.assign({}, cfg, { reel_animado: 'nunca' }), estilo: 'hyperframes' });
      return Object.assign(r, { revisao: ['a animação falhou, saiu o Reel de sempre'].concat(r.revisao || []) });
    }
  }
  // estilo "3d" (v14.0): bonecos de blocos (robo/reel3d.js). Entra quando o botão pede 3d ou quando a pauta
  // pede e o config deixa (reel_3d). Se o 3D falhar, sai o Reel HyperFrames de sempre: o vídeo não se perde.
  if (o.estilo === '3d' || (o.estilo === 'hyperframes' && pauta.reel_fundo !== 'video' && require('./reel3d').usar3d(pauta, cfg))) {
    try { return await require('./reel3d').gerarReel3d(pauta, raiz, o); }
    catch (e) { log('reel 3d falhou (' + String(e.message).slice(0, 200) + ') — montando o Reel HyperFrames'); return require('./reel3').gerarReelHyperframes(pauta, raiz, o); }
  }
  if (o.estilo === 'hyperframes') return require('./reel3').gerarReelHyperframes(pauta, raiz, o);
  const dir = path.join(raiz, 'pautas', pauta.id + '-reel');
  fs.mkdirSync(dir, { recursive: true });

  let foto = null;
  if (!pauta.sem_foto) {
    try {
      foto = await require('./foto').buscarFotoDaPauta(pauta);   // v12.6: vários bancos + conferência
    } catch (e) { log('reel sem foto de fundo:', e.message); }
  }

  const { paginas } = arte.montarReel(pauta, foto);
  log('reel: ' + paginas.length + ' trecho(s) — desenhando as telas');
  const imagens = await arte.renderizar(paginas, dir);

  // narra tudo de uma vez: no Kokoro, o modelo é carregado uma vez só
  const narr = await narrarRoteiro(paginas.map(p => p.fala), dir, cfg);
  const vozes = narr.audios;

  const partes = [];
  let total = 0;
  for (let i = 0; i < paginas.length; i++) {
    const parte = path.join(dir, 'parte-' + String(i + 1).padStart(2, '0') + '.mp4');
    trechoEmVideo(imagens[i], vozes[i].arquivo, vozes[i].segundos, parte, i);
    partes.push(parte);
    total += vozes[i].segundos + RESPIRO;
    log('  trecho ' + (i + 1) + ': ' + vozes[i].segundos.toFixed(1) + 's');
  }

  const saida = path.join(dir, 'reel.mp4');
  juntar(partes, dir, saida);
  const tamanho = fs.statSync(saida).size;
  log('reel pronto: ' + (total).toFixed(1) + 's, ' + Math.round(tamanho / 1024) + ' KB');
  if (total < 3) throw new Error('o Reel saiu curto demais (' + total.toFixed(1) + 's)');
  // o Instagram recusa Reel acima de 15 min; o nosso vive em 20-60s, mas o aviso ajuda a achar erro
  if (total > 90) log('⚠️ reel longo (' + Math.round(total) + 's): o ideal é ficar abaixo de 60s');
  return { arquivo: saida, segundos: total, trechos: paginas.length, voz: narr.motor, foto: foto ? { credito: foto.credito, url: foto.url, livre: foto.livre || '' } : null,
    imagens: imagens.map(x => path.relative(raiz, x)) };
}

module.exports = { gerarReel, trechoEmVideo, juntar, opcoesDoConfig, prepararFerramentas };

// ---- linha de comando: node robo/reel.js <idDaPauta> [motor] — gera e manda no Telegram
if (require.main === module) {
  const RAIZ = path.join(__dirname, '..');
  const id = process.argv[2];
  const cfg = require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {};
  // vazio = o que está no config.yml
  const opcoes = opcoesDoConfig(cfg, process.argv[3] || '', process.argv[4] || '', process.argv[5] || '');
  const tg = async (metodo, campos, arquivo) => {
    const t = process.env.TELEGRAM_TOKEN, chat = String(process.env.TELEGRAM_CHAT_ID || '');
    if (!t) return log('(sem Telegram configurado)');
    const form = new FormData();
    form.append('chat_id', chat);
    for (const [k, v] of Object.entries(campos)) form.append(k, String(v));
    if (arquivo) form.append('video', new Blob([fs.readFileSync(arquivo)], { type: 'video/mp4' }), path.basename(arquivo));
    const r = await fetch('https://api.telegram.org/bot' + t + '/' + metodo, { method: 'POST', body: form, signal: AbortSignal.timeout(180000) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) log('Telegram ' + metodo + ' falhou:', j.description || r.status);
  };
  (async () => {
    if (!id) throw new Error('uso: node robo/reel.js <idDaPauta> [gemini|kokoro] [voz] [dinamico|simples|3d|animado]');
    if (!/^J\d{6}-\d+$/.test(id)) throw new Error('id de pauta inválido: ' + id.slice(0, 40) + ' (o formato é J261115-1)');
    const pauta = JSON.parse(fs.readFileSync(path.join(RAIZ, 'pautas', id + '.json'), 'utf8'));
    const r = await gerarReel(pauta, RAIZ, opcoes);
    await tg('sendVideo', { caption: id + ' · Reel de teste (' + opcoes.estilo + ') — ' + r.segundos.toFixed(0) + 's, ' + r.trechos + ' cortes'
      + '\n🎙️ ' + (r.voz || '?') + (r.trilha ? ' · 🎵 ' + r.trilha.titulo : '')
      + '\nNada foi publicado: é só a prévia.', supports_streaming: 'true' }, r.arquivo);
    log('prévia enviada');
  })().catch(async e => {
    console.error(e.message);
    await tg('sendMessage', { text: '⚠️ Reel de teste falhou: ' + String(e.message).slice(0, 300) });
    process.exit(1);
  });
}
