// Testes das regras do robô (não usa internet nem gasta créditos). Rodar: npm test
const assert = require('assert');
require('./cta').definir('');   // os testes antigos usam o CTA da IA; o CTA fixo tem teste próprio
const r = require('./diario');
const rr = r;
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
const base = () => ({ linha: 'libertário', gancho: 'Corte de gastos? Só pra você.', legenda: 'O show saiu caro. Segundo o g1, custou R$ 320 mil.\n\nOs dois lados fazem igual.', cta: 'Manda pro amigo que paga imposto.',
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
  const s3 = Array.from({ length: 3 }, () => ({ titulo: 'Título curto', texto: 'Texto de apoio.', visual: '' }));
  assert.ok(/carrossel com 4 slides/.test(r.travas(car, Object.assign(base(), { slides: s3 }), c0).alertas.join()));
  const k = Object.assign(base(), { slides: s3.concat(s3) });
  assert.deepStrictEqual(r.travas(car, k, c0).alertas, []);
  r.travas(car, k, c0);   // rodar de novo não duplica o slide final
  assert.strictEqual(k.slides.length, 7); assert.strictEqual(k.slides[6].titulo, k.cta);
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
  k.legenda = 'Show caro. Segundo a Gazeta do Povo e o UOL, o show custou R$ 320 mil. Segundo a AGU, tudo certo.';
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
console.log('\n' + n + ' testes passaram.');
