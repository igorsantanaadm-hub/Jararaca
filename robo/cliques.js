// 🐍 Leitor de cliques do Jararaca — v6.0
// Com o Worker da Cloudflare (cloudflare/LEIAME.md), roda na hora do clique e lê a fila guardada lá.
// Sem ele, acorda pelo cron do GitHub e lê os cliques pendentes direto no Telegram. Depois, atualiza as pautas.
// Botões: ✅ Aprovar (já reserva o horário) · ✏️ Ajustar (submenu) · 🗑 Descartar. Comandos: /agenda, /ajuda, /pauta.
// Não depende de nada do diario.js nem de pacotes: só Node puro.
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const DIR_PAUTAS = path.join(RAIZ, 'pautas');
const ARQ_OFFSET = path.join(RAIZ, 'telegram_offset.json');
const ARQ_CONFIRMAR = path.join(RAIZ, '.cliques-confirmar.json');   // até onde confirmar, depois do push (não vai para o git)
const log = (...a) => console.log(new Date().toISOString(), ...a);
// trim: segredo colado com Enter/espaço no fim fazia o TELEGRAM_CHAT_ID não bater com o id do dono (todo clique ignorado)
const segredo = n => { const v = String(process.env[n] || '').trim(); if (!v) throw new Error('falta o segredo ' + n); return v; };
const horaBR = () => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date());

// ------------------------------------------------------------------ pautas no disco
function lerPauta(id) {
  if (!/^J\d{6}-\d+$/.test(id)) return null;   // id fora do padrão: nem tenta abrir arquivo
  try { return JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, id + '.json'), 'utf8')); } catch (e) { return null; }
}
const salvarPauta = p => fs.writeFileSync(path.join(DIR_PAUTAS, p.id + '.json'), JSON.stringify(p, null, 2) + '\n');
const config = () => { try { return require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {}; } catch (e) { return {}; } };

// ------------------------------------------------------------------ botões
const BOTOES = id => ({ inline_keyboard: [[
  { text: '✅ Aprovar', callback_data: 'ap|' + id },
  { text: '✏️ Ajustar', callback_data: 'aj|' + id },
  { text: '🗑 Descartar', callback_data: 'de|' + id }],
  [{ text: '👁 Ver prévia (não aprova)', callback_data: 'pv|' + id }]] });
const SUBMENU = id => ({ inline_keyboard: [
  [{ text: '✂️ Mais curto', callback_data: 'mc|' + id }, { text: '🌶️ Mais ácido', callback_data: 'ma|' + id }],
  [{ text: '🔁 Outro formato', callback_data: 'of|' + id }],
  [{ text: '⌨️ Escrever instrução', callback_data: 'ei|' + id }],
  [{ text: '🪝 Trocar gancho', callback_data: 'gc|' + id }],
  [{ text: '📷 Com/sem foto de fundo', callback_data: 'ft|' + id }],
  [{ text: '🧹 Com/sem slide final (CTA)', callback_data: 'ct|' + id }],
  [{ text: '↩️ Voltar', callback_data: 'ca|' + id }]] });

// ------------------------------------------------------------------ regras puras (testáveis sem internet)
function lerCallback(data) {
  const s = String(data || '');
  // v12.1: "dt|J…|AAMMDDHH" agenda num horário de um dos próximos dias (só esta ação leva o 3º pedaço)
  const d = s.match(/^dt\|(J\d{6}-\d+)\|(\d{8})$/);
  if (d) return { acao: 'dt', id: d[1], slot: d[2] };
  // v12.5: dx = confirma o descarte de pauta aprovada · dv = desiste do descarte
  // v12.7: yu = "✅ Já subi no YouTube" (vídeo longo, que o Buffer não publica)
  const m = s.match(/^(ap|aj|de|dx|dv|gc|ca|ft|ct|mc|ma|of|ei|pb|ag|ah|a0|a1|a2|a3|st|vg|yu|pv|vr)\|(J\d{6}-\d+)$/);
  return m ? { acao: m[1], id: m[2] } : null;
}
// resposta escrita no Telegram: só vale se for resposta à mensagem em que o robô pediu a instrução
// (o id da pauta vai no texto do pedido, então não é preciso guardar estado nenhum)
function lerInstrucaoEscrita(msg) {
  const alvo = msg && msg.reply_to_message;
  if (!alvo || !/⌨️ instrução para/.test(String(alvo.text || ''))) return null;
  const id = (String(alvo.text).match(/J\d{6}-\d+/) || [])[0];
  const texto = String(msg.text || '').trim();
  return id && texto ? { id, texto: texto.slice(0, 400) } : null;
}
// horário escrito (v6.0): mesma ideia, mas para a mensagem "🕗 horário para J…"
function lerHorarioEscrito(msg) {
  const alvo = msg && msg.reply_to_message;
  if (!alvo || !/🕗 horário para/.test(String(alvo.text || ''))) return null;
  const id = (String(alvo.text).match(/J\d{6}-\d+/) || [])[0];
  const texto = String(msg.text || '').trim();
  return id && texto ? { id, texto: texto.slice(0, 80) } : null;
}
// comando /pauta <notícia ou assunto> (pauta sob encomenda): vale como mensagem solta, sem responder a nada.
// Devolve o texto do pedido ('' se veio só o comando) ou null se a mensagem não é o comando.
function lerComandoPauta(msg) {
  const m = String((msg && msg.text) || '').match(/^\/pauta(?:@\w+)?(?:\s+([\s\S]*))?$/i);
  return m ? require('./encomenda').limparPedido(m[1]) : null;
}
// 31/12/2026: "/pauta aprovar J…" e "/pauta descartar J…" (botões da Central, que só escreve o texto: quem envia é o Igor).
// Vale como o clique em ✅/🗑. Usa o /pauta porque o Worker já o deixa passar: não precisa publicar o Worker de novo.
// Só a frase exata: qualquer palavra a mais ("aprovar J… taxa") segue como pauta sob encomenda.
function lerDecisao(msg) {
  const m = String((msg && msg.text) || '').trim().match(/^\/pauta(?:@\w+)?\s+(aprovar|descartar)\s+(J\d{6}-\d+)$/i);
  return m ? (m[1].toLowerCase() === 'aprovar' ? 'ap|' : 'de|') + m[2].toUpperCase() : null;
}
// v12.5: /agenda (posts marcados, com botões) e /ajuda (o que dá para fazer). Devolve 'agenda', 'ajuda' ou null.
function lerComando(msg) {
  const m = String((msg && msg.text) || '').trim().match(/^\/(agenda|ajuda|help|start)(?:@\w+)?$/i);
  if (!m) return null;
  return m[1].toLowerCase() === 'agenda' ? 'agenda' : 'ajuda';
}
// chama o workflow "Pauta sob encomenda" (precisa de "actions: write" no cliques.yml e do GITHUB_TOKEN no env)
async function dispararEncomenda(pedido) {
  const repo = process.env.GITHUB_REPOSITORY, token = String(process.env.GITHUB_TOKEN || '').trim();
  if (!repo || !token) { log('sem GITHUB_TOKEN/GITHUB_REPOSITORY: não dá para chamar a pauta sob encomenda'); return false; }
  try {
    const r = await fetch('https://api.github.com/repos/' + repo + '/actions/workflows/encomenda.yml/dispatches', {
      method: 'POST', signal: AbortSignal.timeout(30000),
      headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'user-agent': 'jararaca-robo', 'content-type': 'application/json' },
      body: JSON.stringify({ ref: 'main', inputs: { pauta: pedido, origem: 'telegram' } }) });
    if (r.status === 204) return true;
    log('o GitHub recusou a pauta sob encomenda: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 150));
  } catch (e) { log('não consegui chamar a pauta sob encomenda: ' + e.message); }
  return false;
}
// fila vazia: diz se o motivo é webhook no lugar errado ou cliques parados que a leitura não pegou.
// Sem Worker, qualquer webhook rouba os cliques; com Worker, o webhook TEM de apontar para ele.
function diagnosticoFilaVazia(info, worker) {
  const url = (info && info.url) || '';
  if (worker) {
    if (!url) return 'o webhook do Telegram está desligado: os cliques ficam presos no Telegram. Abra ' + worker + '/instalar?chave=… para ligar.';
    if (url.indexOf(worker) !== 0) return 'o webhook do Telegram aponta para ' + url + ', não para o Worker (' + worker + ').';
    return null;
  }
  if (url) return 'há um webhook ativo neste bot (' + url + '): os cliques vão para lá, não para o robô. Apague com deleteWebhook.';
  if (info && info.pending_update_count > 0) return 'o Telegram diz ter ' + info.pending_update_count + ' clique(s) parado(s), mas a leitura voltou vazia: confira o telegram_offset.json.';
  return null;
}
const ATALHOS = { mc: 'curto', ma: 'acido', of: 'formato' };
const DEPOIS_DE_FECHADA = ['ca', 'ft', 'ct', 'aj', 'mc', 'ma', 'of', 'ei', 'pb', 'ag', 'ah', 'a0', 'a1', 'a2', 'a3', 'dt', 'de', 'dx', 'dv', 'yu'];

// ------------------------------------------------------------------ agenda (v4.0)
// Horários fixos, em Brasília. "já passou hoje" vira amanhã sozinho.
const SLOTS = { a1: { hora: 12, rotulo: '12h' }, a2: { hora: 19, rotulo: '19h' }, a3: { hora: 8, amanha: true, rotulo: 'amanhã 8h' } };
// v12.5: "🔁 Trocar horário" mostra 6 horários livres dos próximos dias (21h para os especiais) + ⌨️ outro dia/horário
const AGENDA = (id, agora = new Date(), lista, horas) => ({ inline_keyboard: botoesVagas(id, agora, lista, horas, 6).concat([
  [{ text: '⌨️ Outro dia/horário', callback_data: 'ah|' + id }, { text: '📅 Ver agenda', callback_data: 'vg|' + id }],
  [{ text: '✖️ Tirar da agenda', callback_data: 'a0|' + id }],
  [{ text: '↩️ Voltar', callback_data: 'ca|' + id }]]) });

// partes da hora de Brasília (puro, testável com uma data fixa)
function partesBR(agora) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const p = {};
  for (const x of f.formatToParts(agora)) if (x.type !== 'literal') p[x.type] = Number(x.value);
  return p;
}
// quando o slot cai, em ISO (o Brasil não tem mais horário de verão: -03:00 o ano todo)
function quandoSlot(codigo, agora = new Date()) {
  const s = SLOTS[codigo];
  if (!s) return null;
  const p = partesBR(agora);
  let d = new Date(Date.UTC(p.year, p.month - 1, p.day, s.hora + 3, 0, 0));
  if (s.amanha || s.hora * 60 <= p.hour * 60 + p.minute) d = new Date(d.getTime() + 86400000);
  return d.toISOString();
}
const rotuloSlot = codigo => (SLOTS[codigo] || {}).rotulo || codigo;

// ------------------------------------------------------------------ agenda dos próximos dias (v12.1)
// Os horários de costume (config.yml → horarios_agenda, padrão 12h e 19h) dos próximos 7 dias viram botões;
// horário já ocupado por outro post agendado some da lista. "📅 Ver agenda" mostra o que já está marcado.
const DIAS_AGENDA = 7;
const AGENDA_TESTE = { horas: null };   // só os testes usam: fixa os horários sem depender do config.yml
const horariosAgenda = () => {
  const h = (AGENDA_TESTE.horas || config().horarios_agenda || []).map(Number).filter(x => Number.isInteger(x) && x >= 0 && x <= 23);
  return h.length ? [...new Set(h)].sort((a, b) => a - b) : [12, 19];
};
// v12.5: especiais (Explica, Quanto custa?, Bote) saem no horário dos especiais (config.yml → horario_especiais).
// v13.1 (10/12/2026): 19h, NO LUGAR da notícia. Desde 21/12/2026 é 1 post por dia: dia de especial = só o especial.
// O vídeo longo do YouTube segue à parte (não entra na reserva automática).
const horarioEspeciais = () => { const h = Number(config().horario_especiais); return Number.isInteger(h) && h >= 0 && h <= 23 ? h : 19; };
// v13.1: notícia não vai para outro dia. A reserva automática só pega horário até X h depois de a pauta ficar pronta
// (config noticia_validade_horas; 0 = sem limite). Especial, /pauta e roteiro ficam de fora.
const ehNoticia = p => !!p && !p.especial && !p.encomenda && p.formato !== 'youtube_longo';
const validadeNoticia = () => { const h = Number(config().noticia_validade_horas); return Number.isFinite(h) && h >= 0 ? h : 14; };
const limiteDaNoticia = p => { const c = Date.parse((p && p.criado) || ''); const h = validadeNoticia();
  return ehNoticia(p) && c && h > 0 ? c + h * 3600000 : Infinity; };
// especial que chegou e ainda não foi aprovado: o horário dele no dia de publicar (o dia seguinte ao que chegou) fica guardado,
// para uma notícia não ocupar a vaga (puro, testável). A pauta precisa de especial, criado e status.
function vagaGuardadaDoEspecial(p, agora = new Date()) {
  if (!ehEspecialFeed(p) || p.reserva || p.agendado || ['descartado', 'publicado'].includes(p.status) || !Date.parse(p.criado || '')) return null;
  const c = partesBR(new Date(p.criado));
  const iso = new Date(Date.UTC(c.year, c.month - 1, c.day + 1, horarioEspeciais() + 3, 0, 0)).toISOString();
  return Date.parse(iso) > agora.getTime() ? iso : null;
}
const ehEspecialFeed = p => !!(p && p.especial && p.especial !== 'youtube' && p.formato !== 'youtube_longo');
const horasDaPauta = p => ehEspecialFeed(p) ? [horarioEspeciais()] : horariosAgenda();
// dois posts a menos de 1 h um do outro brigam pelo mesmo público: o horário fica ocupado
const INTERVALO_MIN = 3600000;
const conflito = (iso, lista, excetoId) => (lista || []).find(x => x.id !== excetoId && x.quando
  && Math.abs(Date.parse(x.quando) - Date.parse(iso)) < INTERVALO_MIN) || null;
