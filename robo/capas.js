// Rodízio de capas do carrossel (26/12/2026, pedido do Igor: as capas saíam todas iguais).
// Três modelos se revezam: "atual" (a de sempre: foto, número ou documento), "cupom" (cupom fiscal com o valor) e
// "objeto" (um desenho grande em cima, o gancho embaixo). Quem escolhe é este código, não a IA:
//   - cupom: só quando a capa tem um valor em R$ (capa_numero, já conferido contra os fatos), nunca com valor inventado;
//   - objeto: só quando o assunto tem uma figura certa na lista abaixo, e nunca em assunto sério (morte, crime, doença);
//   - entre os que servem, sai o que está há mais tempo sem sair. A escolha fica na pauta (modelo_capa).
// Ligar, desligar ou tirar um modelo: config.yml → capas_rodizio.
const MODELOS = ['cupom', 'objeto', 'atual'];   // a ordem desempata quando nenhum saiu ainda

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// assunto → figura (fabrica/robos/encena/figuras.json.br). A primeira que bater vale: do mais específico para o mais geral.
const FIGURAS = [
  [/combustive|gasolina|diesel|etanol/, 'fuel-pump'], [/petrole|petrobras|pre-sal/, 'oil-drum'], [/energia|conta de luz|eletric|aneel/, 'high-voltage'],
  [/correios|encomenda|importa(cao|do)|blusinha/, 'package'], [/frete|caminh/, 'delivery-truck'], [/\bporto\b|navio/, 'ship'],
  [/aerea|aviao|passage[mn]|aeroporto/, 'airplane'], [/onibus|transporte publico/, 'bus'], [/\bcarros?\b|ipva|veicul/, 'automobile'],
  [/safra|colheita|\bagro|arroz|trigo/, 'sheaf-of-rice'], [/mercado de alimentos|cesta basica|supermercado|consumo/, 'shopping-cart'],
  [/iptu|imove|moradia|aluguel/, 'house'], [/cartao de credito|\bcredito\b|emprestimo/, 'credit-card'],
  [/big tech|celular|aplicativo|rede social|redes sociais|internet|\btelas?\b/, 'mobile-phone'], [/sigilo|censura|segredo/, 'locked'],
  [/rombo|buraco|deficit|calote|\bdivida/, 'hole'], [/corte de gasto|cortes? n/, 'scissors'], [/eleic|eleitoral|\burnas?\b|\bvotos?\b/, 'ballot-box-with-ballot'],
  [/ministerio|\bcargos?\b|nomeac/, 'briefcase'], [/privilegio|penduricalho|supersalario|mordomia/, 'crown'], [/\bobras?\b/, 'construction'],
  [/\bstf\b|supremo|justica|tribunal|\bjuize?s?\b/, 'balance-scale'], [/imposto|tribut|taxa|arrecada|\biof\b|\bicms\b/, 'money-with-wings'],
  [/bilh(ao|oes)|milh(ao|oes)|gasto|orcamento|verba|fundo/, 'money-bag'], [/burocra|regula|norma|decreto|licenca/, 'clipboard'],
  [/banco|estatal|estatais|congresso|camara|senado|governo/, 'classical-building'],
];
function figuraDaPauta(pauta) {
  const k = pauta.conteudo || {}, p = pauta.pauta || {};
  // o gancho manda; depois o título, e só no fim o tema (genérico)
  for (const t of [k.gancho, p.titulo_curto, k.manchete, p.tema_manual]) {
    const achou = t && FIGURAS.find(([re]) => re.test(norm(t)));
    if (achou) return achou[1];
  }
  return '';
}

const lista = cfg => (Array.isArray((cfg || {}).capas_rodizio) ? cfg.capas_rodizio : []).filter(m => MODELOS.includes(m));

// modelos que dá para desenhar com esta pauta (puro, testável). valor = extrairValor(capa_numero)
function possiveis(pauta, cfg, valor) {
  const k = pauta.conteudo || {}, p = pauta.pauta || {};
  const serio = require('./estilos').assuntoSerio([k.gancho, p.titulo_curto, k.manchete, (p.noticia || {}).titulo].filter(Boolean).join(' '));
  const serve = { atual: true, cupom: !serio && /^R\$/.test(valor || '') && !!k.capa_numero_apoio, objeto: !serio && !!figuraDaPauta(pauta) };
  return MODELOS.filter(m => lista(cfg).includes(m) && serve[m]);
}

// escolhe o modelo da pauta (puro, testável). outras = todas as pautas do disco. Refazer a arte mantém o modelo.
function escolherModelo(pauta, outras, cfg, valor) {
  if (pauta.formato !== 'carrossel') return 'atual';
  const opcoes = possiveis(pauta, cfg, valor);
  if (!opcoes.length) return 'atual';
  if (opcoes.includes(pauta.modelo_capa)) return pauta.modelo_capa;
  const vez = m => Math.max(0, ...(outras || []).filter(o => o && o.id !== pauta.id && o.formato === 'carrossel' && o.status !== 'descartado' && o.arte && (o.modelo_capa || 'atual') === m)
    .map(o => Date.parse(o.arte.gerada || '') || 0));
  return opcoes.map(m => [m, vez(m)]).sort((a, b) => a[1] - b[1])[0][0];
}

module.exports = { MODELOS, FIGURAS, figuraDaPauta, possiveis, escolherModelo };
