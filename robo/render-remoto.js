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

async function renderizar(id) {
  if (!/^J\d{6}-\d+$/.test(String(id || ''))) throw new Error('id de pauta inválido: ' + id);
  const pauta = c.lerPauta(id);
  if (!pauta) throw new Error('não achei a pauta ' + id + ' no repositório');
  // pedido velho ou repetido: não gasta render à toa
  if (pauta.arte) { log(id + ' já tem vídeo — nada a fazer'); return; }
  if (!aprovada(pauta)) { log(id + ' não está aprovada (' + pauta.status + ') — nada a fazer'); return; }
  await c.arteDaPauta(pauta);   // em caso de falha ela mesma conta a tentativa e avisa no Telegram
  // libera um novo pedido: com vídeo pronto não haverá; com falha, a próxima rodada do robô pede de novo
  delete pauta.render_pedido;
  c.salvarPauta(pauta);
  log(id + (pauta.arte ? ': vídeo pronto' : ': o vídeo falhou (' + (pauta.falhas_arte || 0) + ' tentativa[s])'));
}

if (require.main === module) {
  renderizar(process.argv[2]).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { renderizar };
