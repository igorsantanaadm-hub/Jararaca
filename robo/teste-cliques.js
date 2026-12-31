// Testes da Fase 2 (cliques do Telegram) — não usa internet nem gasta créditos. Rodar: npm test
const assert = require('assert');
require('./cotas').CONFIG.ligado = false;   // os testes nunca mexem no dados/cotas.json de verdade
require('./cta').definir('');   // os testes antigos usam o CTA da IA; o CTA fixo tem teste próprio
const { lerCallback, aplicarAcao, diagnosticoFilaVazia, textoPronta } = require('./cliques');
require('./cliques').AGENDA_TESTE.horas = [12, 19];   // os testes da agenda conferem o mecanismo com 2 horários; o de 1 por dia tem teste próprio
let n = 0; const t = (nome, f) => { f(); n++; console.log('✅ ' + nome); };

// pauta de mentira para os testes
const nova = extra => Object.assign({
  id: 'J261112-1', status: 'pendente', versao: 1, alertas: [],
  conteudo: { gancho: 'Gancho A', ganchos_alternativos: ['Gancho B', 'Gancho C'] },
  telegram: { message_ids: [10, 11] }, historico: [{ ts: 'x', acao: 'criado' }]
}, extra || {});

t('fila vazia: webhook ativo e cliques parados viram erro; fila limpa não', () => {
  assert.ok(/webhook ativo/.test(diagnosticoFilaVazia({ url: 'https://x.workers.dev' })));
  assert.ok(/2 clique/.test(diagnosticoFilaVazia({ url: '', pending_update_count: 2 })));
  assert.strictEqual(diagnosticoFilaVazia({ url: '', pending_update_count: 0 }), null);
  assert.strictEqual(diagnosticoFilaVazia({}), null);
});
t('pronta: a mensagem de publicar mostra a legenda inteira', () => {
  assert.ok(/LEGENDA[\s\S]*Texto da legenda\n\n#jararaca/.test(textoPronta('J261112-1', 'Texto da legenda\n\n#jararaca')));
  assert.ok(/legenda vazia/.test(textoPronta('J261112-1', '  ')));
  assert.ok(textoPronta('J261112-1', 'x'.repeat(5000)).length <= 4000);
});
t('callback: lê ação e id no formato certo', () => {
  assert.deepStrictEqual(lerCallback('ap|J261112-1'), { acao: 'ap', id: 'J261112-1' });
  assert.deepStrictEqual(lerCallback('gc|J261231-12'), { acao: 'gc', id: 'J261231-12' });
});
t('callback: recusa dado estranho (segurança)', () => {
  assert.strictEqual(lerCallback('ap|../../etc/passwd'), null);
  assert.strictEqual(lerCallback('xx|J261112-1'), null);
  assert.strictEqual(lerCallback('ap|J261112-1|extra'), null);
  assert.strictEqual(lerCallback(''), null);
  assert.strictEqual(lerCallback(null), null);
});
t('aprovar: pendente vira aprovado e tira os botões', () => {
  const p = nova();
  const r = aplicarAcao(p, 'ap', '14:32');
  assert.strictEqual(p.status, 'aprovado');
  assert.ok(r.salvar); assert.strictEqual(r.botoes, 'nenhum');
  assert.ok(/aprovada às 14:32/.test(r.mensagem));
  assert.strictEqual(p.historico.length, 3, 'aprovado + reserva automática do horário (v12.2)');
  assert.ok(p.agendado && /Reservada para/.test(r.mensagem));
});
t('aprovar com alertas: vira aprovado_com_alertas e avisa', () => {
  const p = nova({ alertas: ['há fato de FONTE ÚNICA'] });
  const r = aplicarAcao(p, 'ap', '14:32');
  assert.strictEqual(p.status, 'aprovado_com_alertas');
  assert.ok(/COM ALERTAS/.test(r.mensagem));
});
t('clique repetido: não faz nada na segunda vez', () => {
  const p = nova({ status: 'aprovado' });
  const r = aplicarAcao(p, 'ap', '14:33');
  assert.ok(!r.salvar); assert.ok(!r.mensagem);
  assert.ok(/já aprovado/.test(r.resposta));
  assert.strictEqual(aplicarAcao(nova({ status: 'descartado' }), 'de', '14:33').salvar, undefined);
});
t('descartar: pendente vira descartado', () => {
  const p = nova();
  const r = aplicarAcao(p, 'de', '15:00');
  assert.strictEqual(p.status, 'descartado');
  assert.ok(r.salvar); assert.strictEqual(r.botoes, 'nenhum');
  assert.ok(/bloqueado/.test(r.mensagem));
});
t('ajustar: abre o submenu sem mudar o status', () => {
  const p = nova();
  const r = aplicarAcao(p, 'aj', '15:00');
  assert.strictEqual(p.status, 'pendente');
  assert.strictEqual(r.botoes, 'submenu'); assert.ok(!r.salvar);
});
t('voltar: fecha o submenu e devolve os botões principais', () => {
  const r = aplicarAcao(nova(), 'ca', '15:00');
  assert.strictEqual(r.botoes, 'principal'); assert.ok(!r.salvar);
});
t('trocar gancho: usa o alternativo, guarda o antigo no fim da fila e soma a versão', () => {
  const p = nova();
  const r = aplicarAcao(p, 'gc', '15:01');
  assert.strictEqual(p.conteudo.gancho, 'Gancho B');
  assert.deepStrictEqual(p.conteudo.ganchos_alternativos, ['Gancho C', 'Gancho A']);
  assert.strictEqual(p.versao, 2);
  assert.ok(r.salvar); assert.ok(/novo gancho/.test(r.mensagem));
  // trocando de novo, roda a fila
  aplicarAcao(p, 'gc', '15:02');
  assert.strictEqual(p.conteudo.gancho, 'Gancho C');
  assert.strictEqual(p.versao, 3);
});
t('trocar gancho sem alternativo: só avisa, não mexe em nada', () => {
  const p = nova({ conteudo: { gancho: 'Único', ganchos_alternativos: [] } });
  const r = aplicarAcao(p, 'gc', '15:03');
  assert.ok(!r.salvar); assert.strictEqual(p.versao, 1);
  assert.ok(/não há gancho alternativo/.test(r.resposta));
});
t('pauta que não existe: responde sem quebrar', () => {
  const r = aplicarAcao(null, 'ap', '15:04');
  assert.ok(/não encontrada/.test(r.resposta)); assert.ok(!r.salvar);
});
t('pauta fechada não aceita trocar gancho', () => {
  const p = nova({ status: 'aprovado' });
  const r = aplicarAcao(p, 'gc', '15:05');
  assert.ok(!r.salvar); assert.strictEqual(p.conteudo.gancho, 'Gancho A');
});

// ---- revisão de 19/11: publicação à prova de repetição e número de pauta sem colisão
t('post já no ar: a legenda bate mesmo com quebras de linha diferentes', () => {
  const { mesmaLegenda } = require('./instagram');
  assert.ok(mesmaLegenda('Texto do post.\n\nManda pro amigo.', 'Texto do post.\r\n\r\nManda pro amigo. '));
  assert.ok(!mesmaLegenda('Texto do post.', 'Outro texto.'));
  assert.ok(!mesmaLegenda('', ''), 'legenda vazia nunca conta como "já publicado"');
  assert.ok(!mesmaLegenda(undefined, 'x'));
});
t('número da pauta: maior existente + 1, não a contagem', () => {
  const { proximoNumero } = require('./diario');
  assert.strictEqual(proximoNumero([], 'J261119'), 1);
  assert.strictEqual(proximoNumero(['J261119-1.json', 'J261119-3.json', 'J261118-7.json', 'J261119-2-arte'], 'J261119'), 4);
});

t('/pauta aprovar e /pauta descartar (botões da Central) valem como o clique; frase com algo a mais é pauta comum', () => {
  const { lerDecisao, lerCallback } = require('./cliques');
  assert.strictEqual(lerDecisao({ text: '/pauta aprovar J261229-1' }), 'ap|J261229-1');
  assert.strictEqual(lerDecisao({ text: ' /pauta@JararacaBot Descartar j261229-51 ' }), 'de|J261229-51');
  assert.deepStrictEqual(lerCallback(lerDecisao({ text: '/pauta aprovar J261229-1' })), { acao: 'ap', id: 'J261229-1' });
  for (const text of ['/pauta aprovar', '/pauta aprovar J261229-1 com foto', '/pauta Câmara vai aprovar J261229-1', 'aprovar J261229-1', '/pauta aprovar S261229-1', '']) assert.strictEqual(lerDecisao({ text }), null, text);
  assert.strictEqual(lerDecisao(undefined), null);
});
t('pauta sob encomenda: /pauta lido, pedido limpo, link e formato pedidos', () => {
  const { lerComandoPauta } = require('./cliques');
  const e = require('./encomenda');
  assert.strictEqual(lerComandoPauta({ text: '/pauta Câmara aprova\n taxa das blusinhas ' }), 'Câmara aprova taxa das blusinhas');
  assert.strictEqual(lerComandoPauta({ text: '/pauta@JararacaBot taxa' }), 'taxa');
  assert.strictEqual(lerComandoPauta({ text: '/PAUTA' }), '', 'só o comando: pede o assunto');
  assert.strictEqual(lerComandoPauta({ text: '/pautas' }), null);
  assert.strictEqual(lerComandoPauta({ text: 'faz uma /pauta disso' }), null);
  assert.strictEqual(lerComandoPauta({}), null);
  assert.strictEqual(e.limparPedido('x'.repeat(5000)).length, e.LIMITE);
  assert.strictEqual(e.linkDoPedido('veja https://g1.globo.com/economia/noticia/x.ghtml).'), 'https://g1.globo.com/economia/noticia/x.ghtml');
  assert.strictEqual(e.linkDoPedido('sem link'), '');
  const todos = ['reel_narrado', 'carrossel', 'imagem'];
  assert.strictEqual(e.formatoDoPedido('carrossel sobre a taxa', todos), 'carrossel');
  assert.strictEqual(e.formatoDoPedido('faz um reel da taxa', todos), 'reel_narrado');
  assert.strictEqual(e.formatoDoPedido('taxa das blusinhas', todos), '', 'sem formato: a IA escolhe');
  assert.strictEqual(e.formatoDoPedido('https://site.com/video/123 taxa', todos), '', 'palavra dentro do link não conta');
  assert.strictEqual(e.formatoDoPedido('reel_trecho? reel', ['carrossel']), '', 'formato não permitido não vale');
  assert.strictEqual(e.formatoDoPedido('vídeo longo: a reforma tributária', todos), 'youtube_longo');
  assert.strictEqual(e.formatoDoPedido('YouTube tira canal do ar', todos), '', 'citar o YouTube não é pedir vídeo longo');
  assert.strictEqual(e.longoParaCortar('reels do J261220-2'), 'J261220-2');
  assert.strictEqual(e.longoParaCortar('reel do governo sobre a taxa'), '');
});
t('retrospectiva (24/12): o pedido vira o especial de vídeo longo, não uma notícia; manchete, link e carrossel seguem comuns', () => {
  const { ehRetrospectiva } = require('./encomenda');
  for (const s of ['retrospectiva 2026', 'Retrospectiva', 'vídeo longo de retrospectiva do ano', 'faz uma retrospectiva 2026', 'youtube: retrospectiva']) assert.ok(ehRetrospectiva(s), s);
  for (const s of ['Câmara divulga retrospectiva 2026', 'retrospectiva https://g1.globo.com/x', 'carrossel retrospectiva 2026', 'taxa das blusinhas', '']) assert.ok(!ehRetrospectiva(s), s);
});
t('pauta sob encomenda: números em faixa própria (51+), o diário e os especiais seguem do 1', () => {
  const { proximoNumero } = require('./diario');
  const dia = ['J261203-1.json', 'J261203-2.json', 'J261203-51.json', 'J261203-52-arte'];
  assert.strictEqual(proximoNumero(dia, 'J261203'), 3, 'encomenda não empurra o número do diário');
  assert.strictEqual(proximoNumero(dia, 'J261203', true), 52);
  assert.strictEqual(proximoNumero(['J261203-1.json'], 'J261203', true), 51);
});
t('pauta sob encomenda: o diário lembra o assunto (não repete no dia seguinte); título do pedido não libera número', () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const d = require('./diario');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jararaca-'));
  try {
    const noticia = { titulo: 'Câmara aprova taxa das blusinhas de 20%', chave: 'camara aprova taxa das blusinhas', encomenda: true };
    const base = { pauta: { titulo_curto: 'Taxa das blusinhas', noticia }, criado: new Date().toISOString() };
    fs.writeFileSync(path.join(dir, 'J261203-51.json'), JSON.stringify(Object.assign({ encomenda: { pedido: 'x' } }, base)));
    fs.writeFileSync(path.join(dir, 'J261203-1.json'), JSON.stringify(Object.assign({}, base, { pauta: { titulo_curto: 'Outra', noticia: { chave: 'outra' } } })));
    fs.writeFileSync(path.join(dir, 'J261120-51.json'), JSON.stringify(Object.assign({ encomenda: {} }, base, { criado: '2026-11-20T10:00:00Z',
      pauta: { titulo_curto: 'Velha', noticia: { chave: 'velha' } } })));
    const m = {};
    assert.strictEqual(d.lembrarEncomendas(m, dir), 1, 'só a encomenda recente');
    assert.ok(m['camara aprova taxa das blusinhas'] && m._temas.length === 1 && !m.outra && !m.velha);
    assert.strictEqual(d.lembrarEncomendas(m, dir), 0, 'não lembra duas vezes');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  // o "título" de uma encomenda saiu do pedido: o 20% só vale se estiver nos fatos checados
  const c = { afirmacoes: [{ texto: 'A Câmara aprovou a taxa.', status: 'CONFIRMADO', fontes: [1], veiculos: ['g1'] }] };
  const k = { linha: 'libertário', gancho: 'Taxa de 20%', legenda: 'A taxa é de 20%.', cta: 'Comente', story: 's', enquete: ['a', 'b'], citacao_tipo: 'nenhuma', manchete: 'Taxa de 20%' };
  const p = { formato: 'imagem', noticia: { titulo: 'Câmara aprova taxa das blusinhas de 20%' } };
  assert.ok(!d.travas(p, Object.assign({}, k), c).alertas.some(a => /não está nos fatos/.test(a)), 'notícia do diário: título da manchete vale');
  assert.ok(d.travas(Object.assign({}, p, { noticia: Object.assign({ encomenda: true }, p.noticia) }), Object.assign({}, k), c).alertas.some(a => /não está nos fatos checados: 20/.test(a)));
});

t('story: só depois do post no ar, uma vez só, e gera a arte se faltar', () => {
  assert.deepStrictEqual(lerCallback('st|J261119-1'), { acao: 'st', id: 'J261119-1' });
  assert.ok(/publique o post primeiro/.test(aplicarAcao(nova({ status: 'aprovado' }), 'st', '10:00').resposta));
  assert.ok(aplicarAcao(nova({ status: 'publicado' }), 'st', '10:00').gerarStory);
  assert.ok(aplicarAcao(nova({ status: 'publicado', story_arte: { arquivo: 'x.png' } }), 'st', '10:00').publicarStory);
  const r = aplicarAcao(nova({ status: 'publicado', story_arte: { arquivo: 'x.png' }, story_publicado: { id: '1' } }), 'st', '10:00');
  assert.ok(!r.publicarStory && /já foi publicado/.test(r.resposta));
});

// ---- v9.3: relatório de métricas (sem internet: só a montagem)
t('métricas: lê os dois jeitos da Meta, calcula as taxas e agrupa por formato', () => {
  const m = require('./metricas');
  assert.deepStrictEqual(m.lerInsights({ data: [{ name: 'reach', values: [{ value: 200 }] }, { name: 'shares', total_value: { value: 6 } }, { name: 'x' }] }), { reach: 200, shares: 6 });
  const pub = (id, formato, quando) => ({ id, status: 'publicado', formato, pauta: {}, publicacao: { id: '9' + id.slice(-1), quando } });
  const lidas = m.pautasPublicadas(['J261120-1.json', 'J261119-1.json', 'J261119-2.json', 'leia.txt'],
    n => n === 'J261119-2.json' ? { id: 'J261119-2', status: 'aprovado' } : pub(n.slice(0, 9), 'imagem', n === 'J261120-1.json' ? '2026-11-20T12:00:00Z' : '2026-11-19T12:00:00Z'));
  assert.deepStrictEqual(lidas.map(p => p.id), ['J261119-1', 'J261120-1']);   // só publicadas, na ordem em que foram ao ar
  const l = m.linha(pub('J261120-1', 'reel_narrado', '2026-11-20T12:00:00Z'), { reach: 200, likes: 10, comments: 2, shares: 6, saved: 2, ig_reels_avg_watch_time: 7300 }, Date.parse('2026-11-21T12:00:00Z'));
  assert.strictEqual(l.interacoes, 20); assert.strictEqual(l.taxa_engajamento, 10); assert.strictEqual(l.taxa_envio_salvo, 4);
  assert.strictEqual(l.tempo_medio_s, 7.3); assert.strictEqual(l.horas_no_ar, 24);
  const g = m.porGrupo([l, Object.assign({}, l, { formato: 'imagem', alcance: 50 }), Object.assign({}, l, { erro: 'x' })], 'formato');
  assert.deepStrictEqual(g.map(x => x.grupo + ':' + x.posts), ['reel_narrado:1', 'imagem:1']);   // com erro fica de fora
  assert.ok(m.resumoTelegram({ coletado_br: 'x', conta: { seguidores: 120 }, posts: [l], grupos: { formato: g } }).includes('J261120-1'));
});

t('métricas: acha o post na lista do perfil pelo id ou pelo link; erro #10 vira aviso de permissão', () => {
  const m = require('./metricas');
  const lista = [{ id: '111', like_count: 3, permalink: 'https://www.instagram.com/p/AAA/' }, { id: '222', like_count: 5, permalink: 'https://www.instagram.com/reel/BBB/' }];
  assert.strictEqual(m.acharNoPerfil(lista, { id: '222' }).like_count, 5);
  assert.strictEqual(m.acharNoPerfil(lista, { id: '999', permalink: 'https://www.instagram.com/p/AAA' }).id, '111');
  assert.strictEqual(m.acharNoPerfil(lista, { id: '999' }), null);
  assert.ok(/instagram_manage_insights/.test(m.avisoPermissao([], '(#10) Application does not have permission for this action (código 10)')));
  assert.ok(/instagram_manage_insights/.test(m.avisoPermissao([{ erro: 'sem permissão de leitura na Meta (veja o aviso)' }], '')));
  assert.strictEqual(m.avisoPermissao([{ alcance: 10 }], ''), '');
});
t('arte pronta: horários direto na mensagem (sem o passo 🕗 Agendar); ✖️ só com agendamento marcado', () => {
  const { PRONTA } = require('./cliques');
  const cod = k => k.inline_keyboard.flat().map(b => b.callback_data.split('|')[0]);
  assert.deepStrictEqual(cod(PRONTA('J261125-1', null, new Date(), [])), ['pb', 'dt', 'dt', 'dt', 'dt', 'ah', 'vg', 'aj', 'de']);
  // v12.5: já agendada → Trocar horário / Publicar agora / Tirar da agenda / Descartar / Ajustar / Ver agenda
  assert.deepStrictEqual(cod(PRONTA('J261125-1', '2026-11-25T22:00:00.000Z', new Date(), [])), ['ag', 'pb', 'a0', 'de', 'aj', 'vg']);
  assert.ok(PRONTA('J261125-1', null, new Date(), []).inline_keyboard.flat().every(b => /\|J261125-1(\|\d{8})?$/.test(b.callback_data)));
});

// ---- v12.2: o Aprovar já reserva o horário
t('aprovar: reserva o próximo 12h/19h livre na ordem dos cliques (duas seguidas = 12h e 19h)', () => {
  const { aplicarAcao, textoPronta } = require('./cliques');
  const ter10h = new Date('2026-12-01T13:00:00Z');   // terça 01/12/2026 10:00 em Brasília
  const pa = { id: 'J261201-1', status: 'pendente', formato: 'carrossel', alertas: [], historico: [] };
  const pb = { id: 'J261201-2', status: 'pendente', formato: 'reel_narrado', alertas: ['x'], historico: [] };
  const r1 = aplicarAcao(pa, 'ap', '10:00', ter10h, null, []);
  assert.strictEqual(pa.agendado, '2026-12-01T15:00:00.000Z'); assert.ok(/Reservada para hoje 12h/.test(r1.mensagem));
  const lista = [{ id: pa.id, quando: pa.agendado }];
  aplicarAcao(pb, 'ap', '10:00', ter10h, null, lista);
  assert.strictEqual(pb.agendado, '2026-12-01T22:00:00.000Z', 'a 2ª aprovação pega as 19h');
  const pc = { id: 'J261201-3', status: 'pendente', formato: 'imagem', alertas: [], historico: [] };
  aplicarAcao(pc, 'ap', '10:00', ter10h, null, lista.concat([{ id: pb.id, quando: pb.agendado }]));
  assert.strictEqual(pc.agendado, '2026-12-02T15:00:00.000Z', 'a 3ª vai para amanhã 12h');
  // às 15h só sobra o 19h de hoje (regra "a": aproveita o horário)
  const pd = { id: 'J261201-4', status: 'pendente', formato: 'imagem', alertas: [], historico: [] };
  aplicarAcao(pd, 'ap', '15:00', new Date('2026-12-01T18:00:00Z'), null, []);
  assert.strictEqual(pd.agendado, '2026-12-01T22:00:00.000Z');
  // trecho real e vídeo longo não entram sozinhos; quem já tinha horário mantém
  const tr = { id: 'J261201-5', status: 'pendente', formato: 'reel_trecho', alertas: [], historico: [] };
  aplicarAcao(tr, 'ap', '10:00', ter10h, null, []); assert.ok(!tr.agendado);
  const ja = { id: 'J261201-6', status: 'pendente', formato: 'imagem', alertas: [], historico: [], agendado: '2026-12-05T11:00:00.000Z' };
  aplicarAcao(ja, 'ap', '10:00', ter10h, null, []); assert.strictEqual(ja.agendado, '2026-12-05T11:00:00.000Z');
  assert.ok(/^🗓 J261201-1 vai ao ar /.test(textoPronta('J261201-1', 'leg', pa.agendado)));
});

// ---- v12.1: agenda dos próximos dias
t('1 vídeo por dia: com só as 19h na agenda, a 1ª pega hoje e a notícia seguinte não vai para outro dia', () => {
  const c = require('./cliques'); c.AGENDA_TESTE.horas = [19];
  try {
    const agora = new Date('2026-12-22T17:40:00Z');   // 14h40 de Brasília, logo depois da rodada
    const p = nova({ id: 'J261222-1', criado: '2026-12-22T17:30:00Z', formato: 'reel_narrado' });
    assert.strictEqual(c.proximaVaga(agora, [], p.id, p), '2026-12-22T22:00:00.000Z');
    const p2 = nova({ id: 'J261222-2', criado: '2026-12-22T17:30:00Z', formato: 'reel_narrado' });
    assert.strictEqual(c.proximaVaga(agora, [{ id: p.id, quando: '2026-12-22T22:00:00.000Z' }], p2.id, p2), null);
  } finally { c.AGENDA_TESTE.horas = [12, 19]; }
});
t('agenda: botões mostram os próximos 12h/19h livres e pulam o horário ocupado', () => {
  const { PRONTA, lerCallback } = require('./cliques');
  const ter15h = new Date('2026-12-01T18:00:00Z');   // terça 01/12/2026 15:00 em Brasília
  const outra = [{ id: 'J261201-9', quando: '2026-12-01T22:00:00.000Z', formato: 'carrossel', titulo: 'x' }];   // hoje 19h ocupado
  const vagas = PRONTA('J261201-2', null, ter15h, outra).inline_keyboard.flat().filter(b => b.callback_data.startsWith('dt|'));
  assert.deepStrictEqual(vagas.map(b => b.callback_data.split('|')[2]), ['26120212', '26120219', '26120312', '26120319']);
  assert.ok(/amanhã 12h/.test(vagas[0].text));
  // o próprio horário da pauta não conta como ocupado (dá para trocar de horário)
  const propria = [{ id: 'J261201-2', quando: '2026-12-01T22:00:00.000Z' }];
  assert.strictEqual(PRONTA('J261201-2', null, ter15h, propria).inline_keyboard.flat().find(b => b.callback_data.startsWith('dt|')).callback_data.split('|')[2], '26120119');
  assert.deepStrictEqual(lerCallback('dt|J261201-2|26120219'), { acao: 'dt', id: 'J261201-2', slot: '26120219' });
  assert.strictEqual(lerCallback('dt|J261201-2'), null);
  assert.strictEqual(lerCallback('ap|J261201-2|26120219'), null);
});
t('agenda: botão de dia agenda no horário certo e recusa horário vencido', () => {
  const { aplicarAcao, isoDoSlot } = require('./cliques');
  const ter15h = new Date('2026-12-01T18:00:00Z');
  assert.strictEqual(isoDoSlot('26120219'), '2026-12-02T22:00:00.000Z');
  const p = { id: 'J261201-2', status: 'aprovado', arte: { arquivos: ['a.png'] }, historico: [], pauta: { titulo_curto: 'Sabesp sobe a conta' }, formato: 'imagem' };
  const r = aplicarAcao(p, 'dt', '15:00', ter15h, '26120219', []);
  assert.strictEqual(p.agendado, '2026-12-02T22:00:00.000Z');
  assert.ok(r.salvar && /AGENDA/.test(r.mensagem) && /amanhã 19h — J261201-2/.test(r.mensagem));
  const velho = aplicarAcao(p, 'dt', '15:00', ter15h, '26113012', []);
  assert.ok(/já passou/.test(velho.resposta) && p.agendado === '2026-12-02T22:00:00.000Z');
});
t('agenda: "Ver agenda" lista os agendados em ordem e os horários livres', () => {
  const { aplicarAcao } = require('./cliques');
  const ter15h = new Date('2026-12-01T18:00:00Z');
  const lista = [{ id: 'J261201-3', quando: '2026-12-03T15:00:00.000Z', formato: 'reel_narrado', titulo: 'B' },
    { id: 'J261201-2', quando: '2026-12-01T22:00:00.000Z', formato: 'imagem', titulo: 'A' }];
  const r = aplicarAcao(null, 'vg', '15:00', ter15h, null, lista);
  assert.ok(r.mensagem.indexOf('J261201-2') < r.mensagem.indexOf('J261201-3'));
  assert.ok(/hoje 19h — J261201-2/.test(r.mensagem));
  assert.ok(/Livres[\s\S]*amanhã 12h/.test(r.mensagem) && !/Livres[\s\S]*hoje 19h/.test(r.mensagem));
});

console.log('\n' + n + ' testes da Fase 2 passaram.');

// ---- v3.2: botão de foto
const t2 = (nome, f) => { f(); console.log('✅ ' + nome); };
t2('foto: liga/desliga e apaga a arte antiga para regenerar', () => {
  const { lerCallback: lc, aplicarAcao: aa } = require('./cliques');
  assert.deepStrictEqual(lc('ft|J261113-2'), { acao: 'ft', id: 'J261113-2' });
  const p = nova({ status: 'aprovado', arte: { variante: 'numero' } });
  const r = aa(p, 'ft', '13:30');
  assert.ok(p.sem_foto); assert.ok(!p.arte); assert.ok(r.salvar);
  assert.ok(/SEM foto/.test(r.resposta));
  const r2 = aa(p, 'ft', '13:31');
  assert.ok(!p.sem_foto); assert.ok(/COM foto/.test(r2.resposta));
  assert.ok(/sem arte para mudar/.test(aa(nova({ status: 'descartado' }), 'ft', '13:32').resposta));
});

t2('ajustar abre o submenu até em pauta aprovada (acesso ao botão de foto)', () => {
  const { aplicarAcao: aa } = require('./cliques');
  const r = aa(nova({ status: 'aprovado' }), 'aj', '14:20');
  assert.strictEqual(r.botoes, 'submenu');
  assert.ok(/sem efeito/.test(aa(nova({ status: 'aprovado' }), 'gc', '14:21').resposta));
});

// ---- v2.9: ajustes com IA pelo Telegram
t2('ajuste com IA: botões pedem reescrita, descartada não', () => {
  const { lerCallback: lc, aplicarAcao: aa } = require('./cliques');
  assert.deepStrictEqual(lc('mc|J261113-2'), { acao: 'mc', id: 'J261113-2' });
  assert.deepStrictEqual(lc('of|J261113-2'), { acao: 'of', id: 'J261113-2' });
  assert.strictEqual(lc('xx|J261113-2'), null);
  assert.strictEqual(aa(nova(), 'mc', '09:00').reescrita.atalho, 'curto');
  assert.strictEqual(aa(nova(), 'ma', '09:00').reescrita.atalho, 'acido');
  assert.strictEqual(aa(nova(), 'of', '09:00').reescrita.atalho, 'formato');
  // reescrever pauta já aprovada continua valendo (a arte é gerada de novo)
  assert.ok(aa(nova({ status: 'aprovado' }), 'mc', '09:00').reescrita);
  assert.ok(/descartada/.test(aa(nova({ status: 'descartado' }), 'mc', '09:00').resposta));
  assert.ok(!aa(nova({ status: 'descartado' }), 'mc', '09:00').reescrita);
});

t2('instrução escrita: só vale respondendo ao pedido do robô', () => {
  const { aplicarAcao: aa, lerInstrucaoEscrita: li } = require('./cliques');
  assert.ok(aa(nova(), 'ei', '09:00').pedirInstrucao);
  const pedido = { text: '⌨️ instrução para J261114-2\n\nResponda ESTA mensagem dizendo o que mudar.' };
  assert.deepStrictEqual(li({ text: 'começa pelo número', reply_to_message: pedido }),
    { id: 'J261114-2', texto: 'começa pelo número' });
  assert.strictEqual(li({ text: 'oi' }), null, 'mensagem solta não vira instrução');
  assert.strictEqual(li({ text: 'oi', reply_to_message: { text: 'outra mensagem qualquer' } }), null);
  assert.strictEqual(li({ text: '   ', reply_to_message: pedido }), null, 'instrução vazia não vale');
  assert.strictEqual(li({ text: 'x'.repeat(900), reply_to_message: pedido }).texto.length, 400, 'instrução é cortada em 400');
});

// ---- v4.0: publicar e agendar
t2('publicar: exige pauta aprovada e arte pronta', () => {
  const { lerCallback: lc, aplicarAcao: aa } = require('./cliques');
  assert.deepStrictEqual(lc('pb|J261114-2'), { acao: 'pb', id: 'J261114-2' });
  assert.ok(/aprove a pauta/.test(aa(nova(), 'pb', '12:00').resposta), 'pauta pendente não publica');
  assert.ok(/arte ainda não/.test(aa(nova({ status: 'aprovado' }), 'pb', '12:00').resposta));
  const pronta = nova({ status: 'aprovado', arte: { arquivos: ['pautas/x-arte/arte.png'] } });
  assert.ok(aa(pronta, 'pb', '12:00').publicar);
  assert.strictEqual(aa(pronta, 'ag', '12:00').botoes, 'agenda');
});

t2('agenda: horário que já passou vira amanhã; cancelar limpa', () => {
  const { aplicarAcao: aa } = require('./cliques');
  const p = nova({ status: 'aprovado', arte: { arquivos: ['a.png'] } });
  // 14/11/2026 15:00 em Brasília = 18:00 UTC
  const tarde = new Date('2026-11-14T18:00:00Z');
  aa(p, 'a1', '15:00', tarde);                       // 12h já passou → amanhã
  assert.strictEqual(p.agendado, '2026-11-15T15:00:00.000Z');
  aa(p, 'a2', '15:00', tarde);                       // 19h ainda vem hoje
  assert.strictEqual(p.agendado, '2026-11-14T22:00:00.000Z');
  aa(p, 'a3', '15:00', tarde);                       // amanhã 8h é sempre amanhã
  assert.strictEqual(p.agendado, '2026-11-15T11:00:00.000Z');
  const r = aa(p, 'a0', '15:00', tarde);
  assert.ok(!p.agendado && r.salvar && /cancelado/.test(r.resposta));
});

// ---- v6.0: horário livre e Worker
t2('horário livre: entende os jeitos comuns de escrever', () => {
  const { interpretarHorario: ih } = require('./cliques');
  const qua15h = new Date('2026-11-18T18:00:00Z');            // quarta 18/11/2026 15:00 em Brasília
  const iso = (s) => ih(s, qua15h).iso;
  assert.strictEqual(iso('19h'), '2026-11-18T22:00:00.000Z', 'sem dia e ainda vem: hoje');
  assert.strictEqual(iso('19:30'), '2026-11-18T22:30:00.000Z');
  assert.strictEqual(iso('9h'), '2026-11-19T12:00:00.000Z', 'sem dia e já passou: amanhã');
  assert.strictEqual(iso('amanhã 8h'), '2026-11-19T11:00:00.000Z');
  assert.strictEqual(iso('Amanha às 8h15'), '2026-11-19T11:15:00.000Z');
  assert.strictEqual(iso('hoje 21h'), '2026-11-19T00:00:00.000Z', '21h de Brasília = 0h UTC do dia seguinte');
  assert.strictEqual(iso('sex 18h30'), '2026-11-20T21:30:00.000Z');
  assert.strictEqual(iso('sexta-feira às 9h'), '2026-11-20T12:00:00.000Z');
  assert.strictEqual(iso('qua 10h'), '2026-11-25T13:00:00.000Z', 'hoje é quarta e 10h já passou: a próxima');
  assert.strictEqual(iso('qua 16h'), '2026-11-18T19:00:00.000Z', 'hoje é quarta e 16h ainda vem: hoje');
  assert.strictEqual(iso('22/11 9h'), '2026-11-22T12:00:00.000Z');
  assert.strictEqual(iso('01/12/2026 09:05'), '2026-12-01T12:05:00.000Z');
  assert.strictEqual(iso('1/1/27 8h'), '2027-01-01T11:00:00.000Z');
});
t2('horário livre: recusa o que não dá, com explicação', () => {
  const { interpretarHorario: ih } = require('./cliques');
  const qua15h = new Date('2026-11-18T18:00:00Z');
  const erro = (s) => ih(s, qua15h).erro || '';
  assert.ok(/não achei a hora/.test(erro('amanhã')));
  assert.ok(/não achei a hora/.test(erro('sexta de manhã')));
  assert.ok(/já passou/.test(erro('hoje 10h')));
  assert.ok(/já passou/.test(erro('10/11 9h')));
  assert.ok(/inválida/.test(erro('31/11 9h')));
  assert.ok(/inválida/.test(erro('25h')));
  assert.ok(/60 dias/.test(erro('20/03/2027 9h')));
});
t2('horário livre: botão pede o texto e só vale respondendo ao pedido', () => {
  const { aplicarAcao: aa, lerCallback: lc, lerHorarioEscrito: lh } = require('./cliques');
  assert.deepStrictEqual(lc('ah|J261118-1'), { acao: 'ah', id: 'J261118-1' });
  assert.ok(/aprove/.test(aa(nova(), 'ah', '12:00').resposta));
  assert.ok(aa(nova({ status: 'aprovado', arte: { arquivos: ['a.png'] } }), 'ah', '12:00').pedirHorario);
  const pedido = { text: '🕗 horário para J261118-1\n\nResponda ESTA mensagem com o dia e a hora.' };
  assert.deepStrictEqual(lh({ text: 'sex 18h', reply_to_message: pedido }), { id: 'J261118-1', texto: 'sex 18h' });
  assert.strictEqual(lh({ text: 'sex 18h' }), null);
  assert.strictEqual(lh({ text: 'sex 18h', reply_to_message: { text: '⌨️ instrução para J261118-1' } }), null);
});
t2('Worker: webhook tem de apontar para ele; sem Worker, webhook é intruso', () => {
  const { diagnosticoFilaVazia: d } = require('./cliques');
  const w = 'https://jararaca.conta.workers.dev';
  assert.strictEqual(d({ url: w + '/telegram' }, w), null);
  assert.ok(/desligado/.test(d({ url: '' }, w)));
  assert.ok(/não para o Worker/.test(d({ url: 'https://outro.dev/x' }, w)));
  assert.ok(/webhook ativo/.test(d({ url: w + '/telegram' }, '')));
});

t2('Worker: endereço vem do cloudflare/endereco.txt antes do segredo', () => {
  const { enderecoWorker: e } = require('./cliques');
  const os = require('os'), fs = require('fs'), path = require('path');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'end-'));
  assert.strictEqual(e(d, { JARARACA_WORKER_URL: 'https://velho.workers.dev/' }), 'https://velho.workers.dev');
  fs.mkdirSync(path.join(d, 'cloudflare'));
  fs.writeFileSync(path.join(d, 'cloudflare', 'endereco.txt'), ' https://novo.workers.dev/\n');
  assert.strictEqual(e(d, { JARARACA_WORKER_URL: 'https://velho.workers.dev' }), 'https://novo.workers.dev');
  assert.strictEqual(e(path.join(d, 'nada'), {}), '');
  // o arquivo do repositório aponta para um *.workers.dev
  assert.ok(/^https:\/\/jararaca\.[a-z0-9-]+\.workers\.dev$/.test(e()));
});

