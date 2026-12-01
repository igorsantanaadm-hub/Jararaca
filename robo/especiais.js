// 🐍 Especiais fixos da semana — v9.0
// Viram uma pauta de Reel comum (formato reel_narrado): chegam no Telegram na véspera, às 20h, com os botões
// de sempre (Aprovar → vídeo → Publicar/Agendar → Instagram, Facebook e, pelo Buffer, TikTok e YouTube).
//   · domingo 20h  → "Explica em 30 s" (publicar na segunda)
//   · terça 20h    → "Quanto custa?"   (publicar na quarta)
//   · quinta 20h   → "O Bote da Semana" (publicar na sexta)
//   · sábado 20h   → vídeo longo do YouTube, horizontal, 5–10 min com capítulos (publicar no domingo, só no YouTube)
// NÃO há pesquisa nova: o roteiro usa só os FATOS JÁ CHECADOS das pautas da semana que você aprovou ou publicou,
// com as mesmas fontes. As travas de sempre conferem números, citações e palavras proibidas.
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'pautas');
const log = (...a) => console.log('[' + new Date().toISOString().slice(11, 19) + ']', ...a);
const DIA_MS = 86400000;

const TIPOS = {
  explica: {
    nome: 'Explica em 30 s', emoji: '📘', publicar: 'segunda', temas: 1, escolhe: 3, duracao: [25, 45],
    instrucao: 'ESPECIAL "EXPLICA EM 30 S" — explique UM tema da semana para quem não acompanhou. Neste especial, deixe de lado o tom '
      + 'combativo e a ironia: tom didático, direto e sem opinião. Diga o que foi decidido, quem decidiu, o que muda para o cidadão '
      + 'e o que ainda falta acontecer. 4 a 5 blocos, 60 a 100 palavras de fala no total. Primeiro bloco: a pergunta que o vídeo '
      + 'responde (tela curta, ex.: "O QUE MUDA NO IR?"). NÃO escreva bloco de CTA (o robô acrescenta o cartão final). Escolha o tema mais fácil de explicar e mais útil para '
      + 'o leitor e informe o ID dele em "fonte_id".'
  },
  quanto_custa: {
    nome: 'Quanto custa?', emoji: '💸', publicar: 'quarta', temas: 1, escolhe: 4, exigeNumero: true, duracao: [10, 22],
    instrucao: 'ESPECIAL "QUANTO CUSTA?" — o número da semana em 10 a 20 segundos. Escolha UM valor checado (de preferência em reais) '
      + 'que mais choque quem paga a conta e informe o ID da pauta em "fonte_id". 3 blocos, 25 a 50 palavras de fala no total: '
      + '(1) tela = o valor em algarismos, exatamente como nos fatos (ex.: "R$ 6,2 MIL"), fala = o valor por extenso e o que ele paga; '
      + '(2) tela = quem paga ou o que significa, fala = uma comparação simples SÓ com dados dos fatos, com a ironia de sempre; '
      + '(3) a punchline: quem paga a conta, em uma frase. NÃO escreva bloco de CTA (o robô acrescenta o cartão final). O gancho é a pergunta "Quanto custa…?" com o assunto, e a fala do bloco 1 começa com ele.'
  },
  youtube: {
    nome: 'Jararaca no YouTube', emoji: '▶️', publicar: 'domingo (só no YouTube)', temas: 5, escolhe: 5, formato: 'youtube_longo', duracao: [240, 660],
    instrucao: 'ESPECIAL "VÍDEO LONGO DO YOUTUBE" — vídeo HORIZONTAL de 5 a 8 minutos (750 a 1200 palavras de fala no total) que '
      + 'aprofunda os temas abaixo, NA ORDEM dada, com pelo menos 6 blocos por tema. Estrutura em CAPÍTULOS: no 1º bloco de cada capítulo, preencha "capitulo" com o '
      + 'título curto dele (até 40 caracteres); nos outros blocos do capítulo, deixe "capitulo" vazio. Capítulos: "Abertura" (o '
      + 'gancho da semana, 2 a 3 blocos), um capítulo por tema (4 a 8 blocos cada: o que aconteceu, os números, quem paga, o que diz '
      + 'cada lado quando estiver nos fatos, o princípio liberal aplicado ao caso), e "Fechamento" (o que une os temas e o CTA). '
      + 'Cada bloco com 2 a 4 frases curtas. Sem pressa de Reel: explique o contexto, mas sem enrolar. '
      + '"titulo_youtube": até 70 caracteres, forte, sem caixa alta inteira, sem < nem >. "texto_capa": até 5 palavras para a capa '
      + '(números em algarismos). A "legenda" vira a descrição do vídeo: 2 a 3 parágrafos resumindo, sem hashtags em excesso. '
      + 'Use fonte_id = o ID do 1º tema.'
  },
  bote: {
    nome: 'O Bote da Semana', emoji: '🐍', publicar: 'sexta', temas: 3, escolhe: 3, duracao: [55, 95],
    instrucao: 'ESPECIAL "O BOTE DA SEMANA" — o resumo da semana em 60 a 90 segundos (150 a 230 palavras de fala) com os temas '
      + 'abaixo, NA ORDEM dada. 1º bloco: o gancho da semana (o que une os temas, ex.: quem pagou a conta). Depois, 1 ou 2 blocos por '
      + 'tema, cada um abrindo com o fato ou número mais forte na tela. Penúltimo bloco: uma frase que costure a semana com o '
      + 'princípio liberal (sem jargão), que é o último bloco. NÃO escreva bloco de CTA (o robô acrescenta o cartão final). Use fonte_id = o ID do 1º tema.'
  }
};
// dia da semana (Brasília) em que cada especial é preparado: domingo=0 … sábado=6
const DIA_PREPARO = { 0: 'explica', 2: 'quanto_custa', 4: 'bote', 6: 'youtube' };

const lerJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
function todasPautas() {
  try { return fs.readdirSync(DIR).filter(n => /^J\d{6}-\d+\.json$/.test(n)).map(n => lerJson(path.join(DIR, n))).filter(Boolean); }
  catch (e) { return []; }
}
const confirmadas = p => (((p.checagem || {}).afirmacoes) || []).filter(a => a.status === 'CONFIRMADO');
const temNumero = p => confirmadas(p).some(a => /R\$\s?\d|\d+(?:[.,]\d+)?\s?%|\d{2,}/.test(a.texto || ''));
const criada = p => Date.parse(p.criado || '') || 0;

// escolhe as pautas da semana para o especial (puro, testável)
// · só o que você aprovou ou publicou, dos últimos 8 dias, com fato confirmado
// · nada de especial dentro de especial, nem pauta já usada pelo mesmo especial nas últimas 3 semanas
// · publicadas primeiro, depois a nota da triagem, depois a mais recente
// v12.1 (análise de 01/12): o Explica de 29/11 repetiu o Reel de 28/11 e o tema do Randolfe saiu em 3 especiais.
// · nada publicado (ou agendado) nas últimas 72 h, nem agendado para sair: o especial não repete o post de ontem
// · tema usado por QUALQUER especial nos últimos 7 dias também fica de fora (além da regra das 3 semanas por especial)
// · primeiro as aprovadas que NÃO foram ao ar (material bom que estava parado), depois as publicadas há mais tempo
// O vídeo longo do YouTube é o resumo da semana em outra rede: continua podendo usar tudo.
const RECENTE_MS = 72 * 3600000;
const quandoNoAr = p => Date.parse((p.publicacao || {}).quando || '') || (p.status === 'publicado' ? criada(p) : 0);
function recenteDemais(p, agora) {
  if (p.agendado && p.status !== 'publicado') return true;   // vai ao ar daqui a pouco
  const q = quandoNoAr(p);
  return q > 0 && q > agora - RECENTE_MS;
}
function escolherPautas(pautas, tipo, agora = Date.now()) {
  const t = TIPOS[tipo];
  const longo = t.formato === 'youtube_longo';
  const usadas = new Set(pautas.filter(p => (p.especial === tipo && criada(p) > agora - 21 * DIA_MS)
      || (!longo && p.especial && p.especial !== 'youtube' && criada(p) > agora - 7 * DIA_MS)).flatMap(p => p.fontes_pautas || []));
  const noAr = p => p.status === 'publicado';
  return pautas.filter(p => !p.especial && ['publicado', 'aprovado', 'aprovado_com_alertas'].includes(p.status)
      && criada(p) > agora - 8 * DIA_MS && confirmadas(p).length && !usadas.has(p.id) && (!t.exigeNumero || temNumero(p))
      && (longo || !recenteDemais(p, agora)))
    .sort((a, b) => (longo ? noAr(b) - noAr(a) : noAr(a) - noAr(b)) || ((b.pauta || {}).nota || 0) - ((a.pauta || {}).nota || 0) || criada(b) - criada(a))
    .slice(0, t.escolhe);
}
// já foi feito este especial nas últimas 20 h? (rodada manual + automática no mesmo dia não duplicam)
const jaFeito = (pautas, tipo, agora = Date.now()) => pautas.some(p => p.especial === tipo && criada(p) > agora - 20 * 3600000);

