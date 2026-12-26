// 🐍 Robô Jararaca — VÍDEO LONGO → REELS (24/12/2026)
// Cada capítulo do vídeo longo vira UMA pauta de Reel: texto novo, vertical e curto, só com os fatos que já foram checados.
// Não é um corte da imagem: o longo é horizontal e o capítulo começa com "Enquanto isso…", que não prende ninguém no Reel.
// Nada é aprovado aqui. Cada Reel chega no Telegram com ✅ ✏️ 🗑, e o vídeo só é montado depois do seu ✅.
// Aprovado, ele vai para o estoque de reserva (robo/reserva.js): não toma a vaga da notícia do dia; dá para marcar horário nos botões.
// Pedido: botão ✂️ do vídeo longo, ou /pauta reels do J261220-2
const fs = require('fs');
const path = require('path');

const MAXIMO = 5;   // Reels por pedido
const SEM_ASSUNTO = /^(abertura|introdu|fechamento|encerramento|conclus|final\b)/i;   // capítulos que só abrem ou fecham o vídeo

// blocos do vídeo longo agrupados por capítulo, sem abertura e fechamento
function capitulosDoLongo(longo) {
  const caps = [];
  for (const b of ((longo.conteudo || {}).roteiro || [])) {
    const titulo = String(b.capitulo || '').trim();
    if (titulo || !caps.length) caps.push({ titulo: titulo || 'Abertura', blocos: [] });
    caps[caps.length - 1].blocos.push(b);
  }
  return caps.filter(c => !SEM_ASSUNTO.test(c.titulo));
}

// de qual pauta da semana saiu o capítulo (a que tem mais palavras em comum); null = não deu para saber.
// Capítulo que mistura duas pautas fica com a que ocupa mais espaço: o Reel sai só com os fatos dela.
function fonteDoCapitulo(d, cap, fontes) {
  const doCap = d.chaves(cap.titulo + ' ' + cap.blocos.map(b => b.tela + ' ' + b.fala).join(' '));
  const notas = fontes.map(p => {
    const dela = d.chaves([(p.pauta || {}).titulo_curto].concat(((p.checagem || {}).afirmacoes || []).map(a => a.texto)).join(' '));
    return { p, n: [...doCap].filter(w => dela.has(w)).length };
  }).sort((a, b) => b.n - a.n);
  return notas.length && notas[0].n >= 5 && (!notas[1] || notas[0].n > notas[1].n) ? notas[0].p : null;
}

// esse assunto já foi ao ar em Reel? Conta a própria pauta, o Reel de UM assunto feito dela (ex.: "Quanto custa?") e outra pauta
// do mesmo caso (Cuba saiu em carrossel e em Reel, com códigos diferentes). O Bote, que junta vários temas, não conta.
function jaSaiuEmReel(d, fonte, pautas) {
  const nome = p => ((p.pauta || {}).titulo_curto || '') + ' ' + ((p.conteudo || {}).cartao_tema || '');
  return pautas.find(p => p.formato === 'reel_narrado' && p.status === 'publicado' && (p.id === fonte.id
    || ((p.fontes_pautas || []).length === 1 && p.fontes_pautas[0] === fonte.id)
    || (!p.especial && Math.abs(Date.parse(p.criado) - Date.parse(fonte.criado)) < 10 * 86400000 && d.mesmoAssunto(nome(p), nome(fonte)))));
}

// o que fazer com cada capítulo: { cap, fonte, pular } — pular = motivo, em português, para a mensagem
function planejar(d, longo, pautas) {
  const ids = longo.fontes_pautas || [];
  const fontes = ids.map(id => pautas.find(p => p.id === id) || (longo.casos || []).find(p => p.id === id)).filter(Boolean);
  return capitulosDoLongo(longo).map(cap => {
    const ja = pautas.find(p => p.corte_de && p.corte_de.id === longo.id && p.corte_de.capitulo === cap.titulo && p.status !== 'descartado');
    if (ja) return { cap, pular: 'já virou Reel (' + ja.id + ')' };
    if (!ids.length) return { cap, fonte: null };   // longo de um assunto só: os fatos são os dele
    const fonte = fonteDoCapitulo(d, cap, fontes);
    if (!fonte) return { cap, pular: 'não achei com segurança a pauta de onde saíram os fatos' };
    if (fonte.status === 'descartado') return { cap, fonte, pular: 'você descartou a pauta desse assunto (' + fonte.id + ')' };
    const saiu = jaSaiuEmReel(d, fonte, pautas);
    if (saiu) return { cap, fonte, pular: 'esse assunto já saiu em Reel (' + saiu.id + ')' };
    return { cap, fonte };
  });
}

