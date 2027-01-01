// 🐍 Gerador de artes do Jararaca — v3.0 (Fase 3)
// Preenche os templates (robo/templates) com os dados da pauta e fotografa em PNG 1080×1350.
// Variantes da imagem única: CONTRASTE (incoerência com Lado A/B) > NÚMERO (valor checado) > CITAÇÃO (literal) > FRASE.
// Carrossel: capa (gancho) → um fato por slide → princípio → CTA.
const fs = require('fs');
const path = require('path');

const DIR_TPL = path.join(__dirname, 'templates');
const MAX_FATOS = 7;   // 7 fatos + capa + princípio + CTA = 10 páginas, o máximo do carrossel do Instagram
const BASE = () => require('./fontes').baseCss();   // fontes embutidas, sem depender do Google Fonts
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// tamanho de fonte que cabe: quanto mais texto, menor a letra (faixas calibradas nos exemplos aprovados)
function tamanho(texto, faixas) {
  const n = String(texto || '').length;
  for (const [max, px] of faixas) if (n <= max) return px;
  return faixas[faixas.length - 1][1];
}

// logos embutidos na página (data URI: o PNG vai dentro do HTML, sem depender de caminho)
const LOGOS = { logo_icone: 'icone-amarelo.png', logo_icone_preto: 'icone-preto.png', logo_marca: 'marca-amarela.png', logo_marca_preta: 'marca-preta.png' };
const logoCache = {};
function logoUri(nome) {
  if (!logoCache[nome]) logoCache[nome] = 'data:image/png;base64,' + fs.readFileSync(path.join(DIR_TPL, 'img', LOGOS[nome])).toString('base64');
  return logoCache[nome];
}

function preencher(nome, dados) {
  let html = fs.readFileSync(path.join(DIR_TPL, nome + '.html'), 'utf8').replace('{{base}}', BASE());
  // chaves html_* entram sem escapar (blocos prontos, como o fundo de foto); as demais são texto
  for (const [k, v] of Object.entries(dados)) html = html.split('{{' + k + '}}').join(k.startsWith('html_') ? String(v == null ? '' : v) : esc(v));
  for (const k of Object.keys(LOGOS)) html = html.split('{{' + k + '}}').join(logoUri(k));
  return html.replace(/\{\{[a-z_]+\}\}/g, '');
}

// camadas do fundo com foto: a imagem embaixo, véu escuro + vinheta por cima (texto continua legível)
const blocoFoto = foto => foto && foto.dataUri
  ? '<div class="foto' + (foto.estilo ? ' estilo' : '') + '" style="background-image:url(\'' + foto.dataUri + '\')"></div><div class="veu"></div>' : '';

// rodapé: veículos do fato central + data da notícia (mesma regra do diario.js)
function rodapeDe(pauta) {
  const c = pauta.checagem || {};
  const v = (((c.afirmacoes || [])[0] || {}).veiculos || []).slice(0, 3);
  let data = '';
  try {
    let bruto = (pauta.pauta && pauta.pauta.noticia && pauta.pauta.noticia.data) || pauta.criado;
    if (/^\d{4}-\d{2}-\d{2}$/.test(bruto)) bruto += 'T12:00:00-03:00';   // data sem hora: meio-dia de Brasília, para o fuso não voltar um dia
    const d = new Date(bruto);
    data = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
  } catch (e) {}
  if (v.length) return 'Fonte: ' + v.join(', ') + (data ? ' · ' + data : '');
  // sem veículo cadastrado (roteiro mandado pelo dono, 01/01/2027): nunca escrever "Fonte: —". Com recortes de jornal no vídeo,
  // cada recorte já mostra o veículo e a data dele; sem recorte, fica só a data.
  const temRecorte = ((pauta.conteudo || {}).roteiro || []).some(b => ((b && b.recortes) || []).length);
  return temRecorte ? 'Fontes: nos recortes do vídeo' : data;
}

// acha o número forte: dinheiro > percentual > número grande com unidade
function extrairValor(textos) {
  const t = textos.filter(Boolean).join(' | ');
  // 26/12/2026: "R$ 24 BI" saía como "R$ 24" na capa (J261224-52): as abreviações mi, bi e tri também contam
  let m = t.match(/R\$\s?[\d.,]+(?:\s?(?:mil(?:h[õo]es|h[ãa]o)?|bilh(?:[õo]es|[ãa]o)|trilh(?:[õo]es|[ãa]o)|mi|bi|tri)(?![a-zà-ú]))?/i);
  if (m) return m[0].replace(/\s+/g, ' ').trim().toUpperCase();
  m = t.match(/\d+(?:[.,]\d+)?\s?%/);
  if (m) return m[0].trim();
  m = t.match(/\d[\d.,]*\s?(?:mil(?:h[õo]es|h[ãa]o)?|bilh(?:[õo]es|[ãa]o)|trilh(?:[õo]es|[ãa]o)|anos|vezes|meses|(?:mi|bi|tri)(?![a-zà-ú]))/i);
  if (m) return m[0].replace(/\s+/g, ' ').trim().toUpperCase();
  return null;
}

