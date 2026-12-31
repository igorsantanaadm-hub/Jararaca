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

// a fala abre com o gancho? Então ele fica na tela até a voz terminar de dizê-lo (horário da última palavra dele)
const semAcento = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function fimDoGancho(gancho, palavras) {
  const g = semAcento(gancho).split(' ').filter(Boolean);
  if (!g.length || !palavras || palavras.length < g.length) return null;
  const abertura = palavras.slice(0, g.length).map(p => semAcento(p.p)).join(' ');
  return abertura === g.join(' ') ? +(palavras[g.length - 1].fim + 0.15).toFixed(2) : null;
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
// v13.3: fundo animado de números e gráfico no lugar do vídeo genérico.
// Só usa números que JÁ estão nas telas do roteiro (passaram pelas travas): nenhuma conta nova aparece no vídeo.
// · "barras": 2 a 4 valores da mesma unidade (R$ com R$, % com %) crescem como barras, cada um quando o bloco dele entra;
// · "numeros": os números da tela flutuam no fundo, contornados, em câmera lenta;
// · null: sem número na tela → vídeo de sempre (no modo "auto").
const ESCALA = [[/^tri/i, 1e12], [/^bi/i, 1e9], [/^mil\b/i, 1e3], [/^mi/i, 1e6]];   // "mil" antes de "mi(lhões)"
function valorComUnidade(tela) {
  const n = numeroDe(tela);
  if (!n) return null;
  const t = String(tela);
  const i = t.indexOf(n.token);
  const depois = t.slice(i + n.token.length).trim();
  const unidade = /R\$\s*$/.test(t.slice(0, i)) ? 'R$' : /^%/.test(depois) ? '%' : 'n';
  const esc1 = (ESCALA.find(([re]) => re.test(depois)) || [null, 1])[1];
  return { token: unidade === '%' ? n.token + '%' : n.token, valor: n.valor * esc1, unidade,
    rotulo: (unidade === 'R$' ? 'R$ ' : '') + n.token + (unidade === '%' ? '%' : '') + (esc1 > 1 ? ' ' + depois.split(/\s+/)[0].toUpperCase().replace(/[.,;:!?]+$/, '') : '') };
}
function planoGrafico(blocos) {
  const itens = (blocos || []).map((b, bloco) => b.final ? null : Object.assign({ bloco }, valorComUnidade(b.tela))).filter(x => x && x.token);
  if (!itens.length) return null;
  const grupos = {};
  for (const x of itens) if (x.unidade !== 'n' && !(grupos[x.unidade] || []).some(y => y.valor === x.valor)) (grupos[x.unidade] = grupos[x.unidade] || []).push(x);
  const melhor = Object.values(grupos).sort((a, b) => b.length - a.length)[0] || [];
  if (melhor.length >= 2) return { modo: 'barras', itens: melhor.slice(0, 4), numeros: itens };
  return { modo: 'numeros', itens, numeros: itens };
}
// pauta.reel_fundo (18/12/2026) vale mais que o config: 'video' força vídeo/foto no fundo, sem fundo preto
// config reel_fundo: auto (gráfico quando há número na tela; senão vídeo) · grafico (sempre; sem número, só a grade) · video
function escolherFundo(blocos, modo) {
  if (modo === 'video') return null;
  const p = planoGrafico(blocos);
  if (p) return p;
  return modo === 'grafico' ? { modo: 'grade', itens: [], numeros: [] } : null;
}

// palavra-chave de uma frase (2 palavras de conteúdo, as do fim: em português o peso fica no fim da frase)
const VAZIAS = new Set('a o as os um uma uns umas de da do das dos em na no nas nos por pela pelo pelas pelos para pra pro com sem que se e ou mas mais menos muito muita sua seu suas seus dele dela isso esse essa este esta aquele aquela ao aos à às é são foi ser ter tem vai vão já não sim também quando como onde quem qual cada toda todo todos todas sobre entre até depois antes agora sempre nunca ainda só lá aqui você vocês ele ela eles elas nós eu me te lhe nossa nosso'.split(' '));
function palavraChave(frase) {
  const ws = String(frase || '').replace(/[“”"«»()]/g, '').split(/\s+/).map(w => w.replace(/[.,;:!?]+$/, '')).filter(Boolean);
  const idx = ws.map((w, i) => (w.length >= 4 && !VAZIAS.has(w.toLowerCase()) ? i : -1)).filter(i => i >= 0);
  if (!idx.length) return '';
  // da penúltima palavra de conteúdo até o fim, mantendo as miudinhas do meio ("CIDADÃO NA PONTA"); no máximo 4
  return ws.slice(idx.length > 1 ? idx[idx.length - 2] : idx[0], idx[idx.length - 1] + 1).slice(-4).join(' ').toUpperCase();
}
const pxTela = t => { const n = String(t || '').length; return n <= 4 ? 400 : n <= 8 ? 290 : n <= 14 ? 200 : n <= 22 ? 150 : 120; };
const pxChave = t => { const n = String(t || '').length; return n <= 10 ? 150 : n <= 16 ? 124 : n <= 24 ? 104 : 88; };
const pxGancho = t => { const n = String(t || '').length; return n <= 24 ? 150 : n <= 40 ? 124 : 104; };
// palavras que acendem em amarelo na legenda: números, "você" e as que também estão na tela
const destaque = (p, tela) => { const w = p.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return /\d/.test(w) || /^(voc[eê]|seu|sua)$/.test(w) || (w.length > 3 && String(tela || '').toLowerCase().includes(w)); };

// a jararaca do bote, desenhada (preta sobre a faixa amarela): corpo em S, cabeça de boca aberta e presas
const COBRA = '<svg id="cobra" viewBox="0 0 760 500" xmlns="http://www.w3.org/2000/svg">'
  + '<path d="M10 430 C 140 430, 150 300, 280 300 S 430 410, 500 300" fill="none" stroke="#0C0C0C" stroke-width="58" stroke-linecap="round"/>'
  + '<path d="M470 268 L700 150 L735 196 L540 300 Z" fill="#0C0C0C"/>'
  + '<path d="M478 322 L705 380 L688 420 L520 352 Z" fill="#0C0C0C"/>'
  + '<path d="M668 176 L690 236 L650 196 Z M676 388 L660 330 L694 372 Z" fill="#fff"/>'
  + '<circle cx="585" cy="232" r="15" fill="#FEC901"/><circle cx="589" cy="230" r="6" fill="#0C0C0C"/></svg>';

// textura de granulação (ruído de filme) como imagem: SVG com feTurbulence, sem arquivo externo
const GRAO = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .9 0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>');

// recorte de jornal (30/12/2026): veículo, data e a frase copiada da matéria, na hora em que a voz fala do assunto.
// Entra na palavra marcada em "quando"; sem ela (ou se não achar), os recortes dividem o bloco por igual.
const RECORTE_MIN = 1.8;   // menos que isso não dá para ler
function janelasDeRecorte(b, bi, palavras, entra) {
  const rs = b.recortes || [];
  if (!rs.length) return [];
  const ditas = palavras.filter(p => p.bloco === bi);
  const ws = ditas.map(p => semAcento(p.p));
  const de = entra + 0.7, ate = b.fim - 0.35;
  let ant = de - RECORTE_MIN;
  const ini = rs.map((r, k) => {
    const alvo = semAcento(r.quando).split(' ').filter(Boolean);
    const j = alvo.length ? ws.findIndex((_, x) => alvo.every((a, y) => ws[x + y] === a)) : -1;
    const t = Math.max(j >= 0 ? ditas[j].ini : de + (ate - de) * k / rs.length, ant + RECORTE_MIN);
    return (ant = t);
  });
  return rs.map((r, k) => ({ r, t: ini[k], fim: k + 1 < rs.length ? ini[k + 1] : ate })).filter(w => w.fim - w.t > 0.8);
}
const pxRecorte = t => { const n = String(t || '').length; return n <= 60 ? 66 : n <= 95 ? 58 : n <= 130 ? 51 : 44; };

// d: { total, blocos:[{ini, fim, tela, final}], cortes:[{ini, dur, bloco}], palavras, fundos:['assets/fundo-1.mp4'|imagem],
//      rodape, tarja, gancho, fontesCss, logo (data URI), audio: 'assets/audio.m4a' }
// devolve { html, sons: { botes:[s], batidas:[s] } } — os horários dos efeitos sonoros saem da mesma coreografia
function montarComposicao(d) {
  const T = +d.total.toFixed(3);
  const blocos = d.blocos;
  const botes = blocos.slice(1).map(b => b.ini);              // a cobra dá o bote em cada troca de bloco
  // o gancho fica até a voz terminar de dizê-lo (quando a fala abre com ele) ou ~1,9 s: dá tempo de ler
  const FIM_GANCHO = d.gancho ? Math.max(1.6, d.ganchoFim || 1.9) : 0;
  const batidas = [];
  const js = [];
  const sobe = d.cenaLivre ? 290 : 0;   // estilo que cria a cena: os textos sobem e o miolo da tela fica livre para os personagens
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

  // ---- v13.3: fundo animado (grade que corre + números flutuando + barras), no lugar do vídeo
  let graficoHtml = '';
  if (d.grafico) {
    const g = d.grafico;
    graficoHtml += '<div id="grade"></div>';
    at(0, `tl.fromTo('#grade', {y:0}, {y:-540, duration:${f2(T)}, ease:'none'}, @);`);
    let sem = 11; const rnd = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647; };
    const tokens = g.numeros.map(x => x.rotulo || x.token);
    if (tokens.length) for (let j = 0; j < 7; j++) {
      const tk = tokens[j % tokens.length];
      const px = Math.round(150 + rnd() * 170);
      graficoHtml += `<div class="nf" id="nf${j}" style="left:${Math.round(-80 + rnd() * 760)}px; top:${Math.round(140 + j * 250 + rnd() * 60)}px; font-size:${px}px">${esc(tk)}</div>`;
      at(0, `tl.fromTo('#nf${j}', {y:${Math.round(rnd() * 120)}, rotation:${(-4 + rnd() * 8).toFixed(1)}}, {y:${-Math.round(220 + rnd() * 200)}, rotation:${(-4 + rnd() * 8).toFixed(1)}, duration:${f2(T)}, ease:'none'}, @);`);
    }
    if (g.modo === 'barras') {
      const max = Math.max(...g.itens.map(x => x.valor)) || 1;
      const larg = Math.round((L - 180 - (g.itens.length - 1) * 60) / g.itens.length);
      graficoHtml += '<div id="graf">' + g.itens.map((x, j) => `<div class="col" style="width:${larg}px"><div class="vl" id="gv${j}">${esc(x.rotulo)}</div>`
        + `<div class="bar" id="gb${j}" style="height:${Math.max(24, Math.round(520 * x.valor / max))}px"></div></div>`).join('') + '</div>';
      g.itens.forEach((x, j) => {
        const b = blocos[x.bloco];
        const t = Math.max(0.2, (x.bloco === 0 ? Math.max(b.ini, FIM_GANCHO) : b.ini) + 0.35);
        at(t, `tl.fromTo('#gb${j}', {scaleY:0}, {scaleY:1, duration:.7, ease:'power3.out'}, @);`);
        at(t + 0.3, `tl.fromTo('#gv${j}', {opacity:0, y:30}, {opacity:1, y:0, duration:.3}, @);`);
        at(t, `tl.to('#gb${j}', {backgroundColor:'#FEC901', duration:.2}, @);`);
        at(t, `tl.to('#gv${j}', {color:'#FEC901', duration:.2}, @);`);
        g.itens.slice(0, j).forEach((_, k) => { at(t, `tl.to('#gb${k}', {backgroundColor:'#5A5A5A', duration:.3}, @);`); at(t, `tl.to('#gv${k}', {color:'#9A9A9A', duration:.3}, @);`); });
      });
    }
  }

  // ---- telas (texto grande de cada bloco)
  let telasHtml = '';
  blocos.forEach((b, i) => {
    if (b.final) return;
    const n = numeroDe(b.tela);
    const txt = esc(b.tela).replace(n ? esc(n.token) : '\u0000', `<span class="am"><span id="n${i}">${n ? esc(n.token) : ''}</span></span>`);
    telasHtml += `<div class="cena" id="c${i}"><div class="tw" id="w${i}"><div class="tela" id="t${i}" style="font-size:${pxTela(b.tela)}px">${txt}</div></div></div>`;
    const entra = i === 0 ? Math.max(b.ini, FIM_GANCHO) : b.ini + 0.05;
    batidas.push(entra + 0.12);
    at(entra, `tl.set('#c${i}', {visibility:'visible'}, @);`);
    at(entra, `tl.fromTo('#t${i}', {scale:2.6, rotation:-6, opacity:0}, {scale:1, rotation:0, opacity:1, duration:.42, ease:'expo.out'}, @);`);
    at(entra + 0.3, `tl.to('#root', {keyframes:{x:[0,-16,12,-7,3,0]}, duration:.28}, @);`);
    // número pequeno (3%, R$ 3 bi) entra batendo já no valor: contar 1, 2, 3 não impressiona e confunde
    if (n && n.valor >= 10) {
      const fmt = `v.toLocaleString('pt-BR',{minimumFractionDigits:${n.casas},maximumFractionDigits:${n.casas},useGrouping:${n.milhar}})`;
      at(entra, `(()=>{const o={v:0};tl.to(o,{v:${n.valor},duration:.7,ease:'power2.out',onUpdate:()=>{const v=o.v;document.getElementById('n${i}').textContent=${fmt};}}, @);})();`);
    }
    at(entra + 0.5, `tl.to('#t${i}', {scale:1.07, duration:${f2(Math.max(0.5, b.fim - entra - 0.5))}, ease:'none'}, @);`);
    at(b.fim, `tl.set('#c${i}', {visibility:'hidden'}, @);`);
  });
  // ---- uma imagem nova a cada ~2,5 s: a tela do bloco sobe e encolhe, e a palavra-chave do trecho entra no centro
  // com marca-texto amarelo (a tela parada por 8 s era o maior motivo de abandono)
  let chavesHtml = '';
  // janelas de ~2,6 s dentro de cada bloco, a partir de ~2 s depois que a tela entrou: cada janela mostra a
  // palavra-chave do que a voz diz nela (frase longa de 7 s também ganha imagem nova, não só a troca de frase)
  const JANELA = 2.6;
  let nk = 0;
  let recHtml = '', nr = 0;
  blocos.forEach((b, bi) => {
    if (b.final) return;
    // bloco com recorte: a prova ocupa o lugar das palavras-chave
    const recs = janelasDeRecorte(b, bi, d.palavras, bi === 0 ? Math.max(b.ini, FIM_GANCHO) : b.ini + 0.05);
    recs.forEach((w, k) => {
      const i = nr++, dir = i % 2 ? 1 : -1;
      if (k === 0) at(Math.max(b.ini, w.t - 0.1), `tl.to('#w${bi}', {y:-${sobe ? 20 : 250}, scale:.5, duration:.35, ease:'power3.inOut'}, @);`);
      recHtml += `<div class="rec" id="r${i}"><div class="papel"><div class="rtopo"><span class="rv">${esc(w.r.veiculo)}</span><span class="rd">${esc(w.r.data)}</span></div>`
        + `<div class="rt" style="font-size:${pxRecorte(w.r.trecho)}px"><span class="rm" id="rm${i}">“${esc(w.r.trecho)}”</span></div>${w.r.autor ? `<div class="ra">${esc(w.r.autor)}</div>` : ''}</div></div>`;
      at(w.t, `tl.set('#r${i}', {visibility:'visible'}, @);`);
      at(w.t, `tl.fromTo('#r${i}', {y:500, rotation:${dir * 9}, opacity:0}, {y:0, rotation:${dir * 1.5}, opacity:1, duration:.38, ease:'back.out(1.4)'}, @);`);
      at(w.t + 0.35, `tl.fromTo('#rm${i}', {backgroundSize:'0% 100%'}, {backgroundSize:'100% 100%', duration:${f2(Math.min(1.1, (w.fim - w.t) * 0.4))}, ease:'power1.inOut'}, @);`);
      at(w.t + 0.4, `tl.to('#r${i}', {scale:1.03, duration:${f2(Math.max(0.3, w.fim - w.t - 0.55))}, ease:'none'}, @);`);
      at(w.fim - 0.12, `tl.to('#r${i}', {opacity:0, duration:.12}, @);`);
      at(w.fim, `tl.set('#r${i}', {visibility:'hidden'}, @);`);
      batidas.push(w.t + 0.1);
    });
    if (recs.length) return;
    const ditas = d.palavras.filter(p => p.bloco === bi);
    const entra = bi === 0 ? Math.max(b.ini, FIM_GANCHO) : b.ini + 0.05;
    // a frase que está sendo dita num instante (para usar o destaque que a IA escreveu para ela)
    const frases = (b.frases && b.frases.length ? b.frases : [{ ini: 0, fim: b.segundos || (b.fim - b.ini) }]);
    const fraseEm = t => { const r = t - b.ini; const j = frases.findIndex(f => r >= f.ini - 0.05 && r < f.fim); return j < 0 ? frases.length - 1 : j; };
    const janelas = [];
    const inicios = [];
    for (let t = entra + 2.0; t < b.fim - 1.0; t += JANELA) inicios.push(t);
    const D = (b.destaques || []).length;
    for (const [k, t] of inicios.entries()) {
      const fim = Math.min(t + JANELA, b.fim - 0.1);
      // os destaques da IA são espalhados pelo bloco, na ordem: a voz às vezes junta o bloco inteiro numa "frase" só,
      // e escolher pela frase deixava o 1º destaque 8 s na tela (prévia de 01/12)
      const porFrase = frases.length >= D ? fraseEm(t + 0.3) : -1;
      const daIA = D ? b.destaques[porFrase >= 0 && new Set(inicios.map(x => fraseEm(x + 0.3))).size > 1 ? Math.min(D - 1, porFrase) : Math.min(D - 1, Math.floor(k * D / inicios.length))] : '';
      const chave = String(daIA || palavraChave(ditas.filter(p => p.ini >= t - 0.2 && p.ini < fim).map(p => p.p).join(' '))).toUpperCase().trim();
      if (!chave || (b.tela && String(b.tela).toUpperCase() === chave)) continue;
      const ult = janelas[janelas.length - 1];
      if (ult && ult.chave === chave) { ult.fim = fim; continue; }   // mesmo destaque: fica na tela, sem piscar
      janelas.push({ t, fim, chave });
    }
    // o último destaque fica até o bote (antes sobrava ~2 s só com o número pequeno no topo)
    if (janelas.length) janelas[janelas.length - 1].fim = Math.max(janelas[janelas.length - 1].fim, b.fim - 0.35);
    janelas.forEach((w, k) => {
      if (k === 0) at(w.t, `tl.to('#w${bi}', {y:-${sobe ? 20 : 210}, scale:.5, duration:.35, ease:'power3.inOut'}, @);`);
      const i = nk++;
      chavesHtml += `<div class="chave" id="k${i}"><span class="kbox"><span class="marca" id="km${i}"></span><span class="ktx" id="kt${i}" style="font-size:${pxChave(w.chave)}px">${esc(w.chave)}</span></span></div>`;
      at(w.t + 0.05, `tl.set('#k${i}', {visibility:'visible'}, @);`);
      at(w.t + 0.05, `tl.fromTo('#km${i}', {scaleX:0}, {scaleX:1, duration:.22, ease:'power3.out'}, @);`);
      at(w.t + 0.12, `tl.fromTo('#kt${i}', {y:40, opacity:0}, {y:0, opacity:1, duration:.2, ease:'back.out(2)'}, @);`);
      at(w.t + 0.3, `tl.to('#k${i}', {scale:1.06, duration:${f2(Math.max(0.3, w.fim - w.t - 0.45))}, ease:'none'}, @);`);
      at(w.fim - 0.12, `tl.to('#k${i}', {opacity:0, duration:.12}, @);`);
      at(w.fim, `tl.set('#k${i}', {visibility:'hidden'}, @);`);
      batidas.push(w.t + 0.1);
    });
  });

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
    // a cobra vem junto com a faixa e dá o bote para frente quando ela cobre a tela
    at(b - 0.3, `tl.set('#cobra', {visibility:'visible', x:-1100, y:120, scale:.8, rotation:8, opacity:1}, @);`);
    at(b - 0.3, `tl.to('#cobra', {x:-120, y:0, rotation:0, duration:.24, ease:'power4.in'}, @);`);
    at(b - 0.06, `tl.to('#cobra', {x:160, scale:1.25, duration:.1, ease:'expo.out'}, @);`);
    at(b, `tl.to('#faixa', {x:1900, duration:.28, ease:'power4.out'}, @);`);
    at(b + 0.04, `tl.to('#cobra', {x:1300, duration:.26, ease:'power4.in'}, @);`);
    at(b + 0.3, `tl.set('#faixa', {visibility:'hidden'}, @);`);
    at(b + 0.3, `tl.set('#cobra', {visibility:'hidden'}, @);`);
  });

  // ---- gancho no 1º segundo
  let ganchoHtml = '';
  if (d.gancho) {
    const ws = d.gancho.split(/\s+/);
    ganchoHtml = `<div class="gancho" id="g" style="visibility:visible;font-size:${pxGancho(d.gancho)}px">` + ws.map((w, j) => `<span id="g${j}" class="gw${j === ws.length - 1 ? ' am' : ''}">${esc(w)}</span>`).join(' ') + '</div>';
    at(0, `tl.set('#g', {visibility:'visible'}, @);`);
    // 28/12/2026: o título inteiro já está no 1º quadro (é a capa no TikTok e no Shorts, e o que segura o dedo); as palavras só batem
    ws.forEach((w, j) => at(0.04 + j * 0.065, `tl.fromTo('#g${j}', {scale:.9}, {scale:1, duration:.18, ease:'back.out(3)'}, @);`));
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
  filter:${d.cenaLivre ? 'none' : d.fundoEstilo ? 'brightness(.78)' : 'grayscale(1) contrast(1.1) brightness(.8) blur(1px)'}; }
.veu { position:absolute; inset:0; opacity:${d.cenaLivre ? .6 : 1}; background:radial-gradient(circle at 50% 48%, rgba(12,12,12,.2) 0%, rgba(12,12,12,.6) 62%, rgba(12,12,12,.93) 100%); }
#grade { position:absolute; left:0; top:0; width:${L}px; height:${A + 540}px;
  background-image:linear-gradient(rgba(255,255,255,.06) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,.06) 2px, transparent 2px);
  background-size:135px 135px; }
