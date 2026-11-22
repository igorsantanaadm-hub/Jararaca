// 🐍 Busca de foto de fundo (Pexels / Pixabay) — v3.3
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

// busca a foto (Pexels ou Pixabay, conforme a chave disponível) e devolve
// { dataUri, credito, url } ou null (nunca derruba a geração da arte)
async function buscarFoto(termos) {
  const lista = Array.isArray(termos) ? termos : (termos ? [termos] : []);
  if (!lista.length) return null;
  const banco = process.env.PEXELS_API_KEY ? pexels : (process.env.PIXABAY_API_KEY ? pixabay : null);
  if (!banco) return null;
  for (const termo of lista) {
    try {
      const foto = await banco(termo);
      if (foto) return foto;
      console.log(new Date().toISOString(), 'nenhuma foto aprovada para "' + termo + '" — tentando o próximo termo');
    } catch (e) {
      console.log(new Date().toISOString(), 'busca de foto falhou (segue sem foto):', e.message);
      return null;
    }
  }
  return null;   // todos os termos reprovados: melhor sem foto do que com foto errada
}

async function baixar(url) {
  const img = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!img.ok) throw new Error('download HTTP ' + img.status);
  return 'data:image/jpeg;base64,' + Buffer.from(await img.arrayBuffer()).toString('base64');
}

async function pexels(termo) {
  const r = await fetch('https://api.pexels.com/v1/search?query=' + encodeURIComponent(termo) + '&orientation=portrait&size=large&per_page=20', {
    headers: { Authorization: process.env.PEXELS_API_KEY }, signal: AbortSignal.timeout(30000)
  });
  if (!r.ok) throw new Error('Pexels HTTP ' + r.status);
  const foto = ((await r.json()).photos || []).find(f => fotoServe([f.alt, f.photographer].join(' '), termo));
  if (!foto) return null;
  return { dataUri: await baixar(foto.src.large2x || foto.src.large),
    credito: creditoDe('Pexels', foto.photographer), url: foto.url || '' };
}

async function pixabay(termo) {
  const r = await fetch('https://pixabay.com/api/?key=' + process.env.PIXABAY_API_KEY
    + '&q=' + encodeURIComponent(termo) + '&image_type=photo&orientation=vertical&safesearch=true&per_page=20', {
    signal: AbortSignal.timeout(30000)
  });
  if (!r.ok) throw new Error('Pixabay HTTP ' + r.status);
  const foto = ((await r.json()).hits || []).find(h => fotoServe(h.tags, termo));
  if (!foto) return null;
  return { dataUri: await baixar(foto.largeImageURL || foto.webformatURL),
    credito: creditoDe('Pixabay', foto.user), url: foto.pageURL || '' };
}

module.exports = { escolherTermoFoto, buscarFoto, fotoServe, creditoDe, TERMOS, VETO };
