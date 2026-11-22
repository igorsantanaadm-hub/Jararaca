// 🐍 Voz sintética para o Reel — v5.0
// Dois motores, escolhidos em config.yml (voz_motor):
//   · edge   → edge-tts, a voz do navegador Edge. Grátis, sem chave, vozes pt-BR muito boas.
//              É um endpoint não documentado da Microsoft: funciona bem, mas não é contrato.
//   · gemini → API oficial do Google, usa a GEMINI_API_KEY que o robô já tem.
// Os dois devolvem um arquivo de áudio e a duração em segundos.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const log = (...a) => console.log(new Date().toISOString(), ...a);
const VOZES_EDGE = { antonio: 'pt-BR-AntonioNeural', francisca: 'pt-BR-FranciscaNeural', thalita: 'pt-BR-ThalitaMultilingualNeural' };
const VOZES_GEMINI = { antonio: 'Charon', francisca: 'Aoede', thalita: 'Kore' };

// duração do áudio, pelo ffprobe (puro: só lê o arquivo)
function duracao(arquivo) {
  const s = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arquivo], { encoding: 'utf8' });
  const d = parseFloat(String(s).trim());
  if (!isFinite(d) || d <= 0) throw new Error('não consegui medir a duração de ' + path.basename(arquivo));
  return d;
}

// ---- motor edge-tts (linha de comando, instalada pelo workflow)
function falarEdge(texto, saida, voz, velocidade) {
  execFileSync('edge-tts', ['--voice', voz, '--rate', velocidade, '--text', texto, '--write-media', saida],
    { stdio: ['ignore', 'ignore', 'pipe'], timeout: 120000 });
}

// ---- motor Gemini (oficial). Devolve PCM 16 bits 24kHz, que vira WAV aqui.
async function falarGemini(texto, saida, voz) {
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) throw new Error('falta a GEMINI_API_KEY para a voz');
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': chave }, signal: AbortSignal.timeout(120000),
    body: JSON.stringify({
      contents: [{ parts: [{ text: 'Narre em português do Brasil, tom firme e irônico, ritmo de locução de notícia curta: ' + texto }] }],
      generationConfig: { responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } } }
    })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Gemini TTS: ' + ((j.error && j.error.message) || 'HTTP ' + r.status));
  const dados = (((j.candidates || [])[0] || {}).content || {}).parts || [];
  const audio = dados.map(p => p.inlineData).filter(Boolean)[0];
  if (!audio || !audio.data) throw new Error('Gemini TTS não devolveu áudio');
  fs.writeFileSync(saida, comCabecalhoWav(Buffer.from(audio.data, 'base64'), 24000));
}

// PCM cru não toca em lugar nenhum: ganha cabeçalho WAV (mono, 16 bits)
function comCabecalhoWav(pcm, taxa) {
  const cab = Buffer.alloc(44);
  cab.write('RIFF', 0); cab.writeUInt32LE(36 + pcm.length, 4); cab.write('WAVE', 8);
  cab.write('fmt ', 12); cab.writeUInt32LE(16, 16); cab.writeUInt16LE(1, 20); cab.writeUInt16LE(1, 22);
  cab.writeUInt32LE(taxa, 24); cab.writeUInt32LE(taxa * 2, 28); cab.writeUInt16LE(2, 32); cab.writeUInt16LE(16, 34);
  cab.write('data', 36); cab.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([cab, pcm]);
}

// narra um trecho e devolve { arquivo, segundos }
async function narrar(texto, saidaSemExtensao, opcoes) {
  const o = opcoes || {};
  const motor = o.motor || 'edge';
  const apelido = o.voz || 'antonio';
  if (motor === 'gemini') {
    const saida = saidaSemExtensao + '.wav';
    await falarGemini(texto, saida, VOZES_GEMINI[apelido] || apelido);
    return { arquivo: saida, segundos: duracao(saida) };
  }
  const saida = saidaSemExtensao + '.mp3';
  falarEdge(texto, saida, VOZES_EDGE[apelido] || apelido, o.velocidade || '+8%');
  return { arquivo: saida, segundos: duracao(saida) };
}

