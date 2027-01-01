// 📊 Cotas grátis: o robô anota quanto usou de cada serviço em dados/cotas.json (vigia de riscos da Central, 10/12/2026).
// A Central só LÊ esse arquivo e avisa ANTES de faltar post: cota esgotada, cota perto do fim, vídeos/artes seguidos falhando.
// Formato combinado em central/docs/formatos.md → "Vigia de riscos" (não mude sem mudar lá também).
//
// Como funciona aqui no Jararaca (diferente dos outros robôs, porque o vídeo é montado no repositório público jararaca-midia):
//   1. durante a rodada, quem chama um serviço avisa aqui (contar / esgotou); no fim do programa o uso vai para
//      .cotas-rodada.json (arquivo temporário, fora do git);
//   2. o passo "Salvar cotas" do workflow roda `node robo/cotas.js --gravar`: soma a rodada em dados/cotas.json, lê nas
//      pautas se o último vídeo/arte ficou pronto ou falhou (vale também para o que o render remoto devolveu) e faz um
//      commit só desse arquivo. Se esse commit falhar, nada mais é afetado (as pautas já foram salvas no passo anterior).
// Nunca grave chave aqui: "conta" é só um apelido (nome do serviço + 6 letras tiradas da chave por um embaralhamento
// que não dá para desfazer). Chave igual em robôs diferentes = mesmo apelido = a Central mostra que a cota é dividida.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');

// As cotas que este robô usa. zera: quando o serviço devolve a cota
//   'pacifico' = meia-noite na Califórnia (5h ou 6h de Brasília) — Google/Gemini
//   'mes'      = dia 1º de cada mês (UTC) — Tavily
//   null       = o serviço não diz; aí o "usado" é contado por dia (UTC) e zera_em fica vazio
const COTAS = {
  gemini: { nome: 'Texto (Gemini)', unidade: 'pedidos', limite: null, zera: 'pacifico' },
  voz: { nome: 'Voz (Gemini TTS)', unidade: 'pedidos', limite: null, zera: 'pacifico' },
  tavily: { nome: 'Busca (Tavily)', unidade: 'créditos', limite: 1000, zera: 'mes' },
  groq: { nome: 'IA reserva (Groq)', unidade: 'pedidos', limite: 1000, zera: null },   // 1.000 por dia em cada modelo (01/01/2027)
  pixabay: { nome: 'Fotos (Pixabay)', unidade: 'pedidos', limite: null, zera: null },
};

const CONFIG = {
  arquivo: path.join(RAIZ, 'dados', 'cotas.json'),
  rodada: path.join(RAIZ, '.cotas-rodada.json'),   // uso desta rodada, até o passo "Salvar cotas"
  pautas: path.join(RAIZ, 'pautas'),
  ligado: true,                                    // os testes desligam
};
const USO = {};            // o que ESTE programa usou: { gemini: { usado, esgotada_em, conta }, ... }
let ganchoPosto = false;

const lerJson = (arq, padrao) => { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { return padrao; } };

// Apelido da conta: "gemini-3fa9c1". Mesma chave → mesmo apelido; o apelido não revela a chave.
function apelido(servico, segredo) {
  if (!segredo) return servico + '-sem-chave';
  return servico + '-' + crypto.createHash('sha256').update('vigia:' + String(segredo)).digest('hex').slice(0, 6);
}
// A resposta "429" do Google é de dois tipos: limite por minuto (passa sozinho) ou cota do DIA acabou ("PerDay"/"per_day").
const ehCotaDiariaGoogle = texto => /per_?day|per day/i.test(String(texto));
const ehCotaDiariaGroq = texto => /per day|\(RPD\)|\(TPD\)/i.test(String(texto));

