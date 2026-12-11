// 🐍 Protótipo do Reel "bonecos de palito" (11/12/2026): esqueleto articulado em SVG, poses por quadros-chave,
// corte seco a cada frase, impacto com tremor de câmera, placas e objetos desenhados. HTML + GSAP no HyperFrames.
// Mesmo tema do protótipo 3D (pauta J261210-2) para comparar. Sem voz; legenda em horários de exemplo.
// Uso: node experimentos/prototipo-palito/gerar.js <pasta-de-saída> <gsap.min.js>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { fontesCss } = require('../../robo/fontes');

const [saida, gsapJs] = process.argv.slice(2);
if (!saida || !gsapJs) { console.error('uso: node gerar.js <saida> <gsap.min.js>'); process.exit(1); }
const T = 11, L = 1080, A = 1920;

// cenas (uma por frase). Pernas: ângulo positivo = para fora, nos dois lados (com sinais trocados elas se sobrepunham e o boneco parecia ter uma perna só)
// cenas (uma por frase): título, bonecos com quadros-chave de pose e objetos. Pose: x, y (quadril), lean (inclinação),
// la1/la2 e ra1/ra2 (braço e antebraço, graus; 0 = para baixo), ll1/ll2 e rl1/rl2 (pernas), cara: neutra|susto|feliz|bravo
const CENAS = [
  { ini: 0, fim: 2.7, titulo: 'A CONTA É SUA',
    bonecos: [{ id: 'cid', cargo: 'VOCÊ', keys: [
      { t: 0, p: { x: -150, y: 1240, la1: 20, ra1: 20, ll1: 25, rl1: -25, cara: 'neutra' } },
      { t: 1.0, p: { x: 380, ll1: -25, rl1: 25 } }, { t: 0.5, p: { ll1: 25, rl1: -25 } },   // passos (a ordem de t é acertada no código)
      { t: 1.3, p: { x: 380, ll1: 8, rl1: 8, la1: 20, ra1: 20 } },
      { t: 1.55, p: { y: 1150, la1: 160, la2: 10, ra1: 160, ra2: -10, ll1: 30, ll2: -40, rl1: 30, rl2: -40, cara: 'susto', lean: -10 } },
      { t: 1.85, p: { y: 1240, ll1: 12, ll2: 0, rl1: 12, rl2: 0, lean: -6 } }] }],
    objetos: [{ tipo: 'placa', texto: '5%', x: 700, y: 820, cai: 1.2 }] },
  { ini: 2.7, fim: 5.4, titulo: 'R$ 100 MILHÕES',
    bonecos: [{ id: 'dep', cargo: 'DEPUTADO', gravata: true, keys: [
      { t: 0, p: { x: 260, y: 1240, la1: 15, ra1: 15, cara: 'neutra' } },
      { t: 0.5, p: { ra1: 100, ra2: -10, lean: 6, cara: 'feliz' } },
      { t: 1.6, p: { ra1: 110, ra2: 0 } }, { t: 2.2, p: { ra1: 95 } }] }],
    objetos: [{ tipo: 'tribuna', x: 260, y: 1240 }, { tipo: 'pilha', texto: 'R$ 100 MILHÕES', x: 720, y: 1330, ini: 0.4 }] },
  { ini: 5.4, fim: 8.2, titulo: 'VOCÊ PAGA',
    bonecos: [
      { id: 'exe', cargo: 'BIG TECH', gravata: true, keys: [
        { t: 0, p: { x: 270, y: 1240, la1: 15, ra1: 60, ra2: 40, cara: 'feliz' } },
        { t: 0.7, p: { ra1: 150, ra2: -30, lean: 10 } }, { t: 1.0, p: { ra1: 30, ra2: 0, lean: 0 } }] },
      { id: 'cid', cargo: 'VOCÊ', keys: [
        { t: 0, p: { x: 800, y: 1240, la1: 20, ra1: 20, cara: 'neutra' } },
        { t: 1.4, p: { la1: 150, la2: 30, ra1: 150, ra2: -30, cara: 'susto' } },
        { t: 1.75, p: { y: 1330, lean: -70, la1: 120, ra1: 170, ll1: 80, ll2: -60, rl1: 50, rl2: -30, cara: 'susto' } }] }],
    objetos: [{ tipo: 'saco', de: [340, 1080], para: [800, 1180], ini: 0.8, dur: 0.6, texto: '5%' }] },
  { ini: 8.2, fim: T + 1, titulo: 'QUEM PAGA? VOCÊ',
    bonecos: [
      { id: 'dep', cargo: 'DEPUTADO', gravata: true, keys: [
        { t: 0, p: { x: 260, y: 1240, la1: 15, ra1: 15, cara: 'feliz' } },
        { t: 0.4, p: { la1: 160, la2: -20, ra1: 160, ra2: 20, y: 1200 } }, { t: 0.65, p: { y: 1240 } }, { t: 0.9, p: { y: 1200 } }, { t: 1.15, p: { y: 1240 } }, { t: 1.4, p: { y: 1200 } }, { t: 1.65, p: { y: 1240 } }] },
      { id: 'cid', cargo: 'VOCÊ', keys: [
        { t: 0, p: { x: 800, y: 1240, la1: 20, ra1: 20, cara: 'bravo' } },
        { t: 0.5, p: { la1: 70, la2: 110, ra1: 70, ra2: -110 } }] }],
    objetos: [{ tipo: 'documento', titulo: 'FATURA', carimbo: 'SEU BOLSO', x: 760, y: 860, ini: 0.6 }] },
];
const FALA = [['a', 0.05], ['fatura', 0.2, 1], ['é', 0.65], ['sua.', 0.8, 1], ['cinco', 1.3], ['por', 1.6], ['cento', 1.75, 1], ['nas', 2.15], ['big', 2.3], ['techs.', 2.45],
  ['quem', 2.8], ['fatura', 3.05], ['cem', 3.5, 1], ['milhões', 3.75, 1], ['no', 4.3], ['país.', 4.45],
  ['mas', 5.5], ['quem', 5.75], ['usa', 5.95], ['o', 6.2], ['serviço', 6.3], ['é', 6.85], ['que', 7.0], ['paga.', 7.15, 1],
  ['sai', 8.3], ['direto', 8.55], ['do', 8.95], ['seu', 9.1, 1], ['bolso.', 9.3, 1]];

