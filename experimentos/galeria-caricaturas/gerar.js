// Galeria das caricaturas do config.yml (v14.1): 3 por quadro, para o dono conferir antes de marcar "aprovado: true".
// Uso: node experimentos/galeria-caricaturas/gerar.js [pasta-de-saída]   → quadro-1.png … e galeria.png (todos juntos)
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const raizRepo = path.join(__dirname, '..', '..');
const R3D = require(path.join(raizRepo, 'robo', 'reel3d'));
const reel3 = require(path.join(raizRepo, 'robo', 'reel3'));
const yaml = require(path.join(raizRepo, 'node_modules', 'js-yaml'));
const saida = path.resolve(process.argv[2] || path.join(__dirname, 'saida'));
const cfg = yaml.load(fs.readFileSync(path.join(raizRepo, 'config.yml'), 'utf8'));
const lista = cfg.caricaturas || [];
const D = 3, cenas = [];
for (let i = 0; i < lista.length; i += 3) {
  const grupo = lista.slice(i, i + 3), k = cenas.length;
  cenas.push({ ini: k * D, fim: (k + 1) * D, cenario: 'plenario', titulo: 'CARICATURAS ' + (k + 1),
    personagens: grupo.map((c, j) => ({ cargo: c.cargo || 'deputado', acao: 'parado', lado: ['esq', 'centro', 'dir'][j], etiqueta: c.etiqueta || c.nome, aparencia: c.aparencia || {} })) });
}
const total = cenas.length * D;
const proj = path.join(saida, 'hf');
fs.mkdirSync(proj, { recursive: true });
R3D.prepararProjeto(proj, { html: R3D.montarHtml({ cenas, fala: [], duracao: total, fontesCss: require(path.join(raizRepo, 'robo', 'fontes')).fontesCss(), gsapSrc: reel3.GSAP, rodape: 'Prévia interna: nada disto vai ao ar sem "aprovado: true"' }) });
(async () => {
  const { chromium } = require('playwright');
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await nav.newPage({ viewport: { width: 1080, height: 1920 } });
  pg.on('pageerror', e => console.error('PAGEERROR', e.message));
  await pg.goto('file://' + path.join(proj, 'index.html'));
  await pg.waitForFunction(() => window.__desenhar, null, { timeout: 60000 });
  await pg.waitForTimeout(1500);
  const quadros = [];
  for (let k = 0; k < cenas.length; k++) {
    await pg.evaluate(t => window.__desenhar(t), k * D + 2.2);
    await pg.waitForTimeout(150);
    const arq = path.join(saida, 'quadro-' + (k + 1) + '.png');
    await pg.screenshot({ path: arq }); quadros.push(arq);
  }
  await nav.close();
  const col = 3, lin = Math.ceil(quadros.length / col);
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...quadros.flatMap(q => ['-i', q]), '-filter_complex',
    quadros.map((_, i) => `[${i}]crop=1080:1100:0:500,scale=540:-1[q${i}]`).join(';') + ';' + quadros.map((_, i) => `[q${i}]`).join('') +
    `xstack=inputs=${quadros.length}:layout=` + quadros.map((_, i) => `${(i % col) * 540}_${Math.floor(i / col) * 550}`).join('|') + ':fill=white', path.join(saida, 'galeria.png')]);
  console.log('galeria:', path.join(saida, 'galeria.png'), quadros.length, 'quadros,', lin, 'linhas');
})().catch(e => { console.error(e); process.exit(1); });
