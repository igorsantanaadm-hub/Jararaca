# Fluxo Telegram → Instagram (como o Jararaca publica)

Guia para replicar ou explicar o fluxo em outro projeto ou conversa. Estado em 19/11/2026 (v6.1).
Custo: zero. Usa GitHub Actions, Cloudflare Workers (plano grátis), bot do Telegram e a API oficial da Meta.
Para as outras redes (Buffer), o Reel e o checklist de canal novo, veja `docs/industria-digital.md` (22/11/2026).

## A ideia em uma frase

Um robô no GitHub escreve o post e manda para o Telegram com botões. O dono aprova pelo celular.
Cada clique chega na hora a um Worker da Cloudflare, que acorda o robô no GitHub. O robô gera a arte,
publica no Instagram e no Facebook, ou agenda, e um despertador no Worker publica no minuto marcado.
**Nada vai ao ar sem a aprovação do dono** — desde a v12.2 o ✅ Aprovar é a autorização: o robô reserva o horário sozinho e publica nele, e o dono pode trocar, publicar na hora, tirar da agenda ou descartar antes.

## As peças

| Peça | Onde roda | Papel |
|---|---|---|
| Robô diário (`robo/diario.js`) | GitHub Actions, cron 6h08 | lê notícias, checa, escreve a pauta (JSON em `pautas/`), manda no Telegram com botões |
| Bot do Telegram | Telegram | interface do dono: botões e respostas escritas |
| Worker (`cloudflare/worker.js`) | Cloudflare Workers + Durable Object | recebe os cliques (webhook), guarda numa fila, chama o GitHub na hora; guarda a agenda e tem o despertador |
| Robô de cliques (`robo/cliques.js`) | GitHub Actions (`cliques.yml`) | lê a fila, aplica a ação na pauta, gera arte, publica, salva tudo no repositório |
| Arte (`robo/arte.js`) | dentro do robô | HTML → PNG/JPEG com puppeteer (1080×1350; carrossel até 10 páginas) |
| Hospedagem (`robo/hospedar.js`) | repo **público** `jararaca-midia` | o Instagram só busca imagem por URL pública; o repo principal é privado |
| Publicação (`robo/instagram.js`, `facebook.js`) | API Graph da Meta | cria o container, espera ficar pronto, publica |

O "banco de dados" é o próprio repositório: cada pauta é um arquivo `pautas/J261119-1.json` com `status`
(`pendente` → `aprovado` → `publicado`, ou `descartado`), `conteudo`, `arte`, `agendado` e `historico`.

## O caminho de um clique

1. O diário manda a pauta no Telegram com botões. Cada botão carrega `callback_data = "acao|ID"`, por exemplo
   `ap|J261119-1`. O botão já diz qual é a pauta, então o robô não precisa guardar estado da conversa.
2. O dono clica. O Telegram entrega o clique por **webhook** ao Worker (`POST /telegram`). O Worker:
   - confere o cabeçalho secreto do webhook (`WEBHOOK_SECRET`) e se quem clicou é o dono (`TELEGRAM_CHAT_ID`);
   - **guarda o clique na fila** (Durable Object, chave ordenada pelo `update_id`);
   - responde "⏳ recebido" na hora (`answerCallbackQuery`);
   - chama o GitHub: `POST /repos/DONO/REPO/dispatches` com `event_type: "telegram"` (`repository_dispatch`).
3. O GitHub roda o workflow `Jararaca Cliques`, que:
   - baixa o `main` **atual** (`checkout` com `ref: main`);
   - lê a fila no Worker (`GET /robo/fila`, com `Bearer ROBO_SECRET`);
   - aplica cada clique na pauta (aprovar, descartar, ajustar com IA, publicar, agendar…);
   - salva as pautas e faz o push;
   - **só depois do push**, confirma a fila (`POST /robo/fila/confirmar {ate}`), o que apaga os cliques processados.
4. A resposta chega no Telegram uns 15 s depois do clique.

