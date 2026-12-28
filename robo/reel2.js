// 🐍 Reel dinâmico — v8.0 (estilo "segura mais")
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const log = (...a) => console.log(new Date().toISOString(), ...a);
let L = 1080, A = 1920;            // vertical (Reel); o vídeo longo do YouTube troca para 1280×720
let H = false;                      // horizontal?
const FPS = 30;
const escala = () => (H ? 0.62 : 1);
function definirFormato(horizontal) { H = !!horizontal; L = H ? 1280 : 1080; A = H ? 720 : 1920; }
const RESPIRO = 0.45;          // silêncio no fim de cada bloco (igual ao reel.js)
const MIN_CORTE = 1.0;         // corte mais curto que isso emenda no anterior
const ff = (args, s) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args),
  { stdio: ['ignore', 'ignore', 'pipe'], timeout: (s || 300) * 1000 });
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------------------------------------------------------------- linha do tempo (pura, testável)
// roteiro: [{fala, tela}] · vozes: [{segundos, frases: [{texto, ini, fim}]}]
// devolve cortes [{bloco, ini (no vídeo), dur, legenda, primeiro (1º corte do bloco), final (último bloco)}]
function linhaDoTempo(roteiro, vozes, comFinal) {
  const comCartao = comFinal !== false;   // false: sem cartão final (o último bloco é a punchline, v13.0)
  const cortes = []; let t0 = 0;
  roteiro.forEach((b, i) => {
    const v = vozes[i];
    const total = v.segundos + RESPIRO;
    const frases = (v.frases && v.frases.length ? v.frases : [{ texto: b.fala, ini: 0, fim: v.segundos }]);
    let doBloco = frases.map((f, j) => ({ ini: j === 0 ? 0 : f.ini, legenda: f.texto }));
    // emenda corte curto demais no anterior (a legenda junta as duas frases)
    const fins = doBloco.map((c, j) => (j + 1 < doBloco.length ? doBloco[j + 1].ini : total));
    const juntos = [];
    doBloco.forEach((c, j) => {
      const dur = fins[j] - c.ini;
      if (juntos.length && dur < MIN_CORTE) juntos[juntos.length - 1].legenda += ' ' + c.legenda;
      else juntos.push(Object.assign({}, c));
    });
    juntos.forEach((c, j) => {
      const fim = j + 1 < juntos.length ? juntos[j + 1].ini : total;
      cortes.push({ bloco: i, ini: +(t0 + c.ini).toFixed(3), dur: +(fim - c.ini).toFixed(3), legenda: c.legenda,
        tela: b.tela || '', primeiro: j === 0, final: comCartao && i === roteiro.length - 1 });
    });
    t0 += total;
  });
  return cortes;
}

