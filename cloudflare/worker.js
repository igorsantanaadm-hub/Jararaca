// 🐍 Recepção do Jararaca na Cloudflare — v6.0
// O Telegram entrega cada clique aqui (webhook). O Worker responde "recebido" na hora, guarda o clique
// numa fila e manda o GitHub rodar o robô AGORA. O trabalho pesado (arte, IA, publicação) continua no GitHub.
// Também é o despertador dos agendamentos: no minuto marcado, chama o GitHub para publicar.
// v13.4: e das rodadas (diário 6h08 e 14h07, especiais 20h07 de Brasília), pelos Cron Triggers do wrangler.toml.
//
// Rotas:
//   POST /telegram                 ← o Telegram (confere o cabeçalho secreto do webhook)
//   GET  /robo/fila                ← o robô lê os cliques guardados            (Authorization: Bearer ROBO_SECRET)
//   POST /robo/fila/confirmar      ← o robô confirma até um update_id {ate}     (idem)
//   POST /robo/agenda              ← o robô marca/desmarca {id, quando|null}    (idem)
//   GET  /robo/agenda              ← consulta a agenda                          (idem)
//   (mensagens escritas: só respostas a pedidos do robô e o comando /pauta entram na fila)
//   GET  /instalar?chave=…         → liga o webhook do Telegram apontando para cá
//   GET  /desinstalar?chave=…      → desliga o webhook (o robô volta a buscar de hora em hora)
//
// Segredos (wrangler secret put): TELEGRAM_TOKEN, TELEGRAM_CHAT_ID, GITHUB_TOKEN, ROBO_SECRET, WEBHOOK_SECRET
// Variável (wrangler.toml): GITHUB_REPO = "dono/repositorio"
import { DurableObject } from 'cloudflare:workers';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const texto = (t, status = 200) => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