// posts agendados que ainda não foram ao ar (lidos do disco; nos testes, a lista vem pronta)
function agendadasNoDisco() {
  let nomes = [];
  try { nomes = fs.readdirSync(DIR_PAUTAS).filter(n => /^J\d{6}-\d+\.json$/.test(n)); } catch (e) { return []; }
  const lista = [];
  for (const n of nomes) {
    let p; try { p = JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, n), 'utf8')); } catch (e) { continue; }
    if (p.agendado && p.status !== 'publicado' && p.status !== 'descartado') lista.push(resumoAgendada(p));
    else { const g = vagaGuardadaDoEspecial(p); if (g) lista.push(Object.assign(resumoAgendada(p), { quando: g, guardada: true })); }
  }
  return lista;
}
// títulos vindos do RSS às vezes trazem "&acirc;" e afins
const semEntidades = t => String(t || '').replace(/&([a-z])(acute|grave|circ|tilde|cedil|uml);/gi, (m, l, a) =>
  (l + { acute: '́', grave: '̀', circ: '̂', tilde: '̃', cedil: '̧', uml: '̈' }[a.toLowerCase()]).normalize('NFC'))
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, '&');
const resumoAgendada = p => ({ id: p.id, quando: p.agendado, formato: p.formato || '', arte: !!p.arte, manual: !!p.youtube_manual,
  titulo: semEntidades((p.pauta || {}).titulo_curto || (p.conteudo || {}).gancho || '').slice(0, 60) });
// junta a lista com a pauta que acabou de mudar (ela ainda não foi salva quando a mensagem é montada)
function comPauta(lista, pauta) {
  const fora = (lista || []).filter(x => !pauta || x.id !== pauta.id);
  if (pauta && pauta.agendado && pauta.status !== 'publicado') fora.push(resumoAgendada(pauta));
  return fora.sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando));
}
const codigoSlot = iso => { const p = partesBR(new Date(iso)); return [p.year % 100, p.month, p.day, p.hour].map(x => String(x).padStart(2, '0')).join(''); };
function isoDoSlot(cod) {
  const m = String(cod || '').match(/^(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(2000 + Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]) + 3, 0, 0));   // Brasília = UTC-3
  return isNaN(d) ? null : d.toISOString();
}
const nomeDia = (iso, agora) => {
  const hoje = partesBR(agora), dia = partesBR(new Date(iso));
  const dif = Math.round((Date.UTC(dia.year, dia.month - 1, dia.day) - Date.UTC(hoje.year, hoje.month - 1, hoje.day)) / 86400000);
  if (dif === 0) return 'hoje';
  if (dif === 1) return 'amanhã';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(new Date(iso)).replace('.', '') + ' ' + String(dia.day).padStart(2, '0') + '/' + String(dia.month).padStart(2, '0');
};
const rotuloHorario = (iso, agora) => nomeDia(iso, agora) + ' ' + partesBR(new Date(iso)).hour + 'h' + (partesBR(new Date(iso)).minute ? String(partesBR(new Date(iso)).minute).padStart(2, '0') : '');
// horários de costume dos próximos dias, marcando os ocupados (outro post agendado na mesma hora)
function horariosProximos(agora = new Date(), lista = [], horas = horariosAgenda(), dias = DIAS_AGENDA, excetoId = null) {
  const hoje = partesBR(agora); const saida = [];
  for (let d = 0; d < dias; d++) for (const h of horas) {
    const iso = new Date(Date.UTC(hoje.year, hoje.month - 1, hoje.day, h + 3, 0, 0) + d * 86400000).toISOString();
    if (Date.parse(iso) <= agora.getTime() + 10 * 60000) continue;   // já passou (ou está em cima da hora)
    const dono = conflito(iso, lista, excetoId);
    saida.push({ iso, codigo: codigoSlot(iso), ocupado: dono ? dono.id : null });
  }
  return saida;
}
// até 4 horários livres em botões (2 por linha)
function botoesVagas(id, agora = new Date(), lista, horas, quantos = 4) {
  const livres = horariosProximos(agora, lista || agendadasNoDisco(), horas, undefined, id).filter(x => !x.ocupado).slice(0, quantos)
    .map(x => ({ text: '🗓 ' + rotuloHorario(x.iso, agora), callback_data: 'dt|' + id + '|' + x.codigo }));
  const linhas = [];
  for (let i = 0; i < livres.length; i += 2) linhas.push(livres.slice(i, i + 2));
  return linhas;
}
// texto do "📅 Ver agenda": o que já está marcado e os horários de costume livres
function textoAgenda(agora = new Date(), lista = agendadasNoDisco()) {
  const ordem = [...lista].filter(x => Date.parse(x.quando) > agora.getTime() - 3600000).sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando));
  const horas = horariosAgenda();
  const livres = horariosProximos(agora, ordem, horas).filter(x => !x.ocupado);
  return ['📅 AGENDA', '',
    ordem.length ? '🕗 Agendados:' : '🕗 Nenhum post agendado.'].concat(
    ordem.map(x => '• ' + rotuloHorario(x.quando, agora) + ' — ' + x.id + (x.formato ? ' · ' + x.formato.replace('_', ' ') : '') + (x.titulo ? ' — ' + x.titulo : '') + (x.guardada ? ' (especial esperando o ✅)' : '')),
    ['', '🟢 Livres (' + horas.map(h => h + 'h').join(' e ') + ', próximos ' + DIAS_AGENDA + ' dias):',
      livres.length ? livres.map(x => rotuloHorario(x.iso, agora)).join(' · ') : 'nenhum — todos os horários de costume já têm post',
      '⭐ Especiais: ' + horarioEspeciais() + 'h, no dia de publicar.']).join('\n');
}

// ------------------------------------------------------------------ /agenda e /ajuda (v12.5)
// Posts aprovados que ainda não foram ao ar: os agendados (por horário) e os que estão sem horário.
function aprovadasNoDisco() {
  let nomes = [];
  try { nomes = fs.readdirSync(DIR_PAUTAS).filter(n => /^J\d{6}-\d+\.json$/.test(n)); } catch (e) { return []; }
  const lista = [];
  for (const n of nomes) {
    let p; try { p = JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, n), 'utf8')); } catch (e) { continue; }
    if (aprovada(p)) lista.push(resumoAgendada(p));
  }
  return lista;
}
// Uma ou mais mensagens: cada post ganha um número e uma linha de botões com esse número.
// Até 8 posts (32 botões) por mensagem e no máximo ~3.500 caracteres; passou disso, divide.
// callback_data = "ag|J261207-12" (≤ 13 bytes): longe do limite de 64 bytes do Telegram.
const POR_MENSAGEM = 8;
function mensagensAgenda(agora = new Date(), lista = aprovadasNoDisco()) {
  // v12.7: vídeo longo esperando você subir no YouTube fica numa seção própria (não é "sem horário")
  const manuais = lista.filter(x => x.manual).map(x => Object.assign({}, x, { quando: null }));
  const resto = lista.filter(x => !x.manual);
  const futuras = resto.filter(x => x.quando && Date.parse(x.quando) > agora.getTime() - 3600000)
    .sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando));
  const sem = resto.filter(x => !x.quando).sort((a, b) => String(b.id).localeCompare(String(a.id)));
  const itens = futuras.concat(sem, manuais);
  if (!itens.length) return [{ texto: '📅 AGENDA\n\nNenhum post agendado nem aprovado esperando horário.\nAprove uma pauta e o robô reserva o próximo horário livre.', teclado: null }];
  const linha = (x, i) => (i + 1) + '. ' + (x.manual ? 'subir no YouTube' : x.quando ? rotuloHorario(x.quando, agora) : 'sem horário') + ' — ' + x.id
    + (x.formato ? ' · ' + x.formato.replace(/_/g, ' ') : '') + (x.titulo ? ' — ' + x.titulo : '') + (x.arte ? '' : ' (arte ainda não pronta)');
  const botoes = (x, i) => x.manual
    ? (require('./youtube').configurado() ? [{ text: '📤 ' + (i + 1) + ' YouTube', callback_data: 'pb|' + x.id }] : [])
      .concat([{ text: '✅ ' + (i + 1) + ' já subi', callback_data: 'yu|' + x.id }, { text: '🗑 ' + (i + 1), callback_data: 'de|' + x.id }])
    : x.quando
    ? [{ text: '🔁 ' + (i + 1), callback_data: 'ag|' + x.id }, { text: '📤 ' + (i + 1), callback_data: 'pb|' + x.id },
      { text: '✖️ ' + (i + 1), callback_data: 'a0|' + x.id }, { text: '🗑 ' + (i + 1), callback_data: 'de|' + x.id }]
    : [{ text: '🗓 ' + (i + 1), callback_data: 'ag|' + x.id }, { text: '📤 ' + (i + 1), callback_data: 'pb|' + x.id },
      { text: '🗑 ' + (i + 1), callback_data: 'de|' + x.id }];
  const grupos = []; let atual = null;
  itens.forEach((x, i) => {
    const l = linha(x, i);
    if (!atual || atual.n >= POR_MENSAGEM || atual.linhas.join('\n').length + l.length > 3500) grupos.push(atual = { linhas: [], teclas: [], n: 0 });
    if (x.manual && (i === 0 || !itens[i - 1].manual)) atual.linhas.push('', '▶️ Vídeo longo para subir à mão no YouTube (o Buffer só publica Shorts):');
    else if (!x.manual && !x.quando && (i === 0 || itens[i - 1].quando)) atual.linhas.push('', '⏸ Aprovadas sem horário:');
    atual.linhas.push(l); atual.teclas.push(botoes(x, i)); atual.n++;
  });
  return grupos.map((g, k) => ({
    texto: ['📅 AGENDA' + (grupos.length > 1 ? ' (' + (k + 1) + '/' + grupos.length + ')' : '')]
      .concat(k ? [] : ['🔁 trocar horário · 🗓 agendar · 📤 publicar agora · ✖️ tirar da agenda · 🗑 descartar (o número é o do post)'], [''], g.linhas).join('\n'),
    teclado: { inline_keyboard: g.teclas } }));
}
const textoAjuda = () => ['🐍 O que dá para fazer aqui', '',
  '/agenda — posts agendados e aprovados sem horário, com botões para trocar horário, publicar agora, tirar da agenda ou descartar.',
  '/pauta <notícia ou assunto> — o robô faz UMA pauta na hora (pode colar link e dizer o formato).',
  '/pauta roteiro <reel|carrossel|imagem|youtube>: texto — post com o seu texto exato.',
  '/pauta retrospectiva 2026 — vídeo longo do YouTube com um caso por mês, de janeiro a dezembro.',
  '/pauta vídeo longo: <assunto> — vídeo de 3 a 6 minutos para o YouTube.',
  '/pauta reels do J261220-2 — tira Reels de um vídeo longo, um por capítulo (ou toque em ✂️ na mensagem dele).',
  '/pauta aprovar J261220-2 — o mesmo que tocar em ✅ Aprovar (também vale: /pauta descartar J261220-2). É o que a Central escreve para você.',
  '/ajuda — esta mensagem.', '',
  'Botões das pautas:',
  '✅ Aprovar — aprova e já reserva o próximo horário livre (' + horariosAgenda().map(h => h + 'h').join(' e ') + '; especiais às ' + horarioEspeciais() + 'h do dia de publicar). A arte chega com "vai ao ar <dia hora>".',
  '🔁 Trocar horário — próximos horários livres ou ⌨️ outro dia/horário. Dois posts nunca ficam a menos de 1 h um do outro.',
  '📤 Publicar agora · ✖️ Tirar da agenda · ✏️ Ajustar (reescrever, foto, CTA; a arte nova chega com o mesmo horário).',
  '🗑 Descartar — pauta aprovada pede confirmação e sai da agenda.', '',
  'Avisos: o robô só escreve quando algo falha (rede que recusou o post, erro no diário, token do Instagram). Post que saiu certo não gera mensagem.'].join('\n');

// Horário livre (v6.0): entende "19h", "19:30", "hoje 21h", "amanhã 8h", "sex 18h30", "22/11 9h", "22/11/2026 09:00".
// Sem dia: hoje, ou amanhã se a hora já passou. Dia da semana: a próxima vez que ele cair.
// Devolve { iso } ou { erro } (o erro vai direto para o Telegram, então é escrito para gente).
const DIAS = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };
const MAX_DIAS = 60;
function interpretarHorario(texto, agora = new Date()) {
  let t = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const p = partesBR(agora);
  let ano = p.year, mes = p.month, dia = p.day, regra = 'livre';
  const dm = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b/);
  if (dm) {
    dia = Number(dm[1]); mes = Number(dm[2]);
    if (dm[3]) ano = Number(dm[3].length === 2 ? '20' + dm[3] : dm[3]);
    regra = 'data'; t = t.replace(dm[0], ' ');
  } else if (/\bhoje\b/.test(t)) regra = 'hoje';
  else if (/\bamanha\b/.test(t)) regra = 'amanha';
  else {
    const ds = t.match(/\b(dom|seg|ter|qua|qui|sex|sab)(?:ingo|unda|ca|rta|nta|ta|ado)?(?:-feira)?\b/);   // "quando" e "terminar" não são dia
    if (ds) { regra = 'semana:' + DIAS[ds[1]]; t = t.replace(ds[0], ' '); }
  }
  const hm = t.match(/\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?\b/);
  if (!hm) return { erro: 'não achei a hora. Escreva com "h" ou ":", por exemplo "19h", "18h30" ou "sex 9:15".' };
  const hora = Number(hm[1]), min = Number(hm[2] || 0);
  if (hora > 23 || min > 59) return { erro: 'hora inválida: ' + hm[0].trim() };
  const em = (a, m, d) => new Date(Date.UTC(a, m - 1, d, hora + 3, min, 0));   // Brasília = UTC-3 o ano todo
  let d = em(ano, mes, dia);
  if (regra === 'data') {
    const chk = new Date(Date.UTC(ano, mes - 1, dia));
    if (chk.getUTCMonth() !== mes - 1 || chk.getUTCDate() !== dia) return { erro: 'data inválida: ' + dm[0] };
  }
  if (regra === 'amanha') d = new Date(d.getTime() + 86400000);
  if (regra === 'livre' && d <= agora) d = new Date(d.getTime() + 86400000);
  if (regra.startsWith('semana:')) {
    const alvo = Number(regra.split(':')[1]);
    const hojeSemana = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
    let mais = (alvo - hojeSemana + 7) % 7;
    if (mais === 0 && d <= agora) mais = 7;
    d = new Date(d.getTime() + mais * 86400000);
  }
  if (d.getTime() <= agora.getTime() + 60000) return { erro: 'esse horário já passou (' + horaBRde(d.toISOString()) + ').' };
  if (d.getTime() > agora.getTime() + MAX_DIAS * 86400000) return { erro: 'só dá para agendar até ' + MAX_DIAS + ' dias à frente.' };
  return { iso: d.toISOString() };
}
// grava o agendamento na pauta (usado pelos botões fixos e pelo horário escrito)
function agendar(pauta, iso, agora = new Date(), lista) {
  lista = lista || agendadasNoDisco();
  // v12.5: nunca 2 posts a menos de 1 h um do outro — diz quem ocupa e oferece os próximos horários livres
  const dono = conflito(iso, lista, pauta.id);
  if (dono) return { resposta: 'horário ocupado por ' + dono.id, mensagem: textoConflito(pauta, iso, dono, agora),
    teclado: AGENDA(pauta.id, agora, lista, horasDaPauta(pauta)) };
  const antes = pauta.agendado;
  pauta.agendado = iso;
  pauta.historico.push({ ts: new Date().toISOString(), acao: 'agendado para ' + iso });
  // v13.1: horário escolhido à mão vale, mas a notícia que vai sair velha ganha um aviso
  const velha = Date.parse(iso) > limiteDaNoticia(pauta)
    ? '⚠️ A notícia vai ao ar ' + Math.round((Date.parse(iso) - Date.parse(pauta.criado)) / 3600000) + ' h depois de pronta.\n' : '';
  // a confirmação já mostra a agenda inteira (v12.1)
  return { salvar: true, botoes: 'pronta',
    mensagem: velha + '🕗 ' + pauta.id + (antes && antes !== iso ? ' mudou de ' + diaHoraBR(antes) + ' para ' : ' agendada para ') + diaHoraBR(iso)
      + '. Publica sozinha nesse horário. Para desistir: ✖️ Tirar da agenda.\n\n'
      + textoAgenda(agora, comPauta(lista, pauta)) };
}
const textoConflito = (pauta, iso, dono, agora) => '⛔ ' + pauta.id + ': ' + rotuloHorario(iso, agora) + ' está ocupado. '
  + dono.id + (dono.titulo ? ' (' + dono.titulo + ')' : '') + ' vai ao ar ' + rotuloHorario(dono.quando, agora)
  + ', e o intervalo mínimo entre dois posts é de 1 h.\n\nEscolha um dos próximos horários livres abaixo ou ⌨️ outro dia/horário.';