t2('publicado: a pauta congela, só o Voltar responde', () => {
  const { aplicarAcao: aa } = require('./cliques');
  const p = nova({ status: 'publicado', arte: { arquivos: ['a.png'] } });
  for (const acao of ['pb', 'mc', 'ft', 'aj', 'ap', 'de']) {
    assert.ok(/já publicado/.test(aa(p, acao, '12:00').resposta), acao + ' devia ser barrado');
  }
});

// ---- revisão de 20/11/2026
t2('horário livre: "quando" e "terminar" não viram dia da semana', () => {
  const { interpretarHorario: ih } = require('./cliques');
  const qua15h = new Date('2026-11-18T18:00:00Z');
  assert.strictEqual(ih('quando der, 19h', qua15h).iso, '2026-11-18T22:00:00.000Z', 'sem dia: hoje, não a próxima quarta');
  assert.strictEqual(ih('terça 9h', qua15h).iso, '2026-11-24T12:00:00.000Z');
  assert.strictEqual(ih('sábado 10h', qua15h).iso, '2026-11-21T13:00:00.000Z');
  assert.strictEqual(ih('dom 10h', qua15h).iso, '2026-11-22T13:00:00.000Z');
});
t2('legenda: o robô recusa antes de subir a arte o que o Instagram não aceita', () => {
  const { problemaLegenda: pl } = require('./instagram');
  assert.strictEqual(pl('Texto normal\n\n#jararaca #liberdade'), null);
  assert.ok(/vazia/.test(pl('   ')));
  assert.ok(/2\.200/.test(pl('a'.repeat(2201))));
  assert.strictEqual(pl('🐍'.repeat(2200)), null, 'emoji conta como 1 caractere');
  assert.ok(/31 hashtags/.test(pl(Array.from({ length: 31 }, (_, i) => '#tag' + i).join(' '))));
});
t2('slide de CTA: botão liga/desliga só no carrossel e manda refazer a arte', () => {
  const { aplicarAcao: aa, lerCallback: lc } = require('./cliques');
  assert.deepStrictEqual(lc('ct|J261118-1'), { acao: 'ct', id: 'J261118-1' });
  const p = nova({ formato: 'carrossel', status: 'aprovado', arte: { arquivos: ['a.png'] } });
  let r = aa(p, 'ct', '12:00');
  assert.ok(p.sem_cta && !p.arte && r.salvar && /SEM o slide/.test(r.resposta) && /regenerando/.test(r.resposta));
  r = aa(p, 'ct', '12:00');
  assert.ok(p.sem_cta === false && /COM o slide/.test(r.resposta));
  assert.ok(/só o carrossel/.test(aa(nova({ formato: 'imagem' }), 'ct', '12:00').resposta));
  assert.ok(/descartada/.test(aa(nova({ formato: 'carrossel', status: 'descartado' }), 'ct', '12:00').resposta));
});
t2('Buffer: texto cabe na rede, Instagram/Facebook nunca vão por ele, X leva só 4 imagens', () => {
  const b = require('./buffer');
  const k = { gancho: 'O auxílio que você paga', legenda: 'O TJMT criou auxílio de R$ 6,2 mil.\n\nE quem paga é você, no imposto de cada dia, sem ter sido consultado. ' + 'blá '.repeat(150),
    cta: 'Manda pro amigo.', citacaoExibida: '' };
  assert.deepStrictEqual(b.redesEscolhidas({ buffer_redes: ['Threads', 'instagram', 'facebook', 'twitter', 'threads', ''] }), ['threads', 'twitter']);
  assert.deepStrictEqual(b.redesEscolhidas({}), []);
  const x = b.textoParaRede('twitter', k, 'https://instagram.com/p/abc');
  assert.ok(x.length <= 280 && /Post completo: https:\/\/instagram\.com\/p\/abc$/.test(x) && x.startsWith('O auxílio'));
  assert.ok(b.textoParaRede('bluesky', k, '').length <= 300);
  assert.ok(b.textoParaRede('linkedin', k, 'x').includes('Manda pro amigo.'), 'no LinkedIn cabe a legenda inteira');
  const urls = Array.from({ length: 8 }, (_, i) => 'https://m/' + i + '.jpg');
  const m = b.montarPost({ id: 'c1', service: 'twitter' }, k, urls, '');
  assert.strictEqual(m.input.assets.length, 4);
  assert.strictEqual(m.input.mode, 'shareNow');
  assert.strictEqual(b.montarPost({ id: 'c2', service: 'threads' }, k, urls, '').input.assets.length, 8);
  assert.ok(b.montarPost({ id: 'c3', service: 'youtube' }, k, urls, '').pular);
  assert.ok(/BUFFER_PINTEREST_BOARD/.test(b.montarPost({ id: 'c4', service: 'pinterest' }, k, urls, '').pular));
});
t2('Reel: aprovar avisa que o vídeo demora; só tenta de novo depois de falha registrada', () => {
  const { aplicarAcao: aa } = require('./cliques');
  const p = nova({ formato: 'reel_narrado' });
  assert.ok(/vídeo chega em alguns minutos/.test(aa(p, 'ap', '12:00').mensagem));
  assert.ok(/já aprovado/.test(aa(p, 'ap', '12:01').resposta), 'clique duplo sem falha: sem efeito');
  p.falhas_arte = 3;
  const r = aa(p, 'ap', '12:02');
  assert.ok(r.salvar && /gerando o vídeo de novo/.test(r.resposta) && !p.falhas_arte);
  assert.ok(/vídeo ainda não ficou pronto/.test(aa(nova({ formato: 'reel_narrado', status: 'aprovado' }), 'pb', '12:00').resposta));
});
t2('Buffer: Reel vai como vídeo; YouTube ganha título e perde < >', () => {
  const b = require('./buffer');
  const k = { gancho: 'Senado aprova <gasto> recorde', legenda: 'Texto <curto>.', cta: 'Segue.' };
  const yt = b.montarPost({ id: 'y', service: 'youtube' }, k, ['https://m/reel.mp4'], '', true).input;
  assert.deepStrictEqual(yt.assets, [{ video: { url: 'https://m/reel.mp4' } }]);
  assert.ok(!/[<>]/.test(yt.text) && !/[<>]/.test(yt.metadata.youtube.title));
  assert.strictEqual(yt.metadata.youtube.madeForKids, false);
  assert.strictEqual(yt.metadata.youtube.categoryId, '25', 'sem categoria o Buffer recusa o Short (23/11 a 05/12)');
  assert.ok(b.montarPost({ id: 'y', service: 'youtube' }, k, ['https://m/1.jpg'], '', false).pular, 'imagem não vai para o YouTube');
  assert.strictEqual(b.montarPost({ id: 't', service: 'tiktok' }, k, ['https://m/reel.mp4'], '', true).input.assets[0].video.url, 'https://m/reel.mp4');
});
t2('Buffer: chave colada mascarada (••••) vira aviso claro, sem chamar a API', async () => {
  const b = require('./buffer'); const antes = process.env.BUFFER_API_KEY;
  process.env.BUFFER_API_KEY = '••••••••abcd';
  try { await assert.rejects(() => b.canais(), /mascarada/); } finally { if (antes === undefined) delete process.env.BUFFER_API_KEY; else process.env.BUFFER_API_KEY = antes; }
});
t2('especiais: escolhe só o que foi aprovado/publicado na semana, sem repetir tema nem duplicar no dia', () => {
  const e = require('./especiais');
  const agora = Date.parse('2026-11-26T23:00:00Z');
  const dia = n => new Date(agora - n * 86400000).toISOString();
  const fato = t => ({ checagem: { afirmacoes: [{ texto: t, status: 'CONFIRMADO' }] } });
  const ps = [
    Object.assign({ id: 'J261125-1', status: 'publicado', criado: dia(1), pauta: { nota: 7 } }, fato('Custa R$ 6,2 mil por mês.')),
    Object.assign({ id: 'J261124-1', status: 'aprovado', criado: dia(2), pauta: { nota: 9 } }, fato('O Senado aprovou o texto.')),
    Object.assign({ id: 'J261123-1', status: 'pendente', criado: dia(3), pauta: { nota: 10 } }, fato('Nunca aprovado.')),
    Object.assign({ id: 'J261110-1', status: 'publicado', criado: dia(16), pauta: { nota: 10 } }, fato('Velho demais.')),
    Object.assign({ id: 'J261122-1', status: 'publicado', criado: dia(4), pauta: { nota: 8 } }, { checagem: { afirmacoes: [{ texto: 'Fonte única.', status: 'FONTE ÚNICA' }] } })];
  // v12.1: publicada há 5 dias (pode voltar num especial) — a de ontem (J261125-1) não pode
  ps.push(Object.assign({ id: 'J261121-1', status: 'publicado', criado: dia(5), publicacao: { quando: dia(5) }, pauta: { nota: 6 } }, fato('Custa R$ 4 milhões.')));
  assert.deepStrictEqual(e.escolherPautas(ps, 'bote', agora).map(p => p.id), ['J261124-1', 'J261121-1'],
    'aprovada que não foi ao ar primeiro; publicada nas últimas 72 h, pendente, velha e sem fato confirmado ficam de fora');
  assert.deepStrictEqual(e.escolherPautas(ps, 'quanto_custa', agora).map(p => p.id), ['J261121-1'], 'Quanto custa? só com número e nada de ontem');
  assert.deepStrictEqual(e.escolherPautas(ps, 'youtube', agora).map(p => p.id), ['J261125-1', 'J261121-1', 'J261124-1'], 'o vídeo longo da semana continua usando tudo');
  const especial = { id: 'J261119-9', especial: 'quanto_custa', criado: dia(7), fontes_pautas: ['J261121-1'], status: 'publicado' };
  assert.deepStrictEqual(e.escolherPautas(ps.concat([especial]), 'quanto_custa', agora), [], 'tema já usado no mesmo especial não volta');
  const outro = { id: 'J261124-9', especial: 'quanto_custa', criado: dia(2), fontes_pautas: ['J261121-1'], status: 'publicado' };
  assert.deepStrictEqual(e.escolherPautas(ps.concat([outro]), 'explica', agora).map(p => p.id), ['J261124-1'], 'tema de outro especial da semana também não volta');
  const agendada = Object.assign({}, ps[1], { agendado: new Date(agora + 3600000).toISOString() });
  assert.ok(!e.escolherPautas([agendada], 'explica', agora).length, 'agendada para sair não vira especial');
  assert.ok(e.jaFeito([{ especial: 'bote', criado: dia(0.2) }], 'bote', agora) && !e.jaFeito([{ especial: 'bote', criado: dia(2) }], 'bote', agora));
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-22T23:07:00Z')), 'explica', 'domingo 20h07 em Brasília');
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-24T23:07:00Z')), 'quanto_custa');
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-26T23:07:00Z')), 'bote');
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-25T23:07:00Z')), null, 'quarta não prepara especial');
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-28T23:07:00Z')), 'youtube', 'sábado 20h07: vídeo longo do domingo');
});

