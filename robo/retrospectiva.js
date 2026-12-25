// 🐍 Robô Jararaca — RETROSPECTIVA DO ANO (25/12/2026): um caso por mês, de janeiro a dezembro
// Mês com pauta publicada: vale a melhor dela, que já foi checada. Mês sem pauta (o robô começou em novembro/2026): o robô busca
// as manchetes DAQUELE mês, a IA escolhe entre elas (só por número, não inventa caso) e cada caso passa pela checagem de sempre.
// Até 3 tentativas por mês. Mês em que nada passa fica de fora, e a mensagem no Telegram diz qual.
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MINIMO = 8;       // com menos meses que isso não é retrospectiva do ano
const TENTATIVAS = 3;
const BUSCAS = ['governo Congresso STF decisão polêmica Brasil', 'imposto gastos públicos estatais orçamento governo federal'];
const log = (...a) => console.log('[' + new Date().toISOString().slice(11, 19) + ']', ...a);

const partes = ms => { const [ano, mes] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date(ms)).split('-').map(Number); return { ano, mes }; };
const confirmadas = p => (((p.checagem || {}).afirmacoes) || []).filter(a => a.status === 'CONFIRMADO');
const quando = p => Date.parse((p.publicacao || {}).quando || '') || Date.parse(p.criado || '') || 0;
const nome = p => ((p.pauta || {}).titulo_curto || '') + ' ' + (((p.pauta || {}).noticia || {}).titulo || '');

// ano escrito no pedido; sem ano, o atual (em janeiro, o que acabou)
function anoDoPedido(pedido, agora = Date.now()) {
  const escrito = String(pedido || '').match(/\b20\d\d\b/), { ano, mes } = partes(agora);
  return escrito ? Number(escrito[0]) : mes === 1 ? ano - 1 : ano;
}
// meses que já começaram: o ano inteiro, ou até o mês atual
function mesesDoAno(ano, agora = Date.now()) {
  const h = partes(agora);
  return Array.from({ length: ano < h.ano ? 12 : ano === h.ano ? h.mes : 0 }, (_, i) => i + 1);
}
// primeiro e último dia do mês, no formato da busca (AAAA-MM-DD)
function janelaDoMes(ano, mes) {
  const m = String(mes).padStart(2, '0');
  return { de: ano + '-' + m + '-01', ate: ano + '-' + m + '-' + new Date(Date.UTC(ano, mes, 0)).getUTCDate() };
}
// só o que está confirmado entra no roteiro (fonte única e divergência não cabem num resumo de um ano)
const soConfirmado = (p, mes, ate) => Object.assign({}, p, { mes, situacao_ate: ate, checagem: Object.assign({}, p.checagem, { afirmacoes: confirmadas(p) }) });

// publicadas do mês, a melhor primeiro (nota, quantidade de fatos confirmados, mais recente)
function doAcervo(pautas, ano, mes) {
  return pautas.filter(p => !p.especial && !p.corte_de && p.status === 'publicado' && quando(p) && confirmadas(p).length
      && partes(quando(p)).ano === ano && partes(quando(p)).mes === mes)
    .sort((a, b) => ((b.pauta || {}).nota || 0) - ((a.pauta || {}).nota || 0) || confirmadas(b).length - confirmadas(a).length || quando(b) - quando(a));
}

async function manchetesDoMes(d, ano, mes) {
  const janela = janelaDoMes(ano, mes), vistas = new Set();
  let lista = [];
  for (const b of BUSCAS) lista = lista.concat(await d.pesquisar(b, 'basica', janela).catch(e => { log('  busca falhou: ' + e.message); return []; }));
  if (!lista.length) lista = await d.pesquisar(BUSCAS[0] + ' ' + MESES[mes - 1] + ' ' + ano, 'geral', janela).catch(() => []);
  return lista.filter(m => m.titulo && !vistas.has(m.url) && vistas.add(m.url));
}