const html = `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=${L}, height=${A}" />
<script src="assets/gsap.js"></script>
<style>
${fontesCss()}
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:${L}px; height:${A}px; overflow:hidden; background:#F3EEE2; }
#root { position:relative; width:${L}px; height:${A}px; overflow:hidden; font-family:'Anton',sans-serif; color:#0C0C0C; }
svg#palco { position:absolute; left:0; top:0; width:${L}px; height:${A}px; }
#titulo { position:absolute; left:50%; top:170px; transform:translateX(-50%); background:#0C0C0C; color:#FEC901; font-size:110px; line-height:1; padding:22px 40px 12px; white-space:nowrap; box-shadow:10px 10px 0 #FEC901; }
#legenda { position:absolute; left:50%; top:1600px; transform:translateX(-50%); font-size:112px; white-space:nowrap; text-transform:lowercase; color:#0C0C0C; }
#legenda.dest { color:#0C0C0C; background:#FEC901; padding:0 18px; }
.marca { position:absolute; right:40px; top:40px; font-size:38px; color:#0C0C0C; background:#FEC901; padding:8px 18px 2px; letter-spacing:2px; }
.aviso { position:absolute; left:40px; bottom:40px; font-family:'Archivo'; font-weight:700; font-size:26px; color:rgba(12,12,12,.5); }
#flash { position:absolute; inset:0; background:#fff; opacity:0; }
#barra { position:absolute; left:0; top:0; height:12px; width:0; background:#FEC901; }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${T.toFixed(2)}" data-width="${L}" data-height="${A}">
  <audio id="audio" src="assets/trilha.mp3" data-start="0" data-duration="${T.toFixed(2)}" data-track-index="1"></audio>
  <svg id="palco" viewBox="0 0 ${L} ${A}" xmlns="http://www.w3.org/2000/svg">
    <defs><filter id="papel"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .27  0 0 0 0 .2  0 0 0 .16 0"/></filter></defs>
    <rect width="100%" height="100%" fill="#F3EEE2"/><rect width="100%" height="100%" filter="url(#papel)"/>
    <g id="cam"><path id="chao" d="" stroke="#0C0C0C" stroke-width="8" fill="none" stroke-linecap="round"/><g id="cena"></g></g>
  </svg>
  <div id="titulo"></div>
  <div id="flash"></div>
  <div id="legenda"></div>
  <div class="marca">@JARARACACORP</div>
  <div class="aviso">protótipo palito · J261210-2 · sem voz</div>
  <div id="barra"></div>
</div>
<script>
const T = ${T}, CENAS = ${JSON.stringify(CENAS)}, FALA = ${JSON.stringify(FALA)};
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, pai) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (pai) pai.appendChild(e); return e; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), fase = (t, i, d) => clamp((t - i) / d, 0, 1);
const suave = x => x * x * (3 - 2 * x);
const outBounce = x => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + .75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + .9375; return n * (x -= 2.625 / d) * x + .984375; };
const rad = g => g * Math.PI / 180;
// chão desenhado à mão (ondulação fixa)
let d = 'M -20 1340'; for (let x = 0; x <= 1100; x += 60) d += ' L ' + x + ' ' + (1340 + Math.sin(x * .05) * 4); document.getElementById('chao').setAttribute('d', d);

// pose no instante t: quadros-chave cumulativos (cada chave muda só o que traz), interpolados com suavidade
const BASE = { x: 540, y: 1240, lean: 0, head: 0, la1: 15, la2: 0, ra1: 15, ra2: 0, ll1: 12, ll2: 0, rl1: 12, rl2: 0 };
function poseEm(keys, t) {
  const ks = keys.slice().sort((a, b) => a.t - b.t);
  let atual = Object.assign({}, BASE, { cara: 'neutra' }), anterior = atual, tA = 0;
  for (const k of ks) {
    const prox = Object.assign({}, atual, k.p);
    if (t < k.t) { const e = suave(fase(t, tA, k.t - tA)); const o = {}; for (const c in prox) o[c] = typeof prox[c] === 'number' ? atual[c] + (prox[c] - atual[c]) * e : (e > .5 ? prox[c] : atual[c]); return o; }
    anterior = atual; atual = prox; tA = k.t;
  }
  return atual;
}
// esqueleto: ângulo 0 = para baixo; braço/perna esquerdos abrem para a esquerda
const vet = (a, lado) => [lado * Math.sin(rad(a)), Math.cos(rad(a))];
function desenharBoneco(g, b, p) {
  g.innerHTML = '';
  const tr = 'stroke="#0C0C0C" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"';
  const lean = rad(p.lean), sx = Math.sin(lean), cy = Math.cos(lean);
  const quadril = [p.x, p.y], pescoco = [p.x + sx * 120, p.y - cy * 120], ombro = [p.x + sx * 105, p.y - cy * 105];
  const linha = (a, b2) => 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + ' L' + b2[0].toFixed(1) + ' ' + b2[1].toFixed(1);
  const membro = (ini, a1, a2, lado, l1, l2) => { const v1 = vet(a1 - p.lean * lado, lado), m = [ini[0] + v1[0] * l1, ini[1] + v1[1] * l1]; const v2 = vet(a1 + a2 - p.lean * lado, lado); return [m, [m[0] + v2[0] * l2, m[1] + v2[1] * l2]]; };
  const [ce, me] = membro(ombro, p.la1, p.la2, -1, 62, 58), [cd, md] = membro(ombro, p.ra1, p.ra2, 1, 62, 58);
  const [je, pe] = membro(quadril, p.ll1, p.ll2, -1, 72, 70), [jd, pd] = membro(quadril, p.rl1, p.rl2, 1, 72, 70);
  let s = '<path ' + tr + ' d="' + [linha(quadril, pescoco), linha(ombro, ce), linha(ce, me), linha(ombro, cd), linha(cd, md), linha(quadril, je), linha(je, pe), linha(quadril, jd), linha(jd, pd)].join(' ') + '"/>';
  if (b.gravata) s += '<path d="M' + (pescoco[0] - sx * 8) + ' ' + (pescoco[1] + 6) + ' l -9 26 l 9 22 l 9 -22 z" fill="#FEC901" stroke="#0C0C0C" stroke-width="4"/>';
  const cab = [pescoco[0] + sx * 42, pescoco[1] - cy * 42];
  s += '<circle cx="' + cab[0] + '" cy="' + cab[1] + '" r="40" fill="#F3EEE2" stroke="#0C0C0C" stroke-width="12"/>';
  const olho = (dx, r) => '<circle cx="' + (cab[0] + dx) + '" cy="' + (cab[1] - 6) + '" r="' + r + '" fill="#0C0C0C"/>';
  s += p.cara === 'susto' ? olho(-13, 8) + olho(13, 8) + '<ellipse cx="' + cab[0] + '" cy="' + (cab[1] + 16) + '" rx="9" ry="12" fill="#0C0C0C"/>'
    : p.cara === 'feliz' ? olho(-13, 5) + olho(13, 5) + '<path d="M' + (cab[0] - 16) + ' ' + (cab[1] + 10) + ' q 16 18 32 0" stroke="#0C0C0C" stroke-width="6" fill="none" stroke-linecap="round"/>'
    : p.cara === 'bravo' ? olho(-13, 5) + olho(13, 5) + '<path d="M' + (cab[0] - 24) + ' ' + (cab[1] - 22) + ' l 16 8 M' + (cab[0] + 24) + ' ' + (cab[1] - 22) + ' l -16 8 M' + (cab[0] - 14) + ' ' + (cab[1] + 18) + ' l 28 0" stroke="#0C0C0C" stroke-width="6" stroke-linecap="round"/>'
    : olho(-13, 5) + olho(13, 5) + '<path d="M' + (cab[0] - 12) + ' ' + (cab[1] + 15) + ' l 24 0" stroke="#0C0C0C" stroke-width="6" stroke-linecap="round"/>';
  // etiqueta do cargo (o boneco é o cargo, nunca uma pessoa)
  const w = b.cargo.length * 26 + 40;
  s += '<g transform="translate(' + (cab[0] - w / 2) + ',' + (cab[1] - 120) + ') rotate(-3)"><rect width="' + w + '" height="56" fill="#0C0C0C"/><text x="' + w / 2 + '" y="44" text-anchor="middle" font-family="Anton" font-size="42" fill="#FEC901">' + b.cargo + '</text></g>';
  g.innerHTML = s;
}
// objetos desenhados
function desenharObjeto(g, o, lt) {
  g.innerHTML = '';
  if (o.tipo === 'placa') { const k = outBounce(fase(lt, o.cai, .5)), y = o.y - (1 - k) * 1100;
    g.innerHTML = '<rect x="' + (o.x - 12) + '" y="' + (y + 180) + '" width="24" height="' + (1340 - o.y - 180) + '" fill="#0C0C0C"/><rect x="' + (o.x - 200) + '" y="' + y + '" width="400" height="210" fill="#0C0C0C"/><rect x="' + (o.x - 186) + '" y="' + (y + 14) + '" width="372" height="182" fill="#FEC901"/><text x="' + o.x + '" y="' + (y + 170) + '" text-anchor="middle" font-family="Anton" font-size="170">' + o.texto + '</text>'
      + (lt > o.cai + .45 && lt < o.cai + .9 ? estrela(o.x, 1335, fase(lt, o.cai + .45, .45)) : ''); }
  if (o.tipo === 'tribuna') g.innerHTML = '<path d="M' + (o.x - 110) + ' ' + (o.y - 40) + ' h 220 l -20 140 h -180 z" fill="#F3EEE2" stroke="#0C0C0C" stroke-width="10"/><path d="M' + (o.x - 130) + ' ' + (o.y - 50) + ' h 260" stroke="#0C0C0C" stroke-width="12"/>';
  if (o.tipo === 'pilha') { let s = ''; const n = Math.floor(clamp((lt - o.ini) / .07, 0, 14));
    for (let i = 0; i < n; i++) s += '<rect x="' + (o.x - 150 + Math.sin(i * 2.1) * 8) + '" y="' + (o.y - 30 - i * 32) + '" width="300" height="28" rx="4" fill="#6FBF73" stroke="#0C0C0C" stroke-width="6"/><circle cx="' + (o.x + Math.sin(i * 2.1) * 8) + '" cy="' + (o.y - 16 - i * 32) + '" r="8" fill="none" stroke="#0C0C0C" stroke-width="4"/>';
    const k = fase(lt, o.ini + 1.1, .3);
    if (k > 0) s += '<g transform="translate(' + o.x + ',' + (o.y - 520) + ') scale(' + (.4 + .6 * outBounce(k)) + ') rotate(-3)"><rect x="-230" y="-60" width="460" height="100" fill="#0C0C0C"/><text x="0" y="22" text-anchor="middle" font-family="Anton" font-size="72" fill="#FEC901">' + o.texto + '</text></g>';
    g.innerHTML = s; }
  if (o.tipo === 'saco') { const k = fase(lt, o.ini, o.dur); if (k <= 0) return;
    const x = o.de[0] + (o.para[0] - o.de[0]) * k, y = o.de[1] + (o.para[1] - o.de[1]) * k - Math.sin(k * Math.PI) * 320;
    let s = ''; for (let i = 1; i <= 4; i++) { const kk = Math.max(0, k - i * .05); if (kk <= 0 || k >= 1) continue; // rastro (smear)
      const xx = o.de[0] + (o.para[0] - o.de[0]) * kk, yy = o.de[1] + (o.para[1] - o.de[1]) * kk - Math.sin(kk * Math.PI) * 320; s += '<circle cx="' + xx + '" cy="' + yy + '" r="' + (48 - i * 6) + '" fill="#0C0C0C" opacity="' + (.18 - i * .03) + '"/>'; }
    s += '<g transform="translate(' + x + ',' + y + ') rotate(' + (k * 540) + ')"><path d="M -50 -10 q -10 70 50 70 q 60 0 50 -70 q -10 -40 -50 -40 q -40 0 -50 40 z" fill="#D9B26A" stroke="#0C0C0C" stroke-width="8"/><text x="0" y="40" text-anchor="middle" font-family="Anton" font-size="44">' + o.texto + '</text></g>';
    if (k >= 1 && lt < o.ini + o.dur + .45) s += estrela(o.para[0], o.para[1] - 40, fase(lt, o.ini + o.dur, .45));
    g.innerHTML = s; }
  if (o.tipo === 'documento') { const k = suave(fase(lt, o.ini, .7)), y = o.y - (1 - k) * 900;
    let s = '<g transform="translate(' + o.x + ',' + y + ') rotate(' + ((1 - k) * 60 - 4) + ')"><rect x="-170" y="-220" width="340" height="440" fill="#FFFFFF" stroke="#0C0C0C" stroke-width="8"/><text x="0" y="-150" text-anchor="middle" font-family="Anton" font-size="64">' + o.titulo + '</text>';
    for (let i = 0; i < 6; i++) s += '<path d="M -130 ' + (-90 + i * 44) + ' h ' + (260 - (i * 37) % 90) + '" stroke="#BBB" stroke-width="10" stroke-linecap="round"/>';
    const kc = fase(lt, o.ini + 1.0, .15);
    if (kc > 0) s += '<g transform="rotate(-14) scale(' + (2.2 - 1.2 * kc) + ')" opacity="' + kc + '"><rect x="-150" y="0" width="300" height="100" fill="none" stroke="#D7261E" stroke-width="10"/><text x="0" y="74" text-anchor="middle" font-family="Anton" font-size="60" fill="#D7261E">' + o.carimbo + '</text></g>';
    g.innerHTML = s + '</g>'; }
}
// estrela de impacto (raios que crescem e somem)
function estrela(x, y, k) { let s = ''; for (let i = 0; i < 10; i++) { const a = i * 36 * Math.PI / 180, r1 = 30 + k * 60, r2 = r1 + 50 * (1 - k);
  s += '<path d="M' + (x + Math.cos(a) * r1) + ' ' + (y + Math.sin(a) * r1) + ' L' + (x + Math.cos(a) * r2) + ' ' + (y + Math.sin(a) * r2) + '" stroke="#0C0C0C" stroke-width="9" stroke-linecap="round" opacity="' + (1 - k) + '"/>'; } return s; }

const cenaG = document.getElementById('cena'), cam = document.getElementById('cam');
const tit = document.getElementById('titulo'), leg = document.getElementById('legenda');
let atual = -1, grupos = [];
function draw(t) {
  let iC = CENAS.findIndex(c => t >= c.ini && t < c.fim); if (iC < 0) iC = CENAS.length - 1;
  const c = CENAS[iC], lt = t - c.ini;
  if (iC !== atual) { atual = iC; cenaG.innerHTML = ''; grupos = c.objetos.map(() => el('g', {}, cenaG)).concat(c.bonecos.map(() => el('g', {}, cenaG))); tit.textContent = c.titulo; }
  c.objetos.forEach((o, i) => desenharObjeto(grupos[i], o, lt));
  c.bonecos.forEach((b, i) => desenharBoneco(grupos[c.objetos.length + i], b, poseEm(b.keys, lt)));
  // câmera: entra com zoom a cada corte, treme nos impactos
  const z = 1.25 * (1.12 - .12 * suave(fase(lt, 0, .5))) /* 1,25: bonecos grandes no celular */, impactos = c.objetos.map(o => o.tipo === 'placa' ? o.cai + .45 : o.tipo === 'saco' ? o.ini + o.dur : null).filter(x => x != null);
  let tx = 0, ty = 0; impactos.forEach(i => { const k = fase(lt, i, .35); if (k > 0 && k < 1) { tx += Math.sin(k * 40) * 18 * (1 - k); ty += Math.cos(k * 33) * 14 * (1 - k); } });
  cam.setAttribute('transform', 'translate(' + (540 + tx) + ',' + (1100 + ty) + ') scale(' + z + ') translate(-540,-1100)');
  const kt = fase(lt, 0, .25); tit.style.transform = 'translateX(-50%) scale(' + (.6 + .4 * outBounce(kt)) + ') rotate(' + ((iC % 2 ? 2 : -2)) + 'deg)';
  document.getElementById('flash').style.opacity = iC > 0 ? (.7 * (1 - fase(lt, 0, .1))).toFixed(3) : 0;
  let iP = -1; for (let i = 0; i < FALA.length; i++) if (t >= FALA[i][1]) iP = i;
  if (iP >= 0) { leg.textContent = FALA[iP][0]; leg.className = FALA[iP][2] ? 'dest' : ''; }
  document.getElementById('barra').style.width = (100 * t / T).toFixed(2) + '%';
}
const relogio = { t: 0 }, tl = gsap.timeline({ paused: true });
tl.to(relogio, { t: T, duration: T, ease: 'none', onUpdate: () => draw(relogio.t) }, 0);
window.__timelines = window.__timelines || {}; window.__timelines['main'] = tl;
tl.seek(0); draw(0);
</script>
</body></html>
`;

