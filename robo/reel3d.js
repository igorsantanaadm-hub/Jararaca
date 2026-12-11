// 🐍 Reel 3D (v14.0, em construção): bonecos de blocos montados a partir de um kit fixo.
// A IA (próxima etapa) escolhe, para cada bloco do roteiro, um cenário, até 3 personagens (por cargo, nunca
// gente real) e um objeto, só com o vocabulário abaixo. Este módulo confere a escolha (regras puras, testáveis)
// e monta a página que o HyperFrames renderiza com o kit (robo/templates/reel3d-kit.js).
const fs = require('fs');
const path = require('path');

const CENARIOS = ['congresso', 'plenario', 'rua', 'escritorio'];
const CARGOS = ['deputado', 'senador', 'ministro', 'juiz', 'executivo', 'contribuinte', 'comerciante', 'trabalhador'];
const ACOES = ['parado', 'apontar', 'comemorar', 'susto', 'negar', 'falar', 'segurar'];
const LADOS = ['esq', 'dir', 'centro'];
const OBJETOS = ['blocos', 'barras', 'pilha', 'numero', 'documento', 'repasse'];
const CORES_BLOCO = ['verm', 'azul', 'cinza', 'verde', 'amarelo'];

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const curto = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const numeros = s => (String(s || '').match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/[.,]/g, ''));

// confere a cena que a IA montou: troca o que está fora do kit pelo padrão e tira do objeto todo texto com
// número que não esteja entre os números já checados da pauta (os mesmos que podem ir para a tela).
// Devolve { cena, avisos } — nunca lança: cena estranha vira cena simples, não derruba o Reel.
function conferirCena(bruta, numerosChecados) {
  const ok = new Set((numerosChecados || []).flatMap(numeros));
  const avisos = [];
  const b = bruta || {};
  const numOk = txt => { const ns = numeros(txt); const fora = ns.filter(n => !ok.has(n)); if (fora.length) avisos.push('número fora dos fatos no objeto: ' + fora.join(', ')); return !fora.length; };
  const cena = {
    cenario: CENARIOS.includes(b.cenario) ? b.cenario : (avisos.push('cenário desconhecido: ' + b.cenario), 'congresso'),
    personagens: (Array.isArray(b.personagens) ? b.personagens : []).slice(0, 3).map(p => ({
      cargo: CARGOS.includes(p && p.cargo) ? p.cargo : (avisos.push('cargo desconhecido: ' + (p && p.cargo)), 'contribuinte'),
      acao: ACOES.includes(p && p.acao) ? p.acao : 'parado',
      lado: LADOS.includes(p && p.lado) ? p.lado : undefined,
    })),
    objeto: null,
  };
  const o = b.objeto || {};
  if (o.tipo === 'blocos') {
    const rot = (o.rotulos || []).map(r => curto(r, 6)).slice(0, 12);
    if (rot.length >= 2 && rot.every(numOk)) cena.objeto = { tipo: 'blocos', rotulos: rot, cores: rot.map((r, i) => CORES_BLOCO.includes((o.cores || [])[i]) ? o.cores[i] : 'cinza') };
  } else if (o.tipo === 'barras') {
    const it = (o.itens || []).slice(0, 4).map(x => ({ rotulo: curto(x.rotulo, 14), valor: +x.valor || 0, texto: curto(x.texto, 14) }));
    if (it.length >= 2 && it.every(x => x.valor > 0 && numOk(x.texto) && numOk(x.rotulo) && numOk(String(x.valor)))) cena.objeto = { tipo: 'barras', itens: it };
  } else if (['pilha', 'numero'].includes(o.tipo)) {
    const t = curto(o.texto, 16); if (t && numOk(t)) cena.objeto = { tipo: o.tipo, texto: t };
  } else if (o.tipo === 'documento') {
    const t = curto(o.titulo, 18), c = curto(o.carimbo, 12); if (t && numOk(t) && numOk(c)) cena.objeto = { tipo: 'documento', titulo: t, carimbo: c };
  } else if (o.tipo === 'repasse') {
    const t = curto(o.texto, 10); const n = cena.personagens.length;
    if (n >= 2 && numOk(t)) cena.objeto = { tipo: 'repasse', de: Math.min(n - 1, +o.de || 0), para: Math.min(n - 1, o.para == null ? 1 : +o.para), texto: t };
  } else if (o.tipo) avisos.push('objeto desconhecido: ' + o.tipo);
  if (o.tipo && !cena.objeto && !avisos.length) avisos.push('objeto ' + o.tipo + ' incompleto: saiu sem objeto');
  if (!cena.personagens.length && !cena.objeto) cena.personagens.push({ cargo: 'contribuinte', acao: 'parado' });
  return { cena, avisos };
}

