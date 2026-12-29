# Vídeo longo no YouTube: o robô sobe sozinho (v12.9)

O Buffer só publica **Shorts** (até 3 min, vertical). O vídeo longo horizontal do Jararaca vai direto pela **API oficial do YouTube**:
- é **grátis** (cota própria de 100 envios por dia);
- o vídeo sai **público**: desde 02/11/2026 o Google não deixa mais privado o vídeo subido por app que não passou por auditoria;
- sai marcado como "conteúdo alterado ou sintético" (a narração é feita por IA), na categoria Notícias e política.

Enquanto os 3 segredos abaixo não estiverem no GitHub, o robô manda o pacote para subir à mão (v12.7).
Depois deles, o vídeo que estava esperando sobe sozinho na rodada seguinte.

## 1. Criar o app no Google Cloud (uma vez só, ~10 min)
1. Abra **console.cloud.google.com**, com a conta Google que administra o canal do Jararaca.
   Pode usar o projeto `robos-metricas` (o da chave de métricas) ou criar um novo.
2. **APIs e serviços → Biblioteca** → **YouTube Data API v3** → **Ativar** (se já estiver ativada, siga).
3. **Google Auth Platform** (ou "Tela de permissão OAuth"):
   - **Branding**: nome do app `Robô Jararaca`, seu e-mail de suporte e o de contato → **Salvar**.
   - **Público-alvo**: tipo **Externo**. Clique em **Publicar app** para ficar **Em produção**.
     **Importante**: em "Teste", a autorização vence a cada 7 dias e o robô para de subir.
   - **Acesso a dados** → **Adicionar ou remover escopos**: marque `.../auth/youtube.upload` e `.../auth/youtube.readonly` → **Salvar**.
     O Google pode dizer que o app precisa de verificação. **Não precisa pedir**: app de uso próprio (até 100 pessoas) funciona sem ela.
4. **Clientes → Criar cliente** → tipo **App para computador** → nome `robo-jararaca` → **Criar**.
   Copie o **ID do cliente** e a **Chave secreta do cliente**.

## 2. Autorizar o canal (no seu computador)
Na pasta do Jararaca, depois de um `git pull`:
```powershell
node ferramentas/youtube-autorizar.js
```
- Ele pergunta o **ID do cliente** e a **chave secreta** (cole com o botão direito do mouse). Depois o navegador abre. Escolha a conta e o **canal do Jararaca** (se tiver mais de um canal, a tela pergunta qual).
- Vai aparecer "O Google não verificou este app": clique em **Avançado → Acessar Robô Jararaca (não seguro)** → **Continuar**. É o seu próprio app.
- O terminal mostra o nome do canal e já **copia o YOUTUBE_REFRESH_TOKEN**: no GitHub é só colar (Ctrl+V).

## 3. Gravar no GitHub
**Jararaca → Settings → Secrets and variables → Actions → New repository secret**, três vezes:
- `YOUTUBE_CLIENT_ID`: o ID do cliente.
- `YOUTUBE_CLIENT_SECRET`: a chave secreta do cliente.
- `YOUTUBE_REFRESH_TOKEN`: o que o terminal mostrou.

## Como funciona
- Na hora agendada, o robô baixa o vídeo, sobe no YouTube como público e tenta pôr a capa.
  Trocar a capa exige canal verificado por telefone; se não der, fica a capa automática e o robô segue.
- Deu certo: nenhuma mensagem (o link fica na pauta, em `publicacao.youtube.url`).
- Antes de subir, o robô confere os últimos vídeos do canal. Se já existe um com o mesmo título, ele não sobe de novo.
- Deu erro: ⚠️ no Telegram na 1ª falha, e o robô tenta de novo sozinho nas rodadas seguintes.
  Na 3ª falha, a pauta sai da agenda e chega o **📤 Tentar de novo**.
- Se o aviso disser `invalid_grant`, a autorização foi revogada (troca de senha, app voltou para "Teste" ou foi apagado).
  Rode o passo 2 de novo e troque o `YOUTUBE_REFRESH_TOKEN`.
- O YouTube só aceita vídeo de mais de 15 minutos de canal verificado. O Jararaca faz de 4 a 11 minutos.

## Shorts (Reels) também pela API (28/12/2026)
Os mesmos 3 segredos agora servem para o Short. Quando o Reel vai ao ar, o robô sobe o vídeo direto no YouTube pela API.
Se a API falhar (chave vencida, cota, canal errado) ou faltar segredo, o Short vai pelo Buffer como antes. O Buffer grátis aceita
só 1 post por dia no YouTube, por isso a API vem primeiro. Se as duas falharem, o aviso no Telegram mostra os dois erros.
Para voltar a usar só o Buffer: `config.yml → youtube_direto: false`.

## Medir a retenção (28/12/2026)
O robô pode ler, todo dia, quanta gente fica nos **3 primeiros segundos**, na metade e no fim de cada vídeo. É grátis e só leitura.
Uma vez só, porque o Google pede uma permissão a mais:
1. **console.cloud.google.com**, no mesmo projeto do envio → **APIs e serviços → Biblioteca** → **YouTube Analytics API** → **Ativar**.
2. **Google Auth Platform → Acesso a dados → Adicionar ou remover escopos** → marque `.../auth/yt-analytics.readonly` → **Salvar**.
3. Rode de novo o passo 2 deste guia (`node ferramentas/youtube-autorizar.js`), escolha **este canal** e deixe **todas** as caixas marcadas.
4. No GitHub, troque só o segredo `YOUTUBE_REFRESH_TOKEN` pelo novo. Os outros dois não mudam.
Até lá nada para: o envio dos vídeos segue com a autorização antiga e a retenção só é pulada. Números em `dados/retencao.jsonl`.
