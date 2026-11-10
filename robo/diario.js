// 🐍 Robô diário do Jararaca
// Fluxo: notícias → Gemini escolhe pautas → Tavily pesquisa → Gemini checa → código confere
//        → Gemini escreve → travas → Telegram. Nada é publicado: tudo vai para aprovação humana.
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { SYS_PAUTA, SYS_CHECA, SYS_CONTEUDO, SYS_REVISOR } = require('./prompts');

const RAIZ = path.join(__dirname, '..');
const cfg = yaml.load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8'));
const MANUAL = fs.readFileSync(path.join(RAIZ, 'manual.txt'), 'utf8');
const ARQ_MEMORIA = path.join(RAIZ, 'memoria.json');
const CITACOES = (MANUAL.split('CITAÇÕES LITERAIS PERMITIDAS')[1] || '').split('\n')
  .map(l => { const m = l.match(/^\d+\.\s+"(.+)"\s+—\s+(.+)$/); return m ? { frase: m[1], autor: m[2] } : null; })
  .filter(Boolean);
const LINHAS = ['liberal clássico', 'minarquista', 'libertário', 'ancap'];
const FORMATOS = { reel_trecho: '🎬 Reel com trecho real (você encaixa o trecho)', reel_narrado: '🎙️ Reel narrado', carrossel: '🗂️ Carrossel', imagem: '🖼️ Imagem única' };
// redes sociais e agregadores não contam como veículo de imprensa
const FORA_DA_BUSCA = ['tavily.com', 'instagram.com', 'facebook.com', 'fb.com', 'reddit.com', 'x.com', 'twitter.com', 'tiktok.com', 'youtube.com', 'threads.net', 'threads.com', 'linkedin.com', 'kwai.com', 'pinterest.com', 'telegram.me', 't.me', 'whatsapp.com', 'news.google.com', 'msn.com'];
const ICONE = { 'CONFIRMADO': '✅', 'FONTE ÚNICA': '🟡', 'NÃO ENCONTRADO': '❔', 'OPINIÃO': '💭' };

// ------------------------------------------------------------------ utilidades
const segredo = k => { const v = (process.env[k] || '').trim(); if (!v) throw new Error('Segredo ' + k + ' não configurado (Settings → Secrets and variables → Actions).'); return v; };
const dormir = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log('[' + new Date().toISOString().slice(11, 19) + ']', ...a);
const fmtData = (d, op) => new Intl.DateTimeFormat('pt-BR', Object.assign({ timeZone: 'America/Sao_Paulo' }, op)).format(d);
const hoje = () => fmtData(new Date(), { day: '2-digit', month: '2-digit' });
const palavras = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return '?'; } };

async function buscar(url, opcoes = {}, tempo = 60000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), tempo);
  try { return await fetch(url, Object.assign({}, opcoes, { signal: c.signal })); } finally { clearTimeout(t); }
}

// ------------------------------------------------------------------ memória (pautas já usadas)
function lerMemoria() { try { return JSON.parse(fs.readFileSync(ARQ_MEMORIA, 'utf8')) || {}; } catch (e) { return {}; } }
function salvarMemoria(m) {
  const limite = Date.now() - (cfg.memoria_dias || 5) * 86400000;
  for (const k of Object.keys(m)) if (!k.startsWith('_') && m[k] < limite) delete m[k];
  m._temas = (m._temas || []).filter(t => t.ts >= limite);
  fs.writeFileSync(ARQ_MEMORIA, JSON.stringify(m, null, 2) + '\n');
}

// ------------------------------------------------------------------ Telegram
async function telegram(texto) {
  const partes = []; let atual = '';
  for (const l of String(texto).split('\n')) {
    if (atual && (atual + '\n' + l).length > 3900) { partes.push(atual); atual = l; } else atual = atual ? atual + '\n' + l : l;
  }
  if (atual) partes.push(atual);
  for (let i = 0; i < partes.length; i++) {
    const text = i ? '(continuação ' + (i + 1) + '/' + partes.length + ')\n' + partes[i] : partes[i];
    for (let t = 1; t <= 3; t++) {
      try {
        const r = await buscar('https://api.telegram.org/bot' + segredo('TELEGRAM_TOKEN') + '/sendMessage', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: segredo('TELEGRAM_CHAT_ID'), text, link_preview_options: { is_disabled: true } })
        }, 30000);
        const j = await r.json();
        if (j.ok) break;
        throw new Error('Telegram: ' + (j.description || r.status));
      } catch (e) { if (t === 3) throw e; await dormir(3000 * t); }
    }
  }
}

