// 🐍 Reel em HyperFrames + GSAP — v11.0 (etapa 1 do salto de qualidade, 30/11/2026)
// Mesma voz, mesmos fundos e mesma trilha do Reel dinâmico (reel2.js); muda o DESENHO, que passa a ser uma
// animação contínua renderizada pelo HyperFrames (HTML + GSAP → MP4):
//   · gancho no 1º segundo (o gancho da pauta bate na tela palavra por palavra);
//   · "bote" como assinatura: entre blocos, a cobra (logo) dá o bote e uma faixa amarela varre a tela;
//   · legenda palavra por palavra (horários do faster-whisper; sem ele, estimados pelas frases);
//   · número da tela bate e conta, com sublinhado desenhado; nada fica parado;
//   · som casado: whoosh no bote, "tum" em cada entrada de tela (ferramentas/trilha.py);
//   · fundo em vídeo P&B com granulação de filme; final que devolve a tela ao começo (o Reel dá a volta).
// Escolha em config.yml: reel_estilo: hyperframes. Roda no repositório público (render remoto): ~1 min por Reel.
// Teste/prévia sem publicar: node robo/reel3.js J261124-3  (manda a prévia no Telegram se houver token)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const log = (...a) => console.log(new Date().toISOString(), ...a);
const L = 1080, A = 1920;
const RESPIRO = 0.45;            // igual ao reel2: silêncio no fim de cada bloco
const VERSAO_HF = '0.9.104';     // HyperFrames com versão fixa: o mesmo projeto renderiza igual amanhã
const GSAP = 'https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js';
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f2 = n => (+n).toFixed(2);

// ---------------------------------------------------------------- regras puras (testáveis sem internet)

// palavras da fala com horário no vídeo inteiro. Sem horários medidos, reparte cada frase pelo tamanho das palavras.
// blocos: [{ini, fala, frases:[{texto, ini, fim}] (relativas ao bloco) | null, segundos}] · medidas: [[{p, ini, fim}]] | null
function palavrasNoTempo(blocos, medidas) {
  const out = [];
  blocos.forEach((b, i) => {
    const m = medidas && medidas[i];
    if (m && m.length) { m.forEach(w => out.push({ p: w.p, ini: +(b.ini + w.ini).toFixed(3), fim: +(b.ini + w.fim).toFixed(3), bloco: i })); return; }
    const frases = b.frases && b.frases.length ? b.frases : [{ texto: b.fala, ini: 0, fim: b.segundos }];
    for (const f of frases) {
      const ws = String(f.texto || '').split(/\s+/).filter(Boolean);
      const peso = ws.map(w => Math.max(3, w.replace(/[^\p{L}\p{N}]/gu, '').length) + 1.5);
      const total = peso.reduce((s, x) => s + x, 0) || 1;
      let t = f.ini;
      ws.forEach((w, j) => { const d = (f.fim - f.ini) * peso[j] / total; out.push({ p: w, ini: +(b.ini + t).toFixed(3), fim: +(b.ini + t + d).toFixed(3), bloco: i }); t += d; });
    }
  });
  return out;
}

// trechos da legenda: até 3 palavras / 16 letras; quebra em pontuação e nunca atravessa bloco
function trechosDeLegenda(palavras) {
  const trechos = []; let atual = [];
  const fecha = () => { if (atual.length) trechos.push(atual); atual = []; };
  for (const p of palavras) {
    const letras = atual.map(x => x.p).join(' ').length + p.p.length;
    if (atual.length && (atual[0].bloco !== p.bloco || atual.length >= 3 || letras > 16)) fecha();
    atual.push(p);
    if (/[?.!,;:]$/.test(p.p)) fecha();
  }
  fecha();
  return trechos;
}

