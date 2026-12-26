// 🐍 Robô Jararaca — PAUTA SOB ENCOMENDA
// O Igor manda a notícia ou o assunto (pelo /pauta no Telegram ou pelo botão "Run workflow" do GitHub), com ou sem link,
// e o robô faz UMA pauta com ele pelo MESMO caminho das pautas do dia (diario.produzir):
// pesquisa (Tavily) → checagem → busca dos fatos fracos → ato oficial → texto → revisor → travas → Telegram com ✅ ✏️ 🗑.
// As regras não afrouxam: se a checagem barrar, o robô explica o motivo no Telegram e não faz a pauta.
//
// Roda em dois tempos (workflow "Pauta sob encomenda"):
//   node robo/encomenda.js           → monta a pauta e grava em pautas/<id>.json (número a partir de 51: J261203-51)
//   (o workflow salva no GitHub)
//   node robo/encomenda.js --enviar  → manda no Telegram. Só depois de salvar: quando você clicar, a pauta já está lá.
//   node robo/encomenda.js --falhou  → aviso no Telegram se o workflow quebrou num passo sem aviso próprio
// O diario.js só é carregado dentro das funções: o cliques.js usa limparPedido sem puxar o robô inteiro.
const fs = require('fs');
const path = require('path');

const LIMITE = 1000;   // tamanho máximo do pedido (caracteres)

// Limpa o texto do pedido. Devolve '' se não sobrou nada.
// Roteiro (/pauta roteiro …) guarda as quebras de linha, que separam blocos e slides, e pode ser bem maior.
const LIMITE_ROTEIRO = 20000;
function limparPedido(texto) {
  const t = String(texto || '').trim();
  if (/^roteiro\b/i.test(t)) return t.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n[ \t]*\n[\s]*/g, '\n\n').trim().slice(0, LIMITE_ROTEIRO);
  return t.replace(/\s+/g, ' ').slice(0, LIMITE);
}

// primeiro link do pedido (se houver)
function linkDoPedido(texto) {
  const m = String(texto || '').match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[).,;!?]+$/, '') : '';
}

// formato escrito no pedido ("/pauta carrossel: …", "faz um reel sobre…"); '' = a IA escolhe, como no diário
function formatoDoPedido(texto, permitidos) {
  const t = String(texto || '').toLowerCase().replace(/https?:\/\/\S+/g, ' ');   // palavra dentro do link não conta
  // vídeo longo do YouTube: fora da lista de formatos do diário (a IA nunca escolhe sozinha), só vale quando você pede
  if (/\bv[ií]deo longo\b/.test(t)) return 'youtube_longo';
  const achado = /\bcarross[eé]l\b/.test(t) ? 'carrossel'
    : /\b(reel|reels|v[ií]deo)\b/.test(t) ? 'reel_narrado'
    : /\b(imagem|imagem [uú]nica|post [uú]nico|card)\b/.test(t) ? 'imagem' : '';
  return achado && (permitidos || []).includes(achado) ? achado : '';
}

// "/pauta retrospectiva 2026", "vídeo longo de retrospectiva do ano": não é notícia, é o especial Retrospectiva (vídeo longo com
// um caso por mês do ano, robo/retrospectiva.js). Link, carrossel ou imagem = pauta comum. "Retrospectiva" no meio de uma manchete também.
function ehRetrospectiva(texto) {
  const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (linkDoPedido(t) || /\b(carrossel|imagem|card|reels?)\b/.test(t)) return false;
  return /^(?:(?:faz|faca|fazer|quero|queria|um|uma|video|longo|youtube|para|pro|o|a|de|da|do|com)[\s:,-]+)*retrospectiva\b/.test(t);
}

// "reels do J261220-2" (é o que o botão ✂️ do vídeo longo manda) → o id do vídeo longo; senão ''
function longoParaCortar(pedido) {
  const m = String(pedido || '').match(/^reels?\s+d[oe]\s+(J\d{6}-\d+)$/i);
  return m ? m[1].toUpperCase() : '';
}

