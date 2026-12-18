# Recepção do Jararaca na Cloudflare (v6.0)

O Telegram entrega cada clique a este Worker na hora. Ele responde "⏳ recebido", guarda o clique e manda o
GitHub rodar o robô **na hora**. Também é o despertador dos agendamentos: no minuto marcado, chama o GitHub
para publicar. O trabalho pesado (arte, IA, publicação) continua no GitHub.

Tudo no plano grátis da Cloudflare (Workers + Durable Objects com SQLite). Uso esperado: algumas dezenas de
chamadas por dia, contra um limite de 100 mil.

## Instalar (uma vez, ~15 min)

Precisa do Node instalado (o mesmo que roda o robô). Comandos no PowerShell, dentro da pasta do repositório.

**1. Conta na Cloudflare.** Crie em <https://dash.cloudflare.com/sign-up> (grátis, sem cartão). Abra
*Workers & Pages* uma vez para a Cloudflare criar o seu endereço `….workers.dev`.

**2. Token do GitHub para o Worker chamar o robô.** Em GitHub → Settings → Developer settings →
Fine-grained tokens → *Generate new token*:
- Repository access: **Only select repositories → Jararaca**
- Permissions → Repository → **Contents: Read and write** (é o que o GitHub exige para `repository_dispatch`)
- Expiração: a maior que aceitar. Anote a data: quando vencer, os cliques param de chamar o robô na hora
  (a rodada de segurança do cron continua).

**3. Duas senhas aleatórias.** Rode duas vezes e anote cada resultado:
```powershell
[guid]::NewGuid().ToString('N')
```
A primeira é a `ROBO_SECRET` (o robô usa para falar com o Worker). A segunda é a `WEBHOOK_SECRET` (o Telegram
usa para provar que é ele).

**4. Publicar o Worker e guardar os segredos.**
```powershell
cd cloudflare
npx wrangler login
npx wrangler deploy
```
O `deploy` mostra o endereço, algo como `https://jararaca.SEU-NOME.workers.dev`. Anote. Depois, um por vez
(cada comando pede o valor; cole e dê Enter):
```powershell
npx wrangler secret put TELEGRAM_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put ROBO_SECRET
npx wrangler secret put WEBHOOK_SECRET
```
`TELEGRAM_TOKEN` e `TELEGRAM_CHAT_ID` são os mesmos que já estão nos segredos do GitHub.

**5. Avisar o robô (segredos do GitHub).** Em Jararaca → Settings → Secrets and variables → Actions →
*New repository secret*:
- `JARARACA_WORKER_URL` = o endereço do passo 4 (sem barra no fim)
- `JARARACA_WORKER_SECRET` = a `ROBO_SECRET`

**6. Ligar o webhook — logo em seguida ao passo 5.** Abra no navegador:
```
https://jararaca.SEU-NOME.workers.dev/instalar?chave=ROBO_SECRET
```
Tem de aparecer **✅ webhook ligado**. Cliques que estavam esperando no Telegram chegam em seguida.
Entre o passo 5 e o 6, uma rodada do robô pode ficar vermelha avisando que o webhook está desligado — é
esperado, e some quando o 6 for feito.

**7. Testar.** Aperte qualquer botão de uma pauta. O "⏳ recebido" aparece na hora, e na aba Actions surge
uma rodada *Jararaca Cliques* com o evento `repository_dispatch`. A resposta do robô chega em 1 a 2 min.

## Atualizar o Worker (quando o worker.js mudar)
Na pasta `cloudflare`: `npx wrangler deploy`. Os segredos e o webhook continuam os mesmos (não precisa abrir o /instalar).
Ex.: 03/12/2026, o Worker passou a guardar o comando `/pauta` (pauta sob encomenda); sem o deploy, o `/pauta` no Telegram é ignorado.
Ex.: v12.5 (12/2026), o Worker passou a guardar também `/agenda` e `/ajuda`; sem o deploy, esses dois comandos são ignorados.

## Trocar o token do Telegram depois

