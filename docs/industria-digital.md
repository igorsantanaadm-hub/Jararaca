# Indústria digital: receita para publicar em todas as redes

Anotação para reaproveitar em todos os canais: **Jararaca**, **Sabia Não?**, **Fafito** e os próximos.
Estado em 22/11/2026 (Jararaca v7.1). Completa o `docs/fluxo-telegram-instagram.md`, que explica o caminho do
clique, a Cloudflare e a publicação na Meta. Tudo aqui é **[motor]**: vale para qualquer canal.

## A ideia em uma frase

O robô faz o conteúdo, o dono aprova no Telegram e, **num clique só**, o post sai no Instagram e no Facebook
(direto pela Meta) e em todas as outras redes (pelo **Buffer**, pela API). Ninguém sobe arquivo à mão em lugar nenhum.

## Quem faz o quê

| Peça | Papel | Custo |
|---|---|---|
| GitHub Actions | trabalho pesado: IA, arte, vídeo, publicação | 2.000 min/mês grátis (repo privado) |
| Cloudflare Worker | recebe o clique na hora, acorda o GitHub, despertador dos agendamentos | grátis |
| Telegram | interface do dono: aprovar, ajustar, publicar, agendar | grátis |
| Repo público de mídia (`<canal>-midia`) | endereço público das imagens e vídeos (Meta e Buffer só aceitam URL, não upload) | grátis |
| API da Meta | Instagram (post, carrossel, Reel) e Página do Facebook | grátis |
| **Buffer** (API GraphQL) | X, TikTok, YouTube Shorts, Threads, LinkedIn, Bluesky, Mastodon, Pinterest | grátis no plano Free |

**O Buffer é só a ponte.** O dono não abre o Buffer para postar: o robô sobe o arquivo no repo de mídia e
manda ao Buffer o texto e o endereço; o Buffer baixa sozinho e publica. No Buffer se mexe uma vez (conectar as
redes e criar a chave) e depois só se uma rede desconectar — o robô avisa no Telegram.

**Instagram e Facebook nunca vão pelo Buffer** (sairiam duplicados): seguem pelo caminho direto da Meta.

## Formatos

| Formato | Gera | Onde sai |
|---|---|---|
| Imagem única | 1 JPEG 1080×1350 | Instagram, Facebook, Buffer (X, Threads, LinkedIn, Bluesky…) |
| Carrossel | até 10 JPEG; slide final de CTA **opcional** | idem; X/Bluesky/Mastodon levam só as 4 primeiras |
| Reel narrado | MP4 1080×1920 (telas + voz Kokoro + FFmpeg) | Instagram Reels, Facebook (vídeo), Buffer: **YouTube Shorts**, TikTok, Threads… |

**Onde está o dinheiro:** quase toda monetização por visualização paga **vídeo** (YouTube Shorts, TikTok,
Facebook). Carrossel e imagem servem para alcance. Canal novo deve nascer com Reel desde o começo.
TikTok Creator Rewards só conta vídeo **acima de 1 minuto** e exige conta **pessoal** (cuidado: o Buffer pede conta
comercial para conectar — tente a pessoal primeiro).

## Montar num canal novo (checklist)

1. **Copiar do Jararaca** (é o motor): `robo/buffer.js`, `instagram.js`, `facebook.js`, `hospedar.js`, `reel.js`,
   `voz.js`, `ferramentas/voz.py`, a parte de publicação e de vídeo do `robo/cliques.js`, `cloudflare/`.
2. **Fica em cada canal** (é a identidade): prompts, manual, templates da arte, voz (`voz_nome`), checagem.
3. Criar o repo público de mídia do canal e o `JARARACA_PAT` equivalente (Contents: Read and write nele).
4. Worker na Cloudflare (`cloudflare/LEIAME.md`).
5. Meta: token de **Página** (não expira, publica no Instagram e no Facebook).
6. Buffer: conectar as redes do canal → **Settings → API** → criar a chave → segredo `BUFFER_API_KEY` no GitHub.
   Cada canal pode ter a sua conta/organização no Buffer; a chave enxerga todas as organizações da conta.
7. `config.yml` do canal: `buffer_redes: [...]`, `slide_cta`, `voz_motor`, `voz_nome`, `publicar_no_facebook`.
8. Rodar **Actions → <canal> Instagram → teste**: mostra a conta da Meta, a Página e os canais do Buffer
   (✅ = o robô usa). Não publica nada.

## Regras por rede (o robô já aplica)

| Rede | Texto | Mídia |
|---|---|---|
| Threads | 500 | até 10 imagens ou vídeo |
| X (grátis) | 280 | até 4 imagens ou vídeo |
| Bluesky | 300 | até 4 imagens ou vídeo |
| Mastodon | 500 (depende do servidor) | até 4 imagens |
| LinkedIn | 3.000 | até 10 imagens ou vídeo |
| TikTok | 4.000 (2.200 com vídeo) | vídeo; título = gancho |
| YouTube | 5.000, **sem `<` e `>`** | **só vídeo**; título = gancho |
| Pinterest | 500 | 1 imagem; precisa do quadro (`BUFFER_PINTEREST_BOARD`) |
| Instagram | 2.200 e até 30 hashtags | pela Meta, não pelo Buffer |

Texto que não cabe (Threads, X, Bluesky): vai o gancho + a 1ª frase da legenda + o link do post no Instagram.
O Buffer conta caracteres em UTF-16: emoji vale 2.

## Lições (não repetir)

1. **Buffer e Meta não aceitam upload**: só URL pública, estável e direta. Por isso o repo público de mídia.
   O arquivo precisa continuar no ar até o post sair (agendado pode ser dias depois).
2. **Rede extra nunca derruba o Instagram.** Falha no Facebook ou no Buffer vira aviso no Telegram; o post principal
   fica no ar e a pauta vai para `publicado`.
3. **Ferramenta pesada só quando precisa.** FFmpeg e Kokoro são instalados só na rodada que tem Reel (2–4 min a
   mais); rodada de clique comum continua em ~1 min.
4. **Arte/vídeo que falha não pode gastar a cota em loop**: 3 tentativas automáticas, depois o dono clica ✅ Aprovar
   de novo. Clique duplo sem falha registrada não faz nada.
5. **Segredos sempre com `trim`.** Um Enter colado no fim do `TELEGRAM_CHAT_ID` fazia o robô ignorar todo clique.
6. **Entrada digitada em workflow vai por variável de ambiente**, nunca colada no comando (injeção no shell).
7. **A Cloudflare não monta vídeo** (sem FFmpeg/Python, poucos segundos de CPU): ela só acorda o GitHub.

## Números de referência (Jararaca)

- Reel de 25 s, 4 telas: 5,2 MB, ~40 s para gerar (sem contar a instalação).
- Minutos do GitHub: clique ~1 min; aprovação de arte ~2 min; aprovação de Reel ~5–8 min; rede de segurança ~240 min/mês.
- Buffer Free: 600 chamadas/dia, 1.000 por canal a cada 30 dias (até 3.000). O robô gasta 1 por rede por post (+2 para listar os canais).
