// 🎵 Trilhas do Reel: busca no Openverse (acervo aberto do WordPress, API oficial e sem chave)
// só músicas em DOMÍNIO PÚBLICO (CC0 ou "public domain mark"): uso comercial liberado e sem crédito.
// Mesmo esquema do robô Sabia Não? (robo/trilhas.js de lá), com uma correção [motor] de 22/11/2026:
// no Openverse, a categoria "music" só tem faixas do Jamendo, todas com licença restrita (BY-NC…).
// O domínio público vem do Freesound SEM categoria — então a busca é sem "category" e o filtro exige
// cara de música no título/etiquetas (senão vinha gravação de rua, fogos, ruído).
// Biblioteca: assets/trilhas/ (até 25 faixas, cortadas em 90 s) + catalogo.json com licença e fonte.
// Workflow "Jararaca Trilhas" (semanal) acrescenta 3 por vez. A produção sorteia uma por Reel.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const PASTA = path.join(RAIZ, 'assets', 'trilhas');
const CATALOGO = path.join(PASTA, 'catalogo.json');
const LICENCAS = ['cc0', 'pdm'];
const MAXIMO = 25;
const POR_RODADA = 3;
// clima do Jararaca: tensão, batida, documentário (nada de fofo nem de terror)
const BUSCAS = ['tension music', 'suspense music', 'dramatic music', 'cinematic music', 'hip hop beat', 'trap beat',
  'electronic beat', 'documentary music', 'music loop', 'background music', 'serious piano music', 'news theme'];
const MUSICA = /\b(music|musica|beat|beats|loop|theme|melody|track|instrumental|piano|strings|orchestra|orchestral|soundtrack|hip.?hop|trap|electronic|synth|drum|bass|groove|score)\b/i;
const EVITAR = /\b(vocal|vocals|voice|lyrics|singing|sing|rap verse|scream|horror|scary|creepy|zombie|funeral|field.?recording|street|crowd|fireworks|ambience|ambiance|drone|drones|noise|rumble|sfx|effect|8.?bit|chiptune|cute|happy|kids|christmas|ukulele)\b/i;
const log = (...a) => console.log(new Date().toISOString(), ...a);

const lerCatalogo = () => { try { return JSON.parse(fs.readFileSync(CATALOGO, 'utf8')) || []; } catch (e) { return []; } };

// escolhe, entre os resultados da API, os que servem (puro, testável)
function filtrarResultados(resultados, jaTem = new Set()) {
  return (resultados || []).filter(r => {
    if (!r || !r.id || !r.url || jaTem.has(r.id) || r.mature) return false;
    if (!LICENCAS.includes(String(r.license || '').toLowerCase())) return false;
    const d = Number(r.duration);
    if (!(d >= 25000 && d <= 300000)) return false;                       // 25 s a 5 min (corto em 90 s)
    const texto = String(r.title || '') + ' ' + (r.tags || []).map(t => t && t.name).join(' ');
    return MUSICA.test(texto) && !EVITAR.test(texto);
  });
}

// sorteia a trilha do Reel, sem repetir as últimas usadas (puro, testável)
function sortearTrilha(catalogo, ultimas = [], aleatorio = Math.random, pasta = PASTA) {
  const disponiveis = (catalogo || []).filter(t => t && t.arquivo && fs.existsSync(path.join(pasta, t.arquivo)));
  if (!disponiveis.length) return null;
  const evitar = new Set(ultimas.slice(-Math.min(3, disponiveis.length - 1)));
  const opcoes = disponiveis.filter(t => !evitar.has(t.arquivo));
  const lista = opcoes.length ? opcoes : disponiveis;
  return lista[Math.floor(aleatorio() * lista.length)];
}

// últimas trilhas usadas, pelas pautas (cada Reel grava a sua em arte.trilha)
function ultimasUsadas() {
  const dir = path.join(RAIZ, 'pautas');
  let lista = [];
  try {
    lista = fs.readdirSync(dir).filter(n => /^J\d{6}-\d+\.json$/.test(n)).map(n => {
      try { const p = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); return p.arte && p.arte.trilha ? { quando: p.arte.gerada || '', arquivo: p.arte.trilha.arquivo } : null; }
      catch (e) { return null; }
    }).filter(Boolean);
  } catch (e) { return []; }
  return lista.sort((a, b) => String(a.quando).localeCompare(String(b.quando))).map(x => x.arquivo);
}

// trilha para o Reel: { caminho, info } ou null (biblioteca vazia)
function acharTrilha() {
  const t = sortearTrilha(lerCatalogo(), ultimasUsadas());
  return t ? { caminho: path.join(PASTA, t.arquivo), info: { arquivo: t.arquivo, titulo: t.titulo, autor: t.autor, licenca: t.licenca, fonte: t.fonte } } : null;
}

