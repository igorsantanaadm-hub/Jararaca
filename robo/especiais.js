// 🐍 Especiais fixos da semana — v9.0
// Viram uma pauta de Reel comum (formato reel_narrado): chegam no Telegram na véspera, às 20h, com os botões
// de sempre (Aprovar → vídeo → Publicar/Agendar → Instagram, Facebook e, pelo Buffer, TikTok e YouTube).
//   · domingo 20h  → "Explica em 30 s" (publicar na segunda)
//   · terça 20h    → "Quanto custa?"   (publicar na quarta)
//   · quinta 20h   → "O Bote da Semana" (publicar na sexta)
//   · sábado 20h   → vídeo longo do YouTube, horizontal, 5–10 min com capítulos (publicar no domingo, só no YouTube)
//   · segunda 20h  → "Na conta de quem?" (publicar na terça, 19h) — v13.2, COM pesquisa nova
//   · sexta 20h    → "Aconteceu nesse dia" ou, sem data boa, "Mito × Fato" (publicar no sábado, 19h) — v13.2, COM pesquisa nova
// Nos quatro primeiros NÃO há pesquisa nova: o roteiro usa só os FATOS JÁ CHECADOS das pautas da semana que você aprovou ou publicou,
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
  // 24/12/2026: só quando você pede (/pauta retrospectiva 2026, ou Actions → especiais → retrospectiva)
  retrospectiva: {
    nome: 'Retrospectiva', emoji: '🎆', publicar: 'data que você escolher (só no YouTube)', temas: 8, minimo: 3, escolhe: 8, formato: 'youtube_longo', duracao: [240, 660],
    instrucao: 'ESPECIAL "RETROSPECTIVA" — vídeo HORIZONTAL de 5 a 8 minutos (750 a 1200 palavras de fala no total) que relembra os casos '
      + 'abaixo, já publicados pelo perfil, em ordem de data. Estrutura em CAPÍTULOS: no 1º bloco de cada capítulo, preencha "capitulo" com o '
      + 'título curto dele (até 40 caracteres); nos outros blocos, deixe "capitulo" vazio. Capítulos: "Abertura" (2 a 3 blocos: o que une os casos), '
      + 'um capítulo por caso (3 a 5 blocos: o que aconteceu, os números, quem paga, a ironia de sempre) e "Fechamento" (o que os casos '
      + 'mostram juntos, o princípio liberal e o CTA). Casos do MESMO assunto viram UM capítulo só, contado do mais antigo ao mais novo. '
      + 'SÃO FATOS DA ÉPOCA, sem pesquisa nova: situe cada caso pelo mês por extenso ("em novembro…"), sempre no passado; nunca diga "hoje", "agora" '
      + 'nem "esta semana". Se o status é "AINDA NÃO VALE", diga que era proposta ou ainda não valia naquele momento, e não conte como terminou. '
      + 'Cada bloco com 2 a 4 frases curtas. "titulo_youtube": até 70 caracteres, com a palavra Retrospectiva e o ano, sem caixa alta inteira, sem < nem >. '
      + '"texto_capa": até 5 palavras (números em algarismos). A "legenda" vira a descrição do vídeo: 2 a 3 parágrafos. Use fonte_id = o ID do 1º caso.'
  },
  bote: {
    nome: 'O Bote da Semana', emoji: '🐍', publicar: 'sexta', temas: 3, escolhe: 3, duracao: [55, 95],
    instrucao: 'ESPECIAL "O BOTE DA SEMANA" — o resumo da semana em 60 a 90 segundos (150 a 230 palavras de fala) com os temas '
      + 'abaixo, NA ORDEM dada. 1º bloco: o gancho da semana (o que une os temas, ex.: quem pagou a conta). Depois, 1 ou 2 blocos por '
      + 'tema, cada um abrindo com o fato ou número mais forte na tela. Penúltimo bloco: uma frase que costure a semana com o '
      + 'princípio liberal (sem jargão), que é o último bloco. NÃO escreva bloco de CTA (o robô acrescenta o cartão final). Use fonte_id = o ID do 1º tema.'
  },
  // v13.2 (pedido do dono, 10/12): temas fixos além da notícia do dia. Estes PESQUISAM (busca + checagem completas,
  // como a pauta do dia): o assunto não sai das pautas da semana. Se a checagem barrar, nada vai ao ar.
  na_conta: {
    nome: 'Na conta de quem?', emoji: '🧾', publicar: 'terça, 19h', pesquisa: true, duracao: [15, 30],
    instrucao: 'ESPECIAL "NA CONTA DE QUEM?" — quanto do preço de UM produto do dia a dia é imposto. 3 a 5 blocos, 40 a 70 palavras de fala. '
      + '(1) tela = a fatia de imposto em algarismos, exatamente como nos fatos (ex.: "45% É IMPOSTO"), fala = o produto e a fatia; '
      + '(2) o que isso significa em reais ou no dia a dia, SÓ com números dos fatos; (3) quais tributos compõem a conta, se estiverem nos fatos; '
      + '(4) punchline: quem paga a conta é você, com a ironia de sempre. Diga de quem é o cálculo (ex.: "segundo o IBPT"). '
      + 'Se os fatos trouxerem números diferentes, use o da fonte mais citada e atribua. NÃO escreva bloco de CTA.'
  },
  aconteceu: {
    nome: 'Aconteceu nesse dia', emoji: '📅', publicar: 'sábado, 19h', pesquisa: true, duracao: [15, 30],
    instrucao: 'ESPECIAL "ACONTECEU NESSE DIA" — um fato da história política ou econômica do Brasil que aconteceu NESTE DIA do calendário, '
      + 'contado em 3 a 5 blocos, 40 a 70 palavras de fala. (1) tela = "DD/MM/AAAA" ou o ano e o fato em poucas palavras, fala = "Neste dia, em [ano], …"; '
      + '(2) e (3) o que aconteceu e o que custou ou mudou para o cidadão, só com os fatos; (4) punchline: a ligação com hoje ou a lição liberal, '
      + 'sem jargão. Tom: irônico com o poder, didático com o leitor. NÃO escreva bloco de CTA.'
  },
  // 🧯 estoque de reserva (22/12/2026): preparado às quartas, se faltar; usa o "Na conta de quem?" e, se barrar, o Mito × Fato
  reserva: { nome: 'Estoque de reserva', emoji: '🧯', publicar: 'só se um dia ficar sem post', pesquisa: true, duracao: [15, 30], interno: true, instrucao: '' },
  mito: {
    nome: 'Mito × Fato', emoji: '🧐', publicar: 'sábado, 19h', pesquisa: true, duracao: [15, 30], interno: true,
    instrucao: 'ESPECIAL "MITO × FATO" — desmonte UMA crença comum sobre economia ou Estado. 3 a 5 blocos, 40 a 70 palavras de fala. '
      + '(1) tela = "MITO:" + a crença em até 6 palavras, fala = a crença como as pessoas dizem; (2) tela = "FATO:" + o dado que derruba, '
      + 'fala = o dado com a fonte; (3) o que isso significa no bolso; (4) punchline. Só números dos fatos. NÃO escreva bloco de CTA.'
  }
};
// dia da semana (Brasília) em que cada especial é preparado: domingo=0 … sábado=6
// v13.2: segunda prepara o "Na conta de quem?" (terça) e sexta o "Aconteceu nesse dia" (sábado)
const DIA_PREPARO = { 0: 'explica', 1: 'na_conta', 2: 'quanto_custa', 4: 'bote', 5: 'aconteceu', 6: 'youtube' };

