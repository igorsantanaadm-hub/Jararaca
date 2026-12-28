// 🐍 Busca de foto de fundo — v3.3 (Pixabay) · v12.6 (agências públicas, Wikimedia, Openverse, Pixabay, com conferência da IA)
// A pauta vira termo de busca em inglês (tabela abaixo), a API devolve a foto,
// e ela entra na arte como fundo em preto e branco escurecido, com crédito no rodapé.
// Sem chave de API, tudo segue funcionando — só sai sem foto.
//
// v3.3: cada tema tem termos em ordem de preferência e a foto passa por um filtro.
// Dinheiro virou MOEDA e cédula brasileira: "dollar bill" tem rosto de presidente
// americano e fala de outro país — num post sobre real, está errado.

// tema → termos de busca, do melhor para o aceitável (sempre COISAS e lugares;
// rosto de autoridade nunca entra automático)
const TERMOS = [
  { chaves: 'dinheiro bilhões bilhão milhões milhão reais gasto gastos verba custo salário salario subsídio subsidio auxílio auxilio reembolso benesse folha',
    busca: ['stack of coins dark table', 'brazilian real banknotes money', 'coins money finance'] },
  { chaves: 'imposto impostos tributo tributário tributario tributação alíquota aliquota taxa taxação boleto fatura receita fiscal arrecadação',
    busca: ['tax documents calculator desk dark', 'paperwork bills calculator'] },
  { chaves: 'tribunal justiça justica juiz juíza juízes desembargador desembargadores magistrado toga stf stj gavel',
    busca: ['courthouse columns justice dark', 'court building columns'] },
  { chaves: 'congresso senado câmara camara deputado deputados senador senadores plenário plenario votação votacao projeto lei plp pec',
    busca: ['parliament chamber empty seats', 'congress building architecture'] },
  { chaves: 'decreto portaria assinatura caneta canetada sanção sancao medida provisória',
    busca: ['pen signing official document', 'fountain pen document desk'] },
  { chaves: 'luxo vip mordomia penduricalho privilégio privilegio regalia jato jatinho mansão mansao',
    busca: ['luxury watch suit detail dark', 'private jet interior empty'] },
  { chaves: 'fila hospital posto sus paciente povo trabalhador obra operário operario',
    busca: ['hospital corridor empty', 'waiting room chairs empty'] },
  { chaves: 'propriedade imóvel imovel prédio predio desapropriação desapropriacao chave escritura aluguel terreno',
    busca: ['house keys door lock', 'building facade architecture dark'] },
  { chaves: 'banco bancos bancário juros empréstimo emprestimo financiamento selic crédito credito',
    busca: ['bank building columns facade', 'credit card terminal dark'] },
  { chaves: 'eleição eleicao eleições urna voto votar candidato campanha tse',
    busca: ['ballot box voting', 'empty voting booth'] },
  { chaves: 'mercado comércio comercio empresa empresário empreendedor negócio negocio loja indústria industria produção producao',
    busca: ['street market stall brazil', 'small shop counter'] },
  { chaves: 'cofre orçamento orcamento poupança poupanca contas déficit deficit dívida divida rombo',
    busca: ['metal safe vault dark', 'empty wallet dark'] }
];

// tags que reprovam a foto: dinheiro e símbolo de outro país (o post é sobre o Brasil)
// e retrato posado de gente (rosto desconhecido no fundo confunde quem lê)
const VETO = ['dollar', 'usd', 'euro', 'cent', 'yen', 'sterling', 'america', 'usa',
  'united states', 'washington', 'trump', 'biden', 'portrait', 'selfie', 'model',
  // comida: "stack" trouxe pilha de panquecas num post de orçamento (J261120-2, J261121-2)
  'food', 'pancake', 'pancakes', 'breakfast', 'cake', 'dessert', 'honey', 'syrup', 'fruit', 'berries', 'meal', 'cookie', 'cookies', 'sweet'];
// palavras da busca que não dizem o assunto: a foto precisa ter nas tags ao menos uma das OUTRAS
const GENERICAS = new Set('of a the and dark table desk empty detail stack interior architecture building facade'.split(' '));

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// a foto serve? (puro, testável) — tags/descrição da API contra a lista de veto
function fotoServe(tags, termo) {
  const t = norm(tags);
  const palavras = new Set(t.split(/[^a-z]+/).filter(Boolean));
  if (VETO.some(v => (v.includes(' ') ? t.includes(v) : palavras.has(v)))) return false;
  // a foto tem de ser do assunto da busca: "coins" casa com "coin", "banknotes" com "banknote"
  const nucleo = norm(termo).split(/[^a-z]+/).filter(w => w && !GENERICAS.has(w));
  if (!nucleo.length) return true;
  const raiz = w => w.replace(/(es|s)$/, '');
  return nucleo.some(n => [...palavras].some(p => raiz(p) === raiz(n) || p.startsWith(raiz(n)) || raiz(n).startsWith(raiz(p)) && p.length >= 4));
}

