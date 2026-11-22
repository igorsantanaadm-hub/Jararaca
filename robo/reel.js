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

// voz padrão de cada motor: "antonio" não existe no Kokoro (e "alex" não existe no edge/gemini)
const vozPadrao = (motor, cfg) => (motor === 'kokoro' ? (cfg && cfg.voz_nome) || 'alex' : 'antonio');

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
    execFileSync('bash', ['-c', 'sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg'], { stdio: 'inherit', timeout: 300000 });
  }
  const pacotes = motor === 'kokoro' ? ['kokoro-onnx', 'soundfile'] : motor === 'edge' ? ['edge-tts'] : [];
  const teste = motor === 'kokoro' ? 'import kokoro_onnx, soundfile' : motor === 'edge' ? 'import edge_tts' : '';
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
async function gerarReel(pauta, raiz, opcoesVoz) {
  const arte = require('./arte');
  const { narrarVarios } = require('./voz');
  prepararFerramentas((opcoesVoz && opcoesVoz.motor) || 'kokoro');
  // estilo "dinamico" (v8.0): cortes por frase, fundo em vídeo, legenda, contagem e trilha — robo/reel2.js
  if (opcoesVoz && opcoesVoz.estilo === 'dinamico') return require('./reel2').gerarReelDinamico(pauta, raiz, opcoesVoz);
  const dir = path.join(raiz, 'pautas', pauta.id + '-reel');
  fs.mkdirSync(dir, { recursive: true });

  let foto = null;
  if (!pauta.sem_foto) {
    try {
      const { escolherTermoFoto, buscarFoto } = require('./foto');
      foto = await buscarFoto(escolherTermoFoto(pauta));
    } catch (e) { log('reel sem foto de fundo:', e.message); }
  }

  const { paginas } = arte.montarReel(pauta, foto);
  log('reel: ' + paginas.length + ' trecho(s) — desenhando as telas');
  const imagens = await arte.renderizar(paginas, dir);

  // narra tudo de uma vez: no Kokoro, o modelo é carregado uma vez só
  const vozes = await narrarVarios(paginas.map(p => p.fala), dir, opcoesVoz);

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
  return { arquivo: saida, segundos: total, trechos: paginas.length, foto: foto ? { credito: foto.credito, url: foto.url } : null,
    imagens: imagens.map(x => path.relative(raiz, x)) };
}

module.exports = { gerarReel, trechoEmVideo, juntar, vozPadrao, prepararFerramentas };

// ---- linha de comando: node robo/reel.js <idDaPauta> [motor] — gera e manda no Telegram
if (require.main === module) {
  const RAIZ = path.join(__dirname, '..');
  const id = process.argv[2];
  const cfg = require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {};
  const motor = process.argv[3] || cfg.voz_motor || 'kokoro';
  // voz padrão de cada motor: "antonio" não existe no Kokoro (e "alex" não existe no edge/gemini)
  const voz = process.argv[4] || vozPadrao(motor, cfg);
  const estilo = process.argv[5] || cfg.reel_estilo || 'simples';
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
    if (!id) throw new Error('uso: node robo/reel.js <idDaPauta> [kokoro|edge|gemini] [alex|santa|dora|antonio|francisca|thalita]');
    if (!/^J\d{6}-\d+$/.test(id)) throw new Error('id de pauta inválido: ' + id.slice(0, 40) + ' (o formato é J261115-1)');
    const pauta = JSON.parse(fs.readFileSync(path.join(RAIZ, 'pautas', id + '.json'), 'utf8'));
    const r = await gerarReel(pauta, RAIZ, { motor, voz, estilo });
    await tg('sendVideo', { caption: id + ' · Reel de teste (' + estilo + ', ' + motor + '/' + voz + ') — ' + r.segundos.toFixed(0) + 's, '
      + r.trechos + ' trechos.\nNada foi publicado: é só a prévia.', supports_streaming: 'true' }, r.arquivo);
    log('prévia enviada');
  })().catch(async e => {
    console.error(e.message);
    await tg('sendMessage', { text: '⚠️ Reel de teste falhou: ' + String(e.message).slice(0, 300) });
    process.exit(1);
  });
}
