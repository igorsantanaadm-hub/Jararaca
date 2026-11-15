# Diário de bordo — Robô Jararaca

Uma entrada por tarefa: data, o que foi feito, decisões e problemas. Máximo 5 linhas.
Serve para o Igor e para qualquer IA que pegar o projeto meses depois sem contexto nenhum.
O que vale para os dois projetos (Jararaca e Sabia Não?) leva a marca **[motor]**.

---

## 2026-11-15 — Fase 5: Reel narrado (v5.0 → v5.2)
- Roteiro da pauta vira telas 9:16, voz sintética e MP4 1080×1920 montado pelo FFmpeg. Cada tela fica no ar o tempo exato da fala, com zoom lento.
- **[motor]** Voz pelo **Kokoro** (`ferramentas/voz.py`, vindo do Sabia Não?), voz `pm_alex` — masculina, para os dois canais não soarem iguais. Motores `edge` e `gemini` ficam de reserva no workflow.
- Problemas: a imagem do Ubuntu do GitHub **não traz mais o FFmpeg** (instalar pelo apt); a narração saía sem fôlego (o `voz.py` passou a quebrar o trecho em frases com respiro de 0,22 s); a tipografia saiu pequena demais no 9:16 (subiu para 150 px e o texto subiu 360 px, porque a interface do Instagram cobre o rodapé).
- Prompt ajustado: `tela` com até 30 caracteres e `fala` em frases de até 110 caracteres, separadas por ponto.

## 2026-11-15 — Pauta repetida, segunda passada com IA (v4.2)
- Comparar palavras não pega o mesmo fato com outro vocabulário: "taxar lucros e dividendos" × "taxar super-ricos" têm **uma** palavra em comum. Saíram duas pautas do mesmo projeto do PT em 14/11.
- Agora, depois da triagem, uma chamada por rodada pede à IA para agrupar manchetes do MESMO ato concreto; fica a de nota mais alta. Na dúvida, não agrupa.
- Se a chamada falhar, segue a lista da triagem — nunca derruba a rodada.

## 2026-11-15 — Fase 4: publicação no Instagram e Facebook (v4.0 → v4.1)
- Primeiro post publicado pelo robô: **J261115-2**, 12h51, Instagram + Página. Variante CONTRASTE, escolhida sozinha pela primeira vez.
- **[motor]** O Instagram **não aceita upload**: busca a imagem numa URL pública. Como o repo é privado, a arte aprovada sobe para o repo público `jararaca-midia` e de lá a Meta baixa. E ele só aceita **JPEG**, então toda arte sai em PNG e JPEG no mesmo carregamento.
- **[motor]** Token: o caminho certo é **token de Página** (sai de `me/accounts` a partir de um token de usuário já estendido). Ele **não expira** e publica nas duas redes. Token de Página não responde a `/me/accounts` — a conta se descobre por `/me?fields=instagram_business_account`.
- Armadilhas da Meta: permissões aposentadas (`manage_pages`, `pages_read_user_content`) derrubam a tela inteira de autorização; o PAT do GitHub precisa de `Contents: Read and write` (a opção padrão "Public Repositories read-only" dá 403).
- Fluxo: a arte chega com 📤 Publicar agora / 🕗 Agendar (12h, 19h, amanhã 8h). Nada vai ao ar sem clique.

## 2026-11-15 — Ajustes com IA pelo Telegram (v2.9)
- Submenu do ✏️ Ajustar: Mais curto, Mais ácido, Outro formato e Escrever instrução (resposta livre, via `force_reply`, com o id da pauta no texto do pedido — sem guardar estado).
- A checagem **não** é refeita: fatos, fontes e rodapé continuam os mesmos, só o texto muda, e passa pelas travas de novo.
- Pauta já aprovada aceita reescrita: a arte antiga é apagada e refeita.

## 2026-11-15 — Fotos de fundo e salvamento (v3.3)
- A busca devolveu **nota de dólar** num post sobre subsídio em real. Agora cada tema tem termos em ordem de preferência e a foto passa por filtro de veto (dólar, símbolo dos EUA, retrato posado). Sem foto aprovada, sai sem foto.
- Foto entra em preto e branco e escurecida: é textura, o texto é o protagonista.
- **[motor]** Quando dois workflows commitam juntos, o `git pull --rebase` trava. Agora resolve a favor do commit mais novo e tenta até 4 vezes.

## 2026-11-14 — Horários
- Diário às **6h08** (era 7h07): 10h UTC é pico no GitHub e os agendamentos atrasavam. Primeira rodada de cliques às 6h33, para o primeiro clique não esperar meia hora.

## 2026-11-15 — Motor compartilhado, piloto com a publicação na Meta (v5.3)
- **[motor]** Nasceu o repositório `motor`, privado, com o código que os dois robôs usam igual. Piloto: `meta.js` (Instagram + Página: imagem, carrossel e Reel) e `hospedar.js` (URL pública da mídia). Os três arquivos antigos do Jararaca saíram.
- O robô declara `"motor": "github:igorsantanaadm-hub/motor#v1"` e os workflows ganham uma linha de `git config insteadOf` com o `JARARACA_PAT`, porque repositório privado precisa de senha para ser baixado.
- O motor ganhou **publicação de Reel** (`media_type=REELS`, espera de até 5 min) — o Jararaca ainda não tinha e o Sabia Não? também não.
- Conversão PNG→JPEG ficou **fora** do motor: ela usa Chrome, que é de cada robô. O motor recebe um `converter` opcional.
- Se o motor quebrar, os dois robôs quebram juntos: é o preço, e foi por isso que começamos por um módulo só.