### Os botões
- Pauta nova: ✅ Aprovar · ✏️ Ajustar · 🗑 Descartar.
- ✏️ Ajustar abre um submenu: mais curto, mais ácido, outro formato, escrever instrução, trocar gancho e foto de fundo.
  A IA reescreve só o texto; fatos e fontes não mudam.
- Ao aprovar, o robô **reserva o próximo horário livre** (notícias: 12h/19h, `horarios_agenda`; especiais Explica/Quanto custa?/Bote/Na conta de quem?/Aconteceu nesse dia: 19h do dia de publicar, no lugar da notícia da noite, `horario_especiais`; vídeo longo do YouTube e Reel com trecho real ficam sem horário) e responde com 🔁 Trocar horário · 📤 Publicar agora · ✖️ Tirar da agenda · 🗑 Descartar.
- Quando a arte/vídeo fica pronto, chega com "vai ao ar <dia hora>", a **legenda exata** e os botões 🔁 Trocar horário · 📤 Publicar agora · ✖️ Tirar da agenda · 🗑 Descartar · ✏️ Ajustar. Ajuste que refaz a arte manda a arte nova com os mesmos botões e o mesmo horário.
- 🔁 Trocar horário oferece os 6 próximos horários livres (botões `dt|ID|AAMMDDHH`) ou ⌨️ Outro dia/horário. Vale também para aprovada sem horário e antes de a arte ficar pronta.
- **Conflito:** nenhum horário é gravado a menos de 1 h de outro post (reserva automática, botões, horário escrito). Se estiver ocupado, o robô diz qual pauta ocupa e oferece os livres.
- 🗑 Descartar em pauta aprovada pede confirmação (✅ Sim, descartar / ↩️ Voltar) e tira da agenda (avisa o Worker).
- `/agenda` lista os agendados e as aprovadas sem horário, com botões por post (até 8 por mensagem; passou disso, divide). `/ajuda` explica tudo. O Worker só guarda mensagens soltas que sejam `/pauta`, `/agenda` ou `/ajuda`.
- Textos escritos (instrução livre, horário) usam `force_reply`: o robô manda "Responda ESTA mensagem…" com o ID no
  texto, e a resposta do dono traz `reply_to_message`, que diz a qual pauta ela se refere.
- O horário livre aceita "19h30", "amanhã 8h", "sex 18h", "22/11 9h" e "01/12/2026 09:05", no fuso de Brasília
  (UTC−3), até 60 dias à frente.

## Publicar

1. Sobe os JPEG da arte para o repo público `jararaca-midia` (API do GitHub, token `JARARACA_PAT`).
2. **Confere se o post já está no ar**: lista os 25 posts recentes da conta e compara a legenda. Se já estiver,
   marca a pauta como publicada e não publica de novo.
3. Grava `publicando` na pauta, cria o container na Meta (imagem única, ou um filho por página mais o
   `CAROUSEL`), espera `status_code = FINISHED` e chama `media_publish`.
4. Se ativado, publica também na Página do Facebook. Uma falha no Facebook nunca desfaz o Instagram.
5. Marca `status: publicado` e guarda o link. Desde a v12.5 **não há mensagem quando tudo dá certo**: só um "⚠️" dizendo quais redes falharam (Facebook, TikTok/YouTube/X pelo Buffer). O 📲 story continua chegando para publicar.

Token da Meta: o caminho que funciona é o **token de Página**, tirado de `me/accounts` com um token de usuário
estendido. Ele não expira e publica nas duas redes. O Instagram só aceita **JPEG** por **URL pública**.

## Agendar

- O clique grava `agendado` (ISO) na pauta e avisa o Worker (`POST /robo/agenda {id, quando}`).
- O Worker guarda a agenda e programa um **alarm** do Durable Object para o horário mais cedo.
- No minuto marcado, o alarm chama o GitHub com `event_type: "agendada"`. O robô publica tudo o que venceu,
  lendo o horário na própria pauta.
- Se a publicação falhar, tenta de novo em 20 min; desiste depois de 3 tentativas e avisa.