// v12.9 (08/12/2026): página inicial e política de privacidade do "Robô Jararaca" — o Google pede as duas
// para o app da API do YouTube ficar "Em produção" (robo/youtube.js). Páginas fixas, sem dado nenhum.
const pagina = (titulo, corpo) => new Response('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>' + titulo + '</title><style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6;color:#222}</style></head><body>'
  + corpo + '</body></html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
const INICIO = '<h1>Jararaca</h1><p>Jararaca é um perfil de notícias e análise política nas redes sociais (Instagram <a href="https://www.instagram.com/jararacacorp/">@jararacacorp</a> e canal no YouTube).</p>'
  + '<p>O <strong>Robô Jararaca</strong> é a ferramenta interna do próprio canal que prepara os posts e publica os vídeos no canal do Jararaca no YouTube. '
  + 'Ele não é oferecido a outras pessoas e só acessa a conta do próprio canal.</p><p><a href="/privacidade">Política de privacidade</a></p>';
const PRIVACIDADE = '<h1>Política de privacidade — Robô Jararaca</h1><p>Última atualização: 8 de dezembro de 2026.</p>'
  + '<p>O Robô Jararaca é uma ferramenta de uso interno do canal Jararaca. Ele usa a API de Dados do YouTube, com a autorização do próprio dono do canal, apenas para:</p>'
  + '<ul><li>enviar ao canal do Jararaca os vídeos produzidos pelo próprio canal, com título, descrição e capa;</li>'
  + '<li>ler a lista de vídeos recentes do mesmo canal, para não enviar o mesmo vídeo duas vezes.</li></ul>'
  + '<p><strong>Dados de outras pessoas:</strong> o robô não coleta, guarda, vende nem compartilha dados de usuários do YouTube ou de qualquer outra pessoa.</p>'
  + '<p><strong>Credenciais:</strong> a autorização do canal fica guardada de forma criptografada nos segredos do repositório do projeto e é usada só para as ações acima. '
  + 'O dono do canal pode revogá-la a qualquer momento em <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.</p>'
  + '<p>O uso dos dados recebidos das APIs do Google segue a <a href="https://developers.google.com/terms/api-services-user-data-policy">Política de dados do usuário dos serviços de API do Google</a> '
  + 'e os <a href="https://www.youtube.com/t/terms">Termos de Serviço do YouTube</a>. Política de privacidade do Google: <a href="https://policies.google.com/privacy">policies.google.com/privacy</a>.</p>'
  + '<p><a href="/">Início</a></p>';

// comparação sem vazar tempo (evita adivinhar o segredo letra por letra)
function igual(a, b) {
  a = String(a || '').trim(); b = String(b || '').trim();   // segredo colado com Enter/espaço no fim não pode quebrar tudo
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function tg(env, metodo, corpo) {
  const r = await fetch('https://api.telegram.org/bot' + String(env.TELEGRAM_TOKEN || '').trim() + '/' + metodo, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
  return r.json().catch(() => ({ ok: false, description: 'HTTP ' + r.status }));
}

// manda o GitHub rodar um workflow (evento repository_dispatch): "telegram"/"agendada" → Cliques,
// "diario" → Diário (com a rodada), "especial" → Especiais
async function disparar(env, tipo, dados) {
  const r = await fetch('https://api.github.com/repos/' + env.GITHUB_REPO + '/dispatches', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + String(env.GITHUB_TOKEN || '').trim(), accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28', 'user-agent': 'jararaca-worker', 'content-type': 'application/json' },
    body: JSON.stringify(dados ? { event_type: tipo, client_payload: dados } : { event_type: tipo }) });
  if (r.status !== 204) throw new Error('GitHub respondeu ' + r.status + ': ' + (await r.text()).slice(0, 200));
}

// é um comando que o robô atende? /pauta (pauta sob encomenda) e, desde a v12.5, /agenda e /ajuda
// (mesmas regras do robo/cliques.js → lerComandoPauta e lerComando)
const ehPauta = t => /^\/pauta(?:@\w+)?(?:\s|$)/i.test(String(t || ''));
const ehComando = t => ehPauta(t) || /^\/(agenda|ajuda|help|start)(?:@\w+)?$/i.test(String(t || '').trim());

// quem mandou o update (clique ou mensagem)
const autor = u => String(((u.callback_query || u.message || {}).from || {}).id || '');

// v13.4: o que cada horário do [triggers] (wrangler.toml) dispara. O cron do GitHub chegava horas atrasado.
const RODADAS = {
  '8 9 * * *': ['diario', { rodada: 'manha' }],
  '7 17 * * *': ['diario', { rodada: 'tarde' }],
  '7 23 * * *': ['especial', { origem: 'worker' }]   // todo dia; na quarta o robô não tem especial e para
};

export default {
  // despertador das rodadas: chama o GitHub na hora; se ele não atender, tenta de novo em 1 min (3 vezes)
  async scheduled(event, env, ctx) {
    const r = RODADAS[event.cron];
    if (!r) { console.log('horário sem rodada: ' + event.cron); return; }
    for (let i = 1; i <= 3; i++) {
      try { await disparar(env, r[0], r[1]); console.log('rodada disparada: ' + r[0] + ' ' + JSON.stringify(r[1])); return; }
      catch (e) { console.log('disparo da rodada falhou (' + i + '/3): ' + e.message); if (i < 3) await new Promise(ok => setTimeout(ok, 60000)); }
    }
  },

  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const central = env.JARARACA.get(env.JARARACA.idFromName('jararaca'));

    // ---- o Telegram entregando um clique
    if (url.pathname === '/telegram' && req.method === 'POST') {
      if (!igual(req.headers.get('x-telegram-bot-api-secret-token'), env.WEBHOOK_SECRET)) return texto('não', 401);
      const u = await req.json().catch(() => null);
      if (!u || typeof u.update_id !== 'number') return texto('ok');
      // só o dono manda no robô; clique de outra pessoa só tem o reloginho apagado
      if (autor(u) !== String(env.TELEGRAM_CHAT_ID || '').trim()) {
        if (u.callback_query) ctx.waitUntil(tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id }));
        return texto('ok');
      }
      // mensagem solta (que não responde a um pedido do robô) é ignorada pelo robô: nem guarda.
      // Exceções: os comandos /pauta <assunto>, /agenda e /ajuda, que o robô lê da fila como um clique.
      if (u.message && !u.message.reply_to_message && !ehComando(u.message.text)) return texto('ok');
      // guarda ANTES de responder: se falhar, devolve erro e o Telegram entrega de novo
      await central.fetch('https://central/guardar', { method: 'POST', body: JSON.stringify(u) });
      if (u.callback_query) ctx.waitUntil(tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id, text: '⏳ recebido — o robô responde em 1 a 2 min' })
        .then(r => console.log('recebido ' + u.update_id + ': ' + (r.ok ? 'ok' : 'RECUSADO — ' + r.description))));
      // se o GitHub não atender agora, o clique continua na fila e a rodada de segurança pega
      ctx.waitUntil(disparar(env, 'telegram').then(() => console.log('GitHub chamado (' + u.update_id + ')'), e => console.log('disparo falhou: ' + e.message)));
      return texto('ok');
    }

    // ---- o robô (GitHub Actions) conversando com a fila e a agenda
    if (url.pathname.startsWith('/robo/')) {
      if (!String(env.ROBO_SECRET || '').trim() || !igual(req.headers.get('authorization'), 'Bearer ' + String(env.ROBO_SECRET).trim())) return json({ ok: false, erro: 'sem autorização' }, 401);
      return central.fetch('https://central' + url.pathname.slice(5), { method: req.method, body: req.method === 'POST' ? await req.text() : undefined });
    }

    // ---- ligar / desligar o webhook (abre no navegador uma vez)
    if (url.pathname === '/instalar' || url.pathname === '/desinstalar') {
      if (!igual(url.searchParams.get('chave'), env.ROBO_SECRET)) return texto('chave errada', 401);
      // diz SEMPRE em qual bot está mexendo: um token trocado ligaria o webhook no bot errado (aconteceu na instalação)
      const eu = await tg(env, 'getMe', {});
      const bot = eu.ok ? '@' + eu.result.username + ' (' + eu.result.first_name + ')' : '⚠️ token não aceito pelo Telegram: ' + eu.description;
      if (url.pathname === '/desinstalar') {
        const r = await tg(env, 'deleteWebhook', { drop_pending_updates: false });
        return texto('Bot: ' + bot + '\n' + (r.ok ? '✅ webhook desligado. O robô volta a buscar os cliques sozinho — apague o segredo JARARACA_WORKER_URL no GitHub.' : '⚠️ ' + r.description));
      }
      const r = await tg(env, 'setWebhook', { url: url.origin + '/telegram', secret_token: String(env.WEBHOOK_SECRET || '').trim(),
        allowed_updates: ['callback_query', 'message'], drop_pending_updates: false, max_connections: 5 });
      const info = await tg(env, 'getWebhookInfo', {});
      return texto('Bot: ' + bot + '\n' + (r.ok ? '✅ webhook ligado: ' + url.origin + '/telegram\nCliques esperando no Telegram: ' + ((info.result || {}).pending_update_count || 0) + ' (chegam aqui em seguida).' : '⚠️ ' + r.description));
    }

    if (req.method === 'GET' && url.pathname === '/privacidade') return pagina('Política de privacidade — Robô Jararaca', PRIVACIDADE);
    if (req.method === 'GET' && url.pathname === '/') return pagina('Jararaca', INICIO);
    return texto('🐍 Jararaca: recepção no ar.');
  }
};

