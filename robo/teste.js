// Testes das regras do robô (não usa internet nem gasta créditos). Rodar: npm test
const assert = require('assert');
require('./cotas').CONFIG.ligado = false;   // os testes nunca mexem no dados/cotas.json de verdade
require('./cta').definir('');   // os testes antigos usam o CTA da IA; o CTA fixo tem teste próprio
const r = require('./diario');
const rr = r;
let n = 0; const t = (nome, f) => { f(); n++; console.log('✅ ' + nome); };

t('reserva Groq: o contador de cotas conhece o Groq e a cota do dia', () => {
  const q = require('./cotas');
  assert.ok(q.COTAS.groq); assert.ok(q.ehCotaDiariaGroq('tokens per day (TPD)')); assert.ok(!q.ehCotaDiariaGroq('tokens per minute (TPM)'));
});
t('fábrica: as medidas viram avisos em português; vídeo bom não avisa nada; falha na medição não atrapalha', () => {
  const f = require('./fabrica');
  const bom = { inicio: { medio: 90, max: 250 }, fim: { medio: 60, max: 250 }, parados: [], lufs: -14.3, pico: -2 };
  assert.deepStrictEqual(f.frases(bom), []);
  const ruim = f.frases({ inicio: { medio: 16, max: 31 }, fim: { medio: 16, max: 16 }, parados: [{ inicio: 3, duracao: 6.5 }], lufs: -20, pico: 0.5 }).join(' | ');
  for (const t of ['começa com a tela preta', 'termina com a tela preta', 'parada por 6,5 s', '-20,0 LUFS', 'estourando']) assert.ok(ruim.includes(t), t);
  // parado até o fim: o ffmpeg só escreve o começo
  assert.deepStrictEqual(f.lerParados('freeze_start: 1\nfreeze_duration: 5.5\nfreeze_end: 6.5\nfreeze_start: 20', 27), [{ inicio: 1, duracao: 5.5 }, { inicio: 20, duracao: 7 }]);
  assert.deepStrictEqual(f.lerParados('freeze_start: 24', 27), [], 'menos de 5 s não conta');
  assert.deepStrictEqual(f.avisos('/nao/existe.mp4'), []);
});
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
t('veículos: fonte única confiável aprova (28/12/2026); fonte única comum não', () => {
  const mats = [{ n: 1, dominio: 'g1.globo.com' }, { n: 2, dominio: 'oglobo.globo.com' }, { n: 3, dominio: 'blogqualquer.com.br' }, { n: 4, dominio: 'meusite.com.br' }];
  const c = r.aplicarRegras({ afirmacoes: [{ texto: 'central', status: 'FONTE ÚNICA', fontes: [1, 2] }, { texto: 'outro', status: 'CONFIRMADO', fontes: [3] }], veredito: 'PASSA' }, mats, []);
  assert.strictEqual(c.afirmacoes[0].status, 'CONFIRMADO'); assert.strictEqual(c.afirmacoes[0].fonte_unica_confiavel, 'g1');
  assert.strictEqual(c.afirmacoes[1].status, 'FONTE ÚNICA'); assert.strictEqual(c.veredito, 'PASSA');
  assert.strictEqual(r.aplicarRegras({ afirmacoes: [{ texto: 'a', status: 'CONFIRMADO', fontes: [4] }], veredito: 'PASSA' }, mats, ['meusite.com.br']).afirmacoes[0].status, 'CONFIRMADO');
  assert.strictEqual(r.aplicarRegras({ afirmacoes: [{ texto: 'a', status: 'CONFIRMADO', fontes: [1] }], veredito: 'NÃO PUBLICAR' }, mats, []).veredito, 'NÃO PUBLICAR');
});
t('prejuízo de banco ou empresa pública não é "privado": a revisão alerta e o Aprovar barra (BRB, 30/12/2026)', () => {
  const pub = require('./publico'), brb = 'Empresa pública assume obrigações do Banco de Brasília (BRB)';
  for (const f of ['O prejuízo é privado, mas a fatura cai no colo de quem trabalha.', 'PREJUÍZO PRIVADO', 'Socializar o prejuízo privado premia a gestão ruim.',
    'O rombo do BRB é privado', 'As dívidas da estatal são privadas', 'mutualiza o prejuízo privado']) assert.strictEqual(pub.prejuizoPrivado({ legenda: f }, brb).length, 1, f);
  for (const f of ['O banco é público, a dívida também.', 'O prejuízo não é privado: é público.', 'O prejuízo é público e o lucro é privado.', 'A dívida com o banco privado cresceu.',
    'O prejuízo do Banco Master é privado.', 'O lucro é privado.', 'O BRB é público. Privado é o Master.']) assert.deepStrictEqual(pub.prejuizoPrivado({ legenda: f }, brb), [], f);
  assert.deepStrictEqual(pub.prejuizoPrivado({ legenda: 'O prejuízo é privado.' }, 'Rede de lojas pede recuperação judicial'), [], 'empresa privada: a frase está certa');
  assert.deepStrictEqual(pub.prejuizoPrivado({ evitar: 'dizer que o prejuízo é privado' }, brb), [], 'o campo "evitar" não é afirmação');
  // na revisão: destaque, rebatida e fala contam, e o alerta é dos que o robô manda corrigir
  const k = { gancho: 'Olha isso', legenda: 'Texto?', cta: 'x', enquete: ['a', 'b'], linha: 'liberal clássico', rebatida: 'Socializar o prejuízo privado.', roteiro: [{ fala: 'O prejuízo é privado.', tela: 'A FATURA', destaques: ['PREJUÍZO PRIVADO'] }] };
  const p = { formato: 'reel_narrado', titulo_curto: 'BRB', noticia: { titulo: brb } }, c = { afirmacoes: [{ texto: brb, status: 'CONFIRMADO', veiculos: [] }] };
  assert.ok(r.travas(p, k, c).alertas.some(a => /chama de privado o prejuízo/.test(a)));
  // no Telegram: não aprova, não agenda e não publica; tirar da agenda continua valendo
  const { aplicarAcao } = require('./cliques');
  const nova = x => Object.assign({ id: 'J261229-9', status: 'pendente', formato: 'reel_narrado', alertas: [], historico: [], conteudo: k, checagem: c, pauta: p }, x);
  const a = nova(), ra = aplicarAcao(a, 'ap', '10:00', new Date(), null, []);
  assert.strictEqual(a.status, 'pendente'); assert.ok(!ra.salvar && /não foi aprovada/.test(ra.mensagem));
  const b = nova({ status: 'aprovado', arte: {}, agendado: '2027-01-01T22:00:00.000Z' });
  assert.ok(!aplicarAcao(b, 'pb', '10:00', new Date(), null, []).publicar);
  assert.ok(aplicarAcao(b, 'a0', '10:00', new Date(), null, []).salvar); assert.ok(!b.agendado);
});
t('veto da IA é respeitado', () => {
  const mats = [{ n: 1, dominio: 'g1.globo.com' }, { n: 2, dominio: 'poder360.com.br' }];
  const c = r.aplicarRegras({ afirmacoes: [{ texto: 'a', status: 'CONFIRMADO', fontes: [1, 2] }, { texto: 'b', status: 'CONFIRMADO', fontes: [1, 2] }], veredito: 'NÃO PUBLICAR', motivo: 'a medida foi revogada ontem' }, mats);
  assert.strictEqual(c.veredito, 'NÃO PUBLICAR');
});

const c0 = { afirmacoes: [{ texto: 'Prefeito autorizou show por R$ 320 mil', status: 'CONFIRMADO', fontes: [1, 2], veiculos: ['g1', 'poder360'] }], status_atual: 'EM VIGOR' };
const base = () => ({ linha: 'libertário', gancho: 'Corte de gastos? Só pra você.', legenda: 'O show saiu caro. Segundo o g1, custou R$ 320 mil.\n\nOs dois lados fazem igual. Qual o próximo show?', cta: 'Manda pro amigo que paga imposto.',
  story: 'Você pagaria esse show?', enquete: ['Pagaria', 'Jamais'], citacao_tipo: 'nenhuma', citacao: '', incoerencia_tipo: 'não se aplica' });
