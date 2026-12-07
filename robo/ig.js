// 🐍 Ferramentas do Instagram — v4.0
//   node robo/ig.js teste    → diz se o token vale, que conta ele enxerga e quanta cota sobra (NÃO publica)
//   node robo/ig.js renovar  → renova o token de 60 dias e regrava o segredo IG_TOKEN
//   node robo/ig.js metricas → números dos posts publicados (metricas/ultimo.json; resumo no Telegram só no Run workflow)
const log = (...a) => console.log(new Date().toISOString(), ...a);
const ig = require('./instagram');

async function telegram(texto) {
  const t = process.env.TELEGRAM_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!t || !chat) { log('(sem Telegram configurado)'); return; }
  await fetch('https://api.telegram.org/bot' + t + '/sendMessage', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: String(chat), text: texto, link_preview_options: { is_disabled: true } })
  }).catch(e => log('Telegram falhou:', e.message));
}

async function teste() {
  const d = await ig.diagnostico();
  const dias = await ig.diasQueFaltam();
  const linhas = ['✅ Instagram conectado', 'Conta: @' + d.usuario + ' (id ' + d.id + ')'];
  if (d.seguidores != null) linhas.push('Seguidores: ' + d.seguidores + ' · posts: ' + d.publicados);
  if (d.cota != null) linhas.push('Cota: ' + d.usoCota + ' de ' + d.cota + ' publicações nas últimas 24h');
  linhas.push(dias == null ? 'Validade do token: a Meta não informou (renovo mesmo assim toda semana)'
    : dias > 3000 ? 'Token sem prazo de validade (token de Página) — nada a renovar'
    : 'Token vence em ~' + dias + ' dia(s)');
  // v12.1: sem instagram_manage_insights o relatório de métricas sai zerado
  const perm = await ig.permissoesDoToken().catch(() => null);
  if (perm) linhas.push(perm.faltam.length ? '⚠️ Permissões que faltam no token: ' + perm.faltam.join(', ') + ' — gere o token de novo marcando essas'
    : '✅ Permissões: publicar e ler métricas');
  // Facebook: só existe no caminho do Facebook
  const fb = require('./facebook');
  if (!fb.temCaminhoFacebook()) linhas.push('Facebook: fora (este token é só do Instagram)');
  else {
    try { const p = await fb.diagnostico(); linhas.push('Facebook: Página "' + p.nome + '" (id ' + p.id + ')'); }
    catch (e) { linhas.push('⚠️ Facebook: ' + e.message); }
  }
  // Buffer (v7.0): lista os canais e diz quais o config.yml manda usar
  const bf = require('./buffer');
  if (!bf.temBuffer()) linhas.push('Buffer: fora (sem o segredo BUFFER_API_KEY)');
  else {
    try {
      const fs = require('fs'), path = require('path');
      const cfg = require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', 'config.yml'), 'utf8')) || {};
      const usar = bf.redesEscolhidas(cfg);
      const cs = await bf.canais();
      linhas.push('Buffer: ' + cs.length + ' canal(is)' + (usar.length ? ' · o robô usa: ' + usar.join(', ') : ' · buffer_redes vazio no config.yml (desligado)'));
      for (const c of cs) linhas.push('  ' + (usar.includes(c.service) ? '✅' : '➖') + ' ' + c.service + ': ' + (c.displayName || c.name) + (c.isDisconnected ? ' (DESCONECTADO)' : ''));
    } catch (e) { linhas.push('⚠️ Buffer: ' + e.message); }
  }
  linhas.push('', 'Nada foi publicado: isto é só um teste de conexão.');
  const msg = linhas.join('\n');
  console.log(msg);
  await telegram(msg);
}

// renova o token e regrava o segredo IG_TOKEN pelo gh (precisa do JARARACA_PAT com Secrets: write)
async function renovar() {
  const dias = await ig.diasQueFaltam();
  if (dias != null && dias > 20) { log('token ainda tem ' + dias + ' dia(s): não precisa renovar'); return; }
  // sem saber a validade e sem app id/secret, não há o que renovar: melhor calar do que
  // mandar aviso de erro toda semana
  if (dias == null && !/^IGAA/.test(process.env.IG_TOKEN || '') && !process.env.META_APP_SECRET) {
    log('validade desconhecida e sem META_APP_SECRET: nada a renovar'); return;
  }
  const r = await ig.renovarToken();
  if (!r.token) throw new Error('a Meta não devolveu token novo');
  const repo = process.env.GITHUB_REPOSITORY;
  const pat = process.env.JARARACA_PAT;
  if (!repo || !pat) throw new Error('sem GITHUB_REPOSITORY/JARARACA_PAT para regravar o segredo');
  require('child_process').execFileSync('gh', ['secret', 'set', 'IG_TOKEN', '--repo', repo, '--body', r.token],
    { env: Object.assign({}, process.env, { GH_TOKEN: pat }), stdio: 'inherit' });
  // v12.5: renovação que deu certo não gera mensagem (só a falha avisa, no catch lá embaixo)
  log('token renovado por ~' + r.dias + ' dia(s) e segredo regravado');
}

// números de cada post publicado pelo robô → metricas/ (o workflow salva no repositório).
// v12.5: o relatório da segunda (cron) não vai mais ao Telegram; só o aviso de token/permissão com problema.
// Pelo "Run workflow" (metricas), o resumo continua chegando, porque foi pedido na hora.
async function metricas() {
  const m = require('./metricas');
  const rel = await m.coletar();
  const resumo = m.resumoTelegram(rel);
  console.log(resumo);
  if (process.env.GITHUB_EVENT_NAME !== 'schedule') await telegram(resumo);
  else if (rel.aviso) await telegram('⚠️ Métricas do Instagram: ' + rel.aviso);
}

const comando = process.argv[2] || 'teste';
const tarefas = { teste, renovar, metricas };
if (!tarefas[comando]) { console.error('uso: node robo/ig.js teste|renovar|metricas'); process.exit(1); }
tarefas[comando]().catch(async e => {
  const msg = '⚠️ Instagram (' + comando + '): ' + e.message
    + (e.codigo === 190 ? '\n\nO token venceu ou foi revogado. Gere outro no painel da Meta e atualize o segredo IG_TOKEN.' : '');
  console.error(msg);
  await telegram(msg);
  process.exit(1);
});
