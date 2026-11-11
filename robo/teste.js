// Testes das regras do robô (não usa internet nem gasta créditos). Rodar: npm test
const assert = require('assert');
const r = require('./diario');
let n = 0; const t = (nome, f) => { f(); n++; console.log('✅ ' + nome); };

t('assunto: pautas diferentes de imposto NÃO são barradas', () => {
  const usada = 'Governo federal anuncia aumento de imposto (Absurdamente, Governo Lula aumenta mais um imposto) Governo aumenta mais um imposto';
  assert.strictEqual(r.mesmoAssunto('Câmara aprova aumento de imposto sobre bets', usada), false);
  assert.strictEqual(r.mesmoAssunto('Governo anuncia aumento de imposto sobre cigarros', usada), false);
  const pneus = 'Governo aumenta imposto sobre pneus importados para 30% (Governo aumenta imposto para pneus importados de 16% para 30%)';
  assert.strictEqual(r.mesmoAssunto('Senado aprova aumento de imposto de importação sobre aço', pneus), false);
});
t('assunto: a mesma pauta com outras palavras É barrada', () => {
  const pneus = 'Governo aumenta imposto sobre pneus importados para 30% (Governo aumenta imposto para pneus importados de 16% para 30%)';
  assert.strictEqual(r.mesmoAssunto('Alíquota de importação de pneus sobe para trinta por cento por decisão do governo', pneus), true);
  assert.strictEqual(r.mesmoAssunto('STF arquiva inquérito das fake news após 7 anos', 'Arquivamento do Inquérito das Fake News no STF (Após 7 anos de pouco resultado, STF arquiva inquérito das fake news)'), true);
});
t('veículos: subdomínios e mesmo grupo contam como 1', () => {
  assert.strictEqual(r.grupoVeiculo('noticias.uol.com.br'), r.grupoVeiculo('economia.uol.com.br'));
  assert.strictEqual(r.grupoVeiculo('g1.globo.com'), r.grupoVeiculo('oglobo.globo.com'));
  assert.notStrictEqual(r.grupoVeiculo('camara.leg.br'), r.grupoVeiculo('senado.leg.br'));
  const mats = [{ n: 1, dominio: 'noticias.uol.com.br' }, { n: 2, dominio: 'economia.uol.com.br' }, { n: 3, dominio: 'g1.globo.com' }, { n: 4, dominio: 'poder360.com.br' }];
  const c = r.aplicarRegras({ afirmacoes: [{ texto: 'fato central', status: 'CONFIRMADO', fontes: [1, 2] }, { texto: 'outro fato', status: 'CONFIRMADO', fontes: [3, 4] }], veredito: 'PASSA' }, mats);
  assert.strictEqual(c.afirmacoes[0].status, 'FONTE ÚNICA');
  assert.strictEqual(c.afirmacoes[1].status, 'CONFIRMADO');
  assert.strictEqual(c.veredito, 'NÃO PUBLICAR');
});
t('veículos: texto de agência repetido conta como 1; fonte oficial confirma sozinha', () => {
  const igual = 'O governo federal publicou nesta segunda-feira resolução que eleva a alíquota do imposto de importação de pneus de 16% para 30% por doze meses';
  const mats = [{ n: 1, dominio: 'siteum.com.br', trecho: igual }, { n: 2, dominio: 'sitedois.com.br', trecho: igual }, { n: 3, dominio: 'in.gov.br', oficial: true, trecho: 'Resolução Gecex' }];
  const c = r.aplicarRegras({ afirmacoes: [{ texto: 'a', status: 'CONFIRMADO', fontes: [1, 2] }, { texto: 'b', status: 'CONFIRMADO', fontes: [3] }], veredito: 'PASSA' }, mats);
  assert.strictEqual(c.afirmacoes[0].status, 'FONTE ÚNICA');
  assert.strictEqual(c.afirmacoes[1].status, 'CONFIRMADO');
});
t('veto da IA é respeitado', () => {
  const mats = [{ n: 1, dominio: 'g1.globo.com' }, { n: 2, dominio: 'poder360.com.br' }];
  const c = r.aplicarRegras({ afirmacoes: [{ texto: 'a', status: 'CONFIRMADO', fontes: [1, 2] }, { texto: 'b', status: 'CONFIRMADO', fontes: [1, 2] }], veredito: 'NÃO PUBLICAR', motivo: 'a medida foi revogada ontem' }, mats);
  assert.strictEqual(c.veredito, 'NÃO PUBLICAR');
});