// Vídeo longo sob encomenda: UM assunto só, dividido em capítulos (os do domingo juntam 5 assuntos)
const LONGO = {
  duracao: [120, 480],
  instrucao: 'VÍDEO LONGO DO YOUTUBE SOBRE UM ASSUNTO SÓ — vídeo HORIZONTAL de 3 a 6 minutos (450 a 900 palavras de fala no total). '
    + 'Estrutura em CAPÍTULOS: no 1º bloco de cada capítulo, preencha "capitulo" com o título curto dele (até 40 caracteres); nos outros, deixe vazio. '
    + 'Capítulos: "Abertura" (o gancho e por que importa, 2 a 3 blocos), de 3 a 5 capítulos de 4 a 6 blocos, cada um respondendo UMA pergunta diferente '
    + '(o que aconteceu, os números, quem paga, o que diz cada lado quando estiver nos fatos, o princípio liberal no caso), e "Fechamento" (conclusão e CTA). '
    + 'Cada capítulo tem de fazer sentido sozinho, porque depois vira um Reel. Cada bloco com 2 a 4 frases curtas. '
    + 'NÃO encha linguiça: se os fatos checados forem poucos, faça um vídeo mais curto em vez de repetir ou inventar. '
    + '"titulo_youtube": até 70 caracteres, forte, sem < nem >. "texto_capa": até 5 palavras (números em algarismos). '
    + 'A "legenda" vira a descrição do vídeo: 2 a 3 parágrafos.'
};

// título da página do link (og:title ou <title>), para a IA saber de que notícia se trata. Falhou = '' (segue sem).
async function tituloDoLink(url) {
  if (!url) return '';
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; jararaca-robo/1.0)' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) return '';
    const html = (await r.text()).slice(0, 300000);
    const m = html.match(/<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:title["']/i)
      || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    return m ? m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  } catch (e) { return ''; }
}

// A IA transforma o pedido em uma pauta no mesmo formato da rodada do dia (o que diario.prepararPautas devolve)
async function virarPauta(d, P, pedido, link, tituloLink) {
  const permitidos = d.formatosPermitidos();
  const schema = { type: 'OBJECT', properties: {
    manchete: { type: 'STRING' }, titulo_curto: { type: 'STRING' }, tema_manual: { type: 'STRING' },
    formato: { type: 'STRING', enum: permitidos }, formato_motivo: { type: 'STRING' }, segundo_formato: { type: 'STRING' },
    busca: { type: 'STRING' }, nota: { type: 'INTEGER' }
  }, required: ['manchete', 'titulo_curto', 'tema_manual', 'formato', 'formato_motivo', 'segundo_formato', 'busca', 'nota'] };
  const r = await d.gemini(P.SYS_ENCOMENDA, 'FORMATOS PERMITIDOS: ' + permitidos.join(', ') + '\n\nPEDIDO DO DONO: ' + pedido
    + (tituloLink ? '\nTÍTULO DA PÁGINA DO LINK: ' + tituloLink : ''), schema, 0.4, 'Encomenda');
  const pedido_formato = formatoDoPedido(pedido, permitidos);
  if (pedido_formato && pedido_formato !== r.formato) { r.formato = pedido_formato; r.formato_motivo = 'você pediu esse formato'; }
  if (!permitidos.includes(r.formato) && r.formato !== pedido_formato) r.formato = 'carrossel';
  const manchete = String(tituloLink || r.manchete || pedido).trim();
  const noticia = {
    titulo: manchete, link: link || 'sem link (pauta sob encomenda)', data: Date.now(), chave: d.chave(manchete), assunto: r.titulo_curto,
    veiculo: link ? d.nomeVeiculo(d.host(link)) : 'pedido do Igor',
    encomenda: true   // diario.travasExtras: números do título do pedido não valem como "checados"
  };
  return { id: 1, titulo_curto: r.titulo_curto || manchete, tema_manual: r.tema_manual || '', formato: r.formato, formato_motivo: r.formato_motivo || '',
    segundo_formato: r.segundo_formato || '', busca: r.busca || manchete, nota: Math.max(0, Math.min(10, Number(r.nota) || 0)), noticia };
}

