// 🐍 Protótipo do Reel "colagem de papel" (11/12/2026): fundo de papel, recortes, grifo, manchete redesenhada,
// número gigante, etiquetas e CTA. HTML + GSAP no HyperFrames, igual ao reel3.js (sem 3D).
// Uso: node experimentos/prototipo-colagem/gerar.js <pasta-de-saída> <gsap.min.js>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { fontesCss } = require('../../robo/fontes');

const [saida, gsapJs] = process.argv.slice(2);
if (!saida || !gsapJs) { console.error('uso: node gerar.js <saida> <gsap.min.js>'); process.exit(1); }
const T = 10.4, L = 1080, A = 1920;
const LIMA = '#E4FF3A', PR = '#0C0C0C', VERM = '#D7261E';

// borda rasgada: polígono com dentes pseudoaleatórios (semente fixa → sai igual em todo render)
function rasgado(semente, dentes = 26, amp = 1.6) {
  let s = semente; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const p = [];
  for (let i = 0; i <= dentes; i++) p.push(`${(100 * i / dentes).toFixed(1)}% ${(r() * amp).toFixed(2)}%`);
  for (let i = 0; i <= dentes / 3; i++) p.push(`${(100 - r() * amp * 0.6).toFixed(2)}% ${(100 * i / (dentes / 3)).toFixed(1)}%`);
  for (let i = dentes; i >= 0; i--) p.push(`${(100 * i / dentes).toFixed(1)}% ${(100 - r() * amp).toFixed(2)}%`);
  for (let i = Math.floor(dentes / 3); i >= 0; i--) p.push(`${(r() * amp * 0.6).toFixed(2)}% ${(100 * i / (dentes / 3)).toFixed(1)}%`);
  return `clip-path:polygon(${p.join(',')});`;
}

// legenda palavra por palavra (na versão de verdade, horários do faster-whisper)
const FALA = [['as', 0.05], ['contas', 0.28], ['do', 0.6], ['governo', 0.75], ['no', 1.2], ['vermelho', 1.38, 1],
  ['de', 2.4], ['novo', 2.55], ['saiu', 2.95], ['no', 3.2], ['jornal', 3.35], ['déficit', 3.85, 1], ['outra', 4.3], ['vez', 4.55],
  ['onze', 4.95, 1], ['de', 5.25], ['doze', 5.4, 1], ['anos', 5.75], ['no', 6.0], ['vermelho', 6.15],
  ['só', 6.9], ['um', 7.1], ['escapou', 7.3], ['dois', 7.75, 1], ['mil', 7.95], ['e', 8.1], ['vinte', 8.2], ['e', 8.4], ['dois', 8.5, 1],
  ['comenta', 9.05], ['conta', 9.45, 1]];
const ANOS = []; for (let a = 2014; a <= 2025; a++) ANOS.push(a);