t2('especiais com pesquisa (v13.2): segunda → Na conta de quem? (terça 19h), sexta → Aconteceu nesse dia (sábado 19h)', () => {
  const e = require('./especiais');
  const { vagaGuardadaDoEspecial } = require('./cliques');
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-23T23:07:00Z')), 'na_conta', 'segunda 20h07');
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-27T23:07:00Z')), 'aconteceu', 'sexta 20h07');
  assert.ok(e.TIPOS.na_conta.pesquisa && e.TIPOS.aconteceu.pesquisa && e.TIPOS.mito.pesquisa);
  // rodízio dos produtos: o que saiu nas últimas 10 semanas fica de fora; descartado não conta
  const agora = Date.parse('2026-12-14T23:07:00Z');
  const usado = (item, dias, status) => ({ especial: 'na_conta', tema_especial: item, status: status || 'publicado', criado: new Date(agora - dias * 86400000).toISOString() });
  assert.strictEqual(e.escolherItem([], agora).item, 'gasolina');
  assert.strictEqual(e.escolherItem([usado('gasolina', 7)], agora).item, 'conta de luz');
  assert.strictEqual(e.escolherItem([usado('gasolina', 7, 'descartado')], agora).item, 'gasolina');
  assert.strictEqual(e.escolherItem([usado('gasolina', 80)], agora).item, 'gasolina', 'depois de 10 semanas volta');
  const todos = e.ITENS_CONTA.map((i, n) => usado(i.item, 60 - n));
  assert.strictEqual(e.escolherItem(todos, agora).item, 'gasolina', 'todos usados: o mais antigo');
  // o dia do calendário é o da publicação (amanhã, em Brasília), mesmo virando o mês
  assert.strictEqual(e.diaDaPublicacao(new Date('2026-12-11T23:07:00Z')).texto, '12/12');
  assert.strictEqual(e.diaDaPublicacao(new Date('2027-01-01T01:30:00Z')).texto, '01/01', '31/12 22h30 em Brasília → 01/01');
  // vão ao ar às 19h do dia seguinte, como os outros especiais (Mito × Fato também)
  for (const especial of ['na_conta', 'aconteceu', 'mito']) {
    const iso = vagaGuardadaDoEspecial({ id: 'J261214-3', status: 'pendente', formato: 'reel_narrado', especial, criado: '2026-12-14T23:07:00Z' }, new Date(agora));
    assert.strictEqual(iso, '2026-12-15T22:00:00.000Z', especial + ': terça 19h');
  }
});

