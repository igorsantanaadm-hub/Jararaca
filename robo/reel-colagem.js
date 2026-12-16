// 🐍 Reel "colagem de papel" (v15.0): fundo de papel, recortes de borda rasgada, grifo, manchete redesenhada,
// número gigante, linha do tempo e etiquetas. A IA escolhe, para cada bloco do roteiro, UMA peça do vocabulário
// abaixo (campo 'colagem'); este módulo confere (regras puras, testáveis), decide se a pauta sai em colagem e monta
// o vídeo com o mesmo esqueleto do Reel 3D (voz, legenda medida, trilha e render: reel3d.gerarReelDesenhado).
// O desenho é do kit robo/templates/colagem-kit.js (HTML + GSAP, sem 3D).
// Escolha em config.yml: reel_colagem: auto (a pauta decide) · nunca · sempre. Cor do grifo: colagem_grifo.
// Prévia sem publicar: node robo/reel-colagem.js J261215-51
const fs = require('fs');
const path = require('path');
const R3D = require('./reel3d');

const TIPOS = ['frase', 'manchete', 'numero', 'linha_tempo', 'etiquetas'];
const MARCAS = ['nenhuma', 'risco', 'circulo'];
const GRIFO_PADRAO = '#FEC901';   // amarelo da marca; o limão do protótipo era #E4FF3A
const curto = R3D.curto;

// título da matéria sem o nome do site no fim ("… | Agência Brasil", "… - Folha")
const semSite = t => String(t || '').replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, '').replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, '').trim();
// o trecho grifado tem de estar no texto (sem diferenciar maiúsculas); senão, sem grifo
function grifoNo(texto, grifo) {
  const g = curto(grifo, 60);
  if (!g) return '';
  return String(texto || '').toLowerCase().includes(g.toLowerCase()) ? g : '';
}

// confere a peça que a IA escolheu. Devolve { cena, avisos } e nunca lança: peça estranha vira frase com o texto da tela.
// numerosChecados: textos dos fatos (números > 10 só passam se estiverem lá, como na trava do texto)
// materias: [{ n, dominio, titulo }] da pauta — a manchete só pode ser o título de uma delas, sem mexer
function conferirColagem(bruta, numerosChecados, materias, tela) {
  const ok = new Set((numerosChecados || []).flatMap(R3D.numeros));
  const avisos = [];
  const numOk = txt => { const fora = R3D.numeros(txt).filter(n => parseFloat(n) > 10 && !ok.has(n)); if (fora.length) avisos.push('número fora dos fatos na colagem: ' + fora.join(', ')); return !fora.length; };
  const b = bruta || {};
  const reserva = () => ({ tipo: 'frase', linha: '', grande: curto(tela, 40) || 'JARARACA', grifo: '', sub: '' });
  let cena = null;
  if (b.tipo && !TIPOS.includes(b.tipo)) avisos.push('peça desconhecida: ' + b.tipo);
  if (b.tipo === 'frase') {
    const grande = curto(b.grande, 40), linha = curto(b.linha, 30), sub = curto(b.sub, 30);
    if (grande && [grande, linha, sub].every(numOk)) cena = { tipo: 'frase', linha, grande, grifo: grifoNo(grande, b.grifo), sub };
  } else if (b.tipo === 'manchete') {
    const m = (materias || []).find(x => x && +x.n === +b.fonte);
    if (!m) avisos.push('manchete sem matéria de verdade (fonte ' + b.fonte + '): virou frase');
    else {
      const titulo = curto(semSite(m.titulo), 120);
      const veiculo = curto(require('./diario').nomeVeiculo(m.dominio), 30).toUpperCase();
      if (titulo) cena = { tipo: 'manchete', veiculo, titulo, grifo: grifoNo(titulo, b.grifo), linha: curto(b.linha, 30) };
      if (cena && !numOk(cena.linha)) cena.linha = '';
    }
  } else if (b.tipo === 'numero') {
    const valor = curto(b.valor, 14), sub = curto(b.sub, 30);
    if (valor && numOk(valor) && numOk(sub)) cena = { tipo: 'numero', valor, sub };
  } else if (b.tipo === 'linha_tempo') {
    const itens = (Array.isArray(b.itens) ? b.itens : []).slice(0, 12).map(x => ({ texto: curto(x && x.texto, 8), marca: MARCAS.includes(x && x.marca) ? x.marca : 'nenhuma' })).filter(x => x.texto);
    const sub = curto(b.sub, 30);
    if (itens.length >= 3 && itens.every(x => numOk(x.texto)) && numOk(sub)) cena = { tipo: 'linha_tempo', itens, sub };
    else if (itens.length && itens.length < 3) avisos.push('linha do tempo com menos de 3 itens: virou frase');
  } else if (b.tipo === 'etiquetas') {
    const itens = (Array.isArray(b.itens) ? b.itens : []).slice(0, 4).map(x => curto(typeof x === 'string' ? x : x && x.texto, 28)).filter(Boolean);
    if (itens.length >= 2 && itens.every(numOk)) cena = { tipo: 'etiquetas', itens, linha: curto(b.linha, 30) };
    if (cena && !numOk(cena.linha)) cena.linha = '';
  }
  if (!cena) { if (b.tipo && TIPOS.includes(b.tipo) && !avisos.length) avisos.push('peça ' + b.tipo + ' incompleta: virou frase'); cena = reserva(); }
  return { cena, avisos };
}