// número que conta na tela ("R$ 3 BILHÕES", "3%", "45 VOTOS")
function numeroDe(tela) {
  const m = String(tela || '').match(/(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?/);
  if (!m) return null;
  return { token: m[0], valor: Number(m[1].replace(/\./g, '') + (m[2] ? '.' + m[2].slice(1) : '')), casas: m[2] ? m[2].length - 1 : 0, milhar: /\./.test(m[1]) };
}
const pxTela = t => { const n = String(t || '').length; return n <= 4 ? 420 : n <= 8 ? 300 : n <= 14 ? 200 : n <= 22 ? 150 : 120; };
const pxGancho = t => { const n = String(t || '').length; return n <= 24 ? 150 : n <= 40 ? 124 : 104; };
// palavras que acendem em amarelo na legenda: números, "você" e as que também estão na tela
const destaque = (p, tela) => { const w = p.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return /\d/.test(w) || /^(voc[eê]|seu|sua)$/.test(w) || (w.length > 3 && String(tela || '').toLowerCase().includes(w)); };

// textura de granulação (ruído de filme) como imagem: SVG com feTurbulence, sem arquivo externo
const GRAO = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .9 0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>');

// d: { total, blocos:[{ini, fim, tela, final}], cortes:[{ini, dur, bloco}], palavras, fundos:['assets/fundo-1.mp4'|imagem],
//      rodape, tarja, gancho, fontesCss, logo (data URI), audio: 'assets/audio.m4a' }
// devolve { html, sons: { botes:[s], batidas:[s] } } — os horários dos efeitos sonoros saem da mesma coreografia
function montarComposicao(d) {
  const T = +d.total.toFixed(3);
  const blocos = d.blocos;
  const botes = blocos.slice(1).map(b => b.ini);              // a cobra dá o bote em cada troca de bloco
  const FIM_GANCHO = d.gancho ? 1.15 : 0;
  const batidas = [];
  const js = [];
  const at = (s, code) => js.push(code.replace(/@/g, f2(s)));

  // ---- fundo: um clipe por corte (vídeo P&B), com zoom e deriva contínuos
  let fundosHtml = '';
  d.cortes.forEach((c, i) => {
    const src = d.fundos.length ? d.fundos[i % d.fundos.length] : '';
    const ehVideo = /\.mp4$/i.test(src);
    const id = 'f' + i;
    if (src && ehVideo) fundosHtml += `<video id="${id}" class="fundo clip" src="${src}" muted playsinline data-start="${f2(c.ini)}" data-duration="${f2(c.dur + 0.05)}" data-media-start="0"></video>`;
    else if (src) fundosHtml += `<div id="${id}" class="fundo clip" style="background-image:url('${src}')" data-start="${f2(c.ini)}" data-duration="${f2(c.dur + 0.05)}"></div>`;
    if (src) {
      const sentido = i % 2 ? -1 : 1;
      at(c.ini, `tl.fromTo('#${id}', {scale:1.04, x:${-30 * sentido}}, {scale:1.16, x:${30 * sentido}, duration:${f2(c.dur + 0.05)}, ease:'none'}, @);`);
    }
  });

  // ---- telas (texto grande de cada bloco)
  let telasHtml = '';
  blocos.forEach((b, i) => {
    if (b.final) return;
    const n = numeroDe(b.tela);
    const txt = esc(b.tela).replace(n ? esc(n.token) : '\u0000', `<span class="am"><span id="n${i}">${n ? esc(n.token) : ''}</span></span>`);
    telasHtml += `<div class="cena" id="c${i}"><div class="tela" id="t${i}" style="font-size:${pxTela(b.tela)}px">${txt}</div><div class="risco" id="r${i}"></div></div>`;
    const entra = i === 0 ? Math.max(b.ini, FIM_GANCHO) : b.ini + 0.05;
    batidas.push(entra + 0.12);
    at(entra, `tl.set('#c${i}', {visibility:'visible'}, @);`);
    at(entra, `tl.fromTo('#t${i}', {scale:2.6, rotation:-6, opacity:0}, {scale:1, rotation:0, opacity:1, duration:.42, ease:'expo.out'}, @);`);
    at(entra + 0.3, `tl.to('#root', {keyframes:{x:[0,-16,12,-7,3,0]}, duration:.28}, @);`);
    if (n) {
      const fmt = `v.toLocaleString('pt-BR',{minimumFractionDigits:${n.casas},maximumFractionDigits:${n.casas},useGrouping:${n.milhar}})`;
      at(entra, `(()=>{const o={v:0};tl.to(o,{v:${n.valor},duration:.7,ease:'power2.out',onUpdate:()=>{const v=o.v;document.getElementById('n${i}').textContent=${fmt};}}, @);})();`);
    }
    at(entra + 0.45, `tl.fromTo('#r${i}', {width:0}, {width:${Math.min(820, 120 + String(b.tela).length * 38)}, duration:.32, ease:'power3.out'}, @);`);
    at(entra + 0.5, `tl.to('#t${i}', {scale:1.07, duration:${f2(Math.max(0.5, b.fim - entra - 0.5))}, ease:'none'}, @);`);
    at(b.fim, `tl.set('#c${i}', {visibility:'hidden'}, @);`);
  });
  // pulso na tela a cada frase nova dentro do bloco (o olho percebe a troca junto com o fundo)
  d.cortes.forEach(c => { if (c.ini > 0.2 && !blocos[c.bloco].final && !blocos.some(b => Math.abs(b.ini - c.ini) < 0.05)) at(c.ini, `tl.fromTo('#t${c.bloco}', {y:-14}, {y:0, duration:.25, ease:'back.out(3)', immediateRender:false}, @);`); });

  // ---- cartão final (CTA) amarelo
  const fin = blocos.find(b => b.final);
  let finalHtml = '';
  if (fin) {
    finalHtml = `<div class="cena cartao" id="cf"><img class="logo-cf" src="${d.logo}" alt=""><div class="cta" style="font-size:${Math.min(170, pxTela(fin.tela))}px">${esc(fin.tela)}</div><div class="arroba-cf">@jararacacorp</div></div>`;
    at(fin.ini, `tl.set('#cf', {visibility:'visible'}, @);`);
    at(fin.ini + 0.05, `tl.fromTo('#cf .cta', {scale:1.8, opacity:0}, {scale:1, opacity:1, duration:.4, ease:'expo.out'}, @);`);
    at(fin.ini + 0.05, `tl.fromTo('#cf .logo-cf', {scale:.2, rotation:-40}, {scale:1, rotation:0, duration:.5, ease:'back.out(2)'}, @);`);
    batidas.push(fin.ini + 0.17);
    at(fin.ini + 0.6, `tl.to('#cf .cta', {keyframes:{scale:[1,1.05,1]}, duration:.6, repeat:${Math.max(0, Math.floor((T - fin.ini - 1.4) / 0.6))}}, @);`);
    // volta ao começo: o cartão sobe e deixa a tela escura do 1º quadro (o Reel emenda quando recomeça)
    at(T - 0.45, `tl.to('#cf', {y:-${A}, duration:.4, ease:'power4.in'}, @);`);
  }

  // ---- bote: faixa amarela + cobra entre blocos
  botes.forEach(b => {
    at(b - 0.3, `tl.set('#faixa', {visibility:'visible', x:-1900}, @);`);
    at(b - 0.3, `tl.to('#faixa', {x:0, duration:.24, ease:'power4.in'}, @);`);
    at(b - 0.3, `tl.set('#cobra', {visibility:'visible', x:-520, y:520, scale:.3, rotation:-35, opacity:1}, @);`);
    at(b - 0.3, `tl.to('#cobra', {x:0, y:0, scale:1.15, rotation:0, duration:.26, ease:'back.out(1.6)'}, @);`);
    at(b, `tl.to('#faixa', {x:1900, duration:.28, ease:'power4.out'}, @);`);
    at(b, `tl.to('#cobra', {scale:3.2, opacity:0, duration:.28, ease:'power2.in'}, @);`);
    at(b + 0.3, `tl.set('#faixa', {visibility:'hidden'}, @);`);
    at(b + 0.3, `tl.set('#cobra', {visibility:'hidden'}, @);`);
  });

  // ---- gancho no 1º segundo
  let ganchoHtml = '';
  if (d.gancho) {
    const ws = d.gancho.split(/\s+/);
    ganchoHtml = `<div class="gancho" id="g" style="font-size:${pxGancho(d.gancho)}px">` + ws.map((w, j) => `<span id="g${j}" class="gw${j === ws.length - 1 ? ' am' : ''}">${esc(w)}</span>`).join(' ') + '</div>';
    at(0, `tl.set('#g', {visibility:'visible'}, @);`);
    ws.forEach((w, j) => at(0.04 + j * 0.065, `tl.fromTo('#g${j}', {scale:2.2, opacity:0}, {scale:1, opacity:1, duration:.16, ease:'expo.out'}, @);`));
    batidas.push(0.1);
    at(FIM_GANCHO - 0.22, `tl.to('#g', {scale:.7, y:-260, opacity:0, duration:.22, ease:'power3.in'}, @);`);
    at(FIM_GANCHO, `tl.set('#g', {visibility:'hidden'}, @);`);
  }

  // ---- legenda palavra por palavra
  let legHtml = '';
  trechosDeLegenda(d.palavras).forEach((t, i, todos) => {
    const tela = (blocos[t[0].bloco] || {}).tela;
    const ini = Math.max(t[0].ini, d.gancho && t[0].bloco === 0 ? FIM_GANCHO - 0.05 : 0);
    const prox = todos[i + 1];
    const fim = prox ? Math.min(prox[0].ini, t[t.length - 1].fim + 0.5) : Math.min(T - 0.5, t[t.length - 1].fim + 0.6);
    if (fim <= ini) return;
    legHtml += `<div class="leg" id="l${i}">` + t.map((p, j) => `<span class="w${destaque(p.p, tela) ? ' am' : ''}" id="l${i}w${j}"><span class="b">${esc(p.p)}</span><span class="y">${esc(p.p)}</span></span>`).join(' ') + '</div>';
    at(ini, `tl.set('#l${i}', {visibility:'visible'}, @);`);
    at(ini, `tl.fromTo('#l${i}', {scale:.86, y:26, opacity:0}, {scale:1, y:0, opacity:1, duration:.16, ease:'back.out(2.4)'}, @);`);
    t.forEach((p, j) => {
      const q = Math.max(ini, p.ini);
      at(q, `tl.to('#l${i}w${j} .y', {opacity:1, duration:.05}, @);`);
      at(q, `tl.fromTo('#l${i}w${j}', {scale:1.2}, {scale:1, duration:.2, ease:'power3.out'}, @);`);
    });
    at(fim - 0.1, `tl.to('#l${i}', {opacity:0, duration:.1}, @);`);
    at(fim, `tl.set('#l${i}', {visibility:'hidden'}, @);`);
  });

  // ---- grão de filme: a textura pula de posição 12x por segundo (granulação viva, sem custo)
  const saltos = []; let semente = 7;
  const rnd = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
  for (let s = 0; s < T; s += 1 / 12) saltos.push(Math.round(-200 + rnd() * 200));
  js.unshift(`tl.to('#grao', {keyframes:{x:${JSON.stringify(saltos)}, y:${JSON.stringify(saltos.slice().reverse())}, easeEach:'steps(1)'}, duration:${f2(T)}, ease:'none'}, 0);`);
  js.unshift(`tl.fromTo('#barra', {width:0}, {width:${L}, duration:${f2(T)}, ease:'none'}, 0);`);

  const html = `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=${L}, height=${A}" />
<script src="${GSAP}"></script>
<style>
${d.fontesCss || ''}
:root { --am:#FEC901; --pr:#0C0C0C; }
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:${L}px; height:${A}px; overflow:hidden; background:var(--pr); }
#root { position:relative; width:${L}px; height:${A}px; overflow:hidden; font-family:'Archivo',sans-serif; color:#fff; background:var(--pr); }
.fundo { position:absolute; left:0; top:0; width:${L}px; height:${A}px; object-fit:cover; background-size:cover; background-position:center;
  filter:grayscale(1) contrast(1.15) brightness(.55) blur(1.5px); }
.veu { position:absolute; inset:0; background:radial-gradient(circle at 50% 45%, rgba(12,12,12,.35) 0%, rgba(12,12,12,.78) 60%, rgba(12,12,12,.97) 100%); }
#grao { position:absolute; left:-200px; top:-200px; width:${L + 400}px; height:${A + 400}px; background:url("${GRAO}"); opacity:.13; mix-blend-mode:screen; }
.topo { position:absolute; left:80px; right:80px; top:150px; display:flex; justify-content:space-between; align-items:center; }
.tarja { background:var(--am); color:var(--pr); font-family:'Anton'; font-size:42px; letter-spacing:2px; padding:12px 28px 8px; text-transform:uppercase; }
.arroba { font-family:'Anton'; font-size:36px; color:var(--am); letter-spacing:2px; }
.fonte { position:absolute; left:80px; right:80px; top:228px; font-size:21px; color:#9a9a9a; line-height:1.35; }
#barra { position:absolute; left:0; top:0; height:12px; width:0; background:var(--am); }
.cena { position:absolute; inset:0; visibility:hidden; }
.tela { position:absolute; left:60px; right:60px; top:520px; text-align:center; font-family:'Anton'; line-height:.92; text-transform:uppercase;
  letter-spacing:-1px; text-shadow:0 10px 40px rgba(0,0,0,.6); }
.am { color:var(--am); }
.risco { position:absolute; left:50%; top:1120px; height:20px; width:0; background:var(--am); transform:translateX(-50%); }
.gancho { position:absolute; left:70px; right:70px; top:560px; text-align:center; font-family:'Anton'; line-height:1.02; text-transform:uppercase; visibility:hidden; }
.gancho span { display:inline-block; }
.leg { position:absolute; left:50px; right:50px; top:1290px; text-align:center; font-family:'Anton'; font-size:100px; line-height:1.05; text-transform:uppercase; visibility:hidden; }
.w { position:relative; display:inline-block; margin:0 .13em; }
.w .b { color:rgba(255,255,255,.35); }
.w .y { position:absolute; left:0; top:0; color:#fff; opacity:0; text-shadow:0 6px 24px rgba(0,0,0,.7); }
.w.am .y { color:var(--am); }
.cartao { background:var(--am); }
.cartao .cta { position:absolute; left:60px; right:60px; top:760px; text-align:center; font-family:'Anton'; color:var(--pr); text-transform:uppercase; line-height:.95; }
.cartao .logo-cf { position:absolute; left:50%; top:430px; width:240px; margin-left:-120px; filter:brightness(0); }
.cartao .arroba-cf { position:absolute; left:0; right:0; top:1180px; text-align:center; font-family:'Anton'; font-size:64px; color:var(--pr); letter-spacing:2px; }
#faixa { position:absolute; left:-400px; top:-500px; width:1900px; height:2900px; background:var(--am); transform:rotate(-14deg); visibility:hidden; }
#cobra { position:absolute; left:50%; top:50%; width:420px; height:420px; margin:-210px 0 0 -210px; visibility:hidden; filter:brightness(0); }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${f2(T)}" data-width="${L}" data-height="${A}">
  <audio id="audio" src="${d.audio}" data-start="0" data-duration="${f2(T)}" data-track-index="1"></audio>
  ${fundosHtml}
  <div class="veu"></div>
  <div id="grao"></div>
  ${ganchoHtml}
  ${telasHtml}
  ${legHtml}
  <div class="topo"><span class="tarja">${esc(d.tarja)}</span><span class="arroba">@jararacacorp</span></div>
  <div class="fonte">${esc(d.rodape)}</div>
  ${finalHtml}
  <div id="faixa"></div>
  <img id="cobra" src="${d.logo}" alt="">
  <div id="barra"></div>
</div>
<script>
const tl = gsap.timeline({ paused: true });
${js.join('\n')}
window.__timelines = window.__timelines || {};
window.__timelines['main'] = tl;
tl.seek(0);
</script>
</body></html>
`;
  return { html, sons: { botes, batidas: batidas.filter(s => s < T - 0.2).sort((a, b) => a - b) } };
}

// ---------------------------------------------------------------- partes com internet / ferramentas

// HyperFrames instalado sob demanda (fora do package.json: o robô privado não paga essa instalação em cada clique)
function garantirHyperframes() {
  if (process.env.HYPERFRAMES_BIN) return process.env.HYPERFRAMES_BIN;
  const dir = path.join(os.homedir(), '.cache', 'jararaca-hyperframes');
  const bin = path.join(dir, 'node_modules', '.bin', process.platform === 'win32' ? 'hyperframes.cmd' : 'hyperframes');
  if (!fs.existsSync(bin)) {
    log('reel hyperframes: instalando o HyperFrames ' + VERSAO_HF);
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('npm', ['install', '--prefix', dir, '--no-audit', '--no-fund', 'hyperframes@' + VERSAO_HF], { stdio: 'inherit', timeout: 600000, shell: process.platform === 'win32' });
  }
  return bin;
}

// horários de cada palavra pelo faster-whisper (ferramentas/palavras.py); qualquer falha → null (a estimativa entra)
function medirPalavras(vozes, falas, dir) {
  try {
    if (process.env.GITHUB_ACTIONS) execFileSync('python3', ['-m', 'pip', 'install', '--quiet', 'faster-whisper'], { stdio: 'inherit', timeout: 600000 });
    const pedido = path.join(dir, 'pedido-palavras.json');
    fs.writeFileSync(pedido, JSON.stringify({ modelo: 'base', blocos: vozes.map((v, i) => ({ audio: v.arquivo, texto: falas[i] })) }));
    const saida = execFileSync('python3', [path.join(__dirname, '..', 'ferramentas', 'palavras.py'), pedido], { stdio: ['ignore', 'pipe', 'inherit'], timeout: 900000 });
    const r = JSON.parse(String(saida).trim().split('\n').pop());
    log('reel hyperframes: horário de cada palavra medido pelo faster-whisper');
    return r;
  } catch (e) { log('reel hyperframes: sem faster-whisper (' + String(e.message).slice(0, 120) + ') — horários estimados pelas frases'); return null; }
}

const ff = (args, s) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: ['ignore', 'ignore', 'pipe'], timeout: (s || 300) * 1000 });