const diaHoraBR = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
// pauta pronta para ir ao ar? (aprovada e com arte) — devolve o motivo se não estiver
// v12.5: para agendar basta estar aprovada (a arte pode chegar depois); o Reel com trecho real fica de fora (é montado à mão)
// 30/12/2026: texto que chama de "privado" o prejuízo de banco ou empresa pública não é aprovado, agendado nem publicado (robo/publico.js)
const barrada = p => { const pub = require('./publico'), f = pub.daPauta(p); return f.length ? pub.alerta(f) + ' — ajuste o texto antes' : null; };
const naoAgendavel = p => !aprovada(p) ? 'aprove a pauta primeiro'
  : (p.formato === 'reel_trecho' ? 'Reel com trecho real é montado à mão: não entra na agenda automática' : null);
const naoPronta = p => !aprovada(p) ? 'aprove a pauta primeiro'
  : (!p.arte ? (ehVideo(p) ? 'o vídeo ainda não ficou pronto' : 'a arte ainda não ficou pronta') + ' — espere a próxima rodada' : null);
const horaBRde = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
// arte pronta (v9.4): os horários já vêm aqui, sem o passo extra do 🕗 Agendar. Com agendamento marcado,
// aparece também o ✖️ para desistir. (O 🕗 Agendar das mensagens antigas continua abrindo o submenu.)
// v12.2: pauta já agendada (o Aprovar reserva o horário sozinho) → Trocar horário / Publicar agora / Tirar da agenda.
// Sem agendamento → os próximos horários de costume LIVRES (de vários dias), como na v12.1.
// v12.5: + 🗑 Descartar (pede confirmação) nas duas versões.
const PRONTA = (id, agendado, agora = new Date(), lista, horas) => agendado
  ? { inline_keyboard: [
    [{ text: '🔁 Trocar horário', callback_data: 'ag|' + id }, { text: '📤 Publicar agora', callback_data: 'pb|' + id }],
    [{ text: '✖️ Tirar da agenda', callback_data: 'a0|' + id }, { text: '🗑 Descartar', callback_data: 'de|' + id }],
    [{ text: '✏️ Ajustar', callback_data: 'aj|' + id }, { text: '📅 Ver agenda', callback_data: 'vg|' + id }]] }
  : { inline_keyboard: [
    [{ text: '📤 Publicar agora', callback_data: 'pb|' + id }]].concat(botoesVagas(id, agora, lista, horas), [
    [{ text: '⌨️ Outro dia/horário', callback_data: 'ah|' + id }, { text: '📅 Ver agenda', callback_data: 'vg|' + id }],
    [{ text: '✏️ Ajustar', callback_data: 'aj|' + id }, { text: '🗑 Descartar', callback_data: 'de|' + id }]]) };
// v12.5: botões de uma pauta aprovada em qualquer mensagem dela (confirmação do Aprovar, reescrita, avisos)
const GERENCIAR = (id, agendado) => ({ inline_keyboard: [
  [{ text: agendado ? '🔁 Trocar horário' : '🗓 Agendar', callback_data: 'ag|' + id }, { text: '📤 Publicar agora', callback_data: 'pb|' + id }],
  [{ text: '✖️ Tirar da agenda', callback_data: 'a0|' + id }, { text: '🗑 Descartar', callback_data: 'de|' + id }]] });
const CONFIRMA_DESCARTE = id => ({ inline_keyboard: [[
  { text: '✅ Sim, descartar', callback_data: 'dx|' + id }, { text: '↩️ Voltar', callback_data: 'dv|' + id }]] });
// mensagem que acompanha os botões Publicar/Agendar: mostra a legenda exata que vai para o Instagram
const textoPronta = (id, legenda, agendado) => ((agendado
  ? '🗓 ' + id + ' vai ao ar ' + diaHoraBR(agendado) + ' — publica sozinho nesse horário.'
  : '📤 ' + id + ' — publicar no Instagram?') + '\n\n✍️ LEGENDA (vai do jeito que está aqui):\n\n'
  + (String(legenda || '').trim() || '⚠️ legenda vazia — a publicação vai ser recusada')).slice(0, 4000);
// v12.2: o Aprovar já reserva o próximo horário de costume livre (12h/19h), na ordem dos cliques.
// Fica de fora o que não vai sozinho para o feed: Reel com trecho real (montado à mão) e vídeo longo do YouTube.
const reservaSozinha = p => p.formato !== 'reel_trecho' && p.formato !== 'youtube_longo';
// v12.5: especial vai às 21h e nunca antes do dia seguinte ao que chegou (chega na véspera, às 20h, "para publicar amanhã")
function proximaVaga(agora = new Date(), lista = agendadasNoDisco(), excetoId = null, pauta = null) {
  let desde = 0;
  if (ehEspecialFeed(pauta) && Date.parse(pauta.criado || '')) {
    const c = partesBR(new Date(pauta.criado));
    desde = Date.UTC(c.year, c.month - 1, c.day + 1, 3, 0, 0);   // 0h de Brasília do dia seguinte
  }
  const limite = limiteDaNoticia(pauta);
  const v = horariosProximos(agora, lista, horasDaPauta(pauta), 31, excetoId).find(x => !x.ocupado && Date.parse(x.iso) >= desde && Date.parse(x.iso) <= limite);
  return v ? v.iso : null;
}
// a pauta sai sem o slide de CTA? A escolha da pauta vale; sem escolha, vale o config.yml (slide_cta: false)
const semCta = p => p.sem_cta != null ? !!p.sem_cta : config().slide_cta === false;
// Reel narrado vira vídeo; o Reel com trecho real depende de você encaixar o trecho, então não é montado aqui
const ehVideo = p => p.formato === 'reel_narrado' || p.formato === 'youtube_longo';
// legenda que vai ao ar: a do texto + o crédito da foto quando a licença pede (agência, CC BY, CC BY-SA) e cabe (v12.6)
const legendaDoPost = p => require('./foto').legendaComCredito(require('./diario').legendaFinal(p.conteudo || {}), (p.arte || {}).foto);
const aprovada = p => p.status === 'aprovado' || p.status === 'aprovado_com_alertas';
const fechada = p => aprovada(p) || p.status === 'descartado' || p.status === 'publicado';