// produtos do "Na conta de quem?", em rodízio (o primeiro que não saiu nas últimas 10 semanas)
const ITENS_CONTA = [
  { item: 'gasolina', busca: 'quanto do preço da gasolina é imposto ICMS PIS Cofins Cide' },
  { item: 'conta de luz', busca: 'quanto da conta de luz é imposto e encargos tributos' },
  { item: 'cesta básica', busca: 'carga tributária cesta básica percentual de impostos no preço' },
  { item: 'celular', busca: 'quanto do preço do celular smartphone é imposto no Brasil' },
  { item: 'remédio', busca: 'carga tributária medicamentos percentual de impostos no preço remédio' },
  { item: 'carro novo', busca: 'quanto do preço do carro novo é imposto IPI ICMS' },
  { item: 'cerveja', busca: 'carga tributária cerveja percentual de imposto no preço' },
  { item: 'conta de internet', busca: 'impostos na conta de internet e telefone percentual ICMS telecomunicações' },
  { item: 'roupa', busca: 'quanto do preço da roupa é imposto carga tributária vestuário' },
  { item: 'passagem aérea', busca: 'impostos e taxas na passagem aérea percentual do preço' },
  { item: 'gás de cozinha', busca: 'quanto do preço do botijão de gás é imposto GLP' },
  { item: 'café', busca: 'carga tributária café percentual de impostos no preço' }
];
function escolherItem(pautas, agora = Date.now()) {
  const usados = pautas.filter(p => p.especial === 'na_conta' && p.status !== 'descartado' && criada(p) > agora - 70 * DIA_MS).map(p => p.tema_especial);
  return ITENS_CONTA.find(i => !usados.includes(i.item))
    || ITENS_CONTA.slice().sort((a, b) => ultimaVez(pautas, a.item) - ultimaVez(pautas, b.item))[0];
}
const ultimaVez = (pautas, item) => Math.max(0, ...pautas.filter(p => p.tema_especial === item).map(criada));
// dia e mês (Brasília) em que o especial vai ao ar: o dia seguinte ao preparo
function diaDaPublicacao(agora = new Date()) {
  const [a, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora).split('-').map(Number);
  const amanha = new Date(Date.UTC(a, m - 1, d + 1, 12));
  return { dia: amanha.getUTCDate(), mes: amanha.getUTCMonth() + 1, texto: String(amanha.getUTCDate()).padStart(2, '0') + '/' + String(amanha.getUTCMonth() + 1).padStart(2, '0') };
}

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
// retrospectiva: o que foi ao ar no ano, sem especial dentro de especial. Reveza os meses (o melhor de cada um primeiro),
// para um mês cheio não engolir os outros, tira assunto repetido e devolve em ordem de data. Puro, testável.
const mesAno = ms => { const [a, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date(ms)).split('-').map(Number); return { ano: a, mes: m }; };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeDoMes = p => MESES[mesAno(quandoNoAr(p)).mes - 1];
// ano escrito no pedido; sem ano, o atual (em janeiro, o que acabou)
function anoDaRetrospectiva(pedido, agora = Date.now()) {
  const escrito = String(pedido || '').match(/\b20\d\d\b/);
  const { ano, mes } = mesAno(agora);
  return escrito ? Number(escrito[0]) : mes === 1 ? ano - 1 : ano;
}
function escolherRetrospectiva(pautas, ano, mesmoAssunto = () => false) {
  const titulo = p => ((p.pauta || {}).titulo_curto || '') + ' ' + (((p.pauta || {}).noticia || {}).titulo || '');
  const meses = {};
  pautas.filter(p => !p.especial && p.status === 'publicado' && quandoNoAr(p) && confirmadas(p).length && mesAno(quandoNoAr(p)).ano === ano)
    .sort((a, b) => ((b.pauta || {}).nota || 0) - ((a.pauta || {}).nota || 0) || confirmadas(b).length - confirmadas(a).length || quandoNoAr(b) - quandoNoAr(a))
    .forEach(p => { const m = mesAno(quandoNoAr(p)).mes; (meses[m] = meses[m] || []).push(p); });
  const filas = Object.values(meses), escolhidas = [];
  while (escolhidas.length < TIPOS.retrospectiva.escolhe && filas.some(f => f.length))
    for (const f of filas) {
      const p = f.shift();
      if (p && escolhidas.length < TIPOS.retrospectiva.escolhe && !escolhidas.some(x => mesmoAssunto(titulo(p), titulo(x)))) escolhidas.push(p);
    }
  return escolhidas.sort((a, b) => quandoNoAr(a) - quandoNoAr(b));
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

// v13.2: os temas a tentar num especial com pesquisa, na ordem (o 1º que passar na checagem vira o especial)
async function temasPesquisados(tipo, pautas, d, agora = new Date()) {
  // reserva: só o que não depende do dia do calendário
  if (tipo === 'reserva') return (await temasPesquisados('na_conta', pautas, d, agora))
    .concat((await temasPesquisados('aconteceu', pautas, d, agora)).filter(x => x.tipo === 'mito'))
    .map(x => Object.assign(x, { instrucao: 'ESTE VÍDEO PODE SAIR SEMANAS DEPOIS: não diga "hoje", "agora", "este mês", "este ano" nem cite notícia da semana.' }));
  if (tipo === 'na_conta') {
    const i = escolherItem(pautas, agora.getTime());
    return [{ tipo, tema: i.item, titulo_curto: 'Na conta de quem? ' + i.item, titulo: 'Quanto do preço de ' + i.item + ' é imposto', busca: i.busca }];
  }
  // aconteceu: a IA sugere fatos DESTE dia do calendário; a busca + checagem confirmam (ou barram). Sem data boa: Mito × Fato.
  const data = diaDaPublicacao(agora);
  const recentes = pautas.filter(p => ['aconteceu', 'mito'].includes(p.especial) && criada(p) > agora.getTime() - 365 * DIA_MS).map(p => p.tema_especial).filter(Boolean);
  const schema = { type: 'OBJECT', properties: {
    fatos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { ano: { type: 'INTEGER' }, titulo: { type: 'STRING' }, busca: { type: 'STRING' } }, required: ['ano', 'titulo', 'busca'] } },
    mitos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { mito: { type: 'STRING' }, busca: { type: 'STRING' } }, required: ['mito', 'busca'] } }
  }, required: ['fatos', 'mitos'] };
  const r = await d.gemini('Você sugere pautas para o Jararaca, perfil pró-liberdade econômica. Responda só com o JSON pedido.',
    'DIA DO CALENDÁRIO: ' + data.texto + '\n\n1) "fatos": até 3 acontecimentos da história política ou econômica do BRASIL ocorridos EXATAMENTE em ' + data.texto
    + ' (qualquer ano), de preferência ligados a impostos, inflação, planos econômicos, estatais, gasto público, liberdade de expressão ou poder do Estado. '
    + 'Só sugira se tiver certeza do dia e do mês; na dúvida, deixe a lista vazia. "titulo": o fato numa frase; "busca": consulta para achar matérias sobre ele.\n'
    + '2) "mitos": 2 crenças comuns sobre economia ou Estado no Brasil que dados públicos derrubam (ex.: "rico não paga imposto no Brasil"), com "busca" para achar os dados.'
    + (recentes.length ? '\n\nJÁ USADOS no último ano (não repita): ' + recentes.join('; ') : ''), schema, 0.5, 'Especial (temas)');
  const fatos = (r.fatos || []).filter(f => f.titulo && !recentes.includes(f.titulo)).slice(0, 3)
    .map(f => ({ tipo: 'aconteceu', tema: f.titulo, titulo_curto: 'Aconteceu nesse dia: ' + f.titulo, titulo: f.titulo + ' (' + data.texto + '/' + f.ano + ')', busca: f.busca || f.titulo,
      instrucao: 'O FATO É DE ' + data.texto + '/' + f.ano + '. Se os FATOS CHECADOS mostrarem outra data, não diga "neste dia": conte como "em ' + f.ano + '".' }));
  const mitos = (r.mitos || []).filter(m => m.mito && !recentes.includes(m.mito)).slice(0, 2)
    .map(m => ({ tipo: 'mito', tema: m.mito, titulo_curto: 'Mito × Fato: ' + m.mito, titulo: m.mito, busca: m.busca || m.mito }));
  return fatos.concat(mitos);
}

