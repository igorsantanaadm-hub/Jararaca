// 🐍 Métricas dos posts publicados — v9.3
//   node robo/ig.js metricas → busca no Instagram os números de cada pauta publicada e salva em
//   metricas/AAAA-MM-DD.json (foto do dia) e metricas/ultimo.json (sempre o mais recente).
// Só lê: não publica nem muda nada no perfil. Roda no GitHub (o token da Meta só existe lá).
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const DIR_PAUTAS = path.join(RAIZ, 'pautas');
const DIR_SAIDA = path.join(RAIZ, 'metricas');
const log = (...a) => console.log(new Date().toISOString(), ...a);

// o que pedir à Meta. Nem todo tipo de mídia aceita todas: o que for recusado é pedido uma a uma
const BASICAS = ['reach', 'views', 'likes', 'comments', 'shares', 'saved', 'total_interactions'];
const EXTRAS_FEED = ['follows', 'profile_visits'];
const EXTRAS_REEL = ['ig_reels_avg_watch_time', 'ig_reels_video_view_total_time'];
const DO_STORY = ['reach', 'views', 'replies', 'shares', 'total_interactions', 'navigation'];

// ---- regras puras (testáveis sem internet)

// a Meta devolve o número em values[0].value ou em total_value.value, conforme a métrica
function lerInsights(resposta) {
  const out = {};
  for (const m of (resposta && resposta.data) || []) {
    const v = m.total_value && m.total_value.value != null ? m.total_value.value
      : (m.values && m.values[0] ? m.values[0].value : null);
    if (v != null) out[m.name] = v;
  }
  return out;
}

// pautas publicadas, na ordem em que foram ao ar
function pautasPublicadas(nomes, ler) {
  return nomes.filter(n => /^J\d{6}-\d+\.json$/.test(n)).map(ler)
    .filter(p => p && p.status === 'publicado' && p.publicacao && p.publicacao.id)
    .sort((a, b) => String(a.publicacao.quando).localeCompare(String(b.publicacao.quando)));
}

const horaBR = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

// uma linha do relatório: dados da pauta + números da Meta + taxas calculadas aqui
function linha(p, numeros, agora = Date.now()) {
  const n = numeros || {};
  const val = k => n[k] != null ? n[k] : null;   // número que a Meta não mandou fica vazio, não zero
  const alcance = val('reach');
  const interacoes = n.total_interactions != null ? n.total_interactions
    : (n.shares != null || n.saved != null) ? (n.likes || 0) + (n.comments || 0) + (n.shares || 0) + (n.saved || 0) : null;
  const quando = p.publicacao.quando;
  return {
    id: p.id, formato: p.formato, variante: (p.arte || {}).variante || '', tema: (p.pauta || {}).tema_manual || '',
    titulo: (p.pauta || {}).titulo_curto || '', especial: p.especial || (p.pauta || {}).especial || '',
    publicado: quando, publicado_br: horaBR(quando), agendado: !!p.publicacao.agendada,
    horas_no_ar: Math.round((agora - Date.parse(quando)) / 3600000),
    permalink: p.publicacao.permalink || '',
    alcance, visualizacoes: val('views'), curtidas: val('likes'), comentarios: val('comments'),
    compartilhamentos: val('shares'), salvamentos: val('saved'), interacoes,
    seguiram: n.follows != null ? n.follows : null, visitas_perfil: n.profile_visits != null ? n.profile_visits : null,
    tempo_medio_s: n.ig_reels_avg_watch_time != null ? Math.round(n.ig_reels_avg_watch_time / 100) / 10 : null,   // a Meta manda em ms
    // taxa de engajamento sobre o alcance (%): quanto de quem viu fez alguma coisa
    taxa_engajamento: alcance && interacoes != null ? Math.round(interacoes / alcance * 1000) / 10 : null,
    // compartilhamento + salvamento sobre o alcance (%): o sinal que mais pesa na distribuição
    taxa_envio_salvo: alcance && n.shares != null ? Math.round(((n.shares || 0) + (n.saved || 0)) / alcance * 1000) / 10 : null,
    redes_buffer: (p.publicacao.buffer || []).map(x => x.servico + (x.id ? '' : ' (falhou)')),
    story: p.story_publicado ? { id: p.story_publicado.id, numeros: null } : null
  };
}