// ---- v12.5: o dono só aprova, o robô agenda
t2('especiais (v13.1): 19h do dia de publicar, no lugar da notícia da noite; notícia não vai para outro dia; vídeo longo fica fora', () => {
  const { aplicarAcao: aa, proximaVaga, vagaGuardadaDoEspecial } = require('./cliques');
  const sab2030 = new Date('2026-12-05T23:30:00Z');   // sábado 05/12/2026 20h30 em Brasília
  const esp = { id: 'J261205-3', status: 'pendente', formato: 'reel_narrado', especial: 'explica', criado: '2026-12-05T23:07:00Z', alertas: [], historico: [] };
  // antes do ✅, a vaga do especial (domingo 19h) fica guardada
  assert.strictEqual(vagaGuardadaDoEspecial(esp, sab2030), '2026-12-06T22:00:00.000Z');
  const r = aa(esp, 'ap', '20:30', sab2030, null, []);
  assert.strictEqual(esp.agendado, '2026-12-06T22:00:00.000Z', 'domingo 19h (o especial chega na véspera: nunca no mesmo dia)');
  assert.ok(/especiais/.test(r.mensagem));
  assert.strictEqual(vagaGuardadaDoEspecial(esp, sab2030), null, 'agendado não guarda vaga');
  // 19h de domingo ocupado → segunda 19h; as 12h livres não servem para especial
  assert.strictEqual(proximaVaga(sab2030, [{ id: 'X', quando: '2026-12-06T22:00:00.000Z' }], esp.id, esp), '2026-12-07T22:00:00.000Z');
  // notícia pronta sábado 20h: domingo 12h (16 h depois) passa do prazo de 14 h → não é agendada para outro dia
  const velha = { id: 'J261205-1', status: 'pendente', formato: 'carrossel', criado: '2026-12-05T23:00:00Z', alertas: [], historico: [] };
  const rv = aa(velha, 'ap', '20:30', sab2030, null, []);
  assert.ok(!velha.agendado && /NÃO foi agendada para outro dia/.test(rv.mensagem));
  // notícia da rodada das 6h08 de domingo: 12h; se já houver post às 12h, 19h é do especial → fica sem horário
  const dom7h = new Date('2026-12-06T10:00:00Z');
  const manha = { id: 'J261206-1', status: 'pendente', formato: 'carrossel', criado: '2026-12-06T09:20:00Z', alertas: [], historico: [] };
  assert.strictEqual(proximaVaga(dom7h, [{ id: esp.id, quando: esp.agendado }], manha.id, manha), '2026-12-06T15:00:00.000Z');
  assert.strictEqual(proximaVaga(dom7h, [{ id: esp.id, quando: esp.agendado }, { id: 'Y', quando: '2026-12-06T15:00:00.000Z' }], manha.id, manha), null);
  // notícia sem data de criação (antiga) e /pauta seguem sem prazo
  const enc = { id: 'J261205-51', status: 'pendente', formato: 'carrossel', encomenda: {}, criado: '2026-12-01T10:00:00Z', alertas: [], historico: [] };
  aa(enc, 'ap', '20:30', sab2030, null, []); assert.strictEqual(enc.agendado, '2026-12-06T15:00:00.000Z');
  const longo = { id: 'J261205-4', status: 'pendente', formato: 'youtube_longo', especial: 'youtube', alertas: [], historico: [] };
  aa(longo, 'ap', '20:30', sab2030, null, []); assert.ok(!longo.agendado);
});
t2('conflito: nenhum horário gravado a menos de 1 h de outro post; mostra quem ocupa e os livres', () => {
  const { aplicarAcao: aa, agendar, lerCallback: lc } = require('./cliques');
  const ter15h = new Date('2026-12-01T18:00:00Z');
  const outra = [{ id: 'J261201-9', quando: '2026-12-02T15:30:00.000Z', titulo: 'Sabesp sobe a conta', formato: 'imagem' }];   // quarta 12h30
  const p = { id: 'J261201-2', status: 'aprovado', arte: { arquivos: ['a.png'] }, historico: [], formato: 'imagem' };
  const r = aa(p, 'dt', '15:00', ter15h, '26120212', outra);
  assert.ok(!r.salvar && !p.agendado && p.historico.length === 0, 'horário ocupado não grava nada');
  assert.ok(/⛔/.test(r.mensagem) && /J261201-9 \(Sabesp sobe a conta\)/.test(r.mensagem) && /1 h/.test(r.mensagem));
  const livres = r.teclado.inline_keyboard.flat().filter(b => b.callback_data.startsWith('dt|')).map(b => lc(b.callback_data).slot);
  assert.ok(livres.length === 6 && !livres.includes('26120212'), 'oferece 6 livres, sem o ocupado');
  assert.ok(r.teclado.inline_keyboard.flat().some(b => b.callback_data === 'ah|J261201-2'), 'e o ⌨️ outro dia/horário');
  // horário escrito e botões antigos passam pelo mesmo agendar()
  assert.ok(!agendar(p, '2026-12-02T16:20:00.000Z', ter15h, outra).salvar, '13h20 fica a 50 min');
  assert.ok(agendar(p, '2026-12-02T16:30:00.000Z', ter15h, outra).salvar, '13h30: 1 h exata pode');
  // trocar de horário: o horário antigo da própria pauta não conta como conflito, e a mensagem diz de onde para onde
  const r2 = agendar(p, '2026-12-02T17:00:00.000Z', ter15h, outra.concat([{ id: p.id, quando: p.agendado }]));
  assert.ok(r2.salvar && /mudou de .* para /.test(r2.mensagem));
  // reserva automática também respeita 1 h (post marcado às 12h30 ocupa o 12h)
  const nova2 = { id: 'J261201-5', status: 'pendente', formato: 'imagem', alertas: [], historico: [] };
  aa(nova2, 'ap', '15:00', ter15h, null, outra.concat([{ id: 'Z', quando: '2026-12-01T22:00:00.000Z' }]));
  assert.strictEqual(nova2.agendado, '2026-12-02T22:00:00.000Z', 'hoje 19h e amanhã 12h ocupados → amanhã 19h');
});
t2('agendar sem arte: aprovada pode ganhar ou trocar horário antes da arte; publicar ainda exige arte', () => {
  const { aplicarAcao: aa } = require('./cliques');
  const ter15h = new Date('2026-12-01T18:00:00Z');
  const p = { id: 'J261201-3', status: 'aprovado', historico: [], formato: 'carrossel' };
  assert.strictEqual(aa(p, 'ag', '15:00', ter15h, null, []).botoes, 'agenda');
  assert.ok(aa(p, 'ah', '15:00', ter15h, null, []).pedirHorario);
  assert.ok(aa(p, 'dt', '15:00', ter15h, '26120319', []).salvar && p.agendado === '2026-12-03T22:00:00.000Z');
  assert.ok(/arte ainda não/.test(aa(p, 'pb', '15:00', ter15h, null, []).resposta));
  assert.ok(/montado à mão/.test(aa({ id: 'J261201-4', status: 'aprovado', historico: [], formato: 'reel_trecho' }, 'ag', '15:00', ter15h, null, []).resposta));
  // o ✅ Aprovar já traz os botões da pauta (trocar horário, publicar, tirar da agenda, descartar)
  const r = aa({ id: 'J261201-6', status: 'pendente', formato: 'imagem', alertas: [], historico: [] }, 'ap', '15:00', ter15h, null, []);
  assert.deepStrictEqual(r.teclado.inline_keyboard.flat().map(b => b.callback_data.split('|')[0]), ['ag', 'pb', 'a0', 'de']);
});
t2('descartar aprovada: pede confirmação, tira da agenda; pendente sai na hora', () => {
  const { aplicarAcao: aa, lerCallback: lc } = require('./cliques');
  assert.deepStrictEqual(lc('dx|J261201-2'), { acao: 'dx', id: 'J261201-2' });
  assert.deepStrictEqual(lc('dv|J261201-2'), { acao: 'dv', id: 'J261201-2' });
  const p = { id: 'J261201-2', status: 'aprovado', agendado: '2026-12-02T15:00:00.000Z', arte: { arquivos: ['a.png'] }, historico: [], pauta: { titulo_curto: 'Taxa nova' } };
  const r = aa(p, 'de', '15:00');
  assert.ok(!r.salvar && p.status === 'aprovado' && p.agendado, 'o 1º clique só pergunta');
  assert.ok(/Descartar J261201-2 \(Taxa nova\)\?/.test(r.mensagem) && /sai da agenda/.test(r.mensagem));
  assert.deepStrictEqual(r.teclado.inline_keyboard.flat().map(b => b.callback_data), ['dx|J261201-2', 'dv|J261201-2']);
  const volta = aa(p, 'dv', '15:00');
  assert.ok(!volta.salvar && volta.botoes === 'nenhum' && p.status === 'aprovado');
  const fim = aa(p, 'dx', '15:01');
  assert.ok(fim.salvar && p.status === 'descartado' && !p.agendado && /Saiu da agenda/.test(fim.mensagem));
  assert.ok(/já estava descartada/.test(aa(p, 'dx', '15:02').resposta));
  assert.ok(/só pauta aprovada/.test(aa(nova(), 'dx', '15:00').resposta), 'pendente não passa pela confirmação');
  assert.ok(/em andamento/.test(aa({ id: 'J261201-7', status: 'aprovado', publicando: 'x', historico: [] }, 'dx', '15:00').resposta));
  assert.ok(/já publicado/.test(aa(nova({ status: 'publicado' }), 'dx', '15:00').resposta));
  const pend = nova(); assert.ok(aa(pend, 'de', '15:00').salvar && pend.status === 'descartado');
});
t2('/agenda: lê o comando, lista em ordem com botões por post e divide em várias mensagens', () => {
  const { lerComando: lco, mensagensAgenda: ma, textoAjuda, lerCallback: lc } = require('./cliques');
  assert.strictEqual(lco({ text: '/agenda' }), 'agenda');
  assert.strictEqual(lco({ text: '/agenda@JararacaBot ' }), 'agenda');
  assert.strictEqual(lco({ text: '/ajuda' }), 'ajuda');
  assert.strictEqual(lco({ text: '/agendar amanhã' }), null);
  assert.strictEqual(lco({ text: 'agenda' }), null);
  const ter15h = new Date('2026-12-01T18:00:00Z');
  const lista = Array.from({ length: 10 }, (_, i) => ({ id: 'J261201-' + (20 + i), quando: new Date(Date.parse('2026-12-02T15:00:00Z') + (9 - i) * 7 * 3600000).toISOString(),
    formato: 'reel_narrado', titulo: 'T'.repeat(60), arte: i % 2 === 0 }))
    .concat([{ id: 'J261130-1', quando: undefined, formato: 'imagem', titulo: 'sem hora', arte: true },
      { id: 'J261125-1', quando: '2026-11-28T15:00:00.000Z', formato: 'imagem', titulo: 'vencida há dias' }]);
  const ms = ma(ter15h, lista);
  assert.strictEqual(ms.length, 2, '11 posts → 8 + 3');
  assert.ok(/^📅 AGENDA \(1\/2\)/.test(ms[0].texto) && /^📅 AGENDA \(2\/2\)/.test(ms[1].texto));
  assert.ok(ms[0].texto.indexOf('1. amanhã 12h — J261201-29') > 0, 'o mais cedo primeiro');
  assert.ok(/reel narrado/.test(ms[0].texto) && /arte ainda não pronta/.test(ms[0].texto));
  assert.ok(/Aprovadas sem horário:\n11\. sem horário — J261130-1/.test(ms[1].texto));
  assert.ok(!ms.some(m => /J261125-1/.test(m.texto)), 'agendamento vencido há dias fica fora');
  for (const m of ms) {
    assert.ok(m.texto.length < 4000);
    for (const b of m.teclado.inline_keyboard.flat()) assert.ok(Buffer.byteLength(b.callback_data) <= 64 && lc(b.callback_data), b.callback_data);
  }
  assert.deepStrictEqual(ms[0].teclado.inline_keyboard[0].map(b => b.callback_data.split('|')[0]), ['ag', 'pb', 'a0', 'de']);
  assert.deepStrictEqual(ms[0].teclado.inline_keyboard[0].map(b => b.text), ['🔁 1', '📤 1', '✖️ 1', '🗑 1']);
  assert.deepStrictEqual(ms[1].teclado.inline_keyboard.slice(-1)[0].map(b => b.callback_data.split('|')[0]), ['ag', 'pb', 'de']);
  assert.ok(/Nenhum post/.test(ma(ter15h, [])[0].texto));
  assert.ok(/\/agenda/.test(textoAjuda()) && /\/pauta/.test(textoAjuda()) && /19h/.test(textoAjuda()));
});
t2('trocar horário de especial oferece as 19h; arte pronta diz quando vai ao ar', () => {
  const { AGENDA, horasDaPauta, textoPronta, lerCallback: lc } = require('./cliques');
  const ter15h = new Date('2026-12-01T18:00:00Z');
  const horas = horasDaPauta({ especial: 'bote', formato: 'reel_narrado' });
  assert.deepStrictEqual(horas, [19]);
  assert.deepStrictEqual(horasDaPauta({ especial: 'youtube', formato: 'youtube_longo' }), [12, 19]);
  const slots = AGENDA('J261201-3', ter15h, [], horas).inline_keyboard.flat().filter(b => b.callback_data.startsWith('dt|')).map(b => lc(b.callback_data).slot);
  assert.deepStrictEqual(slots, ['26120119', '26120219', '26120319', '26120419', '26120519', '26120619']);
  assert.ok(/vai ao ar .*publica sozinho/.test(textoPronta('J261201-3', 'leg', '2026-12-02T00:00:00.000Z')));
});
t2('avisos: post que saiu certo não gera mensagem; rede que falhou vira ⚠️ com o nome', () => {
  const { avisoPublicacao: av } = require('./cliques');
  assert.strictEqual(av('J1', { permalink: 'https://ig/p/1', redes: [{ servico: 'tiktok', nome: 'jararaca', id: 'b1' }] }), null);
  const a = av('J1', { permalink: 'https://ig/p/1', erroFb: 'token vencido', redes: [{ servico: 'twitter', nome: 'twitter', erro: 'nenhum canal twitter conectado no Buffer' }, { servico: 'youtube', nome: 'Jararaca', erro: 'categoria' }] });
  assert.ok(/^⚠️ J1 foi ao ar no Instagram/.test(a) && /3 redes falharam/.test(a));
  assert.ok(/• Facebook: token vencido/.test(a) && /• twitter: nenhum canal/.test(a) && /• Jararaca \(youtube\): categoria/.test(a));
  assert.ok(/já estava no ar/.test(av('J1', { anterior: true, permalink: 'x' })));
  const { avisoDoDia } = require('./diario');
  assert.strictEqual(avisoDoDia('07/12', 2, ['• barrada — sem 2ª fonte']), null, 'dia normal: sem resumo');
  assert.ok(/1 candidata\(s\) com erro técnico:\n⚠️ x/.test(avisoDoDia('07/12', 2, ['⚠️ x', '• y'])));
  assert.ok(/nenhuma pauta entregue/.test(avisoDoDia('07/12', 0, [])));
  assert.ok(/nenhuma pauta entregue[\s\S]*• y/.test(avisoDoDia('07/12', 0, ['• y'])));
});
console.log('✅ testes da v12.5/13.1 (agenda, especiais 19h, conflito, descarte, avisos) passaram.');
t2('vídeo longo do YouTube (v12.7): subida à mão com ✅ Já subi e seção própria no /agenda', () => {
  const { lerCallback: lc, aplicarAcao: aa, mensagensAgenda: ma, textoYoutubeManual: ty, BOTOES_YOUTUBE_MANUAL: bym } = require('./cliques');
  assert.deepStrictEqual([lc('yu|J261205-3').acao, lc('yu|J261205-3').id], ['yu', 'J261205-3']);
  const longo = nova({ id: 'J261205-3', status: 'aprovado', formato: 'youtube_longo', youtube_manual: '2026-12-08T10:00:00Z',
    arte: { video_url: 'https://x/longo.mp4' }, conteudo: { titulo_youtube: 'Título', gancho: 'g', legenda: 'leg' }, fontes: [] });
  assert.ok(/longo\.mp4[\s\S]*TÍTULO: Título/.test(ty(longo)));
  assert.strictEqual(bym('J1').inline_keyboard[0][0].callback_data, 'yu|J1');
  const [m] = ma(new Date('2026-12-08T12:00:00Z'), [{ id: 'J261205-3', quando: null, formato: 'youtube_longo', arte: true, manual: true, titulo: 'x' }]);
  assert.ok(/subir à mão no YouTube[\s\S]*1\. subir no YouTube — J261205-3/.test(m.texto));
  assert.deepStrictEqual(m.teclado.inline_keyboard[0].map(b => b.callback_data), ['yu|J261205-3', 'de|J261205-3']);
  const r = aa(longo, 'yu', '10:00');
  assert.ok(r.salvar); assert.strictEqual(longo.status, 'publicado'); assert.ok(longo.publicacao.youtube.manual);
  assert.ok(!aa(longo, 'yu', '10:01').salvar, 'segundo clique não muda nada');
  assert.ok(!aa(nova({ status: 'aprovado', formato: 'reel_narrado' }), 'yu', '10:00').salvar);
});
console.log('✅ testes da v12.7 (YouTube à mão) passaram.');
t2('vídeo longo pela API do YouTube (v12.9): metadados dentro dos limites, público, marcado como IA; 📤 só com a API', () => {
  const yt = require('./youtube');
  const m = yt.metadados({ titulo: 'T<í>tulo ' + 'x'.repeat(200), descricao: 'a <b> c' + 'y'.repeat(6000) });
  assert.strictEqual(m.snippet.title.length, 100); assert.ok(!/[<>]/.test(m.snippet.title + m.snippet.description));
  assert.strictEqual(m.snippet.description.length, 5000); assert.strictEqual(m.snippet.categoryId, '25');
  assert.deepStrictEqual([m.status.privacyStatus, m.status.selfDeclaredMadeForKids, m.status.containsSyntheticMedia], ['public', false, true]);
  const guardado = ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN'].map(n => [n, process.env[n]]);
  guardado.forEach(([n]) => { process.env[n] = 'x'; }); assert.ok(yt.configurado());
  delete process.env.YOUTUBE_REFRESH_TOKEN; assert.ok(!yt.configurado());
  guardado.forEach(([n, v]) => { if (v === undefined) delete process.env[n]; else process.env[n] = v; });
  const { BOTOES_YOUTUBE_MANUAL: bym } = require('./cliques');
  assert.deepStrictEqual(bym('J1', true).inline_keyboard[0].map(b => b.callback_data), ['pb|J1', 'yu|J1', 'de|J1']);
  assert.deepStrictEqual(bym('J1', false).inline_keyboard[0].map(b => b.callback_data), ['yu|J1', 'de|J1']);
});
console.log('✅ testes da v12.9 (YouTube pela API) passaram.');