// onde o valor aparece no texto (sem ligar para maiúsculas e espaços): {ini, fim} ou null
function valorNoTexto(texto, valor) {
  if (!texto || !valor) return null;
  const re = new RegExp(String(valor).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'), 'i');
  const m = String(texto).match(re);
  if (!m) return null;
  // "10,5%" não vale dentro de "110,5%": o número tem que começar fora de outro número
  if (m.index > 0 && /[\d.,]/.test(texto[m.index - 1])) return null;
  return { ini: m.index, fim: m.index + m[0].length };
}

// frase destacada: as últimas 1–2 palavras ficam em amarelo
function partirFrase(frase) {
  const palavras = String(frase || '').trim().replace(/[.!]$/, '').split(/\s+/);
  const corte = palavras.length > 4 ? (palavras[palavras.length - 2].length <= 4 ? 2 : 1) : 1;
  return { inicio: palavras.slice(0, -corte).join(' '), fim: palavras.slice(-corte).join(' ') };
}

// citação salva como: "texto" — Autor, Obra
function partirCitacao(citacao) {
  const m = String(citacao || '').match(/^"?(.+?)"?\s+—\s+([^,]+)(?:,\s*(.+))?$/s);
  return m ? { texto: m[1].trim(), autor: m[2].trim(), obra: (m[3] || '').trim() } : null;
}

function escolherVariante(pauta) {
  const k = pauta.conteudo || {}, c = pauta.checagem || {};
  if (k.incoerencia_tipo && k.incoerencia_tipo !== 'não se aplica' && c.lado_a && c.lado_b) return 'contraste';
  if (extrairValor([k.manchete, k.subtitulo, k.gancho])) return 'numero';
  return 'frase';   // CITAÇÃO é escolha editorial: só sai quando pedida (variante forçada)
}

// monta a lista de páginas {nome, html} da pauta (sem internet, testável)
// no Reel, o valor da tela sai em amarelo — é a marca do perfil
const VALOR_NA_TELA = /(R\$\s?[\d.,]+(?:\s?(?:mil|milh(?:ão|ões)|bi|bilh(?:ão|ões)|tri))?|\d[\d.,]*\s?%)/i;
function destacarValor(texto) {
  const t = esc(texto);
  const m = t.match(VALOR_NA_TELA);
  return m ? t.replace(m[0], '<span class="amarelo">' + m[0] + '</span>') : t;
}

// ---- Reel 9:16 (v5.0): uma tela por trecho do roteiro, na mesma identidade.
// A IA já escreve, por trecho, a FALA (para a voz) e a TELA (o texto grande).
// Reel: o último bloco é o CTA. Com CTA fixo, a tela e a fala dele viram o CTA fixo ("Compartilhe.")
// v13.0 (10/12/2026): config reel_cartao_final: false = o Reel vertical termina na punchline, sem cartão de CTA
function cartaoNoReel() {
  try { return (require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', 'config.yml'), 'utf8')) || {}).reel_cartao_final !== false; }
  catch (e) { return true; }
}
const ehBlocoCta = b => /\b(manda (pro|pra|para|no|na|pros|pras)\b|compartilh|salva (pra|para|antes|esse|este|o post)|comenta (aqui|qual|quanto|onde|como|o que)\b|marca (um|o|a|aquele|quem)\b|segue o perfil|me segue)/i
  .test(String(b.tela || '') + ' ' + String(b.fala || ''));
// opcoes.cartao: true/false força; sem ela, vale o config (o vídeo longo do YouTube passa true)
function comCtaFixo(roteiro, opcoes) {
  const { ctaFixo, ctaFalado } = require('./cta');
  const cartao = opcoes && opcoes.cartao != null ? !!opcoes.cartao : cartaoNoReel();
  if (!cartao && roteiro.length) {
    const r = roteiro.filter(b => !ehBlocoCta(b)).map(b => Object.assign({}, b));
    return r.length ? r : roteiro;
  }
  if (!ctaFixo() || !roteiro.length) return roteiro;
  // Antes trocava o ÚLTIMO bloco pelo CTA fixo. Mas a IA costuma pôr o CTA dela no penúltimo e a punchline no
  // último: o robô apagava a punchline e mantinha o CTA da IA — dois CTAs seguidos e sem soco final (J261124-3).
  // Agora: tira todo bloco que já é CTA e acrescenta o CTA fixo no fim; a punchline fica.
  const r = roteiro.filter(b => !ehBlocoCta(b)).map(b => Object.assign({}, b));
  if (!r.length) return [{ fala: ctaFalado({}), tela: ctaFixo() }];
  r.push({ fala: ctaFalado({}), tela: ctaFixo() });
  return r;
}
function montarReel(pauta, foto) {
  const k = pauta.conteudo || {};
  const rodape = rodapeDe(pauta) + (foto && foto.credito ? ' · ' + foto.credito : '');
  const html_foto = blocoFoto(foto);
  const tarja = (pauta.pauta && pauta.pauta.tema_manual) || 'Jararaca';
  const trechos = comCtaFixo(k.roteiro || []).filter(t => String(t.fala || '').trim());
  if (!trechos.length) throw new Error('a pauta não tem roteiro para virar Reel');
  const paginas = trechos.map((t, i) => ({
    nome: 'reel-' + String(i + 1).padStart(2, '0'),
    fala: String(t.fala).trim(),
    corte: { x: 0, y: 0, width: 1080, height: 1920 }, semJpeg: true,
    html: preencher('reel', { html_foto, tarja, rodape,
      passo: (i + 1) + ' / ' + trechos.length,
      html_tela: destacarValor(t.tela || ''),
      // no último trecho a chamada entra no lugar do texto de apoio
      legenda_fala: i === trechos.length - 1 && cartaoNoReel() && !require('./cta').ctaFixo() ? (k.cta || '') : '',
      tela_px: tamanho(String(t.tela || ''), [[16, 184], [24, 156], [34, 128], [48, 104], [9e9, 86]]) })
  }));
  return { paginas, trechos };
}

// ---- Story 9:16 (v9.2): divulga o post publicado. A capa do post vai num cartão e embaixo vem a
// pergunta do story (campo 'story' da pauta; sem ele, o gancho). A API não põe figurinha (enquete,
// link): a imagem é o story inteiro. capaPng: caminho da imagem de capa do post.
const STORY = { x: 0, y: 0, width: 1080, height: 1920 };
function montarStory(pauta, capaPng) {
  const k = pauta.conteudo || {};
  const pergunta = String(k.story || k.gancho || '').trim();
  if (!pergunta) throw new Error('a pauta não tem pergunta de story nem gancho');
  if (!capaPng || !fs.existsSync(capaPng)) throw new Error('não achei a capa do post para o story');
  return { nome: 'story', corte: STORY, html: preencher('story', {
    html_foto: '', tarja: 'Post novo',
    html_capa: 'data:image/png;base64,' + fs.readFileSync(capaPng).toString('base64'),
    pergunta, chamada: 'Tá no perfil → @jararacacorp',
    pergunta_px: tamanho(pergunta, [[30, 96], [55, 80], [90, 66], [9e9, 54]]) }) };
}
// capa do post: a 1ª imagem PNG da arte (o Reel não tem; aí não há story)
const capaDoPost = (pauta, raiz) => {
  const png = ((pauta.arte || {}).arquivos || []).find(a => /\.png$/i.test(a));
  return png ? path.join(raiz, png) : null;
};
// gera pautas/<id>-arte/story.png e .jpg e devolve o caminho do PNG
async function gerarStory(pauta, raiz) {
  const dir = path.join(raiz, 'pautas', pauta.id + '-arte');
  const [arquivo] = await renderizar([montarStory(pauta, capaDoPost(pauta, raiz))], dir);
  return arquivo;
}

// ------------------------------------------------------------------ v13.3: capas e slides variados (Etapa 3)
// A IA sugere o modelo (k.capa e o 'tipo' de cada slide); o código só aceita quando os campos estão preenchidos
// e, no documento, quando há ato oficial na checagem. Na dúvida, volta para a capa com foto e o slide de fato.
const CAPAS = ['foto', 'numero', 'documento'];
function escolherCapa(pauta) {
  const k = pauta.conteudo || {}, c = pauta.checagem || {};
  const pedida = CAPAS.includes(k.capa) ? k.capa : 'foto';
  const temAto = !!String(c.ato_oficial || '').trim() || (pauta.materias || []).some(m => m.oficial);
  if (pedida === 'documento' && temAto && k.capa_doc_orgao && k.capa_doc_titulo && k.capa_doc_trecho) return 'documento';
  if (pedida === 'numero' && extrairValor([k.capa_numero]) && k.capa_numero_apoio) return 'numero';
  return 'foto';
}
const ROTULOS = { numero: 'O número', promessa: 'Prometeram × Fizeram', linha: 'Como chegou aqui', pra_voce: 'Na prática, pra você' };
// o tipo que dá para desenhar com o que a IA preencheu (senão, slide de fato comum)
function tipoDoSlide(s) {
  const t = s && s.tipo;
  if (t === 'numero' && extrairValor([s.destaque])) return 'numero';
  if (t === 'promessa' && s.antes && s.depois) return 'promessa';
  if (t === 'linha' && (s.etapas || []).filter(e => e && e.quando && e.o_que).length >= 2) return 'linha';
  if (t === 'pra_voce' && s.destaque) return 'pra_voce';
  return 'fato';
}
function mioloDoSlide(s, tipo) {
  const big = (txt, px, cor) => '<div class="anton' + (cor ? ' amarelo' : '') + '" style="font-size:' + px + 'px; line-height:1.04; text-transform:uppercase">' + txt + '</div>';
  const corpo = (txt, px, cor) => '<div style="font-size:' + px + 'px; line-height:1.35; font-weight:700; color:' + (cor || '#F2F2F2') + '">' + txt + '</div>';
  const titulo = s.titulo ? '<div class="anton amarelo" style="font-size:56px; line-height:1.1; text-transform:uppercase; margin-bottom:40px">' + esc(s.titulo) + '</div>' : '';
  if (tipo === 'numero') {
    const v = extrairValor([s.destaque]);
    return big(esc(v), v.length <= 5 ? 360 : v.length <= 9 ? 250 : v.length <= 14 ? 180 : 130, true)
      + '<div style="margin-top:34px">' + corpo(esc(s.texto || s.titulo), tamanho(s.texto || s.titulo, [[90, 54], [160, 46], [9e9, 40]])) + '</div>';
  }
  if (tipo === 'promessa') {
    const lado = (rot, txt, cor) => '<div style="border-left:10px solid ' + (cor ? '#FEC901' : '#555') + '; padding:10px 0 10px 40px; margin-bottom:44px">'
      + big(rot, 44, cor).replace('font-size:44px', 'font-size:44px; color:' + (cor ? '#FEC901' : '#8F8F8F'))
      + '<div style="margin-top:12px">' + corpo(esc(txt), tamanho(txt, [[80, 50], [140, 44], [9e9, 38]]), cor ? '' : '#BDBDBD') + '</div></div>';
    return titulo + lado('Prometeram', s.antes) + lado('Fizeram', s.depois, true);
  }
  if (tipo === 'linha') {
    const etapas = s.etapas.filter(e => e && e.quando && e.o_que).slice(0, 4);
    return titulo + '<div style="position:relative; padding-left:70px"><div style="position:absolute; left:18px; top:20px; bottom:20px; width:6px; background:#FEC901"></div>'
      + etapas.map((e, i) => '<div style="position:relative; margin:0 0 ' + (etapas.length > 3 ? 40 : 60) + 'px"><div style="position:absolute; left:-70px; top:8px; width:42px; height:42px; border-radius:50%; box-sizing:border-box; background:'
        + (i === etapas.length - 1 ? '#FEC901' : '#0C0C0C') + '; border:6px solid #FEC901"></div>' + big(esc(e.quando), 48, true)
        + corpo(esc(e.o_que), etapas.length > 3 ? 38 : 44) + '</div>').join('') + '</div>';
  }
  if (tipo === 'pra_voce') {
    return '<div style="background:#1b1b1b; border:3px solid #FEC901; padding:56px 60px">' + corpo(esc(s.destaque), 40, '#BDBDBD')
      + '<div style="margin-top:20px">' + big(esc(s.titulo), tamanho(s.titulo, [[40, 88], [70, 72], [9e9, 60]])) + '</div>'
      + (s.texto ? '<div style="margin-top:28px">' + corpo(esc(s.texto), 38, '#BDBDBD') + '</div>' : '') + '</div>';
  }
  return null;
}

// Capa "colagem de jornal" (28/12/2026): com foto aprovada, a foto entra no papel rasgado; sem foto, a figura do assunto;
// sem as duas, só o título. alta: capa do Reel (1080×1920). Assunto sério: fundo preto, sem figura e sem inclinação.
const JORNAL = 'imposto taxa tarifa alíquota decreto portaria orçamento gasto regra licença multa carimbo '.repeat(170);
function htmlColagem(pauta, { foto, rodape, alta } = {}) {
  const k = pauta.conteudo || {}, p = pauta.pauta || {}, cp = require('./capas'), est = require('./estilos');
  const gancho = String(k.gancho || k.manchete || p.titulo_curto || '').trim(), f = partirFrase(gancho);
  // "R$ 20 mil" nunca quebra no meio, nem entre o começo e a palavra gigante
  const solto = f.inicio.match(/\s*R\$(\s?[\d.,]+)?$/);
  if (solto && (!solto[1] || /^(mil|mi|bi|tri|milh|bilh|trilh)/i.test(f.fim))) { f.fim = solto[0].trim() + ' ' + f.fim; f.inicio = f.inicio.slice(0, solto.index); }
  f.inicio = f.inicio.replace(/(R\$)\s+(?=\d)/g, '$1\u00a0').replace(/(\d)\s+(?=(mil|mi|bi|tri|milh|bilh|trilh))/gi, '$1\u00a0');
  const serio = est.assuntoSerio([gancho, p.titulo_curto, k.manchete, (p.noticia || {}).titulo].filter(Boolean).join(' '));
  const figura = serio || (foto && foto.dataUri) ? '' : cp.figuraDaPauta(pauta);
  const svg = figura && require('./encena/diretor').svgDaFigura(figura);
  // no máximo 95 letras (2 linhas): corta na palavra inteira; não repete o gancho
  let apoio = [k.subtitulo, k.manchete, p.titulo_curto].map(t => String(t || '').trim()).find(t => t && t.toLowerCase() !== gancho.toLowerCase()) || '';
  if (apoio.length > 95) apoio = apoio.slice(0, 94).replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '…';
  const temPainel = !!svg || !!(foto && foto.dataUri && !serio);
  return preencher('capa-colagem', {
    classes: [alta ? 'alta' : '', serio ? 'sobria' : '', temPainel ? '' : 'limpa', est.semente(pauta.id) % 2 ? 'lado' : ''].filter(Boolean).join(' '),
    jornal: JORNAL, tarja: p.tema_manual || '', frase_inicio: f.inicio, frase_fim: f.fim, apoio, rodape: rodape || rodapeDe(pauta),
    alto: temPainel ? (alta ? 640 : 540) : (alta ? 900 : 820),
    html_retrato: foto && foto.dataUri && !serio ? '<div class="retrato" style="background-image:url(\'' + foto.dataUri + '\')"></div>' : '',
    html_figura: svg ? '<div class="figura"><img src="data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') + '" alt=""></div>' : '' });
}
// Capa do Reel (28/12/2026): sem ela, o Instagram usa o 1º quadro do vídeo. Devolve o caminho do JPEG.
async function gerarCapaReel(pauta, raiz) {
  const [png] = await renderizar([{ nome: 'reel-capa', corte: { x: 0, y: 0, width: 1080, height: 1920 }, html: htmlColagem(pauta, { alta: true }) }],
    path.join(raiz, 'pautas', pauta.id + '-arte'));
  fs.rmSync(png, { force: true });   // só o JPEG vai para o repositório
  return png.replace(/\.png$/, '.jpg');
}

function montarArtes(pauta, varianteForcada, foto) {
  const k = pauta.conteudo || {}, c = pauta.checagem || {};
  const rodape = rodapeDe(pauta) + (foto && foto.credito ? ' · ' + foto.credito : '');
  const html_foto = blocoFoto(foto);
  const tarja = (pauta.pauta && pauta.pauta.tema_manual) || 'Jararaca';
  const paginas = [];

  if (pauta.formato === 'carrossel') {
    const gancho = k.gancho || k.manchete || (pauta.pauta || {}).titulo_curto;
    const f = partirFrase(gancho);
    // o slide final (final: true) é o CTA que o robô acrescenta; a lâmina de CTA já existe, então sai dos fatos.
    // A regra do texto fica para pauta antiga ou IA que escreveu o CTA como último "fato".
    const cta = String(k.cta || '').trim().toLowerCase();   // o da IA: tira o slide repetido, mesmo com CTA fixo
    let slides = (k.slides || []).filter(s => !s.final && !/^manda pro amigo/i.test(String(s.titulo || '').trim())
      && !(cta && String(s.titulo || '').trim().toLowerCase() === cta));
    // o Instagram aceita 10 páginas: capa + fatos + princípio + CTA. Sobrando fato, cortam-se os do meio
    // e o último fica (é a punchline) — cortar o fim perderia justamente o princípio e o CTA.
    // sem o slide de CTA (botão 🧹 ou slide_cta: false no config), sobra uma página para mais um fato
    // v13.1: o CTA vai numa faixa no último fato (cta_no_ultimo_slide: true) em vez de um slide só dele;
    // o princípio só entra quando a pauta foi escolhida para isso (com_principio, decidido em gerarArte)
    const ctaNaFaixa = ctaNoUltimoSlide() && !semCtaArte(pauta);
    const comCta = !ctaNaFaixa && !semCtaArte(pauta);
    const comPrincipio = pauta.com_principio !== false;
    const extras = (comCta ? 1 : 0) + (comPrincipio ? 1 : 0);
    const maxFatos = MAX_FATOS + 2 - extras;
    if (slides.length > maxFatos) slides = slides.slice(0, maxFatos - 1).concat(slides.slice(-1));
    // 26/12/2026: rodízio de capas (robo/capas.js); "atual" = a de foto, número ou documento
    const modelo = ['cupom', 'objeto', 'colagem'].includes(pauta.modelo_capa) && require('./capas').possiveis(pauta, lerConfig(), extrairValor([k.capa_numero])).includes(pauta.modelo_capa) ? pauta.modelo_capa : '';
    const capa = modelo || escolherCapa(pauta);
    const rodapeSemFoto = rodapeDe(pauta);   // capa sem foto: o crédito da foto não entra
    if (capa === 'colagem') paginas.push({ nome: '01-capa', capa, html: htmlColagem(pauta, { foto, rodape }) });
    else if (capa === 'cupom') {
      const valor = extrairValor([k.capa_numero]);
      paginas.push({ nome: '01-capa', capa, html: preencher('capa-cupom', { tarja, valor, apoio: String(k.capa_numero_apoio).replace(/^\p{Ll}/u, l => l.toUpperCase()), frase_inicio: f.inicio, frase_fim: f.fim,
        rodape: rodapeSemFoto + ' · Cupom ilustrativo; valor conforme as fontes',
        valor_px: valor.length <= 7 ? 200 : valor.length <= 9 ? 160 : valor.length <= 13 ? 116 : 84,
        apoio_px: tamanho(k.capa_numero_apoio, [[60, 46], [110, 40], [9e9, 34]]), frase_px: tamanho(gancho, [[28, 120], [50, 92], [80, 76], [9e9, 60]]) }) });
    } else if (capa === 'objeto') {
      const svg = require('./encena/diretor').svgDaFigura(require('./capas').figuraDaPauta(pauta));
      paginas.push({ nome: '01-capa', capa, html: preencher('capa-objeto', { tarja, html_figura: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'),
        frase_inicio: f.inicio, frase_fim: f.fim, rodape: rodapeSemFoto, frase_px: tamanho(gancho, [[28, 150], [50, 112], [80, 88], [9e9, 68]]) }) });
    } else if (capa === 'numero') {
      const valor = extrairValor([k.capa_numero]);
      paginas.push({ nome: '01-capa', capa, html: preencher('capa-numero', { tarja, valor, apoio: k.capa_numero_apoio, gancho, rodape: rodapeSemFoto,
        valor_px: valor.length <= 4 ? 440 : valor.length <= 7 ? 330 : valor.length <= 12 ? 220 : 150,
        apoio_px: tamanho(k.capa_numero_apoio, [[40, 76], [70, 62], [9e9, 52]]) }) });
    } else if (capa === 'documento') {
      paginas.push({ nome: '01-capa', capa, html: preencher('capa-documento', { tarja, orgao: k.capa_doc_orgao, doc_titulo: k.capa_doc_titulo, trecho: k.capa_doc_trecho,
        frase_inicio: f.inicio, frase_fim: f.fim, rodape: rodapeSemFoto + ' · Documento redesenhado; texto destacado conforme as fontes',
        doc_titulo_px: tamanho(k.capa_doc_titulo, [[40, 40], [70, 34], [9e9, 28]]), trecho_px: tamanho(k.capa_doc_trecho, [[90, 36], [150, 30], [9e9, 26]]),
        frase_px: tamanho(gancho, [[40, 108], [70, 92], [110, 78], [9e9, 66]]) }) });
    } else {
      paginas.push({ nome: '01-capa', capa, html: preencher('capa', { html_foto, tarja, frase_inicio: f.inicio, frase_fim: f.fim, rodape,
        apoio: k.subtitulo || k.manchete || (pauta.pauta && pauta.pauta.noticia && pauta.pauta.noticia.titulo) || '',
        frase_px: tamanho(gancho, [[40, 132], [70, 112], [110, 94], [9e9, 78]]) }) });
    }
    const total = slides.length + 1 + extras;
    const faixa = ctaNaFaixa ? faixaCta(require('./cta').ctaDe(k) || 'Manda pra quem precisa saber') : '';
    let nFato = 0;
    slides.forEach((s, i) => {
      const ultimo = i === slides.length - 1;
      let tipo = ultimo ? 'fato' : tipoDoSlide(s);   // o último é a punchline: sempre o slide simples
      // 18/12/2026 (J261218-51): o "O número" repetia o 40% da capa logo na página seguinte → vira slide de fato comum
      if (tipo === 'numero' && ['numero', 'cupom'].includes(capa) && extrairValor([s.destaque]) === extrairValor([k.capa_numero])) tipo = 'fato';
      const comum = { rodape, pagina: (i + 2) + '/' + total, html_cta: ultimo ? faixa : '' };
      if (tipo !== 'fato') {
        paginas.push({ nome: String(i + 2).padStart(2, '0') + '-' + tipo, tipo, html: preencher('slide-livre', Object.assign({ num: ROTULOS[tipo], html_miolo: mioloDoSlide(s, tipo) }, comum)) });
        return;
      }
      nFato++;
      paginas.push({ nome: String(i + 2).padStart(2, '0') + '-fato', tipo: 'fato', html: preencher('slide', Object.assign({
        num: ultimo && ctaNaFaixa ? 'Resumo' : 'Fato ' + nFato, titulo: s.titulo, texto: s.texto }, comum)) });
    });
    let n = slides.length + 2;
    if (comPrincipio) {
      // com citação literal do Manual, o princípio vira cartão de citação (autor e obra); sem ela, a frase do princípio
      const q = k.citacao_tipo === 'literal' ? partirCitacao(k.citacaoExibida || k.citacao) : null;
      const principio = (String(k.principio || '').split(/(?<=[.;])\s/)[0] || k.principio || '').trim().replace(/[;,]$/, '.');
      paginas.push({ nome: String(n++).padStart(2, '0') + '-principio', html: q && q.autor
        ? preencher('citacao', { texto: q.texto, autor: q.autor, obra: q.obra, frase_px: tamanho(q.texto, [[80, 88], [140, 72], [200, 60], [9e9, 50]]) })
        : preencher('principio', { texto: principio }) });
    }
    if (comCta) paginas.push({ nome: String(n).padStart(2, '0') + '-cta', html: preencher('cta', { cta: require('./cta').ctaDe(k) || 'Manda pro amigo.', rodape }) });
    return { variante: 'carrossel', paginas };
  }

  const variante = varianteForcada || escolherVariante(pauta);
  if (variante === 'contraste') {
    const maior = Math.max(String(c.lado_a || '').length, String(c.lado_b || '').length);
    paginas.push({ nome: 'arte', html: preencher('contraste', { lado_a: c.lado_a, lado_b: c.lado_b, rodape,
      lado_px: maior <= 60 ? 84 : maior <= 100 ? 68 : 54 }) });
  } else if (variante === 'numero') {
    const valor = extrairValor([k.manchete, k.subtitulo, k.gancho]);
    const titulo = k.manchete || (pauta.pauta || {}).titulo_curto || '';
    const ttl = 'class="anton" style="margin:0; font-size:';
    const noTitulo = valorNoTexto(titulo, valor);
    let html_topo, html_miolo;
    if (noTitulo) {
      // 14/12/2026: o título já diz o número — não repete. O título desce para o meio, grande, com o número em amarelo
      html_topo = '';
      html_miolo = '<h1 ' + ttl + tamanho(titulo, [[40, 132], [70, 112], [110, 94], [9e9, 78]])
        + 'px; line-height:1.08; letter-spacing:1px; text-transform:uppercase">' + esc(titulo.slice(0, noTitulo.ini))
        + '<span class="amarelo">' + esc(titulo.slice(noTitulo.ini, noTitulo.fim)) + '</span>' + esc(titulo.slice(noTitulo.fim)) + '</h1>';
    } else {
      html_topo = '<h1 ' + ttl.replace('margin:0', 'margin:44px 0 0 0') + tamanho(titulo, [[45, 80], [75, 66], [9e9, 54]])
        + 'px; line-height:1.06; letter-spacing:1px; text-transform:uppercase">' + esc(titulo) + '</h1>';
      html_miolo = '<div class="anton amarelo" style="font-size:' + (valor && valor.length <= 10 ? 236 : valor && valor.length <= 16 ? 180 : 130)
        + 'px; line-height:0.95; letter-spacing:1px">' + esc(valor) + '</div>';
    }
    paginas.push({ nome: 'arte', html: preencher('numero', { html_foto, tarja, html_topo, html_miolo, apoio: k.subtitulo || '', rodape }) });
  } else if (variante === 'citacao') {
    const q = partirCitacao(k.citacao) || { texto: k.citacao, autor: '', obra: '' };
    paginas.push({ nome: 'arte', html: preencher('citacao', { texto: q.texto, autor: q.autor, obra: q.obra,
      frase_px: tamanho(q.texto, [[80, 88], [140, 72], [200, 60], [9e9, 50]]) }) });
  } else {
    const frase = k.gancho || k.manchete || (pauta.pauta || {}).titulo_curto || '';
    const f = partirFrase(frase);
    paginas.push({ nome: 'arte', html: preencher('frase', { html_foto, tarja, frase_inicio: f.inicio, frase_fim: f.fim,
      apoio: k.subtitulo || k.manchete || '', rodape,
      frase_px: tamanho(frase, [[40, 132], [70, 112], [110, 94], [9e9, 78]]) }) });
  }
  return { variante, paginas };
}

let configTeste = null;   // testes: fixam o config sem depender do config.yml
const definirConfigTeste = c => { configTeste = c; };
const lerConfig = () => { if (configTeste) return configTeste; try { return require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', 'config.yml'), 'utf8')) || {}; } catch (e) { return {}; } };
// v13.1: CTA direcionado numa faixa amarela embaixo da punchline (último fato), em vez de um slide só para ele
const ctaNoUltimoSlide = () => lerConfig().cta_no_ultimo_slide === true;
const faixaCta = t => '<div style="background:#FEC901;color:#0C0C0C;margin:0 -80px 40px -80px;padding:40px 80px;font-family:Anton,sans-serif;'
  + 'font-size:' + (String(t).length <= 26 ? 64 : String(t).length <= 38 ? 54 : 46) + 'px;line-height:1.1;text-transform:uppercase">' + esc(t) + ' &#8599;</div>';
// v13.1: slide de princípio com moderação. Entra só quando o caso encaixa muito (principio_encaixe ≥ principio_nota_min)
// e no máximo principio_por_semana vezes em 7 dias (contando as artes já geradas). Puro, testável: recebe as pautas.
function decidirPrincipio(pauta, outras, agora = new Date(), cfg = lerConfig()) {
  if (pauta.formato !== 'carrossel') return false;
  const porSemana = cfg.principio_por_semana == null ? Infinity : Number(cfg.principio_por_semana);
  const notaMin = cfg.principio_nota_min == null ? 0 : Number(cfg.principio_nota_min);
  const nota = Number((pauta.conteudo || {}).principio_encaixe);
  if (notaMin > 0 && !(nota >= notaMin)) return false;
  const usados = (outras || []).filter(p => p && p.id !== pauta.id && p.status !== 'descartado' && p.arte
    && Date.parse(p.arte.gerada || '') > agora.getTime() - 7 * 86400000
    && (p.arte.arquivos || []).some(a => /-principio\.png$/i.test(a))).length;
  return usados < porSemana;
}
function pautasDoDisco(raiz) {
  const dir = path.join(raiz, 'pautas');
  try { return fs.readdirSync(dir).filter(n => /^J\d{6}-\d+\.json$/.test(n)).map(n => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (e) { return null; } }).filter(Boolean); }
  catch (e) { return []; }
}

// mesma regra do cliques.js: a escolha da pauta vale; sem escolha, vale o config.yml (slide_cta: false)
function semCtaArte(pauta) {
  if (pauta.sem_cta != null) return !!pauta.sem_cta;
  return lerConfig().slide_cta === false;
}

const CORTE = { x: 0, y: 0, width: 1080, height: 1350 };
function abrirChrome(extras = []) {   // extras: opções a mais do Chrome (robo/estilos.js)
  const puppeteer = require('puppeteer-core');
  const chrome = process.env.CHROME_PATH
    || ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  if (!chrome) throw new Error('Chrome não encontrado (defina CHROME_PATH)');
  return puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--force-color-profile=srgb', ...extras] });
}

// converte um PNG já gerado em JPEG (o Instagram só aceita JPEG). Serve para a arte
// feita antes da v4.0, que saiu só em PNG.
async function pngParaJpeg(png) {
  const jpg = String(png).replace(/\.png$/i, '.jpg');
  const uri = 'data:image/png;base64,' + fs.readFileSync(png).toString('base64');
  const browser = await abrirChrome();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: CORTE.width, height: CORTE.height });
    await page.setContent('<style>html,body{margin:0;background:#0C0C0C}img{display:block;width:' + CORTE.width + 'px;height:' + CORTE.height + 'px}</style><img src="' + uri + '">',
      { waitUntil: 'load', timeout: 60000 });
    await page.screenshot({ path: jpg, type: 'jpeg', quality: 92, clip: CORTE });
  } finally { await browser.close(); }
  return jpg;
}