// a IA escolhe por número, dentro das manchetes achadas; devolve até 3 opções por mês, a melhor primeiro
async function escolher(d, porMes, jaTem) {
  const linhas = [], porId = new Map();
  for (const [mes, lista] of porMes) {
    linhas.push('', MESES[mes - 1].toUpperCase() + ':');
    for (const m of lista) { const id = porId.size + 1; porId.set(id, { mes, m }); linhas.push('[' + id + '] (' + d.nomeVeiculo(m.dominio) + ') ' + m.titulo + ' — ' + String(m.trecho || '').slice(0, 160)); }
  }
  const opcoes = new Map();
  if (!porId.size) return opcoes;
  const schema = { type: 'OBJECT', properties: { casos: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    id: { type: 'INTEGER' }, titulo_curto: { type: 'STRING' }, busca: { type: 'STRING' }, nota: { type: 'INTEGER' } }, required: ['id', 'titulo_curto', 'busca', 'nota'] } } }, required: ['casos'] };
  const r = await d.gemini('Você é o editor da retrospectiva do ano do Jararaca, perfil pró-liberdade econômica. Escolha só entre as manchetes numeradas. Não invente caso, número nem data.',
    'Para CADA mês, escolha ' + TENTATIVAS + ' manchetes de casos marcantes para o bolso ou a liberdade do cidadão: ato concreto do poder público (imposto, gasto, privilégio, estatal, regulação, '
    + 'decisão do STF ou do Congresso), de alcance nacional. Prefira o que o brasileiro lembra no fim do ano. Evite opinião, agenda, lista de notícias e crime comum. Não repita o mesmo assunto em meses diferentes.\n'
    + '"titulo_curto": o caso em até 8 palavras, sem número. "busca": consulta de até 8 palavras para achar matérias sobre ESSE fato (nomes, órgão, fato). "nota": 0 a 10.'
    + (jaTem.length ? '\n\nASSUNTOS QUE JÁ ENTRARAM (não repita): ' + jaTem.join('; ') : '') + '\n\nMANCHETES:' + linhas.join('\n'), schema, 0.2, 'Retrospectiva (casos)');
  for (const c of (r.casos || []).slice().sort((a, b) => b.nota - a.nota)) {
    const x = porId.get(Number(c.id));
    if (!x) continue;
    const l = opcoes.get(x.mes) || opcoes.set(x.mes, []).get(x.mes);
    if (l.length < TENTATIVAS && !l.some(o => o.m.url === x.m.url)) l.push(Object.assign({}, c, x));
  }
  return opcoes;
}

// pesquisa e checagem da pauta do dia, com a busca indo do começo do mês até hoje (assim aparece o que mudou depois)
async function checarCaso(d, o, ano) {
  const mm = String(o.mes).padStart(2, '0'), data = Date.parse(o.m.data || '') || Date.parse(ano + '-' + mm + '-15T12:00:00Z');
  const p = { titulo_curto: o.titulo_curto || o.m.titulo, busca: o.busca, nota: o.nota, tema_manual: '', dias_busca: { de: janelaDoMes(ano, o.mes).de },
    noticia: { titulo: o.m.titulo, link: o.m.url, veiculo: d.nomeVeiculo(o.m.dominio), data, chave: d.chave(o.m.titulo), assunto: o.titulo_curto } };
  // a matéria que deu a manchete entra na checagem junto com as que a busca achar
  const achadas = await d.pesquisarPauta(p);
  let materias = d.prepararTexto([o.m].concat(achadas.filter(m => m.url !== o.m.url)).slice(0, 7));
  let c = await d.checar(p, materias);
  ({ c, materias } = await d.reforcarChecagem(p, c, materias));
  if (c.veredito !== 'PASSA') return { motivo: c.motivo };
  const { dias_busca, busca, ...pauta } = p;
  return { caso: { id: 'R' + ano + '-' + mm, criado: new Date(data).toISOString(), pesquisado: true, pauta, checagem: c,
    materias: materias.map(m => ({ n: m.n, dominio: m.dominio, titulo: m.titulo, url: m.url, data: m.data || '', oficial: !!m.oficial })) } };
}

// devolve { casos (em ordem de mês), faltam: [{ mes, motivo }] }
async function casosDoAno(d, pautas, ano, agora = Date.now()) {
  const casos = [], faltam = [], buscar = [];
  const repetido = t => casos.some(c => d.mesmoAssunto(t, nome(c)));
  for (const mes of mesesDoAno(ano, agora)) {
    const p = doAcervo(pautas, ano, mes).find(x => !repetido(nome(x)));
    if (p) casos.push(soConfirmado(p, mes, MESES[mes - 1])); else buscar.push(mes);
  }
  const porMes = new Map();
  for (const mes of buscar) { porMes.set(mes, await manchetesDoMes(d, ano, mes)); log('retrospectiva: ' + MESES[mes - 1] + ', ' + porMes.get(mes).length + ' manchete(s)'); }
  const opcoes = await escolher(d, porMes, casos.map(c => c.pauta.titulo_curto));
  for (const mes of buscar) {
    let motivo = porMes.get(mes).length ? 'a IA não escolheu nenhum caso' : 'a busca não achou manchetes';
    let achou = false;
    for (const o of opcoes.get(mes) || []) {
      if (repetido(o.titulo_curto + ' ' + o.m.titulo)) { motivo = 'só casos repetidos'; continue; }
      try {
        const r = await checarCaso(d, o, ano);
        if (r.caso) { casos.push(soConfirmado(r.caso, mes, 'hoje')); achou = true; break; }
        motivo = r.motivo || 'não passou na checagem';
      } catch (e) { motivo = 'erro técnico: ' + e.message; }
      log('  ' + MESES[mes - 1] + ': "' + o.titulo_curto + '" fora — ' + motivo);
    }
    if (!achou) faltam.push({ mes, motivo: String(motivo).slice(0, 160) });
  }
  return { casos: casos.sort((a, b) => a.mes - b.mes), faltam };
}
module.exports = { MESES, MINIMO, anoDoPedido, mesesDoAno, janelaDoMes, doAcervo, casosDoAno };