// número da tela que vai "contar": "45 VOTOS", "R$ 6,2 MIL", "15%" (puro, testável)
function numeroDaTela(tela) {
  const m = String(tela || '').match(/(R\$\s?)?(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?/);
  if (!m) return null;
  const inteiro = Number(m[2].replace(/\./g, ''));
  const casas = m[3] ? m[3].length - 1 : 0;
  const valor = inteiro + (m[3] ? Number('0.' + m[3].slice(1)) : 0);
  return { token: m[0], prefixo: m[1] || '', valor, casas, milhar: /\./.test(m[2]) };
}
// o número no meio da contagem, no mesmo formato do original (pt-BR)
function formatarContagem(n, p) {
  const v = p.valor * p.fracao;
  let s = v.toLocaleString('pt-BR', { minimumFractionDigits: n.casas, maximumFractionDigits: n.casas, useGrouping: n.milhar });
  return n.prefixo + s;
}

// legenda com destaque: números, "você" e palavras que também estão na tela ficam em amarelo
function legendaHtml(texto, tela) {
  const daTela = new Set(norm(tela).split(/[^a-z0-9]+/).filter(w => w.length >= 4));
  return String(texto || '').split(/(\s+)/).map(w => {
    const n = norm(w).replace(/[^a-z0-9$%]/g, '');
    const destaque = /\d/.test(w) || /^r\$/.test(n) || n === 'voce' || n === 'seu' || n === 'sua' || daTela.has(n);
    return destaque && w.trim() ? '<span class="amarelo">' + esc(w) + '</span>' : esc(w);
  }).join('');
}

// tamanho da letra da tela conforme o comprimento
const pxTela = t => { const n = String(t || '').length; return n <= 12 ? 170 : n <= 20 ? 146 : n <= 30 ? 120 : 100; };

// ---------------------------------------------------------------- página das camadas (texto transparente)
function paginaCamada(pauta, rodape) {
  const BASE = require('./fontes').baseCss();   // fontes embutidas
  const logo = f => 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'templates', 'img', f)).toString('base64');
  const tarja = (pauta.pauta && pauta.pauta.tema_manual) || 'Jararaca';
  return '<!doctype html><meta charset="utf-8"><style>' + BASE + `
html,body{background:transparent!important;margin:0}
.q{position:relative;width:${L}px;height:${A}px;overflow:hidden;font-family:'Archivo',sans-serif;color:#fff}
.topo{position:absolute;top:150px;left:80px;right:80px;display:flex;justify-content:space-between;align-items:center}
.topo .tarja{font-size:34px;padding:10px 22px 8px 22px}
.marca{display:flex;align-items:center;gap:12px;font-family:'Anton';font-size:32px;color:#FEC901;letter-spacing:2px}
.marca img{height:46px}
.fonte{position:absolute;top:228px;left:80px;right:80px;font-size:24px;color:rgba(255,255,255,.72);text-shadow:0 2px 8px #000}
.tela{position:absolute;left:80px;right:80px;top:470px;font-family:'Anton';line-height:.96;text-transform:uppercase;
  letter-spacing:-1px;transform-origin:0 50%;text-shadow:0 8px 40px rgba(0,0,0,.7)}
.leg{position:absolute;left:60px;right:60px;top:1080px;text-align:center;transform-origin:50% 0}
.leg span.caixa{display:inline;background:rgba(10,10,10,.78);padding:12px 22px;border-radius:12px;font-weight:700;font-size:56px;
  line-height:1.42;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.final{position:absolute;inset:0;background:#FEC901;color:#0C0C0C;display:none;flex-direction:column;justify-content:center;
  padding:0 90px 300px 90px;transform-origin:50% 50%}
.final h1{font-family:'Anton';font-size:170px;line-height:.95;margin:0;text-transform:uppercase}
.final p{font-size:58px;font-weight:700;line-height:1.3;margin:40px 0 0 0}
.final .marca{color:#0C0C0C;margin-top:70px;font-size:44px}.final .marca img{height:64px}
.amarelo{color:#FEC901}
${H ? `
.topo{top:34px;left:48px;right:48px}.topo .tarja{font-size:22px;padding:7px 14px 5px 14px}
.marca{font-size:22px;gap:8px}.marca img{height:30px}
.fonte{top:80px;left:48px;right:48px;font-size:15px}
.tela{left:60px;right:60px;top:140px}
.leg{left:60px;right:60px;top:470px}
.leg span.caixa{font-size:34px;padding:8px 14px;border-radius:8px}
.final{padding:0 80px}.final h1{font-size:110px}.final p{font-size:36px;margin-top:24px}
.final .marca{margin-top:40px;font-size:30px}.final .marca img{height:44px}` : ''}</style>
<div class="q">
 <div class="topo"><span class="tarja">${esc(tarja)}</span><span class="marca"><img src="${logo('icone-amarelo.png')}">@jararacacorp</span></div>
 <div class="fonte">${esc(rodape)}</div>
 <h1 class="tela" id="tela"></h1>
 <div class="leg" id="leg"></div>
 <div class="final" id="final"><h1 id="fh"></h1><p id="fp"></p><span class="marca"><img src="${logo('icone-preto.png')}">@jararacacorp</span></div>
</div>
<script>
// um quadro da animação: escala/opacidade do texto da tela e da legenda, e o número da contagem
window.quadro = function (q) {
  const tela = document.getElementById('tela'), leg = document.getElementById('leg'), fin = document.getElementById('final');
  const topo = document.querySelector('.topo'), fonte = document.querySelector('.fonte');
  if (q.final) {
    fin.style.display = 'flex'; topo.style.display = fonte.style.display = 'none'; tela.style.display = leg.style.display = 'none';
    document.getElementById('fh').textContent = q.tela; document.getElementById('fp').textContent = q.legenda;
    fin.style.transform = 'scale(' + q.sTela + ')'; fin.style.opacity = q.oTela; return;
  }
  fin.style.display = 'none'; topo.style.display = 'flex'; fonte.style.display = 'block'; tela.style.display = leg.style.display = 'block';
  tela.innerHTML = q.telaHtml; tela.style.fontSize = q.px + 'px';
  tela.style.transform = 'scale(' + q.sTela + ')'; tela.style.opacity = q.oTela;
  leg.innerHTML = '<span class="caixa">' + q.legHtml + '</span>';
  leg.style.transform = 'scale(' + q.sLeg + ') translateY(' + q.yLeg + 'px)'; leg.style.opacity = q.oLeg;
};
</script>`;
}