// fotografa as páginas em PNG (para o Telegram) e em JPEG (para o Instagram)
async function renderizar(paginas, dirSaida) {
  fs.mkdirSync(dirSaida, { recursive: true });
  const browser = await abrirChrome();
  const arquivos = [];
  try {
    for (const p of paginas) {
      // 28/12/2026: uma aba por imagem. Na mesma aba, da 2ª em diante a espera da rede nunca terminava (20 s perdidos por slide)
      const page = await browser.newPage();
      // o Reel é 1080×1920; o resto do perfil é 1080×1350
      const corte = p.corte || CORTE;
      await page.setViewport({ width: corte.width, height: corte.height });
      // espera a rede assentar (a folha de estilos do Google Fonts e os arquivos das fontes): só pedir a fonte pelo nome
      // não bastava — antes de a folha chegar, o navegador nem sabe que a fonte existe e a capa saía na fonte reserva
      await page.setContent(p.html, { waitUntil: 'networkidle0', timeout: 20000 }).catch(() => {});
      // espera as fontes até 15s; sem internet, segue com a fonte reserva em vez de travar.
      // Pede as fontes pelo nome: o document.fonts.ready sozinho resolvia antes de o @import começar a baixar,
      // e a 1ª página saía na fonte reserva (aconteceu na 1ª tela do Reel J261121-2).
      await Promise.race([page.evaluate(() => Promise.all(['400 100px Anton', '400 40px Archivo', '700 40px Archivo']
        .map(f => document.fonts.load(f))).then(() => document.fonts.ready).then(() => window.__ajuste)), new Promise(x => setTimeout(x, 15000))]);
      const arq = path.join(dirSaida, p.nome + '.png');
      await page.screenshot({ path: arq, clip: corte });
      // o PNG é o original (Telegram); o JPEG é o que o Instagram aceita publicar (v4.0).
      // Sai do mesmo carregamento da página: não custa render nenhum a mais.
      if (!p.semJpeg) await page.screenshot({ path: path.join(dirSaida, p.nome + '.jpg'), type: 'jpeg', quality: 92, clip: corte });
      arquivos.push(arq);
      await page.close();
    }
  } finally { await browser.close(); }
  return arquivos;
}

