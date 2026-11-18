// Testes da Fase 2 (cliques do Telegram) — não usa internet nem gasta créditos. Rodar: npm test
const assert = require('assert');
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
  assert.strictEqual(p.historico.length, 2);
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

t2('publicado: a pauta congela, só o Voltar responde', () => {
  const { aplicarAcao: aa } = require('./cliques');
  const p = nova({ status: 'publicado', arte: { arquivos: ['a.png'] } });
  for (const acao of ['pb', 'mc', 'ft', 'aj', 'ap', 'de']) {
    assert.ok(/já publicado/.test(aa(p, acao, '12:00').resposta), acao + ' devia ser barrado');
  }
});