.nf { position:absolute; font-family:'Anton'; white-space:nowrap; line-height:1; color:transparent; -webkit-text-stroke:3px rgba(254,201,1,.11); text-transform:uppercase; }
#graf { position:absolute; left:90px; right:90px; top:1080px; height:700px; display:flex; align-items:flex-end; justify-content:center; gap:60px; opacity:.78; }
#graf .col { display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%; }
#graf .vl { font-family:'Anton'; font-size:58px; color:#9A9A9A; margin-bottom:16px; opacity:0; white-space:nowrap; }
#graf .bar { width:100%; background:#5A5A5A; transform-origin:50% 100%; transform:scaleY(0); }
#grao { position:absolute; left:-200px; top:-200px; width:${L + 400}px; height:${A + 400}px; background:url("${GRAO}"); opacity:.13; mix-blend-mode:screen; }
.topo { position:absolute; left:80px; right:80px; top:150px; display:flex; justify-content:space-between; align-items:center; }
.tarja { background:var(--am); color:var(--pr); font-family:'Anton'; font-size:42px; letter-spacing:2px; padding:12px 28px 8px; text-transform:uppercase; }
.arroba { font-family:'Anton'; font-size:36px; color:var(--am); letter-spacing:2px; }
.fonte { position:absolute; left:80px; right:80px; top:228px; font-size:21px; color:#9a9a9a; line-height:1.35; }
#barra { position:absolute; left:0; top:0; height:12px; width:0; background:var(--am); }
.cena { position:absolute; inset:0; visibility:hidden; }
.tw { position:absolute; left:0; right:0; top:${-sobe}px; height:${A}px; transform-origin:50% 30%; }
.tela { position:absolute; left:60px; right:60px; top:600px; text-align:center; font-family:'Anton'; line-height:.92; text-transform:uppercase;
  letter-spacing:-1px; text-shadow:0 10px 40px rgba(0,0,0,.6); }
.am { color:var(--am); }
.chave { position:absolute; left:60px; right:60px; top:${780 - sobe}px; text-align:center; visibility:hidden; }
.chave .kbox { position:relative; display:inline-block; max-width:960px; }
.chave .marca { position:absolute; left:0; right:0; top:-6px; bottom:-10px; background:var(--am); transform-origin:0 50%; }
.chave .ktx { position:relative; display:block; font-family:'Anton'; color:var(--pr); line-height:1.02; text-transform:uppercase; padding:14px 30px 6px; }
.rec { position:absolute; left:70px; right:70px; top:${590 - sobe}px; height:660px; display:flex; align-items:center; visibility:hidden; }
.papel { width:100%; background:#F4F0E4; color:#141414; padding:38px 46px 42px; box-shadow:0 26px 70px rgba(0,0,0,.65); }
.rtopo { display:flex; justify-content:space-between; align-items:baseline; gap:24px; border-bottom:5px solid #141414; padding-bottom:14px; margin-bottom:28px; }
.rv { font-weight:800; font-size:44px; line-height:1.05; } .rd { font-size:32px; color:#555; white-space:nowrap; }
.rt { font-weight:700; line-height:1.28; }
.rm { background:linear-gradient(#FEC901,#FEC901) no-repeat 0 0 / 0% 100%; -webkit-box-decoration-break:slice; padding:2px 4px; }
.ra { margin-top:24px; font-size:36px; color:#444; }
.gancho { position:absolute; left:70px; right:70px; top:${560 - sobe}px; text-align:center; font-family:'Anton'; line-height:1.02; text-transform:uppercase; visibility:hidden; }
.gancho span { display:inline-block; }
.leg { position:absolute; left:50px; right:50px; top:1290px; text-align:center; font-family:'Anton'; font-size:100px; line-height:1.05; text-transform:uppercase; visibility:hidden; }
.w { position:relative; display:inline-block; margin:0 .13em; }
.w .b { color:transparent; }   /* a palavra só aparece quando é dita: nada de texto "fantasma" */
.w .y { position:absolute; left:0; top:0; color:#fff; opacity:0; text-shadow:0 6px 24px rgba(0,0,0,.7); }
.w.am .y { color:var(--am); }
.cartao { background:var(--am); }
.cartao .cta { position:absolute; left:60px; right:60px; top:760px; text-align:center; font-family:'Anton'; color:var(--pr); text-transform:uppercase; line-height:.95; }
.cartao .logo-cf { position:absolute; left:50%; top:430px; width:240px; margin-left:-120px; filter:brightness(0); }
.cartao .arroba-cf { position:absolute; left:0; right:0; top:1180px; text-align:center; font-family:'Anton'; font-size:64px; color:var(--pr); letter-spacing:2px; }
#faixa { position:absolute; left:-400px; top:-500px; width:1900px; height:2900px; background:var(--am); transform:rotate(-14deg); visibility:hidden; }
#cobra { position:absolute; left:50%; top:50%; width:760px; height:500px; margin:-250px 0 0 -380px; visibility:hidden; }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${f2(T)}" data-width="${L}" data-height="${A}">
  <audio id="audio" src="${d.audio}" data-start="0" data-duration="${f2(T)}" data-track-index="1"></audio>
  ${fundosHtml}
  ${graficoHtml}
  <div class="veu"></div>
  <div id="grao"></div>
  ${ganchoHtml}
  ${telasHtml}
  ${chavesHtml}
  ${recHtml}
  ${legHtml}
  <div class="topo"><span class="tarja">${esc(d.tarja)}</span><span class="arroba">@jararacacorp</span></div>
  <div class="fonte">${esc(d.rodape)}</div>
  ${finalHtml}
  <div id="faixa"></div>
  ${COBRA}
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
  const cartao = arte.cartaoNoReel();   // v13.0: sem cartão, o Reel termina na punchline
  const roteiro = arte.comCtaFixo(k.roteiro || [], { cartao }).filter(b => String(b.fala || '').trim());
  if (!roteiro.length) throw new Error('a pauta não tem roteiro para virar Reel');

  log('reel hyperframes: narrando ' + roteiro.length + ' bloco(s)');
  const narr = await narrarRoteiro(roteiro.map(b => String(b.fala).trim()), dir, o.cfg || {});
  const vozes = narr.audios;
  let t0 = 0;
  const blocos = roteiro.map((b, i) => { const ini = t0; t0 += vozes[i].segundos + RESPIRO;
    return { ini, fim: t0, tela: b.tela || '', fala: String(b.fala).trim(), frases: vozes[i].frases, segundos: vozes[i].segundos, final: cartao && i === roteiro.length - 1,
      destaques: Array.isArray(b.destaques) ? b.destaques.map(x => String(x || '').trim()).filter(Boolean) : [], busca: String(b.busca || '').trim(),
      recortes: Array.isArray(b.recortes) ? b.recortes : [] }; });
  const total = t0;
  // ---- revisor (v12.0): conserta antes de montar; nada aqui derruba o vídeo
  const revisor = require('./revisor');
  const revisao = [];
  let gancho = String(k.gancho || '').trim();
  try { const r = await revisor.revisarTextos(gancho, blocos); gancho = r.gancho; r.feitas.forEach(f => revisao.push('grafia ' + f)); }
  catch (e) { log('revisor: texto da tela sem revisão (' + e.message + ')'); }
  const cortes = reel2.linhaDoTempo(roteiro, vozes).map(c => ({ ini: c.ini, dur: c.dur, bloco: c.bloco, legenda: c.legenda, primeiro: c.primeiro }));
  const medidas = medirPalavras(vozes, blocos.map(b => b.fala), dir);
  const semCartao = blocos.filter(b => !b.final);
  const palavras = palavrasNoTempo(semCartao, medidas && medidas.slice(0, semCartao.length));

  // v13.3: com número na tela, o fundo é a animação de números/gráfico (sem vídeo do Pixabay)
  const grafico = escolherFundo(blocos, o.fundo || pauta.reel_fundo || (o.cfg || {}).reel_fundo || require('./arte').lerConfig().reel_fundo || 'auto');
  if (grafico) log('reel hyperframes: fundo animado (' + grafico.modo + ': ' + grafico.numeros.map(x => x.rotulo).join(', ') + ')');
  // fundo de cada bloco pela busca que a IA escreveu para ele (o 3% de imposto saía com um sofá); bloco sem busca,
  // ou cuja busca não achou nada, usa os clipes gerais da pauta
  const gerais = grafico ? [] : await buscarVideos(pauta, path.join(dir, 'fundos'), Math.min(4, cortes.length), {});
  const usados = new Set(gerais.map(f => f.url));
  const doBloco = [];
  for (const [i, b] of blocos.entries()) {
    if (grafico || b.final || !b.busca) { doBloco.push([]); continue; }
    const n = Math.min(2, cortes.filter(c => c.bloco === i).length);
    const achados = await buscarVideos(pauta, path.join(dir, 'fundos-b' + (i + 1)), n, { termos: [b.busca], evitar: usados }).catch(() => []);
    achados.forEach(f => usados.add(f.url));
    doBloco.push(achados);
  }
  let nTroca = 0;
  const buscarOutro = (b, evitar) => buscarVideos(pauta, path.join(dir, 'fundos-r' + (++nTroca)), 1, { termos: [b.busca || ''].filter(Boolean), evitar });
  if (!grafico) try {
    revisao.push(...await revisor.revisarFundos(blocos, doBloco, buscarOutro, dir, usados));
    // os gerais (bloco sem busca própria) também passam pela IA, contra o título da pauta; reprovado sai do rodízio
    const titulo = { fala: ((pauta.pauta || {}).titulo_curto || '') + '. ' + ((pauta.pauta || {}).noticia || {}).titulo, tela: '' };
    const lista = [gerais.slice()];
    revisao.push(...await revisor.revisarFundos([titulo], lista, async () => [], dir, usados, () => 'geral'));
    gerais.splice(0, gerais.length, ...lista[0]);
  } catch (e) {
    // sem conferência, sem imagem (28/12/2026): nenhum clipe entra; o Reel sai com o fundo escuro da marca
    log('revisor: fundos sem conferência (' + e.message + '): saem todos'); gerais.length = 0; doBloco.forEach(l => { l.length = 0; });
  }
  const fundos = gerais.concat(...doBloco);
  // estilo visual (24/12/2026, robo/estilos.js): os clipes do fundo são redesenhados (jornal, cordel, papel 3D...), sem repetir os últimos.
  // Roda depois do revisor de fundos, que confere o clipe original. Falhou? Ficam os clipes naturais.
  if (fundos.length) {
    const est = require('./estilos'), cfgE = require('./arte').lerConfig(), texto = [gancho].concat(blocos.map(b => b.fala)).join(' ');
    const itens = fundos.map(f => ({ arquivo: f.arquivo, video: /\.(mp4|webm|mov)$/i.test(f.arquivo), assunto: f.termo || '' }));
    fundos.forEach((f, i) => { const n = doBloco.findIndex(l => l.includes(f)); Object.assign(itens[i], { fala: n < 0 ? gancho : blocos[n].fala, tela: n < 0 ? gancho : blocos[n].tela }); });   // os estilos que criam a cena partem da fala
    const quer = pauta.estilo_reel && (cfgE.estilos || {}).ativo !== false ? pauta.estilo_reel
      : est.escolher(cfgE, { id: pauta.id, texto, usados: est.usadosNasPautas(path.join(raiz, 'pautas'), pauta.id, 'estilo_reel') });
    pauta.estilo_reel = await est.estilizarFotos(itens, quer, dir, { id: pauta.id, texto, abrirNavegador: require('./arte').abrirChrome, log, cfg: cfgE, ia: (sistema, pedido, esquema) => require('./revisor').perguntar(sistema, [{ text: pedido }], esquema) });
    if (est.CATALOGO[pauta.estilo_reel].cria) fundos.forEach(f => { f.credito = ''; });   // a cena é desenhada: o vídeo do banco não aparece
    try {
      if (pauta.estilo_reel !== 'natural') {
        const clipes = itens.map((x, i) => est.clipeDaSequencia(x, path.join(dir, 'fundo-estilo-' + (i + 1) + '.mp4')));
        fundos.forEach((f, i) => { f.arquivo = clipes[i]; });   // só troca quando todos deram certo
      }
    } catch (e) { log('estilo: clipe falhou (' + e.message + '), ficam os naturais'); pauta.estilo_reel = 'natural'; }
  }
  const nomeDe = new Map();
  fundos.forEach((f, i) => { const n = 'assets/fundo-' + (i + 1) + path.extname(f.arquivo || '.mp4'); fs.copyFileSync(f.arquivo, path.join(proj, n)); nomeDe.set(f, n); });
  // um fundo por corte: o do bloco (alternando entre os 2), senão o geral (em rodízio)
  let rodizio = 0;
  const nomes = cortes.map(c => {
    const proprios = doBloco[c.bloco] || [];
    if (proprios.length) return nomeDe.get(proprios[cortes.filter(x => x.bloco === c.bloco && x.ini < c.ini).length % proprios.length]);
    return gerais.length ? nomeDe.get(gerais[rodizio++ % gerais.length]) : '';
  });
  log('reel hyperframes: fundos por bloco — ' + blocos.map((b, i) => (b.busca || '—') + ' (' + (doBloco[i] || []).length + ')').join(' | '));
  const creditos = [...new Set(fundos.map(f => f.credito).filter(Boolean))];
  const rodape = arte.rodapeDe(pauta) + (creditos.length ? ' · Vídeos: ' + creditos.slice(0, 2).join(', ') : '');

  const { html, sons } = montarComposicao({ total, blocos, cortes, palavras, fundos: nomes, fundoEstilo: !!nomes.length && !!pauta.estilo_reel && pauta.estilo_reel !== 'natural',
    cenaLivre: !!nomes.length && !!(require('./estilos').CATALOGO[pauta.estilo_reel] || {}).cria, rodape, grafico, ganchoFim: fimDoGancho(gancho, palavras),
    tarja: (pauta.pauta && pauta.pauta.tema_manual) || (pauta.especial ? 'Quanto custa?' : 'Jararaca'),
    gancho, fontesCss: require('./fontes').fontesCss(),
    logo: 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'templates', 'img', 'icone-amarelo.png')).toString('base64'),
    audio: 'assets/audio.m4a' });

  // trilha + efeitos casados com a coreografia (whoosh no bote, tum em cada entrada)
  const pedido = path.join(dir, 'pedido-trilha.json');
  fs.writeFileSync(pedido, JSON.stringify({ pasta: dir, segundos: total, semente: Number(String(pauta.id).replace(/\D/g, '').slice(-4)) || 7, cortes: sons.botes, numeros: sons.batidas }));
  execFileSync('python3', [path.join(__dirname, '..', 'ferramentas', 'trilha.py'), pedido], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 120000 });
  const daBiblioteca = require('./trilhas').acharTrilha();
  const trilha = daBiblioteca ? daBiblioteca.caminho : path.join(dir, 'trilha.wav');
  mixarAudio(vozes, trilha, path.join(dir, 'efeitos.wav'), total, path.join(proj, 'assets', 'audio.m4a'));

  let cena = html;
  fs.writeFileSync(path.join(proj, 'index.html'), cena);
  fs.writeFileSync(path.join(proj, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' }, media: { autoProxy: true } }, null, 2));
  try {
    const r = revisor.encolher(cena, await revisor.medirTextos(proj));
    if (r.feitas.length) { cena = r.html; fs.writeFileSync(path.join(proj, 'index.html'), cena); revisao.push(...r.feitas); }
  } catch (e) { log('revisor: textos sem medida (' + e.message + ')'); }
  const saida = path.join(dir, 'reel.mp4');
  renderizarProjeto(proj, dir, saida, total);
  try {
    const v = await revisor.legivel(saida, total, dir);
    if (!v.legivel) {
      log('revisor: leitura difícil — ' + v.problemas.join(' | ') + ' — montando de novo com o fundo mais escuro');
      cena = cena.replace('brightness(.8)', 'brightness(.5)').replace('rgba(12,12,12,.2) 0%', 'rgba(12,12,12,.5) 0%');
      fs.writeFileSync(path.join(proj, 'index.html'), cena);
      renderizarProjeto(proj, dir, saida, total);
      revisao.push('fundo escurecido e vídeo montado de novo (' + (v.problemas[0] || 'leitura difícil') + ')');
    }
  } catch (e) { log('revisor: vídeo pronto sem conferência (' + e.message + ')'); }
  log('revisor: ' + (revisao.length ? revisao.join(' · ') : 'nada a consertar'));
  const mb = fs.statSync(saida).size / 1048576;
  log('reel hyperframes pronto: ' + total.toFixed(1) + ' s, ' + mb.toFixed(1) + ' MB');
  return { arquivo: saida, segundos: total, trechos: cortes.length, estilo: 'hyperframes', voz: narr.motor, revisao,
    fundos: fundos.map(f => ({ credito: f.credito, pagina: f.pagina || '' })), fundo_animado: grafico ? grafico.modo : '',
    trilha: daBiblioteca ? daBiblioteca.info : { titulo: 'composta pelo robô', licenca: 'própria' } };
}

// render + recompressão. O render sai em qualidade máxima (~4 MB/s com fundo em vídeo): 98 MB num Reel de 24 s, e o
// Telegram só aceita 50. Recomprime como o Reel dinâmico: teto de 5 Mbps (o Instagram recomenda ~5 e recomprime de todo jeito).
function renderizarProjeto(proj, dir, saida, total) {
  const bruto = path.join(dir, 'reel-bruto.mp4');
  log('reel hyperframes: renderizando ' + total.toFixed(1) + ' s');
  execFileSync(garantirHyperframes(), ['render', '-o', bruto], { cwd: proj, stdio: 'inherit', timeout: 1800000,
    env: Object.assign({}, process.env, { HYPERFRAMES_SKIP_SKILLS: '1' }), shell: process.platform === 'win32' });
  ff(['-i', bruto, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-maxrate', '5M', '-bufsize', '10M', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', '-movflags', '+faststart', saida], 600);
  log('reel hyperframes: ' + (fs.statSync(bruto).size / 1048576).toFixed(0) + ' MB → ' + (fs.statSync(saida).size / 1048576).toFixed(1) + ' MB');
  fs.rmSync(bruto, { force: true });
}

// o que o revisor consertou, numa linha para o Telegram
const resumoRevisao = r => '🔎 Revisor: ' + (r.revisao && r.revisao.length ? r.revisao.slice(0, 4).join(' · ') + (r.revisao.length > 4 ? ' · +' + (r.revisao.length - 4) : '') : 'nada a consertar');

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
    form.append('caption', ('🧪 ' + id + ' · PRÉVIA do Reel novo (HyperFrames) — não publica nada\n🎙️ ' + r.voz + ' · ' + Math.round(r.segundos) + ' s\n' + resumoRevisao(r)).slice(0, 1000));
    form.append('video', new Blob([fs.readFileSync(r.arquivo)], { type: 'video/mp4' }), 'previa.mp4');
    const j = await (await fetch('https://api.telegram.org/bot' + t + '/sendVideo', { method: 'POST', body: form })).json();
    log('prévia no Telegram: ' + (j.ok ? 'enviada' : j.description));
  } else if (t && chat) log('⚠️ prévia NÃO enviada ao Telegram: ' + (fs.statSync(r.arquivo).size / 1048576).toFixed(0) + ' MB (o limite é 50 MB) — baixe em Artifacts');
  console.log(r.arquivo);
}

if (require.main === module) previa(process.argv[2]).catch(e => { console.error(e); process.exit(1); });
module.exports = { planoGrafico, escolherFundo, valorComUnidade, gerarReelHyperframes, resumoRevisao, montarComposicao, janelasDeRecorte, palavrasNoTempo, trechosDeLegenda, numeroDe, palavraChave, fimDoGancho,
  medirPalavras, mixarAudio, renderizarProjeto, GSAP, RESPIRO };   // os cinco últimos também servem ao Reel 3D (reel3d.js)
