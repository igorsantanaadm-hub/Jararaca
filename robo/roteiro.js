// 🐍 Robô Jararaca — ROTEIRO DO IGOR (04/12/2026)
// O Igor escreve o roteiro à mão e o robô monta o post com o texto EXATAMENTE como veio.
// Pedido: /pauta roteiro <formato>: <texto>   (formato: reel, carrossel, imagem ou youtube; sem formato = reel)
// Decisões do Igor: o robô CONFIA no roteiro (sem pesquisa nem checagem), NÃO mexe no texto e faz o formato pedido.
// A IA só preenche o que o roteiro não traz: telas, destaques e vídeo de fundo do Reel, notas visuais, legenda, story e o cartão.
// As travas de linguagem rodam como sempre, mas só AVISAM (aparecem no cartão); nada é barrado.
//
// Como o texto vira post (separe as partes com uma linha em branco):
//   reel / youtube → cada parte é um bloco da narração (a fala é o seu texto). No youtube, uma linha "# Título" abre um capítulo.
//                    linha que começa com ">>" não é falada: vira um RECORTE de jornal na tela (30/12/2026), nesta ordem:
//                    >> Veículo | data | frase copiada da matéria | quem falou (opcional) | palavras da fala em que ele entra (opcional)
//   carrossel      → cada parte é um slide: 1ª linha = título, o resto = texto.
//   imagem         → 1ª linha = título, o resto = texto de apoio.

const FORMATO_ROTEIRO = { reel_narrado: '🎙️ Reel narrado', carrossel: '🗂️ Carrossel', imagem: '🖼️ Imagem única', youtube_longo: '▶️ Vídeo longo do YouTube' };

// é um roteiro? ("roteiro", "roteiro reel:", "roteiro carrossel" …) → { formato, texto } ou null
function lerRoteiro(pedido) {
  const m = String(pedido || '').match(/^\s*roteiro\b[ \t]*([^\n:]*?)[ \t]*(?::|\n|$)([\s\S]*)$/i);
  if (!m) return null;
  const f = m[1].toLowerCase();
  let formato = /youtube|longo/.test(f) ? 'youtube_longo' : /carross/.test(f) ? 'carrossel' : /imagem|card/.test(f) ? 'imagem' : /reel|v[ií]deo/.test(f) ? 'reel_narrado' : '';
  let texto = m[2];
  if (!formato) texto = String(pedido).replace(/^\s*roteiro\b[ \t]*/i, '');   // "roteiro O governo…" sem formato: tudo é texto
  return { formato: formato || 'reel_narrado', texto: String(texto).replace(/\r/g, '').trim() };
}