// Aplica um clique à pauta e diz o que fazer no Telegram (sem internet aqui dentro):
// { salvar, botoes: 'principal'|'submenu'|'nenhum', resposta (aviso curto), mensagem (mensagem nova no chat) }
function aplicarAcao(pauta, acao, hora, agora = new Date(), slot = null, lista) {
  // 📅 Ver agenda (v12.1): vale em qualquer mensagem, até de pauta já publicada
  if (acao === 'vg') return { mensagem: textoAgenda(agora, lista || agendadasNoDisco()), resposta: 'agenda' };
  if (!pauta) return { resposta: 'pauta não encontrada no repositório' };
  // story (v9.2): só depois do post no ar — ele divulga o post
  if (acao === 'st') {
    if (pauta.status !== 'publicado') return { resposta: 'publique o post primeiro: o story divulga o post' };
    if (pauta.story_publicado) return { resposta: 'o story desta pauta já foi publicado' };
    if (!pauta.story_arte) return { gerarStory: true, resposta: 'a arte do story não estava pronta — gerando agora' };
    return { publicarStory: true, resposta: 'publicando o story… o resultado chega aqui' };
  }
  // ✂️ virar Reels (24/12/2026): vale antes e depois de o vídeo longo ir ao ar; os Reels chegam como pautas novas, para aprovar
  if (acao === 'vr') {
    if (pauta.formato !== 'youtube_longo') return { resposta: 'só o vídeo longo vira Reels' };
    return { virarReels: true, resposta: 'virando Reels, um por capítulo: chegam aqui em 5 a 15 min, para você aprovar' };
  }
  // post no ar: o texto já está publicado, então só o botão Voltar faz sentido
  if (pauta.status === 'publicado' && acao !== 'ca') return { resposta: 'já publicado no Instagram — nada a mudar por aqui' };
  // depois de aprovada ou descartada, Aprovar/Descartar/Trocar gancho não valem mais;
  // ajustar, trocar a foto e reescrever continuam (a arte é gerada de novo com o texto novo)
  const marca = a => pauta.historico.push({ ts: new Date().toISOString(), acao: a });
  // aprovada cuja arte FALHOU (ou desistiu depois de 3 tentativas): ✅ Aprovar de novo tenta outra vez.
  // Sem falha registrada, o clique repetido continua sem efeito (a arte pode estar sendo gerada).
  if (acao === 'ap' && aprovada(pauta) && !pauta.arte && pauta.falhas_arte && pauta.formato !== 'reel_trecho') {
    delete pauta.falhas_arte;
    marca('nova tentativa de arte');
    // saiu da agenda depois das falhas? reserva de novo (v12.2)
    if (reservaSozinha(pauta) && !pauta.agendado && !pauta.reserva) {
      const vaga = proximaVaga(agora, lista || agendadasNoDisco(), pauta.id, pauta);
      if (vaga) { pauta.agendado = vaga; marca('agendado para ' + vaga + ' (reserva automática ao aprovar)'); }
    }
    return { salvar: true, botoes: 'nenhum', resposta: (ehVideo(pauta) ? 'gerando o vídeo' : 'gerando a arte') + ' de novo…'
      + (pauta.agendado ? ' Reservada para ' + rotuloHorario(pauta.agendado, agora) + '.' : '') };
  }
  if (fechada(pauta) && !DEPOIS_DE_FECHADA.includes(acao)) return { resposta: 'já ' + pauta.status.replace(/_/g, ' ') + ' — clique sem efeito' };
  if (pauta.status === 'descartado' && (acao === 'ft' || acao === 'ct')) return { resposta: 'pauta descartada — sem arte para mudar' };

  // v15.1: 👁 Ver prévia — monta a arte/vídeo SEM aprovar nem agendar. A prévia fica guardada na pauta: o ✅ Aprovar
  // reaproveita (não monta de novo) e qualquer ajuste no texto, na foto ou no CTA apaga (a prévia vale só para aquela versão).
  if (acao === 'pv') {
    if (pauta.status === 'descartado') return { resposta: 'pauta descartada — sem prévia' };
    if (pauta.formato === 'reel_trecho' || pauta.formato === 'youtube_longo') return { resposta: 'esse formato não tem prévia automática' };
    if (pauta.arte) return { resposta: 'a prévia desta versão já foi enviada — role a conversa' };
    const pedida = Date.parse(pauta.previa_pedida || '');
    if (Number.isFinite(pedida) && agora.getTime() - pedida < 30 * 60000) return { resposta: 'a prévia já está sendo montada' };
    pauta.previa_pedida = agora.toISOString();
    marca('prévia pedida');
    return { salvar: true, previa: true, resposta: ehVideo(pauta) ? 'montando a prévia do vídeo (5 a 15 min)…' : 'montando a prévia da arte…' };
  }
  if (acao === 'ap') {
    const errada = barrada(pauta);
    if (errada) return { resposta: 'não aprovei: ' + errada, mensagem: '🛑 ' + pauta.id + ' não foi aprovada: ' + errada + '. Use ✏️ Ajustar.' };
    const comAlertas = (pauta.alertas || []).length > 0;
    pauta.status = comAlertas ? 'aprovado_com_alertas' : 'aprovado';
    marca(pauta.status);
    // reserva o horário JÁ no clique: duas aprovações seguidas pegam 12h e 19h, nunca o mesmo horário
    let reserva = '';
    // 🧯 estoque: aprovada, fica guardada sem horário; só sai se um dia ficar sem post (robo/reserva.js)
    if (pauta.reserva) reserva = '\n🧯 Vai para o estoque de reserva: só sai se um dia ficar sem post. Para usar antes, agende nos botões abaixo.';
    else if (reservaSozinha(pauta) && !pauta.agendado) {
      const vaga = proximaVaga(agora, lista || agendadasNoDisco(), pauta.id, pauta);
      if (vaga) {
        pauta.agendado = vaga;
        marca('agendado para ' + vaga + ' (reserva automática ao aprovar)');
        reserva = '\n🗓 Reservada para ' + rotuloHorario(vaga, agora) + (ehEspecialFeed(pauta) ? ' (horário dos especiais)' : '')
          + '. Publica sozinha nesse horário; dá para trocar nos botões abaixo.';
      } else if (limiteDaNoticia(pauta) !== Infinity) {
        reserva = '\n⏰ Nenhum horário livre nas ' + validadeNoticia() + ' h depois da notícia: ela NÃO foi agendada para outro dia (sairia velha). '
          + '📤 Publicar agora, escolher um horário abaixo ou 🗑 descartar.';
      }
    }
    return { salvar: true, botoes: 'nenhum', teclado: reservaSozinha(pauta) ? GERENCIAR(pauta.id, pauta.agendado) : null,
      mensagem: '✅ ' + pauta.id + ' aprovada às ' + hora
      + (comAlertas ? ' — COM ALERTAS: releia os ⚠️ antes de ir ao ar.' : '.')
      + (pauta.arte && pauta.arte.previa ? ' Usando a prévia que você já viu (não monta de novo).'
        : ehVideo(pauta) ? ' O vídeo chega em alguns minutos (voz + montagem).' : ' A arte chega em seguida.') + reserva };
  }
  // 🗑 Descartar: pauta pendente sai na hora; aprovada (ainda não publicada) pede confirmação (v12.5)
  if (acao === 'de') {
    if (pauta.status === 'descartado') return { resposta: 'já descartado — clique sem efeito' };
    if (aprovada(pauta)) return { resposta: 'confirme o descarte', confirmarDescarte: true,
      mensagem: '🗑 Descartar ' + pauta.id + (resumoAgendada(pauta).titulo ? ' (' + resumoAgendada(pauta).titulo + ')' : '') + '?\n'
        + (pauta.agendado ? 'Ela está agendada para ' + diaHoraBR(pauta.agendado) + ' e sai da agenda. ' : 'Ela não está agendada. ')
        + 'Não dá para desfazer pelo Telegram.', teclado: CONFIRMA_DESCARTE(pauta.id) };
    pauta.status = 'descartado';
    marca('descartado');
    apagarPrevia(pauta);
    return { salvar: true, botoes: 'nenhum', mensagem: '🗑 ' + pauta.id + ' descartada às ' + hora + '. O assunto continua bloqueado pela memória.' };
  }
  if (acao === 'dv') return { botoes: 'nenhum', resposta: 'ok — nada foi descartado' };
  // v12.7: vídeo longo subido à mão no YouTube (o Buffer só publica Shorts) → marca como publicado
  if (acao === 'yu') {
    if (pauta.formato !== 'youtube_longo') return { resposta: 'só o vídeo longo do YouTube usa este botão' };
    if (pauta.status === 'descartado') return { botoes: 'nenhum', resposta: 'pauta descartada' };
    if (pauta.status === 'publicado') return { botoes: 'nenhum', resposta: 'já estava anotado como publicado' };
    pauta.status = 'publicado';
    pauta.publicacao = { youtube: { manual: true }, video: (pauta.arte || {}).video_url, quando: new Date().toISOString() };
    delete pauta.agendado; delete pauta.publicando; delete pauta.falhas_publicacao;
    marca('subido à mão no YouTube');
    return { salvar: true, botoes: 'nenhum', resposta: 'anotado: ' + pauta.id + ' está no YouTube' };
  }
  if (acao === 'dx') {
    if (pauta.status === 'descartado') return { botoes: 'nenhum', resposta: 'já estava descartada' };
    if (!aprovada(pauta)) return { botoes: 'nenhum', resposta: 'só pauta aprovada passa pela confirmação' };
    if (pauta.publicando) return { botoes: 'nenhum', resposta: 'a publicação está em andamento — confira o perfil antes de descartar' };
    const era = pauta.agendado;
    pauta.status = 'descartado';
    delete pauta.agendado;   // o laço principal avisa o Worker (o despertador não dispara mais)
    marca('descartado depois de aprovado' + (era ? ' (tirado da agenda de ' + era + ')' : ''));
    return { salvar: true, botoes: 'nenhum', mensagem: '🗑 ' + pauta.id + ' descartada às ' + hora
      + (era ? '. Saiu da agenda (' + diaHoraBR(era) + ')' : '') + '. Nada foi publicado.' };
  }
  if (acao === 'ft') {
    pauta.sem_foto = !pauta.sem_foto;
    const tinhaArte = !!pauta.arte;
    if (tinhaArte) delete pauta.arte;   // a varredura de arte pendente gera de novo, agora no outro modo
    marca(pauta.sem_foto ? 'foto de fundo desligada' : 'foto de fundo ligada');
    return { salvar: true, botoes: 'principal', resposta: (pauta.sem_foto ? 'próxima arte SEM foto de fundo' : 'próxima arte COM foto de fundo')
      + (tinhaArte ? ' — regenerando' : ''), regerar: tinhaArte && aprovada(pauta) };
  }
  // slide final do carrossel (CTA + logo): liga/desliga só nesta pauta. O CTA continua na legenda.
  if (acao === 'ct') {
    if (pauta.formato !== 'carrossel') return { resposta: 'só o carrossel tem slide final de CTA' };
    pauta.sem_cta = !semCta(pauta);
    const tinhaArte = !!pauta.arte;
    if (tinhaArte) delete pauta.arte;   // a varredura de arte pendente gera de novo
    marca(pauta.sem_cta ? 'slide de CTA desligado' : 'slide de CTA ligado');
    return { salvar: true, botoes: 'principal', resposta: (pauta.sem_cta ? 'próxima arte SEM o slide de CTA' : 'próxima arte COM o slide de CTA')
      + (tinhaArte ? ' — regenerando' : ''), regerar: tinhaArte && aprovada(pauta) };
  }
  // ---- publicação (v4.0): nada vai ao ar sem este clique
  if (acao === 'pb' || acao === 'ag' || acao === 'ah' || acao === 'a0' || acao === 'dt' || SLOTS[acao]) {
    // publicar precisa da arte; agendar, trocar ou tirar da agenda só precisa da pauta aprovada (v12.5)
    const motivo = (acao === 'pb' ? naoPronta(pauta) : naoAgendavel(pauta)) || (acao === 'a0' ? null : barrada(pauta));
    if (motivo) return { resposta: motivo };
    if (acao === 'pb') return { publicar: true, resposta: 'publicando… se alguma rede falhar, chega um aviso aqui' };
    if (acao === 'ag') return { botoes: 'agenda', resposta: 'escolha o horário' };
    if (acao === 'ah') return { pedirHorario: true, resposta: 'responda a próxima mensagem com o dia e a hora' };
    if (acao === 'a0') {
      if (!pauta.agendado) return { botoes: 'pronta', resposta: 'não havia agendamento' };
      delete pauta.agendado;
      marca('agendamento cancelado');
      return { salvar: true, botoes: 'pronta', resposta: 'agendamento cancelado' };
    }
    if (acao === 'dt') {
      // botão de um horário dos próximos dias; mensagem antiga pode trazer horário que já passou
      const iso = isoDoSlot(slot);
      if (!iso || Date.parse(iso) <= agora.getTime() + 60000) return { botoes: 'pronta', resposta: 'esse horário já passou — os botões foram atualizados' };
      return agendar(pauta, iso, agora, lista);
    }
    return agendar(pauta, quandoSlot(acao, agora), agora, lista);
  }
  if (ATALHOS[acao]) {
    if (pauta.status === 'descartado') return { resposta: 'pauta descartada — nada a reescrever' };
    return { reescrita: { atalho: ATALHOS[acao] }, resposta: 'reescrevendo (' + ATALHOS[acao] + ')… a nova versão chega em seguida' };
  }
  if (acao === 'ei') {
    if (pauta.status === 'descartado') return { resposta: 'pauta descartada — nada a reescrever' };
    return { pedirInstrucao: true, resposta: 'responda a próxima mensagem com a sua instrução' };
  }
  if (acao === 'aj') return { botoes: 'submenu', resposta: 'escolha o ajuste' };
  // Voltar: pauta aprovada com arte volta para os botões de publicar/agenda, não para Aprovar/Descartar
  if (acao === 'ca') return { botoes: aprovada(pauta) && pauta.arte ? 'pronta' : 'principal', resposta: 'voltei' };
  if (acao === 'gc') {
    const cont = pauta.conteudo || {};
    const fila = (cont.ganchos_alternativos || []).filter(Boolean);
    if (!fila.length) return { botoes: 'principal', resposta: 'não há gancho alternativo salvo para esta pauta' };
    const novo = fila.shift();
    if (cont.gancho) fila.push(cont.gancho);   // o gancho antigo vai para o fim da fila (dá para voltar clicando de novo)
    cont.gancho = novo; cont.ganchos_alternativos = fila; pauta.conteudo = cont;
    pauta.versao = (pauta.versao || 1) + 1;
    marca('gancho trocado (v' + pauta.versao + ')');
    return { salvar: true, botoes: 'principal', mensagem: '🪝 ' + pauta.id + ' (v' + pauta.versao + ') — novo gancho:\n' + novo
      + (fila.length ? '\n\nPróximos na fila: ' + fila.join(' / ') : '') };
  }
  return { resposta: 'botão desconhecido' };
}

// ------------------------------------------------------------------ arte (Fase 3)
// varre as pautas aprovadas sem arte (ex.: a geração falhou na rodada do clique) e tenta de novo
async function arteAtrasada() {
  let nomes = [];
  try { nomes = fs.readdirSync(DIR_PAUTAS).filter(n => /^J\d{6}-\d+\.json$/.test(n)); } catch (e) { return; }
  for (const n of nomes) {
    let p; try { p = JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, n), 'utf8')); } catch (e) { continue; }
    // até 3 tentativas: o vídeo custa minutos do GitHub, e erro que se repete não pode gastar a cota a cada rodada
    if (aprovada(p) && !p.arte && p.formato !== 'reel_trecho' && (p.falhas_arte || 0) < 3) {
      log('pauta aprovada sem arte: ' + p.id + ' — gerando');
      await arteDaPauta(p);
    }
  }
}

// ------------------------------------------------------------------ publicação (v4.0)
// Sobe o JPEG da arte para o repositório público de mídia, manda para a API da Meta
// e grava o resultado na pauta. Só é chamada por um clique do dono ou por um
// agendamento que ele mesmo marcou.
async function publicarPauta(pauta, agendada) {
  if (pauta.formato === 'youtube_longo') return publicarLongo(pauta, agendada);
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  try {
    const { hospedarArtes } = require('./hospedar');
    const { publicar, publicarReel, jaNoAr, problemaLegenda } = require('./instagram');
    const legenda = legendaDoPost(pauta);
    // confere antes de subir as imagens: legenda longa demais só falhava depois do upload
    const ruim = problemaLegenda(legenda) || barrada(pauta);
    // (sem marcar antesDePublicar: se uma tentativa anterior ficou pela metade, a conferência no perfil continua valendo)
    if (ruim) throw new Error(ruim);
    // à prova de repetição: se uma tentativa anterior chegou ao Instagram (resposta perdida, rodada que
    // caiu, pauta que não foi salva como publicada), o post já está lá — confere antes de publicar de novo
    let anterior = null;
    try { anterior = await jaNoAr(legenda); }
    catch (e) {
      // sem conseguir conferir, só segue se nenhuma tentativa anterior pode ter chegado ao ar
      if (pauta.publicando) throw new Error('uma tentativa anterior pode ter ido ao ar e não consegui conferir no Instagram ('
        + e.message + '). Confira o perfil antes de tentar de novo');
      log('não consegui conferir os posts recentes (' + e.message + ') — sem tentativa anterior, sigo');
    }
    const video = ehVideo(pauta);
    const urls = anterior ? [] : await hospedarArtes(pauta.id, (pauta.arte || {}).arquivos || [], RAIZ);
    let r = anterior;
    if (!r) {
      // marca ANTES de chamar a Meta: se a resposta se perder, a próxima tentativa sabe que precisa conferir
      pauta.publicando = new Date().toISOString();
      salvarPauta(pauta);
      let capa = '';   // capa do Reel: se não subir, o Reel vai sem ela
      if (video && (pauta.arte || {}).capa) {
        try { capa = await require('./hospedar').subir(path.join(RAIZ, pauta.arte.capa), 'posts/' + pauta.id + '/reel-capa.jpg'); }
        catch (e) { log('capa do Reel não subiu: ' + e.message); }
      }
      r = video ? await publicarReel(urls[0], legenda, capa) : await publicar(urls, legenda);
    } else log(pauta.id + ' já estava no Instagram (' + r.id + ') — não publico de novo');
    // Facebook é opcional e nunca derruba o Instagram: se falhar, o post do Instagram já está no ar.
    // Se o Instagram já estava no ar, a tentativa anterior já tinha passado pelo Facebook.
    let fb = null, erroFb = '';
    const fbModulo = require('./facebook');
    if (!anterior && config().publicar_no_facebook === true && fbModulo.temCaminhoFacebook()) {
      try { fb = video ? await fbModulo.publicarVideoNaPagina(urls[0], legenda) : await fbModulo.publicarNaPagina(urls, legenda); }
      catch (e) { erroFb = e.message; log('Facebook falhou (Instagram já publicado): ' + e.message); }
    } else if (!anterior && config().publicar_no_facebook === true) erroFb = 'não publicado: falta o caminho do Facebook (FB_TOKEN/FB_PAGE_ID)';   // sem a mensagem do "no ar", isso passaria calado
    // outras redes pelo Buffer (Threads, X, LinkedIn…): mesma regra do Facebook — opcional, nunca derruba o Instagram
    let redes = [];
    if (!anterior) {
      try { redes = await require('./buffer').publicarNasRedes(pauta.conteudo || {}, urls, r.permalink, config(), video); }
      catch (e) { redes = [{ servico: 'buffer', nome: 'Buffer', erro: e.message }]; }
    }
    pauta.status = 'publicado';
    pauta.publicacao = { id: r.id, permalink: r.permalink, quando: r.quando, imagens: urls, agendada: !!agendada,
      facebook: fb ? { id: fb.id, permalink: fb.permalink, pagina: fb.pagina } : (erroFb ? { erro: erroFb } : null) };
    if (redes.length) pauta.publicacao.buffer = redes;
    if (anterior) pauta.publicacao.recuperada = true;   // achada no perfil, não publicada nesta rodada
    delete pauta.agendado; delete pauta.falhas_publicacao; delete pauta.publicando;
    pauta.historico.push({ ts: new Date().toISOString(), acao: anterior ? 'já estava no Instagram (' + r.id + ') — marcada como publicada' : 'publicado no Instagram (' + r.id + ')' });
    salvarPauta(pauta);
    await avisarAgenda(pauta.id, null);
    // v12.5 (pedido do dono): post que saiu certo em todas as redes não gera mensagem. Só avisa o que falhou.
    const aviso = avisoPublicacao(pauta.id, { anterior: !!anterior, permalink: r.permalink, erroFb, redes });
    if (aviso) await tg('sendMessage', { chat_id: dono, link_preview_options: { is_disabled: true }, text: aviso });
    log('publicado ' + pauta.id + ' → ' + r.id);
    // story de divulgação (v9.2): só com capa em imagem; nunca derruba o post (storyDaPauta não lança erro)
    if (!video && !pauta.story_arte && !pauta.story_publicado) await storyDaPauta(pauta);
  } catch (e) {
    const falhas = (pauta.falhas_publicacao || 0) + 1;
    pauta.falhas_publicacao = falhas;
    // falhou antes do media_publish: com certeza não foi ao ar, então a próxima tentativa não precisa de conferência
    if (e.antesDePublicar) delete pauta.publicando;
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'falha ao publicar: ' + e.message });
    const desiste = agendada && falhas >= 3;
    if (desiste) delete pauta.agendado;
    salvarPauta(pauta);
    // com o Worker, a nova tentativa da agendada vem 20 min depois (sem ele, na próxima rodada do cron)
    if (agendada) await avisarAgenda(pauta.id, desiste ? null : new Date(Date.now() + 20 * 60000).toISOString());
    log('publicação falhou (' + falhas + '): ' + e.message);
    await tg('sendMessage', { chat_id: dono, text: '⚠️ ' + pauta.id + ': não consegui publicar (' + String(e.message).slice(0, 220) + ').'
      + (desiste ? '\n\nDesisti depois de 3 tentativas e tirei do agendamento. A pauta continua aprovada: use 📤 Publicar agora quando resolver.' : '\nA pauta continua aprovada — dá para tentar de novo.'),
      reply_markup: PRONTA(pauta.id, pauta.agendado) });
  }
}

