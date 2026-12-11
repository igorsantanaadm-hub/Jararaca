// 🐍 Reel 3D (v14.0): bonecos de blocos montados a partir de um kit fixo.
// A IA escolhe, para cada bloco do roteiro, um cenário, até 3 personagens (por cargo, nunca gente real) e um
// objeto, só com o vocabulário abaixo (campo 'cena3d'). Este módulo confere a escolha (regras puras, testáveis),
// decide se a pauta sai em 3D e monta o vídeo: mesma voz, legenda medida, trilha e render do Reel HyperFrames
// (reel3.js); muda só o desenho, feito pelo kit (robo/templates/reel3d-kit.js) com Three.js.
// Escolha em config.yml: reel_3d: auto (a pauta decide) · nunca · sempre.
// Prévia sem publicar: node robo/reel3d.js J261210-2
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const log = (...a) => console.log(new Date().toISOString(), ...a);
const CENARIOS = ['congresso', 'plenario', 'rua', 'escritorio'];
const CARGOS = ['deputado', 'senador', 'ministro', 'juiz', 'executivo', 'contribuinte', 'comerciante', 'trabalhador'];
const ACOES = ['parado', 'apontar', 'comemorar', 'susto', 'negar', 'falar', 'segurar'];
const LADOS = ['esq', 'dir', 'centro'];
const OBJETOS = ['blocos', 'barras', 'pilha', 'numero', 'documento', 'repasse'];
const CORES_BLOCO = ['verm', 'azul', 'cinza', 'verde', 'amarelo'];

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const curto = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
// mesma leitura de número da trava do texto (diario.js): "6.155" → 6155, "4,9" → 4.9
const numeros = t => (String(t || '').match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')).map(n => String(parseFloat(n)));

// números que podem aparecer escritos nos objetos: os dos fatos da checagem (como na trava do texto) + o ano
function numerosDaPauta(pauta) {
  const c = pauta.checagem || {}, n = pauta.pauta && pauta.pauta.noticia || {};
  return (c.afirmacoes || []).map(a => a.texto).concat(c.ato_oficial || [], n.encomenda ? [] : (n.titulo || []), String(new Date().getFullYear()));
}

// confere a cena que a IA montou: troca o que está fora do kit pelo padrão e tira o objeto que traz número que
// não esteja nos fatos checados (números até 10 passam, como na trava do texto).
// Devolve { cena, avisos } — nunca lança: cena estranha vira cena simples, não derruba o Reel.
function conferirCena(bruta, numerosChecados) {
  const ok = new Set((numerosChecados || []).flatMap(numeros));
  const avisos = [];
  const b = bruta || {};
  const numOk = txt => { const fora = numeros(txt).filter(n => parseFloat(n) > 10 && !ok.has(n)); if (fora.length) avisos.push('número fora dos fatos no objeto: ' + fora.join(', ')); return !fora.length; };
  const cena = {
    cenario: CENARIOS.includes(b.cenario) ? b.cenario : (b.cenario && avisos.push('cenário desconhecido: ' + b.cenario), 'congresso'),
    personagens: (Array.isArray(b.personagens) ? b.personagens : []).slice(0, 3).map(p => ({
      cargo: CARGOS.includes(p && p.cargo) ? p.cargo : (avisos.push('cargo desconhecido: ' + (p && p.cargo)), 'contribuinte'),
      acao: ACOES.includes(p && p.acao) ? p.acao : 'parado',
      lado: LADOS.includes(p && p.lado) ? p.lado : undefined,
    })),
    objeto: null,
  };
  const o = b.objeto || {};
  const n0 = avisos.length;
  if (o.tipo === 'blocos') {
    const rot = (o.rotulos || []).map(r => curto(r, 6)).filter(Boolean).slice(0, 12);
    if (rot.length >= 2 && rot.every(numOk)) cena.objeto = { tipo: 'blocos', rotulos: rot, cores: rot.map((r, i) => CORES_BLOCO.includes((o.cores || [])[i]) ? o.cores[i] : 'cinza') };
  } else if (o.tipo === 'barras') {
    const it = (o.itens || []).slice(0, 4).map(x => ({ rotulo: curto(x && x.rotulo, 14), valor: +(x && x.valor) || 0, texto: curto(x && x.texto, 14) }));
    if (it.length >= 2 && it.every(x => x.valor > 0 && numOk(x.texto) && numOk(x.rotulo) && numOk(String(x.valor)))) cena.objeto = { tipo: 'barras', itens: it };
  } else if (['pilha', 'numero'].includes(o.tipo)) {
    const t = curto(o.texto, 16); if (t && numOk(t)) cena.objeto = { tipo: o.tipo, texto: t };
  } else if (o.tipo === 'documento') {
    const t = curto(o.titulo, 18), c = curto(o.carimbo, 12); if (t && numOk(t) && numOk(c)) cena.objeto = { tipo: 'documento', titulo: t, carimbo: c };
  } else if (o.tipo === 'repasse') {
    const t = curto(o.texto, 10), n = cena.personagens.length;
    if (n >= 2 && numOk(t)) cena.objeto = { tipo: 'repasse', de: Math.min(n - 1, +o.de || 0), para: Math.min(n - 1, o.para == null ? 1 : +o.para), texto: t };
  } else if (o.tipo) avisos.push('objeto desconhecido: ' + o.tipo);
  if (o.tipo && !cena.objeto && avisos.length === n0) avisos.push('objeto ' + o.tipo + ' incompleto: a cena saiu sem ele');
  if (!cena.personagens.length && !cena.objeto) cena.personagens.push({ cargo: 'contribuinte', acao: 'parado' });
  return { cena, avisos };
}

// a pauta sai em 3D? (config reel_3d: auto | nunca | sempre). Só Reel narrado (o de trecho real tem vídeo de TV;
// o vídeo longo é horizontal). No auto, a IA pede 3D (estilo_visual) e 2/3 dos blocos trazem cena com objeto ou gente.
function usar3d(pauta, cfg) {
  const modo = String((cfg || {}).reel_3d || 'nunca');
  if (modo === 'nunca' || pauta.formato !== 'reel_narrado') return false;
  const k = pauta.conteudo || {}, rot = (k.roteiro || []).filter(b => String(b.fala || '').trim());
  if (!rot.length) return false;
  if (modo === 'sempre') return true;
  const comCena = rot.filter(b => b.cena3d && (b.cena3d.objeto && b.cena3d.objeto.tipo || (b.cena3d.personagens || []).length)).length;
  return k.estilo_visual === '3d' && comCena >= Math.ceil(rot.length * 2 / 3);
}

// uma linha por bloco para o Telegram (o dono vê o que vai aparecer antes de aprovar)
function resumoCenas(roteiro, numerosChecados) {
  return (roteiro || []).map((b, i) => {
    const { cena, avisos } = conferirCena(b.cena3d, numerosChecados);
    const o = cena.objeto;
    const obj = !o ? 'sem objeto' : o.tipo === 'blocos' ? 'blocos ' + o.rotulos.join('/') : o.tipo === 'barras' ? 'barras ' + o.itens.map(x => x.rotulo + ' ' + x.texto).join(' × ')
      : o.tipo === 'documento' ? 'documento "' + o.titulo + '" carimbo "' + o.carimbo + '"' : o.tipo + ' "' + o.texto + '"';
    return (i + 1) + ') ' + cena.cenario + ' · ' + (cena.personagens.map(p => p.cargo + ' ' + p.acao).join(' + ') || 'ninguém') + ' · ' + obj + (avisos.length ? ' ⚠️ ' + avisos.join('; ') : '');
  });
}

// Three.js do npm (build CommonJS, sem dependências) embrulhado para virar window.THREE num <script> comum
function threeNoNavegador() {
  const cjs = fs.readFileSync(require.resolve('three')   /* o "exports" do pacote aponta o require para build/three.cjs */, 'utf8');
  return '(function(){var exports={};var module={exports:exports};\n' + cjs + '\nwindow.THREE=exports;})();\n';
}

// página do HyperFrames. cenas: [{ini, fim, titulo, sub, cenario, personagens, objeto, final}] · fala: [[palavra, ini, destaque]]
function montarHtml({ cenas, fala, duracao, fontesCss, audio, aviso, gsapSrc, rodape }) {
  const L = 1080, A = 1920, T = +duracao;
  return `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=${L}, height=${A}" />
<script src="${esc(gsapSrc || 'assets/gsap.js')}"></script>
<script src="assets/three.js"></script>
<style>
${fontesCss || ''}
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:${L}px; height:${A}px; overflow:hidden; background:#8FC9F2; }
#root { position:relative; width:${L}px; height:${A}px; overflow:hidden; font-family:'Anton',sans-serif; }
#palco, #palco canvas { position:absolute; left:0; top:0; width:${L}px; height:${A}px; }
#titulo { position:absolute; left:50%; top:150px; transform:translateX(-50%); text-align:center; white-space:nowrap; }
#titulo .t { display:inline-block; background:#0C0C0C; color:#FEC901; font-size:112px; line-height:.98; padding:22px 40px 14px; text-transform:uppercase; box-shadow:10px 10px 0 #FEC901; }
#titulo .s { margin-top:28px; display:inline-block; background:#FEC901; color:#0C0C0C; font-size:50px; padding:10px 26px 4px; letter-spacing:1px; }
#legenda { position:absolute; left:50%; top:1640px; transform:translateX(-50%); font-size:118px; text-transform:lowercase; white-space:nowrap;
  -webkit-text-stroke:14px #0C0C0C; paint-order:stroke fill; text-shadow:0 8px 0 #0C0C0C; color:#fff; }
.marca { position:absolute; right:40px; top:40px; font-size:38px; color:#0C0C0C; background:#FEC901; padding:8px 18px 2px; letter-spacing:2px; }
.rodape { position:absolute; left:40px; right:40px; bottom:36px; font-family:'Archivo'; font-weight:700; font-size:24px; color:rgba(12,12,12,.6); }
#cartao { position:absolute; inset:0; background:#FEC901; display:none; }
#cartao .cta { position:absolute; left:60px; right:60px; top:760px; text-align:center; color:#0C0C0C; font-size:120px; line-height:.95; text-transform:uppercase; }
#flash { position:absolute; inset:0; background:#fff; opacity:0; }
#barra { position:absolute; left:0; top:0; height:12px; width:0; background:#FEC901; }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${T.toFixed(2)}" data-width="${L}" data-height="${A}">
  ${audio ? `<audio id="audio" src="${esc(audio)}" data-start="0" data-duration="${T.toFixed(2)}" data-track-index="1"></audio>` : ''}
  <div id="palco"></div>
  <div id="flash"></div>
  <div id="titulo"><div class="t"></div><br><div class="s"></div></div>
  <div id="cartao"><div class="cta"></div></div>
  <div id="legenda"></div>
  <div class="marca">@JARARACACORP</div>
  ${rodape || aviso ? `<div class="rodape">${esc(aviso || rodape)}</div>` : ''}
  <div id="barra"></div>
</div>
<script>window.DURACAO = ${T}; window.CENAS = ${JSON.stringify(cenas).replace(/</g, '\\u003c')}; window.FALA = ${JSON.stringify(fala).replace(/</g, '\\u003c')};</script>
<script src="assets/kit.js"></script>
</body></html>
`;
}

// copia o kit e as bibliotecas para a pasta do projeto do HyperFrames
function prepararProjeto(proj, { gsapJs, trilha, html }) {
  fs.mkdirSync(path.join(proj, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(proj, 'assets', 'three.js'), threeNoNavegador());
  if (gsapJs) fs.copyFileSync(gsapJs, path.join(proj, 'assets', 'gsap.js'));
  fs.copyFileSync(path.join(__dirname, 'templates', 'reel3d-kit.js'), path.join(proj, 'assets', 'kit.js'));
  if (trilha) fs.copyFileSync(trilha, path.join(proj, 'assets', 'trilha.mp3'));
  fs.writeFileSync(path.join(proj, 'index.html'), html);
  fs.writeFileSync(path.join(proj, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' }, media: { autoProxy: true } }, null, 2));
}

// ---------------------------------------------------------------- o vídeo (voz, legenda, trilha e render como no reel3)
async function gerarReel3d(pauta, raiz, opcoes) {
  const arte = require('./arte');
  const reel3 = require('./reel3');
  const { narrarRoteiro } = require('./voz');
  const o = opcoes || {};
  require('./reel').prepararFerramentas('efeitos');
  const dir = path.join(raiz, 'pautas', pauta.id + '-reel');
  fs.rmSync(dir, { recursive: true, force: true });
  const proj = path.join(dir, 'hf');
  const k = pauta.conteudo || {};
  const cartao = arte.cartaoNoReel();
  const roteiro = arte.comCtaFixo(k.roteiro || [], { cartao }).filter(b => String(b.fala || '').trim());
  if (!roteiro.length) throw new Error('a pauta não tem roteiro para virar Reel');

  log('reel 3d: narrando ' + roteiro.length + ' bloco(s)');
  const narr = await narrarRoteiro(roteiro.map(b => String(b.fala).trim()), dir, o.cfg || {});
  const vozes = narr.audios;
  let t0 = 0;
  const blocos = roteiro.map((b, i) => { const ini = t0; t0 += vozes[i].segundos + reel3.RESPIRO;
    return { ini, fim: t0, tela: b.tela || '', fala: String(b.fala).trim(), frases: vozes[i].frases, segundos: vozes[i].segundos, final: cartao && i === roteiro.length - 1,
      destaques: Array.isArray(b.destaques) ? b.destaques.map(x => String(x || '').trim()).filter(Boolean) : [], cena3d: b.cena3d }; });
  const total = t0;
  const revisor = require('./revisor');
  const revisao = [];
  try { const r = await revisor.revisarTextos(String(k.gancho || ''), blocos); r.feitas.forEach(f => revisao.push('grafia ' + f)); }
  catch (e) { log('revisor: texto da tela sem revisão (' + e.message + ')'); }

  // cenas: a de cada bloco, conferida de novo aqui (última barreira antes do vídeo)
  const checados = numerosDaPauta(pauta);
  const cenas = blocos.map((b, i) => {
    if (b.final) return { ini: +b.ini.toFixed(3), fim: +b.fim.toFixed(3), final: true, titulo: b.tela, cenario: 'congresso', personagens: [], objeto: null };
    const { cena, avisos } = conferirCena(b.cena3d, checados);
    avisos.forEach(a => revisao.push('cena ' + (i + 1) + ': ' + a));
    return Object.assign(cena, { ini: +b.ini.toFixed(3), fim: +b.fim.toFixed(3), titulo: b.tela, sub: '' });
  });
  // legenda palavra por palavra (horários do faster-whisper; sem ele, estimados pelas frases)
  const semCartao = blocos.filter(b => !b.final);
  const medidas = reel3.medirPalavras(vozes, blocos.map(b => b.fala), dir);
  const palavras = reel3.palavrasNoTempo(semCartao, medidas && medidas.slice(0, semCartao.length));
  const chave = w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const fala = palavras.map(w => { const d = new Set((blocos[w.bloco].destaques || []).join(' ').split(/\s+/).map(chave).filter(Boolean));
    return [w.p, +w.ini.toFixed(3), d.has(chave(w.p)) ? 1 : 0]; });

  // trilha + "whoosh" em cada troca de cena (a trilha da biblioteca, se houver, como no reel3)
  const pedido = path.join(dir, 'pedido-trilha.json');
  fs.writeFileSync(pedido, JSON.stringify({ pasta: dir, segundos: total, semente: Number(String(pauta.id).replace(/\D/g, '').slice(-4)) || 7, cortes: cenas.slice(1).map(c => c.ini), numeros: [] }));
  execFileSync('python3', [path.join(__dirname, '..', 'ferramentas', 'trilha.py'), pedido], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 120000 });
  const daBiblioteca = require('./trilhas').acharTrilha();
  const trilha = daBiblioteca ? daBiblioteca.caminho : path.join(dir, 'trilha.wav');
  fs.mkdirSync(path.join(proj, 'assets'), { recursive: true });
  reel3.mixarAudio(vozes, trilha, path.join(dir, 'efeitos.wav'), total, path.join(proj, 'assets', 'audio.m4a'));

  const html = montarHtml({ cenas, fala, duracao: total, fontesCss: require('./fontes').fontesCss(), audio: 'assets/audio.m4a', gsapSrc: reel3.GSAP, rodape: arte.rodapeDe(pauta) });
  prepararProjeto(proj, { html });
  const saida = path.join(dir, 'reel.mp4');
  reel3.renderizarProjeto(proj, dir, saida, total);
  log('revisor: ' + (revisao.length ? revisao.join(' · ') : 'nada a consertar'));
  log('reel 3d pronto: ' + total.toFixed(1) + ' s, ' + (fs.statSync(saida).size / 1048576).toFixed(1) + ' MB');
  return { arquivo: saida, segundos: total, trechos: cenas.length, estilo: '3d', voz: narr.motor, revisao, fundos: [], fundo_animado: '',
    trilha: daBiblioteca ? daBiblioteca.info : { titulo: 'composta pelo robô', licenca: 'própria' } };
}

// prévia sem publicar: gera o vídeo e manda no Telegram (não mexe na pauta)
async function previa(id) {
  const RAIZ = path.join(__dirname, '..');
  if (!/^J\d{6}-\d+$/.test(String(id || ''))) throw new Error('uso: node robo/reel3d.js J261210-2');
  const pauta = JSON.parse(fs.readFileSync(path.join(RAIZ, 'pautas', id + '.json'), 'utf8'));
  const cfg = (() => { try { return require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {}; } catch (e) { return {}; } })();
  const r = await gerarReel3d(pauta, RAIZ, { cfg });
  const t = process.env.TELEGRAM_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (t && chat && fs.statSync(r.arquivo).size < 49 * 1048576) {
    const form = new FormData();
    form.append('chat_id', chat); form.append('supports_streaming', 'true');
    form.append('caption', ('🧪 ' + id + ' · PRÉVIA do Reel 3D — não publica nada\n🎙️ ' + r.voz + ' · ' + Math.round(r.segundos) + ' s\n' + require('./reel3').resumoRevisao(r)).slice(0, 1000));
    form.append('video', new Blob([fs.readFileSync(r.arquivo)], { type: 'video/mp4' }), 'previa.mp4');
    const j = await (await fetch('https://api.telegram.org/bot' + t + '/sendVideo', { method: 'POST', body: form })).json();
    log('prévia no Telegram: ' + (j.ok ? 'enviada' : j.description));
  }
  console.log(r.arquivo);
}

if (require.main === module) previa(process.argv[2]).catch(e => { console.error(e); process.exit(1); });
module.exports = { CENARIOS, CARGOS, ACOES, LADOS, OBJETOS, CORES_BLOCO, numeros, numerosDaPauta, conferirCena, usar3d, resumoCenas, montarHtml, prepararProjeto, threeNoNavegador, gerarReel3d };
