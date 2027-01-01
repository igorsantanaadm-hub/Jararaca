// 🐍 Robô diário do Jararaca — v2.7
// Fluxo: notícias → triagem (nota por manchete) → 8 candidatas de assuntos diferentes
//        → para cada uma, até aprovar 2: pesquisa (Tavily) → checagem → busca dirigida dos fatos fracos
//        → rechecagem → ato oficial conferido → texto → revisor → travas + correção → 2ª revisão → Telegram.
// Nada é publicado: tudo vai para aprovação humana.
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const P = require('./prompts');
const cotas = require('./cotas');   // anota o gasto das cotas grátis em dados/cotas.json (a Central lê; 10/12/2026)

const RAIZ = path.join(__dirname, '..');
const cfg = yaml.load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8'));
const MANUAL = fs.readFileSync(path.join(RAIZ, 'manual.txt'), 'utf8');
const ARQ_MEMORIA = path.join(RAIZ, 'memoria.json');
const CITACOES = (MANUAL.split('CITAÇÕES LITERAIS PERMITIDAS')[1] || '').split('\n')
  .map(l => { const m = l.match(/^\d+\.\s+"(.+)"\s+—\s+(.+)$/); return m ? { frase: m[1], autor: m[2] } : null; })
  .filter(Boolean);
const LINHAS = ['liberal clássico', 'minarquista', 'libertário', 'ancap'];
const FORMATOS = { reel_trecho: '🎬 Reel com trecho real (você encaixa o trecho)', reel_narrado: '🎙️ Reel narrado', carrossel: '🗂️ Carrossel', imagem: '🖼️ Imagem única' };
const STATUS = ['CONFIRMADO', 'FONTE ÚNICA', 'DIVERGENTE', 'NÃO ENCONTRADO', 'OPINIÃO'];
const STATUS_ATUAL = ['EM VIGOR', 'AINDA NÃO VALE', 'REVERTIDO OU SUSPENSO', 'NÃO DÁ PARA SABER'];
const ICONE = { 'CONFIRMADO': '✅', 'FONTE ÚNICA': '🟡', 'DIVERGENTE': '⚠️', 'NÃO ENCONTRADO': '❔', 'OPINIÃO': '💭' };
// redes sociais e agregadores não contam como veículo de imprensa
const FORA_DA_BUSCA = ['tavily.com', 'instagram.com', 'facebook.com', 'fb.com', 'reddit.com', 'x.com', 'twitter.com', 'tiktok.com', 'youtube.com', 'threads.net', 'threads.com', 'linkedin.com', 'kwai.com', 'pinterest.com', 'telegram.me', 't.me', 'whatsapp.com', 'news.google.com', 'msn.com'];
// nome de exibição dos veículos mais comuns (os outros aparecem pelo endereço, sem o ".com.br")
const NOMES_VEICULO = { 'g1.globo.com': 'g1', 'oglobo.globo.com': 'O Globo', 'valor.globo.com': 'Valor', 'globo.com': 'Globo', 'folha.uol.com.br': 'Folha', 'uol.com.br': 'UOL',
  'estadao.com.br': 'Estadão', 'r7.com': 'R7', 'ebc.com.br': 'Agência Brasil', 'gazetadopovo.com.br': 'Gazeta do Povo', 'poder360.com.br': 'Poder360', 'cnnbrasil.com.br': 'CNN Brasil',
  'metropoles.com': 'Metrópoles', 'infomoney.com.br': 'InfoMoney', 'jota.info': 'JOTA', 'conjur.com.br': 'ConJur', 'exame.com': 'Exame', 'abril.com.br': 'Veja', 'terra.com.br': 'Terra',
  'correiobraziliense.com.br': 'Correio Braziliense', 'bbc.com': 'BBC', 'camara.leg.br': 'Câmara', 'senado.leg.br': 'Senado', 'stf.jus.br': 'STF', 'in.gov.br': 'Diário Oficial', 'planalto.gov.br': 'Planalto', 'gov.br': 'site do governo federal' };
// sites oficiais (fonte primária)
const OFICIAIS = ['in.gov.br', 'gov.br', 'planalto.gov.br', 'camara.leg.br', 'senado.leg.br', 'congressonacional.leg.br', 'stf.jus.br', 'stj.jus.br', 'tse.jus.br', 'tcu.gov.br', 'bcb.gov.br', 'cnj.jus.br'];