const saida = t => 1 - Math.pow(1 - t, 3);                       // desacelera no fim
const pop = t => (t < 1 ? 0.82 + 0.26 * saida(t) - 0.08 * Math.max(0, t - 0.7) / 0.3 : 1);  // passa um pouco e volta

// quadros de um corte: a animação de entrada (e a contagem), depois o último quadro fica parado
function quadrosDoCorte(c, n) {
  const qtd = c.primeiro ? (n ? 20 : 7) : 6;   // n só anima no 1º corte do bloco
  const out = [];
  for (let f = 0; f < qtd; f++) {
    const p = qtd === 1 ? 1 : f / (qtd - 1);
    const pTela = c.primeiro ? Math.min(1, p * (n ? 2.5 : 1)) : 1;     // com número, a tela entra rápido e o número conta
    let telaTxt = esc(c.tela);
    if (n) {
      const contagem = formatarContagem(n, { valor: n.valor, fracao: c.primeiro ? saida(p) : 1 });
      telaTxt = esc(c.tela).replace(esc(n.token), '<span class="amarelo">' + esc(contagem) + '</span>');
    }
    const pLeg = Math.min(1, p * (c.primeiro ? 1.4 : 1));
    out.push({ final: c.final, tela: c.tela, legenda: c.legenda, telaHtml: telaTxt, px: Math.round(pxTela(c.tela) * escala()),
      sTela: c.primeiro ? pop(pTela) : 1, oTela: c.primeiro ? Math.min(1, pTela * 3) : 1,
      legHtml: legendaHtml(c.legenda, c.tela), sLeg: 0.9 + 0.1 * saida(pLeg), yLeg: 30 * (1 - saida(pLeg)), oLeg: Math.min(1, pLeg * 2.5) });
  }
  return out;
}

async function renderizarCamadas(cortes, pauta, rodape, pasta) {
  const puppeteer = require('puppeteer-core');
  const chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  if (!chrome) throw new Error('Chrome não encontrado (defina CHROME_PATH)');
  const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--force-color-profile=srgb'] });
  const dirs = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: L, height: A });
    // espera a rede assentar (a folha de estilos do Google Fonts e os arquivos das fontes): só pedir a fonte pelo nome
    // não bastava — antes de a folha chegar, o navegador nem sabe que a fonte existe e a capa saía na fonte reserva
    await page.setContent(paginaCamada(pauta, rodape), { waitUntil: 'networkidle0', timeout: 20000 }).catch(() => {});
    await Promise.race([page.evaluate(() => Promise.all(['400 100px Anton', '400 40px Archivo', '700 40px Archivo']
      .map(f => document.fonts.load(f))).then(() => document.fonts.ready)), new Promise(x => setTimeout(x, 15000))]);
    for (let i = 0; i < cortes.length; i++) {
      const c = cortes[i];
      // o número fica amarelo em todos os cortes do bloco; só conta (e faz "tum") no primeiro
      const n = !c.final ? numeroDaTela(c.tela) : null;
      c.numero = !!n && c.primeiro;
      const dir = path.join(pasta, 'camada-' + String(i + 1).padStart(2, '0'));
      fs.mkdirSync(dir, { recursive: true });
      const qs = quadrosDoCorte(c, n);
      for (let f = 0; f < qs.length; f++) {
        await page.evaluate(q => window.quadro(q), qs[f]);
        await page.screenshot({ path: path.join(dir, String(f).padStart(3, '0') + '.png'), omitBackground: true, clip: { x: 0, y: 0, width: L, height: A } });
      }
      c.quadros = qs.length; dirs.push(dir);
    }
  } finally { await browser.close(); }
  return dirs;
}

