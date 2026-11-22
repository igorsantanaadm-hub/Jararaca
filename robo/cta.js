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
// o CTA que vale para este conteúdo
const ctaDe = k => ctaFixo() || String((k || {}).cta || '').trim();
// o mesmo, como frase falada ("Compartilhe.")
const ctaFalado = k => { const t = ctaDe(k); return t && !/[.!?]$/.test(t) ? t + '.' : t; };

// testes: fixam o valor sem depender do config.yml (null = volta a ler o arquivo)
const definir = v => { cache = v; };

module.exports = { ctaFixo, ctaDe, ctaFalado, definir };