// médias por grupo (formato, variante, agendado…), para comparar
function porGrupo(linhas, chave) {
  const g = {};
  for (const l of linhas) {
    if (l.erro) continue;
    const k = typeof chave === 'function' ? chave(l) : String(l[chave] || '—');
    (g[k] = g[k] || []).push(l);
  }
  const media = (ls, c) => { const v = ls.map(l => l[c]).filter(x => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
  return Object.entries(g).map(([k, ls]) => ({ grupo: k, posts: ls.length, alcance_medio: media(ls, 'alcance'),
    curtidas_medias: media(ls, 'curtidas'), comentarios_medios: media(ls, 'comentarios'),
    interacoes_medias: media(ls, 'interacoes'), compartilhamentos_medios: media(ls, 'compartilhamentos'), salvamentos_medios: media(ls, 'salvamentos') }))
    .sort((a, b) => (b.alcance_medio || 0) - (a.alcance_medio || 0) || (b.curtidas_medias || 0) - (a.curtidas_medias || 0));
}

function resumoTelegram(rel) {
  const ls = rel.posts.filter(l => !l.erro).slice().sort((a, b) => (b.alcance || 0) - (a.alcance || 0) || (b.curtidas || 0) - (a.curtidas || 0));
  const fmt = n => n == null ? '—' : Number(n).toLocaleString('pt-BR');
  const linhas = ['📊 Métricas do Jararaca — ' + rel.coletado_br,
    '👥 Seguidores: ' + fmt(rel.conta.seguidores) + ' · ' + rel.posts.length + ' post(s) publicados pelo robô', ''];
  for (const l of ls) linhas.push(l.id + ' (' + l.formato + ') · 👁 ' + fmt(l.alcance) + ' alcance · ❤️ ' + fmt(l.curtidas)
    + ' · 💬 ' + fmt(l.comentarios) + ' · 🔁 ' + fmt(l.compartilhamentos) + ' · 🔖 ' + fmt(l.salvamentos));
  const erros = rel.posts.filter(l => l.erro);
  if (erros.length) linhas.push('', '⚠️ Sem números: ' + erros.map(l => l.id + ' (' + String(l.erro).slice(0, 80) + ')').join('; '));
  linhas.push('', 'Por formato (média de curtidas): ' + rel.grupos.formato.map(g => g.grupo + ' ' + fmt(g.curtidas_medias) + ' (' + g.posts + ')').join(' · '));
  if (rel.aviso) linhas.push('', '⚠️ ' + rel.aviso);
  return linhas.join('\n').slice(0, 3900);
}

// ---- coleta (internet)

// pede as métricas juntas; se a Meta recusar o pacote (métrica que não vale para esse tipo), pede uma a uma
async function insights(api, id, metricas) {
  try { return lerInsights(await api('/' + id + '/insights', { metric: metricas.join(',') })); }
  catch (e) {
    const out = {};
    for (const m of metricas) {
      try { Object.assign(out, lerInsights(await api('/' + id + '/insights', { metric: m }))); } catch (e2) { /* não vale para esse tipo */ }
    }
    if (!Object.keys(out).length) throw e;
    return out;
  }
}

// v12.1: curtidas e comentários vêm da LISTA de posts do perfil (/{conta}/media), a mesma leitura que a publicação
// já usa para conferir se o post está no ar. Pedir post a post (/{id}) dava "(#10) Application does not have
// permission" em todos os posts do relatório de 25/11. Acha pelo id e, se não achar, pelo link.
async function postsDoPerfil(api, idConta, limite = 200) {
  const lista = [];
  let depois = null;
  for (let pag = 0; pag < 8 && lista.length < limite; pag++) {
    const r = await api('/' + idConta + '/media', Object.assign({ fields: 'id,like_count,comments_count,media_product_type,permalink,timestamp', limit: '50' }, depois ? { after: depois } : {}));
    lista.push(...(r.data || []));
    depois = r.paging && r.paging.cursors && r.paging.next ? r.paging.cursors.after : null;
    if (!depois) break;
  }
  return lista;
}
// procura a pauta na lista do perfil (puro, testável)
function acharNoPerfil(lista, pub) {
  const link = String(pub.permalink || '').replace(/\/+$/, '');
  return (lista || []).find(m => String(m.id) === String(pub.id))
    || (link ? (lista || []).find(m => String(m.permalink || '').replace(/\/+$/, '') === link) : null) || null;
}

async function coletar() {
  const ig = require('./instagram');
  const api = ig.api;
  const idConta = await ig.idDaConta();
  const conta = await api('/' + idConta, { fields: 'username,followers_count,media_count' }).catch(() => ({}));
  const pautas = pautasPublicadas(fs.readdirSync(DIR_PAUTAS),
    n => { try { return JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, n), 'utf8')); } catch (e) { return null; } });
  let perfil = null, erroPerfil = '';
  try { perfil = await postsDoPerfil(api, idConta); } catch (e) { erroPerfil = e.message; log('lista de posts do perfil falhou: ' + e.message); }
  const posts = [];
  for (const p of pautas) {
    try {
      const reel = /^reel|youtube/.test(p.formato || '');
      let b = perfil ? acharNoPerfil(perfil, p.publicacao) : null;
      // sem a lista (ou fora dela), tenta o post direto, como antes
      if (!b) b = await api('/' + p.publicacao.id, { fields: 'like_count,comments_count,media_product_type' })
        .catch(e => { throw perfil ? Object.assign(new Error('post não está mais no perfil (apagado?)'), { codigo: 100 }) : e; });
      const numeros = { likes: b.like_count, comments: b.comments_count };
      const idMidia = b.id || p.publicacao.id;
      let semInsights = '';
      try { Object.assign(numeros, await insights(api, idMidia, BASICAS.concat(reel ? EXTRAS_REEL : EXTRAS_FEED))); }
      catch (e) { semInsights = e.message; }
      const l = linha(p, numeros);
      if (semInsights) l.sem_insights = semInsights;
      // story só tem números nas primeiras 24 h (depois a Meta apaga)
      if (l.story && Date.now() - Date.parse(p.story_publicado.quando) < 24 * 3600000)
        l.story.numeros = await insights(api, p.story_publicado.id, DO_STORY).catch(e => ({ erro: e.message }));
      posts.push(l);
      log(p.id + ': curtidas ' + l.curtidas + ', comentários ' + l.comentarios + ', alcance ' + l.alcance + (semInsights ? ' (sem métricas: ' + semInsights + ')' : ''));
    } catch (e) {
      // código 100 = a Meta não acha o post (apagado no app, ou id de outra conta)
      posts.push(Object.assign(linha(p, {}), { erro: e.codigo === 100 ? 'post não encontrado no Instagram (apagado?)'
        : /\(#10\)|código 10\)/.test(e.message) ? 'sem permissão de leitura na Meta (veja o aviso)' : e.message }));
      log(p.id + ': sem números (' + e.message + ')');
    }
  }
  const agora = new Date();
  const rel = {
    coletado: agora.toISOString(), coletado_br: horaBR(agora.toISOString()),
    conta: { usuario: conta.username || '', seguidores: conta.followers_count != null ? conta.followers_count : null, posts_no_perfil: conta.media_count || null },
    posts,
    // sem a permissão instagram_manage_insights a Meta só entrega curtidas e comentários
    aviso: avisoPermissao(posts, erroPerfil),
    grupos: { formato: porGrupo(posts, 'formato'), variante: porGrupo(posts, 'variante'), tema: porGrupo(posts, 'tema'),
      agendado: porGrupo(posts, l => l.agendado ? 'agendado' : 'na hora') }
  };
  fs.mkdirSync(DIR_SAIDA, { recursive: true });
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
  const texto = JSON.stringify(rel, null, 2) + '\n';
  fs.writeFileSync(path.join(DIR_SAIDA, dia + '.json'), texto);
  fs.writeFileSync(path.join(DIR_SAIDA, 'ultimo.json'), texto);
  return rel;
}

// sem as permissões de leitura/métricas a Meta responde "(#10)": o aviso diz o que marcar ao gerar o token de novo
function avisoPermissao(posts, erroPerfil) {
  const dez = t => /\(#10\)|código 10\)|sem permissão/.test(String(t || ''));
  if (dez(erroPerfil) || posts.some(l => dez(l.erro)))
    return 'a Meta recusou a leitura dos posts (erro #10). Gere o token de novo marcando instagram_basic, instagram_manage_insights e pages_read_engagement (o Run workflow "teste" mostra as permissões do token atual).';
  if (posts.some(l => l.sem_insights && dez(l.sem_insights)))
    return 'o token do Instagram não tem a permissão de métricas (instagram_manage_insights): só curtidas e comentários. Gere o token de novo marcando essa permissão para ter alcance, compartilhamentos e salvamentos.';
  return '';
}

module.exports = { coletar, lerInsights, pautasPublicadas, linha, porGrupo, resumoTelegram, acharNoPerfil, avisoPermissao };