async function prepararPesquisado(tipo, opcoes, d, pautas) {
  const t = TIPOS[tipo];
  const temas = await temasPesquisados(tipo, pautas, d);
  const prefixo = 'J' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: '2-digit', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '');
  const barrados = [];
  for (const tm of temas) {
    const tt = TIPOS[tm.tipo];
    const p = { formato: 'reel_narrado', duracao: tt.duracao, titulo_curto: tm.titulo_curto, tema_manual: '', nota: 10, busca: tm.busca,
      dias_busca: 0,   // sem limite de data: história e estudos de carga tributária não são notícia desta semana
      instrucao_especial: tt.instrucao + (tm.instrucao ? '\n' + tm.instrucao : ''),
      noticia: { titulo: tm.titulo, link: 'especial ' + tt.nome, veiculo: tt.nome, data: Date.now(), chave: d.chave(tm.titulo), assunto: tm.titulo_curto,
        encomenda: true } };   // números do título não valem como "checados": só os dos fatos
    const id = prefixo + '-' + d.proximoNumero(fs.existsSync(DIR) ? fs.readdirSync(DIR) : [], prefixo);
    log(tt.nome + ': tentando "' + tm.tema + '"');
    let r;
    try { r = await d.produzir(p, '(especial)', id); } catch (e) { r = { ok: false, erro: true, motivo: e.message }; }
    if (!r.ok) { barrados.push('• ' + tm.titulo + ' — ' + String(r.motivo || '?').slice(0, 200)); log('  barrado: ' + r.motivo); continue; }
    const cab = tt.emoji + ' ' + tt.nome.toUpperCase() + ' · ' + (tipo === 'reserva' ? '🧯 RESERVA: aprovado, fica guardado e sai ' : 'especial para publicar ') + t.publicar + (tm.tipo !== tipo && tipo !== 'reserva' ? ' (no lugar do ' + t.nome + ': nenhum fato do dia passou na checagem)' : '') + '\n\n';
    const ids = await d.telegram(cab + r.msg, d.botoesPauta(id), cab + r.cartao);
    d.salvarPauta(id, p, r, ids, { especial: tm.tipo, tema_especial: tm.tema, fontes_pautas: [], ...(tipo === 'reserva' ? { reserva: true } : {}) });
    const arq = path.join(DIR, id + '.json');
    const salva = lerJson(arq);
    if (salva) { salva.pauta.duracao = tt.duracao; fs.writeFileSync(arq, JSON.stringify(salva, null, 2) + '\n'); }
    log(tt.nome + ': ' + id + ' enviado (' + tm.tema + ')');
    return id;
  }
  await d.telegram(t.emoji + ' ' + t.nome + ': não preparei desta vez — nenhum tema passou na checagem.' + (barrados.length ? '\n' + barrados.join('\n') : ''));
  return null;
}