// ---------------------------------------------------------------- vídeo de cada corte
// fundo: clipe (vídeo) → foto (imagem parada com movimento) → escuro. Por cima, a camada de texto.
function corteEmVideo(c, i, fundo, camada, destino) {
  const dur = Math.max(0.1, Number(c.dur) || 0.1);
  const entrada = [];
  if (fundo && fundo.video) {
    const folga = Math.max(0, (fundo.duracao || 0) - dur - 0.2);
    const ss = folga > 0 ? ((i * 2.7) % folga) : 0;              // cada corte pega um trecho diferente do clipe
    entrada.push('-ss', ss.toFixed(2), '-stream_loop', '-1', '-i', fundo.arquivo);
  } else if (fundo && fundo.imagem) entrada.push('-loop', '1', '-framerate', String(FPS), '-i', fundo.arquivo);
  else entrada.push('-f', 'lavfi', '-i', 'color=c=0x0C0C0C:s=' + L + 'x' + A + ':r=' + FPS);
  entrada.push('-framerate', String(FPS), '-i', path.join(camada, '%03d.png'));
  // movimento: o fundo desliza devagar (para um lado num corte, para o outro no seguinte)
  const lado = i % 2 === 0 ? 1 : -1;
  const fundoF = '[0:v]fps=' + FPS + ',scale=' + Math.round(L * 1.12) + ':' + Math.round(A * 1.12) + ':force_original_aspect_ratio=increase,'
    + 'crop=' + L + ':' + A + ":x='(in_w-" + L + ')/2+' + lado + '*(in_w-' + L + ")/2*(t/" + dur.toFixed(2) + ")':y='(in_h-" + A + ")/2',"
    + (c.final ? '' : 'hue=s=0,eq=brightness=-0.16:contrast=1.12,vignette=angle=PI/3.2,') + 'setsar=1[bg]';
  const filtro = fundoF + ';[1:v]tpad=stop_mode=clone:stop_duration=' + (dur + 1).toFixed(2) + '[ov];[bg][ov]overlay=0:0,format=yuv420p[v]';
  ff(entrada.concat(['-filter_complex', filtro, '-map', '[v]', '-t', dur.toFixed(3), '-an', '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', destino]), 180);
}

