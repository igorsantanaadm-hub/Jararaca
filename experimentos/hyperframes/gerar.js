// Experimento (28/11/2026): amostra do Reel J261124-3 em HyperFrames + GSAP. Fora do robô — nada aqui publica.
// node gerar.js → amostra/index.html; renderizar: workflow "Teste HyperFrames (amostra)".
// Gera amostra/index.html: J261124-3 ("Quanto custa?"), 2 primeiros blocos, mesmo áudio do Reel publicado.
// Tempo de cada palavra: estimado dentro das janelas de fala medidas no áudio (silencedetect).
const fs = require('fs');
const path = require('path');
const DUR = 16.8, CORTE = 7.97;

// janelas de fala medidas: [início, fim, texto]
const trechos = [
  [0.29, 6.98, 'Quanto custa a nova cobrança de três por cento proposta pelo governo em cima da receita das grandes empresas?'],
  [8.37, 12.76, 'Três bilhões de reais em faturamento global viram o alvo da sanha arrecadatória'],
  [13.0, 15.78, 'para financiar programas federais.'],
];
// destaque em amarelo: números e palavras-chave
const AMARELO = /^(três|cento|bilhões|reais|alvo|arrecadatória|governo|grandes|empresas\??)$/i;

// palavra → tempo: proporcional ao tamanho (com um mínimo), dentro da janela
const palavras = [];
for (const [ini, fim, txt] of trechos) {
  const ws = txt.split(/\s+/);
  const peso = ws.map(w => Math.max(3, w.replace(/[^\p{L}\p{N}]/gu, '').length) + 1.5);
  const total = peso.reduce((a, b) => a + b, 0);
  let t = ini;
  ws.forEach((w, i) => { const d = (fim - ini) * peso[i] / total; palavras.push({ w, ini: t, fim: t + d }); t += d; });
}
// blocos de legenda: até 3 palavras / 16 letras, quebra em pontuação
const blocos = [];
let atual = [];
for (const p of palavras) {
  const letras = atual.map(x => x.w).join(' ').length + p.w.length;
  if (atual.length && (atual.length >= 3 || letras > 16)) { blocos.push(atual); atual = []; }
  atual.push(p);
  if (/[?.!,]$/.test(p.w)) { blocos.push(atual); atual = []; }
}
if (atual.length) blocos.push(atual);

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let legendasHtml = '', anim = '';
blocos.forEach((b, i) => {
  const ini = b[0].ini, fim = i + 1 < blocos.length ? Math.min(blocos[i + 1][0].ini, b[b.length - 1].fim + 0.6) : b[b.length - 1].fim + 0.6;
  legendasHtml += `<div class="leg" id="l${i}">` + b.map((p, j) => {
    const am = AMARELO.test(p.w.replace(/[?.!,]/g, '')) ? ' am' : '';
    return `<span class="w${am}" id="l${i}w${j}"><span class="b">${esc(p.w)}</span><span class="y">${esc(p.w)}</span></span>`;
  }).join(' ') + '</div>';
  // o bloco entra com mola, cada palavra acende no instante em que é dita, e sai
  anim += `tl.set('#l${i}', {visibility:'visible'}, ${ini.toFixed(2)});\n`;
  anim += `tl.fromTo('#l${i}', {scale:0.86, y:24, opacity:0}, {scale:1, y:0, opacity:1, duration:0.18, ease:'back.out(2.4)'}, ${ini.toFixed(2)});\n`;
  b.forEach((p, j) => {
    anim += `tl.to('#l${i}w${j} .y', {opacity:1, duration:0.06}, ${p.ini.toFixed(2)});\n`;
    anim += `tl.fromTo('#l${i}w${j}', {scale:1.18}, {scale:1, duration:0.22, ease:'power3.out'}, ${p.ini.toFixed(2)});\n`;
    if (!/ am/.test(legendasHtml.split(`id="l${i}w${j}"`)[0].slice(-40))) {} // (destaque fixo vem da classe .am)
  });
  anim += `tl.to('#l${i}', {opacity:0, y:-18, duration:0.12}, ${(fim - 0.12).toFixed(2)});\n`;
  anim += `tl.set('#l${i}', {visibility:'hidden'}, ${fim.toFixed(2)});\n`;
});

const t = s => palavras.find(p => p.w.toLowerCase().startsWith(s)).ini.toFixed(2);