// ------------------------------------------------------------------ Gemini
async function gemini(sistema, pedido, schema, temperatura, rotulo) {
  const body = {
    systemInstruction: { parts: [{ text: sistema }] },
    contents: [{ role: 'user', parts: [{ text: pedido }] }],
    generationConfig: { temperature: temperatura, responseMimeType: 'application/json', responseSchema: schema }
  };
  let ultimo = '';
  for (let t = 1; t <= 4; t++) {
    await dormir((cfg.pausa_ia_seg || 4) * 1000);  // respeita o limite por minuto da cota grátis
    let r;
    try {
      r = await buscar('https://generativelanguage.googleapis.com/v1beta/models/' + cfg.modelo + ':generateContent', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': segredo('GEMINI_API_KEY') }, body: JSON.stringify(body)
      }, 300000);
    } catch (e) { ultimo = 'sem conexão/tempo esgotado (' + e.message + ')'; await dormir(15000 * t); continue; }
    if (r.ok) {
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
    if ([429, 500, 502, 503, 504].includes(r.status) && t < 4) { log(rotulo, 'tentativa', t, 'falhou:', r.status, '— esperando'); await dormir(20000 * t); continue; }
    break;
  }
  throw new Error(rotulo + ': ' + ultimo);
}

// ------------------------------------------------------------------ 1. coleta de notícias
const dec = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n)).replace(/\s+/g, ' ').trim();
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
        todas.push({ titulo, link, data, veiculo, chave: chave(titulo) });
      }
    } catch (e) { falhas.push(f.nome); }
  }));
  todas.sort((a, b) => b.data - a.data);
  const vistos = new Set(); const candidatos = [];
  for (const n of todas) {
    if (vistos.has(n.chave) || memoria[n.chave]) continue;
    vistos.add(n.chave); candidatos.push(n);
    if (candidatos.length >= cfg.max_candidatos) break;
  }
  candidatos.forEach((c, i) => { c.id = i + 1; });
  log('notícias lidas:', todas.length, '| candidatas:', candidatos.length, '| fontes com falha:', falhas.join(', ') || 'nenhuma');
  return { candidatos, falhas };
}

// ------------------------------------------------------------------ 2. escolha de pautas
async function escolherPautas(candidatos, temasRecentes) {
  const lista = candidatos.map(c => '[' + c.id + '] (' + c.veiculo + ', ' + fmtData(new Date(c.data), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ') ' + c.titulo).join('\n');
  const schema = { type: 'OBJECT', properties: { pautas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    id: { type: 'INTEGER' }, titulo_curto: { type: 'STRING' }, tema_manual: { type: 'STRING' },
    formato: { type: 'STRING', enum: Object.keys(FORMATOS) },
    busca: { type: 'STRING' }, foto: { type: 'STRING' }, nota: { type: 'INTEGER' }
  }, required: ['id', 'titulo_curto', 'tema_manual', 'formato', 'busca', 'foto', 'nota'] } } }, required: ['pautas'] };
  const usadas = (temasRecentes || []).map(t => '- ' + t.t).join('\n');
  const qtd = cfg.pautas_candidatas || cfg.pautas_por_dia;
  const r = await gemini(SYS_PAUTA, 'Escolha as ' + qtd + ' melhores pautas (ou menos, se não houver boas). Ordene da mais forte para a mais fraca.'
    + (usadas ? '\n\nASSUNTOS JÁ USADOS NOS ÚLTIMOS DIAS (NÃO repita o mesmo assunto, mesmo que a manchete seja de outro veículo ou tenha outro título):\n' + usadas : '')
    + '\n\nMANCHETES:\n' + lista, schema, 0.4, 'Escolha de pautas');
  const porId = new Map(candidatos.map(c => [c.id, c])); const usados = new Set();
  return (r.pautas || []).filter(p => porId.has(Number(p.id)) && !usados.has(Number(p.id)) && usados.add(Number(p.id)))
    .sort((a, b) => (b.nota || 0) - (a.nota || 0)).slice(0, qtd)
    .map(p => Object.assign({}, p, { noticia: porId.get(Number(p.id)) }));
}