async function buscar(termo, pagina) {
  const url = 'https://api.openverse.org/v1/audio/?' + new URLSearchParams({
    q: termo, license: LICENCAS.join(','), mature: 'false', page_size: '20', page: String(pagina) });   // anônimo: até 20 por página
  const r = await fetch(url, { headers: { 'user-agent': 'robo-jararaca (trilhas de video)' }, signal: AbortSignal.timeout(60000) });
  const corpo = await r.text();
  if (!r.ok) throw new Error('Openverse: HTTP ' + r.status + ' ' + corpo.slice(0, 150));
  // sem chave, o Openverse limita a frequência e às vezes devolve uma página HTML em vez do JSON
  try { return JSON.parse(corpo).results || []; } catch (e) { throw new Error('Openverse respondeu fora do formato (limite de pedidos?)'); }
}

// baixa, corta em 90 s, converte para MP3 estéreo e confere se tem som de verdade
async function baixar(item, destino) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-'));
  try {
    const r = await fetch(item.url, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error('download HTTP ' + r.status);
    const bruto = path.join(tmp, 'bruto');
    fs.writeFileSync(bruto, Buffer.from(await r.arrayBuffer()));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', bruto, '-t', '90', '-vn', '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', destino]);
    const med = spawnSync('ffmpeg', ['-i', destino, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '';
    const media = Number((med.match(/mean_volume:\s*(-?[\d.]+)/) || [])[1]);
    if (!Number.isFinite(media) || media < -40) throw new Error('quase sem som (' + media + ' dB)');
  } catch (e) {
    if (fs.existsSync(destino)) fs.unlinkSync(destino);
    throw e;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

async function telegram(texto) {
  const t = String(process.env.TELEGRAM_TOKEN || '').trim(), chat = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!t || !chat) return log('(sem Telegram) ' + texto);
  await fetch('https://api.telegram.org/bot' + t + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: texto, link_preview_options: { is_disabled: true } }) }).catch(e => log('Telegram falhou: ' + e.message));
}

async function principal() {
  fs.mkdirSync(PASTA, { recursive: true });
  const catalogo = lerCatalogo();
  const jaTem = new Set(catalogo.map(t => t.id));
  const novas = [];
  const termos = BUSCAS.slice().sort(() => Math.random() - 0.5);
  for (const termo of termos) {
    if (novas.length >= POR_RODADA) break;
    let lista = [];
    await new Promise(x => setTimeout(x, 4000));   // sem chave: um pedido a cada poucos segundos
    try { lista = filtrarResultados(await buscar(termo, 1 + Math.floor(Math.random() * 3)), jaTem); }
    catch (e) { log('busca "' + termo + '" falhou: ' + e.message); continue; }
    for (const item of lista) {
      if (novas.length >= POR_RODADA) break;
      const arquivo = 'ov-' + String(item.id).slice(0, 8) + '.mp3';
      try {
        await baixar(item, path.join(PASTA, arquivo));
        const reg = { arquivo, id: item.id, titulo: item.title || '', autor: item.creator || '', licenca: item.license,
          licenca_url: item.license_url || '', fonte: item.foreign_landing_url || '', acervo: item.source || item.provider || '',
          busca: termo, adicionada_em: new Date().toISOString() };
        catalogo.push(reg); jaTem.add(item.id); novas.push(reg);
        log('nova trilha: ' + reg.titulo + ' (' + reg.licenca + ', ' + reg.acervo + ')');
      } catch (e) { log('pulei "' + (item.title || item.id) + '": ' + e.message); }
    }
  }
  while (catalogo.length > MAXIMO) {
    const velha = catalogo.shift();
    try { fs.unlinkSync(path.join(PASTA, velha.arquivo)); } catch (e) { /* já não existia */ }
  }
  fs.writeFileSync(CATALOGO, JSON.stringify(catalogo, null, 2) + '\n');
  await telegram('🎵 Trilhas do Jararaca: ' + novas.length + ' nova(s) (domínio público, sem crédito)' +
    (novas.length ? ':\n' + novas.map(t => '• ' + t.titulo + ' — ' + (t.autor || '?') + ' (' + String(t.licenca).toUpperCase() + ')').join('\n') : '.') +
    '\nBiblioteca: ' + catalogo.length + ' faixa(s). O robô sorteia uma por Reel.');
  if (!novas.length && !catalogo.length) throw new Error('nenhuma trilha encontrada e a biblioteca está vazia');
}

if (require.main === module) principal().catch(async e => { console.error(e); await telegram('⚠️ Trilhas: ' + e.message); process.exit(1); });
module.exports = { filtrarResultados, sortearTrilha, ultimasUsadas, acharTrilha, lerCatalogo, PASTA, LICENCAS };
