// 🐍 Postagem nas outras redes pelo Buffer — v7.0
// Depois que o post vai ao ar no Instagram (clique do dono), o mesmo conteúdo sai nas redes
// ligadas no Buffer: Threads, X, LinkedIn, Bluesky, Mastodon… Instagram e Facebook continuam
// pelo caminho direto da Meta (instagram.js / facebook.js) e nunca vão pelo Buffer, para não duplicar.
//
// API: GraphQL em https://api.buffer.com, chave pessoal (Buffer → Settings → API) no segredo BUFFER_API_KEY.
// O Buffer não aceita upload: as imagens vão pelas mesmas URLs públicas do repo de mídia (hospedar.js).
// Plano grátis: 600 requisições/dia e 1.000 por canal a cada 30 dias — o robô gasta 1 por rede por post.

const API = 'https://api.buffer.com';
const log = (...a) => console.log(new Date().toISOString(), ...a);
const chave = () => String(process.env.BUFFER_API_KEY || '').trim();
const temBuffer = () => !!chave();

// o que cada rede aceita (guia "Character limits" do Buffer, que conta em UTF-16 = .length do JS)
// imagens: quantas cabem num post; 0 = a rede não serve para arte (YouTube só aceita vídeo)
const REDES = {
  threads:  { texto: 500,  imagens: 10 },
  twitter:  { texto: 280,  imagens: 4 },
  bluesky:  { texto: 300,  imagens: 4 },
  mastodon: { texto: 500,  imagens: 4 },
  linkedin: { texto: 3000, imagens: 10 },
  tiktok:   { texto: 4000, imagens: 10 },
  pinterest:{ texto: 500,  imagens: 1 },
  youtube:  { texto: 5000, imagens: 0 }   // só vídeo (o Reel vira Short)
};
const PELA_META = ['instagram', 'facebook'];   // já publicadas direto pela Meta

// corta no limite sem partir palavra, com reticências
function cortar(t, max) {
  t = String(t || '').trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max - 1);
  const espaco = corte.lastIndexOf(' ');
  return (espaco > max * 0.6 ? corte.slice(0, espaco) : corte).replace(/[\s,;:.—-]+$/, '') + '…';
}

// texto para a rede (puro, testável). Cabe a legenda inteira? Vai inteira. Não cabe (Threads, X, Bluesky)?
// Vai o gancho + a 1ª frase da legenda + o link do post no Instagram, que tem o resto.
function textoParaRede(servico, k, permalink) {
  const max = (REDES[servico] || { texto: 500 }).texto;
  const { legendaFinal } = require('./diario');
  const inteira = legendaFinal(k || {});
  if (inteira.length <= max) return inteira;
  const link = permalink ? '\n\nPost completo: ' + permalink : '';
  const gancho = String((k || {}).gancho || '').trim();
  const primeira = (String((k || {}).legenda || '').trim().split(/\n+/)[0] || '').trim();
  const corpo = [gancho, primeira].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join('\n\n');
  return cortar(corpo, max - link.length) + link;
}

// redes do Buffer que recebem o post: as do config (buffer_redes), sem as que já vão pela Meta
function redesEscolhidas(cfg) {
  const lista = Array.isArray(cfg && cfg.buffer_redes) ? cfg.buffer_redes : [];
  return [...new Set(lista.map(x => String(x || '').trim().toLowerCase()).filter(x => x && !PELA_META.includes(x)))];
}

// YouTube não aceita < nem > na descrição e no título
const semSinais = t => String(t || '').replace(/[<>]/g, '');