// texto do aviso depois de publicar (puro): null quando tudo deu certo; "⚠️" com as redes que falharam
function avisoPublicacao(id, { anterior, permalink, erroFb, redes }) {
  const falhas = (erroFb ? ['Facebook: ' + String(erroFb).slice(0, 150)] : [])
    .concat((redes || []).filter(x => !x.id).map(x => (x.nome === x.servico ? x.servico : x.nome + ' (' + x.servico + ')') + ': ' + String(x.erro).slice(0, 150)));
  if (anterior) return 'ℹ️ ' + id + ' já estava no ar (uma tentativa anterior chegou ao Instagram) — não publiquei de novo.\n📷 ' + (permalink || '(sem link)');
  if (!falhas.length) return null;
  return ['⚠️ ' + id + ' foi ao ar no Instagram' + (permalink ? ' (' + permalink + ')' : '') + ', mas ' + (falhas.length === 1 ? 'uma rede falhou' : falhas.length + ' redes falharam') + ':']
    .concat(falhas.map(f => '• ' + f)).join('\n');
}

// ------------------------------------------------------------------ story (v9.2)
// Depois do post no ar, o robô gera a arte do story (capa do post + pergunta) e manda no Telegram com
// 📲 Publicar story. Nada sai sem esse clique. A API não põe figurinha: a imagem é o story inteiro.
const BOTAO_STORY = id => ({ inline_keyboard: [[{ text: '📲 Publicar story', callback_data: 'st|' + id }]] });
async function storyDaPauta(pauta) {
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  try {
    const { gerarStory, capaDoPost } = require('./arte');
    if (!capaDoPost(pauta, RAIZ)) { log(pauta.id + ': sem capa em imagem (Reel) — sem story'); return; }
    const arquivo = await gerarStory(pauta, RAIZ);
    pauta.story_arte = { arquivo: path.relative(RAIZ, arquivo).replace(/\\/g, '/'), gerada: new Date().toISOString() };
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'arte do story gerada' });
    salvarPauta(pauta);
    const form = new FormData();
    form.append('chat_id', dono);
    form.append('caption', '📲 ' + pauta.id + ' · story pronto para divulgar o post. Publicar?');
    form.append('reply_markup', JSON.stringify(BOTAO_STORY(pauta.id)));
    form.append('photo', new Blob([fs.readFileSync(arquivo)], { type: 'image/png' }), path.basename(arquivo));
    await tgForm('sendPhoto', form);
    log('story gerado para ' + pauta.id);
  } catch (e) {
    log('story falhou: ' + e.message);
    await tg('sendMessage', { chat_id: dono, text: '⚠️ ' + pauta.id + ': o post está no ar, mas a arte do story falhou (' + String(e.message).slice(0, 180) + '). Aperte para tentar de novo.',
      reply_markup: BOTAO_STORY(pauta.id) });
  }
}
async function publicarStoryDaPauta(pauta) {
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  // tentativa anterior que caiu depois de chamar a Meta: pode estar no ar. Avisa e libera o próximo clique.
  if (pauta.story_publicando) {
    delete pauta.story_publicando;
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'story: tentativa anterior incerta — liberado para nova tentativa' });
    salvarPauta(pauta);
    await tg('sendMessage', { chat_id: dono, text: '⚠️ ' + pauta.id + ': uma tentativa anterior do story pode ter ido ao ar. Confira os stories do perfil; se não estiver lá, aperte de novo.',
      reply_markup: BOTAO_STORY(pauta.id) });
    return;
  }
  try {
    const { subir } = require('./hospedar');
    const { publicarStory } = require('./instagram');
    const png = path.join(RAIZ, pauta.story_arte.arquivo);
    const jpg = png.replace(/\.png$/i, '.jpg');
    const arquivo = fs.existsSync(jpg) ? jpg : png;
    const url = await subir(arquivo, 'posts/' + pauta.id + '/' + path.basename(arquivo));
    pauta.story_publicando = new Date().toISOString();
    salvarPauta(pauta);
    const r = await publicarStory(url);
    delete pauta.story_publicando;
    pauta.story_publicado = { id: r.id, quando: r.quando, imagem: url };
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'story publicado (' + r.id + ')' });
    salvarPauta(pauta);
    await tg('sendMessage', { chat_id: dono, text: '📲 ' + pauta.id + ': story no ar! Fica 24 h no perfil.' });
    log('story publicado ' + pauta.id + ' → ' + r.id);
  } catch (e) {
    if (e.antesDePublicar || !pauta.story_publicando) delete pauta.story_publicando;
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'story falhou: ' + e.message });
    salvarPauta(pauta);
    log('story falhou: ' + e.message);
    await tg('sendMessage', { chat_id: dono, text: '⚠️ ' + pauta.id + ': não consegui publicar o story (' + String(e.message).slice(0, 200) + ').',
      reply_markup: BOTAO_STORY(pauta.id) });
  }
}

// 🧯 estoque de reserva (22/12/2026): o horário de hoje passou e nada saiu? Entra a reserva mais antiga, que já tem o ✅ do Igor.
// m = peças trocáveis no teste; no robô, as de verdade.
async function cobrirHorarios(cfg = config(), agora = new Date(), m = {}) {
  const rsv = require('./reserva');
  const salvar = m.salvar || salvarPauta, marcar = m.marcar || avisarAgenda;
  const avisar = m.avisar || (text => tg('sendMessage', { chat_id: String(segredo('TELEGRAM_CHAT_ID')), text }));
  const pautas = m.pautas || fs.readdirSync(DIR_PAUTAS).filter(n => /^J\d{6}-\d+\.json$/.test(n))
    .map(n => { try { return JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, n), 'utf8')); } catch (e) { return null; } }).filter(Boolean);
  for (const { slot, pauta } of rsv.plano(cfg, pautas, agora)) {
    if (!pauta) { log('⚠️ nada saiu no horário de ' + diaHoraBR(slot) + ' e não há reserva aprovada'); continue; }
    rsv.usar(pauta, slot, agora);
    salvar(pauta);
    await avisar('🧯 Nada saiu no horário de ' + diaHoraBR(slot) + '. Publicando a reserva que você já aprovou: ' + pauta.id + ' — '
      + resumoAgendada(pauta).titulo + '\nReservas que sobraram: ' + rsv.prontas(cfg, pautas, agora).length);
  }
  for (const d of rsv.despertadores(cfg, agora)) await marcar(d.id, d.quando);   // a próxima conferência no minuto certo
}

// agendadas cujo horário chegou (roda em toda rodada de cliques)
async function agendadasVencidas() {
  let nomes = [];
  try { nomes = fs.readdirSync(DIR_PAUTAS).filter(n => /^J\d{6}-\d+\.json$/.test(n)); } catch (e) { return; }
  const agora = Date.now();
  for (const n of nomes) {
    let p; try { p = JSON.parse(fs.readFileSync(path.join(DIR_PAUTAS, n), 'utf8')); } catch (e) { continue; }
    if (p.youtube_manual && !p.agendado && aprovada(p) && p.arte && require('./youtube').configurado()) {
      log('vídeo longo que esperava subida manual: ' + p.id + ' — subindo pela API');
      await publicarPauta(p, true);
    } else if (p.agendado && aprovada(p) && p.arte && new Date(p.agendado).getTime() <= agora) {
      log('agendamento vencido: ' + p.id + ' (' + p.agendado + ') — publicando');
      await publicarPauta(p, true);
    } else if (p.agendado && aprovada(p) && !p.arte && new Date(p.agendado).getTime() <= agora) {
      // v12.2: chegou a hora e a arte/vídeo não ficou pronto → passa para o próximo horário livre (sem perder a vez).
      // Se a arte já falhou 3 vezes, sai da agenda (senão pularia de horário em horário para sempre).
      const dono = String(segredo('TELEGRAM_CHAT_ID'));
      const antigo = p.agendado;
      if ((p.falhas_arte || 0) >= 3) {
        delete p.agendado;
        p.historico.push({ ts: new Date().toISOString(), acao: 'tirado da agenda: arte falhou 3 vezes' });
        salvarPauta(p); await avisarAgenda(p.id, null);
        await tg('sendMessage', { chat_id: dono, text: '⚠️ ' + p.id + ' saiu da agenda de ' + diaHoraBR(antigo) + ': a ' + (ehVideo(p) ? 'montagem do vídeo' : 'arte') + ' falhou 3 vezes. Clique ✅ Aprovar de novo para tentar outra vez.' });
      } else {
        const nova = proximaVaga(new Date(), agendadasNoDisco(), p.id, p);
        if (nova) { p.agendado = nova; } else delete p.agendado;
        p.historico.push({ ts: new Date().toISOString(), acao: 'arte atrasada: ' + (nova ? 'remarcado para ' + nova : 'tirado da agenda') });
        salvarPauta(p); await avisarAgenda(p.id, p.agendado || null);
        await tg('sendMessage', { chat_id: dono, text: '⏭ ' + p.id + ': a ' + (ehVideo(p) ? 'montagem do vídeo' : 'arte') + ' não ficou pronta para ' + diaHoraBR(antigo)
          + (nova ? '. Passei para ' + diaHoraBR(nova) + '.' : '. Tirei da agenda.') });
      }
    }
  }
}

// ------------------------------------------------------------------ reescrita com IA (v2.9)
const TITULO_AJUSTE = { curto: '✂️ mais curto', acido: '🌶️ mais ácido', formato: '🔁 outro formato', livre: '⌨️ instrução sua' };
async function reescreverPauta(pauta, atalho, livre) {
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  try {
    const d = require('./diario');   // só aqui: a reescrita é o único momento em que os cliques usam a IA
    const instrucao = d.instrucaoDe(atalho, livre);
    const novoFormato = atalho === 'formato' ? d.outroFormato(pauta.formato) : null;
    const r = await d.reescrever(pauta, instrucao, novoFormato);
    const tinhaArte = !!pauta.arte;
    pauta.conteudo = r.k;
    pauta.formato = r.formato;
    pauta.alertas = r.alertas || [];
    pauta.versao = (pauta.versao || 1) + 1;
    if (tinhaArte) delete pauta.arte;   // o texto mudou: a arte antiga não vale mais
    pauta.historico.push({ ts: new Date().toISOString(),
      acao: 'reescrito (' + atalho + ', v' + pauta.versao + ')' + (novoFormato ? ' → ' + novoFormato : '') + (atalho === 'livre' ? ': ' + livre : '') });
    salvarPauta(pauta);
    const texto = ['✏️ ' + pauta.id + ' · v' + pauta.versao + ' — ' + (TITULO_AJUSTE[atalho] || atalho) + (novoFormato ? ' → ' + novoFormato : ''),
      atalho === 'livre' ? '“' + livre + '”' : '', '', '🪝 Gancho: ' + r.k.gancho, '']
      .concat(r.corpo || [], ['', '✍️ LEGENDA:', d.legendaFinal(r.k), '',
        '🛡️ TRAVAS: ' + ((r.alertas || []).length ? '⚠️ ' + r.alertas.join(' | ') : '✅ nenhum alerta'),
        tinhaArte ? (aprovada(pauta) ? '🖼️ A arte vai ser gerada de novo com o texto novo.' : '👁 A prévia anterior não vale mais: peça outra se quiser ver.') : 'Os fatos e as fontes não mudaram.']).join('\n');
    await tg('sendMessage', { chat_id: dono, text: texto.slice(0, 3900), link_preview_options: { is_disabled: true },
      reply_markup: aprovada(pauta) ? GERENCIAR(pauta.id, pauta.agendado) : BOTOES(pauta.id) });
    if (tinhaArte && aprovada(pauta)) await arteDaPauta(pauta);   // pendente com prévia: só remonta se você pedir de novo · a arte nova chega com os mesmos botões e o horário mantido
    log('reescrita ' + atalho + ' em ' + pauta.id + ' → v' + pauta.versao);
  } catch (e) {
    log('reescrita falhou: ' + e.message);
    await tg('sendMessage', { chat_id: dono, text: '⚠️ ' + pauta.id + ': a reescrita falhou (' + String(e.message).slice(0, 180) + '). O texto anterior continua valendo — tente de novo.' });
  }
}