// ---------------------------------------------------------------- tudo junto
async function gerarReelDinamico(pauta, raiz, opcoes) {
  const arte = require('./arte');
  const { narrarRoteiro } = require('./voz');
  const { buscarVideos } = require('./fundo');
  const o = opcoes || {};
  definirFormato(o.horizontal);       // vídeo longo do YouTube: 1280×720
  require('./reel').prepararFerramentas('efeitos');   // numpy + soundfile para os efeitos (whoosh, tum)
  const dir = path.join(raiz, 'pautas', pauta.id + '-reel');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const k = pauta.conteudo || {};
  const cartao = H ? true : arte.cartaoNoReel();   // vídeo longo do YouTube mantém o cartão final
  const roteiro = arte.comCtaFixo(k.roteiro || [], { cartao }).filter(b => String(b.fala || '').trim());
  if (H && roteiro.length && !String(roteiro[0].capitulo || '').trim()) roteiro[0] = Object.assign({}, roteiro[0], { capitulo: 'Abertura' });   // o YouTube exige capítulo em 00:00
  if (!roteiro.length) throw new Error('a pauta não tem roteiro para virar Reel');
  // o último bloco é o CTA: na tela final entra o CTA da pauta (ou a tela do bloco)
  const ultimo = roteiro[roteiro.length - 1];

  log('reel dinâmico: narrando ' + roteiro.length + ' bloco(s)');
  const narr = await narrarRoteiro(roteiro.map(b => String(b.fala).trim()), dir, o.cfg || {});
  const vozes = narr.audios;
  log('reel dinâmico: voz ' + narr.motor);
  const cortes = linhaDoTempo(roteiro, vozes, cartao);
  // cartão final: com CTA fixo, só ele (sem frase embaixo); sem, a tela do bloco e o CTA da IA
  const fixo = require('./cta').ctaFixo();
  cortes.filter(c => c.final).forEach(c => { c.tela = fixo || ultimo.tela || 'Compartilhe'; c.legenda = fixo ? '' : (k.cta || c.legenda); c.primeiro = true; });
  // o bloco final vira um corte só (cartão amarelo do CTA)
  const semFinalRepetido = cortes.filter((c, i) => !c.final || !cortes[i - 1] || !cortes[i - 1].final);
  const fimFinal = cortes[cortes.length - 1].ini + cortes[cortes.length - 1].dur;
  const cf = semFinalRepetido.find(c => c.final);
  if (cf) cf.dur = +(fimFinal - cf.ini).toFixed(3);
  const lista = semFinalRepetido;
  const total = lista.reduce((s, c) => s + c.dur, 0);
  const totalSeg = Math.max(0.1, Number(total) || 0.1);
  log('reel dinâmico: ' + lista.length + ' cortes em ' + total.toFixed(1) + ' s');

  // fundos: clipes de vídeo; sem eles, a foto; sem foto, escuro
  let fundos = (await buscarVideos(pauta, dir, Math.min(H ? 12 : 6, lista.length), { horizontal: H })).map(v => Object.assign(v, { video: true }));
  // este Reel (reserva e vídeo longo) usava os clipes sem ninguém olhar; agora passam pela mesma conferência do outro, contra o
  // título da pauta. Reprovado ou sem conferência sai; sem nenhum, tenta a foto conferida e, por fim, o fundo escuro (28/12/2026)
  if (fundos.length) {
    try {
      const titulo = { fala: ((pauta.pauta || {}).titulo_curto || '') + '. ' + (((pauta.pauta || {}).noticia || {}).titulo || ''), tela: '' }, l = [fundos.slice()];
      await require('./revisor').revisarFundos([titulo], l, async () => [], dir, new Set(), () => 'geral');
      fundos = l[0];
    } catch (e) { log('reel dinâmico: clipes sem conferência (' + e.message + '): saem todos'); fundos = []; }
  }
  let foto = null;
  if (!fundos.length && !pauta.sem_foto) {
    try {
      foto = await require('./foto').buscarFotoDaPauta(pauta);   // v12.6: vários bancos + conferência
      if (foto && foto.dataUri) {
        const arq = path.join(dir, 'foto.jpg');
        fs.writeFileSync(arq, Buffer.from(foto.dataUri.split(',')[1], 'base64'));
        fundos = [{ imagem: true, arquivo: arq, credito: foto.credito }];
      }
    } catch (e) { log('reel sem foto de fundo:', e.message); }
  }
  const creditos = [...new Set(fundos.map(f => f.credito).filter(Boolean))];
  const rodape = arte.rodapeDe(pauta) + (creditos.length ? ' · ' + (fundos[0].video ? 'Vídeos: ' : '') + creditos.slice(0, 2).join(', ').replace(/^Foto: /, 'Foto: ') : '');

  log('reel dinâmico: desenhando as camadas de texto');
  const camadas = await renderizarCamadas(lista, pauta, rodape, dir);

  log('reel dinâmico: montando ' + lista.length + ' cortes');
  const partes = lista.map((c, i) => {
    const destino = path.join(dir, 'corte-' + String(i + 1).padStart(2, '0') + '.mp4');
    corteEmVideo(c, i, fundos.length ? fundos[i % fundos.length] : null, camadas[i], destino);
    return destino;
  });
  const listaTxt = path.join(dir, 'cortes.txt');
  fs.writeFileSync(listaTxt, partes.map(p => "file '" + path.resolve(p).replace(/'/g, "'\\''") + "'").join('\n') + '\n');
  const soVideo = path.join(dir, 'so-video.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', listaTxt, '-c', 'copy', soVideo], 120);

  // trilha e efeitos (whoosh nos cortes, tum nos números)
  const pedido = path.join(dir, 'pedido-trilha.json');
  fs.writeFileSync(pedido, JSON.stringify({ pasta: dir, segundos: total, semente: Number(String(pauta.id).replace(/\D/g, '').slice(-4)) || 7,
    cortes: lista.slice(1).map(c => c.ini), numeros: lista.filter(c => c.numero).map(c => c.ini + 0.62) }));
  execFileSync('python3', [path.join(__dirname, '..', 'ferramentas', 'trilha.py'), pedido], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 120000 });
  // trilha: sorteada da biblioteca do Openverse (domínio público); biblioteca vazia → a composta pelo robô
  const daBiblioteca = require('./trilhas').acharTrilha();
  const propria = daBiblioteca ? daBiblioteca.caminho : null;
  const trilha = propria || path.join(dir, 'trilha.wav');
  log('trilha: ' + (daBiblioteca ? daBiblioteca.info.titulo + ' (' + daBiblioteca.info.licenca + ')' : 'composta pelo robô (biblioteca vazia)'));

  // voz: os blocos em sequência, cada um com o respiro no fim
  const entradas = []; const fv = [];
  vozes.forEach((v, i) => { entradas.push('-i', v.arquivo); fv.push('[' + (i + 1) + ':a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=' + (v.segundos + RESPIRO).toFixed(3) + '[v' + i + ']'); });
  const nv = vozes.length;
  const iTr = nv + 1, iFx = nv + 2;
  const filtro = fv.join(';') + ';' + vozes.map((v, i) => '[v' + i + ']').join('') + 'concat=n=' + nv + ':v=0:a=1[voz];'
    + '[voz]asplit=2[vozA][vozB];'
    + '[' + iTr + ':a]aresample=44100,aformat=channel_layouts=stereo,' + 'atrim=0:' + totalSeg.toFixed(3) + ',afade=t=out:st=' + Math.max(0, totalSeg - 1.5).toFixed(2) + ':d=1.5,volume=0.30[mus];'
    + '[mus][vozB]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=400[musd];'
    + '[' + iFx + ':a]aresample=44100,aformat=channel_layouts=stereo,volume=0.55[fx];'
    + '[vozA][musd][fx]amix=inputs=3:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[a];'
    // barra de progresso: faixa amarela que entra pela esquerda ao longo do vídeo. Não usar drawbox: lá "t" é a
    // ESPESSURA (com t=fill vira um número enorme) e o FFmpeg estático de 02/12 recusa o valor — derrubou o vídeo longo.
    + 'color=c=0xFEC901:s=' + L + 'x' + (H ? 6 : 12) + ':r=' + FPS + ':d=' + totalSeg.toFixed(3) + '[barra];'
    + "[0:v][barra]overlay=x='-w+w*t/" + totalSeg.toFixed(3) + "':y=0:eof_action=pass[v]";
  const saidaMp4 = path.join(dir, 'reel.mp4');
  ff(['-i', soVideo].concat(entradas, ['-stream_loop', '-1', '-i', trilha, '-i', path.join(dir, 'efeitos.wav'), '-filter_complex', filtro,
    // teto de 5 Mbps: fundo de vídeo granulado estoura o tamanho (o Instagram recomenda ~5 Mbps e recomprime de todo jeito)
    // vídeo longo: 720p a até 1,2 Mbps (~50 MB em 8 min) — cabe no repositório de mídia e o YouTube recomprime
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', H ? '26' : '22', '-maxrate', H ? '1200k' : '5M', '-bufsize', H ? '2400k' : '10M', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', H ? '128k' : '160k', '-ar', '44100', '-t', totalSeg.toFixed(3), '-movflags', '+faststart', saidaMp4]), H ? 1200 : 300);
  const mb = fs.statSync(saidaMp4).size / 1048576;
  log('reel dinâmico pronto: ' + total.toFixed(1) + ' s, ' + lista.length + ' cortes, ' + mb.toFixed(1) + ' MB, fundo: '
    + (fundos.length ? (fundos[0].video ? fundos.length + ' vídeo(s)' : 'foto') : 'escuro'));
  // capítulos (vídeo longo): o 1º corte de cada bloco que abre capítulo → "00:00 Abertura" na descrição
  const capitulos = capitulosDe(roteiro, lista);
  const capa = H ? await desenharCapa(k, fundos, dir) : null;
  return { arquivo: saidaMp4, segundos: total, trechos: lista.length, capitulos, capa, foto: foto ? { credito: foto.credito, url: foto.url, livre: foto.livre || '' } : null,
    fundos: fundos.map(f => ({ credito: f.credito, pagina: f.pagina || '' })), estilo: 'dinamico', voz: narr.motor,
    trilha: daBiblioteca ? daBiblioteca.info : { titulo: 'composta pelo robô', licenca: 'própria' } };
}

// capítulos a partir dos cortes (puro, testável)
function capitulosDe(roteiro, cortes) {
  const out = [];
  roteiro.forEach((b, i) => {
    const titulo = String(b.capitulo || '').trim();
    const c = cortes.find(x => x.bloco === i);
    if (titulo && c) out.push({ ini: c.ini, titulo });
  });
  return out;
}
// "00:00 Abertura" … (puro, testável). O YouTube só ativa capítulos com 3 ou mais, o 1º em 00:00 e cada um com 10 s ou mais.
function marcadores(capitulos) {
  const fmt = s => { s = Math.floor(s); const m = Math.floor(s / 60); return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const ok = [];
  for (const c of capitulos) if (!ok.length || c.ini - ok[ok.length - 1].ini >= 10) ok.push(c);
  if (ok.length) ok[0] = Object.assign({}, ok[0], { ini: 0 });
  return ok.length >= 3 ? ok.map(c => fmt(c.ini) + ' ' + c.titulo).join('\n') : '';
}

// capa do YouTube (1280×720): um quadro do fundo, escurecido, com o texto da capa em letra grande
async function desenharCapa(k, fundos, dir) {
  const quadro = path.join(dir, 'capa-fundo.jpg');
  try {
    const f = fundos.find(x => x.video);
    if (f) ff(['-ss', '2', '-i', f.arquivo, '-frames:v', '1', '-vf', 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,hue=s=0', quadro], 60);
  } catch (e) { /* sem quadro: fundo escuro */ }
  const fundo = fs.existsSync(quadro) ? 'data:image/jpeg;base64,' + fs.readFileSync(quadro).toString('base64') : '';
  const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'templates', 'img', 'icone-amarelo.png')).toString('base64');
  const BASE = require('./fontes').baseCss();   // fontes embutidas
  const texto = String(k.texto_capa || k.gancho || '').trim();
  const px = texto.length <= 14 ? 150 : texto.length <= 24 ? 120 : 96;
  const html = '<!doctype html><meta charset="utf-8"><style>' + BASE + `
html,body{margin:0}.c{position:relative;width:1280px;height:720px;overflow:hidden;background:#0C0C0C center/cover no-repeat ${fundo ? "url('" + fundo + "')" : ''}}
.v{position:absolute;inset:0;background:linear-gradient(90deg,rgba(12,12,12,.95) 0%,rgba(12,12,12,.75) 55%,rgba(12,12,12,.35) 100%)}
.t{position:absolute;left:64px;right:300px;top:50%;transform:translateY(-50%);font-family:'Anton';font-size:${px}px;line-height:.95;color:#fff;text-transform:uppercase}
.t span{color:#FEC901}.b{position:absolute;left:0;top:0;bottom:0;width:22px;background:#FEC901}
.m{position:absolute;right:48px;bottom:40px;display:flex;align-items:center;gap:12px;font-family:'Anton';font-size:34px;color:#FEC901}.m img{height:52px}</style>
<div class="c"><div class="v"></div><div class="b"></div><div class="t">${destacarCapa(texto)}</div><div class="m"><img src="${logo}">@jararacacorp</div></div>`;
  const puppeteer = require('puppeteer-core');
  const chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--force-color-profile=srgb'] });
  const destino = path.join(dir, 'capa.jpg');
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    // espera a rede assentar (a folha de estilos do Google Fonts e os arquivos das fontes): só pedir a fonte pelo nome
    // não bastava — antes de a folha chegar, o navegador nem sabe que a fonte existe e a capa saía na fonte reserva
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 20000 }).catch(() => {});
    await Promise.race([page.evaluate(() => document.fonts.load('400 100px Anton').then(() => document.fonts.ready)), new Promise(x => setTimeout(x, 15000))]);
    await page.screenshot({ path: destino, type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: 1280, height: 720 } });
  } finally { await browser.close(); }
  return destino;
}
// na capa, o número (ou a última palavra) sai em amarelo
function destacarCapa(texto) {
  const t = esc(texto);
  const m = t.match(/R\$\s?[\d.,]+(?:\s?(?:mil|mi|bi|tri)\w*)?|\d[\d.,]*\s?%?/i);
  if (m) return t.replace(m[0], '<span>' + m[0] + '</span>');
  const p = t.split(' '); if (p.length > 1) p[p.length - 1] = '<span>' + p[p.length - 1] + '</span>';
  return p.join(' ');
}

module.exports = { capitulosDe, marcadores, destacarCapa, gerarReelDinamico, linhaDoTempo, numeroDaTela, formatarContagem, legendaHtml, quadrosDoCorte };