const reel = { formato: 'reel_narrado', titulo_curto: 'x', tema_manual: 'Tributação', noticia: { titulo: 'Prefeito autoriza show por R$ 320 mil' } };
const fala = 'O prefeito mandou cortar gastos e na mesma semana autorizou o show pago com o seu imposto enquanto falta remédio no posto. E quem paga essa conta é você, que trabalha, paga imposto e ainda ouve que não tem dinheiro para o básico.';
t('números: "R$ 320 mil" na tela e número por extenso na FALA não geram alerta', () => {
  const k = Object.assign(base(), { roteiro: [{ tempo: '0-5', fala: 'Trezentos e vinte mil reais num show.', tela: 'R$ 320 MIL', visual: '' }, { tempo: '5-25', fala, tela: 'CORTE PRA QUEM?', visual: '' }] });
  assert.deepStrictEqual(r.travas(reel, k, c0).alertas, []);
});
t('números: algarismo na fala, extenso na tela e número inventado geram alerta', () => {
  const k = Object.assign(base(), { roteiro: [{ tempo: '0-5', fala: 'Foram R$ 320 mil num show.', tela: 'TREZENTOS MIL', visual: '' }, { tempo: '5-25', fala, tela: 'R$ 500 MIL', visual: '' }] });
  const a = r.travas(reel, k, c0).alertas.join(' | ');
  assert.ok(/fala com algarismo/.test(a)); assert.ok(/por extenso no texto escrito/.test(a)); assert.ok(/não está nos fatos checados: 500/.test(a));
});
t('formatos: Reel de 15 a 25 s (v13.0); carrossel de 5 a 10 slides', () => {
  const longo = Array.from({ length: 4 }, (_, i) => ({ tempo: '', fala: fala, tela: 'TELA ' + (i + 1), visual: '' }));
  assert.ok(/duração estimada/.test(r.travas(reel, Object.assign(base(), { roteiro: longo }), c0).alertas.join()));
  const car = Object.assign({}, reel, { formato: 'carrossel' });
  const s3 = Array.from({ length: 3 }, () => ({ titulo: 'Título curto', texto: 'Texto de apoio.', visual: '' }));
  assert.ok(/carrossel com 4 slides/.test(r.travas(car, Object.assign(base(), { slides: s3 }), c0).alertas.join()));
  const k = Object.assign(base(), { slides: s3.concat(s3) });
  assert.deepStrictEqual(r.travas(car, k, c0).alertas, []);
  r.travas(car, k, c0);   // rodar de novo não duplica o slide final
  assert.strictEqual(k.slides.length, 7); assert.strictEqual(k.slides[6].titulo, k.cta);
});
t('v15.0: frase batida e legenda com "segundo" demais geram alerta; texto específico passa', () => {
  const img = Object.assign({}, reel, { formato: 'imagem' });
  const ok = Object.assign(base(), { manchete: 'Show de R$ 320 mil na semana do corte' });
  assert.ok(!/frase batida|segundo…/.test(r.travas(img, ok, c0).alertas.join()));
  const ruim = Object.assign(base(), { manchete: 'Show de R$ 320 mil', gancho: 'A conta sobra pra você.',
    legenda: 'Show caro. Segundo o g1, custou R$ 320 mil. Segundo o poder360, foi pago. Conforme o g1, saiu. Você ainda confia na prefeitura?' });
  const a = r.travas(img, ruim, c0).alertas.join(' | ');
  assert.ok(/frase batida: .*"a conta sobra" \(gancho\)/.test(a), a);
  assert.ok(/"voce ainda confia" \(legenda\)/.test(a), a);
  assert.ok(/legenda com 3 "segundo…"/.test(a), a);
  assert.ok(!/termina com pergunta/.test(a), a);
  const semPergunta = Object.assign(base(), { manchete: 'Show de R$ 320 mil', legenda: 'Show caro. Segundo o g1, custou R$ 320 mil.' });
  assert.ok(/não termina com pergunta/.test(r.travas(img, semPergunta, c0).alertas.join()));
  const P = require('./prompts');
  assert.ok(/ACIDEZ/.test(P.SYS_CONTEUDO) && /TEMA DIFERENTE/.test(P.SYS_TRIAGEM));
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
t('veículos pelo nome; rodapé com a data da notícia; citação vazia vira "nenhuma"', () => {
  assert.strictEqual(r.nomeVeiculo('g1.globo.com'), 'g1'); assert.strictEqual(r.nomeVeiculo('oglobo.globo.com'), 'O Globo');
  assert.strictEqual(r.nomeVeiculo('agenciabrasil.ebc.com.br'), 'Agência Brasil'); assert.strictEqual(r.nomeVeiculo('noticias.r7.com'), 'R7'); assert.strictEqual(r.nomeVeiculo('sitenovo.com.br'), 'sitenovo.com.br');
  const p = { noticia: { titulo: 'x', veiculo: 'ES Brasil', data: Date.UTC(2026, 10, 10, 15) } };
  assert.strictEqual(r.rodape(p, { afirmacoes: [{ veiculos: ['g1', 'Estadão', 'R7', 'Folha'] }] }), 'Fonte: g1, Estadão e R7, 10/11/2026');
  const img = Object.assign({}, reel, { formato: 'imagem' });
  const k = Object.assign(base(), { manchete: 'Corte pra você, show pra eles', citacao_tipo: 'parafrase', citacao: '' });
  assert.deepStrictEqual(r.travas(img, k, c0).alertas, []); assert.strictEqual(k.citacao_tipo, 'nenhuma');
});
t('busca: número sozinho não liga assuntos; matéria estrangeira é descartada', () => {
  assert.strictEqual(r.chaves('orçamento de 2027 terá R$ 60 bilhões').has('2027'), false);
  assert.strictEqual(r.relevantes([{ titulo: 'Canadian government eyes CAD50 billion defence budget in 2026-27', trecho: 'budget 2027' }], 'ajuste fiscal de R$ 80 bilhões em 2027').length, 0);
  assert.strictEqual(r.emPortugues('Democrats block Trump\'s 1.5 trillion defense budget as the deadline nears in December'), false);
  assert.strictEqual(r.emPortugues('El gobierno de Brasil negocia con el Congreso un ajuste fiscal para 2027 sobre el gasto'), false);
  assert.strictEqual(r.emPortugues('Governo acerta com Congresso pacote de ajuste fiscal que pode chegar a R$ 80 bilhões em 2027'), true);
});
t('matéria republicada com o mesmo título conta como 1; atribuição a veículo fora da checagem gera alerta', () => {
  const tit = 'Ana Elisa critica auxílio iPhone no Senado e diz: não é culpa do Lula';
  const mats = [{ n: 1, dominio: 'metropoles.com', titulo: tit }, { n: 2, dominio: 'diariodorn.com.br', titulo: tit }, { n: 3, dominio: 'bnews.com.br', titulo: 'Ana Elisa questiona gasto do Senado com iPhones e cobra fim de auxílio' }];
  const c = r.aplicarRegras({ afirmacoes: [{ texto: 'a', status: 'CONFIRMADO', fontes: [1, 2] }, { texto: 'b', status: 'CONFIRMADO', fontes: [1, 2, 3] }], veredito: 'PASSA' }, mats);
  assert.strictEqual(c.afirmacoes[0].status, 'FONTE ÚNICA'); assert.strictEqual(c.afirmacoes[1].status, 'CONFIRMADO');
  assert.deepStrictEqual(c.afirmacoes[1].veiculos, ['Metrópoles', 'diariodorn.com.br', 'bnews.com.br']);
  const img = Object.assign({}, reel, { formato: 'imagem' });
  const c1 = { afirmacoes: [{ texto: 'Prefeito autorizou show por R$ 320 mil', status: 'CONFIRMADO', fontes: [1, 2], veiculos: ['Gazeta do Povo', 'UOL'] }], status_atual: 'EM VIGOR' };
  const k = Object.assign(base(), { manchete: 'Corte pra você, show pra eles', legenda: 'Show de R$ 320 mil. Segundo o g1 e a Gazeta do Povo, foi pago com dinheiro público.' });
  assert.ok(/não está na checagem: g1/.test(r.travas(img, k, c1).alertas.join()));
  k.legenda = 'Show caro. Segundo a Gazeta do Povo e o UOL, o show custou R$ 320 mil. Segundo a AGU, tudo certo. Qual o próximo show?';
  assert.deepStrictEqual(r.travas(img, k, c1).alertas, []);
});

// ---- v4.2: segunda passada contra repetição (a IA agrupa, o código aplica)
t('repetidas: do grupo fica a de nota maior, as outras caem', () => {
  const lista = [{ id: 7, titulo: 'PT protocola projetos para taxar lucros e dividendos' },
                 { id: 3, titulo: 'Bancada do PT apresenta projeto para taxar super-ricos' },
                 { id: 9, titulo: 'Câmara aprova imposto sobre bets' }];
  const r = rr.aplicarGrupos(lista, [[7, 3]]);
  assert.deepStrictEqual(r.lista.map(c => c.id), [7, 9], 'a primeira da lista (melhor nota) é a que fica');
  assert.deepStrictEqual(r.descartadas, [3]);
});
t('repetidas: grupo solto, id inexistente e lista vazia não quebram', () => {
  const lista = [{ id: 1, titulo: 'a' }, { id: 2, titulo: 'b' }];
  assert.deepStrictEqual(rr.aplicarGrupos(lista, [[1]]).lista.map(c => c.id), [1, 2], 'grupo de um não descarta');
  assert.deepStrictEqual(rr.aplicarGrupos(lista, [[1, 99]]).lista.map(c => c.id), [1, 2], 'id fora da lista é ignorado');
  assert.deepStrictEqual(rr.aplicarGrupos(lista, []).lista.map(c => c.id), [1, 2]);
  assert.deepStrictEqual(rr.aplicarGrupos(lista, null).lista.map(c => c.id), [1, 2]);
  assert.deepStrictEqual(rr.aplicarGrupos(lista, [[2, 2]]).lista.map(c => c.id), [1, 2], 'id repetido no grupo não se descarta sozinho');
});

t('legenda: começar por "Segundo…" sem gancho vira alerta corrigível; Reel sai sem citação', () => {
  const img0 = Object.assign({}, reel, { formato: 'imagem' });
  const res = r.travas(img0, Object.assign(base(), { gancho: '', manchete: 'Show caro', legenda: 'Segundo o g1, o show custou R$ 320 mil.' }), c0);
  assert.ok(res.alertas.some(a => /começa pela fonte/.test(a)));
  const k = Object.assign(base(), { citacao_tipo: 'parafrase', citacao: 'Na linha de Mises, o Estado gasta.', roteiro: [{ tempo: '0-5', fala: 'Fala um.', tela: 'UM', visual: 'v' }] });
  r.travas(reel, k, c0);
  assert.strictEqual(k.citacao_tipo, 'nenhuma'); assert.strictEqual(k.citacaoExibida, '');
});
// v12.1: legenda que abre pela fonte ganha o gancho na frente (o aviso sozinho não bastava)
t('legenda que começa por "Segundo…" passa a abrir com o gancho, sem alerta e sem repetir', () => {
  const img = { formato: 'imagem', titulo_curto: 'x', tema_manual: 'Tributação', noticia: { titulo: 'Prefeito autoriza show por R$ 320 mil' } };
  const k = Object.assign(base(), { manchete: 'Show de R$ 320 mil', legenda: 'Segundo o g1, o prefeito autorizou um show de R$ 320 mil.\n\nCorte de gastos? Só pra você.' });
  const a = r.travas(img, k, c0).alertas.join(' | ');
  assert.ok(k.legenda.startsWith('Corte de gastos? Só pra você.\n\nSegundo o g1'), k.legenda);
  assert.strictEqual(k.legenda.split('Corte de gastos').length, 2, 'o gancho não pode aparecer duas vezes');
  assert.ok(!/começa pela fonte/.test(a));
  const k2 = Object.assign(base(), { manchete: 'Show', gancho: 'A conta é sua', legenda: 'No resumo da semana segundo o g1, o show custou R$ 320 mil.' });
  r.travas(img, k2, c0);
  assert.ok(k2.legenda.startsWith('A conta é sua.\n\nNo resumo'));
  r.travas(img, k2, c0);   // rodar de novo não empilha o gancho
  assert.strictEqual(k2.legenda.split('A conta é sua').length, 2);
  const k3 = Object.assign(base(), { manchete: 'Show', gancho: '', legenda: 'Segundo o g1, o show custou R$ 320 mil.' });
  assert.ok(/começa pela fonte/.test(r.travas(img, k3, c0).alertas.join()), 'sem gancho, o alerta continua');
});
t('cartão: resumo no topo, alerta por extenso, detalhes recolhidos e escapados', () => {
  const p = { formato: 'carrossel', nota: 8, titulo_curto: 'STF julga lei', noticia: { titulo: 'STF julga lei' } };
  const c = { status_atual: 'AINDA NÃO VALE', revisar_vespera: 'Conferir a data', afirmacoes: [{ texto: 'O STF julga a lei [1].' }] };
  const k = { cartao_tema: 'STF × Congresso', cartao_debate: 'Quem manda?', cartao_lado: 'O voto vale menos.', gancho: 'Congresso vota.', veredito: 'APROVÁVEL' };
  const cart = r.cartao(p, c, k, ['FONTE ÚNICA: fato x'], 'J1');
  assert.ok(cart.includes('📌 TEMA: STF × Congresso') && cart.includes('📰 O QUE ACONTECEU: O STF julga a lei.'), 'sem a IA, usa o 1º fato sem o [1]');
  assert.ok(cart.includes('Ainda não vale. Antes de publicar: conferir a data') && cart.includes('⚠️ FONTE ÚNICA: fato x'));
  const b = r.blocosDetalhes(cart, Array(300).fill('linha <a> & b').join('\n'));
  const visivel = x => x.replace(/<[^>]+>/g, '').replace(/&(lt|gt|amp);/g, '-');   // o Telegram conta o texto já sem as marcas
  assert.ok(b.length > 1 && b.every(x => visivel(x).length < 4096));
  assert.ok(b[0].startsWith('🐍 PAUTA J1') && b[0].includes('<blockquote expandable>linha &lt;a&gt; &amp; b'));
});
t('roteiro do Igor: formato pedido, texto exato, blocos pela linha em branco', () => {
  const R = require('./roteiro'), E = require('./encomenda');
  const pedido = E.limparPedido('roteiro youtube:\n# Abertura\nO governo gastou R$ 3 bilhões. E ninguém viu.\n\nVocê paga   a conta.\n\n# O caso\nA lei passou.');
  const rot = R.lerRoteiro(pedido);
  assert.strictEqual(rot.formato, 'youtube_longo');
  const e = R.esqueleto(rot.formato, rot.texto);
  assert.deepStrictEqual(e.roteiro.map(b => b.fala), ['O governo gastou R$ 3 bilhões. E ninguém viu.', 'Você paga a conta.', 'A lei passou.']);
  assert.deepStrictEqual(e.roteiro.map(b => b.capitulo || ''), ['Abertura', '', 'O caso']);
  assert.strictEqual(e.gancho, 'O governo gastou R$ 3 bilhões.');
  assert.strictEqual(R.lerRoteiro('roteiro O governo de novo.\nOutra linha').texto, 'O governo de novo.\nOutra linha', 'sem formato = reel com o texto todo');
  assert.strictEqual(R.lerRoteiro('roteiro carrossel: Título\ntexto').formato, 'carrossel');
  assert.deepStrictEqual(R.esqueleto('carrossel', 'Título 1\ntexto um\n\nTítulo 2').slides, [{ titulo: 'Título 1', texto: 'texto um' }, { titulo: 'Título 2', texto: '' }]);
  assert.strictEqual(R.lerRoteiro('Câmara aprova roteiro'), null);
  assert.strictEqual(E.limparPedido('Câmara  aprova\n taxa'), 'Câmara aprova taxa', 'pedido comum continua numa linha só');
});
// ---- métricas diárias: Facebook, TikTok/YouTube pelo Buffer e seguidores (04/12/2026)
const md = require('./metricas-diarias');
t('métricas diárias: acha os posts do Facebook e do Buffer publicados nos últimos 14 dias', () => {
  const agora = Date.parse('2026-12-04T23:00:00Z');
  const pautas = [
    { id: 'J1', status: 'publicado', formato: 'carrossel', pauta: { titulo_curto: 'T1' }, publicacao: { id: 'ig1', quando: '2026-12-03T15:00:44+0000',
      facebook: { id: 'pg_1', permalink: 'https://www.facebook.com/1/posts/1' }, buffer: [{ servico: 'tiktok', id: 'b1' }, { servico: 'youtube', erro: 'falhou' }] } },
    { id: 'J2', status: 'publicado', publicacao: { id: 'ig2', quando: '2026-12-04T15:00:00+0000', facebook: { erro: 'token de outra Página' } } },
    { id: 'J3', status: 'publicado', publicacao: { id: 'ig3', quando: '2026-12-04T15:00:00+0000', facebook: { id: '99', permalink: 'https://www.facebook.com/reel/99/' } } },
    { id: 'J4', status: 'publicado', publicacao: { id: 'ig4', quando: '2026-11-01T15:00:00+0000', facebook: { id: 'velho' } } },
    { id: 'J5', status: 'aprovado', publicacao: null },
  ];
  const ps = md.postsParaMedir(pautas, agora);
  assert.deepStrictEqual(ps.map(p => p.id + ':' + p.rede + ':' + p.post), ['J1:facebook:pg_1', 'J1:tiktok:b1', 'J3:facebook:99']);
  assert.strictEqual(ps[0].horas_no_ar, 32);
  assert.deepStrictEqual([ps[0].reel, ps[2].reel], [false, true]);
});
t('métricas diárias: números do Facebook e do Buffer viram os nomes da central', () => {
  assert.deepStrictEqual(md.numerosFacebook({ id: 'x', reactions: { summary: { total_count: 12 } }, comments: { summary: { total_count: 3 } }, shares: { count: 2 } },
    { post_impressions_unique: 400 }), { curtidas: 12, comentarios: 3, compartilhamentos: 2, alcance: 400 });
  assert.deepStrictEqual(md.numerosFacebook({ reactions: { summary: { total_count: 1 } }, shares: { count: 0 } }, { fb_reels_total_plays: 90 }),
    { curtidas: 1, compartilhamentos: 0, visualizacoes: 90 });
  // 05/12: comentários recusados pela Meta (#10) → vêm dos insights por tipo de ação (post comum e reel)
  assert.deepStrictEqual(md.numerosFacebook({ reactions: { summary: { total_count: 4 } }, shares: { count: 1 } }, {},
    { post_activity_by_action_type: { like: 4, comment: 2, share: 1 } }), { curtidas: 4, comentarios: 2, compartilhamentos: 1 });
  assert.deepStrictEqual(md.numerosFacebook({}, { blue_reels_play_count: 30 },
    { post_video_likes_by_reaction_type: { REACTION_LIKE: 2, REACTION_LOVE: 1 }, post_video_social_actions: { SHARE: 1, COMMENT: 3 } }),
    { curtidas: 3, comentarios: 3, compartilhamentos: 1, visualizacoes: 30 });
  assert.deepStrictEqual(md.numerosFacebook({}, {}, { post_activity_by_action_type: {} }), { curtidas: 0, comentarios: 0, compartilhamentos: 0 });
  assert.deepStrictEqual(md.numerosFacebook({}, {}, {}), {}, 'sem nada, não inventa zero');
  const b = md.numerosBuffer([{ name: 'Video Views', value: 142 }, { name: 'Reactions', value: 3 }, { name: 'Comments', value: 1 }, { name: 'Eng. Rate', value: 2.8 }]);
  assert.deepStrictEqual(b.numeros, { visualizacoes: 142, curtidas: 3, comentarios: 1 });
  assert.strictEqual(b.bruto['Eng. Rate'], 2.8);
});
t('métricas diárias: seguidores 1 vez por dia (data de Brasília) e canal do YouTube achado pelo nome', () => {
  assert.strictEqual(md.diaBR(new Date('2026-12-05T01:21:00Z')), '2026-12-04');
  assert.deepStrictEqual([...md.jaGravadas([{ dia: '2026-12-04', rede: 'facebook', n: 5 }, { dia: '2026-12-03', rede: 'instagram', n: 1 }], '2026-12-04')], ['facebook']);
  assert.deepStrictEqual([md.numero('15'), md.numero(0), md.numero(null), md.numero('x'), md.numero(-2)], [15, 0, null, null, null]);
  const pautas = [{ publicacao: { buffer: [{ servico: 'youtube', nome: 'Velho' }] } }, { publicacao: { buffer: [{ servico: 'youtube', nome: 'Jararaca Corporation', id: 'a' }] } }];
  assert.strictEqual(md.nomeYoutube(pautas), 'Jararaca Corporation');
  const canais = [{ service: 'youtube', name: 'Outro', serviceId: 'UCa' }, { service: 'youtube', name: 'Jararaca Corporation', serviceId: 'UCj' }];
  assert.strictEqual(md.canalYoutube(canais, 'Jararaca Corporation'), 'UCj');
  assert.strictEqual(md.canalYoutube(canais, ''), '', 'com 2 canais e sem nome, não chuta');
});
// ------------------------------------------------------------------ vigia de riscos (10/12/2026): dados/cotas.json
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const q = require('./cotas');
  t('cotas: soma o uso do dia, zera na hora certa e guarda quando acabou', () => {
    const agora = new Date('2026-12-10T15:00:00Z');
    const a = q.mesclar({}, { gemini: { usado: 3, esgotada_em: '2026-12-10T14:00:00.000Z', conta: 'gemini-def456' }, tavily: { usado: 2, conta: 'tavily-abc123' } }, null, agora);
    assert.strictEqual(a.atualizado_em, '2026-12-10T15:00:00.000Z');
    assert.deepStrictEqual(a.cotas.find(x => x.nome === 'Texto (Gemini)'), { nome: 'Texto (Gemini)', usado: 3, limite: null, unidade: 'pedidos',
      zera_em: '2026-12-11T08:00:00.000Z', esgotada_em: '2026-12-10T14:00:00.000Z', conta: 'gemini-def456' });
    assert.strictEqual(a.cotas.find(x => x.nome === 'Busca (Tavily)').zera_em, '2027-01-01T00:00:00.000Z');
    assert.ok(!a.cotas.find(x => x.nome === 'Voz (Gemini TTS)'), 'cota nunca usada não aparece');
    assert.deepStrictEqual(a.producao, { ultima_ok: null, falhas_seguidas: 0, ultimo_erro: '' });
    const b = q.mesclar(a, { gemini: { usado: 1 } }, null, new Date('2026-12-11T07:00:00Z'));
    assert.strictEqual(b.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 4, 'antes da meia-noite da Califórnia soma');
    const d = q.mesclar(b, { gemini: { usado: 1 } }, null, new Date('2026-12-11T09:00:00Z'));
    assert.strictEqual(d.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 1, 'depois zera');
    assert.strictEqual(d.cotas.find(x => x.nome === 'Busca (Tavily)').usado, 2, 'a Tavily só zera no dia 1º');
    assert.deepStrictEqual(q.somarUso({ gemini: { usado: 2, esgotada_em: null, conta: 'g-1' } }, { gemini: { usado: 3, esgotada_em: '2026-12-10T01:00:00Z' } }),
      { gemini: { usado: 5, esgotada_em: '2026-12-10T01:00:00Z', conta: 'g-1' } });
  });
  t('cotas: produção lida nas pautas (vale também o que o render remoto devolveu)', () => {
    const pautas = [
      { id: 'J261208-1', historico: [{ ts: '2026-12-08T10:00:00Z', acao: 'vídeo gerado (40 s, 6 telas, 14.7 MB)' }] },
      { id: 'J261209-1', historico: [{ ts: '2026-12-09T10:00:00Z', acao: 'arte falhou (1): Gemini TTS: HTTP 429' },
        { ts: '2026-12-09T12:00:00Z', acao: 'arte falhou (2): ffmpeg saiu com erro' }] },
      { id: 'J261207-1', historico: [{ ts: '2026-12-07T10:00:00Z', acao: 'arte falhou (1): x' }, { ts: '2026-12-07T09:00:00Z', acao: 'criado' }] },
    ];
    assert.deepStrictEqual(q.producaoDasPautas(pautas), { ultima_ok: '2026-12-08T10:00:00Z', falhas_seguidas: 2, ultimo_erro: 'J261209-1: ffmpeg saiu com erro' });
    pautas.push({ id: 'J261210-1', historico: [{ ts: '2026-12-10T08:00:00Z', acao: 'arte gerada (carrossel, 3 imagem(ns))' }] });
    assert.deepStrictEqual(q.producaoDasPautas(pautas), { ultima_ok: '2026-12-10T08:00:00Z', falhas_seguidas: 0, ultimo_erro: '' });
    assert.strictEqual(q.producaoDasPautas([{ historico: [{ acao: 'criado' }] }]), null);
    // só grava quando mudou algo (senão cada rodada dos cliques faria um commit)
    const ant = { producao: { ultima_ok: '2026-12-10T08:00:00Z', falhas_seguidas: 0, ultimo_erro: '' } };
    assert.strictEqual(q.mudou(ant, {}, q.producaoDasPautas(pautas)), false);
    assert.strictEqual(q.mudou(ant, { gemini: { usado: 1 } }, null), true);
    assert.strictEqual(q.mudou(ant, {}, { ultima_ok: '2026-12-10T08:00:00Z', falhas_seguidas: 1, ultimo_erro: 'x' }), true);
  });
  t('cotas: nunca grava chave (apelido da conta e erro limpo)', () => {
    const chave = 'AIzaSyD-exemploDeChaveFalsa1234567890abc';
    assert.match(q.apelido('gemini', chave), /^gemini-[0-9a-f]{6}$/);
    assert.strictEqual(q.apelido('gemini', chave), q.apelido('gemini', chave));
    assert.strictEqual(q.apelido('pixabay', ''), 'pixabay-sem-chave');
    const sujo = q.limparErro('falhou https://pixabay.com/api/?key=12345-abcdef&q=bode com ' + chave);
    assert.ok(!sujo.includes(chave) && !sujo.includes('12345-abcdef'), sujo);
    assert.ok(q.ehCotaDiariaGoogle('{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}'));
    assert.ok(!q.ehCotaDiariaGoogle('GenerateRequestsPerMinutePerProjectPerModel-FreeTier'));
  });
  t('cotas: a rodada guarda o uso no temporário e o --gravar monta dados/cotas.json (pasta de teste)', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cotas-'));
    const antes = Object.assign({}, q.CONFIG);
    try {
      Object.assign(q.CONFIG, { arquivo: path.join(pasta, 'dados', 'cotas.json'), rodada: path.join(pasta, '.cotas-rodada.json'), pautas: path.join(pasta, 'pautas'), ligado: true });
      fs.mkdirSync(q.CONFIG.pautas);
      assert.strictEqual(q.gravar(), null, 'nada usado e nenhuma pauta: não grava');
      q.contar('gemini', 2, 'gemini-abc123'); q.guardarRodada();
      q.contar('gemini', 1, 'gemini-abc123'); q.esgotou('voz', 'gemini-abc123', new Date('2026-12-10T12:00:00Z')); q.guardarRodada();
      fs.writeFileSync(path.join(q.CONFIG.pautas, 'J261210-1.json'), JSON.stringify({ id: 'J261210-1', historico: [{ ts: '2026-12-10T11:00:00Z', acao: 'arte falhou (1): sem foto' }] }));
      const novo = q.gravar(new Date('2026-12-10T12:00:01Z'));
      assert.strictEqual(novo.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 3);
      assert.strictEqual(novo.cotas.find(x => x.nome === 'Voz (Gemini TTS)').esgotada_em, '2026-12-10T12:00:00.000Z');
      assert.strictEqual(novo.producao.falhas_seguidas, 1);
      assert.ok(!fs.existsSync(q.CONFIG.rodada), 'o temporário some depois de gravar');
      assert.deepStrictEqual(JSON.parse(fs.readFileSync(q.CONFIG.arquivo, 'utf8')), novo);
      assert.strictEqual(q.gravar(new Date('2026-12-10T12:05:00Z')), null, 'rodada seguinte sem novidade: não grava');
    } finally { Object.assign(q.CONFIG, antes); fs.rmSync(pasta, { recursive: true, force: true }); }
  });
}
t('slides variados (v13.3): número do destaque e da capa passa pela trava de números checados', () => {
  const p = { formato: 'carrossel', titulo_curto: 'x', nota: 9, noticia: { titulo: 'Governo cria IOF', veiculo: 'g1', data: Date.now() } };
  const c = { afirmacoes: [{ texto: 'IOF de 5% sobre LCI', status: 'CONFIRMADO', fontes: [1], veiculos: ['g1'] }] };
  const slides = [1, 2, 3, 4, 5].map(i => ({ tipo: 'fato', titulo: 'Título ' + i, texto: 'Texto curto', visual: '' }));
  slides[0] = { tipo: 'numero', titulo: 'O número', texto: 'de IOF', destaque: '17%', visual: '' };
  const k = { gancho: 'Poupou?', legenda: 'Poupou? O Estado leva. Você concorda?', cta: 'Manda pra quem tem LCI', story: '', enquete: [], citacao_tipo: 'nenhuma', citacao: '', slides,
    capa: 'numero', capa_numero: 'R$ 90 bi', capa_numero_apoio: 'de arrecadação' };
  const al = r.travas(p, k, c).alertas.join(' | ');
  assert.ok(/17/.test(al) && /90/.test(al), 'número inventado no destaque e na capa vira alerta: ' + al);
});
t('1 vídeo por dia: só roda a rodada ligada no config; lista vazia ou errada não para o canal', () => {
  assert.ok(r.rodadaLigada('tarde', ['tarde']) && !r.rodadaLigada('manha', ['tarde']));
  assert.ok(r.rodadaLigada('manha', undefined) && r.rodadaLigada('tarde', []) && r.rodadaLigada('tarde', ['trade']));
  assert.ok(r.rodadaLigada('manha', ['manha', 'tarde']));
  assert.ok(r.rodadaLigada('tarde', r.cfg.rodadas), 'o config de verdade tem que deixar a rodada da tarde ligada');
});
t('rodadas na hora (v13.4): Worker dispara; cron atrasado do GitHub não roda; rodada não repete', () => {
  const ag = (o, r, iso, f) => r_ag(o, r, new Date(iso), f);
  const r_ag = r.rodadaAgendada;
  // Worker às 9h08 UTC (6h08 de Brasília): rodada da manhã do dia
  let a = ag('repository_dispatch', 'manha', '2026-12-11T09:08:20Z');
  assert.strictEqual(a.chave, '2026-12-11-manha'); assert.ok(!a.pular);
  // a reserva do GitHub chegando 13 h depois: não roda (era o que acontecia: notícia das 6h só à noite)
  a = ag('schedule', 'manha', '2026-12-11T22:44:00Z');
  assert.ok(/atrasado/.test(a.pular), 'reserva muito atrasada não roda');
  assert.ok(!r_ag('schedule', 'manha', new Date('2026-12-11T22:44:00Z'), {}, false).pular, 'Worker ainda não ligado: a reserva roda mesmo atrasada');
  // reserva com pouco atraso, mas o Worker já fez: não repete
  a = ag('schedule', 'manha', '2026-12-11T09:40:00Z', { '2026-12-11-manha': '2026-12-11T09:08:30Z' });
  assert.ok(/já foi feita/.test(a.pular));
  a = ag('schedule', 'manha', '2026-12-11T09:40:00Z', {});
  assert.ok(!a.pular, 'Worker falhou: a reserva no horário roda');
  // tarde (17h07 UTC) e manual (sempre roda, rodada pela hora)
  assert.strictEqual(ag('repository_dispatch', 'tarde', '2026-12-11T17:07:05Z').chave, '2026-12-11-tarde');
  a = ag('manual', '', '2026-12-11T19:00:00Z', { '2026-12-11-tarde': 'x' });
  assert.ok(!a.pular && a.rodada === 'tarde', 'manual roda mesmo com a rodada feita');
  // pouco depois da meia-noite UTC (21h de Brasília): a rodada da tarde é a do mesmo dia em Brasília
  assert.strictEqual(ag('schedule', 'tarde', '2026-12-12T00:30:00Z').chave, '2026-12-11-tarde');
  // especiais: o dia é o do horário marcado (23h07 UTC), não o da hora em que rodou
  const e = require('./especiais');
  const m = e.horarioMarcado(new Date('2026-12-09T07:37:00Z'));   // o especial de terça rodou quarta 4h37
  assert.ok(m.atrasoH > 8 && m.alvo.toISOString() === '2026-12-08T23:07:00.000Z');
  assert.strictEqual(e.tipoDeHoje(m.alvo), 'quanto_custa', 'terça');
  assert.ok(e.horarioMarcado(new Date('2026-12-10T23:07:40Z')).atrasoH < 0.1);
});
t('calendário fixo (v13.2): datas da semana entram na triagem como prioridade', () => {
  assert.ok(r.datasDoCalendario(new Date('2026-05-25T12:00:00Z')).some(x => /Imposto de Renda/.test(x)));
  assert.ok(r.datasDoCalendario(new Date('2026-05-25T12:00:00Z')).some(x => /Liberdade de Impostos/.test(x)));
  assert.ok(r.datasDoCalendario(new Date('2026-12-28T12:00:00Z')).some(x => /salário mínimo passa a valer/.test(x)), 'a semana olha para frente e vira o ano');
  assert.deepStrictEqual(r.datasDoCalendario(new Date('2026-10-10T12:00:00Z')), [], 'semana sem data: nada');
  const P = require('./prompts');
  assert.ok(/Diário Oficial/.test(P.SYS_TRIAGEM) && /Prometeu × Fez/.test(P.SYS_TRIAGEM));
});
t('rodadas (v13.1): tarde depois do meio-dia; dia de especial e Reels do dia contam certo', () => {
  assert.ok(!r.ehRodadaDaTarde(new Date('2026-12-10T09:08:00Z')) && r.ehRodadaDaTarde(new Date('2026-12-10T17:07:00Z')));
  const agora = new Date('2026-12-10T17:07:00Z');   // quinta 14h07 em Brasília
  const pautas = [
    { id: 'J261210-1', criado: '2026-12-10T09:20:00Z', formato: 'carrossel', status: 'aprovado' },
    { id: 'J261210-2', criado: '2026-12-10T09:30:00Z', formato: 'reel_narrado', status: 'descartado' },
    { id: 'J261209-1', criado: '2026-12-09T17:20:00Z', formato: 'reel_narrado', status: 'publicado' }];
  assert.deepStrictEqual(r.resumoDoDia(pautas, agora), { especial: false, reels: 0 });
  // especial que chegou ontem 20h07 e ainda espera o ✅: hoje é dia de especial (e ele é o Reel do dia)
  const esp = { id: 'J261209-3', especial: 'bote', formato: 'reel_narrado', criado: '2026-12-09T23:07:00Z', status: 'pendente' };
  assert.deepStrictEqual(r.resumoDoDia(pautas.concat(esp), agora), { especial: true, reels: 1 });
  assert.deepStrictEqual(r.resumoDoDia(pautas.concat(Object.assign({}, esp, { status: 'descartado' })), agora), { especial: false, reels: 0 });
  assert.strictEqual(r.resumoDoDia(pautas.concat(Object.assign({}, esp, { agendado: '2026-12-10T22:00:00.000Z', status: 'aprovado' })), agora).especial, true);
});
t('reel 3D (v14.0): cena fora do kit vira padrão; número fora dos fatos tira o objeto', () => {
  const r3 = require('./reel3d');
  const fatos = ['A alíquota é de 5% sobre a receita de quem fatura R$ 100 milhões.'];
  let x = r3.conferirCena({ cenario: 'praia', personagens: [{ cargo: 'rei', acao: 'dançar' }], objeto: { tipo: 'numero', texto: '5%' } }, fatos);
  assert.strictEqual(x.cena.cenario, 'congresso'); assert.strictEqual(x.cena.personagens[0].cargo, 'contribuinte'); assert.strictEqual(x.cena.personagens[0].acao, 'parado');
  assert.deepStrictEqual(x.cena.objeto, { tipo: 'numero', texto: '5%' });
  x = r3.conferirCena({ cenario: 'rua', personagens: [{ cargo: 'deputado', acao: 'apontar' }], objeto: { tipo: 'pilha', texto: 'R$ 200 MILHÕES' } }, fatos);
  assert.strictEqual(x.cena.objeto, null); assert.ok(x.avisos.some(a => /200/.test(a)));
  x = r3.conferirCena({ cenario: 'rua', personagens: [{ cargo: 'deputado' }], objeto: { tipo: 'repasse', texto: '5%' } }, fatos);
  assert.strictEqual(x.cena.objeto, null, 'repasse precisa de 2 personagens');
  x = r3.conferirCena({ objeto: { tipo: 'barras', itens: [{ rotulo: 'A', valor: 5, texto: '5%' }, { rotulo: 'B', valor: 100, texto: 'R$ 100 MI' }] } }, fatos);
  assert.strictEqual(x.cena.objeto.itens.length, 2);
  x = r3.conferirCena({}, fatos);
  assert.strictEqual(x.cena.personagens.length, 1, 'cena vazia ganha um contribuinte');
  assert.ok(/window.CENAS/.test(r3.montarHtml({ cenas: [], fala: [], duracao: 5 })));
  assert.ok(!/<\/script><b>/.test(r3.montarHtml({ cenas: [{ titulo: '</script><b>' }], fala: [], duracao: 5 })), 'texto da IA não fecha o <script>');
  assert.strictEqual(r3.conferirCena({ objeto: { tipo: 'pilha', texto: 'R$ 6.155' } }, ['projeto de lei 6.155/2026']).cena.objeto.texto, 'R$ 6.155', 'mesma leitura de número da trava');
  assert.ok(r3.conferirCena({ objeto: { tipo: 'numero', texto: '3x' } }, []).cena.objeto, 'número até 10 passa, como na trava do texto');
  // 18/12/2026 (J261217-3): pilha "R$ 0" saiu no vídeo
  for (const texto of ['R$ 0', 'R$ 0,00', '0%', 'MUITO DINHEIRO']) {
    x = r3.conferirCena({ personagens: [{ cargo: 'senador' }], objeto: { tipo: 'pilha', texto } }, fatos);
    assert.strictEqual(x.cena.objeto, null, texto + ' não pode virar placa'); assert.ok(x.avisos.some(a => /sem valor/.test(a)));
  }
  assert.ok(r3.conferirCena({ objeto: { tipo: 'pilha', texto: 'R$ 100 MILHÕES' } }, fatos).cena.objeto, 'valor dos fatos continua passando');
});
t('reel 3D (v14.0): a pauta decide (reel_3d auto/nunca/sempre) e as cenas passam pelas travas do texto', () => {
  const r3 = require('./reel3d');
  const cena = { cenario: 'rua', personagens: [{ cargo: 'contribuinte', acao: 'susto' }], objeto: { tipo: 'numero', texto: '5%' } };
  const p = { formato: 'reel_narrado', conteudo: { estilo_visual: '3d', roteiro: [{ fala: 'a', cena3d: cena }, { fala: 'b', cena3d: cena }, { fala: 'c' }] } };
  assert.strictEqual(r3.usar3d(p, { reel_3d: 'auto' }), true, '2 de 3 blocos com cena');
  assert.strictEqual(r3.usar3d(p, { reel_3d: 'nunca' }), false);
  assert.strictEqual(r3.usar3d(p, {}), false, 'sem config: desligado');
  assert.strictEqual(r3.usar3d(Object.assign({}, p, { formato: 'reel_trecho' }), { reel_3d: 'sempre' }), false, 'trecho real nunca vira 3D');
  assert.strictEqual(r3.usar3d({ formato: 'reel_narrado', conteudo: { estilo_visual: 'padrao', roteiro: p.conteudo.roteiro } }, { reel_3d: 'auto' }), false);
  assert.strictEqual(r3.usar3d({ formato: 'reel_narrado', conteudo: { estilo_visual: '3d', roteiro: [{ fala: 'a', cena3d: cena }, { fala: 'b' }, { fala: 'c' }] } }, { reel_3d: 'auto' }), false, 'poucas cenas');
  // v14.2 (20/12/2026): lugares e gestos novos; cenário fora da lista volta por sinônimo
  assert.strictEqual(r3.conferirCena({ cenario: 'STF', personagens: [{ cargo: 'juiz', acao: 'Pensar' }] }, []).cena.cenario, 'tribunal');
  assert.strictEqual(r3.conferirCena({ cenario: 'supermercado', personagens: [{ cargo: 'juiz', acao: 'pensar' }] }, []).cena.personagens[0].acao, 'pensar');
  assert.strictEqual(r3.conferirCena({ cenario: 'Posto de gasolina' }, []).cena.cenario, 'posto');
  ['hospital', 'escola', 'mercado', 'fabrica', 'casa'].forEach(c => assert.strictEqual(r3.conferirCena({ cenario: c }, []).cena.cenario, c));
  const kit = require('fs').readFileSync(require('path').join(__dirname, 'templates', 'reel3d-kit.js'), 'utf8');
  r3.CENARIOS.forEach(c => assert.ok(new RegExp('\\n    ' + c + '\\(g\\) \\{').test(kit), 'o kit desenha o cenário ' + c));
  r3.ACOES.filter(a => a !== 'parado').forEach(a => assert.ok(kit.includes("acao === '" + a + "'"), 'o kit anima o gesto ' + a));
  r3.CAMERAS.filter(c => c !== 'lateral').forEach(c => assert.ok(kit.includes("tipo === '" + c + "'"), 'o kit tem a câmera ' + c));
  // câmera, entrada e clima: sorteados pelo ID, iguais se refeitos, sem repetir em cenas seguidas; pessoa real não cai do céu
  const mk = () => [0, 1, 2, 3, 4].map(i => ({ personagens: [{ cargo: 'deputado', pessoa: i === 2 ? 'Fulano' : undefined }] })).concat([{ final: true }]);
  const v1 = mk(), v2 = mk(), clima = r3.variarCenas(v1, 'J261220-3'); r3.variarCenas(v2, 'J261220-3');
  assert.ok(r3.CLIMAS.includes(clima));
  assert.deepStrictEqual(v1, v2, 'mesmo ID, mesmo sorteio');
  assert.strictEqual(v1[0].camera, 'abertura'); assert.ok(!v1[5].camera, 'cartão final fica de fora');
  for (let i = 1; i < 5; i++) { assert.notStrictEqual(v1[i].camera, v1[i - 1].camera); assert.notStrictEqual(v1[i].entrada, v1[i - 1].entrada); }
  assert.notStrictEqual(v1[2].entrada, 'cair');
  const ids = ['J261220-1', 'J261220-2', 'J261220-4', 'J261220-5', 'J261220-6'].map(id => { const v = mk(); r3.variarCenas(v, id); return v.map(c => c.camera).join(); });
  assert.ok(new Set(ids).size >= 4, 'pautas diferentes, câmeras diferentes');
  assert.ok(/window.CLIMA = "noite"/.test(r3.montarHtml({ cenas: [], fala: [], duracao: 5, clima: 'noite' })));
  assert.ok(/window.CLIMA = "dia"/.test(r3.montarHtml({ cenas: [], fala: [], duracao: 5, clima: '"><script>' })), 'clima fora da lista vira dia');
  assert.ok(/vídeo repetitivo/.test(r3.resumoCenas([1, 2, 3].map(() => ({ cena3d: { cenario: 'plenario', personagens: [{ cargo: 'deputado', acao: 'falar' }] } })), [])[0]));
  assert.ok(!/repetitivo/.test(r3.resumoCenas(['plenario', 'mercado', 'casa'].map(c => ({ cena3d: { cenario: c, personagens: [{ cargo: 'deputado', acao: 'falar' }] } })), []).join()));
  // 15/12/2026: sem o campo obrigatório a IA deixava 'estilo_visual' de fora e o auto nunca escolhia o 3D
  const sch = require('./diario').schemaConteudo({ formato: 'reel_narrado' });
  assert.ok(sch.required.includes('estilo_visual'), 'reel exige estilo_visual');
  // 20/12/2026: o vídeo longo sem cena3d/slides/minItems 14 — o esquema pesado dava HTTP 400 "too many states" no Gemini
  const schL = require('./diario').schemaConteudo({ formato: 'youtube_longo' });
  assert.ok(!schL.properties.roteiro.items.properties.cena3d && !schL.properties.slides && schL.properties.roteiro.minItems === 3, 'vídeo longo com esquema leve');
  assert.ok(schL.properties.roteiro.items.properties.capitulo && schL.required.includes('titulo_youtube'));
  assert.ok(sch.properties.roteiro.items.properties.cena3d, 'o reel continua com cena3d');
  const c3 = sch.properties.roteiro.items.properties.cena3d;
  assert.ok(!c3.properties.cenario.enum && !c3.properties.personagens.items.properties.acao.enum, 'cenário e gesto sem lista fechada no esquema (pesa no Gemini)');
  assert.ok(/rua · contribuinte susto · numero "5%"/.test(r3.resumoCenas([{ cena3d: cena }], [])[0]));
  // o número escrito numa placa 3D passa pela trava "número que não está nos fatos" do texto
  const k = { roteiro: [{ fala: 'x', tela: 'OI', cena3d: { cenario: 'rua', personagens: [], objeto: { tipo: 'pilha', texto: 'R$ 999 MILHÕES' } } }] };
  const esc = r.textosDoPost({ formato: 'reel_narrado' }, k).escritos;
  assert.ok(esc.includes('R$ 999 MILHÕES'));
});
t('caricaturas (v14.1): só quem está nos fatos, gesto neutro, sem repasse, nome sempre, aparência só aprovada e fora da eleição', () => {
  const r3 = require('./reel3d');
  const cad = [{ nome: 'Luiz Inácio Lula da Silva', apelidos: ['Lula'], etiqueta: 'LULA', cargo: 'presidente', aprovado: true, aparencia: { barba: 'cheia' } },
    { nome: 'Fulano de Tal', etiqueta: 'FULANO', aprovado: false, aparencia: { forma: 'calvo' } }];
  const pauta = { checagem: { afirmacoes: [{ texto: 'O governo do presidente Luiz Inácio Lula da Silva propôs taxa de 5%; o deputado Paulo Pimenta e Fulano de Tal assinaram.' }] }, pauta: { noticia: { titulo: '' } } };
  const fora = new Date('2026-12-11T12:00:00Z'), campanha = new Date('2028-09-10T12:00:00Z');
  const ctx = r3.contextoDaPauta(pauta, { caricaturas: cad }, fora);
  let x = r3.conferirCena({ cenario: 'plenario', personagens: [{ cargo: 'deputado', acao: 'comemorar', pessoa: 'Lula' }] }, ctx.numeros, ctx);
  assert.deepStrictEqual([x.cena.personagens[0].etiqueta, x.cena.personagens[0].acao, x.cena.personagens[0].cargo], ['LULA', 'parado', 'presidente']);
  assert.ok(x.cena.personagens[0].aparencia, 'aprovado e fora da eleição: caricatura');
  x = r3.conferirCena({ personagens: [{ cargo: 'deputado', acao: 'apontar', pessoa: 'Paulo Pimenta' }] }, ctx.numeros, ctx);
  assert.deepStrictEqual([x.cena.personagens[0].etiqueta, !!x.cena.personagens[0].aparencia, x.cena.personagens[0].acao], ['PIMENTA', false, 'apontar'], 'fora do cadastro: genérico com nome');
  x = r3.conferirCena({ personagens: [{ cargo: 'deputado', acao: 'parado', pessoa: 'Beltrano Silva' }] }, ctx.numeros, ctx);
  assert.ok(!x.cena.personagens[0].etiqueta && !x.cena.personagens[0].pessoa && x.avisos.some(a => /não está nos fatos/.test(a)), 'quem não está nos fatos não ganha nome');
  x = r3.conferirCena({ personagens: [{ cargo: 'deputado', acao: 'parado', pessoa: 'Fulano de Tal' }] }, ctx.numeros, ctx);
  assert.ok(x.cena.personagens[0].etiqueta === 'FULANO' && !x.cena.personagens[0].aparencia, 'aparência não aprovada: só o nome');
  x = r3.conferirCena({ personagens: [{ cargo: 'executivo', acao: 'segurar' }, { cargo: 'deputado', acao: 'parado', pessoa: 'Lula' }], objeto: { tipo: 'repasse', de: 0, para: 1, texto: '5%' } }, ctx.numeros, ctx);
  assert.strictEqual(x.cena.objeto, null, 'sem repasse com pessoa real');
  const ctxE = r3.contextoDaPauta(pauta, { caricaturas: cad }, campanha);
  x = r3.conferirCena({ personagens: [{ cargo: 'deputado', acao: 'parado', pessoa: 'Lula' }] }, ctxE.numeros, ctxE);
  assert.ok(x.cena.personagens[0].etiqueta === 'LULA' && !x.cena.personagens[0].aparencia, 'período eleitoral: só o nome');
  assert.strictEqual(r3.periodoEleitoral(new Date('2027-09-10T12:00:00Z')), false, 'ano ímpar não tem eleição');
  assert.strictEqual(r3.periodoEleitoral(fora, { caricaturas_pausadas: true }), true);
  const ctxD = r3.contextoDaPauta(pauta, { caricaturas: cad, reel_caricaturas: false }, fora);
  x = r3.conferirCena({ personagens: [{ cargo: 'deputado', acao: 'parado', pessoa: 'Lula' }] }, ctxD.numeros, ctxD);
  assert.ok(!x.cena.personagens[0].etiqueta, 'desligadas no config: genérico');
  assert.ok(/👤 LULA \(caricatura\) parado/.test(r3.resumoCenas([{ cena3d: { cenario: 'rua', personagens: [{ cargo: 'presidente', acao: 'falar', pessoa: 'Lula' }] } }], ctx.numeros, ctx)[0]));
});
t('hospedar: 403 de "rule timeout" do GitHub é passageiro (tenta de novo), 403 de permissão não', () => {
  const h = require('./hospedar');
  assert.ok(h.passageiro(403, 'The rule did not run because of a timeout.'));
  assert.ok(h.passageiro(502, ''));
  assert.ok(!h.passageiro(403, 'Resource not accessible by personal access token'));
  assert.ok(!h.passageiro(404, 'Not Found'));
});
// 20/12/2026 (J261220-2): o upload do vídeo longo caiu num 403 passageiro e o robô culpou o token
(async () => {
  const h = require('./hospedar'), fetch0 = global.fetch, pat0 = process.env.JARARACA_PAT;
  process.env.JARARACA_PAT = 'x'; h.github.espera = 0;
  try {
    let n1 = 0;
    global.fetch = async () => (++n1 < 3 ? { ok: false, status: 403, json: async () => ({ message: 'The rule did not run because of a timeout.' }) } : { ok: true, status: 200, json: async () => ({ ok: 1 }) });
    assert.deepStrictEqual(await h.github('PUT', '/x', {}), { ok: 1 }); assert.strictEqual(n1, 3);
    let n2 = 0;
    global.fetch = async () => { n2++; return { ok: false, status: 403, json: async () => ({ message: 'Resource not accessible' }) }; };
    await assert.rejects(h.github('PUT', '/x', {}), /permissão de ESCRITA/); assert.strictEqual(n2, 1, '403 de permissão não insiste');
    global.fetch = async () => ({ ok: false, status: 403, json: async () => ({ message: 'The rule did not run because of a timeout.' }) });
    await assert.rejects(h.github('PUT', '/x', {}), /passageira do GitHub/);
    console.log('✅ hospedar: tenta de novo no 403 passageiro e só culpa o token no 403 de verdade');
    // render remoto: com MIDIA_DIR, o arquivo vai por git push na cópia do repositório de mídia (sem a API)
    const os = require('os'), fs = require('fs'), path = require('path'), cp = require('child_process');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-')), remoto = path.join(tmp, 'remoto.git'), copia = path.join(tmp, 'copia');
    const g = (d, ...a) => cp.execFileSync('git', ['-C', d, ...a], { encoding: 'utf8' });
    cp.execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remoto]);
    cp.execFileSync('git', ['clone', '-q', remoto, copia]);
    g(copia, 'config', 'user.email', 't@t'); g(copia, 'config', 'user.name', 't'); g(copia, 'commit', '-q', '--allow-empty', '-m', 'i'); g(copia, 'push', '-q', 'origin', 'HEAD:main');
    const arq = path.join(tmp, 'v.mp4'); fs.writeFileSync(arq, 'video');
    process.env.MIDIA_DIR = copia; global.fetch = async () => { throw new Error('não devia chamar a API'); };
    const url = await h.subir(arq, 'posts/J1/longo.mp4');
    assert.ok(/\/jararaca-midia\/main\/posts\/J1\/longo\.mp4$/.test(url));
    assert.strictEqual(cp.execFileSync('git', ['--git-dir', remoto, 'show', 'main:posts/J1/longo.mp4'], { encoding: 'utf8' }), 'video', 'o arquivo chegou ao repositório');
    // Reel grande demais para a API (J261230-51): cópia temporária + git push, sem a API e sem deixar o token no ambiente
    delete process.env.MIDIA_DIR;
    const grande = path.join(tmp, 'grande.mp4'); fs.writeFileSync(grande, Buffer.alloc(h.LIMITE_API + 1, 7));
    // o endereço do GitHub é trocado pelo repositório local só neste teste
    const cfg = path.join(tmp, 'gitconfig'), cfg0 = process.env.GIT_CONFIG_GLOBAL;
    fs.writeFileSync(cfg, '[url "' + remoto.replace(/\\/g, '/') + '"]\n\tinsteadOf = ' + h.urlRepo() + '\n');
    process.env.GIT_CONFIG_GLOBAL = cfg;
    try { assert.ok(/posts\/J2\/reel\.mp4$/.test(await h.subir(grande, 'posts/J2/reel.mp4'))); }
    finally { if (cfg0 === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = cfg0; }
    const noRemoto = p => Number(cp.execFileSync('git', ['--git-dir', remoto, 'cat-file', '-s', 'main:' + p], { encoding: 'utf8' }));
    assert.strictEqual(noRemoto('posts/J2/reel.mp4'), h.LIMITE_API + 1);
    assert.strictEqual(noRemoto('posts/J1/longo.mp4'), 5, 'o que já estava no repositório continua lá');
    assert.strictEqual(process.env.GIT_CONFIG_VALUE_0, undefined);
    console.log('✅ hospedar: vídeo acima do limite da API sobe por git push numa cópia temporária');
    process.env.MIDIA_DIR = copia;
    // reserva: push recusado → cai na API
    fs.rmSync(remoto, { recursive: true, force: true });
    let api = 0; global.fetch = async (u, o) => { api++; return { ok: true, status: 200, json: async () => (o && o.method === 'GET' ? {} : { ok: 1 }) }; };
    fs.writeFileSync(arq, 'video 2');
    const url2 = await h.subir(arq, 'posts/J1/longo.mp4');
    assert.ok(/posts\/J1\/longo\.mp4$/.test(url2)); assert.ok(api >= 1, 'sem push, subiu pela API');
    delete process.env.MIDIA_DIR; fs.rmSync(tmp, { recursive: true, force: true });
    console.log('✅ hospedar: no render remoto o arquivo sobe por git push, sem a API (e cai na API se o push falhar)');
  } catch (e) { console.error('❌ hospedar (assíncrono):', e.message); process.exitCode = 1; }
  finally { global.fetch = fetch0; if (pat0 === undefined) delete process.env.JARARACA_PAT; else process.env.JARARACA_PAT = pat0; h.github.espera = 20000; }
})();
console.log('\n' + n + ' testes passaram.');
require('./teste-redator');   // redator final (29/12/2026)