function ganchoDeSaida() {
  if (ganchoPosto) return;
  ganchoPosto = true;
  process.on('exit', () => guardarRodada());   // roda até com process.exit (fs síncrono de propósito)
}
function registro(chave, conta) {
  if (!COTAS[chave]) throw new Error('cota desconhecida: ' + chave);
  const u = USO[chave] = USO[chave] || { usado: 0, esgotada_em: null, conta: null };
  if (conta) u.conta = conta;
  ganchoDeSaida();
  return u;
}
function contar(chave, qtd = 1, conta) { registro(chave, conta).usado += Number(qtd) || 0; }
function esgotou(chave, conta, agora = new Date()) { registro(chave, conta).esgotada_em = agora.toISOString(); }

// junta dois "usos" (o que já estava no temporário + o deste programa): puro
function somarUso(a, b) {
  const s = JSON.parse(JSON.stringify(a || {}));
  for (const [k, u] of Object.entries(b || {})) {
    const x = s[k] = s[k] || { usado: 0, esgotada_em: null, conta: null };
    x.usado = (Number(x.usado) || 0) + (Number(u.usado) || 0);
    if (u.esgotada_em && (!x.esgotada_em || u.esgotada_em > x.esgotada_em)) x.esgotada_em = u.esgotada_em;
    if (u.conta) x.conta = u.conta;
  }
  return s;
}
// fim do programa: guarda o uso no temporário (vários programas na mesma rodada somam)
function guardarRodada() {
  if (!CONFIG.ligado || !Object.keys(USO).length) return;
  try {
    fs.writeFileSync(CONFIG.rodada, JSON.stringify(somarUso(lerJson(CONFIG.rodada, {}), USO)));
    for (const k of Object.keys(USO)) delete USO[k];
  } catch (e) { console.log('cotas: não consegui guardar o uso da rodada (' + e.message + ')'); }
}

// ------------------------------------------------------------------ datas de "zera"
function proximaMeiaNoite(agora, fuso) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(agora)) p[x.type] = Number(x.value);
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(agora.getTime() / 1000) * 1000;
  return new Date(Date.UTC(p.year, p.month - 1, p.day + 1) - offset);
}
function zeraEm(tipo, agora) {
  if (tipo === 'utc') return new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1)).toISOString();
  if (tipo === 'pacifico') return proximaMeiaNoite(agora, 'America/Los_Angeles').toISOString();
  if (tipo === 'mes') return new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() + 1, 1)).toISOString();
  return null;
}
const diaUTC = iso => (iso ? String(iso).slice(0, 10) : '');

// Erro curto e sem segredo
function limparErro(texto) {
  return String((texto && texto.message) || texto || '')
    .replace(/([?&](key|token|api_key)=)[^&\s]+/gi, '$1…')
    .replace(/(Bearer\s+)\S+/gi, '$1…')
    .replace(/[A-Za-z0-9_\-]{24,}/g, '…')
    .replace(/\s+/g, ' ').trim().slice(0, 120);
}

// ------------------------------------------------------------------ produção lida nas pautas (puro)
// O histórico de cada pauta diz "arte gerada"/"vídeo gerado" (pronto) ou "arte falhou (n): motivo" (falhou), seja aqui,
// seja no render remoto. Devolve { ultima_ok, falhas_seguidas, ultimo_erro } ou null se nenhuma pauta tem produção.
function producaoDasPautas(pautas) {
  const ev = [];
  for (const p of pautas || []) for (const h of (p && p.historico) || []) {
    const a = String(h && h.acao || '');
    if (/^(arte gerada|vídeo gerado)/.test(a)) ev.push({ ts: h.ts, ok: true });
    else if (/^arte falhou/.test(a)) ev.push({ ts: h.ts, ok: false, erro: (p.id ? p.id + ': ' : '') + a.replace(/^arte falhou \(\d+\):\s*/, '') });
  }
  if (!ev.length) return null;
  ev.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  let ultima_ok = null, falhas = 0, erro = '';
  for (const e of ev) {
    if (e.ok) { ultima_ok = e.ts; falhas = 0; erro = ''; } else { falhas++; erro = e.erro; }
  }
  return { ultima_ok, falhas_seguidas: falhas, ultimo_erro: limparErro(erro) };
}
function lerPautas(pasta = CONFIG.pautas) {
  let nomes = [];
  try { nomes = fs.readdirSync(pasta).filter(n => /^J\d{6}-\d+\.json$/.test(n)); } catch (e) { return []; }
  return nomes.map(n => lerJson(path.join(pasta, n), null)).filter(Boolean);
}