// A "central": um único objeto durável guarda a fila de cliques e a agenda, com consistência forte
// (o que foi gravado aparece na leitura seguinte) e um despertador (alarm) para os agendamentos.
export class Central extends DurableObject {
  async fetch(req) {
    const caminho = new URL(req.url).pathname;
    const corpo = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const st = this.ctx.storage;

    if (caminho === '/guardar') {
      // chave com zeros à esquerda: a listagem sai na ordem dos cliques
      await st.put('u:' + String(corpo.update_id).padStart(16, '0'), corpo);
      return json({ ok: true });
    }
    if (caminho === '/fila') {
      const fila = await st.list({ prefix: 'u:', limit: 100 });
      return json({ ok: true, result: [...fila.values()] });
    }
    if (caminho === '/fila/confirmar') {
      const ate = Number(corpo.ate);
      if (!Number.isFinite(ate)) return json({ ok: false, erro: 'faltou "ate"' }, 400);
      const fila = await st.list({ prefix: 'u:' });
      const apagar = [...fila.entries()].filter(([, u]) => u.update_id <= ate).map(([k]) => k);
      for (let i = 0; i < apagar.length; i += 128) await st.delete(apagar.slice(i, i + 128));
      return json({ ok: true, apagados: apagar.length });
    }
    if (caminho === '/agenda') {
      const agenda = (await st.get('agenda')) || {};
      if (req.method === 'POST') {
        if (!/^J\d{6}-\d+$/.test(String(corpo.id || ''))) return json({ ok: false, erro: 'id inválido' }, 400);
        if (corpo.quando && Number.isFinite(Date.parse(corpo.quando))) agenda[corpo.id] = new Date(corpo.quando).toISOString();
        else delete agenda[corpo.id];
        await st.put('agenda', agenda);
        await this.programar(agenda);
      }
      return json({ ok: true, agenda, despertador: await st.getAlarm() });
    }
    return json({ ok: false, erro: 'rota desconhecida' }, 404);
  }

  // acorda no horário mais cedo da agenda
  async programar(agenda) {
    const horas = Object.values(agenda).map(Date.parse).filter(Number.isFinite);
    if (horas.length) await this.ctx.storage.setAlarm(Math.min(...horas));
    else await this.ctx.storage.deleteAlarm();
  }

  async alarm() {
    const st = this.ctx.storage;
    const agenda = (await st.get('agenda')) || {};
    const agora = Date.now();
    const vencidas = Object.keys(agenda).filter(id => Date.parse(agenda[id]) <= agora + 5000);
    if (vencidas.length) {
      try {
        await disparar(this.env, 'agendada');   // o robô publica tudo o que venceu (lê o horário na própria pauta)
        for (const id of vencidas) delete agenda[id];
        await st.put('agenda', agenda);
      } catch (e) {
        console.log('disparo do agendamento falhou: ' + e.message + ' — tento de novo em 2 min');
        await st.setAlarm(agora + 120000);
        return;
      }
    }
    await this.programar(agenda);
  }
}