## Rede de segurança

- Um cron do `cliques.yml` roda a cada 3 h e pega o que escapou: arte que falhou, disparo que o GitHub não
  atendeu, agendada perdida.
- Sem os segredos `JARARACA_WORKER_*`, o robô volta ao modo antigo: lê `getUpdates` no cron. Nesse caso o cron
  precisa voltar a rodar a cada 30 min.
- Com a fila vazia, o robô consulta `getWebhookInfo`. Se o webhook não aponta para o Worker, ou há cliques parados
  no Telegram, a rodada fica vermelha e o GitHub manda e-mail.

## Segredos (nomes, nunca os valores)

| Onde | Nome | Para quê |
|---|---|---|
| Worker (`wrangler secret put`) | `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID` | falar com o bot e saber quem é o dono |
| Worker | `GITHUB_TOKEN` | fine-grained, só no repo, **Contents: Read and write** (exigido pelo `repository_dispatch`) |
| Worker | `ROBO_SECRET` | senha que o robô usa para ler a fila e a agenda |
| Worker | `WEBHOOK_SECRET` | o Telegram prova que é ele |
| GitHub Secrets | `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`, `GEMINI_API_KEY`, `IG_TOKEN`, `IG_USER_ID`, `FB_TOKEN`, `FB_PAGE_ID`, `JARARACA_PAT`, `PEXELS_API_KEY`, `PIXABAY_API_KEY` | robô |
| GitHub Secrets + `cloudflare/endereco.txt` | `JARARACA_WORKER_SECRET` (= `ROBO_SECRET`); endereço no arquivo (vale mais que `JARARACA_WORKER_URL`) | robô fala com o Worker |

O webhook é ligado uma vez abrindo `https://SEU-WORKER.workers.dev/instalar?chave=ROBO_SECRET`. A página mostra
"Bot: @nome" (confira se é o bot certo) e "✅ webhook ligado". Guia passo a passo em `cloudflare/LEIAME.md`.

## Lições que custaram caro (não repetir)

1. **`getUpdates` com `offset` apaga** tudo abaixo do offset. O Telegram recomeçou a numeração abaixo do offset
   salvo e cada rodada apagava os cliques sem ler. Regra: ler **sem** offset e confirmar só no fim.
2. **Webhook e `getUpdates` são exclusivos.** Com webhook ligado, `getUpdates` dá erro 409.
3. **O GitHub guarda só UMA rodada pendente por grupo de `concurrency`** e cancela as outras. Por isso os cliques
   ficam na fila do Worker e não no payload do disparo.
4. **`actions/checkout` sem `ref` usa o commit do momento do disparo.** Uma rodada que esperou na fila trabalhava
   numa cópia velha e podia publicar de novo. Use `ref: main`.
5. **Confirmar a fila só depois do push.** Senão um push que falha apaga os cliques junto com o que eles fizeram.
6. **A publicação precisa ser à prova de repetição.** A resposta da Meta pode se perder depois do post sair. Por isso
   o robô confere pela legenda antes de publicar.
7. **Carrossel: no máximo 10 páginas.** Cortar em silêncio perde o fim, que é o princípio e o CTA. O slide de CTA
   (`final: true`) nunca pode virar "Fato".
8. **Instalação:** colar segredo em prompt oculto do terminal do app falha calado (entra vazio com "Success"). Colar o
   valor na mesma linha do comando manda o segredo como nome do Worker. Um token de outro bot liga o webhook no bot
   errado. O `cloudflare/gravar-token.cmd` grava o token a partir da área de transferência.
9. **Minutos do GitHub:** 2.000/mês em repo privado, e cada execução é arredondada para o minuto acima. Polling
   frequente gasta tudo sem fazer nada; o webhook resolveu isso.

## Números

- Clique → resposta no Telegram: ~15 s.
- Rodadas de cliques: 8/dia pelo cron (~240 min/mês) mais uma por clique.
- Cloudflare: algumas dezenas de chamadas/dia, contra 100 mil grátis.
