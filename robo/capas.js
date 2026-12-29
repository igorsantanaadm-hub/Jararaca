// Rodízio de capas do carrossel (26/12/2026, pedido do Igor: as capas saíam todas iguais).
// Três modelos se revezam: "atual" (a de sempre: foto, número ou documento), "cupom" (cupom fiscal com o valor) e
// "objeto" (um desenho grande em cima, o gancho embaixo). Quem escolhe é este código, não a IA:
//   - cupom: só quando a capa tem um valor em R$ (capa_numero, já conferido contra os fatos), nunca com valor inventado;
//   - objeto: só quando o assunto tem uma figura certa na lista abaixo, e nunca em assunto sério (morte, crime, doença);
//   - entre os que servem, sai o que está há mais tempo sem sair. A escolha fica na pauta (modelo_capa).
// Ligar, desligar ou tirar um modelo: config.yml → capas_rodizio.
//   - 28/12/2026 (pedido do Igor, foco em alcance): "colagem" (jornal rasgado, última palavra gigante) é a capa preferida:
//     sai um carrossel sim, um não (config.yml → capa_preferida); entre uma e outra, as demais se revezam. Assunto sério: nunca.
const MODELOS = ['cupom', 'objeto', 'atual', 'colagem'];   // a ordem desempata quando nenhum saiu ainda

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// assunto → figura (fabrica/robos/encena/figuras.json.br). A primeira que bater vale: do mais específico para o mais geral.
const FIGURAS = [
  // 28/12/2026: coisas do dia a dia primeiro (quase tudo caía em "prédio" ou "saco de dinheiro")
  [/cervej|chope|\bbar\b|drinque|cachaca|bebida alcoolica/, 'beer-mug'], [/\bvinhos?\b/, 'wine-glass'], [/refrigerante|\bsucos?\b/, 'cup-with-straw'],
  [/agua mineral|\bagua\b|saneamento/, 'droplet'], [/piscinao|alaga|enchente/, 'umbrella-with-rain-drops'], [/\bcafe\b/, 'teacup-without-handle'],
  [/\bovos?\b/, 'egg'], [/\bleite\b/, 'glass-of-milk'], [/\bcarnes?\b|churrasco|picanha/, 'cut-of-meat'], [/\bpao\b|padaria/, 'bread'],
  [/remedio|medicament|farmacia/, 'pill'], [/protetor solar|cosmetic/, 'lotion-bottle'], [/bebes? reborn|bonecas?/, 'teddy-bear'], [/brinquedo/, 'teddy-bear'],
  [/\bcigarros?\b|tabaco/, 'no-smoking'], [/\bmotos?\b|motoboy|entregador|delivery/, 'motor-scooter'], [/\buber\b|\btaxi/, 'taxi'], [/streaming|\btv\b|televis/, 'television'],
  [/\bbets?\b|apostas?|cassino/, 'slot-machine'], [/videogame|\bgames?\b/, 'video-game'], [/material escolar|\blivros?\b/, 'books'], [/\bpix\b/, 'mobile-phone'],
  [/combustive|gasolina|diesel|etanol/, 'fuel-pump'], [/petrole|petrobras|pre-sal/, 'oil-drum'], [/energia|conta de luz|\bluz\b|eletric|aneel/, 'high-voltage'],
  [/correios|encomenda|importa(cao|do)|blusinha/, 'package'], [/frete|caminh/, 'delivery-truck'], [/\bporto\b|navio/, 'ship'],
  [/aerea|aviao|passage[mn]|aeroporto/, 'airplane'], [/onibus|transporte publico/, 'bus'], [/\bcarros?\b|ipva|veicul/, 'automobile'],
  [/safra|colheita|\bagro|arroz|trigo/, 'sheaf-of-rice'], [/mercado de alimentos|cesta basica|supermercado|\bfaz(er)? mercado|\bdo mercado vai|consumo/, 'shopping-cart'],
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
  // o gancho manda; depois o título, e só no fim o tema (genérico). 28/12/2026: a coisa concreta (água, luz, mercado) no gancho
  // ou no título vale mais que a figura genérica (prédio, dinheiro, balança)
  const textos = [k.gancho, p.titulo_curto, k.manchete, p.tema_manual], generica = FIGURAS.findIndex(([, n]) => n === 'hole');
  for (const [lista, ts] of [[FIGURAS.slice(0, generica), textos.slice(0, 2)], [FIGURAS, textos]]) for (const t of ts) {
    const achou = t && lista.find(([re]) => re.test(norm(t)));
    if (achou) return achou[1];
  }
  return '';
}

const lista = cfg => (Array.isArray((cfg || {}).capas_rodizio) ? cfg.capas_rodizio : []).filter(m => MODELOS.includes(m));

// modelos que dá para desenhar com esta pauta (puro, testável). valor = extrairValor(capa_numero)
function possiveis(pauta, cfg, valor) {
  const k = pauta.conteudo || {}, p = pauta.pauta || {};
  const serio = require('./estilos').assuntoSerio([k.gancho, p.titulo_curto, k.manchete, (p.noticia || {}).titulo].filter(Boolean).join(' '));
  const serve = { atual: true, cupom: !serio && /^R\$/.test(valor || '') && !!k.capa_numero_apoio, objeto: !serio && !!figuraDaPauta(pauta), colagem: !serio };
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
  // a preferida sai um carrossel sim, um não: só fica de fora quando foi ela a última
  const pref = (cfg || {}).capa_preferida, todas = MODELOS.map(m => [m, vez(m)]).sort((a, b) => b[1] - a[1]);
  if (opcoes.includes(pref)) {
    if (!(todas[0][0] === pref && todas[0][1] > 0) || opcoes.length === 1) return pref;
    opcoes.splice(opcoes.indexOf(pref), 1);
  }
  return opcoes.map(m => [m, vez(m)]).sort((a, b) => a[1] - b[1])[0][0];
}

module.exports = { MODELOS, FIGURAS, figuraDaPauta, possiveis, escolherModelo };
