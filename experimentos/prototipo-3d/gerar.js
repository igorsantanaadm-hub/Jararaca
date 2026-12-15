// Protótipo 3D: monta o projeto HyperFrames (cena.js + Three.js + GSAP locais) e renderiza.
// Uso: node experimentos/prototipo-3d/gerar.js <pasta-de-saída> <three.iife.js> <gsap.min.js>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { fontesCss } = require('../../robo/fontes');

const [saida, threeJs, gsapJs] = process.argv.slice(2);
if (!saida || !threeJs || !gsapJs) { console.error('uso: node gerar.js <saida> <three.iife.js> <gsap.min.js>'); process.exit(1); }
const T = 9.4, L = 1080, A = 1920;
const proj = path.join(saida, 'hf');
fs.rmSync(proj, { recursive: true, force: true });
fs.mkdirSync(path.join(proj, 'assets'), { recursive: true });
fs.copyFileSync(threeJs, path.join(proj, 'assets', 'three.js'));
fs.copyFileSync(gsapJs, path.join(proj, 'assets', 'gsap.js'));
fs.copyFileSync(path.join(__dirname, 'cena.js'), path.join(proj, 'assets', 'cena.js'));
fs.copyFileSync(path.join(__dirname, '..', '..', 'assets', 'trilhas', 'propria-pulso.mp3'), path.join(proj, 'assets', 'trilha.mp3'));

const html = `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=${L}, height=${A}" />
<script src="assets/gsap.js"></script>
<script src="assets/three.js"></script>
<style>
${fontesCss()}
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:${L}px; height:${A}px; overflow:hidden; background:#8FC9F2; }
#root { position:relative; width:${L}px; height:${A}px; overflow:hidden; font-family:'Anton',sans-serif; }
#palco, #palco canvas { position:absolute; left:0; top:0; width:${L}px; height:${A}px; }
#titulo { position:absolute; left:50%; top:150px; transform:translateX(-50%); text-align:center; white-space:nowrap; }
#titulo .t { display:inline-block; background:#0C0C0C; color:#FEC901; font-size:112px; line-height:.98; padding:22px 40px 14px; text-transform:uppercase; box-shadow:10px 10px 0 #FEC901; }
#titulo .s { margin-top:28px; display:inline-block; background:#FEC901; color:#0C0C0C; font-size:50px; padding:10px 26px 4px; letter-spacing:1px; }
#titulo .vm { color:#D7261E; } #titulo .az { color:#5B9BFF; }
#legenda { position:absolute; left:50%; top:1640px; transform:translateX(-50%); font-size:118px; text-transform:lowercase; white-space:nowrap;
  -webkit-text-stroke:14px #0C0C0C; paint-order:stroke fill; text-shadow:0 8px 0 #0C0C0C; }
.marca { position:absolute; right:40px; top:40px; font-size:38px; color:#0C0C0C; background:#FEC901; padding:8px 18px 2px; letter-spacing:2px; }
.aviso { position:absolute; left:40px; bottom:40px; font-family:'Archivo'; font-weight:700; font-size:26px; color:rgba(12,12,12,.55); }
#barra { position:absolute; left:0; top:0; height:12px; width:0; background:#FEC901; }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${T.toFixed(2)}" data-width="${L}" data-height="${A}">
  <audio id="audio" src="assets/trilha.mp3" data-start="0" data-duration="${T.toFixed(2)}" data-track-index="1"></audio>
  <div id="palco"></div>
  <div id="titulo"><div class="t"></div><br><div class="s"></div></div>
  <div id="legenda"></div>
  <div class="marca">@JARARACACORP</div>
  <div class="aviso">protótipo · texto de exemplo</div>
  <div id="barra"></div>
</div>
<script>window.DURACAO = ${T};</script>
<script src="assets/cena.js"></script>
</body></html>
`;
fs.writeFileSync(path.join(proj, 'index.html'), html);
fs.writeFileSync(path.join(proj, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' }, media: { autoProxy: true } }, null, 2));

const bin = process.env.HYPERFRAMES_BIN || path.join(require('os').homedir(), '.cache', 'jararaca-hyperframes', 'node_modules', '.bin', 'hyperframes');
const bruto = path.join(saida, 'bruto.mp4'), final = path.join(saida, 'prototipo-3d.mp4');
const t0 = Date.now();
execFileSync(bin, ['render', '-o', bruto], { cwd: proj, stdio: 'inherit', timeout: 1800000, env: Object.assign({}, process.env, { HYPERFRAMES_SKIP_SKILLS: '1' }) });
const seg = (Date.now() - t0) / 1000;
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', bruto, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-maxrate', '5M', '-bufsize', '10M',
  '-pix_fmt', 'yuv420p', '-af', 'afade=t=in:d=0.3,afade=t=out:st=' + (T - 1.2) + ':d=1.2,volume=0.6', '-c:a', 'aac', '-movflags', '+faststart', final]);
console.log('render: ' + seg.toFixed(1) + ' s para ' + T + ' s de vídeo → ' + final);