async function prepararEspecial(tipo, opcoes = {}) {
  const d = require('./diario');
  const t = TIPOS[tipo];
  if (!t) throw new Error('especial desconhecido: ' + tipo);
  const pautas = todasPautas();
  const feito = tipo === 'aconteceu' ? jaFeito(pautas, 'aconteceu') || jaFeito(pautas, 'mito') : jaFeito(pautas, tipo);
  if (!opcoes.forcar && feito) { log(t.nome + ': já preparado nas últimas 20 h — nada a fazer'); return null; }
  if (t.pesquisa) return prepararPesquisado(tipo, opcoes, d, pautas);
  const retro = tipo === 'retrospectiva';
  const ano = retro ? anoDaRetrospectiva((opcoes.encomenda || {}).pedido) : 0;
  const candidatas = retro ? escolherRetrospectiva(pautas, ano, d.mesmoAssunto) : escolherPautas(pautas, tipo);
  if (retro && candidatas.length < t.minimo) {
    await d.telegram(t.emoji + ' Retrospectiva ' + ano + ': não preparei. Ela usa as pautas publicadas no ano com fatos checados, e só achei ' + candidatas.length + ' (mínimo ' + t.minimo + ').');
    return null;
  }
  if (candidatas.length < (t.temas > 1 ? 2 : 1)) {
    await d.telegram(t.emoji + ' ' + t.nome + ': não preparei desta vez — a semana não tem pautas aprovadas ou publicadas suficientes'
      + (t.exigeNumero ? ' com um número checado' : '') + '.');
    return null;
  }
  // a IA recebe só os fatos checados de cada pauta
  const blocoPauta = p => '[' + p.id + '] ' + ((p.pauta || {}).titulo_curto || '') + ' — ' + (((p.pauta || {}).noticia || {}).titulo || '')
    + (retro ? '\nPUBLICADO EM: ' + nomeDoMes(p) + ' de ' + ano : '')
    + '\nFATOS CHECADOS:\n' + d.listaFatos(Object.assign({ afirmacoes: [] }, p.checagem));
  const p = { formato: t.formato || 'reel_narrado', duracao: t.duracao, titulo_curto: t.nome, tema_manual: '', nota: 10,
    noticia: { titulo: t.nome + (retro ? ' ' + ano : '') + ' — ' + candidatas.map(c => (c.pauta || {}).titulo_curto).join(' · '),
      veiculo: 'pautas ' + candidatas.map(c => c.id).join(', '), data: Date.now(), link: candidatas.map(c => (c.publicacao || {}).permalink || c.id).join(' ') } };
  const schema = d.schemaConteudo(p);
  schema.properties.fonte_id = { type: 'STRING' }; schema.required.push('fonte_id');
  const pedido = 'HOJE: ' + d.fmtData(new Date(), { day: '2-digit', month: '2-digit', year: 'numeric' }) + '\nFORMATO: ' + p.formato + '\n\n' + t.instrucao
    + '\n\nRegras que o especial não revoga: nenhum número, data, nome ou fato fora dos FATOS CHECADOS abaixo; números em algarismos na '
    + 'tela e por extenso na fala (a LEGENDA é texto escrito: algarismos); nada de imputar crime. Na legenda, cite os veículos dos fatos.'
    + (t.formato === 'youtube_longo' ? '\n\nDURAÇÃO É OBRIGATÓRIA: no mínimo 750 palavras de fala no total (conte!). O vídeo de 22/11 saiu com 3 minutos — curto demais.' : '')
    + (retro ? '\n\nANO: ' + ano + '. O material vai de ' + nomeDoMes(candidatas[0]) + ' a ' + nomeDoMes(candidatas[candidatas.length - 1])
      + (nomeDoMes(candidatas[0]) === 'janeiro' ? '.' : ': diga na abertura que são os casos que o Jararaca acompanhou desde ' + nomeDoMes(candidatas[0]) + ' e não prometa o ano inteiro.')
      + (opcoes.encomenda ? '\nPEDIDO DO DONO (vale para o enfoque, não como fato): ' + opcoes.encomenda.pedido : '') : '')
    + (retro ? '\n\nCASOS DO ANO:\n\n' : '\n\nTEMAS DA SEMANA:\n\n')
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
  // pedida pelo /pauta: número na faixa das encomendas (51+), para não brigar com o diário rodando junto
  const id = prefixo + '-' + d.proximoNumero(fs.existsSync(DIR) ? fs.readdirSync(DIR) : [], prefixo, !!opcoes.encomenda);
  const msg = [t.emoji + ' ' + t.nome.toUpperCase() + ' · para publicar na ' + t.publicar, 'ID: ' + id,
    'Temas: ' + fontes.map(f => '\n• ' + (f.pauta || {}).titulo_curto + ' (' + f.id + (f.publicacao && f.publicacao.permalink ? ', ' + f.publicacao.permalink : '') + ')').join(''),
    '', '🪝 Gancho: ' + k.gancho].concat(k.titulo_youtube ? ['▶️ Título: ' + k.titulo_youtube, '🖼️ Capa: ' + (k.texto_capa || '—')] : [],
    (k.roteiro || []).some(b => b.capitulo) ? ['📑 Capítulos: ' + k.roteiro.filter(b => b.capitulo).map(b => b.capitulo).join(' · ')] : [], ['']).concat(corpo, [
    '', '✍️ LEGENDA:', d.legendaFinal(k),
    '', '🧐 REVISOR:' + (revisao.length ? '\n' + revisao.join('\n') : ' ✅ nada a corrigir'),
    '🛡️ TRAVAS: ' + (alertas.length ? '⚠️ ' + alertas.join(' | ') : '✅ nenhum alerta'),
    '', 'Só fatos já checados das pautas acima, sem pesquisa nova. Aprove para gerar o vídeo; depois 📤 Publicar ou 🕗 Agendar.']).join('\n');
  // na encomenda, quem manda no Telegram é o 2º tempo (encomenda.js --enviar), depois de salvar no GitHub
  const ids = opcoes.encomenda ? [] : await d.telegram(msg, d.botoesPauta(id));
  d.salvarPauta(id, p, { c, alertas, revisao, materias: [], k }, ids, opcoes.encomenda ? { encomenda: opcoes.encomenda, mensagem_pendente: msg } : {});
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

// v13.4: o cron do GitHub chegava horas atrasado (o de terça 08/12 rodou na quarta 4h37 e preparava o especial errado).
// Quem dispara agora é o Worker da Cloudflare às 23h07 UTC; o cron do GitHub é reserva e não roda se chegar > 3 h atrasado.
// O dia do especial é o do horário marcado (20h07 de Brasília), não o da hora em que a rodada começou.
function horarioMarcado(agora = new Date()) {
  let alvo = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), 23, 7);
  if (alvo > agora.getTime() + 30 * 60000) alvo -= DIA_MS;
  return { alvo: new Date(alvo), atrasoH: (agora.getTime() - alvo) / 3600000 };
}