// crédito curto: nome de autor só quando é nome mesmo (o Pixabay às vezes devolve
// número de usuário, que quebrava o rodapé em duas linhas)
function creditoDe(banco, autor) {
  const nome = String(autor || '').trim();
  const serve = nome && nome.length <= 22 && /[a-zA-Z]/.test(nome) && !/^\d+$/.test(nome);
  // espaço fixo (NBSP): o crédito não pode partir no meio quando o rodapé quebra de linha
  return ('Foto: ' + banco + (serve ? '/' + nome : '')).replace(/ /g, ' ');
}

// escolhe os termos de busca pela pauta (puro, testável): conta quantas palavras-chave aparecem
function escolherTermoFoto(pauta) {
  const k = pauta.conteudo || {};
  const texto = norm([(pauta.pauta || {}).tema_manual, (pauta.pauta || {}).titulo_curto, k.manchete, k.gancho, k.subtitulo, k.nota_visual].join(' '));
  const palavras = new Set(texto.split(/[^a-z0-9$]+/));
  let melhor = null, melhorPts = 0;
  for (const t of TERMOS) {
    const pts = norm(t.chaves).split(' ').filter(c => palavras.has(c)).length;
    if (pts > melhorPts) { melhorPts = pts; melhor = t.busca; }
  }
  return melhorPts >= 1 ? melhor : null;
}

// ------------------------------------------------------------------ v12.6: vários bancos grátis, licença e crédito (07/12/2026)
// Adaptado do giro60 (robo/fotos.js). Ordem dos bancos no config.yml (fotos_bancos):
//   agencias  = a foto da PRÓPRIA MATÉRIA quando uma fonte da pauta é Agência Brasil (CC BY), Agência Senado ("reprodução
//               autorizada mediante citação") ou Agência Câmara ("desde que contenha a assinatura"). Só foto com crédito
//               da própria agência; Reuters, AFP, AP, Getty, EFE, "Divulgação", "Reprodução" etc. NÃO podem ser reproduzidas.
//   wikimedia = Wikimedia Commons (sem chave), só as licenças de fotos_licencas, crédito com autor e licença
//   oficiais  = v13.1: Openverse só no Flickr e só das contas oficiais (fotos_oficiais: Agência Senado, Câmara, STF, Planalto,
//               Agência Brasil…). A API do Flickr exige conta paga desde 2026; o Openverse traz as fotos de licença livre delas.
//   openverse = Openverse (sem chave), mesmo filtro de licença
//   pixabay   = Pixabay (chave PIXABAY_API_KEY), licença própria (crédito não obrigatório; o robô põe mesmo assim)
// Regra do Jararaca (canal crítico): LUGARES e INSTITUIÇÕES (fachada do STF, plenário, Esplanada, Planalto, estatais)
// primeiro. Retrato de pessoa identificável só como diz fotos_pessoas (padrão: só quando a pauta é sobre ela e o tom não é
// "Mais ácido"). Barra pelos metadados (título, tags) e, depois, pela conferência da IA, que compara a foto com a pauta.
// Nunca derruba a arte: sem banco, sem foto que sirva ou com a IA fora do ar, segue (sem foto ou sem conferir).
const UA = { 'user-agent': 'robo-noticias/1.0 (+https://github.com)' };
const log = (...a) => console.log(new Date().toISOString(), ...a);
const configFoto = () => { try { return require('js-yaml').load(require('fs').readFileSync(require('path').join(__dirname, '..', 'config.yml'), 'utf8')) || {}; } catch (e) { return {}; } };
const BANCOS_PADRAO = ['agencias', 'oficiais', 'wikimedia', 'openverse', 'pixabay'];
const OFICIAIS_PADRAO = ['Agência Senado', 'Senado Federal', 'Câmara dos Deputados', 'Agência Câmara', 'STF', 'Supremo Tribunal Federal', 'Palácio do Planalto', 'Agência Brasil', 'Ministério'];
const LICENCAS_PADRAO = ['cc0', 'pdm', 'by', 'by-sa'];