// gera tudo de uma pauta: PNGs em pautas/<id>-arte/ (commitados pelo workflow)
// Estilo visual da capa (24/12/2026, robo/estilos.js): a foto de fundo é redesenhada (jornal, cordel, papel 3D...), sem repetir os
// últimos. Texto, tarja, números e rodapé não mudam. Falhou? Fica a foto natural.
async function fotoNoEstilo(pauta, raiz, foto) {
  if (!foto || !foto.dataUri) return foto;
  const est = require('./estilos'), cfg = lerConfig(), os = require('os');
  if (!est.podeAdaptar(foto)) return foto;   // foto de agência: sempre natural
  const texto = [(pauta.pauta || {}).titulo_curto, (pauta.conteudo || {}).gancho, (pauta.conteudo || {}).manchete].join(' ');
  const estilo = pauta.estilo_arte && (cfg.estilos || {}).ativo !== false ? pauta.estilo_arte
    : est.escolher(cfg, { capa: true, id: pauta.id, texto, usados: est.usadosNasPautas(path.join(raiz, 'pautas'), pauta.id, 'estilo_arte') });
  pauta.estilo_arte = estilo;
  if (estilo === 'natural') return foto;
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'estilo-')), [cab, dados] = foto.dataUri.split(',');
    const origem = path.join(dir, 'foto.' + (/png/.test(cab) ? 'png' : /webp/.test(cab) ? 'webp' : 'jpg'));
    fs.writeFileSync(origem, Buffer.from(dados, 'base64'));
    const pronta = await est.estilizarImagem(origem, path.join(dir, 'pronta.jpg'), estilo, { largura: 1080, altura: 1350, abrirNavegador: abrirChrome, id: pauta.id, texto });
    console.log('arte: foto no estilo "' + est.nomeDoEstilo(estilo) + '"');
    return Object.assign({}, foto, { estilo, dataUri: 'data:image/jpeg;base64,' + fs.readFileSync(pronta).toString('base64'), credito: est.creditoModificado(foto.credito) });
  } catch (e) { console.log('arte: estilo falhou (' + e.message + '), fica a foto natural'); pauta.estilo_arte = 'natural'; return foto; }
}