if (require.main === module) {
  const arg = process.argv[2] || 'hoje';
  const marcado = horarioMarcado();
  // só barra o atraso quando o Worker já está disparando (o diário anota em memoria.json → _worker)
  const memoria = lerJson(path.join(RAIZ, 'memoria.json')) || {};
  const workerAtivo = Date.parse(memoria._worker || '') > Date.now() - 48 * 3600000;
  if (process.env.ORIGEM === 'schedule' && marcado.atrasoH > 3 && workerAtivo) { log('especial pulado: o agendamento do GitHub chegou ' + marcado.atrasoH.toFixed(1) + ' h atrasado'); return; }
  let tipo = arg === 'hoje' ? tipoDeHoje(['schedule', 'repository_dispatch'].includes(process.env.ORIGEM) ? marcado.alvo : new Date()) : arg;
  const forcar = process.argv.includes('--forcar');
  (async () => {
    const cfg = require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {};
    // quarta não tem especial: é o dia de completar o estoque de reserva
    if (!tipo && require('./reserva').faltaReserva(cfg, todasPautas())) tipo = 'reserva';
    if (!tipo) { log('hoje não tem especial, e o estoque de reserva está completo (ou desligado)'); return; }
    await prepararEspecial(tipo, { cfg, forcar });
  })().catch(async e => {
    console.error(e);
    try { await require('./diario').telegram('⚠️ Especial (' + tipo + ') falhou: ' + e.message); } catch (e2) {}
    process.exit(1);
  });
}
module.exports = { horarioMarcado, TIPOS, DIA_PREPARO, ITENS_CONTA, escolherItem, diaDaPublicacao, temasPesquisados, escolherPautas, escolherRetrospectiva, anoDaRetrospectiva, jaFeito, juntarChecagens, tipoDeHoje, prepararEspecial };