// monta o input do createPost para um canal (puro, testável). video = true: urls[0] é o MP4 do Reel
function montarPost(canal, k, urls, permalink, video) {
  const servico = canal.service;
  const regra = REDES[servico] || { texto: 500, imagens: 4 };
  if (!video && !regra.imagens) return { pular: servico + ' não aceita post só de imagem' };
  if (video && !(urls || [])[0]) return { pular: 'sem o vídeo' };
  const lista = (urls || []).slice(0, regra.imagens);   // X e Bluesky: 4 primeiras (capa + 3 fatos)
  let texto = textoParaRede(servico, k, permalink);
  if (servico === 'youtube') texto = semSinais(texto);
  const input = { channelId: canal.id, text: texto, schedulingType: 'automatic', mode: 'shareNow',
    assets: video ? [{ video: { url: urls[0] } }] : lista.map(url => ({ image: { url } })) };
  const titulo = cortar((k || {}).gancho || '', 90);
  if (servico === 'tiktok') input.metadata = { tiktok: { title: titulo } };
  // categoryId (05/12): sem ela o Buffer recusava TODO Short ("YouTube posts require a category") desde 23/11.
  // 25 = Notícias e política, a mesma do vídeo longo
  if (servico === 'youtube') input.metadata = { youtube: { title: semSinais(titulo) || 'Jararaca', privacy: 'public', madeForKids: false, notifySubscribers: true, categoryId: '25' } };
  if (servico === 'pinterest') {
    const quadro = String(process.env.BUFFER_PINTEREST_BOARD || '').trim();
    if (!quadro) return { pular: 'Pinterest precisa do quadro (segredo BUFFER_PINTEREST_BOARD)' };
    input.metadata = { pinterest: { boardServiceId: quadro, title: cortar((k || {}).gancho || '', 100), url: permalink || undefined } };
  }
  return { input };
}

async function gql(query, variables) {
  if (!temBuffer()) throw new Error('falta o segredo BUFFER_API_KEY');
  // a tela do Buffer mostra a chave mascarada (••••): colada assim, o segredo fica inválido
  if (/[^\x21-\x7e]/.test(chave())) throw new Error('o segredo BUFFER_API_KEY tem caracteres que não são da chave (ex.: ••••, a versão mascarada da tela). '
    + 'No Buffer, crie uma chave nova em Settings → API, copie o valor completo que aparece na hora e salve de novo no GitHub');
  const r = await fetch(API, { method: 'POST', signal: AbortSignal.timeout(60000),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + chave() },
    body: JSON.stringify({ query, variables: variables || {} }) });
  const j = await r.json().catch(() => ({}));
  // GraphQL devolve 200 até no erro: o problema vem no "errors"
  if (j.errors && j.errors.length) {
    const e = j.errors[0]; const cod = (e.extensions && e.extensions.code) || '';
    throw new Error('Buffer: ' + (e.message || cod) + (/UNAUTH/.test(cod) ? ' → a BUFFER_API_KEY está errada ou foi apagada' : ''));
  }
  if (!r.ok) throw new Error('Buffer: HTTP ' + r.status);
  return j.data || {};
}

// todos os canais da conta (de todas as organizações)
async function canais() {
  const d = await gql('query { account { organizations { id name } } }');
  const todos = [];
  for (const o of ((d.account || {}).organizations || [])) {
    const c = await gql('query Canais($org: OrganizationId!) { channels(input: { organizationId: $org }) { id name displayName service isDisconnected isLocked isQueuePaused } }', { org: o.id });
    for (const x of (c.channels || [])) todos.push(Object.assign({ organizacao: o.name }, x));
  }
  return todos;
}

const CRIAR = 'mutation Criar($input: CreatePostInput!) { createPost(input: $input) { __typename'
  + ' ... on PostActionSuccess { post { id dueAt } } ... on MutationError { message } } }';

