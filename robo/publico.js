// 🏛️ Trava "prejuízo privado" (30/12/2026, pedido do Igor): banco ou empresa PÚBLICA não tem prejuízo privado.
// Caso de origem: J261229-1 dizia "O prejuízo é privado" sobre o BRB, que é controlado pelo governo do DF. Já estava agendada.
// Regra pura (sem internet). Usada em dois lugares: diario.travas (vira alerta e o robô reescreve) e cliques (não deixa aprovar,
// agendar nem publicar enquanto a frase estiver no texto).
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const PUBLICA = new RegExp('\\b(' + ['brb', 'banco de brasilia', 'banco do brasil', 'caixa economica', 'bndes', 'banrisul', 'banco do nordeste', 'banco da amazonia', 'banestes', 'banpara',
  'banese', 'correios', 'petrobras', 'eletronuclear', 'infraero', 'embrapa', 'telebras', 'serpro', 'dataprev', 'casa da moeda', 'conab', 'codevasf', 'cemig', 'copasa', 'sanepar',
  'bancos? publicos?', 'bancos? estata(?:l|is)', 'empresas? publicas?', 'companhias? publicas?', 'estata(?:l|is)', 'economia mista'].join('|') + ')\\b');
const PERDA = /\b(?:prejuizos?|rombos?|dividas?|perdas?|passivos?|buracos?|calotes?|estragos?|deficits?)((?: [a-z0-9]+){0,6}?) (?:privad[oa]s?|particular(?:es)?)\b/g;
const NEGA = /\b(?:nao|nem|nunca|nada|jamais|deixou)\b/;            // "o prejuízo não é privado" está certo
const OUTRO_NOME = /\b(?:lucros?|ganhos?|public[oa]s?|bancos?|empresas?|setor(?:es)?|iniciativa|capital|credor(?:es)?|investidor(?:es)?|socios?|grupos?|instituic(?:ao|oes)|previdencia|planos?|maos?)$/;  // "dívida com banco privado": o privado é o banco

// frase que chama de privada a perda, com o dono dela público ou não dito (puro)
function frasesErradas(texto) {
  const achadas = [];
  for (const frase of String(texto || '').split(/[.!?;:\n]+/)) {
    for (const m of norm(frase).matchAll(PERDA)) {
      const meio = m[1].trim();
      if (NEGA.test(meio) || OUTRO_NOME.test(meio) || /\b(?:lucros?|ganhos?)\b/.test(meio)) continue;
      const dono = meio.match(/^(?:de|do|da|dos|das) (.+)$/);
      if (dono && !PUBLICA.test(dono[1])) continue;   // "o prejuízo do Banco Master é privado": fala de outra empresa
      achadas.push(frase.trim().slice(0, 90));
    }
  }
  return achadas;
}
// todos os textos da pauta, menos o que não é afirmação nossa ('evitar' lista justamente o que não dizer)
function textos(o, lista = []) {
  for (const [chave, v] of Object.entries(o || {})) {
    if (chave === 'evitar') continue;
    if (typeof v === 'string') lista.push(v); else if (v && typeof v === 'object') textos(v, lista);
  }
  return lista;
}
// conteudo: o texto da pauta · contexto: fatos checados e título. Devolve as frases erradas (vazio = nada a barrar)
function prejuizoPrivado(conteudo, contexto = '') {
  const lista = textos(conteudo);
  if (!PUBLICA.test(norm(lista.concat(contexto).join(' . ')))) return [];
  return [...new Set(lista.flatMap(frasesErradas))];
}
// a mesma conferência numa pauta salva em pautas/<id>.json
const daPauta = p => prejuizoPrivado((p || {}).conteudo, [((p || {}).pauta || {}).titulo_curto, (((p || {}).pauta || {}).noticia || {}).titulo]
  .concat((((p || {}).checagem || {}).afirmacoes || []).map(a => a.texto)).filter(Boolean).join(' . '));
const alerta = frases => 'chama de privado o prejuízo de banco ou empresa pública: "' + frases.join('", "') + '" (a perda é pública; diga isso)';
module.exports = { prejuizoPrivado, daPauta, alerta };