// ------------------------------------------------------------------ 3. pesquisa (Tavily)
// sites oficiais (fonte primária)
const OFICIAIS = ['in.gov.br', 'gov.br', 'planalto.gov.br', 'camara.leg.br', 'senado.leg.br', 'congressonacional.leg.br', 'stf.jus.br', 'stj.jus.br', 'tse.jus.br', 'tcu.gov.br', 'bcb.gov.br', 'cnj.jus.br'];
const limpa = t => String(t || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_>|`]+/g, ' ').replace(/\s+/g, ' ').trim();
async function pesquisar(consulta, oficial, avancada) {
  const corpo = oficial
    ? { query: String(consulta).slice(0, 380), topic: 'general', time_range: 'month', max_results: 5, search_depth: 'basic', include_answer: false, include_raw_content: true, include_domains: OFICIAIS }
    : { query: String(consulta).slice(0, 380), topic: 'news', days: cfg.dias_busca, max_results: 8, search_depth: avancada ? 'advanced' : 'basic', include_answer: false, include_raw_content: true, exclude_domains: FORA_DA_BUSCA };
  const r = await buscar('https://api.tavily.com/search', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + segredo('TAVILY_API_KEY') }, body: JSON.stringify(corpo)
  }, 90000);
  if (!r.ok) throw new Error('Tavily: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json();
  return (j.results || []).filter(x => x && x.url && !FORA_DA_BUSCA.some(d => host(x.url) === d || host(x.url).endsWith('.' + d))).map(x => ({
    titulo: x.title || '', url: x.url, dominio: host(x.url), data: x.published_date || '', oficial: !!oficial,
    trecho: limpa(x.content).slice(0, 900), completo: limpa(x.raw_content).slice(0, 5000)
  }));
}

// pesquisa com a consulta da IA; se vier menos de 2 veículos, tenta de novo com a própria manchete
// só aproveita matérias que falam do mesmo assunto da manchete (pelo menos 2 palavras importantes em comum)
const VAZIAS = new Set('para pela pelo pelos pelas com sem sobre entre apos ante como mais menos muito pode podem deve devem esta este essa esse isso aquele aquela governo brasil diz dizem apos ainda sera serao ser foi sao tem ter vai vao que qual quais quando onde porque uma umas uns dos das nos nas aos'.split(' '));
const chaves = t => new Set(norm(t).split(' ').filter(w => w.length >= 4 && !VAZIAS.has(w)));
function relevantes(lista, manchete) {
  const k = chaves(manchete);
  return lista.filter(m => { const t = chaves(m.titulo + ' ' + m.trecho); let n = 0; for (const w of k) if (t.has(w)) n++; return n >= Math.min(2, k.size); });
}
async function pesquisarPauta(p) {
  const manchete = p.noticia.titulo;
  const juntar = (a, b) => { const urls = new Set(a.map(m => m.url)); return a.concat(b.filter(m => !urls.has(m.url))); };
  let lista = relevantes(await pesquisar(p.busca || manchete, false, cfg.busca_avancada !== false), manchete);
  if (new Set(lista.map(m => m.dominio)).size < 2) {
    log('busca fraca (' + lista.length + ' matérias relevantes) — tentando com a manchete');
    lista = juntar(lista, relevantes(await pesquisar(manchete, false, false).catch(() => []), manchete));
  }
  lista = lista.slice(0, 7);
  let oficiais = [];
  if (cfg.busca_oficial !== false) {
    oficiais = relevantes(await pesquisar(p.busca || manchete, true).catch(e => { log('busca oficial falhou:', e.message); return []; }), manchete).slice(0, 3);
    log('fontes oficiais encontradas:', oficiais.map(m => m.dominio).join(', ') || 'nenhuma');
  }
  lista = juntar(lista, oficiais);
  // texto completo só das primeiras matérias de imprensa e das oficiais (o resto vai com o trecho)
  let completas = 0;
  for (const m of lista) { if (m.oficial || completas < (cfg.materias_texto_completo || 3)) { if (!m.oficial) completas++; } else m.completo = ''; }
  return lista.map((m, i) => Object.assign(m, { n: i + 1 }));
}

// ------------------------------------------------------------------ 4. checagem + travas da checagem
async function checar(p, materias) {
  const texto = materias.map(m => '[' + m.n + '] ' + (m.oficial ? 'OFICIAL ' : '') + m.dominio + (m.data ? ' (' + m.data + ')' : '') + ' — ' + m.titulo + '\n' + (m.completo || m.trecho)).join('\n\n');
  const schema = { type: 'OBJECT', properties: {
    afirmacoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      texto: { type: 'STRING' }, status: { type: 'STRING', enum: ['CONFIRMADO', 'FONTE ÚNICA', 'NÃO ENCONTRADO', 'OPINIÃO'] },
      fontes: { type: 'ARRAY', items: { type: 'INTEGER' } } }, required: ['texto', 'status', 'fontes'] } },
    envolve_politico: { type: 'BOOLEAN' }, lado_a: { type: 'STRING' }, lado_b: { type: 'STRING' },
    falta: { type: 'STRING' }, veredito: { type: 'STRING', enum: ['PASSA', 'NÃO PUBLICAR'] }, motivo: { type: 'STRING' }
  }, required: ['afirmacoes', 'envolve_politico', 'lado_a', 'lado_b', 'falta', 'veredito', 'motivo'] };
  const c = await gemini(SYS_CHECA, 'PAUTA: ' + p.noticia.titulo + ' (' + p.noticia.veiculo + ')\nAssunto: ' + p.titulo_curto + '\n\nMATÉRIAS ENCONTRADAS:\n' + texto, schema, 0.1, 'Checagem');
  // trava 1: CONFIRMADO só com 2 veículos diferentes
  const dom = new Map(materias.map(m => [m.n, m.dominio])); const ajustes = [];
  for (const a of (c.afirmacoes || [])) {
    a.fontes = [...new Set((a.fontes || []).filter(n => dom.has(n)))];
    const veiculos = new Set(a.fontes.map(n => dom.get(n))).size;
    if (a.status === 'CONFIRMADO' && veiculos < 2) { a.status = veiculos === 1 ? 'FONTE ÚNICA' : 'NÃO ENCONTRADO'; ajustes.push('rebaixei "' + a.texto.slice(0, 50) + '…" (só ' + veiculos + ' veículo)'); }
    if (a.status === 'FONTE ÚNICA' && veiculos === 0) a.status = 'NÃO ENCONTRADO';
  }
  // trava 2: sem nada confirmado, não passa
  const confirmadas = (c.afirmacoes || []).filter(a => a.status === 'CONFIRMADO').length;
  if (!confirmadas && c.veredito === 'PASSA') {
    c.veredito = 'NÃO PUBLICAR'; c.motivo = 'Nenhuma afirmação confirmada por 2 veículos. ' + (c.motivo || ''); ajustes.push('veredito trocado para NÃO PUBLICAR');
  }
  // trava 3: fato central (1ª afirmação) confirmado + pelo menos 2 confirmações → passa, mesmo que a IA tenha travado por opinião na manchete
  const central = (c.afirmacoes || [])[0];
  if (c.veredito === 'NÃO PUBLICAR' && central && central.status === 'CONFIRMADO' && confirmadas >= 2) {
    ajustes.push('a IA sugeriu NÃO PUBLICAR ("' + String(c.motivo || '').slice(0, 120) + '"), mas o fato central está confirmado: segue para o texto — avalie o motivo');
    c.veredito = 'PASSA';
  }
  c.ajustes = ajustes;
  return c;
}

// ------------------------------------------------------------------ 5. conteúdo
const listaFatos = c => c.afirmacoes.map(a => '- [' + a.status + '] ' + a.texto + (a.fontes.length ? ' (matérias ' + a.fontes.join(', ') + ')' : '')).join('\n')
  + (c.envolve_politico ? '\nLado A: ' + c.lado_a + '\nLado B: ' + c.lado_b : '');
function schemaConteudo(p) {
  const schema = { type: 'OBJECT', properties: {
    linha: { type: 'STRING', enum: LINHAS }, linha_motivo: { type: 'STRING' },
    principio: { type: 'STRING' }, contra: { type: 'STRING' }, rebatida: { type: 'STRING' }, evitar: { type: 'STRING' },
    gancho: { type: 'STRING' },
    roteiro: { type: 'ARRAY', items: { type: 'OBJECT', properties: { tempo: { type: 'STRING' }, fala: { type: 'STRING' }, tela: { type: 'STRING' } }, required: ['tempo', 'fala', 'tela'] } },
    slides: { type: 'ARRAY', items: { type: 'OBJECT', properties: { titulo: { type: 'STRING' }, texto: { type: 'STRING' } }, required: ['titulo', 'texto'] } },
    manchete: { type: 'STRING' }, subtitulo: { type: 'STRING' }, legenda: { type: 'STRING' }, story: { type: 'STRING' },
    citacao_tipo: { type: 'STRING', enum: ['literal', 'parafrase', 'nenhuma'] }, citacao: { type: 'STRING' },
    veredito: { type: 'STRING', enum: ['APROVÁVEL', 'AJUSTAR', 'NÃO PUBLICAR'] }, veredito_motivo: { type: 'STRING' }
  }, required: ['linha', 'linha_motivo', 'principio', 'contra', 'rebatida', 'evitar', 'gancho', 'legenda', 'story', 'citacao_tipo', 'citacao', 'veredito', 'veredito_motivo'] };
  // campos obrigatórios conforme o formato (antes, a IA às vezes deixava o carrossel sem slides)
  const reel = p.formato === 'reel_trecho' || p.formato === 'reel_narrado';
  if (reel) { schema.required.push('roteiro'); schema.properties.roteiro.minItems = 4; }
  else if (p.formato === 'carrossel') { schema.required.push('slides'); schema.properties.slides.minItems = 4; schema.properties.slides.maxItems = 6; }
  else schema.required.push('manchete');
  return schema;
}
async function escrever(p, c) {
  const schema = schemaConteudo(p);
  const reel = p.formato === 'reel_trecho' || p.formato === 'reel_narrado';
  const pedido = 'FORMATO: ' + p.formato + '\nPAUTA: ' + p.titulo_curto + ' — ' + p.noticia.titulo + '\nTema do manual sugerido: ' + p.tema_manual + '\n\nFATOS CHECADOS:\n' + listaFatos(c) + '\nFalta confirmar: ' + (c.falta || 'nada');
  const completo = k => reel ? (k.roteiro || []).length >= 3 : p.formato === 'carrossel' ? (k.slides || []).length >= 3 : !!String(k.manchete || '').trim();
  let k = await gemini(SYS_CONTEUDO + '\n\n=== MANUAL JARARACA ===\n' + MANUAL, pedido, schema, 0.7, 'Conteúdo');
  if (!completo(k)) {
    log('conteúdo incompleto para o formato ' + p.formato + ' — pedindo de novo');
    k = await gemini(SYS_CONTEUDO + '\n\n=== MANUAL JARARACA ===\n' + MANUAL,
      pedido + '\n\nATENÇÃO: a resposta anterior veio sem o conteúdo do formato. Preencha obrigatoriamente ' + (reel ? "o 'roteiro' (4 a 8 blocos)" : p.formato === 'carrossel' ? "os 'slides' (4 a 6 telas)" : "a 'manchete'") + '.',
      schema, 0.7, 'Conteúdo (2ª tentativa)');
  }
  return k;
}

// ------------------------------------------------------------------ 5b. revisor final (IA independente)
// aplica uma troca de texto em qualquer campo publicado
function trocar(k, trecho, nova) {
  if (!trecho) return false;
  const t = s => typeof s === 'string' && s.includes(trecho) ? s.split(trecho).join(nova) : s;
  let achou = false;
  const marca = (antes, depois) => { if (antes !== depois) achou = true; return depois; };
  for (const c of ['gancho', 'legenda', 'story', 'manchete', 'subtitulo']) k[c] = marca(k[c], t(k[c]));
  for (const b of (k.roteiro || [])) { b.fala = marca(b.fala, t(b.fala)); b.tela = marca(b.tela, t(b.tela)); }
  for (const x of (k.slides || [])) { x.titulo = marca(x.titulo, t(x.titulo)); x.texto = marca(x.texto, t(x.texto)); }
  return achou;
}
async function revisar(p, c, k) {
  const reel = p.formato === 'reel_trecho' || p.formato === 'reel_narrado';
  const publicado = { gancho: k.gancho, legenda: k.legenda, story: k.story };
  if (reel) publicado.roteiro = k.roteiro; else if (p.formato === 'carrossel') publicado.slides = k.slides; else { publicado.manchete = k.manchete; publicado.subtitulo = k.subtitulo; }
  const schema = { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    trecho: { type: 'STRING' }, tipo: { type: 'STRING', enum: ['fato sem apoio', 'imprecisão', 'intenção atribuída', 'acusação velada', 'vida privada'] },
    motivo: { type: 'STRING' }, correcao: { type: 'STRING' } }, required: ['trecho', 'tipo', 'motivo', 'correcao'] } } }, required: ['problemas'] };
  const r = await gemini(SYS_REVISOR, 'FATOS CHECADOS:\n' + listaFatos(c) + '\n\nTEXTO PARA PUBLICAR (JSON):\n' + JSON.stringify(publicado), schema, 0.1, 'Revisor');
  const linhas = [];
  for (const x of (r.problemas || []).slice(0, 8)) {
    const ok = trocar(k, x.trecho, x.correcao);
    linhas.push((ok ? '✏️ corrigido' : '⚠️ revisar') + ' [' + x.tipo + '] "' + x.trecho + '" → "' + x.correcao + '" — ' + x.motivo);
  }
  return linhas;
}

// ------------------------------------------------------------------ 6. travas do conteúdo
function travas(p, k, c) {
  const alertas = [];
  const proibidas = (cfg.palavras_proibidas || []).map(norm).filter(Boolean);
  // só confere o que vai ser publicado neste formato
  const reel = p.formato === 'reel_trecho' || p.formato === 'reel_narrado';
  const campos = { gancho: k.gancho, legenda: k.legenda, story: k.story, citação: k.citacao };
  if (reel) (k.roteiro || []).forEach((b, i) => { campos['bloco ' + (i + 1)] = b.fala + ' ' + b.tela; });
  else if (p.formato === 'carrossel') (k.slides || []).forEach((s, i) => { campos['slide ' + (i + 1)] = s.titulo + ' ' + s.texto; });
  else { campos.manchete = k.manchete; campos.subtítulo = k.subtitulo; }
  const achadas = [];
  for (const [onde, t] of Object.entries(campos)) for (const w of norm(t).split(' ')) if (proibidas.includes(w)) achadas.push('"' + w + '" (' + onde + ')');
  if (achadas.length) alertas.push('palavra proibida: ' + [...new Set(achadas)].join(', '));
  if (palavras(k.gancho) > 10) alertas.push('gancho com ' + palavras(k.gancho) + ' palavras (máx. 10)');
  if (!LINHAS.includes(k.linha)) alertas.push('linha inválida: ' + k.linha);
  k.citacaoExibida = k.citacao || '—';
  if (k.citacao_tipo === 'literal') {
    const q = norm(String(k.citacao).replace(/—.*$/, ''));
    const achou = q.split(' ').length >= 6 && CITACOES.find(x => norm(x.frase).includes(q) || q.includes(norm(x.frase)));
    if (!achou) alertas.push('citação literal NÃO bate com o Manual (troque por uma da lista ou use paráfrase)');
    else k.citacaoExibida = '"' + achou.frase + '" — ' + achou.autor;  // mostra a frase exata do Manual, com autor e obra
  }
  // citação copiada na legenda sem atribuição
  const leg = ' ' + norm(k.legenda) + ' ';
  const copiada = CITACOES.find(x => { const w = norm(x.frase).split(' '); for (let i = 0; i + 8 <= w.length; i++) if (leg.includes(' ' + w.slice(i, i + 8).join(' ') + ' ')) return true; return false; });
  if (copiada) alertas.push('a legenda copia trecho da citação de ' + copiada.autor.split(',')[0] + ' sem atribuir');
  k.legendaCopiada = !!copiada;
  if (k.citacao_tipo === 'parafrase') {
    // "paráfrase" que na verdade é a frase literal do Manual: mostra como citação, com aspas e autor
    const cq = ' ' + norm(k.citacao) + ' ';
    const literal = CITACOES.find(x => { const w = norm(x.frase).split(' '); for (let i = 0; i + 8 <= w.length; i++) if (cq.includes(' ' + w.slice(i, i + 8).join(' ') + ' ')) return true; return false; });
    if (literal) { k.citacao_tipo = 'literal'; k.citacaoExibida = '"' + literal.frase + '" — ' + literal.autor; }
    else {
      if (/["“”]/.test(k.citacao || '')) alertas.push('paráfrase com aspas (tire as aspas)');
      if (!/na linha de/i.test(k.citacao || '')) alertas.push('paráfrase sem "na linha de Autor"');
    }
  }
  let corpo;
  if (p.formato === 'reel_trecho' || p.formato === 'reel_narrado') {
    const rot = k.roteiro || [];
    const seg = Math.round(rot.reduce((s, b) => s + palavras(b.fala), 0) / 2.5);
    if (!rot.length) alertas.push('roteiro vazio');
    else if (seg < 20 || seg > 45) alertas.push('duração estimada ' + seg + 's (ideal 20–45s)');
    rot.forEach(b => { if (palavras(b.tela) > 6) alertas.push('texto na tela longo: "' + b.tela + '"'); });
    corpo = ['🎙️ ROTEIRO (~' + seg + 's)'].concat(rot.map(b => b.tempo + ' | 🗣 ' + b.fala + ' | 📺 ' + b.tela));
  } else if (p.formato === 'carrossel') {
    const s = k.slides || [];
    if (s.length < 3) alertas.push('carrossel com poucas telas');
    corpo = ['🗂️ SLIDES'].concat(s.map((x, i) => (i + 1) + ') ' + String(x.titulo).toUpperCase() + ' — ' + x.texto));
  } else {
    if (!k.manchete) alertas.push('imagem sem manchete');
    corpo = ['🖼️ IMAGEM', 'Manchete: ' + (k.manchete || '—')].concat(k.subtitulo ? ['Subtítulo: ' + k.subtitulo] : []);
  }
  if (c.afirmacoes.some(a => a.status === 'FONTE ÚNICA')) alertas.push('há fato de FONTE ÚNICA: só pode aparecer atribuído ("segundo…")');
  return { alertas, corpo };
}

// ------------------------------------------------------------------ 7. mensagem
function blocoChecagem(c, erro) {
  const L = ['🔎 CHECAGEM (busca Tavily + Gemini, regras no código)'];
  if (!c) return L.concat(['⚠️ ' + erro]);
  for (const a of c.afirmacoes) L.push((ICONE[a.status] || '•') + ' ' + a.texto + ' — ' + a.status + (a.fontes.length ? ' [' + a.fontes.join('][') + ']' : ''));
  if (c.envolve_politico) { L.push('🅰️ Lado A: ' + c.lado_a); L.push('🅱️ Lado B: ' + c.lado_b); }
  L.push('⚠️ Falta: ' + (c.falta || 'nada'));
  if (c.ajustes && c.ajustes.length) L.push('🛡️ Ajustes do código: ' + c.ajustes.join('; '));
  return L;
}
const blocoFontes = (p, materias) => ['', '🔗 MATÉRIAS', '[0] Notícia original — ' + p.noticia.link].concat((materias || []).map(m => '[' + m.n + '] ' + (m.oficial ? '📜 OFICIAL ' : '') + m.dominio + ' — ' + m.url));

async function produzir(p, ordem, pautaId) {
  const cab = ['🐍 JARARACA · ' + hoje() + ' · PAUTA ' + ordem + ' · nota ' + p.nota + '/10', 'ID: ' + pautaId,
    FORMATOS[p.formato] || p.formato, p.titulo_curto, '📰 ' + p.noticia.titulo + ' — ' + p.noticia.veiculo, ''];
  let materias = [], c = null, erro = '';
  try { materias = await pesquisarPauta(p); if (!materias.length) erro = 'a busca não encontrou matérias sobre o fato'; }
  catch (e) { erro = e.message; }
  if (!erro) { try { c = await checar(p, materias); } catch (e) { erro = e.message; } }
  if (erro || c.veredito !== 'PASSA') return { ok: false, motivo: erro || c.motivo };
  let k;
  try { k = await escrever(p, c); }
  catch (e) { return { ok: true, msg: cab.concat(blocoChecagem(c), ['', '⚠️ ' + e.message, 'A checagem passou, mas o texto falhou. Rode de novo ou escreva à mão.'], blocoFontes(p, materias)).join('\n') }; }
  // revisor final independente
  let revisao = [];
  try { revisao = await revisar(p, c, k); } catch (e) { revisao = ['⚠️ revisor falhou: ' + e.message]; }
  // travas + correção automática (uma vez)
  let { alertas, corpo } = travas(p, k, c);
  let notaCorrecao = '';
  const corrigiveis = alertas.filter(a => !/FONTE ÚNICA/.test(a));
  if (corrigiveis.length) {
    try {
      log('travas acharam ' + corrigiveis.length + ' problema(s) — pedindo correção');
      const novo = await gemini(SYS_CONTEUDO + '\n\n=== MANUAL JARARACA ===\n' + MANUAL,
        'FORMATO: ' + p.formato + '\nFATOS CHECADOS:\n' + listaFatos(c) + '\n\nCONTEÚDO ATUAL (JSON):\n' + JSON.stringify(k) +
        '\n\nCORRIJA SOMENTE estes problemas e mantenha todo o resto igual:\n- ' + corrigiveis.join('\n- ') +
        '\n(Regras: gancho até 10 palavras; Reel de 20 a 45 s, ~2,5 palavras/s; texto na tela até 6 palavras; citação literal só copiada exatamente da lista do Manual, senão paráfrase sem aspas começando com "na linha de Autor"; a legenda não pode repetir a citação.)',
        schemaConteudo(p), 0.4, 'Correção');
      const antes = corrigiveis.length;
      const k2 = Object.assign({}, k, novo);
      const r2 = travas(p, k2, c);
      const depois = r2.alertas.filter(a => !/FONTE ÚNICA/.test(a)).length;
      if (depois < antes) { k = k2; notaCorrecao = '🔧 Corrigido automaticamente: ' + corrigiveis.filter(a => !r2.alertas.includes(a)).join('; '); alertas = r2.alertas; corpo = r2.corpo; }
    } catch (e) { log('correção automática falhou:', e.message); }
  }
  const msg = cab.concat(blocoChecagem(c), [
    '', '🧭 Linha: ' + k.linha + ' — ' + k.linha_motivo,
    '📚 Princípio: ' + k.principio + ' · Contra: ' + k.contra + ' → ' + k.rebatida + ' · Evitar: ' + k.evitar,
    '', '🪝 Gancho: ' + k.gancho
  ], corpo, [
    '', '💬 Citação (' + k.citacao_tipo + '): ' + k.citacaoExibida,
    '', '✍️ LEGENDA:', k.legenda,
    '', '📱 STORY: ' + k.story,
    '', '📷 Foto sugerida: ' + (String(p.foto || '').replace(/https?:\/\/\S+/g, '').trim() || '(descreva a foto)'),
    '', '🧐 REVISOR:' + (revisao.length ? '\n' + revisao.join('\n') : ' ✅ nada a corrigir'),
    '🛡️ TRAVAS: ' + (alertas.length ? '⚠️ ' + alertas.join(' | ') : '✅ nenhum alerta') + (notaCorrecao ? '\n' + notaCorrecao : ''),
    '🧾 VEREDITO DA IA: ' + k.veredito + ' — ' + k.veredito_motivo + (alertas.length ? ' (revise os alertas)' : '')
  ], blocoFontes(p, materias));
  const oficiais = materias.filter(m => m.oficial);
  if (oficiais.length) msg.splice(cab.length, 0, '📜 Fonte oficial encontrada: ' + oficiais.map(m => m.dominio).join(', '), '');
  return { ok: true, msg: msg.join('\n') };
}

// ------------------------------------------------------------------ principal
async function principal() {
  if (CITACOES.length < 20) throw new Error('manual.txt sem a lista de citações');
  const memoria = lerMemoria();
  const { candidatos } = await coletar(memoria);
  if (!candidatos.length) { await telegram('🐍 Jararaca ' + hoje() + ': nenhuma notícia nova nas fontes hoje.'); return; }
  const pautas = await escolherPautas(candidatos, memoria._temas);
  if (!pautas.length) { await telegram('🐍 Jararaca ' + hoje() + ': nenhuma pauta forte hoje (' + candidatos.length + ' notícias analisadas).'); return; }
  const prefixo = 'J' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: '2-digit', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '');
  const meta = cfg.pautas_por_dia || 2;
  let entregues = 0; const barradas = []; let checadas = 0;
  for (const p of pautas) {
    if (entregues >= meta) break;
    checadas++;
    memoria[p.noticia.chave] = Date.now();
    memoria._temas = (memoria._temas || []).concat([{ t: p.titulo_curto + ' (' + p.noticia.titulo + ')', ts: Date.now() }]);
    log('checando candidata', checadas, '—', p.titulo_curto, '(' + p.formato + ')');
    let r;
    try { r = await produzir(p, entregues + 1, prefixo + '-' + (entregues + 1)); }
    catch (e) { r = { ok: false, motivo: 'erro inesperado: ' + e.message }; }
    if (r.ok) { entregues++; await telegram(r.msg); }
    else barradas.push('• ' + p.titulo_curto + ' — ' + String(r.motivo || '').slice(0, 200) + '\n  ' + p.noticia.link);
    salvarMemoria(memoria);
  }
  await telegram('🐍 Jararaca ' + hoje() + ' — resumo: ' + entregues + ' pauta(s) entregue(s), ' + checadas + ' checada(s).'
    + (barradas.length ? '\n\n❌ Barradas na checagem:\n' + barradas.join('\n') : ''));
  log('pronto.');
}

if (require.main === module) {
  principal().catch(async e => {
    console.error(e);
    try { await telegram('⚠️ Robô Jararaca ' + hoje() + ' falhou: ' + e.message + '\nVeja os detalhes em GitHub → Actions.'); } catch (e2) {}
    process.exit(1);
  });
}
module.exports = { principal, travas, checar, coletar, relevantes };
