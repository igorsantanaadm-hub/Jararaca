# Vídeo longo no YouTube sem você subir à mão (v12.8)

O Buffer só publica **Shorts** (até 3 min, vertical). O vídeo longo horizontal do Jararaca precisa de outro caminho.
O robô já sabe mandar o vídeo para um **webhook**: um endereço de um serviço de automação que recebe o vídeo e sobe no YouTube.
Sem o segredo `YOUTUBE_WEBHOOK`, nada muda: chega o pacote para subir à mão, com **✅ Já subi no YouTube**.

## Qual serviço usar
| Serviço | Grátis? | Por quê |
|---|---|---|
| **Pipedream** (recomendado) | sim: 25 créditos por dia; um envio gasta poucos | aceita arquivo grande e sobe pelo app do Pipedream, que o Google já aprovou (o vídeo sai **público**) |
| Make | **não serve no grátis** | o plano grátis só mexe com arquivo até **5 MB**; o vídeo longo tem 30 a 80 MB (o Core, ~US$ 9/mês, aceita 100 MB) |
| API do YouTube com app próprio | sim | vídeo sobe **privado** até o Google auditar o app |

## Montar no Pipedream (uma vez só, ~15 min)
1. Abra **pipedream.com** → **Sign up** (pode entrar com a conta Google).
2. **New → Workflow**. Em **Add trigger**, escolha **HTTP / Webhook → New Requests** → **Save and continue**.
   Copie o endereço que aparece (`https://….m.pipedream.net`).
3. Clique no **+** abaixo do gatilho → procure **YouTube (Data API)** → **Upload Video**.
   - **Connect account**: entre com a conta Google do canal do Jararaca (se o canal for de marca, escolha o canal certo).
   - **Title**: `{{steps.trigger.event.body.titulo}}`
   - **Description**: `{{steps.trigger.event.body.descricao}}`
   - **File Path or URL**: `{{steps.trigger.event.body.video_url}}`
   - **Privacy Status**: `public` · **Category ID**: `25` (Notícias e política) · **Made for kids**: não.
4. Em **Settings** do workflow: **Timeout** 300 segundos; **Memory** 512 MB. Clique em **Deploy**.
5. No GitHub: **Jararaca → Settings → Secrets and variables → Actions → New repository secret**
   - Name: `YOUTUBE_WEBHOOK` · Secret: o endereço copiado no passo 2.

## Testar
- No Telegram, mande `/agenda`. O vídeo longo aparece em "▶️ Vídeo longo para subir à mão" com **📤 YouTube**. Toque nele.
- Em 1 a 3 minutos o vídeo deve aparecer no YouTube Studio. No Pipedream, a aba **Events** mostra cada envio (verde = deu certo).

## Bom saber
- O robô manda: `titulo` (até 100 caracteres), `descricao` (até 5.000, sem `<` `>`), `video_url`, `capa_url` (capa, se houver),
  `privacidade` e `categoria`. A capa pode entrar com um passo extra **YouTube → Set Thumbnail** (exige canal verificado por telefone).
- O robô marca a pauta como publicada quando o Pipedream **recebe** o pedido. Se a subida falhar lá dentro, o Pipedream manda e-mail.
  Nesse caso, suba à mão (o link do vídeo fica na pauta).
- Se o Pipedream recusar o pedido, volta o pacote manual no Telegram, com o erro e o 📤 para tentar de novo.
- O YouTube só aceita vídeo de mais de 15 minutos de canal verificado. O Jararaca faz de 4 a 11 minutos.