Copie o token novo e dê dois cliques em `cloudflare/gravar-token.cmd`: ele grava no Worker sem mostrar na tela
e religa o webhook. A página que abre mostra **Bot: @…** — confira que é o bot do Jararaca (@jararacanewsbot).
Lembre de trocar também o segredo `TELEGRAM_TOKEN` no GitHub.

Armadilhas da instalação de 18–19/11/2026: colar em `wrangler secret put` no terminal do app não funciona (o
valor entra vazio e mesmo assim aparece "Success" — confira os asteriscos); colar o valor na mesma linha do
comando manda o segredo para a Cloudflare como nome do Worker; e um token de outro bot liga o webhook no bot
errado (por isso a linha "Bot:").

## Trocou o nome da conta na Cloudflare

O nome da conta faz parte do endereço (`jararaca.NOME.workers.dev`). Trocou o nome → o endereço antigo some, o
Telegram e o robô ficam falando com o nada (aconteceu em 17/12/2026: `Worker /fila falhou: fetch failed`).
1. Ponha o endereço novo em `cloudflare/endereco.txt` (ele vale mais que o segredo `JARARACA_WORKER_URL`).
2. Actions → *Religar o Telegram (Cloudflare)* → *Run workflow*. Tem de sair **✅ webhook ligado**.
3. Confira as páginas do app do YouTube no Google (início e privacidade moram no Worker).

## Desligar (voltar ao jeito antigo)

1. Abra `https://jararaca.SEU-NOME.workers.dev/desinstalar?chave=ROBO_SECRET`
2. Apague o segredo `JARARACA_WORKER_URL` no GitHub.
3. Em `.github/workflows/cliques.yml`, volte o cron para de meia em meia hora (o comentário lá diz como).
   Com o Worker, ele roda só a cada 3 h; sem o Worker, isso faria cada clique esperar até 3 h.

O robô volta a buscar os cliques sozinho a cada rodada do cron. Nada se perde.

## Como funciona

| Rota | Quem chama | Para quê |
|---|---|---|
| `POST /telegram` | Telegram | entrega o clique (confere a `WEBHOOK_SECRET`) |
| `GET /robo/fila` | robô | lê os cliques guardados |
| `POST /robo/fila/confirmar` | robô | apaga da fila o que já processou (só no fim da rodada) |
| `POST /robo/agenda` | robô | marca ou desmarca o horário de uma pauta |
| `GET /robo/agenda` | você/robô | mostra a agenda e o despertador (precisa do cabeçalho com a `ROBO_SECRET`) |
| `/instalar`, `/desinstalar` | você | liga/desliga o webhook |

- A fila e a agenda ficam num Durable Object (`Central`): o que foi gravado aparece na leitura seguinte,
  sem atraso. O despertador (`alarm`) toca no horário mais cedo da agenda e chama o GitHub com `agendada`.
- Se o GitHub não atender, o clique fica na fila e o despertador tenta de novo em 2 min.
- O cron do GitHub continua como rede de segurança e não busca mais cliques no Telegram: lê a fila do Worker.
- Logs: painel da Cloudflare → Workers → jararaca → Logs, ou `npx wrangler tail` dentro de `cloudflare/`.

## v13.4 — o Worker também dispara as rodadas (11/12/2026)

O cron do GitHub estava chegando 9 a 17 h atrasado (a rodada das 6h08 rodava de noite) e chegou a pular um especial.
Agora o Worker tem três horários (Cron Triggers, plano grátis) e chama o GitHub na hora:
6h08 e 14h07 (rodada diária) e 20h07 (especiais, todo dia; na quarta o robô vê que não há especial e para), horário de Brasília. O cron do GitHub continua como reserva:
se chegar mais de 3 h atrasado ele não roda, e nenhuma rodada automática roda duas vezes.

**Para ligar (uma vez):** no PowerShell, dentro da pasta do repositório atualizado (depois do merge):
```powershell
cd cloudflare
npx wrangler deploy
```
O `deploy` deve listar os três horários em "schedules". Não precisa de segredo novo: o `GITHUB_TOKEN` que o Worker
já usa para os cliques serve para disparar o Diário e os Especiais. Para conferir: Cloudflare → Workers → jararaca →
Settings → Triggers (Cron Triggers), e nos logs do Worker aparece "rodada disparada" no horário.
