// Vídeo longo direto na API oficial do YouTube (v12.9, 08/12/2026).
// Desde 02/11/2026 o Google não deixa mais "privado" o vídeo subido por app não auditado, e o envio
// tem cota própria (100 por dia, grátis). Então o robô sobe sozinho, PÚBLICO, sem Buffer nem serviço no meio.
// Segredos: YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET e YOUTUBE_REFRESH_TOKEN (gerado uma vez com
// `node ferramentas/youtube-autorizar.js`; passo a passo em docs/youtube-automatico.md).

const ESCOPOS = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly'];   // 28/12/2026: retenção (robo/retencao.js). Autorização antiga continua enviando vídeo
const env = n => String(process.env[n] || '').trim();
const configurado = () => !!(env('YOUTUBE_CLIENT_ID') && env('YOUTUBE_CLIENT_SECRET') && env('YOUTUBE_REFRESH_TOKEN'));

async function lerJson(r, oque) {
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) { /* não é JSON */ }
  if (!r.ok) {
    const msg = (j && j.error && (j.error.message || j.error_description || j.error)) || (j && j.error_description) || t.slice(0, 200);
    throw new Error(oque + ': ' + r.status + ' ' + (typeof msg === 'string' ? msg : JSON.stringify(msg)).slice(0, 250));
  }
  return j || {};
}

async function tokenDeAcesso() {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('YOUTUBE_CLIENT_ID'), client_secret: env('YOUTUBE_CLIENT_SECRET'),
      refresh_token: env('YOUTUBE_REFRESH_TOKEN'), grant_type: 'refresh_token' }) });
  const j = await lerJson(r, 'login no Google');
  if (!j.access_token) throw new Error('login no Google: sem access_token');
  return j.access_token;
}

// o YouTube aceita título até 100 caracteres, descrição até 5.000 e recusa "<" e ">"
const limpo = (t, n) => String(t || '').replace(/[<>]/g, '').trim().slice(0, n);

function metadados({ titulo, descricao, ia = true }) {
  return {
    snippet: { title: limpo(titulo, 100), description: limpo(descricao, 5000), categoryId: '25',   // 25 = Notícias e política
      defaultLanguage: 'pt-BR', defaultAudioLanguage: 'pt-BR' },
    // a narração é feita por IA: o YouTube pede essa marcação (como o Buffer faz nos Shorts)
    status: { privacyStatus: 'public', selfDeclaredMadeForKids: false, containsSyntheticMedia: !!ia, embeddable: true }
  };
}

// os últimos envios do canal, para não subir o mesmo vídeo duas vezes (rodada que caiu no meio do envio)
async function jaNoCanal(token, titulo) {
  const h = { authorization: 'Bearer ' + token };
  const c = await lerJson(await fetch('https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true', { headers: h }), 'canal');
  const lista = (((c.items || [])[0] || {}).contentDetails || {}).relatedPlaylists || {};
  if (!lista.uploads) return null;
  const p = await lerJson(await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=15&playlistId=' + lista.uploads, { headers: h }), 'últimos vídeos');
  const alvo = limpo(titulo, 100);
  const achado = (p.items || []).find(i => (i.snippet || {}).title === alvo);
  return achado ? achado.snippet.resourceId.videoId : null;
}

async function baixar(url, oque) {
  const r = await fetch(url, { signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error('baixar ' + oque + ': ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

// sobe o vídeo (envio "resumable": abre a sessão e manda o arquivo de uma vez) e, se houver, a capa
async function publicarNoYoutube({ url, titulo, descricao, capa, ia = true }) {
  const token = await tokenDeAcesso();
  const existente = await jaNoCanal(token, titulo);
  if (existente) return { id: existente, url: 'https://youtu.be/' + existente, repetido: true };
  const video = await baixar(url, 'o vídeo');
  const abre = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', body: JSON.stringify(metadados({ titulo, descricao, ia })),
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json; charset=UTF-8',
      'x-upload-content-type': 'video/mp4', 'x-upload-content-length': String(video.length) } });
  if (!abre.ok) await lerJson(abre, 'abrir o envio');
  const sessao = abre.headers.get('location');
  if (!sessao) throw new Error('abrir o envio: o YouTube não devolveu o endereço da sessão');
  const envio = await fetch(sessao, { method: 'PUT', body: video, headers: { 'content-type': 'video/mp4' },
    signal: AbortSignal.timeout(900000) });
  const v = await lerJson(envio, 'enviar o vídeo');
  if (!v.id) throw new Error('enviar o vídeo: o YouTube não devolveu o id');
  const res = { id: v.id, url: 'https://youtu.be/' + v.id };
  // capa: só canal verificado por telefone pode trocar; se não der, o vídeo fica com a capa automática
  if (capa) {
    try {
      const img = await baixar(capa, 'a capa');
      await lerJson(await fetch('https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=' + v.id, {
        method: 'POST', body: img, headers: { authorization: 'Bearer ' + token, 'content-type': 'image/jpeg' } }), 'capa');
      res.capa = true;
    } catch (e) { res.capa_erro = e.message; }
  }
  return res;
}

module.exports = { ESCOPOS, configurado, tokenDeAcesso, metadados, publicarNoYoutube, limpo };