async function gerarArte(pauta, raiz, varianteForcada) {
  let foto = null;
  if (pauta.formato === 'carrossel') {   // 26/12: de quem é a vez no rodízio de capas (fica gravado na pauta)
    pauta.modelo_capa = require('./capas').escolherModelo(pauta, pautasDoDisco(raiz), lerConfig(), extrairValor([(pauta.conteudo || {}).capa_numero]));
    console.log('arte: capa do rodízio = ' + pauta.modelo_capa);
  }
  const colagem = pauta.formato === 'carrossel' && pauta.modelo_capa === 'colagem';
  const semFotoNaCapa = pauta.formato === 'carrossel' && !colagem && (pauta.modelo_capa !== 'atual' || escolherCapa(pauta) !== 'foto');   // v13.3: capa de número/documento não usa foto
  if (!pauta.sem_foto && !semFotoNaCapa) {
    // v12.6: agências públicas, Wikimedia, Openverse e Pixabay (ordem no config.yml), com conferência da IA
    try { foto = await require('./foto').buscarFotoDaPauta(pauta); } catch (e) { console.log('arte sem foto de fundo:', e.message); }
  }
  if (!colagem) foto = await fotoNoEstilo(pauta, raiz, foto);   // a colagem já tem o tratamento dela (preto e branco, como a capa de foto)
  // v13.1: decide uma vez por pauta (ajuste e nova foto mantêm a escolha)
  if (pauta.formato === 'carrossel' && pauta.com_principio == null) pauta.com_principio = decidirPrincipio(pauta, pautasDoDisco(raiz));
  const { variante, paginas } = montarArtes(pauta, varianteForcada, foto);
  const dir = path.join(raiz, 'pautas', pauta.id + '-arte');
  const arquivos = await renderizar(paginas, dir);
  return { variante, arquivos, foto: foto ? { credito: foto.credito, url: foto.url, banco: foto.banco || '', licenca: foto.licenca || '', livre: foto.livre || '', conferida: !!foto.conferida } : null };
}

module.exports = { htmlColagem, gerarCapaReel, fotoNoEstilo, lerConfig, escolherCapa, tipoDoSlide, CAPAS, comCtaFixo, cartaoNoReel, decidirPrincipio, definirConfigTeste, escolherVariante, montarArtes, extrairValor, valorNoTexto, partirFrase, partirCitacao, rodapeDe, gerarArte, renderizar, pngParaJpeg, montarReel, destacarValor, montarStory, capaDoPost, gerarStory, abrirChrome };
