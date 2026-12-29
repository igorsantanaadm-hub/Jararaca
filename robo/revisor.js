// 🔎 Revisor de mídia do Reel — v12.0 (01/12/2026)
// Confere o vídeo ANTES e DEPOIS do render e conserta sozinho o que dá para consertar; o que não dá vira aviso.
// Nunca derruba o vídeo: qualquer falha do revisor só é registrada e o vídeo segue como está.
//
//   1. texto da tela (gancho, telas, destaques, CTA): erro de português corrigido pela IA, sem mudar sentido nem número;
//   2. fundo de cada bloco: a IA de visão olha um quadro do clipe — fora do assunto, bandeira/moeda estrangeira,
//      rosto de político em destaque, marca ou logotipo → troca por outro clipe da mesma busca (até 2 tentativas);
//   3. texto que sai da tela: o Chrome mede cada texto grande; passou da borda → letra menor;
//   4. vídeo pronto: a IA de visão olha 6 quadros — texto ilegível sobre o fundo → monta de novo com o fundo mais escuro.
// Tudo grátis: o Gemini (mesma chave do robô) e o Chrome/FFmpeg que o Reel já usa.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const log = (...a) => console.log(new Date().toISOString(), ...a);
const RAIZ = path.join(__dirname, '..');
const cfg = () => { try { return require('js-yaml').load(fs.readFileSync(path.join(RAIZ, 'config.yml'), 'utf8')) || {}; } catch (e) { return {}; } };

// ---------------------------------------------------------------- Gemini (texto e imagem), resposta em JSON
async function perguntar(instrucao, partes, schema) {
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) throw new Error('sem GEMINI_API_KEY');
  const c = cfg();
  const modelo = c.modelo_visao || c.modelo || 'gemini-2.5-flash';
  const corpo = {
    systemInstruction: { parts: [{ text: instrucao }] },
    contents: [{ role: 'user', parts: partes }],
    generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: schema }
  };
  for (let t = 1; t <= 3; t++) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': chave }, body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(90000) });
    if (r.ok) {
      require('./cotas').contar('gemini', 1, require('./cotas').apelido('gemini', chave));   // vigia de riscos (10/12)
      const j = await r.json();
      const txt = (((j.candidates || [])[0] || {}).content || {}).parts ? j.candidates[0].content.parts.map(p => p.text || '').join('') : '';
      return JSON.parse(txt);
    }
    if (r.status === 429 && require('./cotas').ehCotaDiariaGoogle(await r.text())) require('./cotas').esgotou('gemini', require('./cotas').apelido('gemini', chave));
    if (![429, 500, 502, 503, 504].includes(r.status) || t === 3) throw new Error('Gemini ' + r.status);
    await new Promise(x => setTimeout(x, 8000 * t));
  }
}
const imagem = arquivo => ({ inline_data: { mime_type: 'image/jpeg', data: fs.readFileSync(arquivo).toString('base64') } });

// um quadro de um vídeo (jpeg 540 px de largura)
function quadro(video, segundo, destino) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(segundo), '-i', video, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', destino],
    { stdio: ['ignore', 'ignore', 'pipe'], timeout: 60000 });
  return destino;
}

// ---------------------------------------------------------------- regras puras (testáveis)

// textos que vão para a tela, com um endereço para devolver a correção
function textosDaTela(gancho, blocos) {
  const t = [];
  if (gancho) t.push({ onde: 'gancho', texto: gancho });
  blocos.forEach((b, i) => {
    if (b.tela) t.push({ onde: 'tela:' + i, texto: b.tela });
    (b.destaques || []).forEach((d, j) => t.push({ onde: 'destaque:' + i + ':' + j, texto: d }));
  });
  return t;
}
// aplica só correções que não mexem em número nem mudam o tamanho demais (a IA corrige grafia, não reescreve)
function aplicarCorrecoes(gancho, blocos, correcoes) {
  const feitas = [];
  const digitos = s => (String(s).match(/\d+/g) || []).join(',');
  const segura = (antes, depois) => depois && depois !== antes && digitos(antes) === digitos(depois)
    && Math.abs(depois.length - antes.length) <= Math.max(3, antes.length * 0.25);
  let g = gancho;
  for (const c of correcoes || []) {
    const [tipo, i, j] = String(c.onde || '').split(':');
    if (tipo === 'gancho' && segura(g, c.correto)) { feitas.push('"' + g + '" → "' + c.correto + '"'); g = c.correto; }
    if (tipo === 'tela' && blocos[i] && segura(blocos[i].tela, c.correto)) { feitas.push('"' + blocos[i].tela + '" → "' + c.correto + '"'); blocos[i].tela = c.correto; }
    if (tipo === 'destaque' && blocos[i] && blocos[i].destaques && segura(blocos[i].destaques[j], c.correto)) {
      feitas.push('"' + blocos[i].destaques[j] + '" → "' + c.correto + '"'); blocos[i].destaques[j] = c.correto;
    }
  }
  return { gancho: g, feitas };
}
// nova letra para um texto que passou da largura (puro): proporcional ao excesso, com 4% de folga, nunca abaixo de 60 px
const letraQueCabe = (px, largura, limite) => Math.max(60, Math.floor(px * (limite / largura) * 0.96));

