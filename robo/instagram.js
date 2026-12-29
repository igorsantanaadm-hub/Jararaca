// 🐍 Publicação no Instagram (API da Meta) — v4.0
// Nada aqui publica sozinho: quem chama é o clique do dono no Telegram.
//
// Os dois caminhos de login da Meta servem, e o código descobre qual é o seu:
//   · login do Instagram  → graph.instagram.com   (token IGAA...)
//   · login do Facebook   → graph.facebook.com    (token EAA...)
// Segredos: IG_TOKEN (obrigatório) e IG_USER_ID (opcional — é descoberto pelo token).

const VERSAO = 'v23.0';
const HOSTS = ['https://graph.instagram.com', 'https://graph.facebook.com/' + VERSAO];
const log = (...a) => console.log(new Date().toISOString(), ...a);

function token() {
  const t = process.env.IG_TOKEN;
  if (!t) throw new Error('falta o segredo IG_TOKEN');
  return t;
}
// o token diz de qual host ele é: IGAA = login do Instagram, EAA = login do Facebook
const hostsNaOrdem = () => /^IGAA/.test(token()) ? HOSTS : [HOSTS[1], HOSTS[0]];

async function chamar(host, caminho, params, metodo) {
  const url = new URL(host + caminho);
  const corpo = new URLSearchParams(Object.assign({ access_token: token() }, params || {}));
  const r = await fetch(metodo === 'POST' ? url : url + '?' + corpo,
    metodo === 'POST' ? { method: 'POST', body: corpo, signal: AbortSignal.timeout(60000) } : { signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = j.error || {};
    const err = new Error((e.message || 'HTTP ' + r.status) + (e.code ? ' (código ' + e.code + ')' : ''));
    err.codigo = e.code; err.subcodigo = e.error_subcode; err.http = r.status;
    throw err;
  }
  return j;
}
// tenta o host mais provável e, se o token não servir ali, tenta o outro
// Se os dois falharem, vale o erro do host em que o token FUNCIONA (código ≠ 190): antes, um 400 de verdade
// (ex.: imagem recusada) virava "token inválido" do outro host e escondia o motivo real.
async function api(caminho, params, metodo) {
  const erros = [];
  for (const h of hostsNaOrdem()) {
    try { return await chamar(h, caminho, params, metodo); }
    catch (e) { erros.push(e); if (e.codigo !== 190 && e.http !== 400 && e.http !== 404) throw e; }
  }
  throw erros.find(e => e.codigo !== 190) || erros[0];
}

// id da conta: o segredo IG_USER_ID, ou descoberto pelo token
let idMemoria = null;
async function idDaConta() {
  if (process.env.IG_USER_ID) return String(process.env.IG_USER_ID).trim();
  if (idMemoria) return idMemoria;
  try {   // login do Instagram
    const r = await chamar(HOSTS[0], '/me', { fields: 'user_id,username' });
    if (r.user_id || r.id) return (idMemoria = String(r.user_id || r.id));
  } catch (e) { /* tenta o outro caminho */ }
  // token de Página: /me JÁ é a Página, e a conta do Instagram vem pendurada nela
  try {
    const eu = await chamar(HOSTS[1], '/me', { fields: 'id,name,instagram_business_account' });
    if (eu.instagram_business_account && eu.instagram_business_account.id) return (idMemoria = String(eu.instagram_business_account.id));
  } catch (e) { /* não é token de Página: segue para o de usuário */ }
  // token de usuário: procura entre as Páginas dele
  const paginas = await chamar(HOSTS[1], '/me/accounts', { fields: 'instagram_business_account,name' });
  const comIg = (paginas.data || []).find(p => p.instagram_business_account);
  if (!comIg) throw new Error('nenhuma Página com conta do Instagram vinculada — confira o IG_USER_ID');
  return (idMemoria = String(comIg.instagram_business_account.id));
}

// quem é a conta e quantos posts ainda cabem nas 24h (usado pelo teste; não publica nada)
// v12.1: permissões que o token tem (debug_token, com o token do app). Sem app id/secret, devolve null.
const PERMISSOES_NECESSARIAS = ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights', 'pages_read_engagement'];
async function permissoesDoToken() {
  const app = process.env.META_APP_ID, segredoApp = process.env.META_APP_SECRET;
  if (!app || !segredoApp || /^IGAA/.test(token())) return null;
  const r = await chamar(HOSTS[1], '/debug_token', { input_token: token(), access_token: app + '|' + segredoApp }).catch(() => null);
  const d = r && r.data;
  if (!d) return null;
  const tem = d.scopes || [];
  return { tem, faltam: PERMISSOES_NECESSARIAS.filter(p => !tem.includes(p)) };
}

async function diagnostico() {
  const id = await idDaConta();
  const conta = await api('/' + id, { fields: 'username,name,followers_count,media_count' }).catch(() => ({}));
  const limite = await api('/' + id + '/content_publishing_limit', { fields: 'config,quota_usage' }).catch(() => null);
  const q = limite && (limite.data || [])[0];
  return { id, usuario: conta.username || '(não informado)', seguidores: conta.followers_count,
    publicados: conta.media_count, usoCota: q ? q.quota_usage : null, cota: q && q.config ? q.config.quota_total : null };
}

const dormir = ms => new Promise(x => setTimeout(x, ms));

// espera o container ficar FINISHED (a Meta baixa e processa a imagem)
async function esperarPronto(id, tentativas = 20, intervalo = 3000) {
  for (let i = 1; i <= tentativas; i++) {
    const r = await api('/' + id, { fields: 'status_code,status' });
    if (r.status_code === 'FINISHED') return true;
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Error('a Meta recusou a imagem: ' + (r.status || r.status_code));
    await dormir(intervalo);
  }
  throw new Error('a Meta não terminou de processar a ' + (intervalo > 3000 ? 'o vídeo' : 'imagem') + ' a tempo');
}

// limites da legenda no Instagram: 2.200 caracteres e 30 hashtags (acima disso a Meta recusa o post)
function problemaLegenda(legenda) {
  const t = String(legenda || '');
  if (!t.trim()) return 'a legenda está vazia';
  if ([...t].length > 2200) return 'a legenda tem ' + [...t].length + ' caracteres e o Instagram aceita 2.200 — encurte (✂️ Mais curto)';
  const tags = (t.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  if (tags > 30) return 'a legenda tem ' + tags + ' hashtags e o Instagram aceita 30';
  return null;
}

// publica: 1 URL = imagem única; 2 ou mais = carrossel (até 10)
// urls: imagens JPEG em endereço público. legenda: o texto do post.
async function publicar(urls, legenda) {
  const id = await idDaConta();
  const lista = urls || [];
  if (!lista.length) throw new Error('nenhuma imagem para publicar');
  const ruim = problemaLegenda(legenda);
  if (ruim) throw Object.assign(new Error(ruim), { antesDePublicar: true });
  // cortar em silêncio perderia o princípio e o CTA (os últimos): melhor recusar
  if (lista.length > 10) throw Object.assign(new Error('o carrossel tem ' + lista.length + ' páginas e o Instagram aceita 10'), { antesDePublicar: true });
  let container;
  try { container = await prepararContainer(id, lista, legenda); }
  catch (e) { e.antesDePublicar = true; throw e; }   // falhou antes do media_publish: com certeza não foi ao ar
  return publicarContainer(id, container);
}

// publica um Reel (vídeo 9:16). A Meta baixa o MP4 da URL e processa — leva de 30 s a alguns minutos.
// capa (28/12/2026): JPEG público 9:16; se a Meta recusar a capa, o Reel vai sem ela (nada foi ao ar ainda nesse ponto).
async function publicarReel(url, legenda, capa) {
  const id = await idDaConta();
  if (!url) throw Object.assign(new Error('nenhum vídeo para publicar'), { antesDePublicar: true });
  const ruim = problemaLegenda(legenda);
  if (ruim) throw Object.assign(new Error(ruim), { antesDePublicar: true });
  let container;
  try {
    const preparar = async extra => {
      const c = (await api('/' + id + '/media', Object.assign({ media_type: 'REELS', video_url: url, caption: legenda, share_to_feed: 'true' }, extra), 'POST')).id;
      await esperarPronto(c, 60, 5000);   // até 5 min
      return c;
    };
    if (capa) { try { container = await preparar({ cover_url: capa }); } catch (e) { log('Reel com capa falhou (' + e.message + ') — tentando sem capa'); } }
    if (!container) container = await preparar({});
  } catch (e) { e.antesDePublicar = true; throw e; }
  return publicarContainer(id, container);
}

// story (v9.2): uma imagem 9:16 em URL pública. A API não aceita figurinhas (enquete, link, menção).
async function publicarStory(url) {
  const id = await idDaConta();
  let container;
  try {
    container = (await api('/' + id + '/media', { image_url: url, media_type: 'STORIES' }, 'POST')).id;
    await esperarPronto(container);
  } catch (e) { e.antesDePublicar = true; throw e; }   // falhou antes do media_publish: não foi ao ar
  return publicarContainer(id, container);
}

async function publicarContainer(id, container) {
  const pub = await api('/' + id + '/media_publish', { creation_id: container }, 'POST');
  const dados = await api('/' + pub.id, { fields: 'permalink,timestamp' }).catch(() => ({}));
  log('publicado: ' + pub.id + ' ' + (dados.permalink || ''));
  return { id: pub.id, permalink: dados.permalink || '', quando: dados.timestamp || new Date().toISOString() };
}

// mesma legenda, sem diferença de espaços/quebras (a Meta pode normalizar as quebras de linha)
const normalizar = t => String(t || '').replace(/\s+/g, ' ').trim();
const mesmaLegenda = (a, b) => !!normalizar(a) && normalizar(a) === normalizar(b);

// o post já está no ar? Confere os posts recentes da conta pela legenda. Serve para não publicar
// duas vezes quando a resposta da Meta se perdeu ou a pauta não chegou a ser salva como publicada.
async function jaNoAr(legenda) {
  const id = await idDaConta();
  const r = await api('/' + id + '/media', { fields: 'id,caption,permalink,timestamp', limit: '25' });
  const achado = (r.data || []).find(m => mesmaLegenda(m.caption, legenda));
  return achado ? { id: achado.id, permalink: achado.permalink || '', quando: achado.timestamp || '' } : null;
}

async function prepararContainer(id, lista, legenda) {
  let container;
  if (lista.length === 1) {
    container = (await api('/' + id + '/media', { image_url: lista[0], caption: legenda }, 'POST')).id;
    await esperarPronto(container);
  } else {
    const filhos = [];
    for (const u of lista) {
      const f = (await api('/' + id + '/media', { image_url: u, is_carousel_item: 'true' }, 'POST')).id;
      await esperarPronto(f);
      filhos.push(f);
    }
    container = (await api('/' + id + '/media', { media_type: 'CAROUSEL', children: filhos.join(','), caption: legenda }, 'POST')).id;
    await esperarPronto(container);
  }
  return container;
}

// ---- token: dura ~60 dias e precisa ser renovado antes de vencer
async function diasQueFaltam() {
  // o /debug_token só existe no caminho do Facebook; no do Instagram, a validade
  // vem da renovação. Sem informação, devolve null em vez de chutar.
  try {
    const r = await chamar(HOSTS[1], '/debug_token', { input_token: token() });
    const exp = r.data && r.data.expires_at;
    if (exp === 0) return 99999;   // token de Página: não expira, não precisa renovar
    if (!exp) return null;         // a Meta não informou
    return Math.round((exp * 1000 - Date.now()) / 86400000);
  } catch (e) { return null; }
}
async function renovarToken() {
  if (/^IGAA/.test(token())) {
    const r = await chamar(HOSTS[0], '/refresh_access_token', { grant_type: 'ig_refresh_token' });
    return { token: r.access_token, dias: Math.round((r.expires_in || 0) / 86400) };
  }
  const r = await chamar(HOSTS[1], '/oauth/access_token', {
    grant_type: 'fb_exchange_token', fb_exchange_token: token(),
    client_id: process.env.META_APP_ID || '', client_secret: process.env.META_APP_SECRET || '' });
  return { token: r.access_token, dias: Math.round((r.expires_in || 0) / 86400) };
}

module.exports = { permissoesDoToken, PERMISSOES_NECESSARIAS, publicar, publicarReel, publicarStory, jaNoAr, mesmaLegenda, problemaLegenda, diagnostico, idDaConta, esperarPronto, diasQueFaltam, renovarToken, api };