// ---- lugares e instituições: a pauta fala de X → busca a foto do prédio/plenário de X (em português, para os bancos livres)
const LUGARES = [
  { chaves: 'stf supremo ministro ministra moraes dino mendonca fux barroso fachin zanin toffoli nunes', busca: ['Supremo Tribunal Federal fachada', 'plenário Supremo Tribunal Federal'] },
  { chaves: 'stj', busca: ['Superior Tribunal de Justiça Brasília'] },
  { chaves: 'tse eleitoral urna urnas', busca: ['Tribunal Superior Eleitoral Brasília', 'urna eletrônica'] },
  { chaves: 'senado senador senadores senadora', busca: ['plenário do Senado Federal', 'Senado Federal Brasília'] },
  { chaves: 'camara deputado deputados deputada', busca: ['plenário da Câmara dos Deputados', 'Câmara dos Deputados Brasília'] },
  { chaves: 'congresso pec plp parlamentar parlamentares bancada emenda emendas', busca: ['Congresso Nacional Brasília', 'plenário do Senado Federal'] },
  { chaves: 'planalto presidente presidencia lula governo decreto sancao sanciona veto vetou canetada', busca: ['Palácio do Planalto', 'Esplanada dos Ministérios'] },
  { chaves: 'ministerio ministerios esplanada ministro', busca: ['Esplanada dos Ministérios'] },
  { chaves: 'fazenda haddad', busca: ['Ministério da Fazenda Brasília', 'Esplanada dos Ministérios'] },
  { chaves: 'receita imposto impostos tributo tributaria tributacao', busca: ['Receita Federal do Brasil prédio', 'Ministério da Fazenda Brasília'] },
  { chaves: 'petrobras', busca: ['Petrobras sede Rio de Janeiro', 'Petrobras'] },
  { chaves: 'correios', busca: ['Correios Brasil agência', 'Correios'] },
  { chaves: 'bndes', busca: ['BNDES sede Rio de Janeiro'] },
  { chaves: 'caixa', busca: ['Caixa Econômica Federal agência'] },
  { chaves: 'bc copom selic juros', busca: ['Banco Central do Brasil sede'] },
  { chaves: 'itamaraty', busca: ['Palácio Itamaraty'] },
  { chaves: 'anvisa', busca: ['Anvisa sede Brasília'] },
  { chaves: 'anatel', busca: ['Anatel sede Brasília'] },
  { chaves: 'tcu', busca: ['Tribunal de Contas da União'] },
];
const norm2 = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const textoDaPauta = p => { const k = (p && p.conteudo) || {}; const q = (p && p.pauta) || {};
  return [q.titulo_curto, q.tema_manual, k.manchete, k.gancho, k.subtitulo, k.nota_visual].filter(Boolean).join(' '); };