// ---------------------------------------------------------------- 1. texto da tela
async function revisarTextos(gancho, blocos) {
  const lista = textosDaTela(gancho, blocos);
  if (!lista.length) return { gancho, feitas: [] };
  const r = await perguntar(
    'Você revisa textos curtos que aparecem em letra gigante num vídeo em português do Brasil. Corrija SÓ erro de ortografia, acento ou '
    + 'concordância. Não mude o sentido, o tom, as palavras escolhidas nem os números. Devolva apenas os itens que têm erro.',
    [{ text: JSON.stringify(lista) }],
    { type: 'OBJECT', properties: { correcoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { onde: { type: 'STRING' }, correto: { type: 'STRING' } }, required: ['onde', 'correto'] } } }, required: ['correcoes'] });
  return aplicarCorrecoes(gancho, blocos, r.correcoes);
}

// ---------------------------------------------------------------- 2. fundo de cada bloco
const SCHEMA_FUNDO = { type: 'OBJECT', properties: { serve: { type: 'BOOLEAN' }, motivo: { type: 'STRING' } }, required: ['serve', 'motivo'] };
const INSTR_FUNDO = 'Você aprova vídeos de fundo para um perfil brasileiro de comentário político e econômico. O quadro vai atrás de um texto '
  + 'em letra grande, em preto e branco. Reprove (serve=false) se: não tem relação nenhuma com o assunto do trecho; mostra bandeira, '
  + 'moeda ou símbolo de outro país; mostra rosto de político ou de pessoa reconhecível em destaque; mostra marca ou logotipo legível; '
  + 'tem nudez, violência, criança em destaque ou algo impróprio. Paisagem urbana, papelada, dinheiro brasileiro, prédios públicos, '
  + 'mãos, multidão de longe e escritórios servem. Na dúvida, aprove. Responda em português, motivo em até 12 palavras.';

async function fundoServe(clipe, b, pasta) {
  const q = quadro(clipe.arquivo, Math.min(2, Math.max(0.5, (clipe.duracao || 4) / 2)), path.join(pasta, 'quadro-' + path.basename(clipe.arquivo, '.mp4') + '.jpg'));
  return perguntar(INSTR_FUNDO, [{ text: 'Trecho do vídeo: "' + b.fala + '" (texto na tela: ' + b.tela + ').' }, imagem(q)], SCHEMA_FUNDO);
}

// confere os clipes de cada bloco; reprovado → busca outro com a mesma busca (até 2 vezes) → senão, fica sem (entra o geral)
// doBloco: [[clipe]] por bloco (muda no lugar) · buscar: (bloco, evitar) => Promise<[clipe]>
// nome: como o log chama o fundo ('do bloco 2', 'geral'); sem troca, o reprovado sai e entra o geral (ou, se já é geral, sai do rodízio)
async function revisarFundos(blocos, doBloco, buscar, pasta, usados, nome) {
  const feitas = [];
  let caidas = 0;   // 2 conferências seguidas sem resposta: a IA está fora do ar, nem pergunta mais (os clipes que faltam saem)
  const qual = nome || (i => 'do bloco ' + (i + 1));
  const semTroca = nome ? ' — saiu do rodízio' : ' — ficou o fundo geral';
  for (const [i, b] of blocos.entries()) {
    const lista = doBloco[i] || [];
    for (let k = 0; k < lista.length; k++) {
      let clipe = lista[k];
      for (let tentativa = 0; tentativa < 3 && clipe; tentativa++) {
        let v;
        try { if (caidas >= 2) throw new Error('IA fora do ar'); v = await module.exports.fundoServe(clipe, b, pasta); caidas = 0; } catch (e) {
          caidas++;
          // sem conferência, sem imagem (28/12/2026): o clipe que ninguém olhou sai
          log('revisor: fundo ' + qual(i) + ' sem conferência (' + e.message + '): sai'); feitas.push('fundo ' + qual(i) + ' sem conferência: saiu'); clipe = null; break;
        }
        if (v.serve) break;
        log('revisor: fundo ' + qual(i) + ' reprovado — ' + v.motivo);
        const novo = tentativa < 2 ? ((await buscar(b, usados).catch(() => []))[0]) : null;
        if (novo) usados.add(novo.url);
        feitas.push('fundo ' + qual(i) + (novo ? ' trocado' : ' reprovado') + ' (' + v.motivo + ')' + (novo ? '' : semTroca));
        clipe = novo || null;
      }
      lista[k] = clipe;
    }
    doBloco[i] = lista.filter(Boolean);
  }
  return feitas;
}

