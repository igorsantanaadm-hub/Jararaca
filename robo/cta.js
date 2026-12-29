// CTA fixo (22/11/2026: os CTAs que a IA escrevia saíam estranhos). config.yml → cta_fixo: Compartilhe
// Vale para a legenda, o último slide do carrossel e o fim do Reel (tela e fala). Vazio = volta o CTA da IA.
const fs = require('fs');
const path = require('path');

let cache = null;
function ctaFixo() {
  if (cache === null) {
    try { cache = String((require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', 'config.yml'), 'utf8')) || {}).cta_fixo || '').trim(); }
    catch (e) { cache = ''; }
  }
  return cache;
}
// v13.1 (10/12/2026): CTA direcionado. Com cta_modo: direcionado, vale o "Manda pra quem …" que a IA escreveu
// (4 a 9 palavras, sem número); fora desse molde, volta o CTA fixo.
let modo = null;
function ctaModo() {
  if (modo === null) {
    try { modo = String((require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', 'config.yml'), 'utf8')) || {}).cta_modo || '').trim(); }
    catch (e) { modo = ''; }
  }
  return modo;
}
// 28/12/2026 (foco em alcance): além de "Manda pra quem …", valem "Marca aquele amigo que …", "Salva pra/antes …" e
// "Comenta qual/quanto …" (pergunta de verdade). Nada de vender nem de pedir palavra-chave em troca de link.
const MOLDES = /^(manda (pra|pro|para) quem|marca (quem|(o|um|aquele) amigo que|(a|uma|aquela) amiga que)|salva (pra|para|antes)|comenta (aqui )?(qual|quanto|onde|como|o que))(?![\wà-ú])/i;
const VENDA = /camis|\bloja\b|\blinks?\b|compr(a|e|ar)\b|cupom|desconto|\bbio\b|direct|\bdm\b|te mando/i;
// "Manda pra quem tem LCI" (puro, testável)
function ctaDirecionado(t) {
  const s = String(t || '').trim().replace(/[.!…]+$/, '');
  const n = s.split(/\s+/).filter(Boolean).length;
  return MOLDES.test(s) && !VENDA.test(s) && n >= 4 && n <= 9 && !/\d/.test(s) ? s : '';
}
// o CTA que vale para este conteúdo
const ctaDe = k => (ctaModo() === 'direcionado' && ctaDirecionado((k || {}).cta)) || ctaFixo() || String((k || {}).cta || '').trim();
// o mesmo, como frase falada ("Compartilhe.")
const ctaFalado = k => { const t = ctaDe(k); return t && !/[.!?]$/.test(t) ? t + '.' : t; };

// testes: fixam o valor sem depender do config.yml (null = volta a ler o arquivo)
const definir = v => { cache = v; };
const definirModo = v => { modo = v; };

module.exports = { ctaFixo, ctaDe, ctaFalado, definir, definirModo, ctaModo, ctaDirecionado };