// v15.1: 👁 Ver prévia — arte/vídeo sem aprovar; o Aprovar reaproveita; ajuste apaga
t2('prévia (v15.1): botão em toda pauta nova, pedido marcado, sem aprovar nem agendar', () => {
  assert.deepStrictEqual(lerCallback('pv|J261217-51'), { acao: 'pv', id: 'J261217-51' });
  assert.ok(require('./diario').botoesPauta('J1').inline_keyboard.flat().some(b => b.callback_data === 'pv|J1'));
  const agora = new Date('2026-12-17T15:00:00Z');
  const p = nova({ formato: 'reel_narrado' });
  const r = aplicarAcao(p, 'pv', '12:00', agora);
  assert.ok(r.salvar && r.previa && /prévia do vídeo/.test(r.resposta));
  assert.strictEqual(p.status, 'pendente'); assert.ok(!p.agendado); assert.strictEqual(p.previa_pedida, agora.toISOString());
  assert.ok(/sendo montada/.test(aplicarAcao(p, 'pv', '12:05', new Date(agora.getTime() + 5 * 60000)).resposta), 'não pede duas vezes');
  assert.ok(!aplicarAcao(nova({ formato: 'imagem', arte: { previa: true } }), 'pv', '12:00', agora).previa, 'prévia já enviada');
  assert.ok(/sem efeito/.test(aplicarAcao(nova({ status: 'aprovado', formato: 'imagem' }), 'pv', '12:00', agora).resposta));
  assert.ok(/não tem prévia/.test(aplicarAcao(nova({ formato: 'reel_trecho' }), 'pv', '12:00', agora).resposta));
  // aprovar com a prévia pronta avisa que reaproveita; foto/CTA trocados apagam a prévia
  const comPrevia = nova({ formato: 'imagem', arte: { previa: true, arquivos: [] } });
  assert.ok(/Usando a prévia/.test(aplicarAcao(comPrevia, 'ap', '12:10', agora, null, []).mensagem));
  const q = nova({ formato: 'carrossel', arte: { previa: true, arquivos: [] } });
  const rf = aplicarAcao(q, 'ft', '12:10', agora);
  assert.ok(!q.arte && !rf.regerar, 'pendente: apaga a prévia e não remonta sozinha');
});
t2('prévia (v15.1): render remoto só monta aprovada ou com prévia pedida; aprovação no meio não se perde', () => {
  const { podeMontar, juntarComOMain } = require('./render-remoto');
  assert.ok(podeMontar({ status: 'aprovado' }) && podeMontar({ status: 'pendente', previa_pedida: 'x' }));
  assert.ok(!podeMontar({ status: 'pendente' }) && !podeMontar({ status: 'descartado', previa_pedida: 'x' }));
  const h0 = [{ ts: '1', acao: 'criado' }, { ts: '2', acao: 'prévia pedida' }];
  const feita = { id: 'J1', status: 'pendente', versao: 1, previa_pedida: '2', arte: { previa: true, arquivos: [] }, historico: h0.concat([{ ts: '3', acao: 'prévia do vídeo' }]) };
  // você aprovou enquanto o vídeo era montado: a pauta do main (aprovada) ganha o vídeo e continua aprovada
  const j = juntarComOMain(feita, { id: 'J1', status: 'aprovado', agendado: 'A', versao: 1, previa_pedida: '2', historico: h0.concat([{ ts: '4', acao: 'aprovado' }]) });
  assert.strictEqual(j.status, 'aprovado'); assert.strictEqual(j.agendado, 'A'); assert.ok(j.arte && j.arte.previa); assert.ok(!j.previa_pedida);
  assert.deepStrictEqual(j.historico.map(h => h.ts), ['1', '2', '4', '3'], 'sem repetir o histórico');
  // você ajustou o texto no meio: o vídeo velho não entra na versão nova
  const k = juntarComOMain(Object.assign({}, feita, { arte: { previa: true, arquivos: [] } }), { id: 'J1', status: 'pendente', versao: 2, historico: h0.slice() });
  assert.ok(!k.arte && /versão antiga/.test(k.historico.slice(-1)[0].acao));
});
console.log('✅ testes da v15.1 (prévia) passaram.');