const c0 = { afirmacoes: [{ texto: 'Prefeito autorizou show por R$ 320 mil', status: 'CONFIRMADO', fontes: [1, 2], veiculos: ['g1', 'poder360'] }], status_atual: 'EM VIGOR' };
const base = () => ({ linha: 'libertário', gancho: 'Corte de gastos? Só pra você.', legenda: 'Segundo o g1, o show custou R$ 320 mil.\n\nOs dois lados fazem igual.', cta: 'Manda pro amigo que paga imposto.',
  story: 'Você pagaria esse show?', enquete: ['Pagaria', 'Jamais'], citacao_tipo: 'nenhuma', citacao: '', incoerencia_tipo: 'não se aplica' });
const reel = { formato: 'reel_narrado', titulo_curto: 'x', tema_manual: 'Tributação', noticia: { titulo: 'Prefeito autoriza show por R$ 320 mil' } };
const fala = 'O prefeito mandou cortar gastos e na mesma semana autorizou o show pago com o seu imposto enquanto falta remédio no posto e a fila só cresce na cidade inteira sem previsão de melhora para ninguém. E quem paga essa conta é você, que trabalha, paga imposto e ainda ouve que não tem dinheiro para o básico.';
t('números: "R$ 320 mil" na tela e número por extenso na FALA não geram alerta', () => {
  const k = Object.assign(base(), { roteiro: [{ tempo: '0-5', fala: 'Trezentos e vinte mil reais num show.', tela: 'R$ 320 MIL', visual: '' }, { tempo: '5-25', fala, tela: 'CORTE PRA QUEM?', visual: '' }] });
  assert.deepStrictEqual(r.travas(reel, k, c0).alertas, []);
});
t('números: algarismo na fala, extenso na tela e número inventado geram alerta', () => {
  const k = Object.assign(base(), { roteiro: [{ tempo: '0-5', fala: 'Foram R$ 320 mil num show.', tela: 'TREZENTOS MIL', visual: '' }, { tempo: '5-25', fala, tela: 'R$ 500 MIL', visual: '' }] });
  const a = r.travas(reel, k, c0).alertas.join(' | ');
  assert.ok(/fala com algarismo/.test(a)); assert.ok(/por extenso no texto escrito/.test(a)); assert.ok(/não está nos fatos checados: 500/.test(a));
});
t('formatos: Reel até 60s; carrossel de 5 a 10 slides', () => {
  const longo = Array.from({ length: 4 }, (_, i) => ({ tempo: '', fala: fala, tela: 'TELA ' + (i + 1), visual: '' }));
  assert.ok(/duração estimada/.test(r.travas(reel, Object.assign(base(), { roteiro: longo }), c0).alertas.join()));
  const car = Object.assign({}, reel, { formato: 'carrossel' });
  const s4 = Array.from({ length: 4 }, () => ({ titulo: 'Título curto', texto: 'Texto de apoio.', visual: '' }));
  assert.ok(/carrossel com 4 slides/.test(r.travas(car, Object.assign(base(), { slides: s4 }), c0).alertas.join()));
  assert.deepStrictEqual(r.travas(car, Object.assign(base(), { slides: s4.concat(s4) }), c0).alertas, []);
});
t('linguagem, CTA, enquete e incoerência sem Lado A/B geram alerta', () => {
  const img = Object.assign({}, reel, { formato: 'imagem' });
  const k = Object.assign(base(), { manchete: 'A roubalheira do show', cta: '', enquete: ['Sim'], incoerencia_tipo: 'discurso x prática' });
  const a = r.travas(img, k, Object.assign({ envolve_politico: true, lado_a: 'não documentado', lado_b: 'autorizou o show' }, c0)).alertas.join(' | ');
  for (const re of [/palavra proibida: "roubalheira"/, /sem CTA/, /2 opções/, /Lado A e Lado B/]) assert.ok(re.test(a), String(re));
});
t('citação: literal é conferida com o Manual e entra na legenda final', () => {
  const img = Object.assign({}, reel, { formato: 'imagem' });
  const k = Object.assign(base(), { manchete: 'Corte pra você, show pra eles', citacao_tipo: 'literal', citacao: 'A única definição viável de monopólio é uma concessão de privilégios pelo governo.' });
  assert.deepStrictEqual(r.travas(img, k, c0).alertas, []);
  const leg = r.legendaFinal(k);
  assert.ok(leg.includes('— Murray N. Rothbard, Governo e Mercado')); assert.ok(leg.trim().endsWith('Manda pro amigo que paga imposto.'));
  const falsa = Object.assign(base(), { manchete: 'x', citacao_tipo: 'literal', citacao: 'O imposto é o preço que pagamos pela incompetência alheia, disse alguém.' });
  assert.ok(/NÃO bate com o Manual/.test(r.travas(img, falsa, c0).alertas.join()));
});
console.log('\n' + n + ' testes passaram.');