// buscas de lugar/instituição da pauta, das que mais casam para as que menos (puro, testável). "banco central" vira "bc".
function lugaresDaPauta(pauta) {
  const t = norm2(textoDaPauta(pauta)).replace(/banco central/g, 'bc');
  const palavras = new Set(t.split(/[^a-z0-9]+/).filter(Boolean));
  const pontos = LUGARES.map(l => ({ l, n: l.chaves.split(' ').filter(c => palavras.has(c)).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
  return [...new Set(pontos.flatMap(x => x.l.busca))];
}

// ---- licenças (puro, testável): classe de cada licença; NC (não comercial) e ND (sem modificação) nunca
function classeLicenca(lic) {
  const l = norm2(lic).trim().replace(/[\s_]+/g, '-');
  if (!l || /(^|-)(nc|nd)(-|$)|noncommercial|noderiv/.test(l)) return null;
  if (/^cc0/.test(l)) return 'cc0';
  if (/^(pdm|pd|public-?domain|dominio-publico)(-[\d.]+)?$/.test(l)) return 'pdm';
  const m = l.match(/^(?:cc-)?(by(?:-sa)?)(-[\d.]+)?(-[a-z]{2,3})?$/);
  return m ? m[1] : null;
}
const licencasPermitidas = cfg => { const l = ((cfg || {}).fotos_licencas || LICENCAS_PADRAO).map(x => norm2(x).trim()); return l.length ? l : LICENCAS_PADRAO; };
const licencaLivre = (lic, permitidas = LICENCAS_PADRAO) => { const c = classeLicenca(lic); return !!c && permitidas.includes(c); };
function nomeLicenca(lic, versao) {
  const c = classeLicenca(lic);
  if (c === 'cc0') return 'CC0';
  if (c === 'pdm') return 'domínio público';
  const m = norm2(lic).replace(/[\s_]+/g, '-').match(/^(?:cc-)?by(?:-sa)?-?([\d.]+)?/);
  return c ? 'CC ' + c.toUpperCase() + ((versao || (m && m[1])) ? ' ' + (versao || m[1]) : '') : String(lic || '');
}
const semHtml = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
// crédito com licença para o rodapé (inteiriço, com espaço fixo): "Foto: Autor · CC BY 2.0 · Wikimedia". Autor longo é cortado.
function creditoLicenca(banco, autor, licenca) {
  let a = semHtml(autor).replace(/\s+from\s+.*$/i, '');
  if (a.length > 28) a = a.slice(0, 26).replace(/\s+\S*$/, '').replace(/[\s\-–—,;:(]+$/, '') + '…';
  return ('Foto: ' + [a, licenca, banco].filter(Boolean).join(' · ')).replace(/ /g, '\u00a0');
}

// ---- agências públicas: a foto da própria matéria (igual ao giro60)
const AGENCIAS = [
  { dominio: 'agenciabrasil.ebc.com.br', nome: 'Agência Brasil', exige: /ag[êe]ncia\s+brasil/i },
  { dominio: 'senado.leg.br', nome: 'Agência Senado', exige: /senado/i },
  { dominio: 'camara.leg.br', nome: 'Agência Câmara', exige: /c[âa]mara/i },
];
const CREDITO_PROIBIDO = /reuters|\bafp\b|\bap\b|associated press|getty|\befe\b|\bepa\b|proibid|divulga|reprodu[çc][ãa]o|arquivo pessoal|redes sociais/i;
const agenciaDe = url => { const h = norm2(String(url || '').replace(/^https?:\/\//, '').split('/')[0]); return AGENCIAS.find(a => h === a.dominio || h.endsWith('.' + a.dominio)) || null; };
// acha a foto principal e o crédito numa página de matéria (puro, testável): { url, credito, legenda } ou null
function fotoDaMateria(html, agencia) {
  const h = String(html || '');
  let url = '';
  const fig = h.match(/<figure[^>]*materia__midia[^>]*>\s*<img[^>]*src="([^"]+)"/i);   // Câmara: o og:image é o padrão do site
  if (fig) url = fig[1].replace(/-\d+x\d+(\.\w+)$/, '$1');
  if (!url) {
    const og = h.match(/<meta[^>]*property="og:image"[^>]*content="([^"]+)"/i) || h.match(/<meta[^>]*content="([^"]+)"[^>]*property="og:image"/i);
    if (og) url = og[1].replace(/&amp;/g, '&');
  }
  if (!url || /imagem-padrao|logo|default-share|sem-imagem/i.test(url)) return null;
  const achado = h.match(/\bcredito="([^"]{3,120})"/i) || h.match(/class="[^"]*(?:credito-foto|creditos-imagem)[^"]*"[^>]*>\s*([^<]{3,120})</i) ||
    h.match(/Foto:\s*([^<"\n]{3,120})/i);
  let credito = achado ? semHtml(achado[1]).replace(/^©\s*/, '').replace(/^Foto:\s*/i, '').trim() : '';
  if (!credito || !agencia.exige.test(credito) || CREDITO_PROIBIDO.test(credito)) return null;
  if (!norm2(credito).includes(norm2(agencia.nome))) credito += ' (' + agencia.nome + ')';   // a assinatura que a agência pede
  const alt = (h.match(/<meta[^>]*property="og:image:alt"[^>]*content="([^"]+)"/i) || [])[1] || '';
  // crédito curto fica inteiriço (espaço fixo); o longo ("Fulano / Câmara dos Deputados (Agência Câmara)") pode quebrar a linha
  const texto = 'Foto: ' + credito;
  return { url, credito: texto.length <= 40 ? texto.replace(/ /g, '\u00a0') : texto, legenda: semHtml(alt) };
}
// links das fontes da pauta (matérias lidas na pesquisa + a notícia de origem)
const fontesDaPauta = p => [...new Set(((p && p.materias) || []).map(m => m && m.url).concat([(((p || {}).pauta || {}).noticia || {}).link])
  .flatMap(x => String(x || '').split(/\s+/)).filter(u => /^https?:\/\//.test(u)))];

// ---- pessoas na foto
// palavras de metadado que indicam pessoa em destaque (título do arquivo, tags)
const PESSOA = /\b(portrait|retrato|selfie|headshot|face|man|woman|politician|senador|senadora|deputado|deputada|ministro|ministra|governador|governadora|prefeito|prefeita|discursa|discurso|entrevista|coletiva|posse de|durante|speaking|speech|smiling)\b/;
// palavras de lugar que não contam como nome de gente
const NAO_NOME = new Set(norm2('Supremo Tribunal Federal Senado Câmara Camara Deputados Congresso Nacional Brasil Brasília Brasilia Palácio Palacio Planalto Esplanada Ministérios Ministerio Ministério Fazenda Plenário Plenario Sessão Sessao Agência Agencia Governo Federal Banco Central Receita Petrobras Correios Caixa Fachada Sede Prédio Predio Votação Votacao Reunião Reuniao Comissão Comissao Senador Senadora Deputado Deputada Ministro Ministra Presidente Governador Governadora Prefeito Prefeita Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro').split(' '));
const nomesDe = s => new Set((semHtml(s).match(/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]{3,}\b/g) || []).map(norm2).filter(w => !NAO_NOME.has(w)));
const tomAcido = p => ((p && p.historico) || []).some(h => /reescrito \(acido/.test(String(h.acao || '')));
// regra de pessoas para ESTA pauta: 'nunca' | 'so_quando_sobre_ela' | 'livre' (config fotos_pessoas)
function regraPessoas(pauta, cfg) {
  const r = String((cfg || {}).fotos_pessoas || 'so_quando_sobre_ela');
  if (r === 'livre') return 'livre';
  if (r === 'nunca' || tomAcido(pauta)) return 'nunca';
  return 'so_quando_sobre_ela';
}
// o metadado deixa usar esta foto? (puro, testável). Com pessoa: só se a regra permitir e o nome estiver na pauta.
function pessoaPermitida(meta, pauta, regra) {
  if (regra === 'livre' || !PESSOA.test(norm2(meta))) return true;
  if (regra === 'nunca') return false;
  const daPauta = nomesDe(textoDaPauta(pauta));
  return [...nomesDe(meta)].some(n => daPauta.has(n));
}

// ---- bancos: cada um devolve candidatos { id, banco, url, credito, licenca, meta }
async function getJson(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const paginasLidas = new Map();
async function bancoAgencias(_t, pauta) {
  const lista = [];
  for (const link of fontesDaPauta(pauta)) {
    const ag = agenciaDe(link);
    if (!ag) continue;
    if (!paginasLidas.has(link)) {
      const r = await fetch(link, { headers: UA, signal: AbortSignal.timeout(30000) }).catch(() => null);
      paginasLidas.set(link, r && r.ok ? fotoDaMateria(await r.text(), ag) : null);
      if (!paginasLidas.get(link)) log('foto: matéria de ' + ag.nome + ' sem foto própria que possa ser reproduzida: ' + link);
    }
    const f = paginasLidas.get(link);
    if (f) lista.push({ id: 'agencia:' + f.url, banco: 'agencias', url: f.url, credito: f.credito, licenca: ag.nome, meta: f.legenda, materia: true });
  }
  return lista;
}
async function bancoWikimedia(termo, _p, cfg) {
  const j = await getJson('https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search'
    + '&gsrsearch=' + encodeURIComponent('filetype:bitmap ' + termo) + '&gsrnamespace=6&gsrlimit=15&prop=imageinfo'
    + '&iiprop=url|extmetadata|mime|size&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|License|Artist|Restrictions|ImageDescription');
  const lic = licencasPermitidas(cfg);
  return (((j.query || {}).pages) || []).sort((a, b) => (a.index || 0) - (b.index || 0)).flatMap(p => {
    const i = (p.imageinfo || [])[0], m = (i && i.extmetadata) || {};
    if (!i || !/image\/(jpeg|png|webp)/.test(i.mime || '') || Math.max(i.width || 0, i.height || 0) < 1000) return [];
    const l = (m.License && m.License.value) || (m.LicenseShortName && m.LicenseShortName.value) || '';
    if (!licencaLivre(l, lic) || semHtml(m.Restrictions && m.Restrictions.value)) return [];   // marca, insígnia… = fora
    const titulo = String(p.title || '').replace(/^File:/i, '').replace(/\.\w+$/, '');
    return [{ id: 'wikimedia:' + p.title, banco: 'wikimedia', url: i.thumburl || i.url, licenca: nomeLicenca(l), livre: classeLicenca(l),
      credito: creditoLicenca('Wikimedia', m.Artist && m.Artist.value, nomeLicenca(l)), meta: titulo + ' ' + semHtml(m.ImageDescription && m.ImageDescription.value).slice(0, 200) }];
  });
}
async function bancoOpenverse(termo, _p, cfg) {
  const lic = licencasPermitidas(cfg);
  const j = await getJson('https://api.openverse.org/v1/images/?q=' + encodeURIComponent(termo) + '&license=' + lic.join(',') + '&mature=false&page_size=15');
  return (j.results || []).filter(x => x.url && licencaLivre(x.license, lic) && (!x.width || Math.max(x.width, x.height || 0) >= 900))
    .map(x => ({ id: 'openverse:' + x.id, banco: 'openverse', url: x.url, licenca: nomeLicenca(x.license, x.license_version), livre: classeLicenca(x.license),
      credito: creditoLicenca('Openverse', x.creator || x.source, nomeLicenca(x.license, x.license_version)),
      meta: (x.title || '') + ' ' + (x.tags || []).map(t => t.name).join(' ') }));
}
// v13.1: autor é conta oficial? Compara sem acento e sem caixa (puro, testável)
const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ehOficial = (autor, lista) => { const a = semAcento(autor); return !!a && (lista || OFICIAIS_PADRAO).some(o => a.includes(semAcento(o))); };
async function bancoOficiais(termo, _p, cfg) {
  const lic = licencasPermitidas(cfg);
  const lista = Array.isArray((cfg || {}).fotos_oficiais) && cfg.fotos_oficiais.length ? cfg.fotos_oficiais : OFICIAIS_PADRAO;
  const j = await getJson('https://api.openverse.org/v1/images/?q=' + encodeURIComponent(termo) + '&source=flickr&license=' + lic.join(',') + '&mature=false&page_size=20');
  return (j.results || []).filter(x => x.url && ehOficial(x.creator, lista) && licencaLivre(x.license, lic) && (!x.width || Math.max(x.width, x.height || 0) >= 900))
    .map(x => ({ id: 'oficiais:' + x.id, banco: 'oficiais', url: x.url, licenca: nomeLicenca(x.license, x.license_version), livre: classeLicenca(x.license),
      credito: creditoLicenca('Flickr', x.creator, nomeLicenca(x.license, x.license_version)),
      meta: (x.title || '') + ' ' + (x.tags || []).map(t => t.name).join(' ') }));
}
// sem filtro de orientação (com "vertical" quase nada voltava; a arte recorta)
async function bancoPixabay(termo) {
  require('./cotas').contar('pixabay', 1, require('./cotas').apelido('pixabay', process.env.PIXABAY_API_KEY));   // vigia de riscos (10/12)
  const j = await getJson('https://pixabay.com/api/?key=' + process.env.PIXABAY_API_KEY + '&q=' + encodeURIComponent(termo) + '&image_type=photo&safesearch=true&per_page=20');
  return (j.hits || []).filter(h => fotoServe(h.tags, termo)).map(h => ({ id: 'pixabay:' + h.id, banco: 'pixabay', url: h.largeImageURL || h.webformatURL,
    licenca: 'Pixabay', credito: creditoDe('Pixabay', h.user), meta: h.tags || '', pagina: h.pageURL || '' }));
}
const BANCOS = { agencias: bancoAgencias, oficiais: bancoOficiais, wikimedia: bancoWikimedia, openverse: bancoOpenverse, pixabay: bancoPixabay };
const bancoDisponivel = nome => !!BANCOS[nome] && (nome !== 'pixabay' || !!process.env.PIXABAY_API_KEY);
const ordemBancos = cfg => { const o = ((cfg || {}).fotos_bancos || BANCOS_PADRAO).map(x => String(x).toLowerCase().trim()).filter(x => BANCOS[x]); return o.length ? o : BANCOS_PADRAO; };

// buscas de cada banco: agências não buscam (usam as fontes); livres buscam lugares/instituições (português)
// e, sem lugar, o 1º termo do tema; Pixabay busca os termos do tema em inglês, como antes (puro, testável)
function buscasDoBanco(banco, pauta) {
  if (banco === 'agencias') return [''];
  const lugares = lugaresDaPauta(pauta).slice(0, 2), temas = escolherTermoFoto(pauta) || [];
  if (banco === 'pixabay') return temas;
  return lugares.length ? lugares : temas.slice(0, 1);
}

// ---- conferência da foto pela IA (Gemini que enxerga; mesma chave e modelo do revisor)
// Tipo da imagem pelos primeiros bytes (as fotos da Agência Brasil podem vir em WebP). Puro, testável.
function mimeDaImagem(buf) {
  const b = Buffer.from(buf || []);
  if (b.length > 11 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (b.length > 3 && b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return 'image/png';
  if (b.length > 2 && b.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  return 'image/jpeg';
}
const REGRA_TEXTO = { nunca: 'NENHUMA pessoa identificável em destaque (rosto nítido em primeiro plano reprova).',
  so_quando_sobre_ela: 'retrato de pessoa identificável SÓ se for a própria pessoa de quem a pauta trata; qualquer outra pessoa em destaque reprova.',
  livre: 'pessoas podem aparecer, desde que ligadas à pauta.' };
// pedido da conferência (puro, testável)
function pedidoConferencia(pauta, cand, regra) {
  const k = (pauta && pauta.conteudo) || {}, q = (pauta && pauta.pauta) || {};
  const fato = (((pauta || {}).checagem || {}).afirmacoes || []).find(a => a.status === 'CONFIRMADO');
  return ['PAUTA: ' + [q.titulo_curto, k.manchete || k.gancho].filter(Boolean).join(' — '),
    fato ? 'FATO PRINCIPAL: ' + String(fato.texto || '').slice(0, 300) : '',
    'ORIGEM DA FOTO: ' + (cand.materia ? 'foto da própria matéria (agência pública)' : 'banco de imagens ' + cand.banco),
    cand.meta ? 'METADADOS: ' + String(cand.meta).slice(0, 300) : '',
    'PESSOAS: ' + REGRA_TEXTO[regra]].filter(Boolean).join('\n');
}
const SCHEMA_CONFERE = { type: 'OBJECT', properties: { aprovada: { type: 'BOOLEAN' }, problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['aprovada', 'problemas'] };
// só aprova se a IA disse "aprovada" com todas as letras (puro, testável)
function lerVeredito(resp) {
  const problemas = (Array.isArray(resp && resp.problemas) ? resp.problemas : []).map(x => String(x).trim()).filter(Boolean);
  const aprovada = !!resp && resp.aprovada === true;
  return { aprovada, problemas: aprovada ? [] : (problemas.length ? problemas : ['foto reprovada pela conferência']) };
}
// 1 tentativa só (a cota grátis é curta e a arte não pode esperar minutos por foto); erro → a foto não entra (28/12/2026)
async function conferirComGemini(buf, pauta, cand, regra, cfg) {
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) throw new Error('sem GEMINI_API_KEY');
  const modelo = cfg.modelo_visao || cfg.modelo || 'gemini-2.5-flash';
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': chave }, signal: AbortSignal.timeout(60000),
    body: JSON.stringify({ systemInstruction: { parts: [{ text: require('./prompts').SYS_CONFERE_FOTO }] },
      contents: [{ role: 'user', parts: [{ text: pedidoConferencia(pauta, cand, regra) }, { inline_data: { mime_type: mimeDaImagem(buf), data: buf.toString('base64') } }] }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: SCHEMA_CONFERE } }) });
  if (r.status === 429 && require('./cotas').ehCotaDiariaGoogle(await r.clone().text())) require('./cotas').esgotou('gemini', require('./cotas').apelido('gemini', chave));
  if (!r.ok) throw new Error('Gemini ' + r.status);
  require('./cotas').contar('gemini', 1, require('./cotas').apelido('gemini', chave));   // vigia de riscos (10/12)
  const j = await r.json();
  const txt = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('');
  return lerVeredito(JSON.parse(txt || '{}'));
}

async function baixarBuf(url, maxMB = 15) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('download HTTP ' + r.status);
  const b = Buffer.from(await r.arrayBuffer());
  if (!b.length || b.length > maxMB * 1048576) throw new Error('arquivo vazio ou grande demais');
  return b;
}

// Procura a foto da pauta nos bancos, na ordem do config, e confere cada candidata. Devolve
// { dataUri, credito, url, banco, licenca, livre, conferida } ou null. opcoes (testes): bancos, baixar, conferir, cfg.
const POR_BUSCA = 3;
async function buscarFotoDaPauta(pauta, opcoes = {}) {
  const cfg = opcoes.cfg || configFoto();
  const bancos = opcoes.bancos || BANCOS;
  const baixar = opcoes.baixar || baixarBuf;
  // SEM CONFERÊNCIA, SEM FOTO (28/12/2026): sem chave, com a IA fora do ar ou no teto de conferências, a arte sai sem foto.
  // Só fotos_conferir: false no config.yml (decisão do dono) deixa entrar foto que ninguém olhou.
  const exigir = cfg.fotos_conferir !== false;
  const usarIA = exigir && (opcoes.conferir || process.env.GEMINI_API_KEY);
  const conferir = opcoes.conferir || ((buf, cand, regra) => conferirComGemini(buf, pauta, cand, regra, cfg));
  const teto = Number(cfg.fotos_conferencias_max) || 4;
  const regra = regraPessoas(pauta, cfg);
  const evitar = opcoes.evitar || new Set();
  let feitas = 0, iaFora = !usarIA;
  if (exigir && iaFora) { log('foto: sem chave da IA para conferir — a arte sai sem foto'); return null; }
  for (const banco of ordemBancos(cfg)) {
    if (!opcoes.bancos && !bancoDisponivel(banco)) continue;
    for (const termo of buscasDoBanco(banco, pauta)) {
      let lista;
      try { lista = await bancos[banco](termo, pauta, cfg); } catch (e) { log('foto: ' + banco + ' "' + termo + '" falhou (' + e.message + ')'); continue; }
      for (const cand of lista.filter(x => !evitar.has(x.id)).slice(0, POR_BUSCA)) {
        evitar.add(cand.id);
        if (VETO.some(v => new Set(norm2(cand.meta).split(/[^a-z]+/)).has(v)) && !cand.materia) continue;
        if (!pessoaPermitida(cand.meta || '', pauta, regra)) { log('foto: ' + cand.id.slice(0, 70) + ' tem pessoa (' + regra + ') — fora'); continue; }
        // a foto da matéria quase sempre é de gente: sem a IA para olhar, só entra se a regra deixa pessoas
        if (cand.materia && iaFora && regra !== 'livre') continue;
        if (exigir && feitas >= teto) { log('foto: teto de conferências atingido — a arte sai sem foto'); return null; }
        let buf;
        try { buf = await baixar(cand.url); } catch (e) { log('foto: download falhou (' + e.message + ')'); continue; }
        let conferida = false;
        if (!iaFora && feitas < teto) {
          feitas++;
          try {
            const v = await conferir(buf, cand, regra);
            if (!v.aprovada) { log('foto reprovada na conferência (' + cand.id.slice(0, 60) + '): ' + v.problemas.join('; ').slice(0, 160)); continue; }
            conferida = true;
          } catch (e) { log('foto: conferência indisponível (' + String(e.message).slice(0, 100) + ') — a arte sai sem foto'); return null; }
        }
        log('foto: ' + banco + ' — ' + cand.id.slice(0, 80) + (conferida ? ' (conferida)' : ' (sem conferência)'));
        return { dataUri: 'data:' + mimeDaImagem(buf) + ';base64,' + buf.toString('base64'), credito: cand.credito, url: cand.pagina || cand.url,
          banco, licenca: cand.licenca || '', livre: cand.livre || (cand.materia ? 'agencia' : ''), conferida };
      }
    }
  }
  log('foto: nenhuma foto aprovada — a arte sai sem foto');
  return null;
}

// crédito também na legenda quando a licença pede atribuição (agência, CC BY, CC BY-SA), se couber (puro, testável)
function legendaComCredito(legenda, foto, limite = 2200) {
  const precisa = foto && foto.credito && (foto.livre === 'agencia' || foto.livre === 'by' || foto.livre === 'by-sa');
  if (!precisa) return legenda;
  const nova = String(legenda || '') + '\n\n📷 ' + String(foto.credito).replace(/\u00a0/g, ' ');
  return [...nova].length <= limite ? nova : legenda;
}

module.exports = { escolherTermoFoto, buscarFotoDaPauta, fotoServe, creditoDe, creditoLicenca, TERMOS, VETO, LUGARES, lugaresDaPauta,
  classeLicenca, licencaLivre, nomeLicenca, fotoDaMateria, agenciaDe, fontesDaPauta, pessoaPermitida, regraPessoas, buscasDoBanco,
  pedidoConferencia, lerVeredito, mimeDaImagem, legendaComCredito, ordemBancos, BANCOS, ehOficial };