// ------------------------------------------------------------------ 🧯 estoque de reserva (22/12/2026: robo/reserva.js)
(async () => {
  const rsv = require('./reserva'), kc = require('./cliques'), es = require('./especiais');
  const cfg = require('js-yaml').load(require('fs').readFileSync(require('path').join(__dirname, '..', 'config.yml'), 'utf8'));
  const SLOT = '2026-12-22T22:00:00.000Z', agora = new Date('2026-12-22T23:35:00.000Z');   // 19h e 20h35 de Brasília
  const res = (id, x) => nova(Object.assign({ id, reserva: true, especial: 'na_conta', formato: 'reel_narrado', status: 'aprovado', criado: '2026-12-16T23:10:00Z', arte: { arquivos: [] }, pauta: { titulo_curto: 'Na conta de quem? café' } }, x || {}));
  const ids = (pautas, q) => rsv.plano(cfg, pautas, q || agora).map(x => x.pauta && x.pauta.id);
  t('reserva: dia sem post usa a mais antiga; só com ✅ e vídeo pronto', () => {
    assert.deepStrictEqual(ids([res('B', { criado: '2026-12-17T00:00:00Z' }), res('A')]), ['A']);
    assert.deepStrictEqual(ids([res('A', { status: 'pendente' })]), [null], 'sem o seu ✅ não sai nunca');
    assert.deepStrictEqual(ids([res('A', { arte: null })]), [null]);
    assert.deepStrictEqual(ids([res('A', { criado: '2026-10-01T00:00:00Z' })]), [null], 'velha demais');
    assert.deepStrictEqual(ids([res('A'), nova({ id: 'N' })]), ['A'], 'pauta esperando ✅ não cobre o dia');
  });
  t('reserva: não entra se algo saiu, está agendado ou publicando, nem fora da janela', () => {
    assert.deepStrictEqual(ids([res('A'), nova({ id: 'N', status: 'publicado', publicacao: { quando: '2026-12-22T22:01:00Z' } })]), []);
    assert.deepStrictEqual(ids([res('A'), nova({ id: 'N', status: 'aprovado', agendado: '2026-12-22T23:50:00Z' })]), []);
    assert.deepStrictEqual(ids([res('A'), nova({ id: 'N', status: 'aprovado', publicando: '2026-12-22T23:30:00Z' })]), []);
    assert.deepStrictEqual(ids([res('A')], new Date('2026-12-22T22:30:00Z')), [], 'cedo: você ainda pode aprovar o do dia');
    assert.deepStrictEqual(ids([res('A')], new Date('2026-12-23T03:00:00Z')), [], 'tarde demais');
  });
  t('reserva: aprovar guarda sem marcar horário, e ela não segura a vaga das 19h', () => {
    const p = res('J261216-1', { status: 'pendente', arte: null });
    assert.strictEqual(kc.vagaGuardadaDoEspecial(p, new Date('2026-12-16T23:20:00Z')), null);
    const r = aplicarAcao(p, 'ap', '20h', new Date('2026-12-16T23:20:00Z'), null, []);
    assert.ok(!p.agendado && p.status === 'aprovado' && /estoque de reserva/.test(r.mensagem));
  });
  t('reserva: falta até 3, no máximo 1 por dia; o despertador tem id que a Cloudflare aceita', () => {
    assert.strictEqual(rsv.faltaReserva(cfg, [res('A'), res('B', { status: 'pendente' })], agora), true);
    assert.strictEqual(rsv.faltaReserva(cfg, [res('A'), res('B'), res('C', { status: 'pendente' })], agora), false);
    assert.strictEqual(rsv.faltaReserva(cfg, [res('A', { criado: '2026-12-22T20:00:00Z' })], agora), false);
    assert.strictEqual(rsv.faltaReserva({}, [], agora), false, 'sem config, desligado');
    assert.deepStrictEqual(rsv.despertadores(cfg, new Date('2026-12-22T12:00:00Z')), [{ id: 'J261222-9019', quando: '2026-12-22T23:30:00.000Z' }]);
    assert.strictEqual(es.tipoDeHoje(new Date('2026-12-23T23:07:00Z')), null, 'quarta segue sem especial: é o dia do estoque');
  });
  const temas = await es.temasPesquisados('reserva', [], { gemini: async () => ({ fatos: [{ ano: 1994, titulo: 'x', busca: 'x' }], mitos: [{ mito: 'm', busca: 'b' }] }) }, agora);
  assert.deepStrictEqual(temas.map(x => x.tipo), ['na_conta', 'mito'], 'fato do dia não serve para o estoque');
  const salvas = [], avisos = [], m = { pautas: [res('A'), res('B', { criado: '2026-12-17T00:00:00Z' })], salvar: p => salvas.push(p.id), avisar: async x => avisos.push(x), marcar: async () => {} };
  await kc.cobrirHorarios(cfg, agora, m); await kc.cobrirHorarios(cfg, agora, m);
  assert.deepStrictEqual(salvas, ['A'], 'uma por dia, mesmo rodando duas vezes');
  assert.ok(avisos.length === 1 && /sobraram: 1/.test(avisos[0]) && m.pautas[0].agendado === agora.toISOString());
  console.log('✅ reserva: temas sem data e cobertura do dia passaram.');
})().catch(e => { console.error('❌ reserva:', e); process.exitCode = 1; });

