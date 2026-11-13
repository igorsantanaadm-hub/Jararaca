// 🐍 Gerador de artes do Jararaca — v3.0 (Fase 3)
// Preenche os templates (robo/templates) com os dados da pauta e fotografa em PNG 1080×1350.
// Variantes da imagem única: CONTRASTE (incoerência com Lado A/B) > NÚMERO (valor checado) > CITAÇÃO (literal) > FRASE.
// Carrossel: capa (gancho) → um fato por slide → princípio → CTA.
const fs = require('fs');
const path = require('path');

const DIR_TPL = path.join(__dirname, 'templates');
const BASE = () => fs.readFileSync(path.join(DIR_TPL, 'base.css'), 'utf8');
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// tamanho de fonte que cabe: quanto mais texto, menor a letra (faixas calibradas nos exemplos aprovados)
function tamanho(texto, faixas) {
  const n = String(texto || '').length;
  for (const [max, px] of faixas) if (n <= max) return px;
  return faixas[faixas.length - 1][1];
}

function preencher(nome, dados) {
  let html = fs.readFileSync(path.join(DIR_TPL, nome + '.html'), 'utf8').replace('{{base}}', BASE());
  for (const [k, v] of Object.entries(dados)) html = html.split('{{' + k + '}}').join(esc(v));
  return html.replace(/\{\{[a-z_]+\}\}/g, '');
}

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
  return 'Fonte: ' + (v.join(', ') || '—') + (data ? ' · ' + data : '');
}

// acha o número forte: dinheiro > percentual > número grande com unidade
function extrairValor(textos) {
  const t = textos.filter(Boolean).join(' | ');
  let m = t.match(/R\$\s?[\d.,]+\s?(?:mil(?:h[õo]es|h[ãa]o)?|bilh(?:[õo]es|[ãa]o)|trilh(?:[õo]es|[ãa]o))?/i);
  if (m) return m[0].replace(/\s+/g, ' ').trim().toUpperCase();
  m = t.match(/\d+(?:[.,]\d+)?\s?%/);
  if (m) return m[0].trim();
  m = t.match(/\d[\d.,]*\s?(?:mil(?:h[õo]es|h[ãa]o)?|bilh(?:[õo]es|[ãa]o)|anos|vezes|meses)/i);
  if (m) return m[0].replace(/\s+/g, ' ').trim().toUpperCase();
  return null;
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
function montarArtes(pauta, varianteForcada) {
  const k = pauta.conteudo || {}, c = pauta.checagem || {};
  const rodape = rodapeDe(pauta);
  const tarja = (pauta.pauta && pauta.pauta.tema_manual) || 'Jararaca';
  const paginas = [];

  if (pauta.formato === 'carrossel') {
    const f = partirFrase(k.gancho || k.manchete || (pauta.pauta || {}).titulo_curto);
    paginas.push({ nome: '01-capa', html: preencher('capa', { tarja, frase_inicio: f.inicio, frase_fim: f.fim, rodape,
      frase_px: tamanho(k.gancho, [[40, 120], [70, 104], [110, 88], [9e9, 72]]) }) });
    (k.slides || []).forEach((s, i) => paginas.push({ nome: String(i + 2).padStart(2, '0') + '-fato', html: preencher('slide', {
      num: 'Fato ' + (i + 1), titulo: s.titulo, texto: s.texto, rodape, pagina: (i + 2) + '/' + ((k.slides || []).length + 3) }) }));
    const principio = String(k.principio || '').split(/(?<=[.;])\s/)[0] || k.principio;
    paginas.push({ nome: String((k.slides || []).length + 2).padStart(2, '0') + '-principio', html: preencher('principio', { texto: principio }) });
    paginas.push({ nome: String((k.slides || []).length + 3).padStart(2, '0') + '-cta', html: preencher('cta', { cta: k.cta || 'Manda pro amigo.', rodape }) });
    return { variante: 'carrossel', paginas };
  }

  const variante = varianteForcada || escolherVariante(pauta);
  if (variante === 'contraste') {
    const maior = Math.max(String(c.lado_a || '').length, String(c.lado_b || '').length);
    paginas.push({ nome: 'arte', html: preencher('contraste', { lado_a: c.lado_a, lado_b: c.lado_b, rodape,
      lado_px: maior <= 60 ? 76 : maior <= 100 ? 62 : 50 }) });
  } else if (variante === 'numero') {
    const valor = extrairValor([k.manchete, k.subtitulo, k.gancho]);
    const titulo = k.manchete || (pauta.pauta || {}).titulo_curto || '';
    paginas.push({ nome: 'arte', html: preencher('numero', { tarja, titulo, valor, apoio: k.subtitulo || '', rodape,
      titulo_px: tamanho(titulo, [[45, 72], [75, 60], [9e9, 50]]),
      valor_px: valor && valor.length <= 10 ? 236 : valor && valor.length <= 16 ? 180 : 130 }) });
  } else if (variante === 'citacao') {
    const q = partirCitacao(k.citacao) || { texto: k.citacao, autor: '', obra: '' };
    paginas.push({ nome: 'arte', html: preencher('citacao', { texto: q.texto, autor: q.autor, obra: q.obra,
      frase_px: tamanho(q.texto, [[80, 80], [140, 66], [200, 56], [9e9, 46]]) }) });
  } else {
    const frase = k.gancho || k.manchete || (pauta.pauta || {}).titulo_curto || '';
    const f = partirFrase(frase);
    paginas.push({ nome: 'arte', html: preencher('frase', { tarja, frase_inicio: f.inicio, frase_fim: f.fim,
      apoio: k.subtitulo || k.manchete || '', rodape,
      frase_px: tamanho(frase, [[40, 120], [70, 104], [110, 88], [9e9, 72]]) }) });
  }
  return { variante, paginas };
}

// fotografa as páginas em PNG (só aqui entra o Chrome)
async function renderizar(paginas, dirSaida) {
  const puppeteer = require('puppeteer-core');
  const chrome = process.env.CHROME_PATH
    || ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  if (!chrome) throw new Error('Chrome não encontrado (defina CHROME_PATH)');
  fs.mkdirSync(dirSaida, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--force-color-profile=srgb'] });
  const arquivos = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1080, height: 1350 });
    for (const p of paginas) {
      await page.setContent(p.html, { waitUntil: 'domcontentloaded', timeout: 60000 });
      // espera as fontes até 15s; sem internet, segue com a fonte reserva em vez de travar
      await Promise.race([page.evaluate(() => document.fonts.ready), new Promise(x => setTimeout(x, 15000))]);
      const arq = path.join(dirSaida, p.nome + '.png');
      await page.screenshot({ path: arq, clip: { x: 0, y: 0, width: 1080, height: 1350 } });
      arquivos.push(arq);
    }
  } finally { await browser.close(); }
  return arquivos;
}

// gera tudo de uma pauta: PNGs em pautas/<id>-arte/ (commitados pelo workflow)
async function gerarArte(pauta, raiz, varianteForcada) {
  const { variante, paginas } = montarArtes(pauta, varianteForcada);
  const dir = path.join(raiz, 'pautas', pauta.id + '-arte');
  const arquivos = await renderizar(paginas, dir);
  return { variante, arquivos };
}

module.exports = { escolherVariante, montarArtes, extrairValor, partirFrase, partirCitacao, rodapeDe, gerarArte, renderizar };
