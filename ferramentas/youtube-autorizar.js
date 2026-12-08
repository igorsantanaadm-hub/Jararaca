// Autoriza o robô a subir vídeos no canal do YouTube (uma vez só; roda no SEU computador).
// Uso, na pasta do Jararaca:  node ferramentas/youtube-autorizar.js ID_DO_CLIENTE SEGREDO_DO_CLIENTE
// Abre o navegador, você escolhe o canal e autoriza; no fim aparece o YOUTUBE_REFRESH_TOKEN para gravar no GitHub.
// Passo a passo completo: docs/youtube-automatico.md
const http = require('http');
const { execFile } = require('child_process');
const { ESCOPOS } = require('../robo/youtube');

const [clientId, clientSecret] = process.argv.slice(2).map(s => String(s || '').trim());
if (!clientId || !clientSecret) {
  console.log('Uso: node ferramentas/youtube-autorizar.js ID_DO_CLIENTE SEGREDO_DO_CLIENTE\n(os dois aparecem no Google Cloud, em Clientes → o cliente "Computador")');
  process.exit(1);
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname !== '/') { res.writeHead(404); return res.end(); }
  const code = url.searchParams.get('code'), erro = url.searchParams.get('error');
  const fim = (txt, ok) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<h2>' + txt + '</h2><p>Pode fechar esta aba e voltar ao terminal.</p>'); servidor.close(); if (!ok) process.exitCode = 1; };
  if (erro || !code) { console.log('\n❌ Autorização recusada: ' + (erro || 'sem código')); return fim('Autorização recusada.', false); }
  try {
    const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect, grant_type: 'authorization_code' }) }).then(r => r.json());
    if (!t.refresh_token) throw new Error(t.error_description || t.error || 'o Google não devolveu o refresh_token');
    const c = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { authorization: 'Bearer ' + t.access_token } }).then(r => r.json());
    const canal = ((c.items || [])[0] || {}).snippet;
    console.log('\n✅ Autorizado. Canal: ' + (canal ? canal.title : '(não consegui ler o nome)'));
    if (canal && !/jararaca/i.test(canal.title)) console.log('⚠️  Esse não parece o canal do Jararaca. Se for o errado, rode de novo e escolha o canal certo na tela do Google.');
    console.log('\nGrave no GitHub (Jararaca → Settings → Secrets and variables → Actions → New repository secret):');
    console.log('  YOUTUBE_CLIENT_ID      = o ID do cliente que você usou aqui');
    console.log('  YOUTUBE_CLIENT_SECRET  = o segredo do cliente que você usou aqui');
    console.log('  YOUTUBE_REFRESH_TOKEN  = ' + t.refresh_token);
    console.log('\nNão mande o YOUTUBE_REFRESH_TOKEN para ninguém: com ele dá para publicar no canal.');
    fim('✅ Autorizado' + (canal ? ': ' + canal.title : ''), true);
  } catch (e) {
    console.log('\n❌ ' + e.message);
    fim('Deu erro: ' + e.message, false);
  }
});

let redirect = '';
servidor.listen(0, '127.0.0.1', () => {
  redirect = 'http://127.0.0.1:' + servidor.address().port;
  const link = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code',
    scope: ESCOPOS.join(' '), access_type: 'offline', prompt: 'consent select_account' });
  console.log('Abrindo o navegador. Se não abrir, copie este link:\n\n' + link + '\n');
  console.log('Na tela do Google: escolha a conta e o CANAL do Jararaca. Se aparecer "O Google não verificou este app",');
  console.log('clique em Avançado → Acessar (não seguro) e depois em Continuar/Permitir. É o seu próprio app.\n');
  if (process.platform === 'win32') execFile('cmd', ['/c', 'start', '', link.replace(/&/g, '^&')]);
  else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [link]);
});
