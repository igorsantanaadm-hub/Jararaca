// 🐍 Voz sintética para o Reel — v5.0
// Dois motores, escolhidos em config.yml (voz_motor):
//   · edge   → edge-tts, a voz do navegador Edge. Grátis, sem chave, vozes pt-BR muito boas.
//              É um endpoint não documentado da Microsoft: funciona bem, mas não é contrato.
//   · gemini → API oficial do Google, usa a GEMINI_API_KEY que o robô já tem.
// Os dois devolvem um arquivo de áudio e a duração em segundos.

const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const cotas = require('./cotas');   // anota o gasto da cota grátis em dados/cotas.json (a Central lê; 10/12/2026)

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
  if (r.ok && !j.error) cotas.contar('voz', 1, cotas.apelido('gemini', chave));
  if (r.status === 429 && cotas.ehCotaDiariaGoogle(JSON.stringify(j))) cotas.esgotou('voz', cotas.apelido('gemini', chave));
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
// modelo completo (fp32, ~310 MB): soa melhor que o compactado (int8) — mesma troca feita no Sabia Não? em 20/11
const ARQUIVOS_KOKORO = {
  modelo: { nome: 'kokoro-v1.0.onnx', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx' },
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
    if (fs.existsSync(destino) && fs.statSync(destino).size > 1e6) continue;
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

// ================================================================== narração por roteiro (v8.1, igual ao Sabia Não?)
// A voz ficava robótica e travada quando cada frase era gravada separada e colada com pausa: a entonação
// "recomeçava" a cada frase. Agora cada BLOCO é gravado inteiro e a fala sai corrida.
//   1. Gemini TTS (mesma GEMINI_API_KEY, sem conta nova): UM pedido por vídeo — a cota grátis de voz é pequena.
//      O áudio vem inteiro e o robô corta nos silêncios entre os blocos.
//   2. Kokoro (reserva, roda no servidor): entra sozinho se o Gemini falhar ou a cota acabar.
// Configurável no config.yml: voz_motor, voz_gemini_modelo, voz_gemini, voz_gemini_estilo, voz, velocidade_voz.
const ESTILO_PADRAO = 'Narre em português do Brasil, com voz animada e natural, como quem conta uma novidade para um amigo. '
  + 'Faça uma pausa curta entre os parágrafos.';

// para cada divisa esperada (pelo tamanho do texto), o silêncio mais perto (puro, testável — copiado do Sabia Não?)
// 29/12/2026 [motor] (E Você?, E261229-1): pegar o silêncio mais PERTO cortava na pausinha de uma vírgula, e a 1ª palavra de uma
// parte ia parar no fim da anterior. Agora a pausa comprida vale mais, e as divisas são escolhidas em conjunto, em ordem.
function escolherCortes(silencios, total, pesos) {
  const soma = pesos.reduce((a, b) => a + b, 0) || 1;
  const folga = Math.max(1.5, total * 0.12);
  let acumulado = 0;
  const esperados = pesos.slice(0, -1).map(p => { acumulado += p; return total * acumulado / soma; });
  const meio = s => (s.inicio + s.fim) / 2;
  const sil = silencios.filter(s => meio(s) > 0.3 && s.fim < total - 0.05);   // o silêncio das pontas não separa fala
  // a mais de 3 s do esperado, só se não houver nada mais perto: sem pausa na divisa certa, a regra saltava 7 s (G261229-3)
  const perto = Math.min(3, folga);
  const nota = (s, esp) => { const longe = Math.abs(meio(s) - esp); return longe > folga ? 0 : Math.min(1.5, s.fim - s.inicio) / (1 + longe / perto) * (longe > 3 ? 0.1 : 1); };
  // melhor[j] = a melhor escolha para as divisas já vistas usando só os silêncios antes do j
  let melhor = Array.from({ length: sil.length + 1 }, () => ({ pontos: 0, usa: [] }));
  for (const esp of esperados) {
    const novo = [];
    for (let j = 0; j <= sil.length; j++) {
      let op = { pontos: melhor[j].pontos, usa: melhor[j].usa.concat(null) };   // esta divisa fica sem silêncio
      if (j > 0) {
        const n = nota(sil[j - 1], esp);
        if (novo[j - 1].pontos > op.pontos) op = novo[j - 1];
        if (n > 0 && melhor[j - 1].pontos + n > op.pontos) op = { pontos: melhor[j - 1].pontos + n, usa: melhor[j - 1].usa.concat(sil[j - 1]) };
      }
      novo.push(op);
    }
    melhor = novo;
  }
  const usa = melhor[sil.length].usa;
  let anterior = 0;
  return esperados.map((esp, i) => {
    anterior = usa[i] ? Math.max(meio(usa[i]), anterior) : Math.max(esp, anterior + 0.3);
    return Number(anterior.toFixed(3));
  });
}
function lerSilencios(texto) {
  const lista = []; let inicio = null;
  for (const l of String(texto || '').split('\n')) {
    const a = l.match(/silence_start:\s*(-?[\d.]+)/); if (a) inicio = Math.max(0, Number(a[1]));
    const b = l.match(/silence_end:\s*([\d.]+)/); if (b && inicio != null) { lista.push({ inicio, fim: Number(b[1]) }); inicio = null; }
  }
  return lista;
}

async function gerarGemini(textos, cfg, pasta) {
  const chave = String(process.env.GEMINI_API_KEY || '').trim();
  if (!chave) throw new Error('falta a GEMINI_API_KEY');
  const modelo = cfg.voz_gemini_modelo || 'gemini-3.1-flash-tts-preview';
  const texto = (cfg.voz_gemini_estilo || ESTILO_PADRAO) + ' Leia exatamente o texto abaixo, sem acrescentar nem tirar palavras:\n\n' + textos.join('\n\n');
  const corpo = { contents: [{ parts: [{ text: texto }] }], generationConfig: { responseModalities: ['AUDIO'],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voz_gemini || 'Kore' } } } } };
  let j, ultimo = '';
  for (let t = 1; t <= 2 && !j; t++) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': chave }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(240000) });
    if (r.ok) { cotas.contar('voz', 1, cotas.apelido('gemini', chave)); j = await r.json(); break; }
    ultimo = 'HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200);
    // só a cota do DIA conta como esgotada (o limite por minuto passa sozinho)
    if (r.status === 429 && cotas.ehCotaDiariaGoogle(ultimo)) cotas.esgotou('voz', cotas.apelido('gemini', chave));
    if (r.status === 429) throw new Error('acabou a cota grátis de voz do Gemini de hoje');
    if (r.status === 404) throw new Error('o modelo de voz "' + modelo + '" do config.yml não existe mais');
    if (t < 2 && r.status >= 500) await new Promise(x => setTimeout(x, 20000)); else if (r.status < 500) break;
  }
  if (!j) throw new Error('Gemini (voz): ' + ultimo);
  const parte = ((((j.candidates || [])[0] || {}).content || {}).parts || []).find(p => p.inlineData && p.inlineData.data);
  if (!parte) throw new Error('Gemini (voz): resposta sem áudio');
  const taxa = Number((String(parte.inlineData.mimeType || '').match(/rate=(\d+)/) || [])[1]) || 24000;
  const pcm = path.join(pasta, 'gemini.pcm'), inteiro = path.join(pasta, 'gemini.wav');
  fs.writeFileSync(pcm, Buffer.from(parte.inlineData.data, 'base64'));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 's16le', '-ar', String(taxa), '-ac', '1', '-i', pcm, inteiro]);
  // corta nos silêncios entre os blocos
  const total = duracao(inteiro);
  const det = spawnSync('ffmpeg', ['-v', 'info', '-i', inteiro, '-af', 'silencedetect=noise=-35dB:d=0.15', '-f', 'null', '-'], { encoding: 'utf8' });
  const cortes = escolherCortes(lerSilencios(det.stderr), total, textos.map(t => t.length));
  const limites = [0].concat(cortes, [total]);
  return textos.map((t, i) => {
    const destino = path.join(pasta, 'voz-' + String(i + 1).padStart(2, '0') + '.wav');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', inteiro, '-ss', limites[i].toFixed(3), '-to', limites[i + 1].toFixed(3),
      '-c:a', 'pcm_s16le', '-ar', '24000', '-ac', '1', destino]);
    const seg = limites[i + 1] - limites[i];
    return { arquivo: destino, segundos: seg, frases: estimarFrases(t, seg) };
  });
}

