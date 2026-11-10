# 🐍 Robô Jararaca

Todo dia às 7h (horário de Brasília) o robô faz isto:

1. Lê as notícias.
2. Escolhe as melhores pautas.
3. Pesquisa cada pauta (Tavily).
4. Checa os fatos (Gemini + regras no código).
5. Escreve o conteúdo.
6. Aplica as travas.
7. Manda tudo para o Telegram.

**Nada é publicado automaticamente.** Tudo passa por aprovação humana.

## Arquivos

| Arquivo | Para que serve | Pode mexer? |
|---|---|---|
| `config.yml` | Configurações: modelo, nº de pautas, fontes, palavras proibidas | ✅ Sim |
| `manual.txt` | Manual Jararaca resumido (31 citações literais + regras) | Só se o Manual mudar |
| `memoria.json` | Pautas já usadas (o robô atualiza sozinho) | ❌ Não |
| `robo/` | O código do robô | ❌ Não |
| `.github/workflows/diario.yml` | O horário (`cron`) e os passos | Só o horário |

## Segredos (Settings → Secrets and variables → Actions)

- `GEMINI_API_KEY`: chave do Google AI Studio
- `TAVILY_API_KEY`: chave da Tavily (começa com `tvly-`)
- `TELEGRAM_TOKEN`: token do @BotFather
- `TELEGRAM_CHAT_ID`: seu ID no Telegram

## Uso

- **Rodar na hora:** aba **Actions** → **Jararaca Diário** → **Run workflow**.
- **Deu erro:** chega um aviso no Telegram e um e-mail do GitHub. Abra a aba Actions, clique na execução com ❌ e veja o passo que falhou.
- **Mudar o horário:** em `.github/workflows/diario.yml`, a linha `cron: '0 10 * * *'` está em UTC. Brasília = UTC − 3, então 7h = `0 10`, 8h = `0 11`, 6h = `0 9`.