// voz (blocos em sequência) + trilha com "duck" sob a voz + efeitos → um único arquivo de áudio
function mixarAudio(vozes, trilha, efeitos, total, destino) {
  const entradas = []; const fv = [];
  vozes.forEach((v, i) => { entradas.push('-i', v.arquivo); fv.push('[' + i + ':a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=' + (v.segundos + RESPIRO).toFixed(3) + '[v' + i + ']'); });
  const n = vozes.length;
  const filtro = fv.join(';') + ';' + vozes.map((v, i) => '[v' + i + ']').join('') + 'concat=n=' + n + ':v=0:a=1[voz];[voz]asplit=2[vozA][vozB];'
    + '[' + n + ':a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:' + total.toFixed(3) + ',afade=t=out:st=' + Math.max(0, total - 1.5).toFixed(2) + ':d=1.5,volume=0.30[mus];'
    + '[mus][vozB]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=400[musd];'
    + '[' + (n + 1) + ':a]aresample=44100,aformat=channel_layouts=stereo,volume=0.6[fx];'
    + '[vozA][musd][fx]amix=inputs=3:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[a]';
  ff(entradas.concat(['-stream_loop', '-1', '-i', trilha, '-i', efeitos, '-filter_complex', filtro, '-map', '[a]', '-c:a', 'aac', '-b:a', '160k', '-t', total.toFixed(3), destino]), 300);
}