// a pauta sai em colagem? (config reel_colagem: auto | nunca | sempre). Só Reel narrado.
// No auto, a IA pede colagem (estilo_visual) e 2/3 dos blocos trazem peça.
function usarColagem(pauta, cfg) {
  const modo = String((cfg || {}).reel_colagem || 'nunca');
  if (modo === 'nunca' || pauta.formato !== 'reel_narrado') return false;
  const k = pauta.conteudo || {}, rot = (k.roteiro || []).filter(b => String(b.fala || '').trim());
  if (!rot.length) return false;
  if (modo === 'sempre') return true;
  const comPeca = rot.filter(b => b.colagem && TIPOS.includes(b.colagem.tipo)).length;
  return k.estilo_visual === 'colagem' && comPeca >= Math.ceil(rot.length * 2 / 3);
}

// textos escritos na tela (para as travas de palavra proibida e o revisor)
function textosDaColagem(c) {
  if (!c) return [];
  return [c.linha, c.grande, c.sub, c.valor, c.grifo].concat((c.itens || []).map(x => typeof x === 'string' ? x : x && x.texto)).filter(Boolean).map(String);
}

// uma linha por bloco para o Telegram (o dono vê o que vai aparecer antes de aprovar)
function resumoColagem(roteiro, numerosChecados, materias) {
  return (roteiro || []).map((b, i) => {
    const { cena: c, avisos } = conferirColagem(b.colagem, numerosChecados, materias, b.tela);
    const d = c.tipo === 'frase' ? '"' + c.grande + '"' + (c.grifo ? ' grifo "' + c.grifo + '"' : '')
      : c.tipo === 'manchete' ? c.veiculo + ': "' + c.titulo + '"' + (c.grifo ? ' grifo "' + c.grifo + '"' : '')
      : c.tipo === 'numero' ? c.valor + (c.sub ? ' · ' + c.sub : '')
      : c.tipo === 'linha_tempo' ? c.itens.map(x => x.texto + (x.marca === 'risco' ? '̶' : x.marca === 'circulo' ? '⭕' : '')).join(' ')
      : c.itens.join(' / ');
    return (i + 1) + ') ' + c.tipo.replace('_', ' ') + ' · ' + d + (avisos.length ? ' ⚠️ ' + avisos.join('; ') : '');
  });
}