const html = `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=${L}, height=${A}" />
<script src="assets/gsap.js"></script>
<style>
${fontesCss()}
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:${L}px; height:${A}px; overflow:hidden; background:#B9C3C6; }
#root { position:relative; width:${L}px; height:${A}px; overflow:hidden; font-family:'Anton',sans-serif; color:${PR}; }
/* papel: cor + manchas + fibras (filtro SVG, sem imagem baixada) */
#papel { position:absolute; inset:-40px; background:#BCC6C9; }
#papel svg { position:absolute; inset:0; width:100%; height:100%; }
.cena { position:absolute; inset:0; visibility:hidden; }
.recorte { position:absolute; background:${PR}; color:#fff; padding:18px 30px 10px; text-transform:uppercase; box-shadow:6px 8px 0 rgba(0,0,0,.18); }
.recorte.branco { background:#F4F1E8; color:${PR}; }
.fita { position:absolute; width:150px; height:46px; background:rgba(240,235,210,.72); box-shadow:0 2px 4px rgba(0,0,0,.12); }
.grifo { position:relative; display:inline-block; }
.grifo .marca { position:absolute; left:-10px; right:-10px; top:12%; bottom:6%; background:${LIMA}; transform-origin:0 50%; transform:scaleX(0); z-index:0; }
.grifo .tx { position:relative; z-index:1; }
.risco { position:absolute; left:-8px; right:-8px; top:52%; height:10px; background:${VERM}; transform-origin:0 50%; }
/* cena 1 */
#c1 .linha1 { position:absolute; left:80px; top:330px; font-size:92px; }
#c1 .grande { position:absolute; left:70px; right:70px; top:560px; font-size:200px; line-height:.92; text-transform:uppercase; }
#c1 .sub { position:absolute; left:90px; top:1250px; font-size:56px; }
/* cena 2: manchete redesenhada */
#manchete { position:absolute; left:70px; right:70px; top:470px; background:#FBFAF6; padding:46px 54px 54px; box-shadow:10px 14px 0 rgba(0,0,0,.16); font-family:'DejaVu Serif',Georgia,serif; }
#manchete .veiculo { font-family:'Archivo'; font-weight:700; font-size:30px; letter-spacing:3px; color:#555; border-bottom:3px solid #222; padding-bottom:14px; margin-bottom:26px; }
#manchete h2 { font-size:76px; line-height:1.12; font-weight:700; }
#manchete .linhas div { height:16px; background:#D8D6CF; margin-top:22px; }
#manchete .rodape { font-family:'Archivo'; font-size:24px; color:#777; margin-top:28px; }
/* cena 3: número gigante + etiquetas de ano */
#c3 .num { position:absolute; left:0; right:0; top:300px; text-align:center; font-size:330px; line-height:1; }
#c3 .oque { position:absolute; left:0; right:0; top:690px; text-align:center; }
#c3 .anos { position:absolute; left:90px; right:90px; top:930px; display:grid; grid-template-columns:repeat(3,1fr); gap:26px 30px; }
#c3 .ano { position:relative; background:#F4F1E8; text-align:center; font-size:76px; padding:14px 0 6px; box-shadow:5px 6px 0 rgba(0,0,0,.15); }
#c3 .ano.az { background:${PR}; color:${LIMA}; }
#c3 .circulo { position:absolute; left:-26px; right:-26px; top:-22px; bottom:-22px; border:8px solid ${LIMA}; border-radius:50%; transform:scale(0); }
/* cena 4: CTA */
#c4 .pergunta { position:absolute; left:80px; right:80px; top:480px; font-size:160px; line-height:.95; text-transform:uppercase; }
#c4 .cta { position:absolute; left:90px; top:1080px; font-size:80px; }
#c4 .manda { position:absolute; left:150px; top:1270px; font-size:56px; }
/* fixos */
#legenda { position:absolute; left:50%; top:1630px; transform:translateX(-50%); font-size:108px; white-space:nowrap; text-transform:lowercase;
  color:#fff; -webkit-text-stroke:14px ${PR}; paint-order:stroke fill; }
#legenda.dest { color:${LIMA}; }
.marca-j { position:absolute; right:40px; top:40px; font-size:38px; color:${PR}; background:#FEC901; padding:8px 18px 2px; letter-spacing:2px; }
.aviso { position:absolute; left:40px; bottom:40px; font-family:'Archivo'; font-weight:700; font-size:26px; color:rgba(12,12,12,.5); }
#barra { position:absolute; left:0; top:0; height:12px; width:0; background:${LIMA}; }
#flash { position:absolute; inset:0; background:#F4F1E8; opacity:0; }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${T.toFixed(2)}" data-width="${L}" data-height="${A}">
  <audio id="audio" src="assets/trilha.mp3" data-start="0" data-duration="${T.toFixed(2)}" data-track-index="1"></audio>
  <div id="papel"><svg xmlns="http://www.w3.org/2000/svg">
    <filter id="f1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .22  0 0 0 0 .24  0 0 0 .22 0"/></filter>
    <filter id="f2"><feTurbulence type="fractalNoise" baseFrequency=".008" numOctaves="4" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .45 -.1"/></filter>
    <rect width="100%" height="100%" filter="url(#f2)"/><rect width="100%" height="100%" filter="url(#f1)"/></svg></div>

  <div id="c1" class="cena">
    <div class="recorte linha1" style="${rasgado(11)} transform:rotate(-2deg)">AS CONTAS DO GOVERNO</div>
    <div class="grande"><span class="grifo"><span class="marca"></span><span class="tx">FECHARAM</span></span><br><span class="grifo g2"><span class="marca"></span><span class="tx">NO VERMELHO?</span></span></div>
    <div class="recorte branco sub" style="${rasgado(5)} transform:rotate(1.5deg)">DE NOVO.</div>
    <div class="fita" style="left:60px; top:300px; transform:rotate(-24deg)"></div>
  </div>

  <div id="c2" class="cena">
    <div id="manchete" style="${rasgado(23, 30, 1.2)} transform:rotate(-1.6deg)">
      <div class="veiculo">JORNAL DE EXEMPLO · ECONOMIA</div>
      <h2>Contas do governo fecham o ano com <span class="grifo"><span class="marca"></span><span class="tx">déficit pela 11ª vez em 12 anos</span></span></h2>
      <div class="linhas"><div style="width:96%"></div><div style="width:88%"></div><div style="width:92%"></div><div style="width:60%"></div></div>
      <div class="rodape">Manchete redesenhada · exemplo</div>
    </div>
    <div class="fita" style="left:470px; top:330px; transform:rotate(4deg)"></div>
  </div>

  <div id="c3" class="cena">
    <div class="num"><span class="grifo"><span class="marca"></span><span class="tx">11 DE 12</span></span></div>
    <div class="recorte oque" style="${rasgado(31)} left:220px; right:220px; font-size:60px;">ANOS NO VERMELHO</div>
    <div class="anos">${ANOS.map(a => `<div class="ano${a === 2022 ? ' az' : ''}">${a}${a === 2022 ? '<div class="circulo"></div>' : '<div class="risco"></div>'}</div>`).join('')}</div>
  </div>

  <div id="c4" class="cena">
    <div class="pergunta">Cortar o salário <span class="grifo"><span class="marca"></span><span class="tx">resolve?</span></span></div>
    <div class="recorte cta" style="${rasgado(41)} transform:rotate(-2deg)">COMENTA "CONTA"</div>
    <div class="recorte branco manda" style="${rasgado(43)} transform:rotate(1.5deg)">E MANDA PRA QUEM PAGA IMPOSTO</div>
  </div>

  <div id="flash"></div>
  <div id="legenda"></div>
  <div class="marca-j">@JARARACACORP</div>
  <div class="aviso">protótipo · texto de exemplo</div>
  <div id="barra"></div>
</div>
<script>
const T = ${T};
const tl = gsap.timeline({ paused: true });
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
// troca de cena com "papel batendo": clarão curto + a cena nova entra com tranco
const cenas = [['#c1', 0], ['#c2', 2.3], ['#c3', 4.75], ['#c4', 8.85]];
cenas.forEach(([id, ini], i) => {
  tl.set(id, { visibility: 'visible' }, ini);
  if (i) { tl.set(cenas[i - 1][0], { visibility: 'hidden' }, ini);
    tl.fromTo('#flash', { opacity: .55 }, { opacity: 0, duration: .18, ease: 'power2.out', immediateRender: false }, ini); }
  tl.fromTo(id, { scale: 1.06, rotation: i % 2 ? 1.2 : -1.2 }, { scale: 1, rotation: 0, duration: .35, ease: 'back.out(2.2)' }, ini);
});
// deriva lenta do papel: nada fica parado
tl.fromTo('#papel', { x: 0, y: 0, scale: 1.02 }, { x: -18, y: -30, scale: 1.06, duration: T, ease: 'none' }, 0);

// cena 1
tl.from('#c1 .linha1', { y: -80, opacity: 0, duration: .25, ease: 'back.out(2)' }, 0.02);
tl.from('#c1 .grande .tx', { y: 60, opacity: 0, duration: .22, stagger: .45, ease: 'power3.out' }, 0.5);
tl.to('#c1 .grande .marca', { scaleX: 1, duration: .3, stagger: .55, ease: 'power2.inOut' }, 0.85);
tl.from('#c1 .sub', { scale: 2.2, opacity: 0, duration: .22, ease: 'power4.in' }, 1.85);
tl.from('#c1 .fita', { opacity: 0, duration: .1 }, 0.1);
// cena 2
tl.from('#manchete', { y: 900, rotation: 8, duration: .45, ease: 'power3.out' }, 2.3);
tl.to('#manchete .marca', { scaleX: 1, duration: .6, ease: 'power1.inOut' }, 3.3);
tl.fromTo('#manchete', { scale: 1 }, { scale: 1.12, transformOrigin: '50% 60%', duration: 2.2, ease: 'power1.inOut' }, 2.8);
// cena 3
tl.from('#c3 .num .tx', { scale: 3, opacity: 0, duration: .28, ease: 'power4.in' }, 4.85);
tl.to('#c3 .num .marca', { scaleX: 1, duration: .35, ease: 'power2.out' }, 5.2);
tl.from('#c3 .oque', { x: -700, duration: .3, ease: 'back.out(1.6)' }, 5.5);
tl.from('#c3 .ano', { y: 40, opacity: 0, duration: .18, stagger: .05, ease: 'back.out(2)' }, 5.75);
gsap.set('#c3 .risco', { scaleX: 0, rotation: -3 });
tl.to('#c3 .risco', { scaleX: 1, duration: .12, stagger: .06 }, 6.35);
tl.to('#c3 .circulo', { scale: 1, duration: .35, ease: 'back.out(3)' }, 7.6);
tl.fromTo('#c3 .ano.az', { scale: 1 }, { scale: 1.18, duration: .3, yoyo: true, repeat: 1, ease: 'power2.out' }, 7.6);
// cena 4
tl.from('#c4 .pergunta', { y: 80, opacity: 0, duration: .25, ease: 'power3.out' }, 8.9);
tl.to('#c4 .marca', { scaleX: 1, duration: .3 }, 9.15);
tl.from('#c4 .cta', { scale: 2, opacity: 0, duration: .2, ease: 'power4.in' }, 9.4);
tl.from('#c4 .manda', { x: 700, duration: .3, ease: 'back.out(1.5)' }, 9.7);
// legenda palavra por palavra
const FALA = ${JSON.stringify(FALA)};
const leg = $('#legenda');
FALA.forEach(([p, ini, dest]) => {
  tl.call(() => { leg.textContent = p; leg.className = dest ? 'dest' : ''; }, null, ini);
  tl.fromTo(leg, { scale: .75 }, { scale: 1, duration: .14, ease: 'back.out(3)', immediateRender: false }, ini);
});
tl.fromTo('#barra', { width: 0 }, { width: '${L}px', duration: T, ease: 'none' }, 0);
window.__timelines = window.__timelines || {};
window.__timelines['main'] = tl;
tl.seek(0);
</script>
</body></html>
`;