// v12.5: a arte pronta já diz quando vai ao ar (o horário reservado no Aprovar continua depois de um ajuste)
const quandoVai = p => p.agendado ? 'vai ao ar ' + diaHoraBR(p.agendado) : 'sem horário marcado: escolha abaixo';
// v15.1: prévia = arte/vídeo de pauta ainda NÃO aprovada (botão 👁). Vai com os botões de aprovar, nunca com os de publicar.
const ehPrevia = p => !aprovada(p);
function apagarPrevia(pauta) {
  if (!pauta.arte || !pauta.arte.previa) return;
  try { fs.rmSync(path.join(DIR_PAUTAS, pauta.id + '-arte'), { recursive: true, force: true }); } catch (e) {}
  delete pauta.arte;
}
async function arteDaPauta(pauta) {
  // aprovada com a prévia pronta: usa a mesma (se o texto tivesse mudado, a prévia já teria sido apagada)
  if (aprovada(pauta) && pauta.arte && pauta.arte.previa) {
    delete pauta.arte.previa; delete pauta.previa_pedida;
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'arte da prévia aproveitada na aprovação' });
    salvarPauta(pauta);
    await tg('sendMessage', { chat_id: String(segredo('TELEGRAM_CHAT_ID')), reply_markup: PRONTA(pauta.id, pauta.agendado, undefined, undefined, horasDaPauta(pauta)),
      link_preview_options: { is_disabled: true }, text: textoPronta(pauta.id, legendaDoPost(pauta), pauta.agendado) });
    return;
  }
  if (pauta.formato === 'reel_trecho') {
    await tg('sendMessage', { chat_id: String(segredo('TELEGRAM_CHAT_ID')), text: '🎬 ' + pauta.id + ' é Reel com trecho real: esse você monta com o trecho da TV pública. O roteiro aprovado já está salvo.' });
    return;
  }
  try {
    if (ehVideo(pauta)) return renderRemoto() ? await pedirRender(pauta) : await videoDaPauta(pauta);
    const { gerarArte } = require('./arte');
    const { variante, arquivos, foto } = await gerarArte(pauta, RAIZ);
    pauta.arte = { variante, arquivos: arquivos.map(a => path.relative(RAIZ, a)), gerada: new Date().toISOString(), foto: foto || null };
    const previa = ehPrevia(pauta);
    if (previa) { pauta.arte.previa = true; delete pauta.previa_pedida; } else delete pauta.falhas_arte;
    pauta.historico.push({ ts: new Date().toISOString(), acao: (previa ? 'prévia da arte' : 'arte gerada') + ' (' + variante + ', ' + arquivos.length + ' imagem(ns))' });
    salvarPauta(pauta);
    if (previa) { await previaPronta(pauta, arquivos, variante); return; }
    await tgFotos(pauta.id + ' · arte pronta (' + variante + ') — ' + quandoVai(pauta), arquivos);
    await tg('sendMessage', { chat_id: String(segredo('TELEGRAM_CHAT_ID')), reply_markup: PRONTA(pauta.id, pauta.agendado, undefined, undefined, horasDaPauta(pauta)),
      link_preview_options: { is_disabled: true }, text: textoPronta(pauta.id, legendaDoPost(pauta), pauta.agendado) });
  } catch (e) {
    log('arte falhou: ' + e.message);
    if (ehPrevia(pauta)) {   // prévia que falhou não conta tentativa (as 3 tentativas são da arte final)
      delete pauta.previa_pedida;
      pauta.historico.push({ ts: new Date().toISOString(), acao: 'prévia falhou: ' + e.message });
      salvarPauta(pauta);
      await tg('sendMessage', { chat_id: String(segredo('TELEGRAM_CHAT_ID')), text: '⚠️ ' + pauta.id + ': a prévia falhou (' + String(e.message).slice(0, 180) + '). Nada mudou na pauta: dá para pedir 👁 de novo ou aprovar direto.' });
      return;
    }
    pauta.falhas_arte = (pauta.falhas_arte || 0) + 1;
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'arte falhou (' + pauta.falhas_arte + '): ' + e.message });
    salvarPauta(pauta);
    const oque = ehVideo(pauta) ? 'o vídeo' : 'a arte';
    await tg('sendMessage', { chat_id: String(segredo('TELEGRAM_CHAT_ID')), text: '⚠️ ' + pauta.id + ': aprovação registrada, mas ' + oque + ' falhou (' + String(e.message).slice(0, 180) + '). '
      + (pauta.falhas_arte >= 3 ? 'Desisti depois de 3 tentativas: clique ✅ Aprovar de novo quando quiser tentar outra vez.' : 'Tento de novo na próxima rodada.') });
  }
}

// ------------------------------------------------------------------ render remoto (v10.0)
// O vídeo (voz + montagem) é o que mais gasta minutos do GitHub: em 30/11/2026 a cota grátis do repositório
// privado acabou e o robô parou. Com render_remoto: true, o vídeo é montado no repositório PÚBLICO de mídia
// (minutos ilimitados): este robô só pede, e o workflow "Render" de lá roda o mesmo código (robo/render-remoto.js),
// manda o vídeo no Telegram e devolve a pauta com a arte. Lá só passam pautas já aprovadas.
const renderRemoto = () => config().render_remoto === true && !process.env.RENDER_LOCAL;
const ESPERA_RENDER_MIN = 90;   // pedido sem resposta depois disso é pedido de novo (até 3 falhas)
async function pedirRender(pauta) {
  const pedido = Date.parse(pauta.render_pedido || '');
  if (Number.isFinite(pedido) && Date.now() - pedido < ESPERA_RENDER_MIN * 60000) { log(pauta.id + ': vídeo já pedido ao render remoto'); return; }
  const dono = (process.env.GITHUB_REPOSITORY || '').split('/')[0] || process.env.GITHUB_DONO || '';
  const repo = dono + '/' + (process.env.MIDIA_REPO || 'jararaca-midia');
  const r = await fetch('https://api.github.com/repos/' + repo + '/dispatches', {
    method: 'POST', signal: AbortSignal.timeout(30000),
    headers: { authorization: 'Bearer ' + segredo('JARARACA_PAT'), accept: 'application/vnd.github+json', 'user-agent': 'jararaca-robo', 'content-type': 'application/json' },
    body: JSON.stringify({ event_type: 'render', client_payload: { id: pauta.id } }) });
  if (r.status !== 204) throw new Error('o render remoto não aceitou o pedido (GitHub ' + r.status + ': ' + (await r.text()).slice(0, 150) + ')');
  pauta.render_pedido = new Date().toISOString();
  pauta.historico.push({ ts: pauta.render_pedido, acao: 'vídeo pedido ao render remoto (' + repo + ')' });
  salvarPauta(pauta);
  await tg('sendMessage', { chat_id: String(segredo('TELEGRAM_CHAT_ID')),
    text: ehPrevia(pauta) ? '👁 ' + pauta.id + ': montando a PRÉVIA do vídeo (voz + telas). Chega aqui em 5 a 15 min. Não aprova nem agenda nada.'
      : '🎬 ' + pauta.id + ': montando o vídeo (voz + telas). Chega aqui em 5 a 15 min, com os botões de publicar.' });
  log(pauta.id + ': vídeo pedido ao render remoto');
}

// Reel narrado (v7.1): voz + telas → MP4 9:16. O vídeo fica em pautas/<id>-arte/reel.mp4 (vai para o git, como as artes),
// porque a publicação pode acontecer horas depois, em outra rodada, e precisa achar o arquivo.
async function videoDaPauta(pauta) {
  const { gerarReel, opcoesDoConfig } = require('./reel');
  const cfg = config();
  const r = await gerarReel(pauta, RAIZ, opcoesDoConfig(cfg));
  if (pauta.formato === 'youtube_longo') return longoPronto(pauta, r);
  const dir = path.join(DIR_PAUTAS, pauta.id + '-arte');
  fs.mkdirSync(dir, { recursive: true });
  const destino = path.join(dir, 'reel.mp4');
  fs.copyFileSync(r.arquivo, destino);
  const mb = fs.statSync(destino).size / 1048576;
  const avisosFabrica = require('./fabrica').avisos(destino);   // 21/12/2026: só avisa, não barra
  pauta.arte = { variante: 'reel', avisos_fabrica: avisosFabrica, arquivos: [path.relative(RAIZ, destino)], segundos: Math.round(r.segundos), mb: Math.round(mb * 10) / 10,
    voz: r.voz || '', estilo: r.estilo || 'simples', trilha: r.trilha && r.trilha.arquivo ? r.trilha : null,
    gerada: new Date().toISOString(), foto: r.foto || null };
  let capa = '';   // 28/12/2026: capa com título grande; falhou, o vídeo segue sem ela
  if (cfg.reel_capa !== false) {
    try { capa = await require('./arte').gerarCapaReel(pauta, RAIZ); pauta.arte.capa = path.relative(RAIZ, capa); }
    catch (e) { capa = ''; log('capa do Reel falhou: ' + e.message); }
  }
  const previa = ehPrevia(pauta);
  if (previa) { pauta.arte.previa = true; delete pauta.previa_pedida; } else delete pauta.falhas_arte;
  pauta.historico.push({ ts: new Date().toISOString(), acao: (previa ? 'prévia do vídeo' : 'vídeo gerado') + ' (' + Math.round(r.segundos) + ' s, ' + r.trechos + ' telas, ' + mb.toFixed(1) + ' MB)' });
  salvarPauta(pauta);
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  // a mensagem diz qual voz entrou (🎙️) — se o Gemini falhou e o Kokoro gravou, o motivo vem junto — e qual trilha (🎵)
  const legenda = (previa ? '👁 PRÉVIA ' + pauta.id + ' · Reel (' + Math.round(r.segundos) + ' s) — NÃO aprovada: nada vai ao ar' : pauta.id + ' · Reel pronto (' + Math.round(r.segundos) + ' s) — ' + quandoVai(pauta))
    + '\n🎙️ ' + (r.voz || '?') + (r.trilha ? ' · 🎵 ' + r.trilha.titulo : '')
    + (avisosFabrica.length ? '\n🏭 Só aviso: ' + avisosFabrica.join(' · ') : '')
    + (r.revisao ? '\n' + require('./reel3').resumoRevisao(r) : '');
  if (mb < 49) {   // o bot do Telegram só envia até 50 MB
    const form = new FormData();
    form.append('chat_id', dono); form.append('caption', legenda); form.append('supports_streaming', 'true');
    form.append('video', new Blob([fs.readFileSync(destino)], { type: 'video/mp4' }), 'reel.mp4');
    await tgForm('sendVideo', form);
  } else await tg('sendMessage', { chat_id: dono, text: legenda + '\n⚠️ o vídeo tem ' + mb.toFixed(0) + ' MB, grande demais para o Telegram mostrar.' });
  if (capa) { try { await tgFotos('🖼️ ' + pauta.id + ' · capa do Reel no Instagram', [capa]); } catch (e) { log('capa do Reel não foi ao Telegram: ' + e.message); } }
  if (previa) { await previaPronta(pauta, null, 'reel'); return; }
  await tg('sendMessage', { chat_id: dono, reply_markup: PRONTA(pauta.id, pauta.agendado, undefined, undefined, horasDaPauta(pauta)), link_preview_options: { is_disabled: true },
    text: textoPronta(pauta.id, legendaDoPost(pauta), pauta.agendado) });
}

// v15.1: prévia pronta — fotos (arte) ou só o aviso (o vídeo já foi), com os botões de APROVAR (nunca os de publicar)
async function previaPronta(pauta, arquivos, variante) {
  if (arquivos) await tgFotos('👁 PRÉVIA ' + pauta.id + ' (' + variante + ') — NÃO aprovada: nada vai ao ar', arquivos);
  await tg('sendMessage', { chat_id: String(segredo('TELEGRAM_CHAT_ID')), reply_markup: BOTOES(pauta.id),
    text: '👁 ' + pauta.id + ': essa é a prévia. ✅ Aprovar usa esta mesma ' + (variante === 'reel' ? 'versão do vídeo' : 'arte') + ' e reserva o horário; ✏️ Ajustar apaga a prévia.' });
}

// manda 1 foto (sendPhoto) ou várias (sendMediaGroup, até 10 por grupo)
async function tgFotos(legenda, arquivos) {
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  for (let i = 0; i < arquivos.length; i += 10) {
    const lote = arquivos.slice(i, i + 10);
    const form = new FormData();
    if (lote.length === 1) {
      form.append('chat_id', dono);
      form.append('caption', i === 0 ? legenda : '');
      form.append('photo', new Blob([fs.readFileSync(lote[0])], { type: 'image/png' }), path.basename(lote[0]));
      await tgForm('sendPhoto', form);
    } else {
      form.append('chat_id', dono);
      form.append('media', JSON.stringify(lote.map((a, j) => ({ type: 'photo', media: 'attach://f' + j, caption: i === 0 && j === 0 ? legenda : undefined }))));
      lote.forEach((a, j) => form.append('f' + j, new Blob([fs.readFileSync(a)], { type: 'image/png' }), path.basename(a)));
      await tgForm('sendMediaGroup', form);
    }
  }
}
async function tgForm(metodo, form) {
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await fetch('https://api.telegram.org/bot' + segredo('TELEGRAM_TOKEN') + '/' + metodo, { method: 'POST', body: form });
      const j = await r.json();
      if (j.ok) return j;
      throw new Error(j.description || ('HTTP ' + r.status));
    } catch (e) { if (t === 3) throw e; await new Promise(x => setTimeout(x, 3000 * t)); }
  }
}