// ---- motor Kokoro (modelo aberto rodando no próprio servidor, sem chave e sem internet
// depois de baixar o modelo). É o mesmo motor do robô Sabia Não?, com voz masculina aqui
// para os dois canais não soarem como o mesmo produto.
const PASTA_MODELO = () => process.env.KOKORO_DIR || path.join(__dirname, '..', '.kokoro');
const ARQUIVOS_KOKORO = {
  modelo: { nome: 'kokoro-v1.0.int8.onnx', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx' },
  vozes: { nome: 'voices-v1.0.bin', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin' }
};
const VOZES_KOKORO = { alex: 'pm_alex', santa: 'pm_santa', dora: 'pf_dora' };

async function baixarModelo() {
  const dir = PASTA_MODELO();
  fs.mkdirSync(dir, { recursive: true });
  const caminhos = {};
  for (const [chave, a] of Object.entries(ARQUIVOS_KOKORO)) {
    const destino = path.join(dir, a.nome);
    caminhos[chave] = destino;
    if (fs.existsSync(destino) && fs.statSync(destino).size > 1024) continue;
    log('baixando ' + a.nome + ' (só na primeira vez; depois fica em cache)');
    const r = await fetch(a.url, { signal: AbortSignal.timeout(600000), redirect: 'follow' });
    if (!r.ok) throw new Error('não consegui baixar ' + a.nome + ' (HTTP ' + r.status + ')');
    fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
  }
  return caminhos;
}

// narra TODOS os trechos numa chamada só: o modelo é carregado uma vez, não uma por fala
async function narrarKokoro(textos, pasta, o) {
  const m = await baixarModelo();
  const trechos = textos.map((texto, i) => ({ texto, destino: path.join(pasta, 'voz-' + String(i + 1).padStart(2, '0') + '.wav') }));
  const pedido = path.join(pasta, 'pedido-voz.json');
  fs.writeFileSync(pedido, JSON.stringify({ modelo: m.modelo, vozes: m.vozes,
    voz: VOZES_KOKORO[o.voz] || o.voz || 'pm_alex', velocidade: o.velocidade || 1.05, trechos }));
  const saida = execFileSync('python3', [path.join(__dirname, '..', 'ferramentas', 'voz.py'), pedido],
    { encoding: 'utf8', timeout: 900000, maxBuffer: 1 << 24 });
  const linhas = JSON.parse(String(saida).trim().split('\n').pop());
  return linhas.map(l => ({ arquivo: l.destino, segundos: l.duracao, frases: l.frases || null }));
}

// motores sem marcação de frase (edge, gemini): estima pelo tamanho de cada frase
function estimarFrases(texto, segundos) {
  const partes = String(texto || '').split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
  const total = partes.reduce((s, x) => s + x.length, 0) || 1;
  let ini = 0;
  return partes.map(x => { const d = segundos * x.length / total; const f = { texto: x, ini: +ini.toFixed(3), fim: +(ini + d).toFixed(3) }; ini += d; return f; });
}

// narra uma lista de falas, no motor escolhido
async function narrarVarios(textos, pasta, opcoes) {
  const o = opcoes || {};
  const motor = o.motor || 'kokoro';
  fs.mkdirSync(pasta, { recursive: true });
  if (motor === 'kokoro') return narrarKokoro(textos, pasta, o);
  const saidas = [];
  for (let i = 0; i < textos.length; i++) {
    const v = await narrar(textos[i], path.join(pasta, 'voz-' + String(i + 1).padStart(2, '0')), o);
    saidas.push(Object.assign(v, { frases: estimarFrases(textos[i], v.segundos) }));
  }
  return saidas;
}

module.exports = { narrar, narrarVarios, estimarFrases, duracao, comCabecalhoWav, baixarModelo, VOZES_EDGE, VOZES_GEMINI, VOZES_KOKORO };