// a pauta do Reel, no formato que diario.redigir espera
function pautaDoCorte(d, longo, { cap, fonte }) {
  const origem = fonte || longo, base = origem.pauta || {}, noticia = base.noticia || {};
  const quando = new Date(noticia.data || origem.criado || Date.now());
  const dia = d.fmtData(quando, { day: '2-digit', month: '2-digit', year: 'numeric' });
  return { id: 1, formato: 'reel_narrado', formato_motivo: 'capítulo do vídeo longo ' + longo.id, segundo_formato: '',
    titulo_curto: (fonte && base.titulo_curto) || cap.titulo, tema_manual: base.tema_manual || '', nota: base.nota || 10,
    // encomenda: true → os números do título não valem como checados (diario.travasExtras)
    noticia: Object.assign({}, noticia, { titulo: noticia.titulo || cap.titulo, data: quando.getTime(), encomenda: true }),
    instrucao_especial: 'REEL TIRADO DE UM VÍDEO LONGO. Reescreva o capítulo abaixo como um Reel que se entende SOZINHO, sem ter visto o vídeo. '
      + '3 a 5 blocos, 40 a 60 palavras de fala no total. Escolha UMA ideia do capítulo: a mais forte. O 1º bloco já entra no fato ou no número '
      + '(nada de "enquanto isso", "passamos agora", "para fechar", "neste vídeo"). "tela" com no máximo 20 letras. '
      + 'O fato é de ' + dia + ' e o Reel pode sair semanas depois: não diga "hoje", "ontem", "esta semana" nem que algo "ainda vai" acontecer. '
      + 'Só números e nomes que estão nos FATOS CHECADOS.\n\nCAPÍTULO "' + cap.titulo + '":\n' + cap.blocos.map(b => '- ' + b.fala).join('\n') };
}

// d = robo/diario.js · novoId = próximo número livre (robo/encomenda.js)
async function virarReels(d, idLongo, novoId) {
  const lidas = fs.readdirSync(d.DIR_PAUTAS).filter(n => /^J\d{6}-\d+\.json$/.test(n))
    .map(n => { try { return JSON.parse(fs.readFileSync(path.join(d.DIR_PAUTAS, n), 'utf8')); } catch (e) { return null; } }).filter(Boolean);
  const longo = lidas.find(p => p.id === idLongo);
  if (!longo || longo.formato !== 'youtube_longo') { await d.telegram('✂️ ' + idLongo + (longo ? ' não é um vídeo longo.' : ': não achei essa pauta.') + ' Ex.: /pauta reels do J261220-2'); return []; }

  const plano = planejar(d, longo, lidas), feitos = [], fora = [];
  for (const item of plano) {
    if (item.pular) { fora.push(item.cap.titulo + ': ' + item.pular); continue; }
    if (feitos.length >= MAXIMO) { fora.push(item.cap.titulo + ': passou de ' + MAXIMO + ' por pedido; peça de novo para vir'); continue; }
    try {
      const origem = item.fonte || longo, c = JSON.parse(JSON.stringify(origem.checagem || {}));
      const p = pautaDoCorte(d, longo, item), id = novoId();
      const r = await d.redigir(p, '(do vídeo longo ' + longo.id + ')', id, c, origem.materias || [], null);
      if (!r.ok) { fora.push(item.cap.titulo + ': ' + r.motivo); continue; }
      d.salvarPauta(id, p, r, [], {
        encomenda: { pedido: 'reels do ' + longo.id, origem: process.env.ORIGEM || 'github', pedida_em: new Date().toISOString() },
        corte_de: { id: longo.id, capitulo: item.cap.titulo }, fontes_pautas: item.fonte ? [item.fonte.id] : [], reserva: true,
        mensagem_pendente: r.msg, cartao_pendente: '✂️ REEL DO VÍDEO LONGO ' + longo.id + ' · ' + item.cap.titulo + '\n\n' + r.cartao });
      feitos.push(id);
      console.log('capítulo "' + item.cap.titulo + '" → ' + id);
    } catch (e) { console.error(e); fora.push(item.cap.titulo + ': erro técnico (' + String(e.message).slice(0, 120) + ')'); }
  }
  await d.telegram('✂️ ' + longo.id + ': ' + (feitos.length ? feitos.length + ' Reel(s) chegando para você aprovar. Aprovado, vai para o estoque de reserva; para marcar o dia, use os botões.' : 'nenhum Reel novo.')
    + (fora.length ? '\n\nFicaram de fora:\n• ' + fora.join('\n• ') : plano.length ? '' : '\nO vídeo não tem capítulos com assunto.'));
  return feitos;
}
module.exports = { MAXIMO, capitulosDoLongo, fonteDoCapitulo, planejar, pautaDoCorte, virarReels };
