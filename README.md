# 🐍 Robô Jararaca (v2.7)

Todo dia às 7h (horário de Brasília) o robô faz isto:

1. Lê as notícias.
2. Dá nota para as manchetes e escolhe as melhores pautas (sem repetir assunto já entregue).
3. Pesquisa cada pauta (Tavily).
4. Checa os fatos (Gemini + regras no código) e procura o ato no site oficial.
5. Escreve o conteúdo no formato escolhido (Reel, carrossel ou imagem).
6. Passa pelo revisor e pelas travas; corrige e revisa de novo, se precisar.
7. Manda tudo para o Telegram, com o parecer.

**Nada vai ao ar sem a aprovação do dono:** o clique em ✅ Aprovar é a autorização. Desde a v12.2 o robô reserva sozinho o próximo horário livre e publica nele (1 post por dia, às 19h: a notícia ou, em dia de especial, o especial; dois posts nunca ficam a menos de 1 h um do outro). Antes de ir ao ar dá para trocar o horário, publicar na hora, tirar da agenda ou descartar.

## Arquivos

| Arquivo | Para que serve | Pode mexer? |
|---|---|---|
| `config.yml` | Configurações: modelo, nº de pautas, fontes, palavras proibidas | ✅ Sim |
| `manual.txt` | Manual Jararaca resumido (31 citações literais + regras) | Só se o Manual mudar |
| `memoria.json` | Pautas já usadas (o robô atualiza sozinho) | ❌ Não |
| `robo/diario.js` | O código do robô | ❌ Não |
| `robo/prompts.js` | As instruções que a IA recebe | Com cuidado |
| `robo/teste.js` | Testes das regras (rodam antes do robô) | ❌ Não |
| `.github/workflows/diario.yml` | O horário (`cron`) e os passos | Só o horário |

## Segredos (Settings → Secrets and variables → Actions)

- `GEMINI_API_KEY`: chave do Google AI Studio
- `TAVILY_API_KEY`: chave da Tavily (começa com `tvly-`)
- `TELEGRAM_TOKEN`: token do @BotFather
- `TELEGRAM_CHAT_ID`: seu ID no Telegram
- `BUFFER_API_KEY` (opcional): chave do Buffer (Settings → API) para postar nas outras redes; escolha as redes em `buffer_redes` no `config.yml`

## Uso

- **Especiais da semana** (workflow *Jararaca Especiais*, chegam na véspera às 20h): domingo *Explica em 30 s*, terça *Quanto custa?*, quinta *O Bote da Semana*. Usam só fatos já checados das pautas da semana; aprovação igual às outras. Desde a v13.2 há mais dois, com pesquisa e checagem novas (como a pauta do dia): segunda prepara *Na conta de quem?* (quanto do preço de um produto é imposto, publica terça 19h) e sexta prepara *Aconteceu nesse dia* (ou *Mito × Fato* se nenhum fato da data passar na checagem; publica sábado 19h).

- **👁 Ver prévia (v15.1):** toda pauta nova chega com o botão 👁 Ver prévia. Ele monta a arte (na hora) ou o vídeo (5 a 15 min, no repositório de mídia) **sem aprovar nem agendar**, e manda no Telegram com os botões de aprovar. O ✅ Aprovar depois usa a mesma prévia (não monta de novo); qualquer ajuste de texto, foto ou CTA apaga a prévia (peça outra se quiser ver). Pauta descartada apaga os arquivos da prévia.
- **Agenda pelo Telegram:** `/agenda` lista os posts agendados (e os aprovados sem horário) com botões 🔁 Trocar horário · 📤 Publicar agora · ✖️ Tirar da agenda · 🗑 Descartar. `/ajuda` mostra os comandos e os botões.
- **Avisos:** o Telegram só recebe mensagem quando algo falha (rede que recusou o post, rodada do dia com erro técnico ou sem nenhuma pauta, token do Instagram). Post que saiu certo, resumo diário e relatório de métricas da segunda não chegam mais (as métricas continuam gravadas em `metricas/` e `dados/`).
- **Foto de fundo:** vem de bancos grátis na ordem de `fotos_bancos` no `config.yml` (foto da própria matéria da Agência Brasil/Senado/Câmara, Wikimedia, Openverse, Pixabay), preferindo prédios e plenários; a IA confere se a foto bate com a pauta. Crédito automático no rodapé e, quando a licença pede, na legenda.
- **Rodar na hora:** aba **Actions** → **Jararaca Diário** → **Run workflow**.
- **Pauta sob encomenda:** no Telegram, `/pauta <notícia ou assunto>` (pode colar o link; se quiser, diga o formato: carrossel, reel ou imagem). O robô faz UMA pauta com as mesmas regras de checagem e manda com os botões em 5 a 10 min; se não passar, explica o motivo. Também roda em **Actions → Pauta sob encomenda → Run workflow**.
- **Retrospectiva do ano:** `/pauta retrospectiva 2026` monta o roteiro de um vídeo longo do YouTube com um caso por mês. Mês com pauta publicada usa a melhor dela; nos outros, o robô busca as manchetes daquele mês e checa o caso com as regras de sempre (`robo/retrospectiva.js`). Leva uns 15 a 30 min. Também em **Actions → Jararaca Especiais → retrospectiva**.
- **Vídeo longo sob encomenda:** `/pauta vídeo longo: <assunto>`. Um assunto só, de 3 a 6 minutos, com as mesmas regras de checagem; vai para o YouTube depois do seu ✅.
- **Vídeo longo → Reels:** botão ✂️ na mensagem do vídeo longo, ou `/pauta reels do J261220-2`. Cada capítulo vira um Reel vertical, com texto novo e só os fatos já checados, para você aprovar. Assunto que já saiu em Reel ou que você descartou fica de fora. Aprovado, vai para o estoque de reserva (`robo/cortes.js`).
- **O robô não roda mais sozinho quando você publica uma alteração.** Só no horário ou pelo botão acima (assim não gasta créditos nem queima pautas à toa).
- **Deu erro:** chega um aviso no Telegram e um e-mail do GitHub. Abra a aba Actions, clique na execução com ❌ e veja o passo que falhou. Se o passo for "Testar as regras", uma alteração no código quebrou uma regra.
- **Mudar o horário:** em `.github/workflows/diario.yml`, a linha `cron: '7 10 * * *'` está em UTC (minuto e hora). Brasília = UTC − 3, então 7h07 = `7 10`, 8h07 = `7 11`, 6h07 = `7 9`.

## Como a memória funciona

- Pauta **entregue**: a manchete e o assunto ficam bloqueados por `memoria_dias` (5 dias).
- Pauta **barrada na checagem**: só a manchete fica de fora, por `barradas_horas` (20 horas). No dia seguinte ela pode voltar, se já houver uma 2ª fonte.
- **Erro técnico** (IA ou busca fora do ar): nada é guardado.

## Regras principais das travas

- CONFIRMADO = 2 veículos independentes (sites do mesmo grupo contam como 1) ou 1 fonte oficial.
- Se a checagem diz NÃO PUBLICAR, o código respeita.
- Número escrito (tela, slides, legenda) só em algarismos e só se estiver nos fatos. Na fala do Reel, por extenso.
- Reel de 20 a 60 s; carrossel de 5 a 10 slides; imagem com título de até ~8 palavras.
- Sem foto de político. Reel com trecho real de fala só se `permitir_reel_trecho: true` no `config.yml`.