// ------------------------------------------------------------------ Worker na Cloudflare (v6.0)
// Com JARARACA_WORKER_URL definido, o Telegram entrega os cliques ao Worker (webhook), que guarda
// numa fila e chama este robô na hora. Sem ele, o robô volta ao jeito antigo (getUpdates de hora em hora).
// 18/12/2026: o endereço mora em cloudflare/endereco.txt (vale mais que o segredo). A troca do nome da conta
// na Cloudflare muda o *.workers.dev; o segredo antigo ficou apontando para um endereço que deixou de existir.
function enderecoWorker(raiz = RAIZ, env = process.env) {
  let arq = '';
  try { arq = fs.readFileSync(path.join(raiz, 'cloudflare', 'endereco.txt'), 'utf8'); } catch (e) {}
  return String(arq.trim() || env.JARARACA_WORKER_URL || '').trim().replace(/\/+$/, '');
}
const WORKER = enderecoWorker();
async function worker(caminho, corpo) {
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await fetch(WORKER + '/robo' + caminho, {
        method: corpo ? 'POST' : 'GET',
        headers: { authorization: 'Bearer ' + segredo('JARARACA_WORKER_SECRET'), 'content-type': 'application/json' },
        body: corpo ? JSON.stringify(corpo) : undefined });
      const j = await r.json();
      if (j.ok) return j;
      throw new Error(j.erro || ('HTTP ' + r.status));
    } catch (e) { if (t === 3) { log('Worker ' + caminho + ' falhou: ' + e.message); return { ok: false, description: e.message }; } await new Promise(x => setTimeout(x, 2000 * t)); }
  }
}
// o despertador do Worker publica no minuto marcado; sem Worker, quem cuida é o cron
async function avisarAgenda(id, quando) {
  if (!WORKER) return;
  const r = await worker('/agenda', { id, quando });
  if (!r.ok) log('⚠️ o Worker não guardou o horário de ' + id + ' — fica para a rodada de segurança do GitHub');
}

// ------------------------------------------------------------------ Telegram
async function tg(metodo, corpo) {
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await fetch('https://api.telegram.org/bot' + segredo('TELEGRAM_TOKEN') + '/' + metodo, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo)
      });
      const j = await r.json();
      if (j.ok) return j;
      // "message is not modified" (clique repetido) e "query is too old" (confirmação após a rodada
      // de 30 min — o Telegram só aceita na hora) são esperados: segue sem insistir
      if (/not modified|query is too old|query ID is invalid/i.test(j.description || '')) return j;
      throw new Error(j.description || ('HTTP ' + r.status));
    } catch (e) { if (t === 3) { log('Telegram ' + metodo + ' falhou: ' + e.message); return { ok: false, description: e.message }; } await new Promise(x => setTimeout(x, 2000 * t)); }
  }
}

// ------------------------------------------------------------------ principal
async function principal() {
  // Lê SEM offset: o Telegram devolve tudo o que ainda não foi confirmado e não apaga nada.
  // Pedir "a partir do offset X" apaga todo clique com número menor que X — e em 16/11/2026 o Telegram
  // recomeçou a numeração abaixo do offset salvo, então cada rodada apagava os cliques sem ler.
  // A confirmação (que apaga) só acontece no fim, com o maior número realmente processado.
  // Com o Worker (v6.0), a fila fica nele e vale a mesma regra: lê tudo, confirma só no fim.
  const PEDIDO = { timeout: 0, allowed_updates: ['callback_query', 'message'] };
  const j = WORKER ? await worker('/fila') : await tg('getUpdates', PEDIDO);
  const fonte = WORKER ? 'o Worker' : 'o Telegram';
  // leitura recusada não pode passar por "nenhum clique": o job fica vermelho e o GitHub manda e-mail
  if (!j || !j.ok) throw new Error(fonte + ' recusou a leitura dos cliques: ' + ((j && j.description) || 'sem resposta depois de 3 tentativas'));
  const ups = j.result || [];
  let problema = null;
  if (!ups.length) {
    // fila vazia: confere com o Telegram se o webhook está onde devia e se há cliques parados
    const w = await tg('getWebhookInfo', {});
    const info = (w && w.result) || {};
    log('fila vazia (' + fonte + ') · webhook: ' + (info.url || 'nenhum') + ' · pendentes no Telegram: ' + (info.pending_update_count || 0)
      + (info.last_error_message ? ' · último erro: ' + info.last_error_message : ''));
    problema = diagnosticoFilaVazia(info, WORKER);
  }
  let offset = 0;
  // roda ANTES de acusar o problema do webhook: webhook fora do lugar não pode segurar post agendado nem arte
  await arteAtrasada();       // pauta aprovada que ficou sem arte (falha em rodada anterior) ganha nova tentativa
  // dia sem post: entra a reserva (ela sai na linha de baixo). Erro aqui não pode parar a publicação normal.
  try { await cobrirHorarios(); } catch (e) { log('⚠️ estoque de reserva: ' + e.message); }
  await agendadasVencidas();  // post agendado cujo horário chegou
  if (problema) throw new Error(problema);
  if (!ups.length) { log('nenhum clique pendente.'); return; }   // não confirma nada: não há o que apagar
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  log(ups.length + ' atualização(ões) pendente(s).');

  for (const u of ups) {
    offset = Math.max(offset, u.update_id);
    // instrução escrita (resposta à mensagem em que o robô pediu)
    const decisao = lerDecisao(u.message);   // aprovar/descartar escrito: segue o caminho do clique, lá embaixo
    if (u.message && !decisao) {
      if (String(u.message.from && u.message.from.id) !== dono) continue;
      // pauta sob encomenda: /pauta <notícia ou assunto> → o workflow "Pauta sob encomenda" faz UMA pauta agora
      const pedido = lerComandoPauta(u.message);
      if (pedido !== null) {
        if (!pedido) { await tg('sendMessage', { chat_id: dono, text: 'Escreva a notícia ou o assunto depois do comando. Ex.: /pauta Câmara aprova taxa das blusinhas (pode colar o link da matéria; se quiser um formato, diga: carrossel, reel, imagem ou vídeo longo).' }); continue; }
        log('pauta sob encomenda: ' + pedido);
        const ok = await dispararEncomenda(pedido);
        const ehRoteiro = !!require('./roteiro').lerRoteiro(pedido);
        await tg('sendMessage', { chat_id: dono, link_preview_options: { is_disabled: true }, text: ok && ehRoteiro
          ? '✍️ Roteiro recebido (' + require('./roteiro').lerRoteiro(pedido).formato.replace('_', ' ') + '). Sem pesquisa e sem checagem; o texto fica exatamente como você escreveu. Chega aqui em uns 3 a 5 minutos, com os botões de sempre.'
          : ok && require('./encomenda').ehRetrospectiva(pedido)
          ? '🎆 Retrospectiva recebida. O robô escolhe um caso por mês, pesquisa e checa os meses que o perfil não cobriu e escreve o roteiro do vídeo longo; chega aqui em uns 15 a 30 minutos, com os botões de sempre.'
          : ok
          ? '📝 Pauta recebida: "' + pedido.slice(0, 200) + '".\nO robô vai pesquisar e checar agora (mesmas regras das pautas do dia); chega aqui em uns 5 a 10 minutos, com os botões de sempre. Se não passar na checagem, ele explica o motivo.'
          : '⚠️ Não consegui começar a pauta "' + pedido.slice(0, 200) + '" agora. Para fazer na hora: GitHub → aba Actions → "Pauta sob encomenda" → "Run workflow" → cole o pedido.' });
        continue;
      }
      // /agenda e /ajuda (v12.5)
      const cmd = lerComando(u.message);
      if (cmd === 'agenda') {
        for (const m of mensagensAgenda()) await tg('sendMessage', { chat_id: dono, text: m.texto, link_preview_options: { is_disabled: true }, reply_markup: m.teclado || undefined });
        continue;
      }
      if (cmd === 'ajuda') { await tg('sendMessage', { chat_id: dono, text: textoAjuda() }); continue; }
      // horário escrito (v6.0): resposta ao "🕗 horário para J…"
      const hor = lerHorarioEscrito(u.message);
      if (hor) { await aplicarHorarioEscrito(hor, dono); continue; }
      const esc = lerInstrucaoEscrita(u.message);
      if (!esc) continue;   // qualquer outra mensagem no chat é ignorada de propósito
      const pauta = lerPauta(esc.id);
      if (!pauta) { await tg('sendMessage', { chat_id: dono, text: '⚠️ não achei a pauta ' + esc.id + ' no repositório.' }); continue; }
      if (pauta.status === 'descartado') { await tg('sendMessage', { chat_id: dono, text: '🗑 ' + esc.id + ' está descartada — nada a reescrever.' }); continue; }
      log('instrução escrita em ' + esc.id + ': ' + esc.texto);
      await reescreverPauta(pauta, 'livre', esc.texto);
      continue;
    }
    const q = decisao ? { from: u.message.from, data: decisao } : u.callback_query;   // sem id: não há reloginho de botão para apagar
    if (!q) continue;
    // segurança: só vale clique do dono do bot
    if (String(q.from && q.from.id) !== dono) { log('clique de desconhecido ignorado'); if (q.id) await tg('answerCallbackQuery', { callback_query_id: q.id }); continue; }
    const cb = lerCallback(q.data);
    const pauta = cb && lerPauta(cb.id);
    const antes = pauta ? pauta.agendado || null : null;
    const r = aplicarAcao(pauta, cb ? cb.acao : '?', horaBR(), new Date(), cb && cb.slot);
    if (r.salvar) salvarPauta(pauta);
    if (pauta && (pauta.agendado || null) !== antes) await avisarAgenda(pauta.id, pauta.agendado || null);
    if (q.id) await tg('answerCallbackQuery', { callback_query_id: q.id, text: String(r.resposta || 'feito ✅').slice(0, 190) });
    // com o Worker, o "recebido" já foi mostrado na hora e este aviso chega tarde demais para aparecer:
    // quando ele é a única resposta do clique (sem botão novo nem mensagem), vira mensagem no chat
    if ((WORKER || decisao) && r.resposta && !r.botoes && !r.mensagem)
      await tg('sendMessage', { chat_id: dono, text: 'ℹ️ ' + (cb ? cb.id + ': ' : '') + r.resposta });
    const msgId = q.message ? q.message.message_id
      : pauta && pauta.telegram && (pauta.telegram.message_ids || []).slice(-1)[0];
    // clique vindo da lista do /agenda (v12.5): a lista não é editada (tem botões de vários posts);
    // o teclado novo vai numa mensagem própria
    const daLista = !!(q.message && /^📅 AGENDA/.test(String(q.message.text || '')));
    if (msgId && r.botoes) {
      const horas = horasDaPauta(pauta);
      const teclado = r.botoes === 'nenhum' ? { inline_keyboard: [] }
        : r.botoes === 'submenu' ? SUBMENU(cb.id)
        : r.botoes === 'agenda' ? AGENDA(cb.id, undefined, undefined, horas)
        : r.botoes === 'pronta' ? (pauta && pauta.arte ? PRONTA(cb.id, pauta.agendado, undefined, undefined, horas) : GERENCIAR(cb.id, pauta && pauta.agendado))
        : BOTOES(cb.id);
      if (!daLista) await tg('editMessageReplyMarkup', { chat_id: dono, message_id: msgId, reply_markup: teclado });
      else if (r.botoes !== 'nenhum') await tg('sendMessage', { chat_id: dono, reply_markup: teclado,
        text: (r.botoes === 'agenda' ? '🔁 ' + cb.id + (pauta && pauta.agendado ? ' — hoje marcada para ' + diaHoraBR(pauta.agendado) : ' — sem horário') + '. Escolha o novo horário:' : 'ℹ️ ' + cb.id + ': ' + (r.resposta || 'feito')) });
    }
    if (r.mensagem) await tg('sendMessage', { chat_id: dono, text: r.mensagem, link_preview_options: { is_disabled: true }, reply_markup: r.teclado || undefined });
    // pediu para escrever a instrução: o robô manda o pedido e o Telegram já abre a caixa de resposta
    if (r.pedirInstrucao) {
      await tg('sendMessage', { chat_id: dono,
        text: '⌨️ instrução para ' + cb.id + '\n\nResponda ESTA mensagem dizendo o que mudar. Ex.: "tira o deboche do 2º slide", "começa pelo número", "fala do agricultor que paga a conta".\n\nOs fatos e as fontes não mudam — só o texto.',
        reply_markup: { force_reply: true, input_field_placeholder: 'o que mudar em ' + cb.id } });
    }
    // pediu horário livre (v6.0): mesmo esquema da instrução escrita
    if (r.pedirHorario) {
      await tg('sendMessage', { chat_id: dono,
        text: '🕗 horário para ' + cb.id + '\n\nResponda ESTA mensagem com o dia e a hora. Ex.: "19h30", "amanhã 8h", "sex 18h", "22/11 9h15".\n\nSem dia, vale hoje (ou amanhã, se a hora já passou). Horário de Brasília, até ' + MAX_DIAS + ' dias à frente.',
        reply_markup: { force_reply: true, input_field_placeholder: 'quando publicar ' + cb.id } });
    }
    // reescrita com IA (v2.9)
    if (r.reescrita) await reescreverPauta(pauta, r.reescrita.atalho);
    // publicar agora (v4.0)
    if (r.publicar) await publicarPauta(pauta, false);
    // story (v9.2)
    if (r.gerarStory) await storyDaPauta(pauta);
    if (r.publicarStory) await publicarStoryDaPauta(pauta);
    // vídeo longo → Reels (robo/cortes.js), pelo mesmo workflow da pauta sob encomenda
    if (r.virarReels && !(await dispararEncomenda('reels do ' + cb.id)))
      await tg('sendMessage', { chat_id: dono, text: '⚠️ Não consegui pedir os Reels do ' + cb.id + '. Para fazer na hora, mande: /pauta reels do ' + cb.id });
    // aprovou → gera e manda a arte (Fase 3)
    if (r.salvar && cb && cb.acao === 'ap') await arteDaPauta(pauta);
    if (r.previa) await arteDaPauta(pauta);   // v15.1: prévia (pauta ainda pendente)
    // trocou foto/CTA de pauta aprovada: a arte nova sai já nesta rodada, com o mesmo horário (v12.5)
    if (r.regerar) await arteDaPauta(pauta);
    log((cb ? cb.acao + ' ' + cb.id : 'clique inválido') + ' → ' + (r.mensagem ? 'ok' : (r.resposta || 'ok')));
  }
  // NÃO confirma aqui: a confirmação apaga os cliques, e só pode acontecer depois que as pautas
  // estiverem salvas no GitHub (passo "Confirmar os cliques" do workflow, que roda após o push).
  // Se o salvamento falhar, os cliques voltam na próxima rodada em vez de sumirem com o que fizeram.
  // O arquivo de offset fica só como registro do último clique lido; a leitura não depende mais dele.
  fs.writeFileSync(ARQ_OFFSET, JSON.stringify({ offset }) + '\n');
  fs.writeFileSync(ARQ_CONFIRMAR, JSON.stringify({ ate: offset }) + '\n');
  log('pronto — os cliques até ' + offset + ' são confirmados depois do salvamento.');
}

