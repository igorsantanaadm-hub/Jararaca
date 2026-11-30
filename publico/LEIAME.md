# Render no repositório público (v10.0)

**Por quê:** repositório privado no GitHub tem 2.000 minutos grátis por mês; em 30/11/2026 o Jararaca gastou tudo
(o vídeo é o que mais consome) e o robô parou. Repositório **público** tem minutos **ilimitados**. Então o vídeo
passa a ser montado no `jararaca-midia`, que já é público. O robô continua privado e decide tudo; lá só roda a montagem.

**O que fica visível no público:** os arquivos destes workflows e os logs das rodadas (com o ID da pauta e o roteiro
de pautas já aprovadas, que vão ao ar de qualquer jeito). Código, rascunhos e segredos continuam privados: o código é
baixado do privado só durante a rodada, e o GitHub mascara os segredos nos logs.

## Instalar (uma vez, ~10 min)

**1. Token para o público falar com o privado.** GitHub → Settings → Developer settings → Fine-grained tokens →
*Generate new token*:
- Nome: `jararaca-render` · Expiração: a maior que aceitar (anote a data)
- Repository access: **Only select repositories → Jararaca e jararaca-midia**
- Permissions → Repository → **Contents: Read and write**

**2. Segredos no `jararaca-midia`.** jararaca-midia → Settings → Secrets and variables → Actions → *New repository secret*:

| Nome | Valor |
|---|---|
| `ROBO_PAT` | o token do passo 1 |
| `TELEGRAM_TOKEN` | o mesmo do Jararaca |
| `TELEGRAM_CHAT_ID` | o mesmo do Jararaca |
| `GEMINI_API_KEY` | o mesmo do Jararaca (voz) |
| `PEXELS_API_KEY` | o mesmo do Jararaca (vídeos de fundo) |
| `PIXABAY_API_KEY` | o mesmo do Jararaca (vídeos de fundo) |

**3. Os workflows.** No `jararaca-midia`, crie os arquivos (Add file → Create new file), copiando o conteúdo daqui:
- `.github/workflows/render.yml` ← `publico/render.yml`
- `.github/workflows/teste-hyperframes.yml` ← `publico/teste-hyperframes.yml` (experimento; pode apagar depois)

**4. Testar sem ligar nada.** jararaca-midia → Actions → **Render** → Run workflow, com o ID de uma pauta de Reel
**aprovada e sem vídeo** (se não houver, o workflow só diz "nada a fazer" — já prova que o token e o código chegam).

**5. Ligar.** No Jararaca, em `config.yml`, `render_remoto: true`. A partir daí, ao aprovar um Reel, o robô privado só
pede o vídeo, e ele chega no Telegram em 5 a 15 min, com os botões de publicar.

## Desligar
`render_remoto: false` no `config.yml`: o vídeo volta a ser montado no privado (gastando a cota).
