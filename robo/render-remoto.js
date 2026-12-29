// 🐍 Render remoto do vídeo — v10.0
//   node robo/render-remoto.js J261130-1
// Roda no repositório PÚBLICO de mídia (jararaca-midia, workflow "Render"), que tem minutos ilimitados no GitHub.
// Monta o vídeo de UMA pauta aprovada com o mesmo código do robô (voz, telas, trilha), manda no Telegram com os
// botões de publicar e grava a pauta; o workflow devolve pautas/ ao repositório privado.
// Nada aqui publica: publicar continua sendo um clique do dono, processado no robô privado.
process.env.RENDER_LOCAL = '1';   // aqui o vídeo é montado de verdade (não pede de novo ao render remoto)
const c = require('./cliques');

const log = (...a) => console.log(new Date().toISOString(), ...a);
const aprovada = p => p.status === 'aprovado' || p.status === 'aprovado_com_alertas';

// aprovada, ou pendente com a prévia pedida pelo botão 👁 (o vídeo vai com os botões de aprovar, não de publicar)
const podeMontar = p => aprovada(p) || (!!p.previa_pedida && p.status !== 'descartado' && p.status !== 'publicado');

const git = (...a) => require('child_process').execFileSync('git', a, { encoding: 'utf8', timeout: 60000 });
// A pauta como está AGORA no main (sem mexer nos arquivos daqui): null se não der para ler
function pautaNoMain(id) {
  try { git('fetch', '-q', 'origin', 'main'); return JSON.parse(git('show', 'origin/main:pautas/' + id + '.json')); }
  catch (e) { log('não consegui reler o main: ' + e.message); return null; }
}
function juntarComOMain(feita, doMain = pautaNoMain(feita.id)) {
  if (!doMain) return feita;
  const ja = new Set((doMain.historico || []).map(h => h.ts + '|' + h.acao));
  const novos = (feita.historico || []).filter(h => !ja.has(h.ts + '|' + h.acao));
  const marca = acao => { doMain.historico = (doMain.historico || []).concat(novos, acao ? [{ ts: new Date().toISOString(), acao }] : []); };
  if (!feita.arte) { doMain.falhas_arte = feita.falhas_arte; delete doMain.previa_pedida; marca(); return doMain; }
  if ((doMain.versao || 1) !== (feita.versao || 1) || doMain.status === 'descartado' || doMain.arte) {
    log(feita.id + ': a pauta mudou enquanto o vídeo era montado — o vídeo não vale para a versão nova');
    for (const a of (feita.arte.arquivos || []).concat(feita.arte.capa || [])) { try { require('fs').rmSync(require('path').join(__dirname, '..', a), { force: true }); } catch (e) {} }
    marca('vídeo montado para uma versão antiga: não usado'); return doMain;
  }
  doMain.arte = feita.arte;
  if (feita.estilo_reel) doMain.estilo_reel = feita.estilo_reel;   // o rodízio de estilos precisa saber o que já saiu
  delete doMain.previa_pedida; if (!feita.arte.previa) delete doMain.falhas_arte;
  marca(); return doMain;
}

async function renderizar(id) {
  if (!/^J\d{6}-\d+$/.test(String(id || ''))) throw new Error('id de pauta inválido: ' + id);
  let pauta = c.lerPauta(id);
  // v15.1: o pedido sai durante a rodada dos cliques, antes de ela salvar a pauta no GitHub. Se a pauta ainda não aparece
  // aprovada (ou com a prévia pedida), espera e relê o main algumas vezes antes de desistir.
  for (let i = 1; i <= 4 && !(pauta && podeMontar(pauta)) && !process.env.SEM_ESPERA; i++) {
    log(id + ': pauta ainda sem o clique salvo — esperando ' + (i * 15) + ' s e relendo o main');
    await new Promise(r => setTimeout(r, i * 15000));
    pauta = pautaNoMain(id) || c.lerPauta(id);
  }
  if (!pauta) throw new Error('não achei a pauta ' + id + ' no repositório');
  // pedido velho ou repetido: não gasta render à toa
  if (pauta.arte) { log(id + ' já tem vídeo — nada a fazer'); return; }
  // v15.1: pauta pendente só passa com a prévia pedida pelo botão 👁 (o vídeo vai com os botões de aprovar, não de publicar)
  if (!podeMontar(pauta)) { log(id + ' não está aprovada (' + pauta.status + ') nem pediu prévia — nada a fazer'); return; }
  await c.arteDaPauta(pauta);   // em caso de falha ela mesma conta a tentativa e avisa no Telegram
  // v15.1: enquanto o vídeo era montado (5 a 15 min) você pode ter aprovado, ajustado ou descartado. Relê o main e só
  // leva o vídeo para a versão mais nova da pauta (assim a devolução nunca desfaz um clique seu).
  pauta = juntarComOMain(pauta);
  // libera um novo pedido: com vídeo pronto não haverá; com falha, a próxima rodada do robô pede de novo
  delete pauta.render_pedido;
  c.salvarPauta(pauta);
  if (pauta.arte && pauta.arte.previa && aprovada(pauta)) await c.arteDaPauta(pauta);   // aprovou durante a prévia: manda os botões de publicar
  log(id + (pauta.arte ? ': vídeo pronto' : ': o vídeo falhou (' + (pauta.falhas_arte || 0) + ' tentativa[s])'));
}

if (require.main === module) {
  renderizar(process.argv[2]).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { renderizar, podeMontar, juntarComOMain };