async function gerarReelHyperframes(pauta, raiz, opcoes) {
  const arte = require('./arte');
  const reel2 = require('./reel2');
  const { narrarRoteiro } = require('./voz');
  const { buscarVideos } = require('./fundo');
  const o = opcoes || {};
  require('./reel').prepararFerramentas('efeitos');
  const dir = path.join(raiz, 'pautas', pauta.id + '-reel');
  fs.rmSync(dir, { recursive: true, force: true });
  const proj = path.join(dir, 'hf');
  fs.mkdirSync(path.join(proj, 'assets'), { recursive: true });
  const k = pauta.conteudo || {};
  const roteiro = arte.comCtaFixo(k.roteiro || []).filter(b => String(b.fala || '').trim());
  if (!roteiro.length) throw new Error('a pauta não tem roteiro para virar Reel');

  log('reel hyperframes: narrando ' + roteiro.length + ' bloco(s)');
  const narr = await narrarRoteiro(roteiro.map(b => String(b.fala).trim()), dir, o.cfg || {});
  const vozes = narr.audios;
  let t0 = 0;
  const blocos = roteiro.map((b, i) => { const ini = t0; t0 += vozes[i].segundos + RESPIRO;
    return { ini, fim: t0, tela: b.tela || '', fala: String(b.fala).trim(), frases: vozes[i].frases, segundos: vozes[i].segundos, final: i === roteiro.length - 1 }; });
  const total = t0;
  const cortes = reel2.linhaDoTempo(roteiro, vozes).map(c => ({ ini: c.ini, dur: c.dur, bloco: c.bloco }));
  const medidas = medirPalavras(vozes, blocos.map(b => b.fala), dir);
  const palavras = palavrasNoTempo(blocos.filter(b => !b.final), medidas && medidas.slice(0, blocos.length - 1));

  const fundos = await buscarVideos(pauta, dir, Math.min(6, cortes.length), {});
  const nomes = fundos.map((f, i) => { const n = 'assets/fundo-' + (i + 1) + path.extname(f.arquivo || '.mp4'); fs.copyFileSync(f.arquivo, path.join(proj, n)); return n; });
  const creditos = [...new Set(fundos.map(f => f.credito).filter(Boolean))];
  const rodape = arte.rodapeDe(pauta) + (creditos.length ? ' · Vídeos: ' + creditos.slice(0, 2).join(', ') : '');

  const { html, sons } = montarComposicao({ total, blocos, cortes, palavras, fundos: nomes, rodape,
    tarja: (pauta.pauta && pauta.pauta.tema_manual) || (pauta.especial ? 'Quanto custa?' : 'Jararaca'),
    gancho: String(k.gancho || '').trim(), fontesCss: require('./fontes').fontesCss(),
    logo: 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'templates', 'img', 'icone-amarelo.png')).toString('base64'),
    audio: 'assets/audio.m4a' });

  // trilha + efeitos casados com a coreografia (whoosh no bote, tum em cada entrada)
  const pedido = path.join(dir, 'pedido-trilha.json');
  fs.writeFileSync(pedido, JSON.stringify({ pasta: dir, segundos: total, semente: Number(String(pauta.id).replace(/\D/g, '').slice(-4)) || 7, cortes: sons.botes, numeros: sons.batidas }));
  execFileSync('python3', [path.join(__dirname, '..', 'ferramentas', 'trilha.py'), pedido], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 120000 });
  const daBiblioteca = require('./trilhas').acharTrilha();
  const trilha = daBiblioteca ? daBiblioteca.caminho : path.join(dir, 'trilha.wav');
  mixarAudio(vozes, trilha, path.join(dir, 'efeitos.wav'), total, path.join(proj, 'assets', 'audio.m4a'));

  fs.writeFileSync(path.join(proj, 'index.html'), html);
  fs.writeFileSync(path.join(proj, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' }, media: { autoProxy: true } }, null, 2));
  const bruto = path.join(dir, 'reel-bruto.mp4');
  const saida = path.join(dir, 'reel.mp4');
  log('reel hyperframes: renderizando ' + total.toFixed(1) + ' s');
  execFileSync(garantirHyperframes(), ['render', '-o', bruto], { cwd: proj, stdio: 'inherit', timeout: 1800000,
    env: Object.assign({}, process.env, { HYPERFRAMES_SKIP_SKILLS: '1' }), shell: process.platform === 'win32' });
  // o render sai em qualidade máxima (~4 MB/s com fundo em vídeo): 98 MB num Reel de 24 s, e o Telegram só aceita 50.
  // Recomprime como o Reel dinâmico: teto de 5 Mbps (o Instagram recomenda ~5 e recomprime de todo jeito).
  ff(['-i', bruto, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-maxrate', '5M', '-bufsize', '10M', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', '-movflags', '+faststart', saida], 600);
  log('reel hyperframes: ' + (fs.statSync(bruto).size / 1048576).toFixed(0) + ' MB → ' + (fs.statSync(saida).size / 1048576).toFixed(1) + ' MB');
  fs.rmSync(bruto, { force: true });
  const mb = fs.statSync(saida).size / 1048576;
  log('reel hyperframes pronto: ' + total.toFixed(1) + ' s, ' + mb.toFixed(1) + ' MB');
  return { arquivo: saida, segundos: total, trechos: cortes.length, estilo: 'hyperframes', voz: narr.motor,
    fundos: fundos.map(f => ({ credito: f.credito, pagina: f.pagina || '' })),
    trilha: daBiblioteca ? daBiblioteca.info : { titulo: 'composta pelo robô', licenca: 'própria' } };
}

// prévia sem publicar: gera o vídeo e manda no Telegram (não mexe na pauta)
async function previa(id) {
  const RAIZ = path.join(__dirname, '..');
  if (!/^J\d{6}-\d+$/.test(String(id || ''))) throw new Error('uso: node robo/reel3.js J261124-3');
  const pauta = JSON.parse(fs.readFileSync(path.join(RAIZ, 'pautas', id + '.json'), 'utf8'));
  const cfg = (() => { try { return require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {}; } catch (e) { return {}; } })();
  const r = await gerarReelHyperframes(pauta, RAIZ, { cfg });
  const t = process.env.TELEGRAM_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (t && chat && fs.statSync(r.arquivo).size < 49 * 1048576) {
    const form = new FormData();
    form.append('chat_id', chat); form.append('supports_streaming', 'true');
    form.append('caption', '🧪 ' + id + ' · PRÉVIA do Reel novo (HyperFrames) — não publica nada\n🎙️ ' + r.voz + ' · ' + Math.round(r.segundos) + ' s');
    form.append('video', new Blob([fs.readFileSync(r.arquivo)], { type: 'video/mp4' }), 'previa.mp4');
    const j = await (await fetch('https://api.telegram.org/bot' + t + '/sendVideo', { method: 'POST', body: form })).json();
    log('prévia no Telegram: ' + (j.ok ? 'enviada' : j.description));
  } else if (t && chat) log('⚠️ prévia NÃO enviada ao Telegram: ' + (fs.statSync(r.arquivo).size / 1048576).toFixed(0) + ' MB (o limite é 50 MB) — baixe em Artifacts');
  console.log(r.arquivo);
}

if (require.main === module) previa(process.argv[2]).catch(e => { console.error(e); process.exit(1); });
module.exports = { gerarReelHyperframes, montarComposicao, palavrasNoTempo, trechosDeLegenda, numeroDe };
