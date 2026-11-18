# Continuar daqui: instalação do webhook (v6.0) — estado em 18/11/2026, ~17h30 de Brasília

Arquivo de passagem de bastão. Apague depois que o webhook estiver funcionando.

## O que foi feito hoje

1. **Aprovar sem efeito (resolvido e conferido no ar).** Desde 16/11 o Telegram numerava os cliques abaixo do
   `telegram_offset.json`, e `getUpdates` com offset **apaga** tudo abaixo dele: cada rodada apagava os cliques.
   Agora o robô lê sem offset e só confirma no fim. J261118-1 e J261118-2 foram aprovadas e ganharam arte.
2. **Legenda na mensagem de publicar.** A mensagem com 📤/🕗 mostra a legenda inteira.
3. **v6.0 — webhook na Cloudflare + horário livre** (código em `cloudflare/`, guia em `cloudflare/LEIAME.md`):
   o Worker responde "⏳ recebido" na hora, guarda o clique e chama o GitHub (`repository_dispatch`); tem
   despertador para agendamentos no minuto. Botão ⌨️ Outro dia/horário ("19h30", "sex 18h", "22/11 9h").
   Testes (`npm test`) e simulação ponta a ponta passaram.

## Onde a instalação parou

| Item | Estado |
|---|---|
| Worker publicado em `https://jararaca.igorsantana-adm.workers.dev` | ✅ no ar |
| Segredos no Worker: TELEGRAM_CHAT_ID, GITHUB_TOKEN, ROBO_SECRET, WEBHOOK_SECRET | ✅ |
| Segredo TELEGRAM_TOKEN no Worker | ❌ **é de OUTRO bot** — precisa trocar |
| Segredos no GitHub: JARARACA_WORKER_URL, JARARACA_WORKER_SECRET | ✅ |
| Webhook | ❌ foi ligado no bot errado; o bot do Jararaca está **sem** webhook, com 1 clique parado |

Consequência agora: as rodadas do GitHub ficam **vermelhas** ("webhook desligado") e os cliques do Jararaca
não são processados. O Telegram guarda cliques por 24h.

A ROBO_SECRET certa está em `C:\Users\Igor Santana\Documents\jararaca-ROBO_SECRET.txt` (não está no repositório).

## Próximos passos (nesta ordem)

Comandos no PowerShell, dentro de `Documents\GitHub\Jararaca\cloudflare`. O `wrangler` já está logado na
conta da Cloudflare neste computador.

1. **Desligar o webhook no bot errado** (a resposta mostra qual bot era — conferir se era o Sabia Não?):
   ```powershell
   Start-Process ('https://jararaca.igorsantana-adm.workers.dev/desinstalar?chave=' + (Get-Content 'C:\Users\Igor Santana\Documents\jararaca-ROBO_SECRET.txt'))
   ```
2. **Trocar o token** pelo do bot do Jararaca (o mesmo usado no `getWebhookInfo` que mostrou `url` vazio):
   ```powershell
   npx wrangler secret put TELEGRAM_TOKEN
   ```
3. **Religar** — a linha "Bot:" tem de mostrar o bot do Jararaca, com "Cliques esperando: 1":
   ```powershell
   Start-Process ('https://jararaca.igorsantana-adm.workers.dev/instalar?chave=' + (Get-Content 'C:\Users\Igor Santana\Documents\jararaca-ROBO_SECRET.txt'))
   ```
4. **Testar:** apertar 🕗 Agendar na J261118-1 → "⏳ recebido" na hora; em 1–2 min o menu de horários com
   ⌨️ Outro dia/horário; na aba Actions, rodada *Jararaca Cliques* com evento `repository_dispatch`.
   Logs do Worker ao vivo: `npx wrangler tail --format pretty`.
5. **Testar o horário livre:** ⌨️ Outro dia/horário → responder "sex 18h" → cancelar em Agendar → ✖️.
   Atenção: horário que vencer **publica de verdade** no Instagram.
6. **Faxina:** apagar `Documents\jararaca-ROBO_SECRET.txt`; fazer Push dos commits locais; apagar este arquivo.

**Para desistir e voltar ao jeito antigo:** passo 1 acima + apagar o segredo `JARARACA_WORKER_URL` no GitHub.

## Ideias que ficaram para depois
- Espaçar o cron de `cliques.yml` (hoje de 30 em 30 min, roda ~1h) quando o Worker estiver estável: ele vira só
  rede de segurança.
- Avisos de Node 20 obsoleto em `actions/checkout@v4` / `setup-node@v4` nos workflows.
