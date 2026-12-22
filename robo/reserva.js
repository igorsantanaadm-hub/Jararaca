// 🧯 Robô Jararaca — ESTOQUE DE RESERVA (22/12/2026, veio do E Você?)
// Vídeos que não envelhecem ("Na conta de quem?" e "Mito × Fato"), já com o ✅ do Igor, guardados para o dia em que nada saiu.
// Às quartas (único dia sem especial) o robô prepara UM, se faltar, e manda para aprovação como qualquer pauta. Sem ✅, não sai nunca.
// Um tempo depois das 19h ele confere: nada saiu nem está agendado? Publica a reserva aprovada mais antiga.
// Regras puras (sem internet, dá para testar). Quem publica são os cliques.
const MIN = 60000, DIA = 86400000;
const cfgReserva = cfg => Object.assign({ ativo: false, minimo: 3, espera_min: 90, janela_horas: 4, validade_dias: 45 }, (cfg && cfg.reserva) || {});
const aprovada = p => p.status === 'aprovado' || p.status === 'aprovado_com_alertas';
const viva = (p, cfg, agora) => Date.parse(p.criado || '') > agora.getTime() - cfgReserva(cfg).validade_dias * DIA;
// prontas para sair: com ✅, com o vídeo montado e sem horário marcado; da mais antiga para a mais nova
const prontas = (cfg, pautas, agora = new Date()) => pautas.filter(p => p.reserva && aprovada(p) && p.arte && !p.arte.previa && !p.agendado && !p.publicando && viva(p, cfg, agora))
  .sort((a, b) => String(a.criado).localeCompare(String(b.criado)));
// conta também a que espera o ✅ (para não mandar outra por cima); uma por dia, no máximo
const noEstoque = (cfg, pautas, agora = new Date()) => pautas.filter(p => p.reserva && !['descartado', 'publicado'].includes(p.status) && viva(p, cfg, agora)).length;
const faltaReserva = (cfg, pautas, agora = new Date()) => { const r = cfgReserva(cfg);
  return !!r.ativo && noEstoque(cfg, pautas, agora) < r.minimo && !pautas.some(p => p.reserva && Date.parse(p.criado || '') > agora.getTime() - 20 * 3600000); };

const diaBR = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
// horários de post de um dia (config.yml → horarios_agenda), em ISO
const horarios = (cfg, agora = new Date()) => ((cfg && cfg.horarios_agenda) || [19]).map(h => new Date(diaBR(agora) + 'T' + String(h).padStart(2, '0') + ':00:00-03:00').toISOString()).sort();
// Coberto = algo foi ao ar, ou está agendado, perto do horário. Pauta esperando o ✅ NÃO cobre: é justamente quando nada sairia.
function coberto(slot, pautas, cfg) {
  const s = Date.parse(slot), perto = iso => { const t = Date.parse(iso || ''); return t >= s - 90 * MIN && t <= s + cfgReserva(cfg).janela_horas * 60 * MIN; };
  return pautas.some(p => p.status !== 'descartado' && p.formato !== 'youtube_longo' && (p.usada_no_lugar === slot || !!p.publicando || perto(p.agendado) || perto((p.publicacao || {}).quando)));
}
// o que fazer agora: [{ slot, pauta }] — pauta null = horário vazio e estoque vazio
function plano(cfg, pautas, agora = new Date()) {
  const r = cfgReserva(cfg), t = agora.getTime();
  if (!r.ativo) return [];
  const fila = prontas(cfg, pautas, agora);
  return horarios(cfg, agora).filter(s => t >= Date.parse(s) + (r.espera_min - 1) * MIN && t <= Date.parse(s) + r.janela_horas * 60 * MIN && !coberto(s, pautas, cfg))
    .map(slot => ({ slot, pauta: fila.shift() || null }));
}
// a reserva vira o post daquele horário: sai já, pelo mesmo caminho de um post agendado
function usar(p, slot, agora = new Date()) {
  delete p.reserva;
  p.usada_no_lugar = slot;
  p.agendado = agora.toISOString();
  (p.historico = p.historico || []).push({ ts: agora.toISOString(), acao: 'reserva usada no horário de ' + slot });
  return p;
}
// Despertador na Cloudflare para a próxima conferência: ela só aceita id de pauta, então usa um número que pauta nenhuma alcança (9019 = 19h)
function despertadores(cfg, agora = new Date()) {
  const r = cfgReserva(cfg), t = agora.getTime();
  if (!r.ativo) return [];
  return [0, 1].flatMap(d => horarios(cfg, new Date(t + d * DIA))).map(s => ({ s, quando: Date.parse(s) + r.espera_min * MIN }))
    .filter(x => x.quando > t + MIN && x.quando <= t + DIA)
    .map(x => ({ id: 'J' + diaBR(new Date(x.s)).slice(2).replace(/-/g, '') + '-90' + String((new Date(x.s).getUTCHours() + 21) % 24).padStart(2, '0'), quando: new Date(x.quando).toISOString() }));
}
module.exports = { cfgReserva, prontas, noEstoque, faltaReserva, horarios, coberto, plano, usar, despertadores };
