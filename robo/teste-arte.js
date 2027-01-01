// Testes da Fase 3 (montagem das artes) — não usa internet nem Chrome. Rodar: npm test
const assert = require('assert');
require('./cotas').CONFIG.ligado = false;   // os testes nunca mexem no dados/cotas.json de verdade
require('./cta').definir('');   // os testes antigos usam o CTA da IA; o CTA fixo tem teste próprio
const a = require('./arte');
let n = 0; const t = (nome, f) => { f(); n++; console.log('✅ ' + nome); };

// ------------------------------------------------------------------ cenas criadas pela fala (24/12/2026): bonecos, palco e peças 3D
{
  const d = require('./encena/diretor'), est = require('./estilos'), assertC = require('assert');
  const ITENS = [{ fala: 'O salário mínimo sobe para 1.743 reais em janeiro.', tela: 'Salário *sobe*' }, { fala: 'O Flamengo venceu o Santos por 3 a 2 no estádio.', tela: 'Virada' }];
  t('cenas: texto na tela só se estiver no roteiro, e com o acento do roteiro', () => {
    assertC.strictEqual(d.textoDito('SALARIO', ITENS[0], 12), 'Salário'); assertC.strictEqual(d.textoDito('1.743', ITENS[0], 12), '1.743');
    assertC.strictEqual(d.textoDito('salário dobra', ITENS[0], 20), ''); assertC.strictEqual(d.conferirBonecos({ lugar: 'rua', placa: 'GOLPE' }, ITENS[0]).placa, '');
  });
  t('cenas: placar só com times e resultado ditos na fala, na ordem certa', () => {
    const r = d.conferirPecas({ peca: 'placar', lado_a: 'Santos', lado_b: 'Flamengo' }, ITENS[1]);
    assertC.deepStrictEqual([r.casa, r.fora, r.gols[0]], ['FLAMENGO', 'SANTOS', [0, 3, 2]]);
    assertC.strictEqual(d.conferirPecas({ peca: 'placar', lado_a: 'Santos', lado_b: 'Flamengo' }, { fala: 'Ontem o Flamengo perdeu do Santos por 3 a 2.', tela: 'Derrota' }).peca, 'painel');
    assertC.strictEqual(d.conferirPecas({ peca: 'placar', lado_a: 'salário', lado_b: 'janeiro' }, ITENS[0]).peca, 'painel');
  });
  t('cenas: a balança fica equilibrada no canal que não toma partido', () => {
    const it = { fala: 'Você reclama ou aguenta?', tela: '' }, r = { peca: 'balanca', lado_a: 'reclama', lado_b: 'aguenta', pesa: 'a' };
    assertC.strictEqual(d.conferirPecas(r, it, { neutro: true }).pesos, 3); assertC.deepStrictEqual(d.conferirPecas(r, it).pesos, [4, 2]);
  });
  t('cenas: tudo que o diretor pode pedir existe no desenho, e as figuras existem', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, 'encena', 'bonecos.js'), 'utf8'), palco = require('fs').readFileSync(require('path').join(__dirname, 'encena', 'palco.js'), 'utf8'), kit = require('fs').readFileSync(require('path').join(__dirname, 'encena', 'pecas3d.js'), 'utf8');
    d.LUGARES.concat(d.PAPEIS, d.ACOES, d.HUMORES).forEach(x => assertC.ok(new RegExp('\\b' + x + ':').test(src), x));
    d.CENARIOS.forEach(x => assertC.ok(new RegExp('\\b' + x + ':').test(palco), x)); d.PECAS.forEach(x => assertC.ok(kit.includes('CENAS.' + x + ' ='), x));
    const lugares = src.slice(src.indexOf('const LUGARES')), pecas = [...lugares.matchAll(/tem: \[([^\]]+)\]/g)].flatMap(m => m[1].replace(/'/g, '').split(', ')); pecas.forEach(x => assertC.ok(new RegExp('\\b' + x + '\\(G\\)').test(src), x));
    d.PISTAS.concat([[0, 'rua', 'dia', 'pessoa', 'speech-balloon'], [0, 'rua', 'dia', 'pessoa', 'eyes'], [0, 'rua', 'dia', 'pessoa', 'megaphone'], [0, 'rua', 'dia', 'pessoa', 'newspaper']]).forEach(x => {   // a reserva só pode usar o que existe
      assertC.ok(d.LUGARES.includes(x[1]) && d.CENARIOS.includes(x[2]) && d.PAPEIS.includes(x[3]), String(x)); assertC.strictEqual(d.acharFigura(x[4]), x[4]); });
    ['', 'oi', 'a burocracia quer controlar a sua tela'].forEach(fala => assertC.ok(d.conferirPalco(null, { fala, tela: '' }, 7).elementos.length, fala));
    ['money-bag', 'soccer-ball', 'octopus', 'red-heart'].forEach(x => assertC.strictEqual(d.acharFigura(x), x)); assertC.strictEqual(d.acharFigura('constructor'), '');
  });
  t('cenas: não entram em notícia triste nem quando o editor mandou refazer; a abertura começa do 1º quadro', () => {
    const cfg = { estilos: { ativo: true, lista: ['natural', 'bonecos', 'palco', 'pecas3d'] } };
    for (let i = 0; i < 12; i++) assertC.strictEqual(est.escolher(cfg, { id: 'T' + i, texto: 'Incêndio deixa dois mortos' }), 'natural');
    assertC.strictEqual(est.decidir(cfg, { id: 'P', estilo: 'bonecos', roteiro: {}, revisor_video: { refeitos: 1 } }, '/nao-existe'), 'natural');
    for (let i = 0; i < 12; i++) assertC.strictEqual(est.escolher(cfg, { capa: true, id: 'T' + i, texto: 'dólar cai' }), 'natural', 'na capa do Jararaca o título fica no meio');
    assertC.strictEqual(est.inicioDaSequencia('gancho', { laco: 60, inteira: true }, 0), 0);
  });
}
async function testeCenasSemIA() {
  const d = require('./encena/diretor'), assertC = require('assert'), ITENS = [{ fala: 'O salário mínimo sobe para 1.743 reais em janeiro.', tela: 'Salário *sobe*' }, { fala: 'O Flamengo venceu o Santos por 3 a 2 no estádio.', tela: 'Virada' }];
    for (const ia of [null, async () => { throw new Error('fora do ar'); }, async () => ({ partes: [{ lugar: 'xis', pessoas: 'oi' }, null] })]) {
      const b = await d.receitas('bonecos', ITENS, { id: 'P1', ia }), p = await d.receitas('palco', ITENS, { id: 'P1', ia }), k = await d.receitas('pecas3d', ITENS, { id: 'P1', ia });
      assertC.deepStrictEqual(b.map(r => r.lugar), ['escritorio', 'estadio']); assertC.ok(b.every(r => r.pessoas.length + r.objetos.length));
      assertC.ok(p.every(r => r.elementos.length && r.elementos[0].entra === 'ja_esta')); assertC.notStrictEqual(p[0].elementos[0].peca, p[1].elementos[0].peca);
      assertC.ok(k.every(r => r.peca === 'painel' && r.linhas.every(l => l.length <= 9)));
    }
  console.log('✅ cenas: sem IA (ou com a IA fora do ar) a cena sai das palavras da fala, e dois assuntos dão cenas diferentes');
}
testeCenasSemIA().catch(e => { console.error('❌ cenas:', e.message); process.exitCode = 1; });

// ------------------------------------------------------------------ estilos visuais (24/12/2026)
{
  const est = require('./estilos'), assertE = require('assert');
  const cfgE = { estilos: { ativo: true, lista: ['natural', 'jornal', 'cordel', 'pixel', 'papel3d'], folga_papel3d_min: 90 } };
  t('estilos: o rodízio só repete depois de passar por todos', () => {
    const lista = ['a', 'b', 'c', 'd'], usados = [];
    for (let i = 0; i < 8; i++) { const e = est.rodizio(lista, usados, 'P' + i); assertE.ok(!usados.slice(0, 3).includes(e), e + ' repetiu cedo'); usados.unshift(e); }
    assertE.strictEqual(new Set(usados.slice(0, 4)).size, 4);
  });
  t('estilos: notícia triste só leva estilo sóbrio, e desligado é sempre natural', () => {
    for (let i = 0; i < 20; i++) assertE.ok(['natural', 'jornal'].includes(est.escolher(cfgE, { id: 'P' + i, texto: 'Acidente deixa dois mortos na estrada' })));
    for (let i = 0; i < 20; i++) assertE.strictEqual(est.escolher({ estilos: { ativo: false, lista: ['pixel'] } }, { id: 'P' + i, texto: 'x' }), 'natural');
  });
  t('estilos: assunto sério (violência, crime, doença, preconceito, desaparecimento, demissão em massa, fome) só leva estilo sóbrio', () => {
    for (const x of ['Homem é baleado no Rio', 'Tiroteio deixa feridos', 'Violência contra a mulher cresce', 'Casos de câncer aumentam', 'Jogador sofre racismo', 'Criança desaparecida', 'Agressão em escola',
      'Empresa demite mil pessoas', 'Fome avança no país', 'Epidemia de dengue', 'Prisão por tráfico', 'Ex-prefeito é preso em Goiás', 'Jovem morre em acidente']) {
      assertE.ok(est.assuntoSerio(x), 'escapou: ' + x);
      for (let i = 0; i < 10; i++) assertE.ok(['natural', 'jornal'].includes(est.escolher({ estilos: { ativo: true, lista: ['bonecos', 'natural', 'quadrinho', 'jornal', 'palco'] } }, { id: 'P' + i, texto: x })));
    }
    for (const x of ['O goleiro cobra o tiro de meta', 'As cabras são presas fáceis para o leão', 'Técnico demitido após a derrota', 'Plantas utilizam a luz', 'O gasto do Senado subiu', 'Remédio para prisão de ventre', ''])
      assertE.ok(!est.assuntoSerio(x), 'barrou à toa: ' + x);
  });
  t('estilos: foto de agência de notícias nunca é redesenhada', () => {
    assertE.strictEqual(est.podeAdaptar({ banco: 'agencias' }), false);
    assertE.strictEqual(est.podeAdaptar({ banco: 'wikimedia' }), true);
    assertE.strictEqual(est.podeAdaptar(null), false);
  });
  t('estilos: o cenário do papel 3D sai do assunto e o crédito avisa que a imagem foi adaptada', () => {
    const { cenarioDe } = require('./papel3d/papel3d');
    assertE.strictEqual(cenarioDe('Flamengo vence no estádio'), 'estadio');
    assertE.strictEqual(cenarioDe('Dólar cai e juros sobem'), 'dinheiro');
    assertE.strictEqual(cenarioDe('Salário mínimo sobe em janeiro'), 'dinheiro');   // já caiu no mar: "salá" + "rio"
    assertE.strictEqual(cenarioDe('Navio encalha na praia'), 'mar');
    assertE.ok(/imagem adaptada/.test(est.creditoModificado('Autor / CC BY 4.0')));
    assertE.ok(!est.creditoModificado(''));
  });
  t('estilos: a capa do vídeo já começa com a imagem pronta', () => {
    assertE.strictEqual(est.inicioDaSequencia('gancho', { laco: 12, quadros_fps: 12 }, 0), -1);
    assertE.strictEqual(est.inicioDaSequencia('cena', { laco: 12, quadros_fps: 12 }, 3), 3);
  });
  t('estilos: o render remoto devolve o estilo usado, para o rodízio não repetir', () => {
    const { juntarComOMain } = require('./render-remoto');
    const volta = juntarComOMain({ id: 'J1', versao: 1, status: 'aprovado', arte: { arquivos: [] }, estilo_reel: 'cordel', historico: [] }, { id: 'J1', versao: 1, status: 'aprovado', historico: [] });
    assertE.strictEqual(volta.estilo_reel, 'cordel');
  });
}