// página do HyperFrames: o kit monta as cenas a partir de window.CENAS
function montarHtml({ cenas, fala, duracao, fontesCss, audio, gsapSrc, rodape, grifo }) {
  const L = 1080, A = 1920, T = +duracao, esc = R3D.esc;
  const cor = /^#[0-9a-f]{6}$/i.test(String(grifo || '')) ? grifo : GRIFO_PADRAO;
  return `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=${L}, height=${A}" />
<script src="${esc(gsapSrc || 'assets/gsap.js')}"></script>
<style>
${fontesCss || ''}
:root { --grifo:${cor}; --preto:#0C0C0C; --verm:#D7261E; --papel:#F4F1E8; }
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:${L}px; height:${A}px; overflow:hidden; background:#B9C3C6; }
#root { position:relative; width:${L}px; height:${A}px; overflow:hidden; font-family:'Anton',sans-serif; color:var(--preto); }
#papel { position:absolute; inset:-40px; background:#BCC6C9; }
#papel svg { position:absolute; inset:0; width:100%; height:100%; }
.cena { position:absolute; inset:0; visibility:hidden; }
.recorte { position:absolute; background:var(--preto); color:#fff; padding:18px 30px 10px; text-transform:uppercase; box-shadow:6px 8px 0 rgba(0,0,0,.18); white-space:nowrap; }
.recorte.branco { background:var(--papel); color:var(--preto); }
.fita { position:absolute; width:150px; height:46px; background:rgba(240,235,210,.72); box-shadow:0 2px 4px rgba(0,0,0,.12); }
.grifo { position:relative; display:inline; }
.grifo .marca { position:absolute; left:-10px; right:-10px; top:12%; bottom:6%; background:var(--grifo); transform-origin:0 50%; z-index:0; }
.grifo .tx { position:relative; z-index:1; }
.grande { position:absolute; left:70px; right:70px; top:520px; line-height:.95; text-transform:uppercase; }
.linha1 { left:80px; top:380px; font-size:80px; }
.sub { left:90px; top:1250px; font-size:56px; }
.manchete { position:absolute; left:60px; right:60px; top:600px; background:#FBFAF6; padding:46px 54px 54px; box-shadow:10px 14px 0 rgba(0,0,0,.16); font-family:'DejaVu Serif',Georgia,serif; }
.manchete .veiculo { font-family:'Archivo'; font-weight:700; font-size:30px; letter-spacing:3px; color:#555; border-bottom:3px solid #222; padding-bottom:14px; margin-bottom:26px; }
.manchete h2 { font-size:78px; line-height:1.14; font-weight:700; }
.manchete .linhas div { height:16px; background:#D8D6CF; margin-top:22px; }
.num { position:absolute; left:40px; right:40px; top:640px; text-align:center; line-height:1; white-space:nowrap; }
.oque { left:50%; top:900px; font-size:64px; }
.anos { position:absolute; left:90px; right:90px; top:760px; display:grid; grid-template-columns:repeat(3,1fr); gap:26px 30px; }
.ano { position:relative; background:var(--papel); text-align:center; font-size:72px; padding:14px 0 6px; box-shadow:5px 6px 0 rgba(0,0,0,.15); }
.ano.az { background:var(--preto); color:var(--grifo); }
.ano .risco { position:absolute; left:-8px; right:-8px; top:52%; height:10px; background:var(--verm); transform-origin:0 50%; }
.ano .circulo { position:absolute; left:-26px; right:-26px; top:-22px; bottom:-22px; border:8px solid var(--grifo); border-radius:50%; }
.tlsub { left:50%; top:500px; font-size:64px; }
.etq { font-size:100px; }
.final .grande { top:560px; }
#legenda { position:absolute; left:50%; top:1630px; transform:translateX(-50%); font-size:108px; white-space:nowrap; text-transform:lowercase;
  color:#fff; -webkit-text-stroke:14px var(--preto); paint-order:stroke fill; }
#legenda.dest { color:var(--grifo); }
.marca-j { position:absolute; right:40px; top:40px; font-size:38px; color:var(--preto); background:#FEC901; padding:8px 18px 2px; letter-spacing:2px; }
.rodape { position:absolute; left:40px; right:40px; bottom:36px; font-family:'Archivo'; font-weight:700; font-size:24px; color:rgba(12,12,12,.55); }
#barra { position:absolute; left:0; top:0; height:12px; width:0; background:var(--grifo); }
#flash { position:absolute; inset:0; background:var(--papel); opacity:0; }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${T.toFixed(2)}" data-width="${L}" data-height="${A}">
  ${audio ? `<audio id="audio" src="${esc(audio)}" data-start="0" data-duration="${T.toFixed(2)}" data-track-index="1"></audio>` : ''}
  <div id="papel"><svg xmlns="http://www.w3.org/2000/svg">
    <filter id="f1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .22  0 0 0 0 .24  0 0 0 .22 0"/></filter>
    <filter id="f2"><feTurbulence type="fractalNoise" baseFrequency=".008" numOctaves="4" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .45 -.1"/></filter>
    <rect width="100%" height="100%" filter="url(#f2)"/><rect width="100%" height="100%" filter="url(#f1)"/></svg></div>
  <div id="cenas"></div>
  <div id="flash"></div>
  <div id="legenda"></div>
  <div class="marca-j">@JARARACACORP</div>
  ${rodape ? `<div class="rodape">${esc(rodape)}</div>` : ''}
  <div id="barra"></div>
</div>
<script>window.DURACAO = ${T}; window.CENAS = ${JSON.stringify(cenas).replace(/</g, '\\u003c')}; window.FALA = ${JSON.stringify(fala).replace(/</g, '\\u003c')};</script>
<script src="assets/kit.js"></script>
</body></html>
`;
}

