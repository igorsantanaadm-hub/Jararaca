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

// 20/12/2026 (J261220-2): o GitHub devolveu 403 "The rule did not run because of a timeout" ao subir o vídeo longo.
// Isso é falha passageira dele (as regras do repositório não terminaram a tempo), não falta de permissão:
// tenta de novo, e só culpa o token num 403 de verdade.
const passageiro = (status, msg) => [500, 502, 503, 504].includes(status) || (status === 403 && /did not run because of a timeout|secondary rate limit/i.test(msg || ''));
const dormir = ms => new Promise(r => setTimeout(r, ms));
async function github(metodo, caminho, corpo, tentativas = 4) {
  let r, j;
  for (let t = 1; ; t++) {
    try {
      r = await fetch('https://api.github.com' + caminho, {
        method: metodo,
        headers: { authorization: 'Bearer ' + pat(), accept: 'application/vnd.github+json', 'user-agent': 'jararaca-robo' },
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: AbortSignal.timeout(metodo === 'PUT' ? 180000 : 60000)
      });
    } catch (e) { if (t < tentativas) { await dormir(github.espera * t); continue; } throw new Error('GitHub sem resposta (' + e.message + ')'); }
    j = await r.json().catch(() => ({}));
    if (r.ok || !passageiro(r.status, j.message) || t >= tentativas) break;
    console.log(new Date().toISOString(), 'GitHub ' + r.status + ' (' + (j.message || '') + '): tentando de novo (' + t + ')');
    await dormir(github.espera * t);
  }
  if (!r.ok) {
    const alvo = DONO() + '/' + REPO_MIDIA();
    const dica = passageiro(r.status, j.message) ? ' → falha passageira do GitHub (tentei ' + tentativas + ' vezes), não é o token.'
      : r.status === 403 ? ' → o JARARACA_PAT não tem permissão de ESCRITA em ' + alvo
        + '. Em github.com/settings/personal-access-tokens, abra o token e confira: Repository access = Only select repositories COM ' + REPO_MIDIA()
        + ', e Permissions → Contents = Read and write.'
      : r.status === 404 ? ' → não achei o repositório ' + alvo + ' (ele existe? está com esse nome exato?)'
      : r.status === 401 ? ' → o JARARACA_PAT está inválido ou venceu.' : '';
    throw new Error('GitHub ' + r.status + ': ' + (j.message || '') + dica);
  }
  return j;
}
github.espera = 20000;   // ms entre tentativas (cresce a cada uma); os testes zeram

// 20/12/2026 (J261220-2): no render remoto (que roda DENTRO do jararaca-midia), o vídeo longo subia pela API de
// arquivos com o ROBO_PAT e caiu duas vezes em 403. Lá o arquivo vai por git push na cópia do próprio repositório
// (MIDIA_DIR, com o token do workflow): sem depender do PAT e sem o limite da API para arquivo grande.
const git = (dir, ...a) => require('child_process').execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', timeout: 300000 });
async function subirPorGit(dir, arquivoLocal, caminhoRemoto) {
  const destino = path.join(dir, caminhoRemoto);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.copyFileSync(arquivoLocal, destino);
  git(dir, 'config', 'user.name', 'jararaca-robo'); git(dir, 'config', 'user.email', 'jararaca-robo@users.noreply.github.com');
  git(dir, 'add', '--sparse', '--', caminhoRemoto);
  try { git(dir, 'diff', '--cached', '--quiet'); return urlPublica(caminhoRemoto); } catch (e) { /* tem mudança: segue */ }
  git(dir, 'commit', '-q', '-m', 'arte: ' + caminhoRemoto);
  for (let t = 1; ; t++) {
    try { git(dir, 'push', '-q', 'origin', 'HEAD:' + RAMO()); break; }
    catch (e) {
      if (t >= 4) throw new Error('git push para ' + REPO_MIDIA() + ' falhou: ' + String(e.message).slice(0, 200));
      git(dir, 'pull', '-q', '--rebase', 'origin', RAMO());
      await dormir(github.espera / 4 * t);
    }
  }
  return urlPublica(caminhoRemoto);
}

// 31/12/2026 (J261230-51): a API de arquivos recusou um Reel de 41 MB (422 "file is too large"; 29 MB ainda passava).
// Acima do limite, o arquivo vai por git push numa cópia rasa e temporária do repositório de mídia (sem baixar as artes antigas).
// O token vai por variável de ambiente: na linha de comando ele apareceria na mensagem de erro, que segue para o Telegram.
const LIMITE_API = 30 * 1024 * 1024;
const urlRepo = () => 'https://github.com/' + DONO() + '/' + REPO_MIDIA() + '.git';
async function subirGrande(arquivoLocal, caminhoRemoto, origem = urlRepo()) {
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'midia-')), dir = path.join(tmp, 'copia');
  const chaves = { GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
    GIT_CONFIG_VALUE_0: 'AUTHORIZATION: basic ' + Buffer.from('x-access-token:' + pat()).toString('base64') };
  const antes = {};
  for (const k of Object.keys(chaves)) { antes[k] = process.env[k]; process.env[k] = chaves[k]; }
  try {
    git(tmp, 'clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', '--branch', RAMO(), origem, dir);
    return await subirPorGit(dir, arquivoLocal, caminhoRemoto);
  } finally {
    for (const k of Object.keys(chaves)) { if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k]; }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* sobra de pasta temporária não derruba a publicação */ }
  }
}

// sobe um arquivo (sobrescreve se já existir) e devolve a URL pública
async function subir(arquivoLocal, caminhoRemoto) {
  const dir = process.env.MIDIA_DIR;
  if (dir && fs.existsSync(path.join(dir, '.git'))) {
    // reserva: se o git push não der, tenta pela API (o caminho de antes) antes de desistir
    try { return await subirPorGit(dir, arquivoLocal, caminhoRemoto); }
    catch (e) { console.log(new Date().toISOString(), 'git push falhou (' + String(e.message).slice(0, 160) + '): subindo pela API'); }
  }
  if (fs.statSync(arquivoLocal).size > LIMITE_API) return subirGrande(arquivoLocal, caminhoRemoto);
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

module.exports = { hospedarArtes, subir, subirPorGit, subirGrande, LIMITE_API, urlRepo, urlPublica, comoJpeg, github, passageiro };
