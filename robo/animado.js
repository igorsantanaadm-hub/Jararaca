// 🎞️ Reel animado "Quanto custa?": bonecos 2D em cenário 3D, desenhados por código (24/12/2026).
// É só outro VISUAL: a pauta, a checagem, as travas, os botões e a aprovação são os de sempre. O roteiro aprovado vira cenas assim:
//   1º bloco → a pergunta (até o fim da 1ª frase) e o valor subindo · blocos do meio → paredão (quantidade), pilha ou valor · último → a punchline
// Tudo o que aparece na tela é o texto "tela" de cada bloco. Nenhum número novo é criado aqui.
// Se não couber ou falhar, robo/reel.js monta o Reel de sempre. Motor: github.com/paullabs/historias-em-codigo (animacao/).
//   node robo/animado.js J261122-4        monta só o vídeo, sem mandar nem publicar nada
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const FPS = 30;
const ESCALA = '0.6666667';      // desenha em 720x1280 e amplia no fim (o tamanho cheio não cabe na hora do render remoto)
const MAX_SEGUNDOS = 30;         // vídeo mais longo que isso não ficaria pronto a tempo
const TEMPO_RENDER = 35 * 60000; // passou disso: desiste e sai o Reel de sempre (o render remoto tem 60 min no total)
const MIN_CENA = 1.3;            // segundos
const log = (...a) => console.log('[' + new Date().toISOString().slice(11, 19) + ']', ...a);
const semAcento = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// "R$ 28,5 BI" → { prefixo: 'R$ ', valor: 28.5, casas: 1, sufixo: ' BI' } · sem número no começo → null
function lerValor(tela) {
  const m = String(tela || '').trim().match(/^(R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(.*)$/i);
  if (!m) return null;
  const valor = Number(m[2].replace(/\./g, '') + (m[3] ? '.' + m[3] : ''));
  if (!(valor > 0) || valor >= 1e12) return null;
  return { prefixo: m[1] ? 'R$ ' : '', valor, casas: (m[3] || '').length, sufixo: m[4].toUpperCase() };
}
// "425 CELULARES" → { total: 425, rotulo: 'CELULARES' }: coisas que dá para contar, uma por desenho na parede
const NAO_CONTA = /^(%|por cento|mil|milh|bi|tri|reais|real|anos?|mes|meses|dias?|horas?|minutos?|semanas?|vezes|x |pontos?|graus?|de |do |da |em |a |e |ou )/;
function lerQuantidade(tela) {
  const m = String(tela || '').trim().match(/^(\d{1,3})\s+(\p{L}.*)$/u);
  if (!m || Number(m[1]) < 5 || Number(m[1]) > 600 || NAO_CONTA.test(semAcento(m[2]) + ' ')) return null;
  return { total: Number(m[1]), rotulo: m[2].toUpperCase() };
}

const roteiroDe = pauta => { const arte = require('./arte');
  return arte.comCtaFixo((pauta.conteudo || {}).roteiro || [], { cartao: arte.cartaoNoReel() }).filter(b => String(b.fala || '').trim()); };

// esta pauta sai animada? config reel_animado: auto (o especial "Quanto custa?" e Reel do dia que abre com essa pergunta) · nunca
function usarAnimado(pauta, cfg) {
  if (String((cfg || {}).reel_animado || 'nunca') !== 'auto' || pauta.formato !== 'reel_narrado' || pauta.reel_fundo === 'video') return false;
  const k = pauta.conteudo || {}, r = roteiroDe(pauta);
  const pergunta = /quanto custa/.test(semAcento(k.gancho) + ' ' + semAcento((r[0] || {}).fala));
  return (pauta.especial === 'quanto_custa' || pergunta) && r.length >= 2 && r.length <= 5 && !!lerValor(r[0].tela);
}

// blocos com horário (segundos) + palavras no tempo → as cenas (puro, testável)
function montarCenas(blocos, palavras, total) {
  const cenas = [], T = s => String(s || '').trim().toUpperCase();
  const b0 = blocos[0], fim0 = b0.fim, doBloco = palavras.filter(p => p.bloco === 0);
  const ponto = doBloco.findIndex(p => /[.?!…]["”']?$/.test(p.p));
  let corte = ponto >= 0 && ponto < doBloco.length - 1 ? doBloco[ponto].fim + 0.1 : b0.ini + (fim0 - b0.ini) * 0.45;
  corte = Math.min(corte, b0.ini + 3, fim0 - 2.2);   // o valor aparece em até 3 s e tem tempo para subir
  const valor = b => Object.assign({ tipo: 'valor', titulo: T(b.tela) }, lerValor(b.tela) || {});
  if (corte - b0.ini >= MIN_CENA) cenas.push({ tipo: 'pergunta', titulo: 'QUANTO CUSTA?', ini: 0, fim: corte });
  cenas.push(Object.assign(valor(b0), { ini: cenas.length ? corte : 0, fim: fim0 }));
  let parede = false;
  blocos.slice(1, -1).forEach((b, i) => {
    const q = !parede && lerQuantidade(b.tela);
    if (q) parede = true;
    cenas.push(Object.assign(q ? { tipo: 'paredao', titulo: T(b.tela), total: q.total, rotulo: q.rotulo } : i % 2 === 0 || !lerValor(b.tela) ? { tipo: 'pilha', titulo: T(b.tela) } : valor(b), { ini: b.ini, fim: b.fim }));
  });
  const u = blocos[blocos.length - 1], uq = !parede && lerQuantidade(u.tela);
  // último bloco com quantidade: paredão na 1ª frase e, se sobrar fala, o contribuinte fecha o vídeo
  const doFim = palavras.filter(p => p.bloco === blocos.length - 1), pf = doFim.findIndex(p => /[.?!…]["”']?$/.test(p.p));
  const meio = uq && pf >= 0 && pf < doFim.length - 1 ? doFim[pf].fim + 0.1 : 0;
  if (uq) cenas.push({ tipo: 'paredao', total: uq.total, rotulo: uq.rotulo, titulo: T(u.tela), ini: u.ini, fim: meio && total - meio >= MIN_CENA ? meio : total });
  if (!uq || cenas[cenas.length - 1].fim < total) cenas.push({ tipo: 'paga', titulo: uq ? 'QUEM PAGA?' : T(u.tela), ini: uq ? meio : u.ini, fim: total });
  for (const c of cenas) if (c.fim - c.ini < MIN_CENA) throw new Error('uma cena ficou curta demais (' + (c.fim - c.ini).toFixed(1) + ' s)');
  const q = s => Math.round(s * FPS);
  return cenas.map(c => Object.assign(c, { q0: q(c.ini), q1: q(c.fim) }));
}

// legenda em pedaços de até 3 palavras, no horário da fala (puro, testável)
function legendas(palavras, nq) {
  const L = [];
  let g = [];
  const fecha = () => { if (g.length) L.push({ q: Math.round(g[0].ini * FPS), t: g.map(x => x.p).join(' ') }); g = []; };
  palavras.forEach(p => {
    if (g.length && (g.length >= 3 || g.concat(p).map(x => x.p).join(' ').length > 18 || g[0].bloco !== p.bloco)) fecha();
    g.push(p);
    if (/[.,;:?!…]["”']?$/.test(p.p)) fecha();
  });
  fecha();
  if (L.length) L[0].q = 0;
  return L.map((l, i) => [l.q, i + 1 < L.length ? L[i + 1].q : nq, l.t.replace(/[\t\n]/g, ' ')]).filter(l => l[1] > l[0]);
}

// texto da pauta → texto seguro dentro do código C++
const cpp = s => '"' + String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\?/g, '\\?') + '"';
function dadosHpp(cenas, nq, objeto) {
  const n = x => Number(x || 0);
  return '// gerado por robo/animado.js: não edite\n#pragma once\nnamespace dados {\n'
    + 'struct Cena { string tipo; int q0, q1; string titulo, prefixo; double valor; int casas; string sufixo; int total; string rotulo; };\n'
    + 'inline const int NQ = ' + nq + ';\ninline const char* const OBJETO = ' + cpp(objeto) + ';\ninline const vector<Cena> CENAS = {\n'
    + cenas.map(c => '  {' + [cpp(c.tipo), c.q0, c.q1, cpp(c.titulo), cpp(c.prefixo), n(c.valor), n(c.casas), cpp(c.sufixo), n(c.total), cpp(c.rotulo)].join(', ') + '},').join('\n') + '\n};\n}\n';
}
const objetoDe = pauta => /celular|iphone|smartphone/.test(semAcento([(pauta.conteudo || {}).gancho].concat(roteiroDe(pauta).map(b => b.tela + ' ' + b.fala)).join(' '))) ? 'celular' : 'conta';

// monta a pasta de trabalho com o formato + os dados desta pauta
function prepararObra(obra, cenas, falas, nq, objeto) {
  fs.rmSync(obra, { recursive: true, force: true });
  fs.mkdirSync(path.join(obra, 'som'), { recursive: true });
  const origem = path.join(RAIZ, 'animacao', 'formato');
  for (const a of fs.readdirSync(origem)) fs.copyFileSync(path.join(origem, a), path.join(obra, a));
  fs.writeFileSync(path.join(obra, 'dados.hpp'), dadosHpp(cenas, nq, objeto));
  fs.writeFileSync(path.join(obra, 'som', 'legendas.tsv'), falas.map(l => l.join('\t') + '\n').join(''));
}
function motor(args, tempo) {
  const r = spawnSync('timeout', ['-k', '10', String(Math.round(tempo / 1000)), 'sh', path.join(RAIZ, '.motor-animado', 'skills', 'historias-em-codigo', 'historia.sh')].concat(args), { stdio: 'inherit',
    env: Object.assign({}, process.env, { ESCALA }, process.platform === 'linux' ? { CXX: path.join(RAIZ, 'animacao', 'cxx.sh') } : {}) });
  if (r.status === 124 || r.status === 137) throw new Error('a animação passou de ' + Math.round(tempo / 60000) + ' min');
  if (r.status !== 0) throw new Error('o motor de animação falhou (código ' + r.status + ')');
}

async function gerarAnimado(pauta, raiz, opcoes) {
  const reel3 = require('./reel3');
  const { narrarRoteiro } = require('./voz');
  const o = opcoes || {};
  execFileSync('sh', [path.join(RAIZ, 'animacao', 'instalar.sh')], { stdio: 'inherit', timeout: 600000 });
  require('./reel').prepararFerramentas('efeitos');
  const dir = path.join(raiz, 'pautas', pauta.id + '-reel');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const roteiro = roteiroDe(pauta);
  if (roteiro.length < 2) throw new Error('o roteiro é curto demais para a animação');

  log('reel animado: narrando ' + roteiro.length + ' bloco(s)');
  const narr = await narrarRoteiro(roteiro.map(b => String(b.fala).trim()), dir, o.cfg || {});
  const vozes = narr.audios;
  let t = 0;
  const blocos = roteiro.map((b, i) => { const ini = t; t += vozes[i].segundos + reel3.RESPIRO;
    return { ini, fim: t, tela: b.tela || '', fala: String(b.fala).trim(), frases: vozes[i].frases, segundos: vozes[i].segundos }; });
  const nq = Math.round((t + 0.5) * FPS), total = nq / FPS;   // meio segundo a mais para a última cara feia
  if (total > MAX_SEGUNDOS) throw new Error('o vídeo teria ' + total.toFixed(0) + ' s (máximo ' + MAX_SEGUNDOS + ')');
  const revisao = [];
  try { (await require('./revisor').revisarTextos(String((pauta.conteudo || {}).gancho || ''), blocos)).feitas.forEach(f => revisao.push('grafia ' + f)); }
  catch (e) { log('revisor: texto da tela sem revisão (' + e.message + ')'); }
  const palavras = reel3.palavrasNoTempo(blocos, reel3.medirPalavras(vozes, blocos.map(b => b.fala), dir));
  const cenas = montarCenas(blocos, palavras, total);
  log('reel animado: ' + cenas.map(c => c.tipo + ' ' + (c.fim - c.ini).toFixed(1) + ' s').join(' · '));

  // som: a mesma mistura dos outros Reels (voz + trilha da biblioteca + efeito em cada troca de cena)
  const obra = path.join(dir, 'obra');
  prepararObra(obra, cenas, legendas(palavras, nq), nq, objetoDe(pauta));
  const pedido = path.join(dir, 'pedido-trilha.json');
  fs.writeFileSync(pedido, JSON.stringify({ pasta: dir, segundos: total, semente: Number(String(pauta.id).replace(/\D/g, '').slice(-4)) || 7, cortes: cenas.slice(1).map(c => c.ini), numeros: [] }));
  execFileSync('python3', [path.join(RAIZ, 'ferramentas', 'trilha.py'), pedido], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 120000 });
  const daBiblioteca = require('./trilhas').acharTrilha();
  const som = path.join(dir, 'audio.m4a');
  reel3.mixarAudio(vozes, daBiblioteca ? daBiblioteca.caminho : path.join(dir, 'trilha.wav'), path.join(dir, 'efeitos.wav'), total, som);

  const bruto = path.join(dir, 'bruto.mp4'), saida = path.join(dir, 'reel.mp4');
  motor(['final', obra, '--raios', '2', '--saida', bruto], TEMPO_RENDER);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', bruto, '-i', som, '-map', '0:v', '-map', '1:a', '-vf', 'scale=1080:1920:flags=lanczos',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-maxrate', '8M', '-bufsize', '16M', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-t', total.toFixed(3), '-movflags', '+faststart', saida], { timeout: 600000 });
  fs.rmSync(obra, { recursive: true, force: true });
  log('reel animado pronto: ' + total.toFixed(1) + ' s, ' + (fs.statSync(saida).size / 1048576).toFixed(1) + ' MB');
  return { arquivo: saida, segundos: total, trechos: cenas.length, estilo: 'animado', voz: narr.motor, revisao, fundos: [], fundo_animado: '',
    trilha: daBiblioteca ? daBiblioteca.info : { titulo: 'composta pelo robô', licenca: 'própria' } };
}

if (require.main === module) (async () => {
  const id = process.argv[2];
  if (!/^J\d{6}-\d+$/.test(String(id || ''))) throw new Error('uso: node robo/animado.js J261122-4');
  const cfg = require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {};
  console.log((await gerarAnimado(JSON.parse(fs.readFileSync(path.join(RAIZ, 'pautas', id + '.json'), 'utf8')), RAIZ, { cfg })).arquivo);
})().catch(e => { console.error(e); process.exit(1); });
module.exports = { lerValor, lerQuantidade, usarAnimado, montarCenas, legendas, dadosHpp, objetoDe, prepararObra, gerarAnimado };