const html = `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1080, height=1920" />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wght@600;800&display=swap">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
:root { --am:#FEC901; --pr:#0C0C0C; }
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:1080px; height:1920px; overflow:hidden; background:var(--pr); }
#root { position:relative; width:1080px; height:1920px; overflow:hidden; font-family:'Archivo',sans-serif; color:#fff; }
.fundo { position:absolute; inset:-200px; background:
  radial-gradient(circle at 25% 20%, rgba(255,255,255,.06), transparent 45%),
  radial-gradient(circle at 80% 85%, rgba(254,201,1,.08), transparent 45%),
  repeating-linear-gradient(0deg, rgba(255,255,255,.02) 0 1px, transparent 1px 4px), var(--pr); }
.anel { position:absolute; left:540px; top:760px; width:900px; height:900px; margin:-450px 0 0 -450px; border-radius:50%;
  border:3px solid rgba(254,201,1,.22); }
.anel.b { width:640px; height:640px; margin:-320px 0 0 -320px; border-color:rgba(254,201,1,.12); }
.topo { position:absolute; left:80px; right:80px; top:150px; display:flex; justify-content:space-between; align-items:center; }
.tarja { background:var(--am); color:var(--pr); font-family:'Anton'; font-size:44px; letter-spacing:2px; padding:12px 28px 8px; }
.arroba { font-family:'Anton'; font-size:36px; color:var(--am); letter-spacing:2px; }
.fonte { position:absolute; left:80px; right:80px; top:232px; font-size:22px; color:#8a8a8a; }
.barra { position:absolute; left:0; top:0; height:12px; width:1080px; background:var(--am); }
.cena { position:absolute; inset:0; visibility:hidden; }
.numero { position:absolute; left:0; right:0; top:560px; text-align:center; font-family:'Anton'; color:var(--am); line-height:.9; }
#n1 { font-size:520px; }
#n2 { font-size:300px; top:540px; }
#n2 .rs { font-size:180px; color:#fff; }
.sub { position:absolute; left:0; right:0; text-align:center; font-family:'Anton'; font-size:120px; color:#fff; letter-spacing:2px; }
.risco { position:absolute; left:290px; top:1075px; height:22px; width:0; background:var(--am); }
.chip { position:absolute; left:50%; top:1180px; transform:translateX(-50%); }
.mira { position:absolute; left:540px; top:740px; width:760px; height:760px; margin:-380px 0 0 -380px; }
.mira .c { position:absolute; inset:0; border:10px solid var(--am); border-radius:50%; }
.mira .h, .mira .v { position:absolute; background:var(--am); }
.mira .h { left:-60px; right:-60px; top:50%; height:8px; margin-top:-4px; }
.mira .v { top:-60px; bottom:-60px; left:50%; width:8px; margin-left:-4px; }
.leg { position:absolute; left:60px; right:60px; top:1330px; text-align:center; font-family:'Anton'; font-size:104px; line-height:1.05;
  text-transform:uppercase; visibility:hidden; }
.w { position:relative; display:inline-block; margin:0 .14em; }
.w .b { color:rgba(255,255,255,.38); }
.w .y { position:absolute; left:0; top:0; color:#fff; opacity:0; }
.w.am .y { color:var(--am); }
.cortina { position:absolute; left:0; top:0; width:1080px; height:1920px; background:var(--am); visibility:hidden; }
.cortina .logo { position:absolute; left:0; right:0; top:860px; text-align:center; font-family:'Anton'; font-size:120px; color:var(--pr); }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${DUR}" data-width="1080" data-height="1920">
  <audio id="audio" src="assets/voz.m4a" data-start="0" data-duration="${DUR}" data-track-index="1"></audio>
  <div class="fundo" id="fundo"></div>
  <div class="anel" id="anel1"></div><div class="anel b" id="anel2"></div>

  <div class="cena" id="c1">
    <div class="numero" id="n1"><span id="n1v">0</span>%</div>
    <div class="risco" id="risco"></div>
    <div class="sub chip" id="chip1" style="top:1150px;font-size:96px">DA RECEITA</div>
  </div>

  <div class="cena" id="c2">
    <div class="mira" id="mira"><div class="c"></div><div class="h"></div><div class="v"></div></div>
    <div class="numero" id="n2"><span class="rs">R$</span> <span id="n2v">0</span></div>
    <div class="sub" id="bi" style="top:860px;font-size:170px;color:var(--am)">BILHÕES</div>
  </div>

  ${legendasHtml}

  <div class="topo"><span class="tarja" id="tarja">QUANTO CUSTA?</span><span class="arroba">@jararacacorp</span></div>
  <div class="fonte">Fonte: Estadão, Poder360, InfoMoney · 24/11/2026</div>
  <div class="barra" id="barra"></div>
  <div class="cortina" id="cortina"><div class="logo">QUANTO CUSTA?</div></div>
</div>
<script>
const tl = gsap.timeline({ paused: true });
const D = ${DUR};
// nada fica parado: fundo e anéis se mexem o tempo todo
tl.fromTo('#fundo', {x:0, y:0, scale:1}, {x:-120, y:-160, scale:1.12, duration:D, ease:'none'}, 0);
tl.fromTo('#anel1', {scale:.9, rotation:0}, {scale:1.15, rotation:40, duration:D, ease:'none'}, 0);
tl.fromTo('#anel2', {scale:1.2}, {scale:.85, duration:D, ease:'none'}, 0);
tl.fromTo('#barra', {width:0}, {width:1080, duration:D, ease:'none'}, 0);
tl.from('#tarja', {x:-500, duration:.35, ease:'power4.out'}, 0.05);

// CENA 1 — "3%" bate na tela, conta 0→3, sublinhado se desenha quando a voz diz "três por cento"
tl.set('#c1', {visibility:'visible'}, 0);
tl.fromTo('#n1', {scale:2.6, opacity:0, rotation:-8}, {scale:1, opacity:1, rotation:0, duration:.45, ease:'expo.out'}, 0.1);
tl.to('#root', {keyframes:{x:[0,-18,14,-8,4,0]}, duration:.3}, 0.42);
const n1 = {v:0};
tl.to(n1, {v:3, duration:.5, ease:'power2.out', onUpdate:()=>{ document.getElementById('n1v').textContent = Math.round(n1.v); }}, 0.1);
tl.to('#n1', {scale:1.08, duration:6.5, ease:'none'}, 0.6);
tl.to('#risco', {width:500, duration:.35, ease:'power3.out'}, ${t('três')});
tl.fromTo('#chip1', {y:60, opacity:0}, {y:0, opacity:1, duration:.3, ease:'back.out(2)'}, ${t('receita')});

// TRANSIÇÃO — cortina amarela atravessa a tela no corte
tl.set('#cortina', {visibility:'visible', y:1920}, ${(CORTE - 0.32).toFixed(2)});
tl.to('#cortina', {y:0, duration:.28, ease:'power4.in'}, ${(CORTE - 0.32).toFixed(2)});
tl.set('#c1', {visibility:'hidden'}, ${CORTE});
tl.set('#c2', {visibility:'visible'}, ${CORTE});
tl.to('#cortina', {y:-1920, duration:.32, ease:'power4.out'}, ${CORTE});
tl.set('#cortina', {visibility:'hidden'}, ${(CORTE + 0.34).toFixed(2)});

// CENA 2 — "R$ 3 BILHÕES" conta, e a mira trava no número quando a voz diz "alvo"
const n2 = {v:0};
tl.fromTo('#n2', {scale:.4, opacity:0}, {scale:1, opacity:1, duration:.4, ease:'back.out(1.8)'}, ${(CORTE + 0.1).toFixed(2)});
tl.to(n2, {v:3, duration:.8, ease:'power2.out', onUpdate:()=>{ document.getElementById('n2v').textContent = Math.round(n2.v); }}, ${(CORTE + 0.1).toFixed(2)});
tl.fromTo('#bi', {y:120, opacity:0, scale:1.4}, {y:0, opacity:1, scale:1, duration:.35, ease:'expo.out'}, ${t('bilhões')});
tl.fromTo('#mira', {scale:2.4, opacity:0, rotation:-90}, {scale:1, opacity:1, rotation:0, duration:.5, ease:'expo.out'}, ${t('alvo')});
tl.to('#mira', {keyframes:{scale:[1,1.06,1]}, duration:.5, repeat:5}, ${(+t('alvo') + .5).toFixed(2)});
tl.to('#root', {keyframes:{x:[0,-14,10,-6,0]}, duration:.25}, ${(+t('alvo') + .3).toFixed(2)});
tl.to('#n2', {scale:1.06, duration:7, ease:'none'}, ${(CORTE + 0.6).toFixed(2)});

// legendas palavra por palavra
${anim}
window.__timelines = window.__timelines || {};
window.__timelines['main'] = tl;
tl.seek(0);
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'amostra', 'index.html'), html);
console.log(blocos.length + ' blocos de legenda, ' + palavras.length + ' palavras');
