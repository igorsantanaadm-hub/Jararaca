// 🐍 Busca de foto de fundo (Pexels) — v3.2
// A pauta vira um termo de busca em inglês (tabela abaixo), o Pexels devolve a foto,
// e ela entra na arte como fundo escurecido, com crédito no rodapé.
// Sem a chave PEXELS_API_KEY, tudo segue funcionando — só sai sem foto.

// tema → termo de busca (sempre fotos de COISAS e lugares; rosto de político nunca entra automático)
const TERMOS = [
  { chaves: 'dinheiro bilhões bilhão milhões milhão reais gasto gastos verba custo salário salario subsídio subsidio auxílio auxilio reembolso benesse folha', busca: 'brazilian money real currency stack' },
  { chaves: 'imposto impostos tributo tributário tributario tributação alíquota aliquota taxa taxação boleto fatura receita fiscal arrecadação', busca: 'tax documents calculator desk dark' },
  { chaves: 'tribunal justiça justica juiz juíza juízes desembargador desembargadores magistrado toga stf stj gavel', busca: 'courthouse columns justice dark' },
  { chaves: 'congresso senado câmara camara deputado deputados senador senadores plenário plenario votação votacao projeto lei plp pec', busca: 'parliament congress chamber seats' },
  { chaves: 'decreto portaria assinatura caneta canetada sanção sancao medida provisória', busca: 'pen signing official document' },
  { chaves: 'luxo vip mordomia penduricalho privilégio privilegio regalia jato jatinho mansão mansao', busca: 'luxury dark suit watch elegant' },
  { chaves: 'fila hospital posto sus paciente povo trabalhador obra operário operario', busca: 'hospital corridor waiting empty' },
  { chaves: 'propriedade imóvel imovel prédio predio desapropriação desapropriacao chave escritura aluguel terreno', busca: 'building facade architecture dark' },
  { chaves: 'banco bancos bancário juros empréstimo emprestimo financiamento selic crédito credito', busca: 'bank building columns facade' },
  { chaves: 'eleição eleicao eleições urna voto votar candidato campanha tse', busca: 'ballot box voting hand' },
  { chaves: 'mercado comércio comercio empresa empresário empreendedor negócio negocio loja indústria industria produção producao', busca: 'street market small business brazil' },
  { chaves: 'cofre orçamento orcamento poupança poupanca contas déficit deficit dívida divida rombo', busca: 'metal safe vault dark' }
];

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// escolhe o termo de busca pela pauta (puro, testável): conta quantas palavras-chave aparecem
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

// busca no Pexels e devolve { dataUri, credito, url } ou null (nunca derruba a geração da arte)
async function buscarFoto(termo) {
  const chave = process.env.PEXELS_API_KEY;
  if (!chave || !termo) return null;
  try {
    const r = await fetch('https://api.pexels.com/v1/search?query=' + encodeURIComponent(termo) + '&orientation=portrait&size=large&per_page=5', {
      headers: { Authorization: chave }, signal: AbortSignal.timeout(30000)
    });
    if (!r.ok) throw new Error('Pexels HTTP ' + r.status);
    const j = await r.json();
    const foto = (j.photos || [])[0];
    if (!foto) return null;
    const img = await fetch(foto.src.large2x || foto.src.large, { signal: AbortSignal.timeout(60000) });
    if (!img.ok) throw new Error('download HTTP ' + img.status);
    const buf = Buffer.from(await img.arrayBuffer());
    return { dataUri: 'data:image/jpeg;base64,' + buf.toString('base64'),
      credito: 'Foto: Pexels' + (foto.photographer ? '/' + foto.photographer : ''), url: foto.url || '' };
  } catch (e) {
    console.log(new Date().toISOString(), 'busca de foto falhou (segue sem foto):', e.message);
    return null;
  }
}

module.exports = { escolherTermoFoto, buscarFoto, TERMOS };