const proj = path.join(saida, 'hf');
fs.rmSync(proj, { recursive: true, force: true });
fs.mkdirSync(path.join(proj, 'assets'), { recursive: true });
fs.copyFileSync(gsapJs, path.join(proj, 'assets', 'gsap.js'));
fs.copyFileSync(path.join(__dirname, '..', '..', 'assets', 'trilhas', 'propria-tensao.mp3'), path.join(proj, 'assets', 'trilha.mp3'));
fs.writeFileSync(path.join(proj, 'index.html'), html);
fs.writeFileSync(path.join(proj, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' }, media: { autoProxy: true } }, null, 2));

const bin = process.env.HYPERFRAMES_BIN || path.join(require('os').homedir(), '.cache', 'jararaca-hyperframes', 'node_modules', '.bin', 'hyperframes');
const bruto = path.join(saida, 'bruto.mp4'), final = path.join(saida, 'prototipo-colagem.mp4');
const t0 = Date.now();
execFileSync(bin, ['render', '-o', bruto], { cwd: proj, stdio: 'inherit', timeout: 1800000, env: Object.assign({}, process.env, { HYPERFRAMES_SKIP_SKILLS: '1' }) });
const seg = (Date.now() - t0) / 1000;
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', bruto, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-maxrate', '5M', '-bufsize', '10M',
  '-pix_fmt', 'yuv420p', '-af', 'afade=t=in:d=0.3,afade=t=out:st=' + (T - 1.2) + ':d=1.2,volume=0.6', '-c:a', 'aac', '-movflags', '+faststart', final]);
console.log('render: ' + seg.toFixed(1) + ' s para ' + T + ' s de vídeo → ' + final);