// página do HyperFrames. cenas: [{ini, fim, titulo, sub, cenario, personagens, objeto}] · fala: [[palavra, ini, destaque]]
function montarHtml({ cenas, fala, duracao, fontesCss, audio, aviso }) {
  const L = 1080, A = 1920, T = +duracao;
  return `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=${L}, height=${A}" />
<script src="assets/gsap.js"></script>
<script src="assets/three.js"></script>
<style>
${fontesCss || ''}
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:${L}px; height:${A}px; overflow:hidden; background:#8FC9F2; }
#root { position:relative; width:${L}px; height:${A}px; overflow:hidden; font-family:'Anton',sans-serif; }
#palco, #palco canvas { position:absolute; left:0; top:0; width:${L}px; height:${A}px; }
#titulo { position:absolute; left:50%; top:150px; transform:translateX(-50%); text-align:center; white-space:nowrap; }
#titulo .t { display:inline-block; background:#0C0C0C; color:#FEC901; font-size:112px; line-height:.98; padding:22px 40px 14px; text-transform:uppercase; box-shadow:10px 10px 0 #FEC901; }
#titulo .s { margin-top:28px; display:inline-block; background:#FEC901; color:#0C0C0C; font-size:50px; padding:10px 26px 4px; letter-spacing:1px; }
#legenda { position:absolute; left:50%; top:1640px; transform:translateX(-50%); font-size:118px; text-transform:lowercase; white-space:nowrap;
  -webkit-text-stroke:14px #0C0C0C; paint-order:stroke fill; text-shadow:0 8px 0 #0C0C0C; color:#fff; }
.marca { position:absolute; right:40px; top:40px; font-size:38px; color:#0C0C0C; background:#FEC901; padding:8px 18px 2px; letter-spacing:2px; }
.aviso { position:absolute; left:40px; bottom:40px; font-family:'Archivo'; font-weight:700; font-size:26px; color:rgba(12,12,12,.55); }
#flash { position:absolute; inset:0; background:#fff; opacity:0; }
#barra { position:absolute; left:0; top:0; height:12px; width:0; background:#FEC901; }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${T.toFixed(2)}" data-width="${L}" data-height="${A}">
  ${audio ? `<audio id="audio" src="${esc(audio)}" data-start="0" data-duration="${T.toFixed(2)}" data-track-index="1"></audio>` : ''}
  <div id="palco"></div>
  <div id="flash"></div>
  <div id="titulo"><div class="t"></div><br><div class="s"></div></div>
  <div id="legenda"></div>
  <div class="marca">@JARARACACORP</div>
  ${aviso ? `<div class="aviso">${esc(aviso)}</div>` : ''}
  <div id="barra"></div>
</div>
<script>window.DURACAO = ${T}; window.CENAS = ${JSON.stringify(cenas)}; window.FALA = ${JSON.stringify(fala)};</script>
<script src="assets/kit.js"></script>
</body></html>
`;
}

// copia o kit e as bibliotecas para a pasta do projeto do HyperFrames
function prepararProjeto(proj, { threeJs, gsapJs, trilha, html }) {
  fs.mkdirSync(path.join(proj, 'assets'), { recursive: true });
  fs.copyFileSync(threeJs, path.join(proj, 'assets', 'three.js'));
  fs.copyFileSync(gsapJs, path.join(proj, 'assets', 'gsap.js'));
  fs.copyFileSync(path.join(__dirname, 'templates', 'reel3d-kit.js'), path.join(proj, 'assets', 'kit.js'));
  if (trilha) fs.copyFileSync(trilha, path.join(proj, 'assets', 'trilha.mp3'));
  fs.writeFileSync(path.join(proj, 'index.html'), html);
  fs.writeFileSync(path.join(proj, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' }, media: { autoProxy: true } }, null, 2));
}

module.exports = { CENARIOS, CARGOS, ACOES, LADOS, OBJETOS, CORES_BLOCO, conferirCena, montarHtml, prepararProjeto };