async function gerarKokoroBlocos(textos, cfg, pasta) {
  require('./reel').prepararFerramentas('kokoro');   // instala o Kokoro só quando ele é preciso
  const m = await baixarModelo();
  const trechos = textos.map((texto, i) => ({ texto, destino: path.join(pasta, 'voz-' + String(i + 1).padStart(2, '0') + '.wav') }));
  const pedido = path.join(pasta, 'pedido-voz.json');
  fs.writeFileSync(pedido, JSON.stringify({ modelo: m.modelo, vozes: m.vozes, voz: cfg.voz || 'pf_dora', velocidade: cfg.velocidade_voz || 1.05, trechos }));
  const saida = execFileSync('python3', [path.join(__dirname, '..', 'ferramentas', 'voz.py'), pedido],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 900000, maxBuffer: 1 << 24 });
  return JSON.parse(String(saida).trim().split('\n').pop()).map((l, i) => ({ arquivo: l.destino, segundos: l.duracao, frases: estimarFrases(textos[i], l.duracao) }));
}

// textos = fala de cada bloco → { audios: [{ arquivo, segundos, frases }], motor: 'o que mostrar no Telegram' }
const filaDaFabrica = () => require('fabrica/robos/voz')({
  RAIZ: path.join(__dirname, '..'), log, dormir: ms => new Promise(r => setTimeout(r, ms)), segredo: n => process.env[n] || '',
  buscar: (url, o, ms) => fetch(url, Object.assign({}, o, { signal: AbortSignal.timeout(ms) })),
}, { cotas, estilo: ESTILO_PADRAO, reservas: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts'] });

// O vídeo nunca deixa de sair por causa da voz: se o Gemini falhar, o Kokoro grava, e o motivo vai junto.
async function narrarRoteiro(textos, pasta, cfg) {
  cfg = cfg || {};
  fs.mkdirSync(pasta, { recursive: true });
  if ((cfg.voz_motor || 'gemini') === 'gemini') {
    try {
      // 31/12/2026: outros modelos de voz do Gemini antes do Kokoro (peça da fábrica; cada modelo tem a cota dele)
      const blocos = textos.map(texto => ({ texto })), principal = cfg.voz_gemini_modelo || 'gemini-3.1-flash-tts-preview';
      const { audios, nota } = await filaDaFabrica().filaGemini(blocos, cfg, async k => k.voz_gemini_modelo === principal
        ? (await gerarGemini(textos, k, pasta)).map(a => Object.assign(a, { duracao: a.segundos }))
        : (await filaDaFabrica().gerarGemini(blocos, k, pasta)).map((a, i) => ({ arquivo: a.destino, segundos: a.duracao, duracao: a.duracao, frases: estimarFrases(textos[i], a.duracao) })));
      return { audios, motor: 'Gemini (' + (cfg.voz_gemini || 'Kore') + ')' + nota };
    }
    catch (e) {
      log('voz do Gemini falhou, usando o Kokoro: ' + e.message);
      return { audios: await gerarKokoroBlocos(textos, cfg, pasta), motor: 'Kokoro (reserva: ' + e.message.slice(0, 120) + ')' };
    }
  }
  return { audios: await gerarKokoroBlocos(textos, cfg, pasta), motor: 'Kokoro (' + (cfg.voz || 'pf_dora') + ')' };
}

module.exports = { narrarRoteiro, filaDaFabrica, escolherCortes, lerSilencios, ESTILO_PADRAO, narrar, narrarVarios, estimarFrases, duracao, comCabecalhoWav, baixarModelo, VOZES_EDGE, VOZES_GEMINI, VOZES_KOKORO };
