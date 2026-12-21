# A ideia do Robô Jararaca

Documento de orientação. Se você (pessoa ou IA) chegou aqui sem contexto, leia isto primeiro,
depois `docs/diario.md` para o histórico e o `CLAUDE.md` para as regras.

## O que é

O **Jararaca** (@jararacacorp) é um perfil pró-liberdade econômica no Instagram e no Facebook.
Tom combativo, sarcástico, sem papas na língua. O alvo é sempre **a hipocrisia do poder** —
governo, oposição, STF, centrão, não importa o lado.

O **robô** é a redação inteira do perfil, rodando sozinha no GitHub Actions. O Igor não liga
computador, não abre editor de imagem e não escreve texto: ele **aprova pelo celular**.

## O ciclo de um post

1. **14h07** — o robô lê os jornais, separa o que é pauta e descarta o resto.
2. **Checagem** — cada afirmação é conferida contra fontes de verdade. O que não tem prova vira
   "não dá para afirmar" e fica de fora.
3. **Escrita** — a pauta é escrita seguindo o Manual Jararaca, que é a única fonte de doutrina.
   Nenhum princípio, autor ou citação sai de fora dele.
4. **Telegram** — a pauta chega com botões: ✅ Aprovar, ✏️ Ajustar, 🗑 Descartar.
5. **Ajuste (opcional)** — mais curto, mais ácido, outro formato, trocar o gancho, ligar/desligar a
   foto, ou uma instrução escrita por você. Os fatos e as fontes nunca mudam: só o texto.
6. **Arte** — aprovada, o robô escolhe o layout e desenha o PNG 1080×1350 (ou o Reel 1080×1920).
7. **Publicar** — a arte volta no Telegram com 📤 Publicar agora e 🕗 Agendar. O post sai no
   Instagram e na Página do Facebook, com a legenda pronta.

Entre o clique e a ação passam no máximo 30 minutos: o robô acorda de meia em meia hora.

## O que nunca muda

1. **Nada vai ao ar sem a aprovação do dono.** O ✅ Aprovar autoriza o post e já reserva o horário (v12.2); antes de ir ao ar dá para trocar, tirar da agenda ou descartar.
2. **Custo zero** enquanto não houver receita. Nenhum serviço que peça cartão.
3. **Todo fato tem fonte.** Sem prova, não vira post.
4. **Nunca imputar crime sem condenação.** Ataca-se o ato, a fala e o privilégio — nunca a família
   nem a vida privada. "Incoerente", "defendeu X e votou Y"; jamais "roubou" ou "mentiu".
5. **Só APIs oficiais.** Nada que imite comportamento humano.
6. **Segredos só em GitHub Secrets.** Nunca em arquivo, log ou commit.
7. **Os testes rodam sem chave e sem internet.** Todo workflow testa antes de agir.
8. **O código guarda, a IA propõe.** Datas, fontes, rodapé e numeração são montados por código,
   porque a IA erra nisso.

## Onde estamos

| Fase | Estado |
|---|---|
| Pautas checadas e enviadas no Telegram | pronto |
| Botões e ajustes com IA pelo celular | pronto |
| Arte: 4 variantes, carrossel e foto de fundo | pronto |
| Publicação no Instagram e no Facebook | pronto — 1º post em 15/11 |
| Reel narrado (telas 9:16 + voz Kokoro) | gerado e publicado pelo clique (v7.1): Instagram, Facebook e, pelo Buffer, YouTube/TikTok |
| Motor compartilhado com o robô Sabia Não? | na branch `motor-piloto` |
| Desempenho por variante | depois de uns 15 posts |
| Webhook do Telegram na Cloudflare + agendamento em horário livre | no ar desde 19/11 (v6.0) |
| YouTube Shorts, Threads, TikTok | depois do Reel no ar |

## O limite que aperta

O GitHub dá 2.000 minutos/mês em repositório privado e **arredonda cada execução para o minuto
inteiro acima**. Como o robô acorda 34 vezes por dia só para perguntar "tem clique?", são ~1.000
minutos/mês gastos sem fazer nada. Diminuir a duração não adianta: só diminuir a **quantidade**.
A saída boa é o webhook (o robô acorda quando você clica), que de quebra acaba com a espera.

## O projeto irmão

O **Sabia Não?** (@canal.sabia.nao, vídeos de curiosidade) nasceu da mesma arquitetura. Os dois
vão ter imagem e vídeo; o que muda é a voz, não o tipo de post. O código igual mora no repositório
`motor` — publicação na Meta, Telegram, voz, montagem de vídeo, HTML→PNG, salvamento.
Manual, prompts, templates e checagem ficam em cada robô: é ali que mora a identidade de cada canal.
No diário, o que vale nos dois leva a marca **[motor]**.
