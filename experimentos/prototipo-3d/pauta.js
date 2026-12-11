// Reel 3D de uma pauta real, com cenas escritas à mão (na versão final, quem escolhe é a IA).
// Sem voz nesta prévia: os horários das palavras são estimados pelo tamanho da fala.
// Uso: node experimentos/prototipo-3d/pauta.js <pasta-de-saída> <three.iife.js> <gsap.min.js>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { fontesCss } = require('../../robo/fontes');
const r3 = require('../../robo/reel3d');

const [saida, threeJs, gsapJs] = process.argv.slice(2);
const raiz = path.join(__dirname, '..', '..');
const pauta = JSON.parse(fs.readFileSync(path.join(raiz, 'pautas', 'J261210-2.json'), 'utf8'));
const roteiro = pauta.conteudo.roteiro;
const checados = (pauta.checagem.afirmacoes || []).filter(a => a.status === 'CONFIRMADO').map(a => a.texto);

// o que a IA vai escrever em cada bloco (campo "cena3d")
const pedidas = [
  { cenario: 'rua', personagens: [{ cargo: 'contribuinte', acao: 'susto', lado: 'esq' }], objeto: { tipo: 'numero', texto: '5%' }, sub: '5% SOBRE A RECEITA' },
  { cenario: 'congresso', personagens: [{ cargo: 'deputado', acao: 'apontar', lado: 'esq' }], objeto: { tipo: 'pilha', texto: 'R$ 100 MILHÕES' }, sub: 'QUEM FATURA ISSO' },
  { cenario: 'escritorio', personagens: [{ cargo: 'executivo', acao: 'segurar', lado: 'esq' }, { cargo: 'contribuinte', acao: 'susto', lado: 'dir' }], objeto: { tipo: 'repasse', de: 0, para: 1, texto: '5%' }, sub: 'A CONTA DESCE' },
  { cenario: 'plenario', personagens: [{ cargo: 'deputado', acao: 'comemorar', lado: 'esq' }, { cargo: 'contribuinte', acao: 'negar', lado: 'dir' }], objeto: { tipo: 'documento', titulo: 'FATURA', carimbo: 'SEU BOLSO' } },
];

// horários estimados: ~2,6 palavras por segundo + respiro de 0,45 s entre blocos (como o reel3 sem faster-whisper)
let t = 0; const cenas = [], fala = [];
roteiro.forEach((b, i) => {
  const ws = String(b.fala).split(/\s+/).filter(Boolean), dur = ws.length / 2.6 + 0.45;
  const destaques = new Set((b.destaques || []).join(' ').toLowerCase().split(/\s+/));
  ws.forEach((w, j) => fala.push([w, +(t + j * (dur - 0.45) / ws.length).toFixed(3), destaques.has(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')) ? 1 : 0]));
  const { cena, avisos } = r3.conferirCena(pedidas[i], checados);
  if (avisos.length) console.log('bloco ' + (i + 1) + ': ' + avisos.join(' · '));
  cenas.push(Object.assign(cena, { ini: +t.toFixed(3), fim: +(t + dur).toFixed(3), titulo: b.tela, sub: pedidas[i].sub || '' }));
  t += dur;
});
const T = +t.toFixed(2);

const proj = path.join(saida, 'hf');
fs.rmSync(proj, { recursive: true, force: true });
r3.prepararProjeto(proj, { threeJs, gsapJs, trilha: path.join(raiz, 'assets', 'trilhas', 'propria-pulso.mp3'),
  html: r3.montarHtml({ cenas, fala, duracao: T, fontesCss: fontesCss(), audio: 'assets/trilha.mp3', aviso: 'prévia 3D · ' + pauta.id + ' · sem voz' }) });
const bin = process.env.HYPERFRAMES_BIN || path.join(require('os').homedir(), '.cache', 'jararaca-hyperframes', 'node_modules', '.bin', 'hyperframes');
const bruto = path.join(saida, 'bruto.mp4'), final = path.join(saida, pauta.id + '-3d.mp4');
const t0 = Date.now();
execFileSync(bin, ['render', '-o', bruto], { cwd: proj, stdio: 'inherit', timeout: 1800000, env: Object.assign({}, process.env, { HYPERFRAMES_SKIP_SKILLS: '1' }) });
const seg = (Date.now() - t0) / 1000;
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', bruto, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-maxrate', '5M', '-bufsize', '10M',
  '-pix_fmt', 'yuv420p', '-af', 'afade=t=out:st=' + (T - 1.2) + ':d=1.2,volume=0.6', '-c:a', 'aac', '-movflags', '+faststart', final]);
console.log('render: ' + seg.toFixed(1) + ' s para ' + T + ' s de vídeo → ' + final);