// ✂️ vídeo longo → Reels (24/12/2026): um por capítulo, sem repetir assunto e sem aprovar nada
(async () => {
  const fs = require('fs'), path = require('path'), os = require('os'), d = require('./diario'), ct = require('./cortes'), kc = require('./cliques'), en = require('./encomenda');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cortes-'));
  const fato = t => ({ afirmacoes: [{ texto: t, status: 'CONFIRMADO', fontes: [1], veiculos: ['g1.globo.com'] }], veredito: 'PASSA', status_atual: 'EM VIGOR' });
  const pauta = (id, titulo, fatos, mais) => Object.assign({ id, status: 'publicado', formato: 'imagem', criado: '2026-12-18T12:00:00Z',
    pauta: { titulo_curto: titulo, noticia: { titulo, link: 'https://x', data: Date.parse('2026-12-18T12:00:00Z') } }, checagem: fato(fatos), materias: [], conteudo: {}, historico: [] }, mais);
  const agua = 'Água mineral perde alíquota zero e paga tributo de 10,5% na cesta básica em janeiro', luz = 'Conta de luz sobe com encargo na tarifa da distribuidora paulista';
  const bloco = (capitulo, fala) => ({ capitulo, fala, tela: 'x' });
  const longo = pauta('J261220-2', 'Jararaca no YouTube', 'tudo', { status: 'aprovado', formato: 'youtube_longo', fontes_pautas: ['J261213-51', 'J261214-1', 'J261215-1'],
    conteudo: { roteiro: [bloco('Abertura', 'Oi'), bloco('A taxa da água', 'Enquanto isso, ' + agua), bloco('', 'Água mineral na cesta básica'), bloco('Conta de luz', luz), bloco('Futebol', 'gol do time'), bloco('Fechamento', 'Tchau')] } });
  const base = [longo, pauta('J261213-51', 'Água mineral', agua), pauta('J261214-1', 'Conta de luz', luz), pauta('J261215-1', 'Correios', 'Correios têm prejuízo no trimestre')];
  const motivo = lista => ct.planejar(d, longo, lista).map(x => x.pular || 'faz ' + x.fonte.id);
  assert.deepStrictEqual(motivo(base), ['faz J261213-51', 'faz J261214-1', 'não achei com segurança a pauta de onde saíram os fatos'], 'abertura e fechamento ficam de fora');
  const troca = (id, mais) => base.map(p => p.id === id ? Object.assign({}, p, mais) : p);
  assert.match(motivo(troca('J261214-1', { formato: 'reel_narrado' }))[1], /já saiu em Reel/);
  assert.match(motivo(troca('J261214-1', { status: 'descartado' }))[1], /você descartou/);
  assert.match(motivo(base.concat(pauta('J261222-1', 'Quanto custa?', 'x', { formato: 'reel_narrado', especial: 'quanto_custa', fontes_pautas: ['J261214-1'] })))[1], /já saiu em Reel \(J261222-1\)/);

  // caminho inteiro, sem IA nem internet: grava pautas PENDENTES, na reserva, e o 2º pedido não repete
  base.forEach(p => fs.writeFileSync(path.join(pasta, p.id + '.json'), JSON.stringify(p)));
  const ditos = [], pedidos = []; let n = 50;
  const falso = Object.assign({}, d, { DIR_PAUTAS: pasta, telegram: async t => { ditos.push(t); return [1]; },
    redigir: async (p, ordem, id, c) => { pedidos.push({ p, c }); return { ok: true, msg: 'm', cartao: 'c', k: { roteiro: [] }, c, materias: [], alertas: [], revisao: [] }; },
    salvarPauta: (id, p, r, ids, extra) => fs.writeFileSync(path.join(pasta, id + '.json'), JSON.stringify(Object.assign({ id, status: 'pendente', formato: p.formato, conteudo: r.k }, extra))) });
  assert.deepStrictEqual(await ct.virarReels(falso, 'J261220-2', () => 'J261224-' + (++n)), ['J261224-51', 'J261224-52']);
  const g = JSON.parse(fs.readFileSync(path.join(pasta, 'J261224-51.json'), 'utf8'));
  assert.ok(g.status === 'pendente' && g.reserva === true && g.formato === 'reel_narrado' && g.corte_de.id === 'J261220-2' && g.mensagem_pendente === 'm');
  assert.ok(pedidos[0].c.afirmacoes.length === 1 && /10,5%/.test(pedidos[0].c.afirmacoes[0].texto), 'só os fatos da pauta de origem, nunca os do vídeo inteiro');
  assert.deepStrictEqual(await ct.virarReels(falso, 'J261220-2', () => 'J261224-99'), [], 'pedir de novo não duplica');
  assert.match(ditos[1], /já virou Reel \(J261224-51\)/);
  await ct.virarReels(falso, 'J261213-51', () => 'x'); assert.match(ditos[2], /não é um vídeo longo/);

  // botão: vale até com o vídeo já publicado; só em vídeo longo
  assert.deepStrictEqual(kc.lerCallback('vr|J261220-2'), { acao: 'vr', id: 'J261220-2' });
  assert.ok(kc.aplicarAcao(Object.assign({}, longo, { status: 'publicado' }), 'vr', '').virarReels);
  assert.ok(!kc.aplicarAcao(base[1], 'vr', '').virarReels);

  // vídeo longo por encomenda: o formato pedido não volta para carrossel
  const ia = { formato: 'imagem', titulo_curto: 't', manchete: 'm', busca: 'b', nota: 8 };
  const vp = await en.virarPauta(Object.assign({}, d, { gemini: async () => Object.assign({}, ia) }), { SYS_ENCOMENDA: '' }, 'vídeo longo: a reforma', '', '');
  assert.strictEqual(vp.formato, 'youtube_longo');
  fs.rmSync(pasta, { recursive: true, force: true });
  console.log('✅ vídeo longo: encomenda e Reels por capítulo passaram.');
})().catch(e => { console.error('❌ vídeo longo:', e); process.exitCode = 1; });