// mesmo id do diário, na faixa das encomendas (51, 52…): não colide com o diário nem com os especiais rodando juntos
function novoId(d) {
  const prefixo = 'J' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: '2-digit', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '');
  return prefixo + '-' + d.proximoNumero(fs.existsSync(d.DIR_PAUTAS) ? fs.readdirSync(d.DIR_PAUTAS) : [], prefixo, true);
}

// roteiro escrito pelo Igor: sem pesquisa nem checagem, texto exato (robo/roteiro.js). Salva igual à encomenda.
async function montarRoteiro(d, rot, pedido) {
  const id = novoId(d);
  const r = await require('./roteiro').produzir(d, rot, id);
  if (!r.ok) { await d.telegram('⚠️ Roteiro: ' + r.motivo + '. Ex.: /pauta roteiro reel: primeira parte…  (linha em branco separa os blocos)'); return; }
  d.salvarPauta(id, r.p, r, [], {
    encomenda: { pedido, origem: process.env.ORIGEM || 'github', pedida_em: new Date().toISOString(), roteiro: true },
    mensagem_pendente: r.msg, cartao_pendente: '✍️ ROTEIRO SEU\n\n' + r.cartao
  });
  console.log('roteiro ' + id + ' gravado (' + rot.formato + '); vai para o Telegram depois de salvar no GitHub');
}

// ------------------------------------------------------------------ 1º tempo: montar a pauta
async function montar() {
  const d = require('./diario');
  const P = require('./prompts');
  const pedido = limparPedido(process.env.PAUTA);
  const resumo = '"' + pedido.slice(0, 200) + '"';
  if (!pedido) { await d.telegram('⚠️ Pauta sob encomenda: o pedido veio vazio. Ex.: /pauta Câmara aprova taxa das blusinhas'); return; }
  let passo = 'entender o pedido';
  try {
    console.log('pedido: ' + pedido);
    const rot = require('./roteiro').lerRoteiro(pedido);
    if (rot) { passo = 'montar o roteiro'; await montarRoteiro(d, rot, pedido); return; }
    if (ehRetrospectiva(pedido)) {
      passo = 'montar a retrospectiva';
      await require('./especiais').prepararEspecial('retrospectiva', { cfg: d.cfg, forcar: true,
        encomenda: { pedido, origem: process.env.ORIGEM || 'github', pedida_em: new Date().toISOString() } });
      return;
    }
    const longo = longoParaCortar(pedido);
    if (longo) { passo = 'virar Reels'; await require('./cortes').virarReels(d, longo, () => novoId(d)); return; }
    const link = linkDoPedido(pedido);
    const p = await virarPauta(d, P, pedido, link, await tituloDoLink(link));
    console.log('→ ' + p.titulo_curto + ' [' + p.formato + '] — ' + p.noticia.titulo);

    const id = novoId(d);
    if (p.formato === 'youtube_longo') Object.assign(p, { duracao: LONGO.duracao, instrucao_especial: LONGO.instrucao });

    passo = 'pesquisa, checagem e texto';
    const r = await d.produzir(p, '(encomenda)', id);
    if (!r.ok) {
      await d.telegram('🐍 Pauta sob encomenda: ' + resumo + '\n❌ ' + (r.erro ? 'Erro técnico, não é a pauta: ' : 'Não passou na checagem, então não virou pauta.\nMotivo: ')
        + String(r.motivo || '?').slice(0, 600)
        + '\n\nNotícia procurada: ' + p.noticia.titulo + '\nBusca: ' + p.busca
        + (r.erro ? '\n\nTente de novo daqui a pouco.' : '\n\nA busca olha as matérias dos últimos dias; se quiser, mande de novo com mais detalhe (quem, o quê, órgão) ou com o link da matéria.'));
      return;
    }
    // você pediu, então o robô não barra assunto já entregue: só avisa
    const memoria = d.lerMemoria();
    const repetido = (memoria._temas || []).some(t => d.mesmoAssunto(p.titulo_curto + ' ' + p.noticia.titulo, t.t));
    if (p.formato === 'youtube_longo') r.msg = '▶️ Título: ' + (r.k.titulo_youtube || r.k.gancho) + '\n🖼️ Capa: ' + (r.k.texto_capa || '—')
      + '\n📑 Capítulos: ' + (r.k.roteiro || []).map(b => b.capitulo).filter(Boolean).join(' · ') + '\n\n' + r.msg;
    const cabeca = '📝 PAUTA SOB ENCOMENDA — você pediu: ' + resumo + (repetido ? '\n⚠️ assunto parecido com uma pauta entregue nos últimos dias' : '') + '\n\n';
    d.salvarPauta(id, p, r, [], {
      encomenda: { pedido, origem: process.env.ORIGEM || 'github', pedida_em: new Date().toISOString() },
      mensagem_pendente: r.msg,   // o 2º tempo manda isto (detalhes recolhidos) e apaga os dois campos
      cartao_pendente: cabeca + r.cartao
    });
    console.log('pauta ' + id + ' gravada; vai para o Telegram depois de salvar no GitHub');
  } catch (e) {
    console.error(e);
    try { await d.telegram('⚠️ Pauta sob encomenda ' + resumo + ' falhou no passo "' + passo + '": ' + e.message + '\nVeja os detalhes em GitHub → Actions.'); } catch (e2) {}
    process.exitCode = 1;
  }
}

