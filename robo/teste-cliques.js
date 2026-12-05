// Testes da Fase 2 (cliques do Telegram) — não usa internet nem gasta créditos. Rodar: npm test
const assert = require('assert');
require('./cta').definir('');   // os testes antigos usam o CTA da IA; o CTA fixo tem teste próprio
const { lerCallback, aplicarAcao, diagnosticoFilaVazia, textoPronta } = require('./cliques');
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
  assert.deepStrictEqual(cod(PRONTA('J261125-1', null, new Date(), [])), ['pb', 'dt', 'dt', 'dt', 'dt', 'ah', 'vg', 'aj']);
  // v12.2: já agendada → Trocar horário / Publicar agora / Ajustar / Tirar da agenda / Ver agenda
  assert.deepStrictEqual(cod(PRONTA('J261125-1', '2026-11-25T22:00:00.000Z', new Date(), [])), ['ag', 'pb', 'aj', 'a0', 'vg']);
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
  assert.ok(/^🗓 J261201-1 agendado: /.test(textoPronta('J261201-1', 'leg', pa.agendado)));
});

// ---- v12.1: agenda dos próximos dias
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
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-23T23:07:00Z')), null);
  assert.strictEqual(e.tipoDeHoje(new Date('2026-11-28T23:07:00Z')), 'youtube', 'sábado 20h07: vídeo longo do domingo');
});