const base = extra => Object.assign({
  id: 'J261112-2', status: 'aprovado', formato: 'imagem', criado: '2026-11-12T10:31:00Z',
  pauta: { titulo_curto: 'TJMT regulamenta auxilio-saude', nota: 9, tema_manual: 'Gastos publicos',
    noticia: { titulo: 'TJMT regulamenta auxílio-saúde', veiculo: 'VG Notícias', data: '2026-11-12' } },
  checagem: { afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 2], veiculos: ['vgnoticias.com.br', 'fatosdematogrosso.com.br'] }], status_atual: 'EM VIGOR' },
  conteudo: { gancho: 'A saúde deles é VIP. A sua, na fila.', manchete: 'Auxílio-saúde de até R$ 6,2 mil para juízes',
    subtitulo: 'Benesse paga com o seu imposto.', citacao_tipo: 'nenhuma', citacao: '', incoerencia_tipo: 'não se aplica', cta: 'Manda pro amigo que paga imposto pra luxo de juiz.' },
  historico: []
}, extra || {});

t('valor: acha dinheiro, percentual e quantidade', () => {
  assert.strictEqual(a.extrairValor(['Auxílio de R$ 6,2 mil para juízes']), 'R$ 6,2 MIL');
  assert.strictEqual(a.extrairValor(['alíquota sobe para 30% em janeiro']), '30%');
  assert.strictEqual(a.extrairValor(['prédio de 9.908 mil metros']), '9.908 MIL');
  assert.strictEqual(a.extrairValor(['sem número nenhum aqui']), null);
});
t('variante: número quando há valor checado', () => { assert.strictEqual(a.escolherVariante(base()), 'numero'); });
t('variante: frase quando não há número nem citação', () => {
  const p = base(); p.conteudo.manchete = 'O decreto vale mais que a escritura'; p.conteudo.subtitulo = 'Desapropriação em BH'; p.conteudo.gancho = 'A caneta virou escritura';
  assert.strictEqual(a.escolherVariante(p), 'frase');
});
t('variante: contraste exige incoerência COM lado A e lado B', () => {
  const p = base(); p.conteudo.incoerencia_tipo = 'defendeu X e votou Y';
  assert.strictEqual(a.escolherVariante(p), 'numero');   // sem lado_a/lado_b não vira contraste
  p.checagem.lado_a = 'Discursou contra penduricalhos (2024)'; p.checagem.lado_b = 'Votou a favor do auxílio (2026)';
  assert.strictEqual(a.escolherVariante(p), 'contraste');
});
t('variante: citação NUNCA sai sozinha, só quando pedida', () => {
  const p = base(); p.conteudo.manchete = 'Propriedade é liberdade'; p.conteudo.subtitulo = ''; p.conteudo.gancho = 'Sem Estado no quintal';
  p.conteudo.citacao_tipo = 'literal'; p.conteudo.citacao = '"A propriedade privada gera um universo livre do Estado." — Ludwig von Mises, Liberalismo';
  assert.strictEqual(a.escolherVariante(p), 'frase');
  assert.strictEqual(a.montarArtes(p, 'citacao').variante, 'citacao');
});
t('citação: separa texto, autor e obra', () => {
  const q = a.partirCitacao('"A propriedade privada gera um universo livre do Estado." — Ludwig von Mises, Liberalismo');
  assert.strictEqual(q.autor, 'Ludwig von Mises'); assert.strictEqual(q.obra, 'Liberalismo');
  assert.ok(q.texto.startsWith('A propriedade'));
});
t('frase: destaca o fim em amarelo', () => {
  const f = a.partirFrase('O direito de propriedade durou até o Estado querer a chave.');
  assert.strictEqual(f.fim, 'a chave'); assert.ok(f.inicio.endsWith('querer'));
});
t('rodapé: veículos do fato central + data', () => {
  assert.strictEqual(a.rodapeDe(base()), 'Fonte: vgnoticias.com.br, fatosdematogrosso.com.br · 12/11/2026');
  const sem = base(); sem.checagem.afirmacoes[0].veiculos = [];
  assert.strictEqual(a.rodapeDe(sem), '12/11/2026', 'sem veículo, nunca "Fonte: —"');
  sem.conteudo.roteiro = [{ fala: 'x', recortes: [{ veiculo: 'O Povo', data: '11/05/2021', trecho: 'y' }] }];
  assert.strictEqual(a.rodapeDe(sem), 'Fontes: nos recortes do vídeo');
});
t('imagem única: monta 1 página com o valor e sem {{sobras}}', () => {
  const r = a.montarArtes(base());
  assert.strictEqual(r.variante, 'numero'); assert.strictEqual(r.paginas.length, 1);
  assert.ok(/R\$ 6,2 MIL/i.test(r.paginas[0].html));
  assert.ok(r.paginas[0].html.includes('Gastos publicos'));
  assert.ok(!/\{\{/.test(r.paginas[0].html), 'sobrou lacuna sem preencher');
});
t('imagem única: número que já está no título não se repete', () => {
  const p = base(); p.conteudo.manchete = 'Água mineral com 10,5% de imposto'; p.conteudo.subtitulo = 'A partir de janeiro de 2027.';
  const html = a.montarArtes(p).paginas[0].html;
  assert.strictEqual(html.split('10,5%').length - 1, 1, 'o 10,5% saiu duas vezes');
  assert.ok(html.includes('<span class="amarelo">10,5%</span>'), 'o número no título fica em amarelo');
  assert.ok(!/\{\{/.test(html));
  assert.deepStrictEqual(a.valorNoTexto('Auxílio de R$ 6,2 mil', 'R$ 6,2 MIL'), { ini: 11, fim: 21 });
  assert.strictEqual(a.valorNoTexto('alta de 110,5%', '10,5%'), null, 'pedaço de outro número não conta');
  // título sem o número: continua o número gigante embaixo
  const p2 = base(); p2.conteudo.manchete = 'Juízes ganham auxílio-saúde'; p2.conteudo.subtitulo = 'Até R$ 6,2 mil por mês.';
  const h2 = a.montarArtes(p2).paginas[0].html;
  assert.ok(h2.includes('>R$ 6,2 MIL</div>') && h2.includes('JUÍZES') === false && h2.includes('Juízes ganham'));
});
t('imagem única: variante forçada vence a automática', () => {
  assert.strictEqual(a.montarArtes(base(), 'frase').variante, 'frase');
});
t('html: texto da pauta não vira tag (segurança)', () => {
  const p = base(); p.conteudo.subtitulo = 'tenta <script>alert(1)</script> injetar';
  const html = a.montarArtes(p).paginas[0].html;
  assert.ok(!html.includes('<script>alert'), 'html injetado sem escapar');
  assert.ok(html.includes('&lt;script&gt;'));
});
a.definirConfigTeste({ slide_cta: true });   // testes do carrossel antes da v13.1: slide de CTA à parte
t('carrossel: capa + fatos + princípio + CTA, numerados', () => {
  const p = base({ formato: 'carrossel' });
  p.conteudo.slides = [
    { titulo: 'O que aconteceu', texto: 'O TJMT regulamentou o auxílio.', visual: 'x' },
    { titulo: 'Quanto custa', texto: 'Até R$ 6,2 mil por mês, por magistrado.', visual: 'x' },
    { titulo: 'Quem paga', texto: 'Você, pelo imposto.', visual: 'x' },
    { titulo: 'O detalhe', texto: 'Efeitos já na folha de novembro.', visual: 'x' }];
  p.conteudo.principio = 'O Estado obtém renda pela coerção, não pela troca voluntária; divide a sociedade em pagadores e consumidores de impostos.';
  const r = a.montarArtes(p);
  assert.strictEqual(r.variante, 'carrossel');
  assert.strictEqual(r.paginas.length, 7);   // capa + 4 fatos + princípio + cta
  assert.strictEqual(r.paginas[0].nome, '01-capa');
  assert.ok(r.paginas[5].html.includes('coerção'));
  assert.ok(!r.paginas[5].html.includes('divide a sociedade'), 'princípio devia ficar só na 1ª oração');
  assert.ok(r.paginas[6].html.includes('Manda pro amigo'));
  assert.ok(r.paginas.every(x => !/\{\{/.test(x.html)), 'sobrou lacuna sem preencher');
});
t('carrossel: sem o slide de CTA (botão 🧹), termina no princípio e a numeração acompanha', () => {
  const p = base({ formato: 'carrossel', sem_cta: true });
  p.conteudo.slides = [1, 2, 3, 4].map(i => ({ titulo: 'Fato ' + i, texto: 'Texto ' + i, visual: 'x' }));
  p.conteudo.principio = 'O Estado obtém renda pela coerção.';
  const r = a.montarArtes(p);
  assert.strictEqual(r.paginas.length, 6);   // capa + 4 fatos + princípio
  assert.ok(/-principio$/.test(r.paginas[5].nome));
  assert.ok(!r.paginas.some(x => /-cta$/.test(x.nome)));
  assert.ok(r.paginas[1].html.includes('2/6'));
  p.conteudo.slides = Array.from({ length: 9 }, (_, i) => ({ titulo: 'Fato ' + i, texto: 'T', visual: 'x' }));
  assert.strictEqual(a.montarArtes(p).paginas.length, 10, 'sem CTA, cabe um fato a mais e continua em 10 páginas');
});
t('carrossel: o slide final (CTA) não vira "Fato", mesmo sem começar com "Manda pro amigo"', () => {
  // caso real da J261118-1: CTA "Salva pra mostrar depois" saiu como "FATO 5" e repetiu na lâmina de CTA
  const p = base({ formato: 'carrossel' });
  p.conteudo.cta = 'Salva pra mostrar depois';
  p.conteudo.slides = [1, 2, 3, 4].map(i => ({ titulo: 'Fato ' + i, texto: 't' + i, visual: 'x' }))
    .concat([{ titulo: 'Salva pra mostrar depois', texto: '@jararacacorp', visual: 'x', final: true }]);
  p.conteudo.principio = 'Liberdade é propriedade.';
  const r = a.montarArtes(p);
  assert.strictEqual(r.paginas.length, 7);   // capa + 4 fatos + princípio + CTA
  assert.strictEqual(r.paginas.filter(x => x.html.includes('Salva pra mostrar depois')).length, 1);
  assert.ok(r.paginas[4].html.includes('5/7'));   // o 4º fato é a página 5 de 7
});
t('story: capa do post no cartão + pergunta do story (escapada), 1080×1920', () => {
  const capa = require('path').join(__dirname, 'templates', 'img', 'icone-amarelo.png');   // qualquer PNG serve de capa no teste
  const p = base(); p.conteudo.story = 'Você pagaria <isso>?';
  const s = a.montarStory(p, capa);
  assert.strictEqual(s.corte.height, 1920);
  assert.ok(s.html.includes('data:image/png;base64,'));
  assert.ok(s.html.includes('Você pagaria &lt;isso&gt;?'));
  assert.ok(!/\{\{/.test(s.html), 'sobrou lacuna sem preencher');
  const sem = base(); sem.conteudo.story = ''; assert.ok(a.montarStory(sem, capa).html.includes(sem.conteudo.gancho));   // sem pergunta, usa o gancho
  assert.throws(() => a.montarStory(p, 'nao-existe.png'), /capa/);
  // Reel (só vídeo) não tem capa em imagem: sem story
  assert.strictEqual(a.capaDoPost({ arte: { arquivos: ['pautas/x/reel.mp4'] } }, '.'), null);
  assert.ok(a.capaDoPost({ arte: { arquivos: ['pautas/x/01-capa.png'] } }, '.').endsWith('01-capa.png'));
});
t('carrossel: nunca passa de 10 páginas, e o último fato (a punchline) fica', () => {
  const p = base({ formato: 'carrossel' });
  p.conteudo.slides = Array.from({ length: 9 }, (_, i) => ({ titulo: 'Fato ' + (i + 1), texto: 't', visual: 'x' }));
  p.conteudo.principio = 'Liberdade é propriedade.';
  const r = a.montarArtes(p);
  assert.strictEqual(r.paginas.length, 10);
  assert.ok(r.paginas[7].html.includes('Fato 9'), 'a punchline (último fato) devia ficar');
  assert.ok(r.paginas[8].nome.endsWith('-principio') && r.paginas[9].nome.endsWith('-cta'));
});


// ---- v3.2: foto de fundo
const foto = require('./foto');
t('foto: pauta de dinheiro acha os termos de dinheiro, moeda na frente', () => {
  const termos = foto.escolherTermoFoto(base());
  assert.ok(Array.isArray(termos) && termos.length > 1, 'esperava lista de termos, veio: ' + termos);
  assert.ok(/coins/.test(termos[0]), 'o primeiro termo devia ser de moeda, veio: ' + termos[0]);
  assert.ok(!/dollar/.test(String(termos)), 'nenhum termo pode pedir dólar');
});
t('foto: pauta de tribunal sem valor acha tribunal', () => {
  const p = base(); p.pauta.tema_manual = 'Justiça';
  p.conteudo = { manchete: 'Desembargadores ganham regalia nova', gancho: 'A toga pesa menos que a conta', subtitulo: '', nota_visual: 'balança da justiça' };
  assert.ok(/courthouse/.test(foto.escolherTermoFoto(p)[0]));
});
t('foto: filtro reprova dólar e rosto posado, aprova o resto', () => {
  assert.ok(!foto.fotoServe('money dollar bill cash'), 'dólar tinha de ser reprovado');
  assert.ok(!foto.fotoServe('flag united states patriotic'));
  assert.ok(!foto.fotoServe('business woman portrait office'));
  assert.ok(foto.fotoServe('coins stack table finance brazil'));
  assert.ok(foto.fotoServe('courthouse columns architecture'));
  assert.ok(foto.fotoServe('city center building'), '"center" não pode cair no veto de "cent"');
  // panqueca (J261120-2 publicado, J261121-2): comida cai no veto, e a foto precisa ser do assunto da busca
  assert.ok(!foto.fotoServe('pancakes, honey, stack', 'stack of coins dark table'));
  assert.ok(!foto.fotoServe('books, stack, library', 'stack of coins dark table'), 'pilha de livros não é moeda');
  assert.ok(foto.fotoServe('coin, money, finance', 'stack of coins dark table'));
  assert.ok(foto.fotoServe('real, banknotes, brazil', 'brazilian real banknotes money'));
  assert.ok(foto.fotoServe('court, justice, pillars', 'courthouse columns justice dark'));
});
t('foto: crédito curto e inteiriço — número de usuário não entra no rodapé', () => {
  const nb = s => s.replace(/ /g, ' ');   // o crédito usa espaço fixo para não partir de linha
  assert.strictEqual(foto.creditoDe('Pixabay', '330228'), nb('Foto: Pixabay'));
  assert.strictEqual(foto.creditoDe('Pixabay', ''), nb('Foto: Pixabay'));
  assert.strictEqual(foto.creditoDe('Pexels', 'Maria Souza'), nb('Foto: Pexels/Maria Souza'));
  assert.strictEqual(foto.creditoDe('Pexels', 'Um Nome Absurdamente Longo De Fotógrafo'), nb('Foto: Pexels'));
  assert.ok(!/ /.test(foto.creditoDe('Pexels', 'Maria Souza')), 'não pode sobrar espaço comum');
});
t('foto: pauta sem tema conhecido fica sem foto', () => {
  const p = base(); p.pauta.tema_manual = 'x'; p.pauta.titulo_curto = 'assunto estranho qualquer';
  p.conteudo = { manchete: 'abc', gancho: 'def', subtitulo: 'ghi', nota_visual: '' };
  assert.strictEqual(foto.escolherTermoFoto(p), null);
});
t('foto: com foto, a arte ganha as camadas e o crédito; sem, não', () => {
  const comFoto = a.montarArtes(base(), null, { dataUri: 'data:image/jpeg;base64,AAAA', credito: 'Foto: Pexels/Alguém' });
  assert.ok(comFoto.paginas[0].html.includes('class="foto"'));
  assert.ok(comFoto.paginas[0].html.includes('class="veu"'));
  assert.ok(comFoto.paginas[0].html.includes('Foto: Pexels/Alguém'));
  const semFoto = a.montarArtes(base());
  assert.ok(!semFoto.paginas[0].html.includes('class="veu"'));
  assert.ok(!semFoto.paginas[0].html.includes('{{html_foto}}'));
});


// ---- v5.0: Reel
t('reel: uma tela por trecho, 9:16, sem lacuna sobrando', () => {
  const p = base();
  p.formato = 'reel_narrado';
  p.conteudo.roteiro = [
    { tempo: '00:00', fala: 'Primeira fala.', tela: 'Ajuste de fachada' },
    { tempo: '00:05', fala: 'Segunda fala com número.', tela: 'R$ 32,3 bi em impostos' },
    { tempo: '00:10', fala: '', tela: 'trecho sem fala é descartado' }];
  const r = a.montarReel(p, null);
  assert.strictEqual(r.paginas.length, 2, 'trecho sem fala não vira tela');
  assert.deepStrictEqual(r.paginas.map(x => x.nome), ['reel-01', 'reel-02']);
  assert.deepStrictEqual(r.paginas[0].corte, { x: 0, y: 0, width: 1080, height: 1920 });
  assert.ok(r.paginas.every(x => !/\{\{/.test(x.html)), 'sobrou lacuna sem preencher');
  assert.ok(r.paginas[0].html.includes('1 / 2'), 'falta o contador de trecho');
  assert.strictEqual(r.paginas[0].fala, 'Primeira fala.');
});
t('reel: o valor da tela sai em amarelo, o resto não', () => {
  assert.ok(a.destacarValor('R$ 32,3 bi a mais').startsWith('<span class="amarelo">R$ 32,3 bi</span>'));
  assert.ok(a.destacarValor('Alíquota de 30%').includes('<span class="amarelo">30%</span>'));
  assert.strictEqual(a.destacarValor('Ajuste fiscal de fachada'), 'Ajuste fiscal de fachada');
  assert.ok(!a.destacarValor('<script>x</script> R$ 5').includes('<script>'), 'o destaque não pode abrir brecha de html');
});
t('reel: pauta sem roteiro recusa com mensagem clara', () => {
  const p = base(); p.formato = 'reel_narrado'; p.conteudo.roteiro = [];
  assert.throws(() => a.montarReel(p, null), /não tem roteiro/);
});

t('reel dinâmico: um corte por frase, corte curto emenda, número conta no formato certo', () => {
  const r2 = require('./reel2');
  const roteiro = [{ fala: 'A. B. C.', tela: 'R$ 6,2 MIL POR MÊS' }, { fala: 'Compartilhe.', tela: 'COMPARTILHE' }];
  const vozes = [{ segundos: 6, frases: [{ texto: 'A.', ini: 0, fim: 2 }, { texto: 'B.', ini: 2.2, fim: 2.6 }, { texto: 'C.', ini: 2.8, fim: 6 }] },
    { segundos: 2, frases: [{ texto: 'Compartilhe.', ini: 0, fim: 2 }] }];
  const c = r2.linhaDoTempo(roteiro, vozes);
  assert.strictEqual(c.length, 3, 'B (0,6 s) emenda em A');
  assert.strictEqual(c[0].legenda, 'A. B.');
  assert.ok(c[0].primeiro && !c[1].primeiro && c[2].final);
  assert.strictEqual(+(c[2].ini + c[2].dur).toFixed(2), 6.45 + 2.45, 'a duração soma voz + respiro de cada bloco');
  assert.ok(!r2.linhaDoTempo(roteiro, vozes, false).some(x => x.final), 'sem cartão final (v13.0), nenhum corte é o cartão');
  const n = r2.numeroDaTela('R$ 6,2 MIL POR MÊS');
  assert.deepStrictEqual([n.prefixo, n.valor, n.casas], ['R$ ', 6.2, 1]);
  assert.strictEqual(r2.formatarContagem(n, { valor: n.valor, fracao: 0.5 }), 'R$ 3,1');
  const m = r2.numeroDaTela('1.250 CARGOS');
  assert.strictEqual(r2.formatarContagem(m, { valor: m.valor, fracao: 1 }), '1.250');
  assert.strictEqual(r2.numeroDaTela('QUEM PAGA?'), null);
  const h = r2.legendaHtml('Você paga R$ 6,2 mil pelo auxílio <b>', 'AUXÍLIO DE R$ 6,2 MIL');
  assert.ok(/amarelo">Você/.test(h) && /amarelo">auxílio/.test(h) && /amarelo">6,2/.test(h) && !/<b>/.test(h));
});
t('fundo em vídeo: termos da pauta mais a reserva, arquivo nítido e leve', () => {
  const f = require('./fundo');
  const termos = f.termosVideo({ pauta: { titulo_curto: 'Gasto com auxílio de juízes' }, conteudo: {} });
  assert.ok(termos.length > f.RESERVA.length && f.RESERVA.every(r => termos.includes(r)));
  assert.strictEqual(f.escolherArquivo([{ url: 'a', altura: 360 }, { url: 'b', altura: 2160 }, { url: 'c', altura: 1080 }]).url, 'c');
  assert.strictEqual(f.escolherArquivo([{ url: 'a', altura: 1080, bytes: 90 * 1048576 }]), null, 'arquivo de 90 MB fica de fora');
});
t('v13.1: CTA direcionado numa faixa no último fato; princípio só com encaixe alto e até 2 por semana', () => {
  const cta = require('./cta'); cta.definir('Compartilhe'); cta.definirModo('direcionado');
  a.definirConfigTeste({ cta_no_ultimo_slide: true, principio_por_semana: 2, principio_nota_min: 8 });
  try {
    assert.strictEqual(cta.ctaDirecionado('Manda pra quem tem LCI.'), 'Manda pra quem tem LCI');
    assert.strictEqual(cta.ctaDirecionado('Manda pra quem tem 2 LCIs'), '', 'sem número');
    assert.strictEqual(cta.ctaDirecionado('Manda pro amigo que paga imposto'), '', 'fora do molde');
    assert.strictEqual(cta.ctaDe({ cta: 'Manda pro amigo que paga imposto' }), 'Compartilhe', 'fora do molde volta o fixo');
    const p = base({ formato: 'carrossel', com_principio: false });
    p.conteudo.slides = [1, 2, 3, 4].map(i => ({ titulo: 'Fato ' + i, texto: 'Texto ' + i, visual: 'x' }));
    p.conteudo.cta = 'Manda pra quem tem LCI';
    const pg = a.montarArtes(p).paginas;
    assert.strictEqual(pg.length, 5, 'capa + 4 fatos, sem princípio e sem slide de CTA');
    assert.ok(pg[4].html.includes('Manda pra quem tem LCI') && pg[4].html.includes('Resumo') && pg[4].html.includes('5/5'));
    assert.ok(!pg[3].html.includes('Manda pra quem'), 'a faixa só no último');
    assert.ok(pg.every(x => !/\{\{/.test(x.html)));
    // princípio com citação literal vira cartão de citação
    const q = base({ formato: 'carrossel', com_principio: true });
    q.conteudo.slides = p.conteudo.slides; q.conteudo.citacao_tipo = 'literal';
    q.conteudo.citacaoExibida = 'A única definição viável de monopólio é uma concessão de privilégios pelo governo. — Murray N. Rothbard, Governo e Mercado';
    const pq = a.montarArtes(q).paginas;
    assert.ok(/-principio$/.test(pq[5].nome) && pq[5].html.includes('Murray N. Rothbard') && pq[1].html.includes('2/6'));
    // decisão do princípio
    const agora = new Date('2026-12-10T12:00:00Z');
    const car = n => ({ id: 'X', formato: 'carrossel', conteudo: { principio_encaixe: n } });
    const usado = id => ({ id, status: 'publicado', arte: { gerada: '2026-12-08T12:00:00Z', arquivos: ['pautas/' + id + '-arte/06-principio.png'] } });
    assert.ok(a.decidirPrincipio(car(9), [], agora));
    assert.ok(!a.decidirPrincipio(car(7), [], agora), 'encaixe baixo');
    assert.ok(!a.decidirPrincipio(car(9), [usado('A'), usado('B')], agora), 'já foram 2 na semana');
    assert.ok(a.decidirPrincipio(car(9), [usado('A'), Object.assign(usado('B'), { status: 'descartado' })], agora));
    assert.ok(!a.decidirPrincipio({ formato: 'imagem', conteudo: { principio_encaixe: 10 } }, [], agora));
  } finally { cta.definir(null); cta.definirModo(null); a.definirConfigTeste({ slide_cta: true }); }
});

t('v13.3: fundo animado do Reel — barras com números da mesma unidade, números flutuando ou vídeo', () => {
  const r3 = require('./reel3');
  const bl = [{ tela: 'R$ 28,5 BI PRAS EMENDAS' }, { tela: 'CORTE: R$ 10,8 BI' }, { tela: 'QUEM PAGA?' }, { tela: '45% É IMPOSTO' }];
  const p = r3.planoGrafico(bl);
  assert.strictEqual(p.modo, 'barras');
  assert.deepStrictEqual(p.itens.map(x => x.rotulo), ['R$ 28,5 BI', 'R$ 10,8 BI'], 'R$ com R$; o % fica fora das barras');
  assert.ok(p.itens[0].valor > p.itens[1].valor);
  assert.strictEqual(r3.valorComUnidade('R$ 500 MIL').valor, 500000);
  assert.strictEqual(r3.valorComUnidade('3,5%').rotulo, '3,5%');
  assert.strictEqual(r3.planoGrafico([{ tela: '3%' }, { tela: 'NADA' }]).modo, 'numeros', 'um número só: flutua');
  assert.strictEqual(r3.planoGrafico([{ tela: 'R$ 10 BI' }, { tela: 'DE NOVO R$ 10 BI' }]).modo, 'numeros', 'mesmo valor repetido não vira gráfico');
  assert.strictEqual(r3.escolherFundo([{ tela: 'SEM NÚMERO' }], 'auto'), null, 'auto sem número: vídeo');
  assert.strictEqual(r3.escolherFundo([{ tela: 'SEM NÚMERO' }], 'grafico').modo, 'grade');
  assert.strictEqual(r3.escolherFundo(bl, 'video'), null);
  const blocos = bl.map((b, i) => Object.assign({ ini: i * 5, fim: i * 5 + 5, fala: 'a', segundos: 4.5, destaques: [] }, b));
  const { html } = r3.montarComposicao({ total: 20, blocos, cortes: blocos.map((b, i) => ({ ini: b.ini, dur: 5, bloco: i })), palavras: [], fundos: [],
    grafico: p, rodape: 'Fonte', tarja: 'Orçamento', gancho: '', fontesCss: '', logo: '', audio: '' });
  assert.ok(html.includes('id="graf"') && html.includes('id="gb1"') && html.includes('R$ 10,8 BI') && !html.includes('<video'));
  assert.ok(/tl\.fromTo\('#gb1', \{scaleY:0\}/.test(html), 'a 2ª barra cresce quando o bloco dela entra');
});

t('v13.3: 3 capas (foto, número, documento) e slides variados, sempre com volta segura para o padrão', () => {
  a.definirConfigTeste({ cta_no_ultimo_slide: true });
  try {
    const p = base({ formato: 'carrossel', com_principio: false });
    p.conteudo.slides = [
      { tipo: 'numero', titulo: 'O imposto', texto: 'de IOF sobre LCI', destaque: '5%' },
      { tipo: 'promessa', titulo: 'Discurso × decreto', texto: '', antes: 'Isento para quem poupa', depois: 'IOF de 5%' },
      { tipo: 'linha', titulo: 'Em 2 passos', texto: '', etapas: [{ quando: 'Antes', o_que: 'Isento' }, { quando: 'Agora', o_que: 'IOF' }] },
      { tipo: 'pra_voce', titulo: 'Parte vai pro governo', texto: '', destaque: 'Você tem LCI?' },
      { tipo: 'numero', titulo: 'Sem número', texto: 'IA esqueceu o destaque' },
      { tipo: 'numero', titulo: 'Punchline', texto: 'fim', destaque: '5%' }];
    const pg = a.montarArtes(p).paginas;
    assert.deepStrictEqual(pg.map(x => x.nome), ['01-capa', '02-numero', '03-promessa', '04-linha', '05-pra_voce', '06-fato', '07-fato']);
    assert.ok(pg[1].html.includes('O número') && pg[2].html.includes('Prometeram') && pg[3].html.includes('Como chegou aqui') && pg[4].html.includes('Você tem LCI?'));
    assert.ok(pg[5].html.includes('Fato 1') && pg[6].html.includes('Resumo'), 'sem destaque vira fato; o último é sempre a punchline simples');
    assert.ok(pg.every(x => !/\{\{/.test(x.html)));
    assert.strictEqual(a.tipoDoSlide({ tipo: 'linha', etapas: [{ quando: 'x', o_que: 'y' }] }), 'fato', 'linha do tempo pede 2 etapas');
    // 18/12/2026 (J261218-51): capa número 40% + slide "O número" 40% = o mesmo número duas vezes seguidas
    const rep = base({ formato: 'carrossel', com_principio: false });
    Object.assign(rep.conteudo, { capa: 'numero', capa_numero: '40%', capa_numero_apoio: 'queda esperada' });
    rep.conteudo.slides = [{ tipo: 'numero', titulo: 'Foice', texto: 'Trocaram colheitadeiras por foices', destaque: '40%' },
      { tipo: 'numero', titulo: 'Leite', texto: 'das entregas a menos', destaque: '95%' }, { titulo: 'Fim', texto: 'fim' }];
    assert.deepStrictEqual(a.montarArtes(rep).paginas.map(x => x.nome), ['01-capa', '02-fato', '03-numero', '04-fato'], 'número da capa não se repete');
    assert.strictEqual(a.tipoDoSlide({ tipo: 'promessa', antes: 'x' }), 'fato');
    // capas
    const k = { capa: 'numero', capa_numero: 'R$ 4,9 bi', capa_numero_apoio: 'para o fundo eleitoral' };
    const comCapa = (conteudo, checagem, materias) => Object.assign(base({ formato: 'carrossel' }), { conteudo, checagem: checagem || {}, materias: materias || [] });
    assert.strictEqual(a.escolherCapa(comCapa(k)), 'numero');
    assert.strictEqual(a.escolherCapa(comCapa(Object.assign({}, k, { capa_numero: 'muito' }))), 'foto', 'sem valor: foto');
    const doc = { capa: 'documento', capa_doc_orgao: 'Senado', capa_doc_titulo: 'PL 2.720/2023', capa_doc_trecho: 'Pena de 2 a 4 anos' };
    assert.strictEqual(a.escolherCapa(comCapa(doc)), 'foto', 'documento sem ato oficial na checagem: foto');
    assert.strictEqual(a.escolherCapa(comCapa(doc, { ato_oficial: 'projeto de lei PL 2.720/2023' })), 'documento');
    assert.strictEqual(a.escolherCapa(comCapa(doc, {}, [{ oficial: true }])), 'documento');
    assert.strictEqual(a.escolherCapa(comCapa({ capa: 'qualquer' })), 'foto');
    const q = comCapa(Object.assign({ gancho: 'Poupou? O Estado leva', slides: p.conteudo.slides }, doc), { ato_oficial: 'PL' });
    const capaDoc = a.montarArtes(q, null, { dataUri: 'data:image/png;base64,AA', credito: 'Foto: Fulano' }).paginas[0];
    assert.ok(capaDoc.capa === 'documento' && capaDoc.html.includes('Pena de 2 a 4 anos') && capaDoc.html.includes('Documento redesenhado'));
    assert.ok(!capaDoc.html.includes('Foto: Fulano'), 'capa sem foto não leva crédito de foto');
  } finally { a.definirConfigTeste({ slide_cta: true }); }
});
t('valor com abreviação não perde o "bi" (26/12/2026, J261224-52: "R$ 24 BI" saiu "R$ 24")', () => {
  assert.deepStrictEqual(['R$ 24 BI', 'R$ 7,5 TRI', 'R$ 90 mi', 'R$4,9 bi', 'R$ 15 bilhões', 'R$ 300 mil', 'R$ 24', '24 bi de reais', '2 trilhões'].map(x => a.extrairValor([x])),
    ['R$ 24 BI', 'R$ 7,5 TRI', 'R$ 90 MI', 'R$4,9 BI', 'R$ 15 BILHÕES', 'R$ 300 MIL', 'R$ 24', '24 BI', '2 TRILHÕES']);
  assert.strictEqual(a.extrairValor(['R$ 24 bitributados']), 'R$ 24');
  assert.strictEqual(a.extrairValor(['custa R$ 5 mirins']), 'R$ 5');
});
t('rodízio de capas (26/12/2026): cupom, objeto e atual se revezam; assunto sério fica na atual', () => {
  const cp = require('./capas'), cfg = { capas_rodizio: ['cupom', 'objeto', 'atual'] };
  const mk = (id, gancho, extra = {}) => ({ id, formato: 'carrossel', status: 'pendente', pauta: { titulo_curto: gancho, tema_manual: 'Tributação' }, checagem: {},
    conteudo: Object.assign({ gancho, slides: [{ tipo: 'numero', titulo: 'Total', texto: 'em impostos', destaque: 'R$ 4 tri' }, { titulo: 'a', texto: 'b' }, { titulo: 'c', texto: 'd' }] }, extra) });
  const num = { capa: 'numero', capa_numero: 'R$ 4 tri', capa_numero_apoio: 'em impostos no ano' }, valor = 'R$ 4 TRI';
  const p = mk('J1', 'O imposto bateu recorde', num);
  const feita = (id, modelo, dia, status) => ({ id, formato: 'carrossel', status: status || 'publicado', modelo_capa: modelo, arte: { gerada: '2026-12-' + dia + 'T12:00:00Z' } });
  assert.strictEqual(cp.escolherModelo(p, [], cfg, valor), 'cupom');
  assert.strictEqual(cp.escolherModelo(p, [feita('a', 'cupom', '26'), feita('b', undefined, '24')], cfg, valor), 'objeto', 'nunca saiu = é a vez');
  assert.strictEqual(cp.escolherModelo(p, [feita('a', 'cupom', '26'), feita('b', undefined, '24'), feita('c', 'objeto', '27')], cfg, valor), 'atual', 'pauta antiga conta como atual');
  assert.strictEqual(cp.escolherModelo(p, [feita('a', 'cupom', '26', 'descartado')], cfg, valor), 'cupom', 'descartada não conta');
  assert.strictEqual(cp.escolherModelo(Object.assign({}, p, { modelo_capa: 'objeto' }), [feita('c', 'objeto', '27')], cfg, valor), 'objeto', 'refazer mantém');
  assert.deepStrictEqual(cp.possiveis(p, cfg, '96,7%'), ['objeto', 'atual'], 'cupom só com R$');
  assert.deepStrictEqual(cp.possiveis(mk('J2', 'Homem é baleado por causa de imposto', num), cfg, valor), ['atual'], 'assunto sério');
  assert.strictEqual(cp.escolherModelo(p, [], {}, valor), 'atual', 'sem a linha no config: a de antes');
  const figs = JSON.parse(require('zlib').brotliDecompressSync(require('fs').readFileSync(require('path').join(__dirname, 'encena', 'figuras.json.br'))));
  assert.ok(cp.FIGURAS.every(([, n]) => figs[n]), 'toda figura da lista existe');
  a.definirConfigTeste(Object.assign({ cta_no_ultimo_slide: true }, cfg));
  try {
    const c1 = a.montarArtes(Object.assign({}, p, { modelo_capa: 'cupom', com_principio: false })).paginas;
    assert.ok(c1[0].capa === 'cupom' && c1[0].html.includes('Cupom fiscal') && c1[0].html.includes('R$ 4 TRI') && c1[0].html.includes('Cupom ilustrativo'));
    assert.strictEqual(c1[1].tipo, 'fato', 'o valor do cupom não se repete no slide seguinte');
    const c2 = a.montarArtes(Object.assign({}, p, { modelo_capa: 'objeto', com_principio: false })).paginas[0];
    assert.ok(c2.capa === 'objeto' && c2.html.includes('data:image/svg+xml;base64,') && !/\{\{/.test(c2.html));
    assert.strictEqual(a.montarArtes(Object.assign({}, p, { modelo_capa: 'atual' })).paginas[0].capa, 'numero');
  } finally { a.definirConfigTeste({ slide_cta: true }); }
});
t('28/12/2026: capa colagem é a preferida (um sim, um não), nunca em assunto sério; figura do dia a dia ganha da genérica', () => {
  const cp = require('./capas'), cfg = { capas_rodizio: ['colagem', 'cupom', 'objeto', 'atual'], capa_preferida: 'colagem' };
  const mk = (id, gancho, titulo) => ({ id, formato: 'carrossel', status: 'pendente', pauta: { titulo_curto: titulo || gancho, tema_manual: 'Tributação' }, checagem: {},
    conteudo: { gancho, subtitulo: 'Apoio curto', slides: [{ titulo: 'a', texto: 'b' }, { titulo: 'c', texto: 'd' }] } });
  const feita = (id, modelo, dia) => ({ id, formato: 'carrossel', status: 'publicado', modelo_capa: modelo, arte: { gerada: '2026-12-' + dia + 'T12:00:00Z' } });
  const p = mk('J1', 'O imposto subiu de novo');
  assert.strictEqual(cp.escolherModelo(p, [], cfg, ''), 'colagem');
  assert.strictEqual(cp.escolherModelo(p, [feita('a', 'colagem', '27')], cfg, ''), 'objeto', 'não repete a preferida');
  assert.strictEqual(cp.escolherModelo(p, [feita('a', 'colagem', '26'), feita('b', 'objeto', '27')], cfg, ''), 'colagem', 'volta depois da outra');
  assert.strictEqual(cp.escolherModelo(mk('J2', 'Homem é baleado na fila'), [], cfg, ''), 'atual', 'assunto sério');
  assert.strictEqual(cp.figuraDaPauta(mk('J3', 'Quanto do mercado vai pro governo?', 'cesta básica')), 'shopping-cart');
  assert.strictEqual(cp.figuraDaPauta(mk('J4', 'A sede agora vem com imposto', 'Fim da alíquota zero para água mineral')), 'droplet');
  a.definirConfigTeste(Object.assign({ cta_no_ultimo_slide: true }, cfg));
  try {
    const capa = (x, foto) => a.montarArtes(Object.assign({}, x, { modelo_capa: 'colagem', com_principio: false }), null, foto).paginas[0];
    const c = capa(mk('J5', 'Multa de R$ 20 mil para boneca na fila'));
    assert.ok(c.capa === 'colagem' && c.html.includes('class="figura"') && c.html.includes('R$\u00a020\u00a0mil') && c.html.includes('<div class="fim">na fila</div>') && !/\{\{/.test(c.html));
    assert.ok(a.htmlColagem(mk('J6', 'O show que custou R$ 20 mil')).includes('<div class="fim">R$ 20 mil</div>'), 'o valor não se parte');
    const f = capa(p, { dataUri: 'data:image/png;base64,AA', credito: 'Foto: Fulano' });
    assert.ok(f.html.includes('class="retrato"') && !f.html.includes('class="figura"') && f.html.includes('Foto: Fulano'), 'com foto: sem figura por cima, com crédito');
    const s = a.htmlColagem(mk('J7', 'Homem é baleado na fila do SUS'), { alta: true });
    assert.ok(/class="arte alta sobria/.test(s) && !s.includes('class="figura"'), 'Reel sério: capa sóbria');
  } finally { a.definirConfigTeste({ slide_cta: true }); }
});
t('30/12/2026: recorte de jornal no Reel — linha ">>" do roteiro, fora da voz, na hora da fala', () => {
  const R = require('./roteiro'), r3 = require('./reel3');
  const e = R.esqueleto('reel_narrado', 'Perdeu?\n\nEle mandou verba. Ele diz que foi certo.\n>> O Povo | 11/05/2021 | "Os R$ 110 milhões" | | mandou\n>> O Povo | 11/05/2021 | É legítimo | Fulano | ele diz\n>> sem data');
  assert.strictEqual(e.roteiro[1].fala, 'Ele mandou verba. Ele diz que foi certo.', 'o recorte não é falado');
  assert.strictEqual(e.roteiro[1].recortes.length, 2, 'sem veículo, data e frase não vira recorte');
  const D = require('./diario'), leve = R.ajustarEsquema(D.schemaConteudo({ formato: 'reel_narrado' }), e).properties;
  assert.ok(!leve.roteiro.items.properties.cena3d && !leve.slides && leve.roteiro.maxItems === undefined, 'com recorte: esquema leve (HTTP 400 do Gemini em 30/12)');
  assert.ok(D.schemaConteudo({ formato: 'reel_narrado' }).properties.roteiro.items.properties.cena3d, 'as pautas do dia seguem com cena 3D');
  assert.strictEqual(R.ajustarEsquema(D.schemaConteudo({ formato: 'reel_narrado' }), R.esqueleto('reel_narrado', 'Um.\n\nDois.')).properties.roteiro.minItems, 2, 'roteiro curto não muda');
  const pal = 'Ele mandou verba. Ele diz que foi certo.'.split(' ').map((p, i) => ({ p, ini: 5 + i, fim: 5.9 + i, bloco: 1 }));
  const b = Object.assign({ ini: 5, fim: 14, tela: 'X', segundos: 8.5, destaques: [] }, e.roteiro[1]);
  const j = r3.janelasDeRecorte(b, 1, pal, 5.05);
  assert.deepStrictEqual(j.map(x => x.t), [6, 8]); assert.strictEqual(j[0].fim, 8);
  const { html } = r3.montarComposicao({ total: 14, blocos: [{ ini: 0, fim: 5, tela: 'A', segundos: 4.5 }, b], cortes: [], palavras: pal, fundos: [], rodape: '', tarja: 'T', gancho: '', fontesCss: '', logo: '', audio: '' });
  assert.ok(html.includes('id="r1"') && html.includes('“É legítimo”') && html.includes('11/05/2021'));
  assert.strictEqual(require('./reel3d').usar3d({ formato: 'reel_narrado', conteudo: { estilo_visual: '3d', roteiro: [b] } }, { reel_3d: 'sempre' }), false);
});
t('28/12/2026: o título do Reel já está visível no 1º quadro (capa no TikTok e no Shorts)', () => {
  const { html } = require('./reel3').montarComposicao({ total: 5, blocos: [{ tela: 'X', fala: 'a', ini: 0, fim: 5, segundos: 4.5, destaques: [] }], cortes: [{ ini: 0, dur: 5, bloco: 0 }],
    palavras: [], fundos: [], rodape: 'Fonte', tarja: 'T', gancho: 'Multa na fila', fontesCss: '', logo: '', audio: '' });
  assert.ok(/id="g" style="visibility:visible/.test(html) && !/fromTo\('#g0', \{[^}]*opacity:0/.test(html));
});
t('28/12/2026: chamadas de alcance (manda, marca, salva, comenta), sem venda nem palavra-chave por link', () => {
  const d = require('./cta').ctaDirecionado;
  for (const x of ['Manda pra quem racha a conta do bar', 'Marca aquele amigo que vive na fila', 'Salva pra conferir na próxima conta', 'Comenta qual foi a pior fila']) assert.strictEqual(d(x), x);
  for (const x of ['Comenta EU QUERO que eu mando', 'Manda pra quem quer a camiseta nova', 'Salva o link da bio agora', 'Marca quem', 'Marca o ministro que fez isso', 'Comenta como pegar o cupom de desconto']) assert.strictEqual(d(x), '', x);
});
t('CTA fixo: legenda, slide final e fim do Reel viram "Compartilhe"', () => {
  const cta = require('./cta'); cta.definir('Compartilhe');
  try {
    const { legendaFinal } = require('./diario');
    assert.strictEqual(legendaFinal({ legenda: 'Texto.', cta: 'Manda no grupo da família que odeia imposto.' }), 'Texto.\n\nCompartilhe');
    const r = a.comCtaFixo([{ fala: 'A.', tela: 'X' }, { fala: 'Manda no grupo da família.', tela: 'COMPARTILHE AGORA' }], { cartao: true });
    assert.deepStrictEqual(r[1], { fala: 'Compartilhe.', tela: 'Compartilhe' });
    // CTA da IA no penúltimo e punchline no último (J261124-3): a punchline fica, o CTA da IA sai
    const r2 = a.comCtaFixo([{ fala: 'Fato.', tela: '3%' }, { fala: 'Manda pro amigo que paga imposto.', tela: 'MANDA PRO AMIGO' }, { fala: 'Quem paga é você.', tela: 'VOCÊ PAGA' }], { cartao: true });
    // v13.0: sem cartão final, o CTA da IA sai e o Reel termina na punchline
    const r3 = a.comCtaFixo([{ fala: 'Fato.', tela: '3%' }, { fala: 'Manda pro amigo que paga imposto.', tela: 'MANDA PRO AMIGO' }, { fala: 'Quem paga é você.', tela: 'VOCÊ PAGA' }], { cartao: false });
    assert.deepStrictEqual(r3.map(b => b.tela), ['3%', 'VOCÊ PAGA']);
    assert.deepStrictEqual(r2.map(b => b.tela), ['3%', 'VOCÊ PAGA', 'Compartilhe']);
    const p = base({ formato: 'carrossel' });
    p.conteudo.slides = [1, 2, 3, 4].map(i => ({ titulo: 'Fato ' + i, texto: 'T', visual: 'x' }));
    p.conteudo.cta = 'Manda pro amigo que paga imposto.';
    const pg = a.montarArtes(p).paginas;
    assert.ok(pg[pg.length - 1].html.includes('Compartilhe') && !pg[pg.length - 1].html.includes('paga imposto'));
  } finally { cta.definir(''); }
});
t('voz (Gemini): corta o áudio inteiro no silêncio mais perto da divisa de cada bloco', () => {
  const v = require('./voz');
  const sil = v.lerSilencios('[x] silence_start: 3.9\n[x] silence_end: 4.3 | silence_duration: 0.4\n[x] silence_start: 9.0\n[x] silence_end: 9.4');
  assert.deepStrictEqual(sil, [{ inicio: 3.9, fim: 4.3 }, { inicio: 9.0, fim: 9.4 }]);
  assert.deepStrictEqual(v.escolherCortes(sil, 12, [40, 40, 20]), [4.1, 9.2]);
  assert.deepStrictEqual(v.escolherCortes([], 10, [50, 50]), [5], 'sem silêncio perto, corta na divisa esperada');
});
t('voz: o corte entre as falas cai na pausa de verdade, não na pausinha da vírgula [motor]', () => {
  const corta = require('./voz').escolherCortes;
  const sil = [[3.3, 5.36], [5.6, 5.75], [6.72, 7.06], [9.44, 11.49], [12.43, 13.63], [15.65, 17.87]].map(([inicio, fim]) => ({ inicio, fim }));
  assert.deepStrictEqual(corta(sil, 21.7, [64, 63, 65, 76]), [4.33, 10.465, 16.76]);
  assert.deepStrictEqual(corta([{ inicio: 31, fim: 31.2 }, { inicio: 35.8, fim: 36.6 }], 58, [50, 50]), [31.1], 'não salta para uma pausa longe');
});

t('trilhas (Openverse): só domínio público, com cara de música, sem voz nem terror; sorteio não repete', () => {
  const tr = require('./trilhas');
  const item = (x) => Object.assign({ id: Math.random().toString(36), url: 'u', license: 'cc0', duration: 60000, title: 'Tension music loop', tags: [] }, x);
  const lista = [item(), item({ license: 'by-nc' }), item({ title: 'Busy street recording' }), item({ title: 'Horror suspense music' }),
    item({ title: 'Hip hop beat', tags: [{ name: 'vocals' }] }), item({ duration: 10000 }), item({ title: 'Dramatic piano theme', license: 'pdm' })];
  assert.deepStrictEqual(tr.filtrarResultados(lista).map(x => x.title), ['Tension music loop', 'Dramatic piano theme']);
  const os = require('os'), fs2 = require('fs'), path2 = require('path');
  const pasta = fs2.mkdtempSync(path2.join(os.tmpdir(), 'trilhas-'));
  ['a.mp3', 'b.mp3', 'c.mp3'].forEach(f => fs2.writeFileSync(path2.join(pasta, f), 'x'));
  const cat = ['a.mp3', 'b.mp3', 'c.mp3', 'sumiu.mp3'].map(arquivo => ({ arquivo }));
  for (let k = 0; k < 20; k++) assert.strictEqual(tr.sortearTrilha(cat, ['a.mp3', 'b.mp3'], Math.random, pasta).arquivo, 'c.mp3');
  assert.strictEqual(tr.sortearTrilha([], [], Math.random, pasta), null);
});
t('vídeo longo: capítulos com horário (1º em 00:00, 3 ou mais, 10 s ou mais cada) e capa com o número em amarelo', () => {
  const r2 = require('./reel2');
  const roteiro = [{ capitulo: 'Abertura' }, {}, { capitulo: 'Tema 1' }, { capitulo: 'Curto' }, { capitulo: 'Tema 2' }, { capitulo: 'Fechamento' }];
  const cortes = [{ bloco: 0, ini: 0.4 }, { bloco: 1, ini: 20 }, { bloco: 2, ini: 45 }, { bloco: 3, ini: 50 }, { bloco: 4, ini: 130.6 }, { bloco: 5, ini: 300 }];
  const caps = r2.capitulosDe(roteiro, cortes);
  assert.deepStrictEqual(caps.map(c => c.titulo), ['Abertura', 'Tema 1', 'Curto', 'Tema 2', 'Fechamento']);
  assert.strictEqual(r2.marcadores(caps), '00:00 Abertura\n00:45 Tema 1\n02:10 Tema 2\n05:00 Fechamento', 'o "Curto" (5 s) sai');
  assert.strictEqual(r2.marcadores(caps.slice(0, 2)), '', 'menos de 3 capítulos: o YouTube não ativa, então nem lista');
  assert.ok(/<span>R\$ 6,2 MIL<\/span> POR JUIZ/.test(r2.destacarCapa('R$ 6,2 MIL POR JUIZ')));
  assert.ok(/QUEM <span>PAGOU<\/span>/.test(r2.destacarCapa('QUEM PAGOU')));
});
// ---- v11.0: Reel em HyperFrames (só a montagem da cena; render não roda no teste)
t('reel hyperframes: palavras no tempo, legenda em trechos, gancho, bote e sons casados', () => {
  const r3 = require('./reel3');
  const blocos = [
    { ini: 0, fim: 4, tela: '3%', fala: 'Quanto custa a cobrança de três por cento?', frases: null, segundos: 3.5, final: false },
    { ini: 4, fim: 8, tela: 'R$ 3 BILHÕES', fala: 'Três bilhões de reais.', frases: null, segundos: 3.5, final: false },
    { ini: 8, fim: 10, tela: 'Compartilhe', fala: 'Compartilhe.', frases: null, segundos: 1.5, final: true }];
  const pal = r3.palavrasNoTempo(blocos.filter(b => !b.final), null);
  assert.strictEqual(pal.length, 12);
  assert.ok(pal.every((p, i) => i === 0 || p.ini >= pal[i - 1].ini), 'palavras fora de ordem');
  assert.strictEqual(pal.find(p => p.p === 'Três').ini, 4);   // o 2º bloco começa no 2º bloco
  const tr = r3.trechosDeLegenda(pal);
  assert.ok(tr.every(t => t.length <= 3 && new Set(t.map(p => p.bloco)).size === 1), 'trecho grande demais ou atravessando bloco');
  assert.deepStrictEqual(r3.numeroDe('R$ 1.500 MIL'), { token: '1.500', valor: 1500, casas: 0, milhar: true });
  const { html, sons } = r3.montarComposicao({ total: 10, blocos, cortes: blocos.map((b, i) => ({ ini: b.ini, dur: b.fim - b.ini, bloco: i })),
    palavras: pal, fundos: ['assets/fundo-1.mp4'], rodape: 'Fonte: g1', tarja: 'Quanto custa?', gancho: 'A conta <sobra> pra você.', fontesCss: '', logo: 'data:,', audio: 'assets/audio.m4a' });
  assert.deepStrictEqual(sons.botes, [4, 8]);                 // bote em cada troca de bloco
  assert.ok(sons.batidas.length >= 3);                        // gancho + telas + cartão final
  assert.ok(html.includes('&lt;sobra&gt;') && !html.includes('<sobra>'), 'gancho sem escapar');
  assert.ok(html.includes('data-composition-id="main"') && html.includes("window.__timelines['main']"));
  // estilo que cria a cena: os textos sobem para não tapar os personagens; nos outros nada muda
  const topos = o => (r3.montarComposicao(Object.assign({ total: 10, blocos, cortes: [], palavras: pal, fundos: [], rodape: '', tarja: '', gancho: 'Oi', fontesCss: '', logo: '', audio: '' }, o)).html.match(/\.(tw|chave|gancho) \{[^}]*?top:(-?\d+)px/g) || []).map(x => +x.match(/top:(-?\d+)px/)[1]);
  assert.deepStrictEqual(topos({}), [0, 780, 560]);
  assert.deepStrictEqual(topos({ cenaLivre: true }), [-290, 490, 270]);
  assert.ok(html.includes('<video id="f0"') && html.includes('assets/audio.m4a'));
  assert.ok(!/\{\{|undefined|NaN/.test(html), 'sobrou lacuna, undefined ou NaN na cena');
  // 01/12: palavra-chave a cada ~2,5 s, gancho até a voz terminar de dizê-lo, número pequeno não conta
  assert.strictEqual(r3.palavraChave('O estado gasta e quem paga é o cidadão na ponta.'), 'CIDADÃO NA PONTA');
  assert.strictEqual(r3.palavraChave('de um para o'), '');
  assert.strictEqual(r3.fimDoGancho('A conta sobra.', [{ p: 'A', fim: .2 }, { p: 'conta', fim: .6 }, { p: 'sobra.', fim: 1.1 }, { p: 'Hoje', fim: 1.5 }]), 1.25);
  assert.strictEqual(r3.fimDoGancho('Outra frase.', [{ p: 'A', fim: .2 }, { p: 'conta', fim: .6 }]), null);
  assert.ok(html.includes('class="chave"'), 'sem palavra-chave no meio do bloco');
  // v11.1: destaque escrito pela IA vence a regra; o último destaque vai até o bote (sem buraco no fim do bloco)
  const comIA = blocos.map(b => Object.assign({}, b, { destaques: b.final ? [] : ['DESTAQUE ' + (b.ini + 1)] }));
  const longo = comIA.map((b, i) => i === 0 ? Object.assign(b, { fim: 9 }) : i === 1 ? Object.assign(b, { ini: 9, fim: 13 }) : Object.assign(b, { ini: 13, fim: 15 }));
  const r2 = r3.montarComposicao({ total: 15, blocos: longo, cortes: longo.map((b, i) => ({ ini: b.ini, dur: b.fim - b.ini, bloco: i })), palavras: pal,
    fundos: [], rodape: '', tarja: 'x', gancho: '', fontesCss: '', logo: 'data:,', audio: 'a.m4a' }).html;
  assert.ok(r2.includes('DESTAQUE 1'), 'o destaque da IA não entrou');
  const some = +(r2.match(/tl\.set\('#k0', \{visibility:'hidden'\}, ([\d.]+)\)/) || [])[1];
  assert.ok(some >= 8.6, 'o último destaque do bloco devia ir até o bote, sumiu em ' + some);
  assert.ok(!html.includes("id='n1'") && !/getElementById\('n1'\)/.test(html), 'R$ 3 não devia contar (número pequeno entra batendo)');
});

// ---- v12.0: revisor de mídia (só as regras; a IA de visão e o Chrome rodam no GitHub)
t('revisor: corrige grafia sem mexer em número nem reescrever; encolhe a letra na medida do excesso', () => {
  const rv = require('./revisor');
  const blocos = [{ tela: 'R$ 3 BILHOES', destaques: ['ACIONHEIROS', 'QUEM PAGA'] }, { tela: '3%', destaques: [] }];
  const lista = rv.textosDaTela('A conta sobra', blocos);
  assert.deepStrictEqual(lista.map(x => x.onde), ['gancho', 'tela:0', 'destaque:0:0', 'destaque:0:1', 'tela:1']);
  const r = rv.aplicarCorrecoes('A conta sobra', blocos, [
    { onde: 'tela:0', correto: 'R$ 3 BILHÕES' },              // acento: aceita
    { onde: 'destaque:0:0', correto: 'ACIONISTAS' },          // grafia: aceita
    { onde: 'tela:1', correto: '5%' },                        // mexeu no número: recusa
    { onde: 'gancho', correto: 'Um texto totalmente diferente e bem mais comprido' }]);   // reescrita: recusa
  assert.strictEqual(blocos[0].tela, 'R$ 3 BILHÕES'); assert.strictEqual(blocos[0].destaques[0], 'ACIONISTAS');
  assert.strictEqual(blocos[1].tela, '3%'); assert.strictEqual(r.gancho, 'A conta sobra'); assert.strictEqual(r.feitas.length, 2);
  assert.strictEqual(rv.letraQueCabe(420, 1237, 960), 312);
  assert.strictEqual(rv.letraQueCabe(100, 5000, 960), 60);   // nunca abaixo de 60 px
  const e = rv.encolher('<div id="t1" style="font-size:420px">X</div>', [{ id: 't1', px: 420, largura: 1237, limite: 960 }]);
  assert.ok(e.html.includes('font-size:312px') && e.feitas.length === 1);
});

console.log('\n' + n + ' testes da Fase 3 passaram.');

// v12.3: a 1ª prévia com o revisor caiu em "parts is not defined" — este teste chama um Gemini de mentira e confere o pedido
(async () => {
  const rv = require('./revisor');
  const antes = global.fetch, chave = process.env.GEMINI_API_KEY;
  let pedido = null;
  process.env.GEMINI_API_KEY = 'teste';
  global.fetch = async (url, op) => { pedido = JSON.parse(op.body); return { ok: true, status: 200,
    json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ correcoes: [{ onde: 'tela:0', correto: 'BILHÕES' }] }) }] } }] }) }; };
  try {
    const blocos = [{ tela: 'BILHOES', destaques: [] }];
    const r = await rv.revisarTextos('', blocos);
    assert.ok(pedido && pedido.contents[0].parts[0].text.includes('BILHOES'), 'o texto devia ir no pedido');
    assert.strictEqual(blocos[0].tela, 'BILHÕES'); assert.strictEqual(r.feitas.length, 1);
    console.log('✅ revisor: pergunta ao Gemini com o texto no pedido e aplica a correção devolvida');
  } catch (e) { console.error('❌ revisor com Gemini de mentira:', e.message); process.exitCode = 1; }
  finally { global.fetch = antes; if (chave === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = chave; }
})();

// ---- v12.6: bancos grátis de foto (agências públicas, Wikimedia, Openverse, Pixabay), licença, pessoas e conferência da IA
const ft = require('./foto');
const tf = (nome, f) => { f(); console.log('✅ ' + nome); };
tf('fotos: lugares e instituições da pauta viram a busca dos bancos livres', () => {
  const p = base({ pauta: { titulo_curto: 'STF manda soltar condenados', tema_manual: 'Justiça' }, conteudo: { gancho: 'O Supremo de novo' } });
  assert.strictEqual(ft.lugaresDaPauta(p)[0], 'Supremo Tribunal Federal fachada');
  assert.ok(/Senado/.test(ft.lugaresDaPauta(base({ pauta: { titulo_curto: 'Senado aprova PEC' }, conteudo: {} }))[0]));
  assert.ok(/Banco Central/.test(ft.lugaresDaPauta(base({ pauta: { titulo_curto: 'Banco Central sobe juros' }, conteudo: {} })).join('|')));
  assert.deepStrictEqual(ft.lugaresDaPauta(base({ pauta: { titulo_curto: 'assunto qualquer' }, conteudo: {} })), []);
  // agências não buscam; livres buscam o lugar (ou o 1º termo do tema); Pixabay, os termos do tema em inglês
  assert.deepStrictEqual(ft.buscasDoBanco('agencias', p), ['']);
  assert.deepStrictEqual(ft.buscasDoBanco('wikimedia', p), ['Supremo Tribunal Federal fachada', 'plenário Supremo Tribunal Federal']);
  assert.ok(/courthouse/.test(ft.buscasDoBanco('pixabay', p)[0]));
  const semLugar = base({ conteudo: { manchete: 'Auxílio de R$ 6,2 mil', gancho: 'x' } });
  assert.deepStrictEqual(ft.lugaresDaPauta(semLugar), []);
  assert.deepStrictEqual(ft.buscasDoBanco('openverse', semLugar), [ft.escolherTermoFoto(semLugar)[0]], 'sem lugar: o 1º termo do tema');
  assert.deepStrictEqual(ft.ordemBancos({ fotos_bancos: ['Pixabay', 'xx', 'wikimedia'] }), ['pixabay', 'wikimedia']);
  assert.deepStrictEqual(ft.ordemBancos({}), ['agencias', 'oficiais', 'wikimedia', 'openverse', 'pixabay']);
});
tf('fotos: licença — NC e ND nunca; BY-SA só se estiver na lista do config', () => {
  assert.strictEqual(ft.classeLicenca('cc-by-sa-4.0'), 'by-sa');
  assert.strictEqual(ft.classeLicenca('CC BY 2.0'), 'by');
  assert.strictEqual(ft.classeLicenca('pd'), 'pdm');
  assert.strictEqual(ft.classeLicenca('cc0'), 'cc0');
  assert.strictEqual(ft.classeLicenca('cc-by-nc-2.0'), null);
  assert.strictEqual(ft.classeLicenca('by-nd'), null);
  assert.ok(ft.licencaLivre('by-sa', ['cc0', 'pdm', 'by', 'by-sa']) && !ft.licencaLivre('by-sa', ['cc0', 'pdm', 'by']));
  assert.strictEqual(ft.nomeLicenca('cc-by-2.0'), 'CC BY 2.0');
  assert.strictEqual(ft.nomeLicenca('by-sa', '4.0'), 'CC BY-SA 4.0');
  assert.strictEqual(ft.nomeLicenca('pd'), 'domínio público');
  const cr = ft.creditoLicenca('Wikimedia', '<a href="x">Marinelson Almeida - Fotógrafo Oficial</a>', 'CC BY 2.0');
  assert.ok(!/<|-…/.test(cr) && /^Foto: Marinelson Almeida… · CC BY 2\.0 · Wikimedia$/.test(cr), cr);
  assert.ok(!/ /.test(ft.creditoLicenca('Openverse', 'Agência Senado from Brasilia, Brazil', 'CC BY 2.0')), 'crédito inteiriço');
  assert.ok(/Agência Senado ·/.test(ft.creditoLicenca('Openverse', 'Agência Senado from Brasilia, Brazil', 'CC BY 2.0')));
});
tf('fotos: foto da matéria só com crédito da própria agência (Reuters, Divulgação, Reprodução ficam de fora)', () => {
  const ab = ft.agenciaDe('https://agenciabrasil.ebc.com.br/politica/noticia/2026-12/x');
  const sen = ft.agenciaDe('https://www12.senado.leg.br/noticias/materias/2026/12/07/x');
  const cam = ft.agenciaDe('https://www.camara.leg.br/noticias/1326129-x');
  assert.ok(ab && sen && cam && !ft.agenciaDe('https://g1.globo.com/x'));
  const og = (img, cred) => '<meta property="og:image" content="' + img + '"/><figcaption class="credito-foto abs-position">' + cred + '</figcaption>';
  const r = ft.fotoDaMateria(og('https://imagens.ebc.com.br/a.jpg', '© Marcelo Camargo/Agência Brasil'), ab);
  assert.strictEqual(r.url, 'https://imagens.ebc.com.br/a.jpg');
  assert.strictEqual(r.credito, 'Foto: Marcelo Camargo/Agência Brasil');
  for (const ruim of ['© Reprodução vídeo/@LulaOficial', 'Reuters/Adriano Machado/Agência Brasil', 'Divulgação/Agência Brasil', 'Fulano/Getty Images'])
    assert.strictEqual(ft.fotoDaMateria(og('https://imagens.ebc.com.br/a.jpg', ruim), ab), null, ruim);
  assert.strictEqual(ft.fotoDaMateria(og('https://x/logo.png', 'Marcelo/Agência Brasil'), ab), null, 'logo do site não é foto');
  const s = ft.fotoDaMateria('<meta property="og:image" content="https://www12.senado.leg.br/f.jpg"><img credito="Waldemir Barreto/Agência Senado">', sen);
  assert.ok(/Waldemir/.test(s.credito));
  const c = ft.fotoDaMateria('<figure class="materia__midia"><img src="https://www.camara.leg.br/midias/image/a-600x400.jpg"></figure>'
    + '<span class="creditos-imagem">Kayo Magalhães / Câmara dos Deputados</span>', cam);
  assert.strictEqual(c.url, 'https://www.camara.leg.br/midias/image/a.jpg');
  assert.strictEqual(c.credito, 'Foto: Kayo Magalhães / Câmara dos Deputados (Agência Câmara)', 'a assinatura que a agência pede; longo pode quebrar');
  const p = base({ materias: [{ url: 'https://www.camara.leg.br/noticias/1' }, { url: 'https://g1.globo.com/2' }],
    pauta: { titulo_curto: 'x', noticia: { link: 'https://agenciabrasil.ebc.com.br/n https://www.camara.leg.br/noticias/1' } } });
  assert.deepStrictEqual(ft.fontesDaPauta(p), ['https://www.camara.leg.br/noticias/1', 'https://g1.globo.com/2', 'https://agenciabrasil.ebc.com.br/n']);
});
tf('fotos: pessoa na foto só quando a pauta é sobre ela, e nunca no tom "Mais ácido"', () => {
  const p = base({ pauta: { titulo_curto: 'Alcolumbre engaveta a PEC' }, conteudo: { gancho: 'O presidente do Senado segurou' } });
  assert.strictEqual(ft.regraPessoas(p, {}), 'so_quando_sobre_ela');
  assert.ok(ft.pessoaPermitida('Fachada do Supremo Tribunal Federal (STF)', p, 'nunca'), 'lugar passa sempre');
  assert.ok(ft.pessoaPermitida('Senador Davi Alcolumbre durante sessão', p, 'so_quando_sobre_ela'), 'a pessoa da pauta pode');
  assert.ok(!ft.pessoaPermitida('Senador Renan Calheiros durante sessão', p, 'so_quando_sobre_ela'), 'outra pessoa não');
  assert.ok(!ft.pessoaPermitida('Senador Davi Alcolumbre durante sessão', p, 'nunca'));
  assert.ok(ft.pessoaPermitida('portrait of a man', p, 'livre'));
  const acida = base({ historico: [{ acao: 'reescrito (acido, v2)' }] });
  assert.strictEqual(ft.regraPessoas(acida, { fotos_pessoas: 'so_quando_sobre_ela' }), 'nunca');
  assert.strictEqual(ft.regraPessoas(acida, { fotos_pessoas: 'livre' }), 'livre');
  assert.strictEqual(ft.regraPessoas(p, { fotos_pessoas: 'nunca' }), 'nunca');
});
tf('fotos: conferência — pedido com pauta, fato e regra; só aprova com "aprovada" explícito; WebP reconhecido', () => {
  const ped = ft.pedidoConferencia(base(), { banco: 'wikimedia', meta: 'Fachada do STF' }, 'nunca');
  assert.ok(/PAUTA: TJMT regulamenta/.test(ped) && /FATO PRINCIPAL: x/.test(ped) && /banco de imagens wikimedia/.test(ped) && /NENHUMA pessoa/.test(ped));
  assert.ok(/própria matéria/.test(ft.pedidoConferencia(base(), { materia: true, banco: 'agencias' }, 'so_quando_sobre_ela')));
  assert.deepStrictEqual(ft.lerVeredito({ aprovada: true, problemas: ['x'] }), { aprovada: true, problemas: [] });
  assert.strictEqual(ft.lerVeredito({ aprovada: 'sim' }).aprovada, false);
  assert.strictEqual(ft.lerVeredito(null).problemas[0], 'foto reprovada pela conferência');
  assert.strictEqual(ft.mimeDaImagem(Buffer.from('RIFF0000WEBPVP8 ')), 'image/webp');
  assert.strictEqual(ft.mimeDaImagem(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0])), 'image/png');
  assert.strictEqual(ft.mimeDaImagem(Buffer.from([0xff, 0xd8, 0xff])), 'image/jpeg');
  assert.ok(/Capitólio/.test(require('./prompts').SYS_CONFERE_FOTO) && /PESSOAS/.test(require('./prompts').SYS_CONFERE_FOTO));
});
tf('fotos: crédito na legenda só quando a licença pede e se couber no Instagram', () => {
  assert.strictEqual(ft.legendaComCredito('Texto', { credito: 'Foto: Pixabay', livre: '' }), 'Texto');
  assert.strictEqual(ft.legendaComCredito('Texto', { credito: 'Foto: X · CC0', livre: 'cc0' }), 'Texto');
  assert.strictEqual(ft.legendaComCredito('Texto', { credito: 'Foto: Fulano · CC BY 2.0', livre: 'by' }), 'Texto\n\n📷 Foto: Fulano · CC BY 2.0');
  assert.ok(/Agência Câmara/.test(ft.legendaComCredito('T', { credito: 'Foto: K / Câmara (Agência Câmara)', livre: 'agencia' })));
  assert.strictEqual(ft.legendaComCredito('a'.repeat(2190), { credito: 'Foto: Fulano · CC BY 2.0', livre: 'by' }), 'a'.repeat(2190), 'não cabe: fica só no rodapé');
  assert.strictEqual(ft.legendaComCredito('Texto', null), 'Texto');
});

// a busca inteira com bancos, download e IA de mentira (sem internet)
t('fotos (v13.1): banco "oficiais" só aceita autor de conta oficial, sem ligar para acento e caixa', () => {
  const ft = require('./foto');
  assert.ok(ft.BANCOS.oficiais && ft.ordemBancos({}).indexOf('oficiais') === 1);
  assert.ok(ft.ehOficial('Agencia Senado') && ft.ehOficial('SENADO FEDERAL / Flickr') && ft.ehOficial('Palácio do Planalto'));
  assert.ok(!ft.ehOficial('João Fotógrafo') && !ft.ehOficial('') && !ft.ehOficial('Ministro X', ['STF']));
  assert.deepStrictEqual(ft.buscasDoBanco('oficiais', base({ pauta: { titulo_curto: 'STF solta condenados' }, conteudo: { gancho: 'x' } })), ft.buscasDoBanco('wikimedia', base({ pauta: { titulo_curto: 'STF solta condenados' }, conteudo: { gancho: 'x' } })));
});
(async () => {
  const assert2 = require('assert');
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const cfg = { fotos_bancos: ['agencias', 'wikimedia', 'pixabay'], fotos_pessoas: 'so_quando_sobre_ela', fotos_conferencias_max: 3 };
  const p = base({ pauta: { titulo_curto: 'STF solta condenados' }, conteudo: { gancho: 'O Supremo de novo' } });
  const chamados = [];
  const bancos = {
    agencias: async () => [{ id: 'agencia:1', banco: 'agencias', url: 'u0', credito: 'Foto: A/Agência Senado', materia: true, meta: '' }],
    wikimedia: async t => { chamados.push(t); return [
      { id: 'w:1', banco: 'wikimedia', url: 'u1', credito: 'c1', livre: 'by', meta: 'Ministro Gilmar Mendes durante sessão' },
      { id: 'w:2', banco: 'wikimedia', url: 'u2', credito: 'c2', livre: 'by', meta: 'Parliament building Lisbon' },
      { id: 'w:3', banco: 'wikimedia', url: 'u3', credito: 'Foto: STF', livre: 'pdm', meta: 'Fachada do STF' }]; },
    pixabay: async () => [{ id: 'p:1', banco: 'pixabay', url: 'u4', credito: 'Foto: Pixabay', meta: 'courthouse' }] };
  const vistos = [];
  try {
    // a IA reprova a foto da matéria (gente de outra pauta) e o Capitólio; o retrato de ministro sai pelo metadado, sem gastar IA
    let r = await ft.buscarFotoDaPauta(p, { cfg, bancos, baixar: async () => jpg,
      conferir: async (buf, cand) => { vistos.push(cand.id); return cand.id === 'w:3' ? { aprovada: true, problemas: [] } : { aprovada: false, problemas: ['outro assunto'] }; } });
    assert2.deepStrictEqual(vistos, ['agencia:1', 'w:2', 'w:3']);
    assert2.ok(r && r.banco === 'wikimedia' && r.credito === 'Foto: STF' && r.conferida && r.livre === 'pdm' && /^data:image\/jpeg;base64,/.test(r.dataUri));
    assert2.strictEqual(chamados[0], 'Supremo Tribunal Federal fachada');
    // sem conferência, sem foto (28/12/2026): IA fora do ar ou teto atingido → a arte sai sem foto; só com fotos_conferir: false entra
    r = await ft.buscarFotoDaPauta(p, { cfg, bancos, baixar: async () => jpg, conferir: async () => { throw new Error('Gemini 429'); } });
    assert2.strictEqual(r, null, 'ninguém olhou: não entra');
    let n = 0;
    r = await ft.buscarFotoDaPauta(p, { cfg: Object.assign({}, cfg, { fotos_conferencias_max: 1, fotos_bancos: ['wikimedia'] }), bancos, baixar: async () => jpg,
      conferir: async () => { n++; return { aprovada: false, problemas: ['x'] }; } });
    assert2.ok(n === 1 && r === null);
    r = await ft.buscarFotoDaPauta(p, { cfg: Object.assign({}, cfg, { fotos_conferir: false }), bancos, baixar: async () => jpg });
    assert2.ok(r && r.banco === 'wikimedia' && r.conferida === false);
    // clipe do Reel: sem conferência sai; com a IA caída, para de perguntar depois de 2 tentativas
    const rev = require('./revisor'), serve = rev.fundoServe; let perguntas = 0;
    rev.fundoServe = async () => { perguntas++; throw new Error('503'); };
    const clipes = [[{ url: 'a' }, { url: 'b' }, { url: 'c' }]];
    try { await rev.revisarFundos([{ fala: 'x', tela: '' }], clipes, async () => [], '.', new Set()); } finally { rev.fundoServe = serve; }
    assert2.deepStrictEqual([clipes[0].length, perguntas], [0, 2]);
    // nada serve: null (a arte sai sem foto); download que falha pula para a próxima
    assert2.strictEqual(await ft.buscarFotoDaPauta(p, { cfg, bancos, baixar: async () => { throw new Error('404'); }, conferir: async () => ({ aprovada: true, problemas: [] }) }), null);
    console.log('✅ fotos: a busca confere com a IA, pula retrato de outra pessoa pelo metadado e, sem conferência, fica sem foto nem clipe');
  } catch (e) { console.error('❌ busca de fotos com bancos de mentira:', e.message); process.exitCode = 1; }
})();