// ---------------------------------------------------------------- 3. texto que sai da tela (medido no Chrome)
// projeto: pasta do HyperFrames com index.html. Mede gancho, telas, destaques e CTA com tudo visível e sem animação.
async function medirTextos(projeto) {
  const { abrirChrome } = require('./arte');
  const browser = await abrirChrome();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1080, height: 1920 });
    await page.goto('file://' + path.join(projeto, 'index.html').replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 }).catch(() => {});
    await page.evaluate(() => document.fonts && document.fonts.ready);
    return await page.evaluate(() => {
      const css = document.createElement('style');
      css.textContent = '.cena,.chave,.gancho,#cf{visibility:visible!important;opacity:1!important}*{transform:none!important;transition:none!important}';
      document.head.appendChild(css);
      const sai = [];
      document.querySelectorAll('.tela,.ktx,.gancho,.cta').forEach(el => {
        const id = el.id || (el.closest('[id]') || {}).id;
        el.style.whiteSpace = el.classList.contains('ktx') ? 'normal' : el.style.whiteSpace;
        const larg = el.scrollWidth, cabe = el.clientWidth || 960;
        const px = parseFloat(getComputedStyle(el).fontSize);
        // palavra mais larga que a caixa (Anton não quebra palavra): passa da borda do vídeo
        let maior = 0;
        const r = document.createRange();
        el.textContent.split(/\s+/).forEach(w => { if (!w) return; const s = document.createElement('span'); s.textContent = w; s.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:inherit;letter-spacing:inherit;text-transform:inherit'; el.appendChild(s); maior = Math.max(maior, s.getBoundingClientRect().width); s.remove(); });
        if (larg > cabe + 2 || maior > cabe) sai.push({ id, px, largura: Math.max(larg, maior), limite: cabe });
      });
      return sai;
    });
  } finally { await browser.close(); }
}
// encolhe no HTML os textos medidos como largos demais (devolve o HTML novo e o que mudou)
function encolher(html, medidas) {
  const feitas = [];
  for (const m of medidas || []) {
    if (!m.id) continue;
    const novo = letraQueCabe(m.px, m.largura, m.limite);
    const re = new RegExp('(id="' + m.id + '"[^>]*style="font-size:)' + Math.round(m.px) + 'px');
    if (re.test(html)) { html = html.replace(re, '$1' + novo + 'px'); feitas.push('texto ' + m.id + ' encolhido (' + Math.round(m.px) + ' → ' + novo + ' px: saía da tela)'); }
  }
  return { html, feitas };
}

// ---------------------------------------------------------------- 4. vídeo pronto: legibilidade
async function legivel(video, segundos, pasta) {
  const marcas = [0.15, 0.3, 0.45, 0.6, 0.75, 0.88].map(f => +(segundos * f).toFixed(2));
  const quadros = marcas.map((s, i) => quadro(video, s, path.join(pasta, 'final-' + i + '.jpg')));
  return perguntar('Você confere quadros de um vídeo vertical de notícia antes da publicação. Para cada quadro, diga se o texto grande '
    + 'e a legenda estão legíveis (contraste suficiente com o fundo) e se algum texto está cortado na borda. Seja rigoroso só com o '
    + 'que atrapalha de verdade a leitura num celular.',
    [{ text: 'Quadros nos segundos ' + marcas.join(', ') + '.' }].concat(quadros.map(imagem)),
    { type: 'OBJECT', properties: { legivel: { type: 'BOOLEAN' }, problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['legivel', 'problemas'] });
}

module.exports = { fundoServe, perguntar, revisarTextos, revisarFundos, medirTextos, encolher, legivel, textosDaTela, aplicarCorrecoes, letraQueCabe };