// publica nas redes escolhidas. Nunca lança: devolve, por rede, { servico, nome, id } ou { servico, nome, erro }
// m: troca de peças nos testes ({ youtube })
async function publicarNasRedes(k, urls, permalink, cfg, video, m = {}) {
  const redes = redesEscolhidas(cfg);
  const res = [];
  // 28/12/2026 (pedido do Igor): Short do YouTube pela API OFICIAL primeiro (sem o limite de 1 post por dia do Buffer grátis).
  // Se a API falhar, ou faltarem os 3 segredos YOUTUBE_*, o Short vai pelo Buffer como antes. Desliga com youtube_direto: false.
  const yt = m.youtube || require('./youtube');
  let apiErro = '';
  let ytFeito = false;
  if (video && urls && urls[0] && redes.includes('youtube') && (cfg || {}).youtube_direto !== false && yt.configurado()) {
    try {
      const r = await yt.publicarNoYoutube({ url: urls[0], titulo: semSinais(cortar((k || {}).gancho || '', 90)) || 'Jararaca',
        descricao: semSinais(textoParaRede('youtube', k, permalink)) });
      res.push({ servico: 'youtube', nome: 'YouTube (API)', id: r.id, url: r.url, via: 'api' });
      ytFeito = true; log('YouTube pela API: ' + r.id + (r.repetido ? ' (já estava no canal)' : ''));
    } catch (e) { apiErro = e.message; log('YouTube pela API falhou, vai pelo Buffer: ' + e.message); }
  }
  const pelaApi = x => ytFeito && x === 'youtube';
  // se a API falhou e o Buffer não salvar, o aviso mostra os dois erros
  const comApi = r => {
    if (r.servico !== 'youtube' || !apiErro) return r;
    if (r.erro) r.erro = 'API: ' + apiErro + ' · Buffer: ' + r.erro; else r.api_erro = apiErro;
    return r;
  };
  if (!redes.filter(x => !pelaApi(x)).length) return res;
  if (!temBuffer()) {
    if (apiErro) res.push({ servico: 'youtube', nome: 'YouTube', erro: 'API: ' + apiErro + ' · sem Buffer de reserva (falta BUFFER_API_KEY)' });
    return res;
  }
  let lista;
  try { lista = await canais(); } catch (e) { return res.concat([comApi({ servico: 'buffer', nome: 'Buffer', erro: e.message })]); }
  // trava (07/12): se a mesma conta do Buffer tiver canais de outro perfil (ex.: Fafito), eles nunca recebem post do Jararaca
  const deOutroPerfil = c => /fafito|sabia|giro|varzeiro|e ?voc/i.test((c.name || '') + ' ' + (c.displayName || ''));
  const alvo = lista.filter(c => redes.includes(c.service) && !pelaApi(c.service) && !deOutroPerfil(c));
  for (const s of redes.filter(s => !pelaApi(s) && !alvo.some(c => c.service === s))) res.push(comApi({ servico: s, nome: s, erro: 'nenhum canal ' + s + ' conectado no Buffer' }));
  for (const c of alvo) {
    const nome = c.displayName || c.name || c.service;
    if (c.isDisconnected || c.isLocked) { res.push(comApi({ servico: c.service, nome, erro: 'canal desconectado ou bloqueado no Buffer' })); continue; }
    // rede só de vídeo (YouTube) num post de imagem: pula em silêncio — não é erro, é o formato
    if (!video && !(REDES[c.service] || {}).imagens && REDES[c.service]) continue;
    // TikTok só com vídeo: post de foto vindo de fora teve 0 visualização (análise de 27/11)
    if (!video && c.service === 'tiktok') continue;
    const mp = montarPost(c, k, urls, permalink, video);
    if (mp.pular) { res.push(comApi({ servico: c.service, nome, erro: mp.pular })); continue; }
    try {
      const r = (await gql(CRIAR, { input: mp.input })).createPost || {};
      if (r.post && r.post.id) { res.push(comApi({ servico: c.service, nome, id: r.post.id })); log('Buffer ' + c.service + ': ' + r.post.id); }
      else res.push(comApi({ servico: c.service, nome, erro: r.message || 'o Buffer não devolveu o post' }));
    } catch (e) { res.push(comApi({ servico: c.service, nome, erro: e.message })); }
  }
  return res;
}

// vídeo longo (v9.1): só no canal do YouTube, com título, descrição (capítulos e fontes) e capa
// capa: o Buffer recusa imagem de capa própria ("thumbnailUrl") e a escolha de quadro (thumbnailOffset) não vale para o
// YouTube — o vídeo vai sem nada e o YouTube escolhe. A capa desenhada pelo robô chega no Telegram para trocar à mão
// no YouTube Studio, se quiser (o YouTube só libera capa personalizada para canal verificado).
async function publicarNoYoutube({ url, titulo, descricao }) {
  const yt = (await canais()).find(c => c.service === 'youtube' && !c.isDisconnected && !c.isLocked);
  if (!yt) throw new Error('nenhum canal do YouTube conectado no Buffer');
  const input = { channelId: yt.id, text: cortar(semSinais(descricao), 4900), schedulingType: 'automatic', mode: 'shareNow',
    assets: [{ video: { url } }],
    // categoria 25 = Notícias e política
    metadata: { youtube: { title: cortar(semSinais(titulo), 100), privacy: 'public', madeForKids: false, notifySubscribers: true, categoryId: '25' } } };
  const r = (await gql(CRIAR, { input })).createPost || {};
  if (!(r.post && r.post.id)) throw new Error(r.message || 'o Buffer não devolveu o post do YouTube');
  return { id: r.post.id, canal: yt.displayName || yt.name };
}

module.exports = { gql, publicarNoYoutube, publicarNasRedes, canais, montarPost, textoParaRede, redesEscolhidas, temBuffer, cortar, REDES, CRIAR };
