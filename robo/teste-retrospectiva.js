// Testes da retrospectiva do ano: um caso por mês; acervo primeiro, pesquisa com checagem nos outros; mês barrado aparece.
// Arquivo próprio porque é assíncrono e troca o fetch (os outros testes rodam juntos no mesmo processo).
const assert = require('assert');
(async () => {
  const R = require('./retrospectiva'), dd = require('./diario');
  const pub = (id, quando, nota, mais) => Object.assign({ id, status: 'publicado', criado: quando, publicacao: { quando }, pauta: { nota, titulo_curto: id, noticia: { titulo: id } },
    checagem: { afirmacoes: [{ texto: 'Fato.', status: 'CONFIRMADO' }, { texto: 'Boato.', status: 'FONTE ÚNICA' }] } }, mais);
  const ps = [pub('correios', '2026-11-20T15:00:00Z', 5), pub('petrobras', '2026-11-22T15:00:00Z', 8), pub('pedagio', '2027-01-01T01:00:00Z', 9),
    pub('velha', '2025-12-01T15:00:00Z', 10), pub('especial', '2026-11-21T15:00:00Z', 10, { especial: 'bote' }), pub('corte', '2026-11-21T15:00:00Z', 10, { corte_de: { id: 'x' } }),
    pub('pendente', '2026-10-21T15:00:00Z', 10, { status: 'pendente' }), pub('semfato', '2026-10-21T15:00:00Z', 10, { checagem: { afirmacoes: [] } })];
  const janelas = [];
  const falso = { nomeVeiculo: x => x, chave: x => x, mesmoAssunto: (a, b) => a === b, prepararTexto: l => l.map((m, i) => Object.assign({}, m, { n: i + 1 })),
    pesquisar: async (q, modo, j) => { janelas.push(j); return [1, 2].map(n => ({ titulo: 'manchete ' + j.de + ' ' + n, url: 'https://x/' + j.de + n, dominio: 'g1', trecho: '' })); },
    // devolve também um número que não existe na lista: tem de ser ignorado
    gemini: async () => ({ casos: Array.from({ length: 20 }, (_, i) => ({ id: i + 1, titulo_curto: 'caso ' + (i + 1), busca: 'b', nota: 5 + (i % 2) })).concat([{ id: 999, titulo_curto: 'inventado', busca: 'b', nota: 10 }]) }),
    pesquisarPauta: async p => { assert.ok(p.dias_busca.de && !p.dias_busca.ate, 'a checagem busca do mês até hoje'); return []; },
    // junho nunca passa; em março só a 2ª opção passa
    checar: async p => /-06-/.test(p.noticia.titulo) || /-03-01 2/.test(p.noticia.titulo) ? { veredito: 'NÃO PUBLICAR', motivo: 'sem 2 veículos', afirmacoes: [] }
      : { veredito: 'PASSA', afirmacoes: [{ texto: 'Ok.', status: 'CONFIRMADO' }, { texto: '?', status: 'DIVERGENTE' }] },
    reforcarChecagem: async (p, c, materias) => ({ c, materias }) };
  const { casos, faltam } = await R.casosDoAno(falso, ps, 2026, Date.parse('2027-01-05T12:00:00Z'));
  assert.deepStrictEqual(casos.map(c => c.mes), [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12]);
  assert.deepStrictEqual(casos.slice(-2).map(c => c.id), ['petrobras', 'pedagio'], 'melhor do acervo; 31/12 22h em Brasília ainda é dezembro de 2026');
  assert.strictEqual(casos[2].pauta.noticia.titulo, 'manchete 2026-03-01 1', 'barrada a 1ª opção, tenta a 2ª');
  assert.ok(casos.every(c => c.checagem.afirmacoes.every(a => a.status === 'CONFIRMADO')), 'só fato confirmado entra');
  assert.deepStrictEqual(faltam, [{ mes: 6, motivo: 'sem 2 veículos' }]);
  assert.ok(janelas.some(j => j.de === '2026-02-01' && j.ate === '2026-02-28'), 'manchetes só do próprio mês');
  // a chave da busca vira o período pedido à Tavily
  const antes = globalThis.fetch, chave = process.env.TAVILY_API_KEY; let corpo;
  globalThis.fetch = async (u, o) => { corpo = JSON.parse(o.body); return new Response('{"results":[]}', { status: 200 }); }; process.env.TAVILY_API_KEY = 'x';
  try { await dd.pesquisar('q', 'basica', { de: '2026-02-01', ate: '2026-02-28' }); } finally { globalThis.fetch = antes; if (chave === undefined) delete process.env.TAVILY_API_KEY; else process.env.TAVILY_API_KEY = chave; }
  assert.strictEqual(corpo.start_date + ' ' + corpo.end_date, '2026-02-01 2026-02-28');
  assert.strictEqual(R.anoDoPedido('retrospectiva 2026', Date.parse('2027-03-01T12:00:00Z')), 2026);
  assert.strictEqual(R.anoDoPedido('', Date.parse('2027-01-05T12:00:00Z')), 2026, 'em janeiro, o ano que acabou');
  assert.strictEqual(R.mesesDoAno(2026, Date.parse('2026-12-25T12:00:00Z')).length, 12);
  assert.deepStrictEqual(R.mesesDoAno(2028, Date.parse('2026-12-25T12:00:00Z')), [], 'ano que não começou');
  assert.ok(!Object.values(require('./especiais').DIA_PREPARO).includes('retrospectiva'), 'só quando você pede');
  console.log('✅ retrospectiva do ano');
})().catch(e => { console.error(e); process.exit(1); });