// 28/12/2026: Short do YouTube pela API primeiro, Buffer de reserva
(async () => {
  const b = require('./buffer');
  const antes = process.env.BUFFER_API_KEY; delete process.env.BUFFER_API_KEY;   // sem Buffer: só a API conta
  try {
    const cfg = { buffer_redes: ['tiktok', 'youtube'] };
    const k = { gancho: 'Imposto <novo> no Pix', legenda: 'texto' };
    let chamadas = [];
    const ok = { configurado: () => true, publicarNoYoutube: async a => { chamadas.push(a); return { id: 'v1', url: 'https://youtu.be/v1' }; } };
    const r1 = await b.publicarNasRedes(k, ['https://x/v.mp4'], 'https://ig/p', cfg, true, { youtube: ok });
    assert.deepStrictEqual(r1.map(x => [x.servico, x.id, x.via]), [['youtube', 'v1', 'api']]);
    assert.strictEqual(chamadas[0].url, 'https://x/v.mp4'); assert.ok(!/[<>]/.test(chamadas[0].titulo));
    // post de imagem, youtube_direto: false ou sem os segredos: a API nem é chamada
    chamadas = [];
    await b.publicarNasRedes(k, ['https://x/a.jpg'], '', cfg, false, { youtube: ok });
    await b.publicarNasRedes(k, ['https://x/v.mp4'], '', Object.assign({ youtube_direto: false }, cfg), true, { youtube: ok });
    assert.deepStrictEqual(await b.publicarNasRedes(k, ['https://x/v.mp4'], '', cfg, true, { youtube: Object.assign({}, ok, { configurado: () => false }) }), []);
    assert.strictEqual(chamadas.length, 0);
    // a API falhou e não há Buffer: o aviso mostra o erro (não passa calado)
    const ruim = { configurado: () => true, publicarNoYoutube: async () => { throw new Error('login no Google: 400 invalid_grant'); } };
    const r2 = await b.publicarNasRedes(k, ['https://x/v.mp4'], '', cfg, true, { youtube: ruim });
    assert.strictEqual(r2.length, 1); assert.ok(/API: login no Google[\s\S]*sem Buffer/.test(r2[0].erro));
    // métricas: o post da API não é lido como post do Buffer
    const md = require('./metricas-diarias');
    if (md.postsParaMedir) {
      const p = { id: 'J1', status: 'publicado', publicacao: { quando: new Date(Date.now() - 3600000).toISOString(), buffer: [{ servico: 'youtube', id: 'v1', via: 'api' }, { servico: 'tiktok', id: 'b2' }] } };
      assert.deepStrictEqual(md.postsParaMedir([p]).map(x => x.rede), ['tiktok']);
    }
    console.log('✅ Short do YouTube: API primeiro, Buffer de reserva, erro da API não passa calado.');
  } finally { if (antes !== undefined) process.env.BUFFER_API_KEY = antes; }
})().catch(e => { console.error('❌ Short do YouTube pela API:', e); process.exitCode = 1; });
