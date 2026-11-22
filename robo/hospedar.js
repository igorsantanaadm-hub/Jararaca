// 🐍 Hospedagem pública da arte — v4.0
// O Instagram não aceita upload: ele busca a imagem numa URL pública. Como o repo do
// robô é privado, a arte a publicar é copiada para um repositório PÚBLICO de mídia
// (jararaca-midia) e o endereço raw.githubusercontent é o que vai para a Meta.
// Só a arte aprovada sobe. Pauta, checagem e memória continuam no repo privado.

const fs = require('fs');
const path = require('path');

const DONO = () => (process.env.GITHUB_REPOSITORY || '').split('/')[0] || process.env.GITHUB_DONO || '';
const REPO_MIDIA = () => process.env.MIDIA_REPO || 'jararaca-midia';
const RAMO = () => process.env.MIDIA_RAMO || 'main';
const pat = () => { const t = process.env.JARARACA_PAT; if (!t) throw new Error('falta o segredo JARARACA_PAT (token do GitHub)'); return t; };

const urlPublica = caminho => 'https://raw.githubusercontent.com/' + DONO() + '/' + REPO_MIDIA() + '/' + RAMO() + '/' + caminho;

async function github(metodo, caminho, corpo) {
  const r = await fetch('https://api.github.com' + caminho, {
    method: metodo,
    headers: { authorization: 'Bearer ' + pat(), accept: 'application/vnd.github+json', 'user-agent': 'jararaca-robo' },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(60000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const alvo = DONO() + '/' + REPO_MIDIA();
    const dica = r.status === 403 ? ' → o JARARACA_PAT não tem permissão de ESCRITA em ' + alvo
        + '. Em github.com/settings/personal-access-tokens, abra o token e confira: Repository access = Only select repositories COM ' + REPO_MIDIA()
        + ', e Permissions → Contents = Read and write.'
      : r.status === 404 ? ' → não achei o repositório ' + alvo + ' (ele existe? está com esse nome exato?)'
      : r.status === 401 ? ' → o JARARACA_PAT está inválido ou venceu.' : '';
    throw new Error('GitHub ' + r.status + ': ' + (j.message || '') + dica);
  }
  return j;
}

// sobe um arquivo (sobrescreve se já existir) e devolve a URL pública
async function subir(arquivoLocal, caminhoRemoto) {
  const conteudo = fs.readFileSync(arquivoLocal).toString('base64');
  const api = '/repos/' + DONO() + '/' + REPO_MIDIA() + '/contents/' + caminhoRemoto;
  let sha;
  try { sha = (await github('GET', api + '?ref=' + RAMO())).sha; } catch (e) { /* não existe ainda */ }
  await github('PUT', api, { message: 'arte: ' + caminhoRemoto, content: conteudo, branch: RAMO(), sha });
  return urlPublica(caminhoRemoto);
}

// o Instagram publica JPEG; a arte sai em PNG e JPEG lado a lado (arte.js).
// Arte gerada antes da v4.0 só tem PNG: o Chrome converte na hora.
async function comoJpeg(png) {
  // vídeo do Reel (e qualquer coisa que não seja PNG) sobe como está
  if (!/\.png$/i.test(String(png))) {
    if (!fs.existsSync(png)) throw new Error('não achei o arquivo ' + path.basename(png) + ' no repositório');
    return png;
  }
  const jpg = String(png).replace(/\.png$/i, '.jpg');
  if (fs.existsSync(jpg)) return jpg;
  if (!fs.existsSync(png)) throw new Error('não achei a arte ' + path.basename(png) + ' no repositório');
  return require('./arte').pngParaJpeg(png);
}

// sobe todas as artes de uma pauta, na ordem, e devolve as URLs públicas
async function hospedarArtes(pautaId, arquivosPng, raiz) {
  if (!arquivosPng.length) throw new Error('a pauta não tem arte para publicar');
  const urls = [];
  for (const png of arquivosPng) {
    const local = path.isAbsolute(png) ? png : path.join(raiz, png);
    const jpg = await comoJpeg(local);
    urls.push(await subir(jpg, 'posts/' + pautaId + '/' + path.basename(jpg)));
  }
  return urls;
}

module.exports = { hospedarArtes, subir, urlPublica, comoJpeg };