// partes separadas por linha em branco; sem linha em branco, cada linha vira uma parte
function partes(texto) {
  let ps = texto.split(/\n[ \t]*\n+/).map(x => x.trim()).filter(Boolean);
  if (ps.length === 1 && ps[0].includes('\n')) ps = ps[0].split('\n').map(x => x.trim()).filter(Boolean);
  return ps;
}
const frases = t => String(t).match(/[^.!?…]+[.!?…]+["”')]*|[^.!?…]+$/g)?.map(x => x.trim()).filter(Boolean) || [];
const palavras = t => String(t || '').split(/\s+/).filter(Boolean).length;
const mmss = s => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');

// ">> O Povo | 11/05/2021 | frase da matéria | Fulano, deputado | ele diz" → { veiculo, data, trecho, autor, quando }
// sem veículo, data ou frase não há prova para mostrar: devolve null
function lerRecorte(linha) {
  const m = String(linha || '').match(/^\s*>>\s*(.+)$/);
  if (!m) return null;
  const [veiculo, data, trecho, autor, quando] = m[1].split('|').map(x => x.trim());
  if (!veiculo || !data || !trecho) return null;
  return { veiculo, data, trecho: trecho.replace(/^["“]|["”]$/g, ''), autor: autor || '', quando: quando || '' };
}

// o esqueleto do post, só com o texto do Igor (a IA completa o resto)
function esqueleto(formato, texto) {
  const ps = partes(texto);
  if (!ps.length) return null;
  if (formato === 'reel_narrado' || formato === 'youtube_longo') {
    let seg = 0, capitulo = '';
    const roteiro = [];
    for (const parte of ps) {
      const linhas = parte.split('\n');
      while (linhas.length && /^#/.test(linhas[0].trim())) capitulo = linhas.shift().replace(/^#+\s*/, '').trim();
      const recortes = linhas.map(lerRecorte).filter(Boolean);
      const fala = linhas.filter(l => !/^\s*>>/.test(l)).join(' ').replace(/\s+/g, ' ').trim();
      if (!fala) continue;
      const b = { tempo: mmss(seg), fala };
      if (recortes.length && formato === 'reel_narrado') b.recortes = recortes;
      if (formato === 'youtube_longo' && capitulo) { b.capitulo = capitulo; capitulo = ''; }
      seg += palavras(fala) / 2.5;
      roteiro.push(b);
    }
    return roteiro.length ? { roteiro, gancho: frases(roteiro[0].fala)[0] || roteiro[0].fala } : null;
  }
  if (formato === 'carrossel') {
    const slides = ps.map(x => { const l = x.split('\n'); return { titulo: l[0].trim(), texto: l.slice(1).join(' ').replace(/\s+/g, ' ').trim() }; });
    return { slides, gancho: slides[0].titulo };
  }
  const l = ps.join('\n').split('\n');
  return { manchete: l[0].trim(), subtitulo: l.slice(1).join(' ').replace(/\s+/g, ' ').trim(), gancho: l[0].trim() };
}

// a pauta "de mentira" que o resto do robô espera (arte, Reel, publicar e os botões leem estes campos)
function pautaDoRoteiro(d, rot, esq) {
  const titulo = String(esq.gancho || rot.texto.split('\n')[0]).slice(0, 120);
  return { id: 1, titulo_curto: titulo, tema_manual: '', formato: rot.formato, formato_motivo: 'você pediu esse formato', segundo_formato: '',
    nota: 10, duracao: [5, 3600],   // a duração é a do seu texto: o robô não reclama
    noticia: { titulo, link: 'roteiro do Igor', data: Date.now(), chave: d.chave(titulo), assunto: titulo, veiculo: 'roteiro do Igor', encomenda: true, roteiro: true } };
}

// os recortes que vão aparecer, para o Igor conferir antes de aprovar
function linhasDeRecorte(roteiro) {
  const l = (roteiro || []).flatMap((b, i) => (b.recortes || []).map(r => (i + 1) + ') ' + r.veiculo + ', ' + r.data + ': "' + r.trecho + '"' + (r.autor ? ' — ' + r.autor : '')));
  return l.length ? ['', '📰 RECORTES NA TELA:'].concat(l) : [];
}

// 30/12/2026: 8 blocos exatos + cena3d (cheia de enums) = HTTP 400 "too many states" no Gemini, como no vídeo longo em 20/12.
// Roteiro com recorte (que nunca sai em 3D) ou com mais de 6 blocos vai com o esquema leve: sem cena 3D, sem slides e sem
// quantidade travada. O pedido já diz quantos blocos são, e a fala vem sempre do texto do Igor.
function ajustarEsquema(schema, esq) {
  const props = schema.properties;
  if (esq.roteiro) {
    const n = esq.roteiro.length;
    if (n > 6 || esq.roteiro.some(b => (b.recortes || []).length)) { delete props.roteiro.items.properties.cena3d; delete props.slides; }
    else Object.assign(props.roteiro, { minItems: n, maxItems: n });
  }
  if (esq.slides) Object.assign(props.slides, { minItems: esq.slides.length, maxItems: esq.slides.length });
  return schema;
}

// faz o post. Mesmo formato de resposta que diario.produzir: { ok, msg, cartao, k, c, materias, alertas, revisao }
async function produzir(d, rot, id) {
  const esq = esqueleto(rot.formato, rot.texto);
  if (!esq) return { ok: false, motivo: 'o roteiro veio vazio' };
  const p = pautaDoRoteiro(d, rot, esq);
  // sem checagem: o próprio roteiro vale como "fato" (assim as travas não acusam os números do seu texto)
  const c = { afirmacoes: [{ texto: rot.texto.replace(/\s+/g, ' '), status: 'ROTEIRO DO IGOR', fontes: [], veiculos: [] }], status_atual: 'EM VIGOR' };

  const schema = ajustarEsquema(d.schemaConteudo(p), esq);
  const n = (esq.roteiro || esq.slides || []).length;
  const fixo = esq.roteiro ? 'ROTEIRO (blocos numerados; a fala de cada bloco é esta, palavra por palavra):\n' + esq.roteiro.map((b, i) => (i + 1) + '. ' + b.fala).join('\n')
    : esq.slides ? 'SLIDES (título — texto):\n' + esq.slides.map((s, i) => (i + 1) + '. ' + s.titulo + ' — ' + s.texto).join('\n')
    : 'IMAGEM:\nTítulo: ' + esq.manchete + '\nApoio: ' + esq.subtitulo;
  const k = await d.gemini(d.SISTEMA_TEXTO(),
    'FORMATO: ' + p.formato + '\n\nO TEXTO ABAIXO FOI ESCRITO PELO DONO E É FINAL. Não há fatos checados: o roteiro é a fonte. '
    + 'Devolva ' + (esq.roteiro ? 'exatamente ' + n + ' blocos no roteiro, na mesma ordem, com a fala COPIADA SEM MUDAR NADA; preencha tela, destaques (um por frase da fala), visual e busca de cada bloco'
      : esq.slides ? 'exatamente ' + n + ' slides, na mesma ordem, com título e texto COPIADOS SEM MUDAR NADA; preencha só o visual'
      : 'a manchete e o subtítulo COPIADOS SEM MUDAR NADA; preencha a nota_visual')
    + '. Use como gancho a 1ª frase do texto. A legenda, o story, a enquete e o cartão você escreve, só com o que está no texto do dono (o cartão_aconteceu resume o texto em 1 ou 2 frases).'
    + (p.formato === 'youtube_longo' ? ' Escreva também titulo_youtube e texto_capa.' : '')
    + '\n\n' + fixo, schema, 0.4, 'Roteiro', d.cfg && d.cfg.modelo_texto);

  // o texto do Igor por cima do que a IA devolveu (garante "exatamente")
  k.gancho = esq.gancho; k.ganchos_alternativos = [];
  k.incoerencia_tipo = 'não se aplica'; k.flagrante_factual = ''; k.flagrante_ironico = '';
  if (esq.roteiro) k.roteiro = esq.roteiro.map((b, i) => {
    const ia = (k.roteiro || [])[i] || {};
    const nf = frases(b.fala).length;
    let dest = (ia.destaques || []).filter(Boolean).slice(0, nf);
    const bloco = Object.assign({ tela: '', visual: '', busca: '' }, ia, b, { destaques: dest });
    if (!String(bloco.tela || '').trim()) bloco.tela = require('./reel3').palavraChave(b.fala);   // a IA devolveu bloco a menos: a tela não fica vazia
    return bloco;
  });
  if (esq.slides) k.slides = esq.slides.map((s, i) => Object.assign({ visual: '' }, (k.slides || [])[i] || {}, s));
  if (esq.manchete !== undefined) { k.manchete = esq.manchete; k.subtitulo = esq.subtitulo; }

  const { alertas, corpo } = d.travas(p, k, c);
  const cartao = d.cartao(p, c, k, alertas, id);
  const msg = ['✍️ ROTEIRO SEU — sem pesquisa e sem checagem (você pediu). O texto saiu exatamente como você escreveu.', ''].concat(corpo, [
    ...linhasDeRecorte(k.roteiro),
    '', '✍️ LEGENDA (escrita pela IA a partir do roteiro):', d.legendaFinal(k),
    '', '📱 STORY: ' + k.story + ' — Enquete: ' + ((k.enquete || []).filter(Boolean).join(' / ') || '—'),
    '', '🛡️ TRAVAS: ' + (alertas.length ? '⚠️ ' + alertas.join(' | ') : '✅ nenhum alerta'),
    'Nada foi publicado: material para a sua aprovação.']).join('\n');
  return { ok: true, p, msg, cartao, k, c, materias: [], alertas, revisao: [] };
}

module.exports = { lerRoteiro, lerRecorte, linhasDeRecorte, ajustarEsquema, esqueleto, produzir, FORMATO_ROTEIRO };