// junta as checagens das pautas escolhidas numa só (as travas conferem os números contra ela)
function juntarChecagens(fontes) {
  const afirmacoes = fontes.flatMap(p => ((p.checagem || {}).afirmacoes || []).map(a => Object.assign({}, a, { fontes: [] })));
  const status = fontes.map(p => (p.checagem || {}).status_atual).find(s => s === 'REVERTIDO OU SUSPENSO') || 'EM VIGOR';
  return { afirmacoes, envolve_politico: false, lado_a: '', lado_b: '', ato_oficial: '', status_atual: status,
    nao_da_para_afirmar: fontes.map(p => (p.checagem || {}).nao_da_para_afirmar).filter(Boolean).join(' | '), falta: '', veredito: 'PASSA', ajustes: [] };
}

async function prepararEspecial(tipo, opcoes = {}) {
  const d = require('./diario');
  const t = TIPOS[tipo];
  if (!t) throw new Error('especial desconhecido: ' + tipo);
  const pautas = todasPautas();
  if (!opcoes.forcar && jaFeito(pautas, tipo)) { log(t.nome + ': já preparado nas últimas 20 h — nada a fazer'); return null; }
  const candidatas = escolherPautas(pautas, tipo);
  if (candidatas.length < (t.temas > 1 ? 2 : 1)) {
    await d.telegram(t.emoji + ' ' + t.nome + ': não preparei desta vez — a semana não tem pautas aprovadas ou publicadas suficientes'
      + (t.exigeNumero ? ' com um número checado' : '') + '.');
    return null;
  }
  // a IA recebe só os fatos checados de cada pauta
  const blocoPauta = p => '[' + p.id + '] ' + ((p.pauta || {}).titulo_curto || '') + ' — ' + (((p.pauta || {}).noticia || {}).titulo || '')
    + '\nFATOS CHECADOS:\n' + d.listaFatos(Object.assign({ afirmacoes: [] }, p.checagem));
  const p = { formato: t.formato || 'reel_narrado', duracao: t.duracao, titulo_curto: t.nome, tema_manual: '', nota: 10,
    noticia: { titulo: t.nome + ' — ' + candidatas.map(c => (c.pauta || {}).titulo_curto).join(' · '),
      veiculo: 'pautas ' + candidatas.map(c => c.id).join(', '), data: Date.now(), link: candidatas.map(c => (c.publicacao || {}).permalink || c.id).join(' ') } };
  const schema = d.schemaConteudo(p);
  schema.properties.fonte_id = { type: 'STRING' }; schema.required.push('fonte_id');
  const pedido = 'HOJE: ' + d.fmtData(new Date(), { day: '2-digit', month: '2-digit', year: 'numeric' }) + '\nFORMATO: ' + p.formato + '\n\n' + t.instrucao
    + '\n\nRegras que o especial não revoga: nenhum número, data, nome ou fato fora dos FATOS CHECADOS abaixo; números em algarismos na '
    + 'tela e por extenso na fala (a LEGENDA é texto escrito: algarismos); nada de imputar crime. Na legenda, cite os veículos dos fatos.'
    + (t.formato === 'youtube_longo' ? '\n\nDURAÇÃO É OBRIGATÓRIA: no mínimo 750 palavras de fala no total (conte!). O vídeo de 22/11 saiu com 3 minutos — curto demais.' : '')
    + '\n\nTEMAS DA SEMANA:\n\n'
    + candidatas.map(blocoPauta).join('\n\n');
  let k = await d.gemini(d.SISTEMA_TEXTO(), pedido, schema, 0.6, t.nome, (opcoes.cfg || {}).modelo_texto);
  // fontes do especial: as pautas usadas (no Explica e no Quanto custa?, só a escolhida)
  const fontes = t.temas === 1 ? [candidatas.find(c => c.id === String(k.fonte_id || '').trim()) || candidatas[0]] : candidatas;
  const c = juntarChecagens(fontes);
  let revisao = [];
  try { revisao = await d.revisar(p, c, k); } catch (e) { revisao = ['⚠️ revisor falhou: ' + e.message]; }
  // correção automática das travas, como nas pautas diárias (faltava aqui: os especiais de 22/11 saíram com alertas)
  const corr = await d.corrigirTravas(p, c, k);
  k = corr.k;
  const { alertas, corpo } = corr;
  if (corr.nota) revisao.push(corr.nota);

  // pauta salva como as outras (mesmo número do dia), com a marca do especial
  const prefixo = 'J' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: '2-digit', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '');
  const id = prefixo + '-' + d.proximoNumero(fs.existsSync(DIR) ? fs.readdirSync(DIR) : [], prefixo);
  const msg = [t.emoji + ' ' + t.nome.toUpperCase() + ' · para publicar na ' + t.publicar, 'ID: ' + id,
    'Temas: ' + fontes.map(f => '\n• ' + (f.pauta || {}).titulo_curto + ' (' + f.id + (f.publicacao && f.publicacao.permalink ? ', ' + f.publicacao.permalink : '') + ')').join(''),
    '', '🪝 Gancho: ' + k.gancho].concat(k.titulo_youtube ? ['▶️ Título: ' + k.titulo_youtube, '🖼️ Capa: ' + (k.texto_capa || '—')] : [],
    (k.roteiro || []).some(b => b.capitulo) ? ['📑 Capítulos: ' + k.roteiro.filter(b => b.capitulo).map(b => b.capitulo).join(' · ')] : [], ['']).concat(corpo, [
    '', '✍️ LEGENDA:', d.legendaFinal(k),
    '', '🧐 REVISOR:' + (revisao.length ? '\n' + revisao.join('\n') : ' ✅ nada a corrigir'),
    '🛡️ TRAVAS: ' + (alertas.length ? '⚠️ ' + alertas.join(' | ') : '✅ nenhum alerta'),
    '', 'Só fatos já checados das pautas acima, sem pesquisa nova. Aprove para gerar o vídeo; depois 📤 Publicar ou 🕗 Agendar.']).join('\n');
  const ids = await d.telegram(msg, d.botoesPauta(id));
  d.salvarPauta(id, p, { c, alertas, revisao, materias: [], k }, ids);
  // marca de especial + de onde veio (evita repetir tema no mesmo especial)
  const arq = path.join(DIR, id + '.json');
  const salva = lerJson(arq);
  Object.assign(salva, { especial: tipo, fontes_pautas: fontes.map(f => f.id) });
  salva.pauta.duracao = t.duracao;
  fs.writeFileSync(arq, JSON.stringify(salva, null, 2) + '\n');
  log(t.nome + ': ' + id + ' enviado (' + fontes.map(f => f.id).join(', ') + ')');
  return id;
}

// qual especial preparar hoje (pelo dia da semana em Brasília)
function tipoDeHoje(agora = new Date()) {
  const dia = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(agora);
  return DIA_PREPARO[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(dia)] || null;
}

if (require.main === module) {
  const arg = process.argv[2] || 'hoje';
  const tipo = arg === 'hoje' ? tipoDeHoje() : arg;
  const forcar = process.argv.includes('--forcar');
  (async () => {
    if (!tipo) { log('hoje não tem especial'); return; }
    const cfg = require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {};
    await prepararEspecial(tipo, { cfg, forcar });
  })().catch(async e => {
    console.error(e);
    try { await require('./diario').telegram('⚠️ Especial (' + tipo + ') falhou: ' + e.message); } catch (e2) {}
    process.exit(1);
  });
}
module.exports = { TIPOS, DIA_PREPARO, escolherPautas, jaFeito, juntarChecagens, tipoDeHoje, prepararEspecial };
