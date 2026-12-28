// 📊 Métricas DIÁRIAS das outras redes + seguidores — v1 (04/12/2026)
// Só LÊ números: não publica nem muda nada. Roda todo dia às 22h21 (workflow "Jararaca Métricas").
//   node robo/metricas-diarias.js
// Grava, no mesmo formato dos outros robôs (a Central lê estes arquivos):
//   dados/metricas.jsonl   → 1 linha por post e rede: Facebook (Meta) e TikTok/YouTube (Buffer)
//                            { data, id, rede, post, titulo, formato, horas_no_ar, numeros: {...}, bruto: {...} }  ou  { ..., erro }
//   dados/seguidores.jsonl → 1 linha por rede e por dia: { data, dia, rede, n }
// O Instagram continua no relatório da segunda (robo/metricas.js → metricas/); aqui ele entra só nos seguidores.
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const DIR_PAUTAS = path.join(RAIZ, 'pautas');
const ARQ_METRICAS = path.join(RAIZ, 'dados', 'metricas.jsonl');
const ARQ_SEGUIDORES = path.join(RAIZ, 'dados', 'seguidores.jsonl');
const DIAS = 14;   // depois de 2 semanas os números quase não mudam: para de perguntar
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ================================================================== regras puras (testáveis sem internet)

const diaBR = (data = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(data);

// "2026-12-03T15:00:44+0000" (formato da Meta) → milissegundos
const instante = t => Date.parse(String(t || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));

// número inteiro >= 0 (texto "123" também vale); qualquer outra coisa = null
function numero(v) {
  const n = Number(v);
  return v !== null && v !== '' && v !== undefined && Number.isInteger(n) && n >= 0 ? n : null;
}

// posts publicados nos últimos DIAS dias, em cada rede que não é o Instagram
function postsParaMedir(pautas, agora = Date.now(), dias = DIAS) {
  const lista = [];
  for (const p of pautas) {
    const pub = p && p.status === 'publicado' && p.publicacao;
    if (!pub) continue;
    const quando = instante(pub.quando);
    if (!quando || agora - quando > dias * 86400000 || quando > agora) continue;
    const base = { id: p.id, titulo: (p.pauta || {}).titulo_curto || '', formato: p.formato || '', quando,
      horas_no_ar: Math.round((agora - quando) / 3600000) };
    if (pub.facebook && pub.facebook.id) lista.push(Object.assign({ rede: 'facebook', post: String(pub.facebook.id),
      reel: /\/reel\//.test(pub.facebook.permalink || ''), link: pub.facebook.permalink || '' }, base));
    for (const b of pub.buffer || []) if (b && b.id && b.servico && b.via !== 'api') lista.push(Object.assign({ rede: b.servico, post: String(b.id), via: 'buffer' }, base));
  }
  return lista;
}

// Facebook: post comum → curtidas (reações), comentários e compartilhamentos; vídeo/reel → visualizações
// acoes (05/12): contagem por tipo vinda dos insights (só precisa de read_insights). Completa o que os campos do
// post não trouxeram (os comentários exigem pages_read_user_content, que o token não tem).
//   post comum: post_activity_by_action_type = { like, comment, share }
//   reel: post_video_likes_by_reaction_type = { REACTION_LIKE, … } e post_video_social_actions = { SHARE, COMMENT }
function numerosFacebook(campos, insights, acoes) {
  const c = campos || {}, i = insights || {}, a = acoes || {};
  const n = {};
  const total = x => x && x.summary && numero(x.summary.total_count);
  if (total(c.reactions) != null) n.curtidas = total(c.reactions);
  if (total(c.comments) != null) n.comentarios = total(c.comments);
  if (c.shares && numero(c.shares.count) != null) n.compartilhamentos = numero(c.shares.count);
  const soma = (o, re) => o && typeof o === 'object' ? Object.entries(o).filter(([k]) => re.test(k)).reduce((t, [, v]) => t + (Number(v) || 0), 0) : null;
  const porTipo = a.post_activity_by_action_type, social = a.post_video_social_actions, reacoes = a.post_video_likes_by_reaction_type;
  if (n.curtidas == null) { const v = reacoes ? soma(reacoes, /./) : soma(porTipo, /like|reaction/i); if (v != null) n.curtidas = v; }
  if (n.comentarios == null) { const v = soma(social || porTipo, /comment/i); if (v != null) n.comentarios = v; }
  if (n.compartilhamentos == null) { const v = soma(social || porTipo, /share/i); if (v != null) n.compartilhamentos = v; }
  const vis = ['fb_reels_total_plays', 'blue_reels_play_count', 'post_video_views', 'post_media_view'].map(k => numero(i[k])).find(x => x != null);
  if (vis != null) n.visualizacoes = vis;
  if (numero(i.post_impressions_unique) != null) n.alcance = numero(i.post_impressions_unique);
  return n;
}

// Buffer: nomes "de tela" das métricas viram os nomes em português usados pela central
const NOMES_BUFFER = { visualizacoes: ['views', 'video views', 'plays'], alcance: ['reach'], curtidas: ['reactions', 'likes'],
  comentarios: ['comments'], compartilhamentos: ['shares', 'reposts'], salvamentos: ['saves', 'favorites', 'bookmarks'] };
function numerosBuffer(metricas) {
  const bruto = {}, numeros = {};
  for (const m of metricas || []) {
    const nome = m && (m.name || m.type);
    if (nome != null && Number.isFinite(Number(m.value))) bruto[String(nome)] = Number(m.value);
  }
  for (const [nosso, nomes] of Object.entries(NOMES_BUFFER)) {
    const k = Object.keys(bruto).find(x => nomes.includes(x.toLowerCase()));
    if (k) numeros[nosso] = bruto[k];
  }
  return { bruto, numeros };
}

// redes que já têm seguidores gravados neste dia (para não gravar duas vezes)
function jaGravadas(linhas, dia) {
  return new Set((linhas || []).filter(l => l && l.dia === dia && Number.isFinite(l.n)).map(l => l.rede));
}

// nome do canal do YouTube no Buffer: o da publicação mais recente que foi para o YouTube
function nomeYoutube(pautas) {
  const com = (pautas || []).map(p => ((p && p.publicacao && p.publicacao.buffer) || []).find(b => b && b.servico === 'youtube' && b.nome && b.via !== 'api'))
    .filter(Boolean);
  return com.length ? com[com.length - 1].nome : '';
}
function canalYoutube(canais, nome) {
  const yt = (canais || []).filter(ch => ch.service === 'youtube' && ch.serviceId);
  const ch = yt.find(x => x.name === nome || x.displayName === nome) || (yt.length === 1 ? yt[0] : null);
  return ch ? String(ch.serviceId) : '';
}

const lerJsonl = arq => fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8').split('\n').filter(Boolean)
  .map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean) : [];
const acrescentar = (arq, obj) => { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.appendFileSync(arq, JSON.stringify(obj) + '\n'); };

// ================================================================== leitura (internet)

const HOST = 'https://graph.facebook.com/v23.0';
async function graph(caminho, params, token) {
  const r = await fetch(HOST + caminho + '?' + new URLSearchParams(Object.assign({ access_token: token }, params)), { signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw Object.assign(new Error('Meta: ' + ((j.error || {}).message || 'HTTP ' + r.status)), { codigo: (j.error || {}).code });
  return j;
}
// pede as métricas uma a uma (nem toda métrica vale para todo tipo de post); as recusadas ficam de fora
async function insightsUmaAUma(caminho, metricas, token) {
  const out = {};
  for (const m of metricas) {
    try {
      for (const d of (await graph(caminho, { metric: m }, token)).data || []) {
        const v = d.total_value && d.total_value.value != null ? d.total_value.value : (d.values && d.values[0] ? d.values[0].value : null);
        if (v != null && typeof v !== 'object') out[d.name] = v;
      }
    } catch (e) { if (e.codigo === 190) throw e; }
  }
  return out;
}

// insights que vêm como objeto ({ tipo: número }); os recusados ficam de fora
async function insightsObjeto(caminho, metricas, token) {
  const out = {};
  for (const m of metricas) {
    try {
      for (const d of (await graph(caminho, { metric: m }, token)).data || []) {
        const v = d.total_value && d.total_value.value != null ? d.total_value.value : (d.values && d.values[0] ? d.values[0].value : null);
        if (v && typeof v === 'object') out[d.name] = v;
      }
    } catch (e) { if (e.codigo === 190) throw e; }
  }
  return out;
}

async function lerFacebook(p, pagina) {
  // 05/12: cada campo pedido à parte. Antes ia tudo junto e a Meta recusava o pacote inteiro por causa dos
  // comentários (erro #10, pages_read_user_content): a linha ficava só com horas_no_ar.
  const campos = {};
  let recusa = null;
  for (const f of ['reactions.summary(total_count).limit(0)', 'comments.summary(total_count).limit(0)', 'shares']) {
    try {
      const j = await graph('/' + p.post, { fields: f }, pagina.access_token);
      if (f === 'shares' && !j.shares) j.shares = { count: 0 };   // sem o campo = ninguém compartilhou
      Object.assign(campos, j);
    } catch (e) { if (e.codigo === 190) throw e; recusa = e; }
  }
  delete campos.id;
  const acoes = p.reel
    ? await insightsObjeto('/' + p.post + '/video_insights', ['post_video_likes_by_reaction_type', 'post_video_social_actions'], pagina.access_token)
    : await insightsObjeto('/' + p.post + '/insights', ['post_activity_by_action_type'], pagina.access_token);
  const insights = p.reel
    ? await insightsUmaAUma('/' + p.post + '/video_insights', ['fb_reels_total_plays', 'blue_reels_play_count', 'post_impressions_unique'], pagina.access_token)
    : await insightsUmaAUma('/' + p.post + '/insights', ['post_impressions_unique', 'post_media_view'], pagina.access_token);
  const bruto = Object.assign({}, insights);
  for (const k of ['reactions', 'comments']) if (campos[k] && campos[k].summary) bruto[k] = campos[k].summary.total_count;
  if (campos.shares) bruto.shares = campos.shares.count;
  Object.assign(bruto, acoes);
  const numeros = numerosFacebook(campos, insights, acoes);
  // nada veio: guarda o motivo (linha com "erro"), em vez de uma linha vazia
  if (!Object.keys(numeros).length && recusa) throw recusa;
  return { numeros, bruto };
}

async function lerBuffer(id) {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('id de post do Buffer estranho: ' + id);
  const gql = require('./buffer').gql;
  const consulta = campos => 'query { post(input: { id: "' + id + '" }) { id status metricsUpdatedAt metrics { ' + campos + ' } } }';
  const d = await gql(consulta('type name value unit')).catch(e => {
    if (/Cannot query field/i.test(e.message)) return gql(consulta('name value'));
    throw e;
  });
  const p = d.post;
  if (!p) throw new Error('o Buffer não achou o post ' + id);
  if (p.status && !/sent|published/i.test(String(p.status))) throw new Error('post ainda não saiu no Buffer (status ' + p.status + ')');
  // sem data de atualização = o Buffer ainda não recebeu números da rede (até ~24 h depois de sair)
  if (!p.metricsUpdatedAt) throw new Error('o Buffer ainda não recebeu os números deste post');
  return Object.assign(numerosBuffer(p.metrics), { atualizado: p.metricsUpdatedAt });
}

async function coletarPosts(pautas) {
  const posts = postsParaMedir(pautas);
  log(posts.length + ' post(s) do Facebook/Buffer para medir');
  let pagina = null, erroPagina = '';
  if (posts.some(p => p.rede === 'facebook')) {
    try { pagina = await require('./facebook').pagina(); } catch (e) { erroPagina = e.message; }
  }
  const agora = new Date().toISOString();
  let ok = 0;
  for (const p of posts) {
    const linha = { data: agora, id: p.id, rede: p.rede, post: p.post, titulo: p.titulo, formato: p.formato, horas_no_ar: p.horas_no_ar };
    if (p.link) linha.link = p.link;
    try {
      let r;
      if (p.rede === 'facebook') {
        if (!pagina) throw new Error('sem acesso à Página do Facebook: ' + (erroPagina || 'token ausente'));
        r = await lerFacebook(p, pagina);
      } else {
        if (!process.env.BUFFER_API_KEY) throw new Error('sem BUFFER_API_KEY');
        r = await lerBuffer(p.post);
        linha.buffer_atualizado = r.atualizado;
      }
      linha.numeros = r.numeros;
      linha.bruto = r.bruto;
      ok++;
    } catch (e) {
      linha.erro = String(e.message).slice(0, 300);
    }
    log(p.id + ' ' + p.rede + ': ' + (linha.erro ? 'sem números (' + linha.erro + ')' : JSON.stringify(linha.numeros)));
    acrescentar(ARQ_METRICAS, linha);
  }
  return { posts: posts.length, ok };
}

async function lerYoutube(pautas) {
  const chave = String(process.env.YOUTUBE_API_KEY || '').trim();
  if (!chave) throw new Error('sem YOUTUBE_API_KEY (chave grátis da YouTube Data API)');
  let id = String(process.env.YOUTUBE_CANAL_ID || '').trim();
  if (!id) {
    if (!process.env.BUFFER_API_KEY) throw new Error('sem BUFFER_API_KEY para achar o canal do YouTube');
    const lista = [];
    const gql = require('./buffer').gql;
    const d = await gql('query { account { organizations { id } } }');
    for (const o of (d.account && d.account.organizations) || []) {
      const r = await gql('query ($id: OrganizationId!) { channels(input: { organizationId: $id }) { name displayName service serviceId } }', { id: o.id });
      lista.push(...(r.channels || []));
    }
    id = canalYoutube(lista, nomeYoutube(pautas));
    if (!id) throw new Error('não achei o canal do YouTube no Buffer');
  }
  const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=statistics&id=' + encodeURIComponent(id) + '&key=' + encodeURIComponent(chave),
    { signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  // nunca colocamos a URL (que leva a chave) no log
  if (!r.ok) throw new Error('YouTube: ' + ((j.error && j.error.message) || 'HTTP ' + r.status));
  const it = (j.items || [])[0];
  if (!it) throw new Error('YouTube: canal ' + id + ' não encontrado');
  if (it.statistics && it.statistics.hiddenSubscriberCount) throw new Error('YouTube: o canal esconde o número de inscritos');
  return numero(it.statistics && it.statistics.subscriberCount);
}

async function coletarSeguidores(pautas, agora = new Date()) {
  const dia = diaBR(agora);
  const ja = jaGravadas(lerJsonl(ARQ_SEGUIDORES), dia);
  const numeros = {}, erros = [];
  if (!ja.has('instagram')) {
    try {
      const ig = require('./instagram');
      const conta = await ig.api('/' + await ig.idDaConta(), { fields: 'followers_count' });
      numeros.instagram = numero(conta.followers_count);
    } catch (e) { erros.push('Instagram: ' + e.message); }
  }
  if (!ja.has('facebook')) {
    try {
      const pg = await require('./facebook').pagina();
      const j = await graph('/' + pg.id, { fields: 'followers_count,fan_count' }, pg.access_token);
      numeros.facebook = numero(j.followers_count) != null ? numero(j.followers_count) : numero(j.fan_count);
    } catch (e) { erros.push('Facebook: ' + e.message); }
  }
  if (!ja.has('youtube')) {
    try { numeros.youtube = await lerYoutube(pautas); } catch (e) { erros.push(e.message); }
  }
  const gravadas = [];
  for (const [rede, n] of Object.entries(numeros)) {
    if (n == null) continue;
    acrescentar(ARQ_SEGUIDORES, { data: agora.toISOString(), dia, rede, n });
    gravadas.push(rede + ' ' + n);
  }
  log('Seguidores: ' + (gravadas.join(' · ') || 'nada novo') + (erros.length ? ' | sem número: ' + erros.join('; ') : ''));
  return { gravadas, erros };
}

async function telegram(texto) {
  const t = process.env.TELEGRAM_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!t || !chat) return;
  await fetch('https://api.telegram.org/bot' + t + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: texto.slice(0, 3900) }), signal: AbortSignal.timeout(30000) }).catch(() => {});
}

async function principal() {
  const pautas = fs.readdirSync(DIR_PAUTAS).filter(n => /^J\d{6}-\d+\.json$/.test(n)).sort()
    .map(n => { try { return JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, n), 'utf8')); } catch (e) { return null; } }).filter(Boolean);
  const problemas = [];
  try {
    const r = await coletarPosts(pautas);
    if (r.posts && !r.ok) problemas.push('havia ' + r.posts + ' post(s) do Facebook/Buffer para medir e nenhum número veio (veja o log)');
  } catch (e) { problemas.push('posts: ' + e.message); }
  try {
    const s = await coletarSeguidores(pautas);
    // chave do YouTube ainda não cadastrada: só no log (não é erro)
    const graves = s.erros.filter(e => !/sem YOUTUBE_API_KEY/.test(e));
    if (graves.length) problemas.push('seguidores: ' + graves.join('; '));
  } catch (e) { problemas.push('seguidores: ' + e.message); }
  // nunca falhar em silêncio
  if (problemas.length) await telegram('⚠️ Métricas diárias do Jararaca: ' + problemas.join(' | '));
}

if (require.main === module) principal().catch(async e => { await telegram('⚠️ Métricas diárias do Jararaca: ' + e.message); process.exit(1); });
module.exports = { postsParaMedir, numerosFacebook, numerosBuffer, jaGravadas, nomeYoutube, canalYoutube, numero, diaBR };