const proj = path.join(saida, 'hf');
fs.rmSync(proj, { recursive: true, force: true });
fs.mkdirSync(path.join(proj, 'assets'), { recursive: true });
fs.copyFileSync(gsapJs, path.join(proj, 'assets', 'gsap.js'));
fs.copyFileSync(path.join(__dirname, '..', '..', 'assets', 'trilhas', 'propria-trap.mp3'), path.join(proj, 'assets', 'trilha.mp3'));
fs.writeFileSync(path.join(proj, 'index.html'), html);
fs.writeFileSync(path.join(proj, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' }, media: { autoProxy: true } }, null, 2));
const bin = process.env.HYPERFRAMES_BIN || path.join(require('os').homedir(), '.cache', 'jararaca-hyperframes', 'node_modules', '.bin', 'hyperframes');
const bruto = path.join(saida, 'bruto.mp4'), final = path.join(saida, 'prototipo-palito.mp4');
const t0 = Date.now();
execFileSync(bin, ['render', '-o', bruto], { cwd: proj, stdio: 'inherit', timeout: 1800000, env: Object.assign({}, process.env, { HYPERFRAMES_SKIP_SKILLS: '1' }) });
const seg = (Date.now() - t0) / 1000;
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', bruto, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-maxrate', '5M', '-bufsize', '10M',
  '-pix_fmt', 'yuv420p', '-af', 'afade=t=out:st=' + (T - 1.2) + ':d=1.2,volume=0.6', '-c:a', 'aac', '-movflags', '+faststart', final]);
console.log('render: ' + seg.toFixed(1) + ' s para ' + T + ' s de vídeo → ' + final);