// passo final do workflow (node robo/cliques.js --confirmar), só depois do push das pautas
async function confirmar() {
  let ate;
  try { ate = JSON.parse(fs.readFileSync(ARQ_CONFIRMAR, 'utf8')).ate; } catch (e) { log('nada a confirmar.'); return; }
  if (!Number.isFinite(ate) || ate <= 0) { log('nada a confirmar.'); return; }
  const fonte = WORKER ? 'o Worker' : 'o Telegram';
  const conf = WORKER ? await worker('/fila/confirmar', { ate })
    : await tg('getUpdates', { offset: ate + 1, limit: 1, timeout: 0, allowed_updates: ['callback_query', 'message'] });
  if (!conf || !conf.ok) throw new Error('pautas salvas, mas ' + fonte + ' não aceitou a confirmação: os cliques voltam na próxima rodada');
  try { fs.unlinkSync(ARQ_CONFIRMAR); } catch (e) { /* já confirmado */ }
  log('cliques confirmados até ' + ate + '.');
}

// ------------------------------------------------------------------ vídeo longo do YouTube (v9.1)
// O MP4 (~50 MB) não vai para o repositório nem inteiro para o Telegram: sobe direto para o repositório público de
// mídia (é dali que o Buffer/YouTube busca) e no Telegram chega uma prévia leve em 480p. A capa fica na pasta da arte.
function descricaoYoutube(pauta) {
  const { marcadores } = require('./reel2');
  const k = pauta.conteudo || {};
  const veiculos = [...new Set(((pauta.checagem || {}).afirmacoes || []).flatMap(a => a.veiculos || []))].slice(0, 8);
  const caps = marcadores((pauta.arte || {}).capitulos || []);
  return [String(k.legenda || '').trim(), caps ? 'Capítulos:\n' + caps : '', veiculos.length ? 'Fontes: ' + veiculos.join(', ') + '.' : '',
    'Instagram: @jararacacorp', require('./cta').ctaDe(k)].filter(Boolean).join('\n\n');
}

async function longoPronto(pauta, r) {
  const { subir } = require('./hospedar');
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  const dir = path.join(DIR_PAUTAS, pauta.id + '-arte');
  fs.mkdirSync(dir, { recursive: true });
  const mb = fs.statSync(r.arquivo).size / 1048576;
  const url = await subir(r.arquivo, 'posts/' + pauta.id + '/longo.mp4');
  let capa = null;
  if (r.capa && fs.existsSync(r.capa)) { capa = path.join(dir, 'capa.jpg'); fs.copyFileSync(r.capa, capa); }
  pauta.arte = { variante: 'youtube', video_url: url, arquivos: capa ? [path.relative(RAIZ, capa)] : [], segundos: Math.round(r.segundos),
    mb: Math.round(mb * 10) / 10, capitulos: r.capitulos || [], voz: r.voz || '', trilha: r.trilha && r.trilha.arquivo ? r.trilha : null, gerada: new Date().toISOString() };
  delete pauta.falhas_arte;
  pauta.historico.push({ ts: new Date().toISOString(), acao: 'vídeo longo gerado (' + Math.round(r.segundos) + ' s, ' + mb.toFixed(0) + ' MB)' });
  salvarPauta(pauta);
  // prévia leve para o Telegram (o bot só envia até 50 MB)
  const previa = r.arquivo.replace(/\.mp4$/, '-previa.mp4');
  require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', r.arquivo, '-vf', 'scale=854:480', '-c:v', 'libx264', '-preset', 'veryfast',
    '-crf', '32', '-maxrate', '600k', '-bufsize', '1200k', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', previa], { timeout: 900000 });
  const min = Math.floor(r.segundos / 60) + 'min' + String(Math.round(r.segundos % 60)).padStart(2, '0');
  if (capa) await tgFotos(pauta.id + ' · capa do YouTube', [capa]);
  if (fs.statSync(previa).size < 49 * 1048576) {
    const form = new FormData();
    form.append('chat_id', dono); form.append('supports_streaming', 'true');
    form.append('caption', pauta.id + ' · vídeo longo pronto (' + min + ') — prévia em 480p; no YouTube sai em 720p\n🎙️ ' + (r.voz || '?') + (r.trilha ? ' · 🎵 ' + r.trilha.titulo : ''));
    form.append('video', new Blob([fs.readFileSync(previa)], { type: 'video/mp4' }), 'previa.mp4');
    await tgForm('sendVideo', form);
  } else await tg('sendMessage', { chat_id: dono, text: pauta.id + ' · vídeo longo pronto (' + min + '). Prévia grande demais para o Telegram: ' + url });
  const k = pauta.conteudo || {};
  const teclado = PRONTA(pauta.id, pauta.agendado);
  teclado.inline_keyboard = teclado.inline_keyboard.concat([[{ text: '✂️ Virar Reels (um por capítulo)', callback_data: 'vr|' + pauta.id }]]);
  await tg('sendMessage', { chat_id: dono, reply_markup: teclado, link_preview_options: { is_disabled: true },
    text: ('▶️ ' + pauta.id + (pauta.agendado ? ' — vai ao ar no YouTube ' + diaHoraBR(pauta.agendado) : ' — publicar no YouTube?') + '\n\nTÍTULO: ' + (k.titulo_youtube || k.gancho) + '\n\nDESCRIÇÃO:\n' + descricaoYoutube(pauta)).slice(0, 4000) });
}

// v12.7: o Buffer só publica Shorts (até 3 min, vertical) — o vídeo longo horizontal não passa por ele
// (falhava e repetia o ⚠️ a cada rodada). Agora o robô manda UMA vez o pacote para subir à mão
// (link do vídeo, título e descrição) e a pauta fica em "▶️ subir no YouTube" no /agenda até o ✅ Já subi.
// v12.9 (08/12/2026): o robô sobe o vídeo longo direto pela API oficial do YouTube (robo/youtube.js), PÚBLICO e
// sem custo. Sem os segredos YOUTUBE_* (ainda não configurado), segue o pacote para subir à mão da v12.7.
const youtubeApi = () => require('./youtube').configurado();
const BOTOES_YOUTUBE_MANUAL = (id, comApi = youtubeApi()) => ({ inline_keyboard: [
  (comApi ? [{ text: '📤 Subir no YouTube', callback_data: 'pb|' + id }] : []).concat([{ text: '✅ Já subi no YouTube', callback_data: 'yu|' + id }, { text: '🗑 Descartar', callback_data: 'de|' + id }])] });
function textoYoutubeManual(pauta) {
  const k = pauta.conteudo || {};
  return ('▶️ ' + pauta.id + ' — hora de subir no YouTube (vídeo longo: o Buffer só publica Shorts; para o robô subir sozinho, veja docs/youtube-automatico.md).'
    + '\n\nVÍDEO (baixe e suba no YouTube Studio): ' + pauta.arte.video_url
    + '\n\nTÍTULO: ' + (k.titulo_youtube || k.gancho) + '\n\nDESCRIÇÃO:\n' + descricaoYoutube(pauta)).slice(0, 4000);
}
const TENTATIVAS_YOUTUBE = 3;
async function publicarLongo(pauta, agendada) {
  const dono = String(segredo('TELEGRAM_CHAT_ID'));
  if (pauta.status === 'publicado') return;
  if (!youtubeApi()) return pacoteManual(pauta, agendada, dono);
  const k = pauta.conteudo || {};
  try {
    pauta.publicando = new Date().toISOString(); salvarPauta(pauta);
    let capa = '';
    const arq = ((pauta.arte || {}).arquivos || [])[0];
    if (arq && fs.existsSync(path.join(RAIZ, arq))) {
      try { capa = await require('./hospedar').subir(path.join(RAIZ, arq), 'posts/' + pauta.id + '/capa-youtube.jpg'); } catch (e) { log('capa não subiu: ' + e.message); }
    }
    // o robo/youtube.js confere os últimos vídeos do canal antes: uma rodada que caiu no meio do envio não sobe duas vezes
    const r = await require('./youtube').publicarNoYoutube({ url: pauta.arte.video_url, titulo: k.titulo_youtube || k.gancho, descricao: descricaoYoutube(pauta), capa });
    pauta.status = 'publicado';
    pauta.publicacao = { youtube: r, video: pauta.arte.video_url, quando: new Date().toISOString(), agendada: !!agendada };
    delete pauta.agendado; delete pauta.publicando; delete pauta.falhas_publicacao; delete pauta.youtube_manual;
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'publicado no YouTube pela API (' + r.url + (r.repetido ? ', já estava no canal' : '') + ')' });
    salvarPauta(pauta);
    await avisarAgenda(pauta.id, null);
    log(pauta.id + ' no YouTube: ' + r.url + (r.capa_erro ? ' (capa automática: ' + r.capa_erro + ')' : ''));   // deu certo → sem mensagem
  } catch (e) {
    delete pauta.publicando;
    pauta.falhas_publicacao = (pauta.falhas_publicacao || 0) + 1;
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'falha ao subir no YouTube: ' + e.message });
    const desiste = pauta.falhas_publicacao >= TENTATIVAS_YOUTUBE;
    // com horário vencido, a próxima rodada de cliques tenta de novo sozinha; na 3ª falha sai da agenda e espera o 📤
    if (desiste) { delete pauta.agendado; delete pauta.youtube_manual; } else if (!pauta.agendado) pauta.agendado = new Date().toISOString();
    salvarPauta(pauta);
    if (desiste) await avisarAgenda(pauta.id, null);
    log('YouTube falhou em ' + pauta.id + ' (' + pauta.falhas_publicacao + 'ª): ' + e.message);
    if (pauta.falhas_publicacao === 1 || desiste)
      await tg('sendMessage', { chat_id: dono, text: '⚠️ ' + pauta.id + ': não consegui subir no YouTube (' + String(e.message).slice(0, 250) + ').'
        + (desiste ? ' Foram ' + TENTATIVAS_YOUTUBE + ' tentativas; toque 📤 para tentar de novo.' : ' Tento de novo sozinho na próxima rodada.'),
        reply_markup: desiste ? { inline_keyboard: [[{ text: '📤 Tentar de novo', callback_data: 'pb|' + pauta.id }, { text: '🗑 Descartar', callback_data: 'de|' + pauta.id }]] } : undefined });
    if (desiste) pauta.falhas_publicacao = 0, salvarPauta(pauta);   // o 📤 recomeça a contagem
  }
}
// sem a API configurada: pacote para subir à mão, uma vez só pela agenda (o 📤 manda de novo)
async function pacoteManual(pauta, agendada, dono) {
  if (pauta.youtube_manual && agendada) {
    if (pauta.agendado) { delete pauta.agendado; salvarPauta(pauta); await avisarAgenda(pauta.id, null); }
    log(pauta.id + ': vídeo longo já está esperando subida manual'); return;
  }
  const primeira = !pauta.youtube_manual;
  pauta.youtube_manual = pauta.youtube_manual || new Date().toISOString();
  delete pauta.agendado; delete pauta.publicando; delete pauta.falhas_publicacao;
  if (primeira) pauta.historico.push({ ts: new Date().toISOString(), acao: 'pacote para subir à mão no YouTube enviado' + (agendada ? ' (horário da agenda)' : '') });
  salvarPauta(pauta);
  await avisarAgenda(pauta.id, null);
  await tg('sendMessage', { chat_id: dono, text: textoYoutubeManual(pauta), reply_markup: BOTOES_YOUTUBE_MANUAL(pauta.id), link_preview_options: { is_disabled: true } });
  log(pauta.id + ' pronto para subir à mão no YouTube');
}

// resposta ao "🕗 horário para J…": entende o texto, confere a pauta e agenda
async function aplicarHorarioEscrito(hor, dono) {
  const pauta = lerPauta(hor.id);
  const motivo = !pauta ? 'não achei a pauta no repositório' : (pauta.status === 'publicado' ? 'já está publicada' : naoAgendavel(pauta) || barrada(pauta));
  if (motivo) { await tg('sendMessage', { chat_id: dono, text: '⚠️ ' + hor.id + ': ' + motivo + '.' }); return; }
  const h = interpretarHorario(hor.texto);
  if (h.erro) {
    // devolve o pedido para a pessoa tentar de novo sem precisar voltar aos botões
    await tg('sendMessage', { chat_id: dono, text: '🕗 horário para ' + hor.id + '\n\n⚠️ "' + hor.texto + '": ' + h.erro + '\n\nResponda ESTA mensagem de novo.',
      reply_markup: { force_reply: true, input_field_placeholder: 'quando publicar ' + hor.id } });
    log('horário escrito recusado em ' + hor.id + ': ' + hor.texto);
    return;
  }
  const r = agendar(pauta, h.iso);
  // horário ocupado (v12.5): nada muda; a resposta diz quem ocupa e traz os próximos livres
  if (!r.salvar) { await tg('sendMessage', { chat_id: dono, text: r.mensagem, reply_markup: r.teclado }); log('horário escrito em ' + hor.id + ' ocupado: ' + h.iso); return; }
  salvarPauta(pauta);
  await avisarAgenda(pauta.id, pauta.agendado);
  await tg('sendMessage', { chat_id: dono, text: r.mensagem,
    reply_markup: pauta.arte ? PRONTA(pauta.id, pauta.agendado, undefined, undefined, horasDaPauta(pauta)) : GERENCIAR(pauta.id, pauta.agendado) });
  log('horário escrito em ' + hor.id + ': "' + hor.texto + '" → ' + h.iso);
}

if (require.main === module) {
  (process.argv.includes('--confirmar') ? confirmar() : principal()).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { enderecoWorker, publicarLongo, textoYoutubeManual, BOTOES_YOUTUBE_MANUAL, arteDaPauta, lerPauta, salvarPauta, PRONTA, AGENDA, GERENCIAR, CONFIRMA_DESCARTE, lerCallback, lerComando, mensagensAgenda, textoAjuda,
  AGENDA_TESTE, cobrirHorarios, avisoPublicacao, proximaVaga, vagaGuardadaDoEspecial, limiteDaNoticia, conflito, horasDaPauta, agendar, horariosProximos, textoAgenda, isoDoSlot, codigoSlot, lerInstrucaoEscrita, lerHorarioEscrito, lerDecisao, lerComandoPauta, interpretarHorario, aplicarAcao, diagnosticoFilaVazia, textoPronta, principal };