// ------------------------------------------------------------------ juntar o arquivo antigo com a rodada (puro)
function mesclar(anterior, uso, producao, agora = new Date(), defs = COTAS) {
  anterior = anterior && typeof anterior === 'object' ? anterior : {};
  const antigas = {};
  for (const q of anterior.cotas || []) if (q && q.nome) antigas[q.nome] = q;
  const cotas = [];
  for (const [chave, d] of Object.entries(defs)) {
    const a = antigas[d.nome], u = uso[chave];
    if (!a && !u) continue;   // cota que este robô nunca usou não aparece
    let usado = Number(a && a.usado) || 0;
    const zerou = a && (a.zera_em ? agora.getTime() >= Date.parse(a.zera_em) : diaUTC(anterior.atualizado_em) !== diaUTC(agora.toISOString()));
    if (zerou) usado = 0;
    if (u) usado += u.usado || 0;
    cotas.push({ nome: d.nome, usado, limite: d.limite, unidade: d.unidade, zera_em: zeraEm(d.zera, agora),
      esgotada_em: (u && u.esgotada_em) || (a && a.esgotada_em) || null, conta: (u && u.conta) || (a && a.conta) || null });
  }
  const p = Object.assign({ ultima_ok: null, falhas_seguidas: 0, ultimo_erro: '' }, anterior.producao || {}, producao || {});
  return { atualizado_em: agora.toISOString(), cotas, producao: p };
}
// precisa gravar? só quando houve uso nesta rodada ou a produção mudou (senão cada rodada dos cliques faria um commit)
function mudou(anterior, uso, producao) {
  if (Object.keys(uso || {}).length) return true;
  if (!producao) return false;
  const a = (anterior && anterior.producao) || {};
  return a.ultima_ok !== producao.ultima_ok || a.falhas_seguidas !== producao.falhas_seguidas || a.ultimo_erro !== producao.ultimo_erro;
}

// `node robo/cotas.js --gravar` (passo "Salvar cotas" do workflow). Devolve o novo conteúdo, ou null se nada mudou.
function gravar(agora = new Date()) {
  const anterior = lerJson(CONFIG.arquivo, {});
  const uso = lerJson(CONFIG.rodada, {});
  const producao = producaoDasPautas(lerPautas());
  if (!mudou(anterior, uso, producao)) { try { fs.unlinkSync(CONFIG.rodada); } catch (e) { /* não havia */ } return null; }
  const novo = mesclar(anterior, uso, producao, agora);
  fs.mkdirSync(path.dirname(CONFIG.arquivo), { recursive: true });
  fs.writeFileSync(CONFIG.arquivo, JSON.stringify(novo, null, 2) + '\n');
  try { fs.unlinkSync(CONFIG.rodada); } catch (e) { /* não havia */ }
  return novo;
}

if (require.main === module && process.argv.includes('--gravar')) {
  try { const n = gravar(); console.log(n ? 'cotas: dados/cotas.json atualizado' : 'cotas: nada mudou'); }
  catch (e) { console.log('cotas: não consegui gravar (' + e.message + ')'); }   // nunca derruba o workflow
}

module.exports = { COTAS, CONFIG, USO, apelido, ehCotaDiariaGoogle, ehCotaDiariaGroq, contar, esgotou, somarUso, guardarRodada, zeraEm, limparErro,
  producaoDasPautas, lerPautas, mesclar, mudou, gravar };
