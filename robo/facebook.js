// 🐍 Publicação na Página do Facebook — v4.1
// Só roda com token do caminho do Facebook (EAA...), que serve para a Página E para o
// Instagram vinculado. Com token do caminho do Instagram (IGAA...), o Facebook fica de fora.
// Foto única: POST /{pagina}/photos. Várias fotos: sobe cada uma sem publicar e junta num post.

const VERSAO = 'v23.0';
const HOST = 'https://graph.facebook.com/' + VERSAO;
const log = (...a) => console.log(new Date().toISOString(), ...a);

const token = () => { const t = process.env.FB_TOKEN || process.env.IG_TOKEN; if (!t) throw new Error('falta o token do Facebook'); return t; };
// token do Instagram não publica na Página: o robô pula o Facebook em vez de quebrar
const temCaminhoFacebook = () => !/^IGAA/.test(process.env.FB_TOKEN || process.env.IG_TOKEN || 'IGAA');

async function api(caminho, params, metodo) {
  const corpo = new URLSearchParams(Object.assign({ access_token: token() }, params || {}));
  const r = await fetch(metodo === 'POST' ? HOST + caminho : HOST + caminho + '?' + corpo,
    metodo === 'POST' ? { method: 'POST', body: corpo, signal: AbortSignal.timeout(60000) } : { signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = j.error || {};
    const err = new Error((e.message || 'HTTP ' + r.status) + (e.code ? ' (código ' + e.code + ')' : ''));
    err.codigo = e.code;
    throw err;
  }
  return j;
}

// id e token da Página: do segredo FB_PAGE_ID, ou a primeira Página da conta
let paginaMemoria = null;
async function pagina() {
  if (paginaMemoria) return paginaMemoria;
  // Token de Página: /me já é a Página e o próprio token publica nela. O campo
  // instagram_business_account só existe em Página — é assim que dá para saber
  // que o token é de Página e não de usuário.
  try {
    const eu = await api('/me', { fields: 'id,name,instagram_business_account' });
    if (eu.id) {
      if (process.env.FB_PAGE_ID && String(eu.id) !== String(process.env.FB_PAGE_ID).trim())
        throw new Error('o token é da Página ' + eu.id + ', diferente do FB_PAGE_ID cadastrado');
      return (paginaMemoria = { id: String(eu.id), name: eu.name || '(sem nome)', access_token: token() });
    }
  } catch (e) {
    if (/FB_PAGE_ID cadastrado/.test(e.message)) throw e;   // erro de configuração: não esconde
  }
  // token de usuário: a Página (e o token dela) vêm da lista
  const lista = await api('/me/accounts', { fields: 'id,name,access_token' });
  const todas = lista.data || [];
  if (!todas.length) throw new Error('nenhuma Página encontrada neste token');
  const escolhida = process.env.FB_PAGE_ID ? todas.find(p => String(p.id) === String(process.env.FB_PAGE_ID).trim()) : todas[0];
  if (!escolhida) throw new Error('a Página ' + process.env.FB_PAGE_ID + ' não está neste token');
  return (paginaMemoria = escolhida);
}

// publica na Página: 1 URL = foto com legenda; 2+ = post com várias fotos
async function publicarNaPagina(urls, legenda) {
  const p = await pagina();
  const comToken = (params) => Object.assign({ access_token: p.access_token }, params);
  const post = async (caminho, params, metodo) => {
    const corpo = new URLSearchParams(comToken(params));
    const r = await fetch(HOST + caminho, { method: metodo || 'POST', body: corpo, signal: AbortSignal.timeout(60000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status));
    return j;
  };
  const lista = urls || [];
  if (!lista.length) throw new Error('nenhuma imagem para publicar');
  if (lista.length > 10) throw new Error('o carrossel tem ' + lista.length + ' páginas e o limite é 10');
  let postId;
  if (lista.length === 1) {
    const r = await post('/' + p.id + '/photos', { url: lista[0], caption: legenda });
    postId = r.post_id || r.id;
  } else {
    const fbids = [];
    for (const u of lista) fbids.push((await post('/' + p.id + '/photos', { url: u, published: 'false' })).id);
    const r = await post('/' + p.id + '/feed', { message: legenda, attached_media: JSON.stringify(fbids.map(id => ({ media_fbid: id }))) });
    postId = r.id;
  }
  let link = '';
  try {
    const d = await fetch(HOST + '/' + postId + '?fields=permalink_url&access_token=' + encodeURIComponent(p.access_token), { signal: AbortSignal.timeout(30000) });
    link = ((await d.json()) || {}).permalink_url || '';
  } catch (e) { /* o link é só conforto */ }
  log('Facebook publicado: ' + postId + ' ' + link);
  return { id: postId, permalink: link, pagina: p.name };
}

// vídeo (o Reel) na Página: a Meta baixa o MP4 da URL
async function publicarVideoNaPagina(url, legenda) {
  const p = await pagina();
  if (!url) throw new Error('nenhum vídeo para publicar');
  const r = await fetch(HOST + '/' + p.id + '/videos', { method: 'POST', signal: AbortSignal.timeout(120000),
    body: new URLSearchParams({ access_token: p.access_token, file_url: url, description: legenda }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status));
  let link = '';
  try {
    const d = await fetch(HOST + '/' + j.id + '?fields=permalink_url&access_token=' + encodeURIComponent(p.access_token), { signal: AbortSignal.timeout(30000) });
    link = ((await d.json()) || {}).permalink_url || '';
    if (link && !/^https?:/.test(link)) link = 'https://www.facebook.com' + link;
  } catch (e) { /* o link é só conforto */ }
  log('Facebook (vídeo) publicado: ' + j.id + ' ' + link);
  return { id: j.id, permalink: link, pagina: p.name };
}

async function diagnostico() {
  const p = await pagina();
  return { id: p.id, nome: p.name };
}

module.exports = { publicarNaPagina, publicarVideoNaPagina, pagina, diagnostico, temCaminhoFacebook };