function prepararProjeto(proj, { gsapJs, trilha, html }) {
  fs.mkdirSync(path.join(proj, 'assets'), { recursive: true });
  if (gsapJs) fs.copyFileSync(gsapJs, path.join(proj, 'assets', 'gsap.js'));
  fs.copyFileSync(path.join(__dirname, 'templates', 'colagem-kit.js'), path.join(proj, 'assets', 'kit.js'));
  if (trilha) fs.copyFileSync(trilha, path.join(proj, 'assets', 'trilha.mp3'));
  fs.writeFileSync(path.join(proj, 'index.html'), html);
  fs.writeFileSync(path.join(proj, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' }, media: { autoProxy: true } }, null, 2));
}

const DESENHO_COLAGEM = {
  nome: 'reel colagem', estilo: 'colagem',
  cenas: (blocos, ctx, revisao, pauta) => blocos.map((b, i) => {
    const tempo = { ini: +b.ini.toFixed(3), fim: +b.fim.toFixed(3) };
    if (b.final) return Object.assign({ final: true, tipo: 'frase', linha: '', grande: curto(b.tela, 40), grifo: '', sub: '' }, tempo);
    const { cena, avisos } = conferirColagem(b.colagem, ctx.numeros, pauta.materias || [], b.tela);
    avisos.forEach(a => revisao.push('colagem ' + (i + 1) + ': ' + a));
    return Object.assign(cena, tempo);
  }),
  projeto: (proj, { cenas, fala, total, rodape, cfg }) => prepararProjeto(proj, { html: montarHtml({ cenas, fala, duracao: total,
    fontesCss: require('./fontes').fontesCss(), audio: 'assets/audio.m4a', gsapSrc: require('./reel3').GSAP, rodape, grifo: cfg.colagem_grifo }) }),
};
const gerarReelColagem = (pauta, raiz, opcoes) => R3D.gerarReelDesenhado(pauta, raiz, opcoes, DESENHO_COLAGEM);

// prévia sem publicar: gera o vídeo e manda no Telegram (não mexe na pauta)
async function previa(id) {
  const RAIZ = path.join(__dirname, '..');
  if (!/^J\d{6}-\d+$/.test(String(id || ''))) throw new Error('uso: node robo/reel-colagem.js J261215-51');
  const pauta = JSON.parse(fs.readFileSync(path.join(RAIZ, 'pautas', id + '.json'), 'utf8'));
  const cfg = (() => { try { return require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {}; } catch (e) { return {}; } })();
  const r = await gerarReelColagem(pauta, RAIZ, { cfg });
  console.log(r.arquivo);
}

if (require.main === module) previa(process.argv[2]).catch(e => { console.error(e); process.exit(1); });
module.exports = { TIPOS, MARCAS, GRIFO_PADRAO, semSite, grifoNo, conferirColagem, usarColagem, textosDaColagem, resumoColagem, montarHtml, prepararProjeto, gerarReelColagem };