// ------------------------------------------------------------------ 2º tempo: mandar no Telegram
async function enviar() {
  const d = require('./diario');
  const nomes = fs.existsSync(d.DIR_PAUTAS) ? fs.readdirSync(d.DIR_PAUTAS).filter(a => /^J\d{6}-\d+\.json$/.test(a)) : [];
  for (const nome of nomes) {
    const arq = path.join(d.DIR_PAUTAS, nome);
    let p; try { p = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { continue; }
    if (!p || !p.encomenda || !p.mensagem_pendente || ((p.telegram || {}).message_ids || []).length) continue;
    try {
      const ids = await d.telegram(p.mensagem_pendente, d.botoesPauta(p.id), p.cartao_pendente);
      p.telegram = { message_ids: ids };
      delete p.mensagem_pendente; delete p.cartao_pendente;
      p.historico.push({ ts: new Date().toISOString(), acao: 'enviada ao Telegram (pauta sob encomenda)' });
      fs.writeFileSync(arq, JSON.stringify(p, null, 2) + '\n');
      console.log('pauta ' + p.id + ' enviada');
    } catch (e) {
      console.error(e);
      try { await d.telegram('⚠️ Pauta sob encomenda ' + p.id + ': a pauta ficou salva no repositório, mas não consegui mandar no Telegram (' + e.message + '). Para refazer, mande o /pauta de novo.'); } catch (e2) {}
      process.exitCode = 1;
    }
  }
}

// aviso genérico (passo do workflow que quebrou sem avisar sozinho: testes, salvar no GitHub)
async function falhou() {
  await require('./diario').telegram('⚠️ Pauta sob encomenda: o workflow falhou num passo (testes das regras ou salvar no GitHub). Abra a aba Actions → "Pauta sob encomenda" e veja o passo com ❌.');
}

if (require.main === module) {
  (process.argv.includes('--enviar') ? enviar() : process.argv.includes('--falhou') ? falhou() : montar())
    .catch(e => { console.error(e); process.exit(1); });
}
module.exports = { longoParaCortar, virarPauta, LONGO, LIMITE_ROTEIRO, limparPedido, linkDoPedido, formatoDoPedido, ehRetrospectiva, LIMITE, montar, enviar };