// ------------------------------------------------------------------ utilidades
// fóruns e agregadores que só repetem notícia dos outros (lista no config.yml)
for (const d of (cfg.fontes_ignoradas || [])) if (d && !FORA_DA_BUSCA.includes(String(d).trim())) FORA_DA_BUSCA.push(String(d).trim());
const segredo = k => { const v = (process.env[k] || '').trim(); if (!v) throw new Error('Segredo ' + k + ' não configurado (Settings → Secrets and variables → Actions).'); return v; };
const dormir = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log('[' + new Date().toISOString().slice(11, 19) + ']', ...a);
const fmtData = (d, op) => new Intl.DateTimeFormat('pt-BR', Object.assign({ timeZone: 'America/Sao_Paulo' }, op)).format(d);
const hoje = () => fmtData(new Date(), { day: '2-digit', month: '2-digit' });
const palavras = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return '?'; } };
const limpa = t => String(t || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_>|`]+/g, ' ').replace(/\s+/g, ' ').trim();
const CONTA = { gemini: 0, tavily: 0, inicio: Date.now() };

// palavras importantes de um texto (para comparar assuntos)
const VAZIAS = new Set(('para pela pelo pelos pelas com sem sobre entre apos ante como mais menos muito pode podem deve devem esta este essa esse isso aquele aquela ' +
  'governo brasil brasileiro brasileira diz dizem ainda sera serao ser foi sao tem ter vai vao que qual quais quando onde porque uma umas uns dos das nos nas aos ' +
  'apos anos novo nova novos novas veja entenda saiba hoje segunda terca quarta quinta sexta sabado domingo federal nacional ' +
  // palavras genéricas da política: sozinhas não identificam um assunto
  'camara senado congresso aprova aprovou aprovam aprovado aprovada projeto projetos proposta ministro ministra ministerio presidente lula ' +
  'decide decidiu decisao medida plenario deputado deputados senador senadores partido estado estados municipio prefeitura publica publico ' +
  'reais milhoes milhao bilhoes bilhao sobe sobem subiu aumenta aumentou eleva elevou reduz reduziu contra agora pais cento valor ' +
  // palavras curtas (a partir de 3 letras entram na comparação, para não perder STF, SUS, IPI, aço, Pix)
  'por ate nao sim seu sua seus suas ele ela eles elas ano dia mes lei leis via tambem depois antes durante desde mil').split(' '));
// radical: as 5 primeiras letras (importação = importados = importar)
// números sozinhos (2027, 60, 80) não identificam assunto: sem isso, notícia estrangeira sobre "orçamento 2027" passava como relevante
const chaves = t => new Set(norm(t).split(' ').filter(w => w.length >= 3 && !/^\d+$/.test(w) && !VAZIAS.has(w)).map(w => w.slice(0, 5)));
// o texto está em português? (a busca às vezes devolve matéria em inglês ou espanhol sobre outro país)
const PT_GERAL = new Set('de que para nao com uma dos das pelo pela pelos sobre entre apos segundo governo ao aos sao ate'.split(' '));
const PT_SO = new Set('nao uma com pelo pela das ao aos sao ate'.split(' '));
function emPortugues(texto) {
  const w = norm(texto).split(' ');
  return w.filter(x => PT_GERAL.has(x)).length >= 3 && w.some(x => PT_SO.has(x));
}
const emComum = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n; };
// dois textos falam do mesmo assunto?
// Palavras do dia a dia do perfil (imposto, aumento, gasto…) não identificam um assunto sozinhas:
// "aumento de imposto sobre pneus" e "aumento de imposto sobre bets" são pautas diferentes.
const GENERICOS = new Set('impos aumen anunc tribu aliqu taxa taxac gasto corte verba mudan muda cria criar'.split(' '));
function mesmoAssunto(a, b) {
  const esp = k => new Set([...(k instanceof Set ? k : chaves(k))].filter(w => !GENERICOS.has(w)));
  const ka = esp(a), kb = esp(b);
  const n = emComum(ka, kb), menor = Math.min(ka.size, kb.size) || 1;
  return n >= 4 || (n >= 3 && n / menor >= 0.6) || (n >= 2 && n === menor);
}
// formatos que o robô pode escolher (reel com trecho real só se o config permitir)
const formatosPermitidos = () => Object.keys(FORMATOS).filter(f => f !== 'reel_trecho' || cfg.permitir_reel_trecho === true);

async function buscar(url, opcoes = {}, tempo = 60000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), tempo);
  try { return await fetch(url, Object.assign({}, opcoes, { signal: c.signal })); } finally { clearTimeout(t); }
}

// ------------------------------------------------------------------ memória (notícias e assuntos já usados)
function lerMemoria() { try { return JSON.parse(fs.readFileSync(ARQ_MEMORIA, 'utf8')) || {}; } catch (e) { return {}; } }
function salvarMemoria(m) {
  const limite = Date.now() - (cfg.memoria_dias || 5) * 86400000;
  for (const k of Object.keys(m)) if (!k.startsWith('_') && m[k] < limite) delete m[k];
  m._temas = (m._temas || []).filter(t => t.ts >= limite);
  const limiteBarradas = Date.now() - (cfg.barradas_horas || 20) * 3600000;
  for (const k of Object.keys(m._barradas || {})) if (m._barradas[k] < limiteBarradas) delete m._barradas[k];
  fs.writeFileSync(ARQ_MEMORIA, JSON.stringify(m, null, 2) + '\n');
}
// pauta barrada na checagem: só a manchete fica de fora, e por poucas horas (amanhã pode já ter a 2ª fonte)
function lembrarBarrada(memoria, p) { memoria._barradas = Object.assign({}, memoria._barradas, { [p.noticia.chave]: Date.now() }); }
// pauta ENTREGUE: a manchete e o assunto ficam bloqueados por memoria_dias
function lembrar(memoria, p) {
  memoria[p.noticia.chave] = Date.now();
  memoria._temas = (memoria._temas || []).concat([{ t: p.titulo_curto + ' (' + p.noticia.titulo + ') ' + (p.noticia.assunto || ''), ts: Date.now() }]);
}

// ------------------------------------------------------------------ Telegram
// "botoes" (opcional) entra só na última parte da mensagem. Devolve os IDs das mensagens enviadas.
// com 'cartao': o cartão vai aberto no topo e 'texto' (os detalhes) vai recolhido num bloco que abre com um toque.
// Se o Telegram recusar o HTML, manda do jeito antigo (cartão + detalhes em texto corrido).
async function telegram(texto, botoes, cartao) {
  if (cartao) {
    try { return await telegramCartao(cartao, texto, botoes); }
    catch (e) { if (!e.html) throw e; log('  cartão recusado (' + e.message + '); mandando em texto corrido'); return telegram(cartao + '\n\n📋 DETALHES\n' + texto, botoes); }
  }
  const partes = []; let atual = '';
  for (const l of String(texto).split('\n')) {
    if (atual && (atual + '\n' + l).length > 3900) { partes.push(atual); atual = l; } else atual = atual ? atual + '\n' + l : l;
  }
  if (atual) partes.push(atual);
  const ids = [];
  for (let i = 0; i < partes.length; i++) {
    if (i) await dormir(1200);   // dá tempo de o Telegram entregar as partes na ordem
    const text = i ? '(continuação ' + (i + 1) + '/' + partes.length + ')\n' + partes[i] : partes[i];
    const corpo = { chat_id: segredo('TELEGRAM_CHAT_ID'), text, link_preview_options: { is_disabled: true } };
    if (botoes && i === partes.length - 1) corpo.reply_markup = botoes;
    for (let t = 1; t <= 3; t++) {
      try {
        const r = await buscar('https://api.telegram.org/bot' + segredo('TELEGRAM_TOKEN') + '/sendMessage', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo)
        }, 30000);
        const j = await r.json();
        if (j.ok) { ids.push(j.result && j.result.message_id); break; }
        throw new Error('Telegram: ' + (j.description || r.status));
      } catch (e) { if (t === 3) throw e; await dormir(3000 * t); }
    }
  }
  return ids;
}
const escHtml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// divide os detalhes em blocos que cabem numa mensagem (o 1º divide espaço com o cartão)
function blocosDetalhes(cartao, detalhes) {
  const blocos = []; let atual = '', limite = 3600 - cartao.length;   // folga: o Telegram conta emoji como 2
  for (const l of String(detalhes).split('\n')) {
    if (atual && (atual + '\n' + l).length > limite) { blocos.push(atual); atual = l; limite = 3600; } else atual = atual ? atual + '\n' + l : l;
  }
  if (atual) blocos.push(atual);
  return blocos.map((b, i) => (i ? '📋 Detalhes (continuação ' + (i + 1) + '/' + blocos.length + ')' : escHtml(cartao) + '\n\n📋 Detalhes (toque para abrir):')
    + '\n<blockquote expandable>' + escHtml(b) + '</blockquote>');
}
async function telegramCartao(cartao, detalhes, botoes) {
  const textos = blocosDetalhes(cartao, detalhes), ids = [];
  for (let i = 0; i < textos.length; i++) {
    if (i) await dormir(1200);
    const corpo = { chat_id: segredo('TELEGRAM_CHAT_ID'), parse_mode: 'HTML', text: textos[i], link_preview_options: { is_disabled: true } };
    if (botoes && i === textos.length - 1) corpo.reply_markup = botoes;
    for (let t = 1; t <= 3; t++) {
      try {
        const r = await buscar('https://api.telegram.org/bot' + segredo('TELEGRAM_TOKEN') + '/sendMessage', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo)
        }, 30000);
        const j = await r.json();
        if (j.ok) { ids.push(j.result && j.result.message_id); break; }
        const err = new Error('Telegram: ' + (j.description || r.status));
        if (!i && /parse|entit|too long/i.test(err.message)) err.html = true;   // só cai no texto corrido se nada foi mandado ainda
        throw err;
      } catch (e) { if (e.html || t === 3) throw e; await dormir(3000 * t); }
    }
  }
  return ids;
}

// ------------------------------------------------------------------ Gemini
// 01/01/2027: o Gemini falhou de vez? A mesma pergunta (só texto) vai para o Groq, grátis (peça da fábrica). Sem o segredo GROQ_API_KEY,
// nada muda. Para trocar o modelo ou desligar: groq_modelo no config.yml (vazio = desligado).
const gemini = (sistema, pedido, schema, temperatura, rotulo, modelo) => require('fabrica/robos/groq')({ buscar, dormir, log, segredo }, { cotas }).comReserva(
  { cfg: Object.assign({ groq_modelo: 'openai/gpt-oss-120b' }, cfg), sistema, pedido, schema, rotulo },
  () => geminiSo(sistema, pedido, schema, temperatura, rotulo, modelo));
async function geminiSo(sistema, pedido, schema, temperatura, rotulo, modelo) {
  const body = {
    systemInstruction: { parts: [{ text: sistema }] },
    contents: [{ role: 'user', parts: [{ text: pedido }] }],
    generationConfig: { temperature: temperatura, responseMimeType: 'application/json', responseSchema: schema }
  };
  let ultimo = '';
  for (let t = 1; t <= 5; t++) {
    await dormir((cfg.pausa_ia_seg || 4) * 1000);  // respeita o limite por minuto da cota grátis
    CONTA.gemini++;
    let r;
    try {
      r = await buscar('https://generativelanguage.googleapis.com/v1beta/models/' + (modelo || cfg.modelo) + ':generateContent', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': segredo('GEMINI_API_KEY') }, body: JSON.stringify(body)
      }, 300000);
    } catch (e) { ultimo = 'sem conexão/tempo esgotado (' + e.message + ')'; await dormir(20000 * t); continue; }
    if (r.ok) {
      cotas.contar('gemini', 1, cotas.apelido('gemini', process.env.GEMINI_API_KEY));
      const j = await r.json();
      const cand = (j.candidates || [])[0];
      const texto = cand && cand.content ? (cand.content.parts || []).map(p => p.text || '').join('') : '';
      if (!texto) throw new Error(rotulo + ': resposta vazia (' + ((cand && cand.finishReason) || (j.promptFeedback && j.promptFeedback.blockReason) || '?') + ')');
      try { return JSON.parse(texto); } catch (e) {
        const m = texto.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]);
        throw new Error(rotulo + ': resposta não é JSON');
      }
    }
    ultimo = 'HTTP ' + r.status + ' ' + (await r.text()).slice(0, 300);
    if (r.status === 429 && cotas.ehCotaDiariaGoogle(ultimo)) cotas.esgotou('gemini', cotas.apelido('gemini', process.env.GEMINI_API_KEY));   // acabou a cota do dia
    if ([429, 500, 502, 503, 504].includes(r.status) && t < 5) { log(rotulo, 'tentativa', t, 'falhou:', r.status, '— esperando'); await dormir(30000 * t); continue; }
    break;
  }
  throw new Error(rotulo + ': ' + ultimo);
}

// ------------------------------------------------------------------ Tavily
async function pesquisar(consulta, modo, dias) {
  // dias: janela da busca de notícias (padrão cfg.dias_busca); 0 = sem limite de data (especiais de história e de impostos, v13.2)
  // modo: 'avancada' (imprensa, 2 créditos), 'basica' (imprensa, 1 crédito), 'oficial' (sites oficiais, 1 crédito)
  const q = String(consulta || '').slice(0, 380);
  if (!q.trim()) return [];
  const corpo = modo === 'oficial'
    ? { query: q, topic: 'general', time_range: 'month', max_results: 5, search_depth: 'basic', include_answer: false, include_raw_content: true, include_domains: OFICIAIS }
    // v12.4: 'days' sumiu da documentação da Tavily; a janela vai por start_date (AAAA-MM-DD).
    // 'geral' = reserva sem o filtro de notícias (topic news às vezes volta vazio)
    : { query: q, topic: modo === 'geral' || dias === 0 ? 'general' : 'news',
        ...(dias === 0 ? {} : { start_date: new Date(Date.now() - (dias || cfg.dias_busca || 4) * 86400000).toISOString().slice(0, 10) }),
        max_results: 8, search_depth: modo === 'avancada' ? 'advanced' : 'basic', include_answer: false, include_raw_content: true, exclude_domains: FORA_DA_BUSCA,
        ...(modo === 'geral' ? { country: 'brazil' } : {}) };
  // 31/12/2026: a Tavily falhou (cota, fora do ar)? Entram as buscas grátis da fábrica (Parallel, You.com, Firecrawl)
  const janela = modo === 'oficial' ? 31 : dias === 0 ? 0 : dias || cfg.dias_busca || 4;
  const j = await require('fabrica/robos/busca')({ log, buscar }).comReserva({ consulta: q, dias: janela, dominios: modo === 'oficial' ? OFICIAIS : undefined }, async () => {
    CONTA.tavily += modo === 'avancada' ? 2 : 1;
    const r = await buscar('https://api.tavily.com/search', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + segredo('TAVILY_API_KEY') }, body: JSON.stringify(corpo)
    }, 90000);
    cotas.contar('tavily', modo === 'avancada' ? 2 : 1, cotas.apelido('tavily', process.env.TAVILY_API_KEY));
    if (r.status === 432) cotas.esgotou('tavily', cotas.apelido('tavily', process.env.TAVILY_API_KEY));   // 432 = acabou o plano do mês
    if (!r.ok) throw new Error('Tavily: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return r.json();
  });
  const brutos = j.results || [];
  const nosDominios = brutos.filter(x => x && x.url && !FORA_DA_BUSCA.some(d => host(x.url) === d || host(x.url).endsWith('.' + d)));
  const emPt = nosDominios.filter(x => modo === 'oficial' || emPortugues((x.title || '') + ' ' + (x.content || '')));
  log('    tavily ' + modo + ': ' + brutos.length + ' resultado(s), ' + nosDominios.length + ' fora da lista de exclusão, ' + emPt.length + ' em português');
  return emPt.map(x => ({
    titulo: x.title || '', url: x.url, dominio: host(x.url), data: x.published_date || '', oficial: modo === 'oficial',
    trecho: limpa(x.content).slice(0, 900), completo: limpa(x.raw_content).slice(0, 5000)
  }));
}
// só aproveita resultados que falam do mesmo assunto
function relevantes(lista, referencia, rigoroso) {
  const k = chaves(referencia);
  const minimo = rigoroso ? Math.max(Math.min(3, k.size), Math.ceil(k.size * 0.6)) : Math.min(2, k.size);
  return lista.filter(m => emComum(k, chaves(m.titulo + ' ' + m.trecho)) >= minimo);
}
const juntar = (a, b) => { const urls = new Set(a.map(m => m.url)); return a.concat(b.filter(m => !urls.has(m.url))); };
const numerar = lista => lista.map((m, i) => Object.assign(m, { n: i + 1 }));

// ------------------------------------------------------------------ 1. coleta de notícias
const dec = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  // &#8220; e &#x201C; (decimal e hexa); fromCodePoint aceita emoji, fromCharCode cortava
  .replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(Number(n)); } catch (e) { return ' '; } })
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch (e) { return ' '; } })
  .replace(/\s+/g, ' ').trim();
const chave = t => norm(t).slice(0, 70);

async function coletar(memoria) {
  const limite = Date.now() - cfg.janela_horas * 3600 * 1000;
  const fontes = (cfg.fontes || []).map(f => ({ nome: f.nome, url: f.url ||
    'https://news.google.com/rss/search?q=' + encodeURIComponent(f.busca + ' when:1d') + '&hl=pt-BR&gl=BR&ceid=BR:pt-419' }));
  const falhas = []; const todas = [];
  await Promise.all(fontes.map(async f => {
    try {
      const r = await buscar(f.url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; jararaca-robo/1.0)' } }, 30000);
      const xml = await r.text();
      if (!r.ok || xml.indexOf('<item') === -1) throw new Error('HTTP ' + r.status);
      for (const b of (xml.match(/<item[\s>][\s\S]*?<\/item>/g) || [])) {
        const tag = n => { const m = b.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + n + '>')); return m ? dec(m[1]) : ''; };
        let titulo = tag('title'); const link = tag('link'); const data = new Date(tag('pubDate')).getTime();
        let veiculo = tag('source');
        if (veiculo && titulo.endsWith(' - ' + veiculo)) titulo = titulo.slice(0, -(veiculo.length + 3)).trim();
        if (!veiculo) veiculo = f.nome;
        if (!titulo || !link || isNaN(data) || data < limite) continue;
        if (/^(instagram|facebook|x|twitter|youtube|tiktok|threads|linkedin|kwai)(\.com)?$/i.test(veiculo.trim())) continue;   // rede social não é veículo
        todas.push({ titulo, link, data, veiculo, chave: chave(titulo) });
      }
    } catch (e) { falhas.push(f.nome); }
  }));
  todas.sort((a, b) => b.data - a.data);
  // bloqueio no código: assunto parecido com o que já foi usado nos últimos dias
  const usados = (memoria._temas || []).map(t => chaves(t.t));
  const vistos = new Set(); const candidatos = []; let repetidas = 0;
  for (const n of todas) {
    if (vistos.has(n.chave) || memoria[n.chave]) continue;
    if (((memoria._barradas || {})[n.chave] || 0) > Date.now() - (cfg.barradas_horas || 20) * 3600000) continue;
    vistos.add(n.chave);
    const k = chaves(n.titulo);
    if (usados.some(u => mesmoAssunto(k, u))) { repetidas++; continue; }
    candidatos.push(n);
    if (candidatos.length >= cfg.max_candidatos) break;
  }
  candidatos.forEach((c, i) => { c.id = i + 1; });
  log('notícias lidas:', todas.length, '| candidatas:', candidatos.length, '| barradas por assunto já usado:', repetidas, '| fontes com falha:', falhas.join(', ') || 'nenhuma');
  return { candidatos, falhas };
}

// ------------------------------------------------------------------ 2. triagem + escolha das candidatas
// v13.2: calendário fixo (datas que se repetem todo ano). Na semana da data, a triagem dá prioridade às manchetes sobre ela.
const CALENDARIO = [
  { de: '01-01', ate: '01-10', texto: 'novo salário mínimo passa a valer; IPVA e IPTU do ano chegam' },
  { de: '03-01', ate: '03-20', texto: 'começa a entrega da declaração do Imposto de Renda' },
  { de: '04-08', ate: '04-15', texto: 'governo envia a LDO (Lei de Diretrizes Orçamentárias) ao Congresso até 15/04' },
  { de: '05-15', ate: '05-31', texto: 'fim do prazo da declaração do Imposto de Renda' },
  { de: '05-20', ate: '06-05', texto: 'Dia da Liberdade de Impostos (dia do ano em que o brasileiro para de trabalhar só para pagar imposto) e Feirão do Imposto' },
  { de: '07-10', ate: '07-17', texto: 'Congresso precisa votar a LDO antes do recesso de julho' },
  { de: '08-24', ate: '08-31', texto: 'governo envia o Orçamento do ano seguinte (PLOA), com a proposta do salário mínimo, até 31/08' },
  { de: '12-01', ate: '12-23', texto: 'votação do Orçamento do ano seguinte e decreto do novo salário mínimo' }
];
function datasDoCalendario(agora = new Date(), dias = 7) {
  const md = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', month: '2-digit', day: '2-digit' }).format(new Date(t));
  const janela = Array.from({ length: dias + 1 }, (_, i) => md(agora.getTime() + i * 86400000));
  return CALENDARIO.filter(c => janela.some(d => d >= c.de && d <= c.ate)).map(c => c.texto);
}
async function triagem(candidatos, memoria) {
  const datas = datasDoCalendario();
  const calendario = datas.length ? 'DATAS DO CALENDÁRIO DESTA SEMANA (prioridade): ' + datas.join('; ') + '\n\n' : '';
  const usados = ((memoria && memoria._temas) || []).map(t => chaves(t.t));
  const schema = { type: 'OBJECT', properties: { itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    id: { type: 'INTEGER' }, nota: { type: 'INTEGER' }, assunto: { type: 'STRING' } }, required: ['id', 'nota', 'assunto'] } } }, required: ['itens'] };
  const notas = new Map(); let lotes = 0, falhas = 0;
  const lote = 50;
  for (let i = 0; i < candidatos.length; i += lote) {
    const parte = candidatos.slice(i, i + lote); lotes++;
    const lista = parte.map(c => '[' + c.id + '] (' + c.veiculo + ') ' + c.titulo).join('\n');
    try {
      const jaUsados = ((memoria && memoria._temas) || []).map(t => '- ' + t.t).join('\n');
      const r = await gemini(P.SYS_TRIAGEM, calendario + (jaUsados ? 'ASSUNTOS JÁ PUBLICADOS NOS ÚLTIMOS DIAS (dê nota 0 a qualquer manchete sobre o mesmo fato, mesmo com outras palavras):\n' + jaUsados + '\n\n' : '') + 'MANCHETES:\n' + lista, schema, 0.2, 'Triagem ' + (i / lote + 1));
      for (const x of (r.itens || [])) if (parte.some(c => c.id === Number(x.id))) notas.set(Number(x.id), { nota: Number(x.nota) || 0, assunto: x.assunto || '' });
    } catch (e) { falhas++; log('triagem do lote', i / lote + 1, 'falhou:', e.message); }
  }
  if (lotes && falhas === lotes) throw new Error('a triagem falhou em todos os lotes (a IA não respondeu). Não é falta de pauta: rode de novo mais tarde.');
  // ordena por nota e fica com 1 manchete por assunto
  const ordenadas = candidatos.filter(c => notas.has(c.id)).map(c => Object.assign(c, notas.get(c.id)))
    .filter(c => c.nota >= 5).sort((a, b) => b.nota - a.nota || b.data - a.data);
  const escolhidas = []; let repetidas = 0;
  for (const c of ordenadas) {
    const k = chaves(c.assunto + ' ' + c.titulo);
    if (usados.some(u => mesmoAssunto(chaves(c.assunto), u))) { repetidas++; continue; }
    if (escolhidas.some(e => mesmoAssunto(k, chaves(e.assunto + ' ' + e.titulo)))) continue;
    escolhidas.push(c);
  }
  log('triagem: ' + notas.size + ' manchetes com nota, ' + ordenadas.length + ' com nota ≥5, ' + escolhidas.length + ' assuntos diferentes, ' + repetidas + ' barradas por assunto já usado');
  return await semRepetidas(escolhidas);
}

// ---- segunda passada contra repetição, agora com a IA (v4.2)
// A comparação por palavras não pega o mesmo fato escrito com outro vocabulário
// ("taxar lucros e dividendos" × "taxar super-ricos"). Uma chamada por rodada resolve.
function aplicarGrupos(lista, grupos) {
  const posicao = new Map(lista.map((c, i) => [Number(c.id), i]));
  const descartar = new Set();
  for (const g of (grupos || [])) {
    const ids = [...new Set((g || []).map(Number).filter(id => posicao.has(id)))];
    if (ids.length < 2) continue;
    // a lista já vem ordenada por nota: fica a melhor do grupo, caem as outras
    ids.sort((a, b) => posicao.get(a) - posicao.get(b)).slice(1).forEach(id => descartar.add(id));
  }
  return { lista: lista.filter(c => !descartar.has(Number(c.id))), descartadas: [...descartar] };
}

async function semRepetidas(escolhidas) {
  if (escolhidas.length < 2) return escolhidas;
  try {
    const schema = { type: 'OBJECT', properties: { grupos: { type: 'ARRAY', items: { type: 'ARRAY', items: { type: 'INTEGER' } } } }, required: ['grupos'] };
    const texto = escolhidas.map(c => '[' + c.id + '] ' + c.titulo).join('\n');
    const r = await gemini(P.SYS_REPETIDAS, 'MANCHETES:\n' + texto, schema, 0.1, 'Repetidas');
    const { lista, descartadas } = aplicarGrupos(escolhidas, r.grupos);
    if (descartadas.length) log('repetidas no mesmo dia (IA): ' + descartadas.length + ' manchete(s) do mesmo fato barradas');
    return lista;
  } catch (e) {
    log('checagem de repetidas falhou (segue com a lista da triagem):', e.message);
    return escolhidas;   // nunca derruba a rodada
  }
}

async function prepararPautas(lista) {
  if (!lista.length) return [];
  const schema = { type: 'OBJECT', properties: { pautas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    id: { type: 'INTEGER' }, titulo_curto: { type: 'STRING' }, tema_manual: { type: 'STRING' },
    formato: { type: 'STRING', enum: formatosPermitidos() }, formato_motivo: { type: 'STRING' }, segundo_formato: { type: 'STRING' }, busca: { type: 'STRING' }
  }, required: ['id', 'titulo_curto', 'tema_manual', 'formato', 'formato_motivo', 'segundo_formato', 'busca'] } } }, required: ['pautas'] };
  const r = await gemini(P.SYS_PAUTA, 'FORMATOS PERMITIDOS: ' + formatosPermitidos().join(', ') + '\n\nPAUTAS ESCOLHIDAS:\n' + lista.map(c => '[' + c.id + '] (' + c.veiculo + ') ' + c.titulo).join('\n'), schema, 0.4, 'Preparar pautas');
  const porId = new Map((r.pautas || []).map(p => [Number(p.id), p]));
  return lista.map(c => {
    const p = porId.get(c.id) || { titulo_curto: c.assunto || c.titulo, tema_manual: '', formato: 'carrossel', formato_motivo: '', segundo_formato: '', busca: c.titulo };
    return Object.assign({}, p, { id: c.id, nota: c.nota, noticia: c });
  });
}

// ------------------------------------------------------------------ 3. pesquisa da pauta
async function pesquisarPauta(p) {
  const manchete = p.noticia.titulo;
  const dias = p.dias_busca;
  let lista = relevantes(await pesquisar(p.busca || manchete, cfg.busca_avancada !== false ? 'avancada' : 'basica', dias), manchete);
  if (new Set(lista.map(m => m.dominio)).size < 2) {
    log('  busca fraca (' + lista.length + ' relevantes) — tentando com a manchete');
    lista = juntar(lista, relevantes(await pesquisar(manchete, 'basica', dias).catch(() => []), manchete));
  }
  if (!lista.length) {
    log('  nada nas notícias — tentando a busca geral');
    lista = relevantes(await pesquisar(p.busca || manchete, 'geral', dias).catch(e => { log('  busca geral falhou:', e.message); return []; }), manchete);
  }
  return lista.slice(0, 7);
}
// texto completo só das primeiras matérias de imprensa e das oficiais
function prepararTexto(lista) {
  let completas = 0;
  for (const m of lista) { if (m.oficial || completas < (cfg.materias_texto_completo || 3)) { if (!m.oficial) completas++; } else m.completo = ''; }
  return numerar(lista);
}

// ------------------------------------------------------------------ 4. checagem
async function checar(p, materias) {
  const texto = materias.map(m => '[' + m.n + '] ' + (m.oficial ? 'OFICIAL ' : '') + m.dominio + (m.data ? ' (' + m.data + ')' : '') + ' — ' + m.titulo + '\n' + (m.completo || m.trecho)).join('\n\n');
  const schema = { type: 'OBJECT', properties: {
    afirmacoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      texto: { type: 'STRING' }, status: { type: 'STRING', enum: STATUS },
      fontes: { type: 'ARRAY', items: { type: 'INTEGER' } } }, required: ['texto', 'status', 'fontes'] } },
    envolve_politico: { type: 'BOOLEAN' }, lado_a: { type: 'STRING' }, lado_b: { type: 'STRING' },
    ato_oficial: { type: 'STRING' }, consulta_oficial: { type: 'STRING' },
    status_atual: { type: 'STRING', enum: STATUS_ATUAL }, revisar_vespera: { type: 'STRING' }, nao_da_para_afirmar: { type: 'STRING' },
    falta: { type: 'STRING' }, veredito: { type: 'STRING', enum: ['PASSA', 'NÃO PUBLICAR'] }, motivo: { type: 'STRING' }
  }, required: ['afirmacoes', 'envolve_politico', 'lado_a', 'lado_b', 'ato_oficial', 'consulta_oficial', 'status_atual', 'revisar_vespera', 'nao_da_para_afirmar', 'falta', 'veredito', 'motivo'] };
  const c = await gemini(P.SYS_CHECA, 'PAUTA: ' + p.noticia.titulo + ' (' + p.noticia.veiculo + ')\nAssunto: ' + p.titulo_curto + '\n\nMATÉRIAS ENCONTRADAS:\n' + texto, schema, 0.1, 'Checagem');
  return aplicarRegras(c, materias);
}
// regras no código (não confia só na IA)
// grupo do veículo: g1.globo.com e oglobo.globo.com = globo.com; noticias.uol.com.br e economia.uol.com.br = uol.com.br
function grupoVeiculo(d) {
  const p = String(d || '').split('.');
  if (p.length >= 3 && p[p.length - 1].length === 2 && /^(com|org|net|gov|jus|leg|edu|mil|art|blog|tv)$/.test(p[p.length - 2])) return p.slice(-3).join('.');
  return p.slice(-2).join('.');
}
function nomeVeiculo(d) {
  d = String(d || '').replace(/^www\d*\./, '');
  return NOMES_VEICULO[d] || NOMES_VEICULO[grupoVeiculo(d)] || grupoVeiculo(d);
}
const CONHECIDOS = new Set(Object.values(NOMES_VEICULO));
// 28/12/2026 (pedido do Igor): fonte única CONFIÁVEL pode aprovar. Lista curta de propósito: agências e grandes redações com
// apuração própria (os outros continuam precisando de um 2º veículo). Mais nomes: config.yml → fontes_unicas_confiaveis.
const FONTES_UNICAS_CONFIAVEIS = ['agenciabrasil.ebc.com.br', 'g1.globo.com', 'oglobo.globo.com', 'valor.globo.com',
  'folha.uol.com.br', 'estadao.com.br', 'cnnbrasil.com.br', 'bbc.com', 'bbc.co.uk', 'reuters.com', 'apnews.com', 'afp.com'];
const ehConfiavel = (dominio, extras = []) => {
  const d = String(dominio || '').toLowerCase().replace(/^www\d*\./, '');
  return FONTES_UNICAS_CONFIAVEIS.concat(extras || []).some(x => d === x || d.endsWith('.' + x));
};
function aplicarRegras(c, materias, confiaveis = cfg.fontes_unicas_confiaveis || []) {
  const porN = new Map(materias.map(m => [m.n, m])); const ajustes = [];
  // texto de agência republicado em vários sites conta como 1 veículo só
  const assinatura = m => { const t = norm(m.trecho || '').slice(0, 120); return t.length >= 60 ? t : ''; };
  const tituloIgual = m => { const t = norm(m.titulo || '').slice(0, 50); return t.length >= 30 ? 'T:' + t : ''; };
  c.afirmacoes = c.afirmacoes || [];
  for (const a of c.afirmacoes) {
    a.fontes = [...new Set((a.fontes || []).filter(n => porN.has(n)))];
    const grupos = new Set(); const textos = new Map();
    for (const n of a.fontes) {
      const m = porN.get(n); let g = grupoVeiculo(m.dominio);
      const iguais = [assinatura(m), tituloIgual(m)].filter(Boolean);
      const ja = iguais.find(t => textos.has(t));
      if (ja) g = textos.get(ja);
      for (const t of iguais) if (!textos.has(t)) textos.set(t, g);
      grupos.add(g);
    }
    const veiculos = grupos.size;
    const oficial = a.fontes.some(n => porN.get(n).oficial);   // fonte oficial confirma sozinha
    // um veículo só, e ele é confiável: vale como confirmado (fica anotado em a.fonte_unica_confiavel)
    const unicaConfiavel = veiculos === 1 && !oficial && a.fontes.some(n => ehConfiavel(porN.get(n).dominio, confiaveis));
    if (unicaConfiavel && (a.status === 'CONFIRMADO' || a.status === 'FONTE ÚNICA')) {
      if (a.status === 'FONTE ÚNICA') ajustes.push('aceitei "' + a.texto.slice(0, 50) + '…" com fonte única confiável');
      a.status = 'CONFIRMADO'; a.fonte_unica_confiavel = nomeVeiculo(porN.get(a.fontes[0]).dominio);
    } else if (a.status === 'CONFIRMADO' && veiculos < 2 && !oficial) { a.status = veiculos === 1 ? 'FONTE ÚNICA' : 'NÃO ENCONTRADO'; ajustes.push('rebaixei "' + a.texto.slice(0, 50) + '…" (só ' + veiculos + ' veículo independente)'); }
    if (a.status === 'FONTE ÚNICA' && veiculos === 0) a.status = 'NÃO ENCONTRADO';
    // veículos conhecidos primeiro (são os que a IA deve citar no texto)
    a.veiculos = [...new Set(a.fontes.map(n => nomeVeiculo(porN.get(n).dominio)))].sort((x, y) => CONHECIDOS.has(y) - CONHECIDOS.has(x));
  }
  const confirmadas = c.afirmacoes.filter(a => a.status === 'CONFIRMADO').length;
  if (!confirmadas && c.veredito === 'PASSA') {
    c.veredito = 'NÃO PUBLICAR'; c.motivo = 'Nenhuma afirmação confirmada por 2 veículos (ou 1 fonte oficial ou 1 fonte única confiável). ' + (c.motivo || ''); ajustes.push('veredito trocado para NÃO PUBLICAR');
  }
  // o veto da IA (NÃO PUBLICAR) é sempre respeitado: o código só endurece, nunca afrouxa
  const central = c.afirmacoes[0];
  if (c.veredito === 'PASSA' && central && central.status !== 'CONFIRMADO' && confirmadas < 2) {
    c.veredito = 'NÃO PUBLICAR'; c.motivo = 'O fato central não foi confirmado por 2 veículos. ' + (c.motivo || ''); ajustes.push('veredito trocado para NÃO PUBLICAR (fato central sem confirmação)');
  }
  c.ajustes = ajustes;
  return c;
}

// busca dirigida para cada fato fraco e rechecagem com o material novo
async function reforcarChecagem(p, c, materias) {
  const fracas = c.afirmacoes.filter(a => ['FONTE ÚNICA', 'NÃO ENCONTRADO', 'DIVERGENTE'].includes(a.status)).slice(0, cfg.fatos_verificados || 3);
  if (!fracas.length) return { c, materias };
  let novas = [];
  for (const a of fracas) {
    try {
      const achadas = relevantes(await pesquisar(a.texto.replace(/\[\d+\]/g, ''), 'basica', p.dias_busca), a.texto + ' ' + p.noticia.titulo)
        .filter(m => emComum(chaves(p.noticia.titulo), chaves(m.titulo + ' ' + m.trecho)) >= 1);
      novas = juntar(novas, achadas);
    } catch (e) { log('  busca do fato falhou:', e.message); }
  }
  const urls = new Set(materias.map(m => m.url));
  novas = novas.filter(m => !urls.has(m.url)).slice(0, 5);
  log('  checagem por fato: ' + fracas.length + ' fato(s) fraco(s), ' + novas.length + ' matéria(s) nova(s)');
  if (!novas.length) return { c, materias };
  const ampliadas = prepararTexto(materias.concat(novas));
  try {
    const c2 = await checar(p, ampliadas);
    c2.ajustes = ['rechecado com ' + novas.length + ' matéria(s) a mais (busca por fato)'].concat(c2.ajustes);
    return { c: c2, materias: ampliadas };
  } catch (e) { log('  rechecagem falhou:', e.message); return { c, materias }; }
}

// procura o ato no site oficial e confere se é o mesmo ato
async function acharOficial(p, c) {
  if (cfg.busca_oficial === false || !String(c.consulta_oficial || '').trim()) return null;
  const achados = relevantes(await pesquisar(c.consulta_oficial, 'oficial').catch(e => { log('  busca oficial falhou:', e.message); return []; }),
    c.consulta_oficial + ' ' + p.noticia.titulo, true).slice(0, 4);
  if (!achados.length) { log('  fonte oficial: nada parecido'); return null; }
  const lista = achados.map((m, i) => '[' + (i + 1) + '] ' + m.dominio + ' — ' + m.titulo + '\n' + (m.completo || m.trecho).slice(0, 1500)).join('\n\n');
  const r = await gemini(P.SYS_OFICIAL, 'ATO (segundo a imprensa): ' + c.ato_oficial + '\nPauta: ' + p.noticia.titulo + '\n\nPÁGINAS OFICIAIS:\n' + lista,
    { type: 'OBJECT', properties: { pagina: { type: 'INTEGER' }, motivo: { type: 'STRING' } }, required: ['pagina', 'motivo'] }, 0.1, 'Confere oficial').catch(() => ({ pagina: 0 }));
  const escolhida = achados[Number(r.pagina) - 1];
  log('  fonte oficial: ' + (escolhida ? escolhida.dominio + ' (confirmada)' : 'nenhuma é o mesmo ato'));
  return escolhida ? Object.assign(escolhida, { motivo: r.motivo }) : null;
}

// ------------------------------------------------------------------ 5. texto
const documentado = x => !!String(x || '').trim() && !/n[aã]o documentado/i.test(x);
const temLadoAB = c => !!c.envolve_politico && documentado(c.lado_a) && documentado(c.lado_b);
const listaFatos = c => c.afirmacoes.map(a => '- [' + a.status + '] ' + String(a.texto).replace(/\s*\[\d+\]/g, '') + ((a.veiculos || []).length ? ' (veículos: ' + a.veiculos.join(', ') + ')' : '')).join('\n')
  + (c.ato_oficial ? '\nAto oficial: ' + c.ato_oficial : '')
  + (c.status_atual ? '\nStatus atual da medida: ' + c.status_atual : '')
  + (c.envolve_politico ? '\nLado A: ' + c.lado_a + '\nLado B: ' + c.lado_b : '');
// youtube_longo (v9.1): o vídeo longo horizontal do domingo segue as mesmas regras de roteiro do Reel
const ehReel = p => p.formato === 'reel_trecho' || p.formato === 'reel_narrado' || p.formato === 'youtube_longo';
const INCOERENCIA = ['não se aplica', 'discurso x prática', 'meios x fins', 'contradição doutrinária'];
// v14.0: cena do Reel 3D por bloco (vocabulário fechado do kit; o robô confere de novo em reel3d.conferirCena)
const R3D = require('./reel3d');
const CENA3D = { type: 'OBJECT', properties: {
  // v14.2: cenário e gesto sem lista fechada no esquema (cada opção a mais conta estados no Gemini, que já recusou esquema
  // pesado em 20/12/2026); as opções vão no pedido e reel3d.conferirCena devolve à lista (sinônimos, senão o padrão)
  cenario: { type: 'STRING' },
  personagens: { type: 'ARRAY', items: { type: 'OBJECT', properties: { cargo: { type: 'STRING', enum: R3D.CARGOS }, acao: { type: 'STRING' }, lado: { type: 'STRING', enum: R3D.LADOS },
    pessoa: { type: 'STRING' } }, required: ['cargo', 'acao'] } },
  objeto: { type: 'OBJECT', properties: { tipo: { type: 'STRING', enum: R3D.OBJETOS }, texto: { type: 'STRING' }, titulo: { type: 'STRING' }, carimbo: { type: 'STRING' },
    rotulos: { type: 'ARRAY', items: { type: 'STRING' } }, cores: { type: 'ARRAY', items: { type: 'STRING', enum: R3D.CORES_BLOCO } },
    itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: { rotulo: { type: 'STRING' }, valor: { type: 'NUMBER' }, texto: { type: 'STRING' } }, required: ['rotulo', 'valor', 'texto'] } },
    de: { type: 'INTEGER' }, para: { type: 'INTEGER' } }, required: ['tipo'] } },
  required: ['cenario', 'personagens'] };
// textos ESCRITOS dentro das cenas 3D (placas, rótulos, documento): passam pelas mesmas travas da tela
function textosDaCena(c) {
  const o = (c && c.objeto) || {};
  return [o.texto, o.titulo, o.carimbo].concat(o.rotulos || [], (o.itens || []).flatMap(x => [x && x.rotulo, x && x.texto])).filter(Boolean).map(String);
}
function schemaConteudo(p) {
  const schema = { type: 'OBJECT', properties: {
    linha: { type: 'STRING', enum: LINHAS }, linha_motivo: { type: 'STRING' },
    principio: { type: 'STRING' }, principio_encaixe: { type: 'INTEGER' }, divergencia: { type: 'STRING' }, contra: { type: 'STRING' }, rebatida: { type: 'STRING' }, evitar: { type: 'STRING' },
    aviso_angulo: { type: 'STRING' },
    incoerencia_tipo: { type: 'STRING', enum: INCOERENCIA }, flagrante_factual: { type: 'STRING' }, flagrante_ironico: { type: 'STRING' },
    gancho: { type: 'STRING' }, ganchos_alternativos: { type: 'ARRAY', items: { type: 'STRING' } },
    roteiro: { type: 'ARRAY', items: { type: 'OBJECT', properties: { tempo: { type: 'STRING' }, fala: { type: 'STRING' }, tela: { type: 'STRING' }, visual: { type: 'STRING' },
      destaques: { type: 'ARRAY', items: { type: 'STRING' } }, busca: { type: 'STRING' }, cena3d: CENA3D }, required: ['tempo', 'fala', 'tela', 'visual', 'destaques', 'busca'] } },
    estilo_visual: { type: 'STRING', enum: ['padrao', '3d'] },
    // v13.3: cada slide tem um tipo (fato, numero, promessa, linha, pra_voce) com campos próprios; o robô volta para "fato" se faltar campo
    slides: { type: 'ARRAY', items: { type: 'OBJECT', properties: { tipo: { type: 'STRING', enum: ['fato', 'numero', 'promessa', 'linha', 'pra_voce'] },
      titulo: { type: 'STRING' }, texto: { type: 'STRING' }, visual: { type: 'STRING' }, destaque: { type: 'STRING' }, antes: { type: 'STRING' }, depois: { type: 'STRING' },
      etapas: { type: 'ARRAY', items: { type: 'OBJECT', properties: { quando: { type: 'STRING' }, o_que: { type: 'STRING' } }, required: ['quando', 'o_que'] } } },
      required: ['tipo', 'titulo', 'texto', 'visual'] } },
    manchete: { type: 'STRING' }, subtitulo: { type: 'STRING' }, nota_visual: { type: 'STRING' },
    legenda: { type: 'STRING' }, cta: { type: 'STRING' },
    story: { type: 'STRING' }, enquete: { type: 'ARRAY', items: { type: 'STRING' } },
    citacao_tipo: { type: 'STRING', enum: ['literal', 'parafrase', 'nenhuma'] }, citacao: { type: 'STRING' },
    veredito: { type: 'STRING', enum: ['APROVÁVEL', 'AJUSTAR', 'NÃO PUBLICAR'] }, veredito_motivo: { type: 'STRING' },
    cartao_tema: { type: 'STRING' }, cartao_aconteceu: { type: 'STRING' }, cartao_debate: { type: 'STRING' }, cartao_lado: { type: 'STRING' }
  }, required: ['cartao_tema', 'cartao_aconteceu', 'cartao_debate', 'cartao_lado', 'linha', 'linha_motivo', 'principio', 'divergencia', 'contra', 'rebatida', 'evitar', 'incoerencia_tipo', 'gancho', 'ganchos_alternativos',
    'legenda', 'cta', 'story', 'enquete', 'citacao_tipo', 'citacao', 'veredito', 'veredito_motivo'] };
  if (ehReel(p)) { schema.required.push('roteiro', 'estilo_visual'); schema.properties.roteiro.minItems = 3; }
  if (p.formato === 'youtube_longo') {
    // capítulo: só no 1º bloco de cada capítulo (vira o marcador de tempo da descrição); título e texto da capa do YouTube
    schema.properties.roteiro.items.properties.capitulo = { type: 'STRING' };
    // 20/12/2026: minItems 14 + cena3d (cheia de enums) estourava o Gemini ("too many states for serving").
    // O vídeo longo nunca usa 3D nem slides; o tamanho fica a cargo do pedido (750+ palavras, 6 blocos por tema).
    delete schema.properties.roteiro.items.properties.cena3d; delete schema.properties.slides;
    schema.properties.titulo_youtube = { type: 'STRING' }; schema.properties.texto_capa = { type: 'STRING' };
    schema.required.push('titulo_youtube', 'texto_capa');
  }
  else if (p.formato === 'carrossel') {
    Object.assign(schema.properties, { capa: { type: 'STRING', enum: ['foto', 'numero', 'documento'] }, capa_numero: { type: 'STRING' }, capa_numero_apoio: { type: 'STRING' },
      capa_doc_orgao: { type: 'STRING' }, capa_doc_titulo: { type: 'STRING' }, capa_doc_trecho: { type: 'STRING' } });
    schema.required.push('capa', 'slides'); schema.properties.slides.minItems = 4; schema.properties.slides.maxItems = 7; }   // 7 + capa + princípio + CTA = 10, o máximo do Instagram
  else schema.required.push('manchete', 'nota_visual');
  return schema;
}
// v13.3: textos escritos fora de titulo/texto (slides variados e capa) — passam pelas mesmas travas
const extrasDoSlide = s => [s.destaque, s.antes, s.depois].concat((s.etapas || []).flatMap(e => [e && e.quando, e && e.o_que])).filter(Boolean);
const extrasDaCapa = k => [k.capa_numero, k.capa_numero_apoio, k.capa_doc_orgao, k.capa_doc_titulo, k.capa_doc_trecho].filter(Boolean);
const SISTEMA_TEXTO = () => P.SYS_CONTEUDO + '\n\n=== MANUAL JARARACA ===\n' + MANUAL;
// acha no manual o tema que mais combina com a pauta (palavras-chave), para a IA não cair sempre em "Tributação"
const TEMAS_MANUAL = (MANUAL.split('TEMAS (')[1] || '').split('\n').filter(l => /^\d+ /.test(l));
const PISTAS = { 1: 'propriedade terra invasao desapropriacao imovel', 2: 'imposto tributo aliquota taxa fundo penduricalho privilegio verba salario teto gasto orcamento credito', 3: 'regulacao agencia anatel aneel anp licenca proibe proibicao norma controle preco', 4: 'inflacao juros selic copom banco central moeda dolar emissao divida fiscal', 5: 'salario minimo sindicato trabalho emprego jornada escala clt', 6: 'importacao tarifa exportacao comercio protecionismo camex gecex', 7: 'censura expressao redes fake news inquerito plataforma imprensa', 8: 'seguranca policia violencia armas', 9: 'escola educacao mec ensino universidade', 10: 'saude sus anvisa medico remedio hospital', 11: 'previdencia aposentadoria inss', 12: 'ambiente desmatamento carbono clima floresta', 13: 'tecnologia patente cripto bitcoin inteligencia artificial', 14: 'estatal monopolio concessao cade petrobras correios', 15: 'incoerencia defendeu votou contradicao promessa' };
function temaDaPauta(p) {
  const k = chaves(p.titulo_curto + ' ' + p.noticia.titulo + ' ' + p.tema_manual);
  let melhor = null, pontos = 0;
  for (const [n, pistas] of Object.entries(PISTAS)) {
    let s = emComum(k, chaves(pistas));
    if (n === '6' && k.has('impor')) s += 1;   // importação/importados pesa mais que "imposto"
    if (s > pontos) { pontos = s; melhor = n; }
  }
  const linha = melhor && TEMAS_MANUAL.find(l => l.startsWith(melhor + ' '));
  const extra = melhor && (MANUAL.split('OBJEÇÕES EXTRAS')[1] || '').split('\n').find(l => l.startsWith(melhor + ' '));
  return linha ? linha + (extra ? '\nObjeções extras: ' + extra : '') : '';
}
// rodapé da arte: veículos do fato central + data da notícia (montado pelo código; a IA errava a data)
function rodape(p, c) {
  const v = (((c.afirmacoes || [])[0] || {}).veiculos || []).slice(0, 3);
  const data = fmtData(new Date(p.noticia.data || Date.now()), { day: '2-digit', month: '2-digit', year: 'numeric' });
  return 'Fonte: ' + (v.length > 1 ? v.slice(0, -1).join(', ') + ' e ' + v[v.length - 1] : v[0] || p.noticia.veiculo) + ', ' + data;
}
// último slide do carrossel (CTA + logo): sempre montado pelo código, a partir do CTA
const semFinal = k => Object.assign({}, k, { slides: (k.slides || []).filter(x => !x.final) });
function fecharCarrossel(k) {
  k.slides = (k.slides || []).filter(x => !x.final);
  const cta = require('./cta').ctaDe(k);
  if (cta) k.slides.push({ titulo: cta, texto: '@jararacacorp', visual: 'Fundo amarelo #FEC901, CTA em preto (Anton) e logo grande.', final: true });
}
const pedeFormato = p => ehReel(p) ? "o 'roteiro' (3 a 5 blocos)" : p.formato === 'carrossel' ? "os 'slides' (4 a 7 telas, sem o slide de CTA)" : "a 'manchete' e a 'nota_visual'";
async function escrever(p, c) {
  const schema = schemaConteudo(p);
  const tema = temaDaPauta(p);
  const pedido = 'HOJE: ' + fmtData(new Date(), { day: '2-digit', month: '2-digit', year: 'numeric' }) + '\nFORMATO: ' + p.formato + '\nPAUTA: ' + p.titulo_curto + ' — ' + p.noticia.titulo + '\nTema do manual sugerido: ' + p.tema_manual
    + (tema ? '\n\nTEMA DO MANUAL MAIS PRÓXIMO (use o princípio, a objeção e o erro DESTE tema, escolhendo a objeção que mais combina com o caso; só troque de tema se outro for claramente melhor):\n' + tema : '')
    + '\n\nFATOS CHECADOS:\n' + listaFatos(c)
    + '\nLado A e Lado B documentados: ' + (temLadoAB(c) ? 'SIM' : 'NÃO (incoerencia_tipo = "não se aplica")')
    + '\nFalta confirmar: ' + (c.falta || 'nada') + '\nNão dá para afirmar: ' + (c.nao_da_para_afirmar || 'nada')
    + (p.instrucao_especial ? '\n\nESTE É UM ESPECIAL FIXO — esta instrução vale acima das outras sobre estrutura e tom (as regras de fatos continuam):\n' + p.instrucao_especial : '');
  const completo = k => ehReel(p) ? (k.roteiro || []).length >= 3 : p.formato === 'carrossel' ? (k.slides || []).length >= 3 : !!String(k.manchete || '').trim();
  let k = await gemini(SISTEMA_TEXTO(), pedido, schema, 0.7, 'Texto', cfg.modelo_texto);
  if (!completo(k)) {
    log('  texto incompleto para o formato ' + p.formato + ' — pedindo de novo');
    k = await gemini(SISTEMA_TEXTO(), pedido + '\n\nATENÇÃO: a resposta anterior veio sem o conteúdo do formato. Preencha obrigatoriamente ' + pedeFormato(p) + '.', schema, 0.7, 'Texto (2ª tentativa)', cfg.modelo_texto);
  }
  return k;
}

// ------------------------------------------------------------------ 5b. revisor final
function trocar(k, trecho, nova) {
  if (!trecho) return false;
  let achou = false;
  const re = new RegExp(String(trecho).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const t = s => { if (typeof s === 'string' && re.test(s)) { achou = true; re.lastIndex = 0; return s.replace(re, () => nova); } return s; };
  for (const c of ['gancho', 'legenda', 'cta', 'story', 'manchete', 'subtitulo', 'flagrante_ironico']) k[c] = t(k[c]);
  for (const b of (k.roteiro || [])) { b.fala = t(b.fala); b.tela = t(b.tela); }
  for (const x of (k.slides || [])) {
    x.titulo = t(x.titulo); x.texto = t(x.texto); x.destaque = t(x.destaque); x.antes = t(x.antes); x.depois = t(x.depois);
    for (const e of (x.etapas || [])) { e.quando = t(e.quando); e.o_que = t(e.o_que); }
  }
  for (const c of ['capa_numero', 'capa_numero_apoio', 'capa_doc_orgao', 'capa_doc_titulo', 'capa_doc_trecho']) k[c] = t(k[c]);
  return achou;
}
// escolherGancho = false na 2ª revisão (depois da correção automática): só confere o texto
async function revisar(p, c, k, escolherGancho) {
  const publicado = { gancho: k.gancho, legenda: k.legenda, cta: k.cta, story: k.story, enquete: k.enquete };
  if (k.flagrante_ironico) publicado.flagrante_ironico = k.flagrante_ironico;
  if (ehReel(p)) publicado.roteiro = (k.roteiro || []).map(b => ({ fala: b.fala, tela: b.tela }));
  else if (p.formato === 'carrossel') {
    publicado.slides = (k.slides || []).map(x => Object.assign({ titulo: x.titulo, texto: x.texto }, extrasDoSlide(x).length ? { extras: extrasDoSlide(x) } : {}));
    if (extrasDaCapa(k).length) publicado.capa = extrasDaCapa(k);
  }
  else { publicado.manchete = k.manchete; publicado.subtitulo = k.subtitulo; }
  const opcoes = [k.gancho].concat((k.ganchos_alternativos || []).slice(0, 2));
  const schema = { type: 'OBJECT', properties: {
    problemas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      trecho: { type: 'STRING' }, tipo: { type: 'STRING', enum: ['fato sem apoio', 'imprecisão', 'intenção atribuída', 'acusação velada', 'comparação enganosa', 'vida privada', 'post no ar', 'ortografia'] },
      motivo: { type: 'STRING' }, correcao: { type: 'STRING' } }, required: ['trecho', 'tipo', 'motivo', 'correcao'] } },
    melhor_gancho: { type: 'INTEGER' }, motivo_gancho: { type: 'STRING' }
  }, required: ['problemas', 'melhor_gancho', 'motivo_gancho'] };
  const r = await gemini(P.SYS_REVISOR, 'FATOS CHECADOS:\n' + listaFatos(c) + '\n\nTEXTO PARA PUBLICAR (JSON):\n' + JSON.stringify(publicado)
    + '\n\nOPÇÕES DE GANCHO:\n' + opcoes.map((g, i) => i + ') ' + g).join('\n'), schema, 0.1, 'Revisor', cfg.modelo_revisor);
  // O revisor só troca sozinho o que é objetivo (termo errado, acusação, vida privada) e sem número novo.
  // "Fato sem apoio", "intenção atribuída" e "comparação enganosa" ficam como SUGESTÃO: quem decide é o humano
  // (na rodada real, a troca automática apagou a ironia e colocou afirmações novas no lugar).
  const AUTOMATICO = ['imprecisão', 'acusação velada', 'vida privada', 'post no ar', 'ortografia'];
  const numerosOk = new Set(numerosDe(listaFatos(c)));
  const linhas = [];
  for (const x of (r.problemas || []).slice(0, 8)) {
    const semNumeroNovo = numerosDe(x.correcao).every(n => numerosOk.has(n) || numerosDe(x.trecho).includes(n));
    const ok = AUTOMATICO.includes(x.tipo) && semNumeroNovo && trocar(k, x.trecho, x.correcao);
    linhas.push((ok ? '✏️ corrigido' : '⚠️ revisar') + ' [' + x.tipo + '] "' + x.trecho + '"' + (ok ? ' → "' + x.correcao + '"' : ' — sugestão: "' + x.correcao + '"') + ' — ' + x.motivo);
  }
  if (escolherGancho === false) return linhas;
  const idx = Number(r.melhor_gancho);
  if (idx > 0 && idx < opcoes.length && opcoes[idx]) {
    const antigo = k.gancho; const novo = opcoes[idx];
    k.ganchos_alternativos = opcoes.filter((g, i) => i !== idx);
    if (ehReel(p) && k.roteiro && k.roteiro[0] && k.roteiro[0].fala.includes(antigo)) k.roteiro[0].fala = k.roteiro[0].fala.split(antigo).join(novo);
    k.gancho = novo;
    linhas.push('🪝 gancho trocado pela opção mais forte — ' + (r.motivo_gancho || ''));
  } else k.ganchos_alternativos = opcoes.slice(1);
  return linhas;
}

// ------------------------------------------------------------------ 6. travas do conteúdo
function contemCitacao(texto) {
  const t = ' ' + norm(texto) + ' ';
  return CITACOES.find(x => { const w = norm(x.frase).split(' '); for (let i = 0; i + 8 <= w.length; i++) if (t.includes(' ' + w.slice(i, i + 8).join(' ') + ' ')) return true; return false; });
}
// textos que o público LÊ (tela, slides, legenda…) e textos que o público OUVE (fala do Reel)
function textosDoPost(p, k) {
  const escritos = [k.gancho, k.legenda, k.cta, k.story].concat(k.enquete || []); const falas = [];
  if (ehReel(p)) (k.roteiro || []).forEach(b => { falas.push(b.fala); escritos.push(b.tela, ...textosDaCena(b.cena3d), ...(b.recortes || []).map(r => r.trecho)); });
  else if (p.formato === 'carrossel') { (k.slides || []).forEach(s => escritos.push(s.titulo, s.texto, ...extrasDoSlide(s))); escritos.push(...extrasDaCapa(k)); }
  else escritos.push(k.manchete, k.subtitulo);
  if (ehReel(p)) escritos.shift();   // no Reel, o gancho é falado (já está na fala do 1º bloco)
  return { escritos: escritos.filter(Boolean), falas: falas.filter(Boolean) };
}
// legenda que abre pela fonte ("Segundo o g1…", "No resumo da semana segundo…") ganha o gancho na 1ª linha;
// se o gancho já estava no meio do texto, ele sai de lá (não aparece duas vezes)
const COMECA_PELA_FONTE = /^\s*(?:no resumo da semana,?\s+)?(segundo|de acordo com|conforme)\b/i;
function abrirComGancho(k) {
  const leg = String(k.legenda || '').trim();
  const g = String(k.gancho || '').trim().replace(/^["“]|["”]$/g, '');
  if (!g || !COMECA_PELA_FONTE.test(leg)) return false;
  const i = leg.indexOf(g);
  const resto = (i >= 0 ? leg.slice(0, i) + leg.slice(i + g.length) : leg).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '').trim();
  k.legenda = (/[.!?…]$/.test(g) ? g : g + '.') + '\n\n' + resto;
  return true;
}
function travas(p, k, c) {
  const alertas = [];
  if (!String(k.citacao || '').trim()) k.citacao_tipo = 'nenhuma';   // citação vazia = sem citação
  if (ehReel(p)) k.citacao_tipo = 'nenhuma';                            // Reel: legenda curta, sem citação (análise de 27/11)
  if (p.formato === 'carrossel') fecharCarrossel(k);
  const proibidas = (cfg.palavras_proibidas || []).map(norm).filter(Boolean);
  const campos = { gancho: k.gancho, legenda: k.legenda, CTA: k.cta, story: k.story + ' ' + (k.enquete || []).join(' '), citação: k.citacao_tipo === 'literal' ? '' : k.citacao, flagrante: k.flagrante_ironico };
  if (ehReel(p)) (k.roteiro || []).forEach((b, i) => { campos['bloco ' + (i + 1)] = [b.fala, b.tela].concat(textosDaCena(b.cena3d)).join(' '); });
  else if (p.formato === 'carrossel') {
    (k.slides || []).forEach((s, i) => { campos['slide ' + (i + 1)] = [s.titulo, s.texto].concat(extrasDoSlide(s)).join(' '); });
    campos.capa = extrasDaCapa(k).join(' ');
  }
  else { campos.manchete = k.manchete; campos.subtítulo = k.subtitulo; }
  const achadas = [];
  for (const [onde, t] of Object.entries(campos)) for (const w of norm(t).split(' ')) if (proibidas.includes(w)) achadas.push('"' + w + '" (' + onde + ')');
  if (achadas.length) alertas.push('palavra proibida: ' + [...new Set(achadas)].join(', '));
  // v15.0: frases batidas ("a conta sobra pra você"…) deixam todo post igual — viram alerta e o robô reescreve
  const batidas = frasesBatidas(campos);
  if (batidas.length) alertas.push('frase batida: ' + batidas.join(', ') + ' — troque por um deboche específico deste caso');
  const segundos = (String(k.legenda || '').match(/\b(segundo|de acordo com|conforme)\b/gi) || []).length;
  if (!p.instrucao_especial && String(k.legenda || '').trim() && !/\?\s*$/.test(String(k.legenda).trim())) alertas.push('legenda não termina com pergunta ao leitor (os comentários vêm dela)');
  if (segundos > 2) alertas.push('legenda com ' + segundos + ' "segundo…": parece matéria de jornal; nomeie as fontes no máximo 2 vezes');
  // a 1ª linha da legenda é o que aparece no feed: começar por "Segundo o…" desperdiça o gancho (análise de 27/11).
  // v12.1: o aviso não bastava (9 de 12 posts de 24/11 a 01/12 saíram assim) — o código põe o gancho na frente sozinho
  abrirComGancho(k);
  if (COMECA_PELA_FONTE.test(String(k.legenda || ''))) alertas.push('legenda começa pela fonte ("Segundo…"): a 1ª frase tem de ser o gancho; a fonte vem depois');
  if (palavras(k.gancho) > 10) alertas.push('gancho com ' + palavras(k.gancho) + ' palavras (máx. 10)');
  if (!LINHAS.includes(k.linha)) alertas.push('linha inválida: ' + k.linha);
  if (!String(k.cta || '').trim()) alertas.push('sem CTA');
  if ((k.enquete || []).filter(Boolean).length !== 2) alertas.push('a enquete do story precisa de exatamente 2 opções');
  // citação
  k.citacaoExibida = k.citacao_tipo === 'nenhuma' ? '' : String(k.citacao || '').trim();
  if (k.citacao_tipo === 'literal') {
    const q = norm(String(k.citacao).replace(/—.*$/, ''));
    const achou = (q.split(' ').length >= 6 && CITACOES.find(x => norm(x.frase).includes(q) || q.includes(norm(x.frase)))) || contemCitacao(k.citacao);
    if (!achou) alertas.push('citação literal NÃO bate com o Manual (troque por uma da lista ou use paráfrase)');
    else k.citacaoExibida = '"' + achou.frase + '" — ' + achou.autor;
  } else if (k.citacao_tipo === 'parafrase') {
    const literal = contemCitacao(k.citacao);
    if (literal) { k.citacao_tipo = 'literal'; k.citacaoExibida = '"' + literal.frase + '" — ' + literal.autor; }
    else {
      if (/["“”]/.test(k.citacao || '')) alertas.push('paráfrase com aspas (tire as aspas)');
      if (!/na linha de/i.test(k.citacao || '')) alertas.push('paráfrase sem "na linha de Autor"');
    }
  }
  const { escritos, falas } = textosDoPost(p, k);
  const copiada = contemCitacao(escritos.concat(falas).join(' . '));
  if (copiada) alertas.push('o texto copia trecho da citação de ' + copiada.autor.split(',')[0] + ' fora do campo de citação');
  // formato
  let corpo;
  if (ehReel(p)) {
    const rot = k.roteiro || [];
    const seg = Math.round(rot.reduce((s, b) => s + palavras(b.fala), 0) / 2.5);
    if (!rot.length) alertas.push('roteiro vazio');
    else {
      // especiais têm outra duração (Bote 60–90 s, Quanto custa? 10–20 s…): vem em p.duracao
      const [dmin, dmax] = (p.duracao && p.duracao.length === 2) ? p.duracao
        : p.formato === 'youtube_longo' ? [20, 9e9] : (Array.isArray(cfg.reel_duracao) && cfg.reel_duracao.length === 2 ? cfg.reel_duracao : [15, 25]);
      if (seg < dmin || seg > dmax) alertas.push('duração estimada ' + seg + 's (referência: ' + dmin + '–' + dmax + 's)');
    }
    rot.forEach(b => { if (palavras(b.tela) > 6) alertas.push('texto na tela longo: "' + b.tela + '"'); });
    if (falas.some(f => /\d/.test(String(f).replace(/\[TRECHO REAL[^\]]*\]/gi, '')))) alertas.push('fala com algarismo: na narração, escreva os números por extenso (a voz de IA lê melhor)');
    corpo = ['🎙️ ROTEIRO (~' + seg + 's) — vídeo entregue SEM áudio; a voz é gerada a partir da fala'].concat(rot.map(b => b.tempo + ' | 🗣 ' + b.fala + ' | 📺 ' + b.tela + (b.visual ? ' | 🎨 ' + b.visual : '')));
    // v14.0: Reel 3D — o dono vê as cenas antes de aprovar (as mesmas que o vídeo vai usar, já conferidas)
    const pautaFake = { formato: p.formato, conteudo: k };
    if (R3D.usar3d(pautaFake, cfg)) { const ctx3d = R3D.contextoDaPauta({ checagem: c, pauta: p }, cfg); corpo.push('🧊 REEL 3D (bonecos de blocos):', ...R3D.resumoCenas(rot, ctx3d.numeros, ctx3d)); }
  } else if (p.formato === 'carrossel') {
    const s = k.slides || [];
    if (s.length < 5 || s.length > 10) alertas.push('carrossel com ' + s.length + ' slides (o certo é de 5 a 10)');
    s.forEach((x, i) => {
      if (x.final) return;
      if (palavras(x.titulo) > 10) alertas.push('título do slide ' + (i + 1) + ' longo (' + palavras(x.titulo) + ' palavras; até ~8)');
      if (palavras(x.texto) > 36) alertas.push('texto do slide ' + (i + 1) + ' longo (' + palavras(x.texto) + ' palavras; até ~30)');
    });
    const capaTxt = k.capa === 'numero' ? '🔢 capa de número: ' + (k.capa_numero || '—') + ' — ' + (k.capa_numero_apoio || '')
      : k.capa === 'documento' ? '📄 capa de documento: ' + [k.capa_doc_orgao, k.capa_doc_titulo].filter(Boolean).join(' · ') + ' — "' + (k.capa_doc_trecho || '') + '"' : '📷 capa com foto';
    const tipoTxt = x => x.tipo === 'numero' ? ' [número: ' + (x.destaque || '—') + ']' : x.tipo === 'promessa' ? ' [prometeram: ' + (x.antes || '—') + ' × fizeram: ' + (x.depois || '—') + ']'
      : x.tipo === 'linha' ? ' [linha do tempo: ' + (x.etapas || []).map(e => e.quando + ' — ' + e.o_que).join(' → ') + ']' : x.tipo === 'pra_voce' ? ' [pra você: ' + (x.destaque || '—') + ']' : '';
    corpo = ['🗂️ SLIDES (4:5 · 1080×1350) · ' + capaTxt].concat(s.map((x, i) => (i + 1) + ') ' + String(x.titulo).toUpperCase() + ' — ' + x.texto + (x.final ? '' : tipoTxt(x)) + (x.visual ? '\n   🎨 ' + x.visual : '')));
  } else {
    if (!k.manchete) alertas.push('imagem sem título');
    else if (palavras(k.manchete) > 10) alertas.push('título da imagem longo (' + palavras(k.manchete) + ' palavras; até ~8)');
    if (palavras(k.subtitulo) > 24) alertas.push('texto de apoio da imagem longo (' + palavras(k.subtitulo) + ' palavras; até ~20)');
    corpo = ['🖼️ IMAGEM (4:5 · 1080×1350)', 'Título: ' + (k.manchete || '—')].concat(k.subtitulo ? ['Apoio: ' + k.subtitulo] : [], k.nota_visual ? ['🎨 ' + k.nota_visual] : []);
  }
  // incoerência só com Lado A e Lado B documentados
  if (k.incoerencia_tipo && k.incoerencia_tipo !== 'não se aplica' && !temLadoAB(c)) alertas.push('cobra incoerência sem Lado A e Lado B documentados (use "não se aplica" e critique o ato)');
  travasExtras(p, k, c, alertas);
  // 30/12/2026: prejuízo de banco ou empresa pública não é "privado" (J261229-1, BRB)
  const pub = require('./publico'), erradas = pub.prejuizoPrivado(k, [p.titulo_curto, (p.noticia || {}).titulo].concat(c.afirmacoes.map(a => a.texto)).filter(Boolean).join(' . '));
  if (erradas.length) alertas.push(pub.alerta(erradas));
  if (c.afirmacoes.some(a => a.status === 'FONTE ÚNICA')) alertas.push('há fato de FONTE ÚNICA: só pode aparecer atribuído ("segundo…")');
  if (c.afirmacoes.some(a => a.status === 'DIVERGENTE')) alertas.push('há número DIVERGENTE entre veículos: confira se o texto não usa a versão em disputa');
  if (c.status_atual === 'REVERTIDO OU SUSPENSO') alertas.push('a medida foi REVERTIDA OU SUSPENSA segundo as matérias: confira se o texto não a trata como se estivesse valendo');
  return { alertas, corpo };
}
function frasesBatidas(campos) {
  const lista = (cfg.frases_batidas || []).map(norm).filter(Boolean);
  const achadas = [];
  for (const [onde, t] of Object.entries(campos)) { const n = ' ' + norm(t) + ' '; for (const f of lista) if (n.includes(' ' + f + ' ')) achadas.push('"' + f + '" (' + onde + ')'); }
  return [...new Set(achadas)];
}
const naoCorrigivel = a => /FONTE ÚNICA|DIVERGENTE|REVERTIDA/.test(a);
// números: todo número ESCRITO precisa estar nos fatos checados (a fala do Reel é por extenso e fica com o revisor)
const POR_EXTENSO = /\b(onze|doze|treze|catorze|quatorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos)\b/;
const numerosDe = t => (String(t || '').match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')).map(n => String(parseFloat(n)));
const JARGAO = ['aparato estatal', 'meios e fins', 'praxeolog', 'intervencionis', 'coercitiv', 'expropria', 'consumidores liquidos', 'pagadores liquidos', 'expansao fiduciaria', 'custo de oportunidade', 'crowding out'];
function travasExtras(p, k, c, alertas) {
  const { escritos, falas } = textosDoPost(p, k);
  // na pauta sob encomenda o "título" saiu do pedido (não de um veículo): só os números dos fatos checados valem
  const permitidos = new Set(numerosDe(listaFatos(c) + ' ' + (p.noticia.encomenda ? '' : p.noticia.titulo)).concat([String(new Date().getFullYear())]));
  const fora = [...new Set(escritos.flatMap(numerosDe))].filter(n => parseFloat(n) > 10 && !permitidos.has(n));
  if (fora.length) alertas.push('número que não está nos fatos checados: ' + fora.join(', ') + ' (use só números dos fatos, sem arredondar)');
  const extenso = escritos.map(t => norm(t).match(POR_EXTENSO)).filter(Boolean).map(m => m[0]);
  if (extenso.length) alertas.push('número por extenso no texto escrito ("' + [...new Set(extenso)].join('", "') + '"): na tela, nos slides e na legenda use algarismos');
  // "segundo o g1" só vale se o g1 estiver entre os veículos da checagem
  const checados = new Set(c.afirmacoes.flatMap(a => a.veiculos || []).map(norm));
  const errados = new Set();
  for (const t of escritos.concat(falas)) for (const m of String(t).matchAll(/segundo (?:o|a|os|as)\s+([^.;:\n]{2,60})/gi))
    for (const nome of m[1].split(/,| e /)) { const v = [...CONHECIDOS].find(k => norm(k) === norm(nome.replace(/^\s*(o|a|os|as)\s+/i, ''))); if (v && !checados.has(norm(v))) errados.add(v); }
  if (errados.size) alertas.push('atribui fato a veículo que não está na checagem: ' + [...errados].join(', ') + ' (cite só veículos da lista dos fatos)');
  const jg = JARGAO.filter(j => escritos.concat(falas).some(t => norm(t).includes(j)));
  if (jg.length) alertas.push('jargão no texto público: ' + jg.join(', ') + ' (fale como o povo na fila do pão)');
}

// ------------------------------------------------------------------ 7. pauta completa
function blocoChecagem(c) {
  const L = ['🔎 CHECAGEM (Tavily + Gemini, regras no código)'];
  for (const a of c.afirmacoes) L.push((ICONE[a.status] || '•') + ' ' + a.texto + ' — ' + a.status + ((a.veiculos || []).length ? ' (' + a.veiculos.join(', ') + ')' : '') + (a.fontes.length ? ' [' + a.fontes.join('][') + ']' : ''));
  if (c.envolve_politico && (documentado(c.lado_a) || documentado(c.lado_b))) { L.push('🅰️ Lado A: ' + c.lado_a); L.push('🅱️ Lado B: ' + c.lado_b); }
  if (c.ato_oficial) L.push('🏛️ Ato: ' + c.ato_oficial);
  L.push('📍 Status atual: ' + (c.status_atual || 'NÃO DÁ PARA SABER') + (c.revisar_vespera ? ' — REVISAR NA VÉSPERA: ' + c.revisar_vespera : ''));
  if (c.nao_da_para_afirmar) L.push('🚫 Não dá para afirmar: ' + c.nao_da_para_afirmar);
  L.push('⚠️ Falta: ' + (c.falta || 'nada'));
  if (c.ajustes && c.ajustes.length) L.push('🛡️ Ajustes do código: ' + c.ajustes.join('; '));
  return L;
}
const blocoFontes = (p, materias) => ['', '🔗 MATÉRIAS', '[0] Notícia original — ' + p.noticia.link].concat((materias || []).map(m => '[' + m.n + '] ' + (m.oficial ? '📜 OFICIAL ' : '') + m.dominio + ' — ' + m.url));
// legenda final: fatos + ironia (da IA), depois a citação e o CTA (montados pelo código)
const legendaFinal = k => [String(k.legenda || '').trim(), k.citacaoExibida, require('./cta').ctaDe(k)].filter(Boolean).join('\n\n');
// parecer (Etapa 5): ✅ conferido pelo robô · ⚠️ tem alerta · 👤 só você consegue conferir
function checklist(p, c, k, alertas, revisao) {
  const tem = re => alertas.some(a => re.test(a));
  const pend = re => revisao.some(l => l.startsWith('⚠️') && re.test(l));
  const m = (ruim, txt, extra) => (ruim ? '⚠️ ' : '✅ ') + txt + (ruim && extra ? ' — ' + extra : '');
  return ['🧾 PARECER',
    m(false, 'formato: ' + (FORMATOS[p.formato] || p.formato)),
    m(tem(/não está nos fatos|FONTE ÚNICA|DIVERGENTE/) || pend(/fato sem apoio|imprecisão/), 'fatos e números checados com fonte'),
    m(pend(/comparação enganosa/), 'sem comparação enganosa'),
    m(c.status_atual !== 'EM VIGOR' || !!c.revisar_vespera, 'status atual da medida', c.status_atual + (c.revisar_vespera ? '; revisar na véspera' : '')),
    '👤 tema e princípio certos para o caso (' + (p.tema_manual || '?') + ')',
    m(!LINHAS.includes(k.linha), 'linha do dia: ' + k.linha),
    m(tem(/palavra proibida|jargão/) || pend(/acusação velada|intenção atribuída|vida privada/), 'sem termo de risco, imputação, intenção ou vida privada'),
    m(tem(/citação|paráfrase/), 'citação ' + (k.citacao_tipo === 'nenhuma' ? '(nenhuma)' : 'conferida com o Manual')),
    m(tem(/sem CTA/), 'CTA único'),
    k.incoerencia_tipo && k.incoerencia_tipo !== 'não se aplica' ? m(tem(/Lado A e Lado B/), 'incoerência com Lado A e Lado B documentados') : '➖ módulo incoerência: não se aplica',
    '👤 visual dentro da identidade (a arte ainda não foi gerada)'];
}

// cartão (04/12/2026, versão A escolhida pelo Igor): o resumo que vai no topo da mensagem; o resto fica recolhido em "Detalhes"
function cartao(p, c, k, alertas, pautaId) {
  const fato = k.cartao_aconteceu || ((c.afirmacoes || [])[0] || {}).texto || p.noticia.titulo;
  const roteiro = !!(p.noticia && p.noticia.roteiro);
  const L = ['🐍 PAUTA ' + pautaId + ' · ' + (FORMATOS[p.formato] || (p.formato === 'youtube_longo' ? '▶️ Vídeo longo do YouTube' : p.formato)) + (roteiro ? '' : ' · nota ' + p.nota + '/10'), '',
    '📌 TEMA: ' + (k.cartao_tema || p.titulo_curto),
    '📰 O QUE ACONTECEU: ' + String(fato).replace(/\s*\[\d+\]/g, '')];
  if (k.cartao_debate) L.push('💬 O QUE VAMOS DEBATER: ' + k.cartao_debate);
  if (k.cartao_lado) L.push('🎯 NOSSO LADO: ' + k.cartao_lado);
  L.push('🪝 GANCHO: "' + k.gancho + '"', '');
  if (c.status_atual === 'REVERTIDO OU SUSPENSO') L.push('🚨 Segundo as matérias, a medida foi revertida ou suspensa.');
  else if (c.status_atual && c.status_atual !== 'EM VIGOR') L.push('⚠️ ' + (c.status_atual === 'AINDA NÃO VALE' ? 'Ainda não vale' : 'Status: ' + c.status_atual) + (c.revisar_vespera ? '. Antes de publicar: ' + c.revisar_vespera.charAt(0).toLowerCase() + c.revisar_vespera.slice(1) : ''));
  for (const a of alertas || []) L.push('⚠️ ' + a);
  L.push((roteiro ? '✍️ Roteiro seu, sem checagem' : '✅ Checado') + ' · IA: ' + String(k.veredito || '?').toLowerCase());
  return L.join('\n');
}

async function produzir(p, ordem, pautaId) {
  // pesquisa + checagem
  let materias = prepararTexto(await pesquisarPauta(p));
  if (!materias.length) return { ok: false, motivo: 'a busca não encontrou matérias sobre o fato' };
  let c = await checar(p, materias);
  ({ c, materias } = await reforcarChecagem(p, c, materias));
  if (c.veredito !== 'PASSA') return { ok: false, motivo: c.motivo };
  // ato oficial
  const oficial = await acharOficial(p, c).catch(() => null);
  if (oficial) {
    oficial.oficial = true; materias = numerar(materias.concat([oficial]));
    c.afirmacoes[0].fontes.push(oficial.n);
  }
  return redigir(p, ordem, pautaId, c, materias, oficial);
}
// 2ª metade do caminho (texto → revisor → travas → mensagem), com os fatos JÁ checados.
// Separada em 24/12/2026: os Reels tirados do vídeo longo (robo/cortes.js) entram aqui, sem pesquisar de novo.
async function redigir(p, ordem, pautaId, c, materias, oficial) {
  const cab = ['🐍 JARARACA · ' + hoje() + ' · PAUTA ' + ordem + ' · nota ' + p.nota + '/10', 'ID: ' + pautaId,
    (FORMATOS[p.formato] || (p.formato === 'youtube_longo' ? '▶️ Vídeo longo do YouTube' : p.formato)) + (p.formato_motivo ? ' — ' + p.formato_motivo : '') + (p.segundo_formato ? ' (2ª opção: ' + p.segundo_formato + ')' : ''),
    p.titulo_curto, '📰 ' + p.noticia.titulo + ' — ' + p.noticia.veiculo, ''];
  if (c.status_atual === 'REVERTIDO OU SUSPENSO') cab.push('🚨 ATENÇÃO: segundo as matérias, a medida foi revertida ou suspensa.', '');
  if (oficial) cab.push('📜 Fonte oficial conferida: ' + oficial.dominio + ' — ' + oficial.titulo, '');
  let k;
  try { k = await escrever(p, c); }
  catch (e) { return { ok: false, erro: true, motivo: 'a checagem passou, mas a IA falhou ao escrever (' + e.message + ')' }; }
  let revisao = [];
  try { revisao = await revisar(p, c, k); } catch (e) { revisao = ['⚠️ revisor falhou: ' + e.message]; }
  let { alertas, corpo } = travas(p, k, c);
  let notaCorrecao = '';
  const corrigiveis = alertas.filter(a => !naoCorrigivel(a));
  if (corrigiveis.length) {
    try {
      log('  travas acharam ' + corrigiveis.length + ' problema(s) — pedindo correção');
      const novo = await gemini(SISTEMA_TEXTO(),
        'FORMATO: ' + p.formato + '\nFATOS CHECADOS:\n' + listaFatos(c) + '\n\nCONTEÚDO ATUAL (JSON):\n' + JSON.stringify(semFinal(k)) +
        '\n\nCORRIJA SOMENTE estes problemas e mantenha todo o resto igual:\n- ' + corrigiveis.join('\n- '),
        schemaConteudo(p), 0.4, 'Correção', cfg.modelo_texto);
      const k2 = Object.assign({}, k, novo, { ganchos_alternativos: k.ganchos_alternativos });
      const r2 = travas(p, k2, c);
      const depois = r2.alertas.filter(a => !naoCorrigivel(a)).length;
      if (depois < corrigiveis.length) {
        k = k2; notaCorrecao = '🔧 Corrigido automaticamente: ' + corrigiveis.filter(a => !r2.alertas.includes(a)).join('; ');
        // o texto mudou: passa de novo pelo revisor (sem trocar o gancho) e pelas travas
        try { revisao = revisao.concat((await revisar(p, c, k, false)).map(l => l + ' (2ª revisão)')); } catch (e) { revisao.push('⚠️ 2ª revisão falhou: ' + e.message); }
        ({ alertas, corpo } = travas(p, k, c));
      }
    } catch (e) { log('  correção automática falhou:', e.message); }
  }
  const lido = await redatorFinal(p, c, k);
  ({ alertas, corpo } = lido); revisao = revisao.concat(lido.notas);
  const incoerencia = k.incoerencia_tipo && k.incoerencia_tipo !== 'não se aplica'
    ? ['', '🎯 INCOERÊNCIA (' + k.incoerencia_tipo + ')', 'Factual: ' + (k.flagrante_factual || '—'), 'Irônica: ' + (k.flagrante_ironico || '—')] : [];
  const msg = cab.concat(blocoChecagem(c), [
    '', '🧭 Linha: ' + k.linha + ' — ' + k.linha_motivo,
    '📚 Princípio: ' + k.principio,
    '   Onde liberais divergem: ' + (k.divergencia || '—'),
    '   Contra: ' + k.contra + ' → ' + k.rebatida,
    '   Evitar: ' + k.evitar
  ], k.aviso_angulo ? ['📐 Ângulo: ' + k.aviso_angulo] : [], incoerencia, [
    '', '🪝 Gancho: ' + k.gancho,
    '   Alternativas: ' + ((k.ganchos_alternativos || []).filter(Boolean).join(' / ') || '—'), ''
  ], corpo, [
    '', '✍️ LEGENDA (com citação e CTA):', legendaFinal(k),
    '', '📱 STORY: ' + k.story + ' — Enquete: ' + ((k.enquete || []).filter(Boolean).join(' / ') || '—'),
    '🏷️ Rodapé da arte: ' + rodape(p, c),
    '', '🧐 REVISOR:' + (revisao.length ? '\n' + revisao.join('\n') : ' ✅ nada a corrigir'),
    '🛡️ TRAVAS: ' + (alertas.length ? '⚠️ ' + alertas.join(' | ') : '✅ nenhum alerta') + (notaCorrecao ? '\n' + notaCorrecao : ''),
    ''
  ], checklist(p, c, k, alertas, revisao), [
    '', '⚖️ VEREDITO DA IA: ' + k.veredito + ' — ' + k.veredito_motivo + (alertas.length ? ' (revise os alertas)' : ''),
    'Nada foi publicado: material para a sua aprovação.'
  ], blocoFontes(p, materias));
  return { ok: true, msg: msg.join('\n'), cartao: cartao(p, c, k, alertas, pautaId), k, c, materias, alertas, revisao };
}

// ------------------------------------------------------------------ redator final (29/12/2026, robo/redator.js) [motor]
// Última leitura do texto pronto: conserta português e frase sem sentido, trecho por trecho, sem mexer no deboche nem em número.
// O que contradiz os fatos vira alerta (aqui quem decide é o editor, no Telegram).
async function redatorFinal(p, c, k) {
  const rd = require('./redator'), copia = x => JSON.parse(JSON.stringify(x));
  if (!rd.ligado(cfg)) return Object.assign(travas(p, k, c), { notas: [] });
  const x = await rd.passar(k, { cfg, log, fatos: listaFatos(c), travas: k2 => travas(p, copia(k2), c).alertas,
    ia: (sistema, pedido, esquema) => gemini(sistema, pedido, esquema, 0, 'Redator final', cfg.modelo_revisor) });
  const t = travas(p, k, c);
  return { alertas: t.alertas.concat(x.graves), corpo: t.corpo,
    notas: x.feitas.map(f => '✍️ redator final: "' + f.antes.slice(0, 80) + '" → "' + f.depois.slice(0, 80) + '"').concat(x.avisos.map(a => 'ℹ️ ' + a)) };
}

// correção automática das travas (a mesma das pautas diárias), reaproveitada pelos especiais:
// pede à IA para corrigir SÓ os alertas corrigíveis e fica com a versão nova se ela tiver menos alertas
async function corrigirTravas(p, c, k) {
  let { alertas, corpo } = travas(p, k, c);
  const corrigiveis = alertas.filter(a => !naoCorrigivel(a));
  if (!corrigiveis.length) return { k, alertas, corpo, nota: '' };
  try {
    const novo = await gemini(SISTEMA_TEXTO(),
      'FORMATO: ' + p.formato + '\nFATOS CHECADOS:\n' + listaFatos(c) + '\n\nCONTEÚDO ATUAL (JSON):\n' + JSON.stringify(semFinal(k)) +
      '\n\nCORRIJA SOMENTE estes problemas e mantenha todo o resto igual:\n- ' + corrigiveis.join('\n- '), schemaConteudo(p), 0.4, 'Correção', cfg.modelo_texto);
    const k2 = Object.assign({}, k, novo, { ganchos_alternativos: k.ganchos_alternativos });
    const r2 = travas(p, k2, c);
    if (r2.alertas.filter(a => !naoCorrigivel(a)).length < corrigiveis.length)
      return { k: k2, alertas: r2.alertas, corpo: r2.corpo, nota: '🔧 Corrigido automaticamente: ' + corrigiveis.filter(a => !r2.alertas.includes(a)).join('; ') };
  } catch (e) { log('  correção automática falhou:', e.message); }
  return { k, alertas, corpo, nota: '' };
}

// ------------------------------------------------------------------ 5c. reescrita sob instrução (v2.9)
// Recebe a pauta já salva em pautas/<id>.json e uma instrução do editor (um dos atalhos abaixo
// ou uma frase escrita no Telegram) e devolve o texto reescrito, já passado pelas travas.
// A checagem NÃO é refeita: os fatos, as fontes e o rodapé continuam os mesmos — só o texto muda.
const INSTRUCOES = {
  curto: 'Deixe tudo mais curto e seco: corte adjetivo, repetição e rodeio. A manchete e os títulos dos slides têm de caber em uma linha, e a legenda deve perder pelo menos um terço do tamanho. Mantenha o mesmo fato, o mesmo número e o mesmo princípio.',
  acido: 'Suba o tom: mais deboche e mais graça. Troque explicação por detalhe concreto do caso, use outra arma da lista ACIDEZ (falsa boa notícia, elogio falso, tradução, exagero óbvio), e faça a punchline específica deste caso, com cara de print. Nada de frase batida ("a conta sobra pra você", "com o seu dinheiro"). Continua proibido imputar crime ou dizer que alguém mentiu, roubou ou é corrupto — ataque o ato, a fala e o privilégio ("incoerente", "defendeu X e votou Y"). Nada de vida privada nem de família.',
  formato: 'Reescreva o conteúdo para o novo formato, aproveitando os mesmos fatos checados e o mesmo princípio.'
};
// atalho do botão → instrução; 'livre' é a frase que o editor escreveu
const instrucaoDe = (atalho, livre) => atalho === 'livre' ? String(livre || '').trim().slice(0, 400) : INSTRUCOES[atalho];
const outroFormato = f => (f === 'carrossel' ? 'imagem' : 'carrossel');   // alterna só entre os dois que viram arte

async function reescrever(salva, instrucao, novoFormato) {
  if (!String(instrucao || '').trim()) throw new Error('instrução vazia');
  const base = salva.pauta || {};
  const p = { formato: novoFormato || salva.formato, titulo_curto: base.titulo_curto, noticia: base.noticia || {},
    tema_manual: base.tema_manual || '', nota: base.nota, duracao: base.duracao };   // duracao: especiais (Bote 60–90 s…)
  const c = salva.checagem || {};
  const k0 = salva.conteudo || {};
  const pedido = 'FORMATO: ' + p.formato + (novoFormato ? ' (o texto atual foi escrito para ' + salva.formato + ': refaça para o novo formato)' : '')
    + '\nPAUTA: ' + p.titulo_curto + ' — ' + (p.noticia.titulo || '')
    + '\n\nFATOS CHECADOS (não mude nenhum, não acrescente outro):\n' + listaFatos(c)
    + '\nNão dá para afirmar: ' + (c.nao_da_para_afirmar || 'nada')
    + '\n\nTEXTO ATUAL (JSON):\n' + JSON.stringify(semFinal(k0))
    + '\n\nINSTRUÇÃO DO EDITOR — reescreva o texto obedecendo a ela e mantendo tudo o mais igual:\n' + instrucao
    + '\n\nRegras que a instrução não revoga: nenhum número, data, nome, autor ou citação fora dos fatos acima e do manual; '
    + 'nenhuma imputação de crime; preencha obrigatoriamente ' + pedeFormato(p) + '.';
  let k = await gemini(SISTEMA_TEXTO(), pedido, schemaConteudo(p), 0.6, 'Reescrita', cfg.modelo_texto);
  // o que a IA não devolver fica como estava (ex.: ganchos alternativos, citação)
  k = Object.assign({}, k0, k);
  delete k.citacaoExibida;   // travas remonta a partir do manual
  const { alertas, corpo } = await redatorFinal(p, c, k);
  return { k, alertas, corpo, formato: p.formato };
}

// ------------------------------------------------------------------ pautas em arquivo + botões (Fase 2)
const DIR_PAUTAS = path.join(RAIZ, 'pautas');
const botoesPauta = id => ({ inline_keyboard: [[
  { text: '✅ Aprovar', callback_data: 'ap|' + id },
  { text: '✏️ Ajustar', callback_data: 'aj|' + id },
  { text: '🗑 Descartar', callback_data: 'de|' + id }],
  [{ text: '👁 Ver prévia (não aprova)', callback_data: 'pv|' + id }]] });   // v15.1
// próximo número livre do dia: maior "-N" existente + 1 (nomes = arquivos da pasta de pautas)
// Pautas sob encomenda (/pauta, robo/encomenda.js) usam a faixa a partir de 51 (J261203-51, -52…): elas rodam
// em paralelo com o diário e os especiais, e com faixas separadas os números nunca colidem.
const ENCOMENDA_BASE = 50;
function proximoNumero(nomes, prefixo, encomenda) {
  const re = new RegExp('^' + prefixo + '-(\\d+)\\.json$');
  const naFaixa = n => encomenda ? n > ENCOMENDA_BASE : n <= ENCOMENDA_BASE;
  return nomes.reduce((max, n) => { const m = re.exec(n); return m && naFaixa(Number(m[1])) ? Math.max(max, Number(m[1])) : max; }, encomenda ? ENCOMENDA_BASE : 0) + 1;
}

// A pauta sob encomenda não grava memoria.json (roda em paralelo com o diário e brigaria no salvamento).
// Por isso a rodada do dia lê as encomendas recentes das pautas salvas e bloqueia o assunto delas também.
function lembrarEncomendas(memoria, dir = DIR_PAUTAS) {
  const limite = Date.now() - (cfg.memoria_dias || 5) * 86400000;
  let n = 0;
  const nomes = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  for (const nome of nomes.filter(a => /^J\d{6}-\d+\.json$/.test(a))) {
    let d; try { d = JSON.parse(fs.readFileSync(path.join(dir, nome), 'utf8')); } catch (e) { continue; }
    const noticia = (d && d.pauta && d.pauta.noticia) || {};
    if (!d.encomenda || !noticia.chave || memoria[noticia.chave] || !(Date.parse(d.criado) >= limite)) continue;
    lembrar(memoria, { titulo_curto: d.pauta.titulo_curto, noticia });
    n++;
  }
  if (n) log('encomendas recentes lembradas na memória: ' + n);
  return n;
}

function salvarPauta(id, p, r, ids, extra) {
  fs.mkdirSync(DIR_PAUTAS, { recursive: true });
  const dados = {
    id, status: 'pendente', versao: 1, criado: new Date().toISOString(), formato: p.formato,
    pauta: { titulo_curto: p.titulo_curto, nota: p.nota, noticia: p.noticia, tema_manual: p.tema_manual || '' },
    checagem: r.c, alertas: r.alertas || [], revisao: r.revisao || [],
    materias: (r.materias || []).map(m => ({ n: m.n, dominio: m.dominio, titulo: m.titulo, url: m.url, data: m.data || '', oficial: !!m.oficial })),
    conteudo: r.k, telegram: { message_ids: ids },
    historico: [{ ts: new Date().toISOString(), acao: 'criado' }]
  };
  Object.assign(dados, extra || {});   // campos a mais (ex.: "encomenda" da pauta sob encomenda)
  fs.writeFileSync(path.join(DIR_PAUTAS, id + '.json'), JSON.stringify(dados, null, 2) + '\n');
}

// ------------------------------------------------------------------ rodadas (v13.1)
// Duas rodadas por dia (6h08 → notícia das 12h; 14h07 → notícia das 19h), 1 pauta cada (config pautas_por_rodada).
// A da tarde não roda em dia de especial: o especial ocupa as 19h. Puro, testável: recebe as pautas lidas do disco.
const diaBR = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
function resumoDoDia(pautas, agora = new Date()) {
  const { vagaGuardadaDoEspecial } = require('./cliques');
  const dia = diaBR(agora);
  const vivas = (pautas || []).filter(p => p && p.status !== 'descartado');
  const especial = vivas.some(p => p.especial && p.especial !== 'youtube' && p.formato !== 'youtube_longo'
    && [p.agendado, vagaGuardadaDoEspecial(p, new Date(Date.parse(diaBR(agora) + 'T00:00:00-03:00')))].some(q => q && diaBR(new Date(q)) === dia));
  const deHoje = vivas.filter(p => !p.especial && !p.encomenda && p.criado && diaBR(new Date(p.criado)) === dia);
  return { especial, reels: deHoje.filter(ehReel).length + (especial ? 1 : 0) };
}
const ehRodadaDaTarde = (agora = new Date()) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23' }).format(agora)) >= 12;
function pautasNoDisco() {
  try { return fs.readdirSync(DIR_PAUTAS).filter(n => /^J\d{6}-\d+\.json$/.test(n)).map(n => { try { return JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, n), 'utf8')); } catch (e) { return null; } }).filter(Boolean); }
  catch (e) { return []; }
}

// ------------------------------------------------------------------ principal
// v13.4 (11/12/2026): o cron do GitHub chegava 9 a 17 h atrasado. Quem dispara agora é o Worker da Cloudflare
// (repository_dispatch "diario", com a rodada), na hora certa; o cron do GitHub fica de reserva.
// Rodada de reserva (schedule) que chega mais de 3 h atrasada não roda, e nenhuma rodada automática roda duas vezes.
// O manual (botão Run workflow) roda sempre.
const HORA_RODADA = { manha: [9, 8], tarde: [17, 7] };   // UTC, igual aos crons do Worker e do workflow
// workerAtivo: o Worker já disparou alguma rodada nas últimas 48 h. Enquanto ele não estiver ligado (wrangler deploy),
// a reserva do GitHub roda mesmo atrasada — melhor tarde do que nunca.
function rodadaAgendada(origem, rodada, agora = new Date(), feitas = {}, workerAtivo = true) {
  const r = HORA_RODADA[rodada] ? rodada : (ehRodadaDaTarde(agora) ? 'tarde' : 'manha');
  const [h, m] = HORA_RODADA[r];
  let alvo = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), h, m);
  if (alvo > agora.getTime() + 30 * 60000) alvo -= 86400000;   // a hora da rodada ainda não chegou hoje: é a de ontem
  const atrasoH = (agora.getTime() - alvo) / 3600000;
  const chave = diaBR(new Date(alvo)) + '-' + r;
  const auto = origem === 'schedule' || origem === 'repository_dispatch';
  const pular = origem === 'schedule' && atrasoH > 3 && workerAtivo ? 'o agendamento do GitHub chegou ' + atrasoH.toFixed(1) + ' h atrasado'
    : auto && feitas[chave] ? 'a rodada ' + chave + ' já foi feita (' + String(feitas[chave]).slice(11, 16) + ' UTC)' : null;
  return { rodada: r, chave, atrasoH, pular };
}
// 21/12/2026: 1 vídeo por dia (config rodadas: [tarde]). O Worker continua chamando de manhã; quem ignora é o robô.
// Puro, testável. Lista vazia ou sem nenhum nome conhecido = todas ligadas (um erro de digitação não para o canal).
function rodadaLigada(rodada, lista) {
  const l = [].concat(lista || []).map(x => String(x).trim().toLowerCase()).filter(x => HORA_RODADA[x]);
  return !l.length || l.includes(rodada);
}
async function principal() {
  if (CITACOES.length < 20) throw new Error('manual.txt sem a lista de citações');
  const memoria = lerMemoria();
  const origem = process.env.ORIGEM || 'manual';
  const workerAtivo = Date.parse(memoria._worker || '') > Date.now() - 48 * 3600000;
  const ag = rodadaAgendada(origem, process.env.RODADA, new Date(), memoria._rodadas || {}, workerAtivo);
  if (ag.pular) { log('rodada pulada: ' + ag.pular); return; }
  if (origem !== 'manual' && !rodadaLigada(ag.rodada, cfg.rodadas)) { log('rodada pulada: a da ' + ag.rodada + ' está desligada (config.yml → rodadas)'); return; }
  memoria._rodadas = Object.fromEntries(Object.entries(memoria._rodadas || {}).filter(([k]) => k >= diaBR(new Date(Date.now() - 7 * 86400000))));
  memoria._rodadas[ag.chave] = new Date().toISOString();
  if (origem === 'repository_dispatch') memoria._worker = new Date().toISOString();
  salvarMemoria(memoria);
  log('rodada ' + ag.chave + ' (' + origem + (ag.atrasoH > 0.2 ? ', ' + ag.atrasoH.toFixed(1) + ' h depois do horário' : '') + ')');
  const tarde = ag.rodada === 'tarde';
  const dia = resumoDoDia(pautasNoDisco());
  if (tarde && dia.especial && cfg.pautas_por_rodada) { log('rodada da tarde pulada: hoje o especial ocupa as ' + (cfg.horario_especiais || 19) + 'h'); return; }
  lembrarEncomendas(memoria);   // assunto pedido pelo /pauta não volta na rodada do dia
  const { candidatos } = await coletar(memoria);
  if (!candidatos.length) { await telegram('🐍 Jararaca ' + hoje() + ': nenhuma notícia nova nas fontes hoje.'); return; }
  const triadas = await triagem(candidatos, memoria);
  if (!triadas.length) { await telegram('🐍 Jararaca ' + hoje() + ': nenhuma pauta forte hoje (' + candidatos.length + ' notícias analisadas).'); return; }
  const prefixo = 'J' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: '2-digit', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '');
  // IDs continuam do que o dia já tem (rodada manual + automática no mesmo dia não podem colidir)
  // o MAIOR número já usado, não a contagem: com um buraco (ex.: -1 e -3) a contagem repetiria o -3
  const jaNoDia = proximoNumero(fs.existsSync(DIR_PAUTAS) ? fs.readdirSync(DIR_PAUTAS) : [], prefixo) - 1;
  const meta = cfg.pautas_por_rodada || cfg.pautas_por_dia || 2;
  const maxChecar = cfg.pautas_candidatas || 8;
  let entregues = 0, checadas = 0, reels = 0; const barradas = [];
  // v13.0/13.1: pelo menos X Reel(s) por dia. Com rodadas, quem garante é a última do dia (a da tarde; em dia de especial,
  // o especial já é o Reel). Sem rodadas (pautas_por_rodada vazio), vale para a rodada única.
  const ultimaDoDia = !cfg.pautas_por_rodada || tarde;
  const reelsMin = ultimaDoDia ? Math.max(0, Math.min(meta, (Number(cfg.reels_por_dia) || 0) - (cfg.pautas_por_rodada ? dia.reels : 0))) : 0;
  // prepara as candidatas em blocos de 4 (só gasta IA com as que forem necessárias)
  for (let i = 0; i < Math.min(triadas.length, maxChecar) && entregues < meta; i += 4) {
    const bloco = await prepararPautas(triadas.slice(i, Math.min(i + 4, maxChecar))).catch(e => { log('preparar pautas falhou:', e.message); return []; });
    for (const p of bloco) {
      if (entregues >= meta) break;
      if ((memoria._temas || []).some(t => mesmoAssunto(p.titulo_curto + ' ' + p.noticia.titulo, t.t))) { log('pulei (mesmo assunto de pauta já entregue): ' + p.titulo_curto); continue; }
      checadas++;
      log('candidata ' + checadas + ' (nota ' + p.nota + '): ' + p.titulo_curto + ' [' + p.formato + ']');
      // faltam tantas vagas quantos Reels: esta sai em Reel (o vídeo vai a Instagram, Facebook, TikTok e Shorts)
      if (reelsMin - reels >= meta - entregues && !ehReel(p) && formatosPermitidos().includes('reel_narrado')) {
        log('  formato trocado para reel_narrado (reels_por_dia: ' + reelsMin + ')');
        p.formato_motivo = 'Reel do dia (reels_por_dia) — a IA tinha sugerido ' + p.formato; p.segundo_formato = p.formato; p.formato = 'reel_narrado';
      }
      const pautaId = prefixo + '-' + (jaNoDia + entregues + 1);
      let r;
      try { r = await produzir(p, entregues + 1, pautaId); }
      catch (e) { r = { ok: false, erro: true, motivo: 'erro inesperado: ' + e.message }; }
      if (r.ok) { entregues++; if (ehReel(p)) reels++; lembrar(memoria, p); const ids = await telegram(r.msg, botoesPauta(pautaId), r.cartao); salvarPauta(pautaId, p, r, ids); }
      else {
        // barrada na checagem: fica de fora só por algumas horas. Erro de IA/busca: não guarda nada (pode voltar na próxima rodada).
        if (!r.erro) lembrarBarrada(memoria, p);
        log('  ' + (r.erro ? 'erro: ' : 'barrada: ') + r.motivo);
        barradas.push((r.erro ? '⚠️ ' : '• ') + p.titulo_curto + ' (nota ' + p.nota + ') — ' + String(r.motivo || '').slice(0, 200) + '\n  ' + p.noticia.link);
      }
      salvarMemoria(memoria);
    }
  }
  const min = Math.round((Date.now() - CONTA.inicio) / 60000);
  log('resumo: ' + entregues + ' entregue(s) de ' + checadas + ' checada(s) · ' + min + ' min'
    + (barradas.length ? '\n' + barradas.join('\n') : ''));
  // v12.5 (pedido do dono): o resumo diário saiu do Telegram. Só chega aviso quando algo deu errado.
  const aviso = avisoDoDia(hoje(), entregues, barradas);
  if (aviso) await telegram(aviso);
  log('pronto.', JSON.stringify(CONTA));
}

// aviso do fim da rodada (puro): erro técnico (IA/busca fora do ar) ou nenhuma pauta entregue. Dia normal: null.
// As linhas de "barradas" começam com "⚠️ " quando foi erro técnico e com "• " quando a checagem barrou.
function avisoDoDia(data, entregues, barradas) {
  const todas = barradas || [];
  const erros = todas.filter(b => b.startsWith('⚠️'));
  if (!erros.length && entregues > 0) return null;
  if (entregues) return '⚠️ Jararaca ' + data + ': ' + entregues + ' pauta(s) entregue(s), mas ' + erros.length + ' candidata(s) com erro técnico:\n' + erros.join('\n');
  return '⚠️ Jararaca ' + data + ': nenhuma pauta entregue hoje.'
    + (todas.length ? '\nNão entregues (• barrada na checagem · ⚠️ erro técnico):\n' + todas.join('\n') : '');
}

if (require.main === module) {
  principal().catch(async e => {
    console.error(e);
    try { await telegram('⚠️ Robô Jararaca ' + hoje() + ' falhou: ' + e.message + '\nVeja os detalhes em GitHub → Actions.'); } catch (e2) {}
    process.exit(1);
  });
}
module.exports = { ehConfiavel, schemaConteudo, emPortugues, textosDoPost, principal, avisoDoDia, travas, checar, aplicarRegras, grupoVeiculo, nomeVeiculo, rodape, coletar, relevantes, mesmoAssunto, triagem, chaves, legendaFinal, checklist, aplicarGrupos,
  reescrever, instrucaoDe, outroFormato, INSTRUCOES, proximoNumero, resumoDoDia, ehRodadaDaTarde, datasDoCalendario, rodadaAgendada, rodadaLigada,
  // usados pela pauta sob encomenda (robo/encomenda.js)
  produzir, redigir, chaves, formatosPermitidos, lerMemoria, lembrarEncomendas, ENCOMENDA_BASE, FORMATOS, chave, host,
  // usados pelos especiais (robo/especiais.js)
  listaFatos, gemini, telegram, cartao, blocosDetalhes, schemaConteudo, corrigirTravas, redatorFinal, SISTEMA_TEXTO, salvarPauta, botoesPauta, revisar, fmtData, DIR_PAUTAS, numerosDe, cfg };
