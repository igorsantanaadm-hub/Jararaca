# Diário de bordo — Robô Jararaca

Uma entrada por tarefa: data, o que foi feito, decisões e problemas. Máximo 5 linhas.
Serve para o Igor e para qualquer IA que pegar o projeto meses depois sem contexto nenhum.
O que vale para os dois projetos (Jararaca e Sabia Não?) leva a marca **[motor]**.

---

## 2026-12-28 — [motor] foco em alcance: capas, temas e chamada final
- Pedido do Igor (alcance, não venda de camiseta). Capa nova "colagem" (jornal rasgado, última palavra gigante), preferida: um carrossel sim, um não. Assunto sério: nunca.
- Reel ganhou capa própria no Instagram (`reel_capa`, chega no Telegram com o vídeo) e o título já aparece inteiro no 1º quadro. A Meta recusou a capa: vai sem ela.
- Triagem dá +2 para coisa do dia a dia; fonte nova "Dia a dia". Chamadas aceitas: manda, marca, salva, comenta (`cta.js`); venda e palavra-chave por link são barradas.
- Problema achado: da 2ª imagem em diante a arte esperava 20 s à toa; agora é uma aba por imagem.

## 2026-12-28 — [motor] sem conferência, sem imagem
- Pedido do Igor. Arte: IA fora do ar ou teto de conferências → sai sem foto (antes entrava foto que ninguém olhou). Só `fotos_conferir: false` libera.
- Reel: clipe sem conferência sai; depois de 2 falhas seguidas a IA não é mais chamada. Sem clipe nenhum, fundo escuro da marca.
- O Reel de reserva e o vídeo longo (`reel2.js`) não conferiam clipe nenhum: agora conferem contra o título da pauta.

## 2026-12-24 — [motor] estilos que criam a cena pela fala
- Pedido do Igor: estilo é código no robô, não cena pronta. Três estilos novos (`robo/encena/`) criam uma cena NOVA pela fala de cada parte: bonecos em cenário 3D, desenho animado e peças 3D (painel, dominó, balança, contador, mergulho, placar).
- 1 pedido de IA grátis por vídeo; o código confere a receita (texto na tela só se estiver no roteiro). IA fora do ar: a cena sai pelas palavras da fala. Leva menos de 1 min por 2 cenas.
- Notícia triste não usa esses estilos. Falhou: fotos naturais. Cores e faixa livre de texto: `config.yml` → `estilos` → `cena`.
- Só no Reel: na capa o título fica no meio e taparia os personagens. No Reel, nesses estilos, os textos sobem.

## 2026-12-24 — [motor] estilos visuais em rodízio
- Pedido do Igor: mais tipos de vídeo e imagem. `robo/estilos.js` redesenha a foto da capa (`estilo_arte`) e os clipes de fundo do Reel HyperFrames (`estilo_reel`): jornal, risografia, colagem, gravura, cordel, quadrinho, planta, camadas e papel 3D. Lista no config.yml (`estilos`).
- Com estilo, a capa e o Reel saem sem o filtro preto e branco e com véu mais leve; sem estilo, tudo como antes. Reels 3D e de gráfico não mudam.
- Tema triste: só estilos sóbrios. Foto de agência: sempre natural. Falhou: foto ou vídeo natural. O render remoto devolve o estilo usado, para o rodízio não repetir.

## 2026-12-21 — [motor] proteções da fábrica no vídeo pronto (só avisam)
- `robo/fabrica.js`, igual em todos os canais: primeiro/último quadro preto, imagem parada por 5 s ou mais, volume e pico medidos no MP4. ~10 s por vídeo.
- Não barra nada: vira a linha "🏭 Só aviso" no Telegram e `avisos_fabrica` na pauta. Depois de uma semana de medidas, decidir o que passa a refazer o vídeo.
- Calibrado com 6 Reels reais do Jararaca (nenhum alarme) e 3 vídeos com defeito de propósito (todos pegos); zoom lento não conta como parado.

## 2026-12-21 — 1 vídeo por dia, às 19h
- Pedido do Igor. `rodadas: [tarde]`, `horarios_agenda: [19]`: só a rodada das 14h07 roda, sempre em vídeo (`reels_por_dia: 1`). Dia de especial = só o especial, também às 19h.
- O Worker continua chamando de manhã e o robô ignora (não precisa de `wrangler deploy`). O botão "Run workflow" roda sempre. Voltar a 2 por dia: `rodadas: [manha, tarde]` e `horarios_agenda: [12, 19]` (e o cron de reserva no diario.yml).
- Atenção: a notícia chega ~14h30 e vale 14 h; sem ✅ até as 19h ela não vai para o dia seguinte.

## 2026-12-10 — Duas rodadas, especial às 19h, notícia sem remarcar, CTA direcionado, princípio moderado, fotos oficiais (v13.1)
- Pedido do Igor. Rodadas às 6h08 e 14h07 (`pautas_por_rodada: 1`, cron novo no diario.yml); a da tarde não roda em dia de especial. O especial vai às **19h no lugar da notícia da noite** (`horario_especiais: 19`): dia de especial = 2 posts. Especial que espera o ✅ guarda a vaga dele (`vagaGuardadaDoEspecial`). O Reel do dia é garantido pela última rodada (o especial conta).
- Notícia não vai para outro dia: a reserva automática só pega horário até `noticia_validade_horas: 14` depois de pronta; sem vaga, avisa e não agenda. Horário escolhido à mão vale, com aviso. /pauta, roteiro e especiais ficam de fora.
- CTA: `cta_modo: direcionado` usa o "Manda pra quem …" da IA (4 a 9 palavras, sem número; fora do molde volta o "Compartilhe"); `cta_no_ultimo_slide: true` põe uma faixa amarela embaixo da punchline em vez do slide amarelo. Princípio: só com `principio_encaixe` ≥ 8 (nota nova da IA) e até 2 em 7 dias; com citação literal do Manual, vira cartão de citação.
- Fotos: banco `oficiais` (Openverse filtrado ao Flickr das contas oficiais, `fotos_oficiais`), logo depois da foto da matéria. A API do Flickr exige conta PRO desde 2026; Pexels está sem API. Openverse sem chave aceita no máximo 20 resultados por busca (page_size=40 era recusado). Não deu para testar ao vivo: o Openverse bloqueou o IP desta sessão por excesso de consultas.

## 2026-12-10 — Reel curto, sem cartão final, 1 por dia, pergunta na legenda (v13.0)
- Pedido do Igor, em teste por um tempo: Reel de 15 a 25 s (`reel_duracao`, fala de 40 a 60 palavras em 3 a 5 blocos) que abre com conflito ou número no 1º segundo. A trava de duração passou a usar o config; os especiais seguem com a deles.
- **[motor]** `reel_cartao_final: false`: o Reel vertical termina na punchline. `comCtaFixo(roteiro, { cartao })` tira o bloco de CTA da IA e não põe o cartão; o reel2 e o reel3 só marcam `final` com cartão. O vídeo longo do YouTube mantém o cartão.
- `reels_por_dia: 1`: na rodada diária, se nenhuma pauta saiu em Reel, a última vaga vira `reel_narrado` (o formato que a IA queria fica como 2ª opção).
- A legenda termina com uma pergunta ao leitor (prompt). O CTA "Compartilhe" continua no fim da legenda e no carrossel; a mudança dele fica para a etapa 2.

## 2026-12-10 — Análise, parte 2: TikTok, Shorts, atraso e retenção
- TikTok: os vídeos estão públicos (o Igor viu de outra conta); o "0" vem dos números do Buffer, não dá para confiar neles. Carrossel não vai ao TikTok de propósito desde 27/11 (`buffer.js`).
- Shorts: até 05/12 o Buffer recusava todo Short (faltava categoria); desde então vão (J261203-3, J261206-1, J261206-3). Os Reels anteriores nunca foram ao YouTube.
- Achado maior: entre a pauta ficar pronta e ir ao ar passam de 25 a 77 h (J261205-2: 77 h). Fila de 2 horários por dia + especiais às 21h; a notícia chega velha.
- Reel diário renderizado tem ~33 s (75 palavras de fala + cartão final); retenção média de 2,5 a 10 s.

## 2026-12-10 — Análise dos últimos posts (só diagnóstico, nada mudou no código)
- Pedido do Igor: formatos, fotos/vídeos, slide de princípio e de Compartilhe. Base: `metricas/ultimo.json` (07/12), `dados/metricas.jsonl` e as artes de 03 a 09/12.
- Achados: alcance de 6 a 27 por post (861 seguidores), **zero compartilhamentos** em todos os posts do Instagram, TikTok e Facebook com 0 visualizações, Shorts do YouTube com 245 no J261206-1. Ganchos repetem a fórmula "X decide/cria, você paga".
- Artes: capas iguais (foto quase invisível), foto errada no J261203-1 (Parlamento de Budapeste, anterior à v12.6), "O" sozinho no fim da linha do gancho, legenda do Reel em pedaços sem sentido ("MIL E").
- Sugestões: princípio vira conclusão concreta ou citação do Manual; CTA direcionado no lugar de "Compartilhe"; 3 ou 4 modelos de capa; fotos de agência e documentos oficiais; conferir TikTok e Facebook.

## 2026-12-08 — Vídeo longo direto pela API do YouTube (v12.9)
- O Pipedream saiu do ar (incidente de segurança) e o Make grátis só aceita 5 MB. Mas desde 02/11/2026 o Google não deixa mais privado o vídeo de app não auditado, e o upload tem cota própria (100/dia). Então `robo/youtube.js` sobe direto: OAuth com refresh token, envio resumable, público, categoria 25, `containsSyntheticMedia` (narração por IA) e capa (se o canal permitir).
- Segredos `YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN`; o token sai de `ferramentas/youtube-autorizar.js` (passo a passo em `docs/youtube-automatico.md`; app tem de ficar "Em produção", senão vence em 7 dias). O caminho por webhook (v12.8) saiu.
- Antes de subir confere os 15 últimos vídeos do canal pelo título (não duplica). Falha: ⚠️ na 1ª, tenta de novo sozinho, na 3ª sai da agenda com 📤. Sem segredos: pacote manual da v12.7; vídeo que esperava subida manual sobe sozinho quando os segredos entram.

## 2026-12-08 — Vídeo longo ao YouTube por webhook (v12.8); CC BY-SA aceito
- O Igor escolheu o Make, mas o Make grátis só mexe com arquivo até 5 MB (o J261205-3 tem 31 MB). O robô ficou genérico: com o segredo `YOUTUBE_WEBHOOK`, manda título, descrição, `video_url` e capa a um webhook (recomendado: Pipedream grátis; passo a passo em `docs/youtube-automatico.md`) e marca publicado quando o webhook aceita.
- Sem o segredo ou se o webhook recusar: pacote manual como na v12.7, agora com 📤 para tentar de novo (`pb`). `webhook_enviado` impede envio duplo.
- Fotos: CC BY-SA aceito pelo Igor (já estava na lista padrão; só o comentário mudou).

## 2026-12-08 — Vídeo longo do YouTube sobe à mão (v12.7)
- J261205-3 ficou em laço: o Buffer só aceita Shorts (até 3 min, vertical) e recusava o longo horizontal a cada rodada, com ⚠️ repetido. `publicarLongo` não chama mais o Buffer: na hora agendada manda UMA vez o pacote (link do vídeo, título, descrição) com ✅ Já subi no YouTube (`yu`) e 🗑, marca `youtube_manual` e tira da agenda.
- No `/agenda` a pauta aparece em "▶️ Vídeo longo para subir à mão" (não mais "sem horário"). ✅ Já subi marca `publicado` (`publicacao.youtube.manual`). Alternativa futura: API do YouTube (OAuth do Igor; app não verificado só sobe vídeo privado).
- `robo/teste.js:77` (citação do Manual) já falhava antes desta mudança.

## 2026-12-07 — Foto de fundo de vários bancos grátis, com conferência da IA (v12.6)
- Pedido do Igor, adaptado do giro60 (`robo/fotos.js`). `robo/foto.js` procura na ordem de `fotos_bancos`: foto da própria matéria (Agência Brasil, Senado, Câmara; só com crédito da agência, nunca Reuters/AFP/AP/Getty/EFE/Divulgação/Reprodução), Wikimedia Commons, Openverse (licenças de `fotos_licencas`, padrão cc0/pdm/by/by-sa; **BY-SA ainda a decidir**) e Pixabay por último. Testado ao vivo: STF, Senado e Petrobras acharam a fachada/plenário na Wikimedia.
- Regra do Jararaca: busca LUGARES e INSTITUIÇÕES da pauta primeiro (STF, plenários, Planalto, Esplanada, estatais). Pessoa identificável só como manda `fotos_pessoas` (padrão `so_quando_sobre_ela`: o nome tem de estar na pauta, e nunca depois de 🌶️ Mais ácido). Barra pelo título/tags e pela IA.
- A IA (Gemini que enxerga, 1 tentativa, até `fotos_conferencias_max: 4` por arte) compara a foto com a pauta e o fato principal (`SYS_CONFERE_FOTO`). Se ela cair, segue sem conferir, mas a foto da matéria (quase sempre de gente) não entra sem olhar.
- Crédito com autor e licença no rodapé; na legenda (📷) quando a licença pede (agência, CC BY, CC BY-SA) e cabe nos 2.200 caracteres. Os vídeos de fundo do Reel seguem só do Pixabay (`fundo.js`, conferidos pelo revisor).

## 2026-12-07 — O dono só aprova, o robô agenda (v12.5)
- Pedido do Igor. Especiais (Explica, Quanto custa?, Bote) reservam as **21h** do dia de publicar (`horario_especiais: 21`; nunca no mesmo dia em que chegam); notícias seguem 12h/19h. Dia de especial = 3 posts. O vídeo longo do YouTube continua fora da reserva.
- Nenhum horário é gravado a menos de 1 h de outro post (reserva, `dt`, botões antigos, horário escrito, trocar): ocupado → diz qual pauta ocupa e oferece 6 livres. Agendar/trocar/tirar não exige mais arte pronta (publicar exige). 🗑 Descartar em pauta aprovada pede confirmação (`dx`/`dv`) e tira da agenda; arte pronta e ✅ Aprovar trazem 🔁 · 📤 · ✖️ · 🗑. Não há Buffer agendado a cancelar: o Buffer só recebe o post na hora de publicar (`shareNow`).
- `/agenda` (posts com botões por número, 8 por mensagem) e `/ajuda`. **Precisa de `npx wrangler deploy`** na pasta cloudflare: o Worker ignorava mensagem solta que não fosse `/pauta`.
- Avisos: saíram o "🚀 no ar" (e o "▶️ enviado ao YouTube"), o resumo das 6h08 (fica só aviso de erro técnico ou dia sem pauta) e o relatório de métricas da segunda e o "🔑 Token renovado" (fica o aviso de token/permissão). Rede que falha vira "⚠️ … foi ao ar no Instagram, mas X falhou"; Facebook ligado sem token também avisa. Story igual.

## 2026-12-05 — Facebook voltou a publicar (token trocado)
- Desde 02/12 o Facebook falhava: sem o segredo FB_TOKEN, o robô usava o IG_TOKEN, que é token da Página do VARzeiro (1431993116671383).
- O id certo da Página "Jararaca Corporation" na Graph API é **113428610355794** (o 1838872944483378 não é Página do Igor). FB_PAGE_ID regravado com ele.
- Criado o segredo FB_TOKEN com o token da Página do Jararaca (não vence). IG_TOKEN ficou como estava.
- Conferido: workflow "Jararaca Instagram" → teste mostrou Instagram @jararacacorp e Facebook "Jararaca Corporation" conectados.

## 2026-12-07 — Vídeo longo do YouTube voltou a falhar (J261205-3)
- 7 tentativas no render remoto, todas no `drawbox` da barra de progresso do `reel2.js` ("Position, size or thickness out of range").
- Causa: no `drawbox`, `t` é a ESPESSURA (com `t=fill` vira um número enorme), não o tempo: a barra nunca andou, era uma faixa fixa. O FFmpeg estático de 02/12 passou a recusar o valor; o `max(1,…)` de 05/12 não resolvia. Só o vídeo longo usa o reel2, por isso os Reels seguiram normais.
- Agora a barra é uma faixa `color` deslizando por `overlay` (lá `t` é tempo): ela anda de verdade. Não testado com FFmpeg local; para refazer, ✅ Aprovar de novo a J261205-3 no Telegram.

## 2026-12-04 — Roteiro do Igor (/pauta roteiro)
- `/pauta roteiro <reel|carrossel|imagem|youtube>: texto` vira post com o texto EXATO (`robo/roteiro.js`). Linha em branco separa blocos/slides; no youtube, `# Título` abre capítulo. Sem formato = Reel.
- Decisões do Igor: confia no roteiro (sem pesquisa nem checagem), não mexe no texto, faz o formato pedido. A IA só preenche telas, destaques, vídeo de fundo, visuais, legenda, story e o cartão; as travas só avisam.
- Usa o `/pauta` (não um comando novo) para não precisar republicar o Worker da Cloudflare. Pelo Telegram cabe ~4.000 caracteres; maior que isso, pelo "Run workflow" (até 20.000).

## 2026-12-04 — Pauta em cartão no Telegram
- Decisão do Igor (versão A, testada com 5 pautas reais): no topo vão tema, o que aconteceu, o que vamos debater, nosso lado, gancho, "ainda não vale" e os alertas por extenso. A IA escreve 4 campos novos (`cartao_*`).
- **[motor]** O resto (checagem, legenda, revisor, fontes) vai recolhido no Telegram (`<blockquote expandable>`, abre com um toque) em vez de um botão: o botão custaria uma rodada de Actions por clique. Se o Telegram recusar o HTML, a mensagem sai do jeito antigo. Vale para a rodada diária e o /pauta; especiais e reescritas continuam como antes.
- Temas novos pedidos: escândalos, falas polêmicas (não precisa ser Lado A × Lado B nem Disse × Fez), artistas falando de política, fatos históricos.
- Vídeo longo do YouTube: o Igor quer tirar o teto de 11 min; está em discussão se o vídeo também vai para as outras redes ou se elas recebem só um aviso.


## 2026-12-03 — Pauta sob encomenda (/pauta)
- `/pauta <notícia ou assunto>` no Telegram (ou "Run workflow" no workflow novo "Pauta sob encomenda", encomenda.yml) faz UMA pauta na hora pelo mesmo caminho do diário (`diario.produzir`: pesquisa, checagem, ato oficial, texto, revisor, travas). Pode ter link (o título da página entra no pedido) e formato ("carrossel", "reel", "imagem"); sem formato, a IA escolhe. Barrada na checagem: o robô explica o motivo e não faz.
- Dois tempos, molde do Sabia Não?: robo/encomenda.js grava a pauta, o workflow salva no GitHub e só então manda no Telegram (os botões já acham a pauta). Grupo de concorrência próprio; números a partir de 51 (J261203-51) para nunca colidir com diário/especiais. A rodada do dia lê as encomendas recentes e não repete o assunto (a encomenda não grava memoria.json).
- Número que só está no pedido não passa nas travas (só os dos fatos checados). O Worker passou a guardar mensagens soltas que começam com /pauta: precisa de `npx wrangler deploy` na pasta cloudflare. cliques.yml ganhou `actions: write`. 77 testes.

## 2026-12-02 — Busca sem matérias e revisor que não perguntava (v12.4)
- Diário de 02/12: 0 de 8 pautas; 7 barradas com "a busca não encontrou matérias", sem erro da Tavily. O código não mudou desde 01/12 (3 entregues). O parâmetro `days` sumiu da documentação da Tavily: a janela agora vai por `start_date`. Se as notícias vierem vazias, há uma busca geral de reserva (Brasil). O log conta quantos resultados cada filtro tira.
- Prévia #6: o FFmpeg estático instalou em 3 s, mas o revisor falhou em tudo com "parts is not defined" (erro meu no v12.0: a variável se chama `partes`). Corrigido; novo teste com um Gemini de mentira pega esse erro.
- Prévia #7 (revisor funcionando): reprovou 2 fundos gerais (estúdio de chroma key; prédio público de outro país), que saíram do rodízio; aprovou os 3 dos blocos; sem erro de texto nem texto fora da tela. O log chamava os gerais de "bloco 1": agora diz "geral".
- Pendente: confirmar no próximo diário que a busca da Tavily voltou.

## 2026-12-02 — FFmpeg estático no Actions (v12.3)
- **[motor]** A prévia #5 caiu antes do revisor: o `apt-get update` do FFmpeg passou de 5 min (espelho lento). Agora baixa o binário estático do GitHub (BtbN), que leva segundos; o apt fica de reserva com 7 min.

## 2026-12-01 — Aprovar já agenda (v12.2)
- Decisão do Igor: todo post aprovado vai para a agenda. O ✅ Aprovar reserva NA HORA DO CLIQUE o próximo 12h/19h livre (duas aprovações seguidas = 12h e 19h; se hoje só sobra 19h, uma vai hoje 19h e a outra amanhã 12h — regra "a"). Fora: reel_trecho e vídeo longo do YouTube.
- Arte pronta chega como "🗓 agendado: …" com 🔁 Trocar horário · 📤 Publicar agora · ✏️ Ajustar · ✖️ Tirar da agenda · 📅 Ver agenda. Sem agendamento, continuam os botões de horários livres da v12.1.
- Chegou a hora e a arte/vídeo não ficou pronto: remarca para o próximo horário livre e avisa; com 3 falhas de arte, sai da agenda. ↩️ Voltar em pauta aprovada com arte volta para os botões de publicar (antes voltava para Aprovar/Descartar).
- Ideia combinada para depois: resumo "📦 Prontas hoje" com 🔄 Inverter a ordem e ➡️ Passar o par para o dia seguinte.

## 2026-12-01 — Agenda dos próximos dias, gancho na legenda, especiais sem repetir, métricas (v12.1)
- Telegram: os botões fixos "12h / 19h / amanhã 8h" viraram os 4 próximos horários LIVRES de costume (`horarios_agenda: [12, 19]` no config.yml), de vários dias (callback `dt|ID|AAMMDDHH`). Novo botão 📅 Ver agenda: lista os agendados e os horários livres dos próximos 7 dias; a confirmação do agendamento já traz a agenda. Sem mudar o Worker (só botões).
- Legenda que abre por "Segundo…" (9 de 12 posts de 24/11 a 01/12): o código põe o gancho na 1ª linha sozinho, sem repetir; o alerta só sobra quando não há gancho.
- Especiais: nada publicado nas últimas 72 h nem agendado; tema usado por qualquer especial nos últimos 7 dias fica de fora; aprovadas que não foram ao ar vêm primeiro (o YouTube longo segue usando tudo). Motivo: Explica de 29/11 repetiu o Reel de 28/11; Randolfe saiu em 3 especiais.
- Métricas: o relatório de 25/11 voltou com erro #10 em todos os posts. Curtidas/comentários agora vêm da lista do perfil (`/{conta}/media`); o "teste" mostra as permissões do token (falta `instagram_manage_insights`?); a segunda (cron) também tira as métricas — antes só saíam pelo Run workflow. A permissão em si só se resolve gerando o token de novo na Meta.
- Pendente (Igor decide depois): o robô usa o `manual.txt` (com citações de *Governo e Mercado*), que não é o Manual Jararaca do projeto.

## 2026-12-01 — Revisor de mídia do Reel, que conserta sozinho (v12.0)
- `robo/revisor.js`, a pedido do Igor ("já quero com ele resolvendo"). Antes do render: (1) grafia do texto da tela corrigida pela IA — só aceita se não mexe em número nem muda o tamanho mais de 25%; (2) IA de visão olha um quadro de cada fundo (fora do assunto, bandeira/moeda estrangeira, rosto de político, marca, impróprio) e troca por outro clipe da mesma busca, até 2 vezes, senão fica o geral; (3) o Chrome mede cada texto grande e encolhe a letra se passa da borda.
- Depois do render: a IA olha 6 quadros; leitura difícil → monta de novo com o fundo mais escuro (1 vez).
- O que foi consertado vai numa linha "🔎 Revisor: …" junto do vídeo no Telegram. Qualquer falha do revisor só é registrada: o vídeo sai do mesmo jeito. Medida de texto testada aqui (420 → 312 px); a parte da IA de visão só roda no GitHub.

## 2026-12-01 — Prévia com fundo por bloco: fundos certos, destaques presos
- Prévia #4 (J261124-3): fundos agora combinam (papelada com números no bloco do imposto, prédios/cidade no dos bilhões, mãos pagando no "você paga"), 1 clipe por bloco, 8,9 MB.
- Problema: a voz às vezes devolve o bloco inteiro como uma "frase" só; escolhendo o destaque pela frase, o 1º ("ALVO DO GOVERNO") ficava 8 s e o 2º nunca aparecia. Agora, se as frases não separam as janelas, os destaques são espalhados pelo bloco na ordem.

## 2026-12-01 — Reel: destaques e fundo escritos pela IA, sem buraco no fim do bloco (v11.1)
- Roteiro ganha, por bloco, `destaques` (1 por frase, 1–3 palavras para o marca-texto) e `busca` (vídeo de fundo em inglês, concreto e filmável). O Reel usa o destaque da frase que está sendo dita; sem ele, a regra das palavras do fim.
- Fundo por bloco: cada bloco busca os seus clipes pela `busca` (até 2, sem repetir clipe), ordenados por quanto as tags casam com o termo; sem achado, os clipes gerais da pauta. Na 2ª prévia, o "3% sobre a receita das empresas" saiu com um sofá.
- O último destaque de cada bloco fica até o bote (sobravam ~2 s só com o número pequeno). J261124-3 ganhou destaques/busca à mão para a prévia.

## 2026-12-01 — Reel novo: 8 ajustes depois de analisar a prévia
- Imagem nova a cada ~2,5 s: a tela do bloco sobe e encolhe, e a palavra-chave do trecho falado (2–4 palavras do fim, ex.: "É SEMPRE O CIDADÃO") entra no centro com marca-texto amarelo. Antes o "3%" ficava 8 s parado.
- Gancho fica até a voz terminar de dizê-lo (horário da última palavra dele), mínimo 1,6 s; prompts do Reel e dos especiais pedem a fala do bloco 1 abrindo com o gancho e NÃO escrever bloco de CTA (o robô põe o cartão final).
- Fundo mais claro (brilho .55 → .8, véu mais leve no centro); o bote agora é uma jararaca desenhada (SVG, boca aberta e presas) sobre a faixa amarela — o logo preto virava uma mancha; número no centro; número < 10 entra batendo sem contar; sem o sublinhado; legenda sem palavras "fantasma".
- Conferido em render local (sem voz/fundo reais). Falta a prévia no GitHub.

## 2026-12-01 — Reel: o CTA fixo apagava a punchline
- Analisando a prévia da J261124-3: com `cta_fixo`, o robô trocava o ÚLTIMO bloco do roteiro por "Compartilhe". A IA pôs o CTA dela no penúltimo ("Manda pro amigo…") e a punchline no último ("O Estado gasta… quem paga é o cidadão") — a punchline sumia e saíam dois CTAs seguidos. Valia para o estilo atual e o novo.
- Agora `comCtaFixo` tira os blocos que já são CTA e acrescenta o CTA fixo no fim; a punchline fica.

## 2026-12-01 — Diário não disparou no agendamento; rodado à mão
- A cota do GitHub voltou em 1/12 (cliques #312–#314 rodaram de madrugada), mas o "Jararaca Diário" das 6h08 não foi disparado pelo GitHub — nenhuma rodada agendada apareceu. Rodado à mão (#38). Se repetir, vale um segundo horário de segurança no cron (o robô não duplica: os números da pauta seguem os do dia).

## 2026-11-30 — Reel novo ligado (`reel_estilo: hyperframes`)
- 2ª prévia da J261124-3 aprovada pelo Igor: alinhador acertou 19/17/15/1 palavras dos 4 blocos (legenda no tempo exato da fala), 4 fundos do Pixabay, 94 MB → 12,9 MB, render ~2 min, rodada inteira ~7 min — tudo no repositório público, fora da cota.
- A partir de agora todo Reel aprovado (inclusive os especiais) sai no estilo novo, montado pelo render remoto. O vídeo longo do YouTube continua no reel2 (horizontal). Para voltar: `reel_estilo: dinamico`.
- Próximo: etapa 2 (ícones desenhados, gráficos só com números checados, cara própria por formato) e etapa 3 (capa padronizada, carrossel e imagem no mesmo nível).

## 2026-11-30 — Reel novo em HyperFrames (etapa 1) e 1ª prévia no GitHub
- `robo/reel3.js` (estilo `hyperframes`, ainda não ligado): mesma voz/fundos/trilha do reel2, desenho novo — gancho no 1º segundo, bote (faixa amarela + cobra) entre blocos, legenda palavra por palavra, número que bate e conta, som casado (whoosh no bote, tum nas entradas), fundo P&B com grão, final que volta ao 1º quadro. Workflow "Prévia Reel (HyperFrames)" no jararaca-midia manda 🧪 PRÉVIA no Telegram sem publicar.
- 1ª prévia (J261124-3): 3 min 45 s, 4 fundos do Pixabay, mas **98 MB** — o Telegram só aceita 50, e o envio foi pulado calado. Agora o render é recomprimido (5 Mbps) e o robô avisa se não couber.
- **[motor]** O alinhador `ferramentas/palavras.py` quebrou com o PyAV ("metadata_errors") e a legenda caiu nos horários estimados. Agora o áudio é lido pelo FFmpeg (float32 16 kHz) e entregue pronto ao faster-whisper.

## 2026-11-30 — Render público instalado e ligado; HyperFrames medido no GitHub
- `jararaca-midia` (público) com os workflows "Render" e "Teste HyperFrames" e 4 segredos (ROBO_PAT = token `jararaca-render`, Contents RW em Jararaca e jararaca-midia; TELEGRAM_TOKEN, TELEGRAM_CHAT_ID, GEMINI_API_KEY). Sem PIXABAY por ora: o Reel sai com fundo de textura, sem vídeo.
- **Repositório público roda em 4 núcleos e 16 GB e não foi bloqueado pela cota.** Amostra HyperFrames (16,8 s de vídeo): render em **53 s** (no PC do Igor: 2 min 20 s), instalação 29 s, rodada inteira 1 min 47 s.
- Render testado com pauta que já tinha vídeo (23 s, "nada a fazer": token e código chegam). `render_remoto: true`: o 1º Reel aprovado é o teste de verdade (voz, montagem, Telegram, devolução da pauta).

## 2026-11-30 — Render no repositório público (v10.0, desligado até instalar)
- **[motor]** Decisão do Igor: o vídeo (a parte que mais gasta minutos) passa a ser montado no `jararaca-midia`, que é público e tem minutos ilimitados. Com `render_remoto: true`, o robô privado só pede (`repository_dispatch: render`, com o JARARACA_PAT); o workflow "Render" de lá baixa o código do privado (token `ROBO_PAT`), roda `robo/render-remoto.js` (mesmo código do Reel), manda no Telegram e devolve a pauta ao privado.
- Pedido sem resposta é refeito depois de 90 min (até 3 falhas). Lá só passam pautas aprovadas; publicar continua no privado. O teste do HyperFrames também foi para o público (o do privado foi apagado).
- Instalação (token, 6 segredos, 2 workflows) em `publico/LEIAME.md`. Até lá `render_remoto: false` e nada muda.

## 2026-11-30 — ⚠️ Minutos grátis do GitHub esgotados: robô parado
- Desde a rodada #300 de cliques (30/11 de manhã), todo workflow falha em 2–5 s: "recent account payments have failed or your spending limit needs to be increased". A cota de 2.000 min do repositório privado acabou (uso bruto de novembro ≈ US$ 12,36).
- O gasto por dia dobrou com o Reel dinâmico (22/11): ~US$ 0,30 → ~US$ 0,90/dia. Rodada com Reel leva 5–6 min; diário ~8 min. Nesse ritmo a cota acaba por volta do dia 20 de cada mês.
- Cliques continuam guardados na fila do Worker; voltam a ser processados quando a cota renovar (período de cobrança novo em 1/12). O teste do HyperFrames não chegou a rodar.
- Decisão pendente do Igor: render pesado em repositório público (minutos ilimitados) × cortar minutos. Não subir o limite de gasto sem decisão dele.

## 2026-11-30 — Ramo da outra conta juntado; karaokê do reel2 em pausa
- Juntado no `main` o ramo `ccr-25c14f94-r9qlh3` (fontes embutidas, legenda corrigida, TikTok só vídeo, especiais com correção, `ferramentas/palavras.py`). Sem conflito; 66 testes passando; story conferido com as fontes embutidas.
- Decisão do Igor: os 10 itens de visual (bote como assinatura, ícones desenhados, gráficos só com fatos, som casado, final em loop, cara própria por formato, capa padronizada, carrossel no mesmo nível…) vão para um **Reel novo em HyperFrames**, se o render couber no GitHub. Por isso o karaokê NÃO será desenhado no `reel2.js`; o alinhador de palavras fica e alimenta o Reel novo.
- Regra a partir de agora: **uma sessão só mexe no Reel** (duas contas no mesmo arquivo já deram conflito).

## 2026-11-30 — Fontes embutidas, legenda corrigida, TikTok só vídeo, especiais com correção (em andamento: karaokê)
- **[motor]** Fontes Anton/Archivo embutidas (`robo/fontes.js`, @fontsource, OFL): a arte e o vídeo não dependem mais do Google Fonts (causa das telas na fonte reserva).
- Legenda (análise de 27/11): algarismos sempre, 1ª frase é gancho (começar por "Segundo…" vira alerta corrigível), revisor corrige ortografia ("acionheiros"), Reel sem citação. TikTok só com vídeo (foto teve 0 visualização). Especiais com a correção automática das pautas e vídeo longo com mínimo de 750 palavras.
- Karaokê em andamento: `ferramentas/palavras.py` (faster-whisper) alinha cada palavra do roteiro à narração; falta desenhar a palavra acesa no Reel dinâmico. Teste local travado em hosts do Hugging Face.

## 2026-11-28 — YouTube recusou a capa pelo Buffer
- **[motor]** O 1º vídeo longo (J261128-3) falhou: o Buffer não aceita `thumbnailUrl` (capa própria), e a escolha de quadro (`thumbnailOffset`) só vale para Instagram, TikTok e Pinterest. O vídeo agora vai sem capa e o YouTube escolhe; a capa do robô continua no Telegram para trocar à mão no YouTube Studio (só canal verificado).

## 2026-11-28 — Amostra do Reel em HyperFrames + GSAP (só teste, fora do robô)
- Os 2 primeiros blocos da J261124-3 ("3%" e "R$ 3 BILHÕES", 16,8 s) refeitos com o MESMO áudio do Reel publicado: legenda palavra por palavra (tempo estimado nas pausas medidas da voz), número batendo e contando, sublinhado e mira desenhados no instante da fala, cortina amarela no corte, fundo e anéis sempre em movimento. Nada fica parado.
- Render no PC do Igor: **2 min 20 s** para 16,8 s (sem GPU); no GitHub ainda não medido. Licença Apache-2.0, sem conta. O HyperFrames acha o FFmpeg por `HYPERFRAMES_FFMPEG_PATH`/`HYPERFRAMES_FFPROBE_PATH` (o PATH não bastou no Windows).
- Sem fundo em vídeo nesta amostra (só textura) e sem tempo exato por palavra (WhisperX daria). Nada foi ligado no robô.

## 2026-11-28 — Decisão: salto de qualidade, sem custo
- **Igor topa mudar formatos e estratégia** para subir a qualidade do conteúdo; a única condição é continuar grátis (por enquanto). O jeito atual do Reel (HTML quadro a quadro + FFmpeg) não é intocável.
- Ferramentas avaliadas pelos READMEs: a que mais encaixa é o **HyperFrames** (HTML+GSAP → MP4 pela linha de comando, Apache-2.0, Node 22 + FFmpeg — a mesma base do robô). Remotion é grátis só para indivíduo/até 3 funcionários e exige reescrever em React. WhisperX dá tempo por palavra (CPU ok; português precisa de modelo do Hugging Face). Descartados: 3D, Lottie, OpenMontage (AGPL e precisa de agente), anything2explainer (não comercial).
- Nada instalado: próximo passo seria um teste de render no GitHub Actions.

## 2026-11-25 — Horários direto na mensagem da arte pronta (v9.4)
- A mensagem com a legenda agora traz 📤 Publicar agora, 🕛 12h · 🕖 19h · 🌅 amanhã 8h, ⌨️ Outro dia/horário e ✏️ Ajustar, tudo junto: acabou o passo extra do 🕗 Agendar. Com horário marcado, aparece ✖️ Cancelar agendamento. Pedido do Igor.
- 12h/19h já passados caem no dia seguinte (a confirmação diz a data). O 🕗 Agendar das mensagens antigas continua funcionando.

## 2026-11-25 — Métricas: o token não tem permissão de insights
- 1ª rodada (#9): a Meta recusou as métricas de todos os posts com "(#10) Application does not have permission" — falta `instagram_manage_insights` no token. J261115-2 e J261120-2 deram "objeto não existe" (apagados do perfil?).
- O relatório agora traz curtidas e comentários do próprio post (não exigem essa permissão), deixa vazio, e não zero, o que a Meta não mandou, e avisa no Telegram o que falta no token.

## 2026-11-25 — Relatório de métricas dos posts (v9.3)
- `node robo/ig.js metricas` (workflow "Jararaca Instagram", opção **metricas**): para cada pauta publicada, busca na Meta alcance, visualizações, curtidas, comentários, compartilhamentos, salvamentos, seguidores ganhos e tempo médio do Reel; salva em `metricas/AAAA-MM-DD.json` e `metricas/ultimo.json` e manda o resumo no Telegram. Só lê.
- Taxas calculadas pelo código: engajamento (interações ÷ alcance) e envio+salvo ÷ alcance; médias por formato, variante, tema e agendado × na hora.
- **[motor]** A Meta recusa o pacote inteiro quando uma métrica não vale para o tipo de mídia: o robô pede junto e, se falhar, uma a uma. Story só tem números nas primeiras 24 h.

## 2026-11-23 — Story de divulgação do post (v9.2)
- Post de imagem/carrossel no ar → o robô gera `story.png/.jpg` (1080×1920: capa do post num cartão amarelo + a pergunta do campo `story`, ou o gancho) e manda no Telegram com 📲 Publicar story. Nada sai sem o clique. Reel ainda não ganha story (sem capa em imagem).
- **[motor]** A API da Meta publica story (`media_type=STORIES`, imagem em URL pública), mas **não põe figurinha** (enquete, link, menção): a imagem é o story inteiro. Decisão do Igor: só a imagem.
- Story nunca derruba o post. Tentativa incerta (caiu depois de chamar a Meta) avisa para conferir o perfil e libera o clique seguinte.
- Feito primeiro sobre uma cópia local atrasada (v6.2 nunca enviada); refeito sobre o main atual. A v6.2 local ficou no ramo `backup/v6.2-local` (boa parte já feita pela revisão de 20/11).

## 2026-11-22 — Vídeo longo do YouTube (v9.1)
- Especial "youtube" (sábado 20h07, publicar domingo): roteiro de 5–8 min em capítulos, só com fatos checados da semana; título, texto da capa e descrição com capítulos (00:00…), fontes e @jararacacorp.
- **[motor]** Montagem dinâmica em modo horizontal (1280×720, até 1,2 Mbps ≈ 50 MB em 8 min), capa 1280×720 gerada pelo robô. O MP4 vai direto para o repositório público de mídia (não entra no repo do robô); no Telegram chega prévia 480p. Publicação SÓ no YouTube, pelo Buffer (categoria Notícias e política), à prova de repetição.
- **[motor]** Fonte: esperar a rede assentar (`networkidle0`) antes de fotografar a página; pedir a fonte pelo nome não bastava (a capa saiu na fonte reserva no teste).
- Não testado de verdade ainda: o Gemini narrar 8 min num pedido só (se falhar, o Kokoro grava) e o tempo de montagem no GitHub (estimado 20–40 min; limite da rodada subiu para 60).

## 2026-11-22 — Especiais fixos da semana (v9.0)
- `robo/especiais.js` + workflow "Jararaca Especiais" (véspera, 20h07): domingo **Explica em 30 s** (segunda), terça **Quanto custa?** (quarta), quinta **O Bote da Semana** (sexta, 60–90 s, 3 temas). Nomes e grade escolhidos pelo Igor.
- **[motor]** Especial = pauta de Reel comum (mesma aprovação, vídeo, publicar/agendar, Buffer). Sem pesquisa nova: só fatos CONFIRMADOS de pautas aprovadas/publicadas nos últimos 8 dias; não repete tema no mesmo especial por 3 semanas; não duplica no dia. Travas com duração própria (`duracao` na pauta).
- Próximo: vídeo longo do YouTube (horizontal, semanal no domingo, preparado no sábado 20h). Metricool conectado nesta conversa (IG, FB, TikTok, YouTube) para ler métricas sob pedido.

## 2026-11-22 — Buffer ligado: TikTok e YouTube
- Teste de conexão OK depois de trocar a chave (a primeira tinha sido colada mascarada): Buffer enxerga YouTube (Jararaca Corporation) e TikTok (@jararacacorp). `buffer_redes: [tiktok, youtube]`.
- Reel publicado vai também para YouTube Shorts e TikTok no mesmo clique; imagem/carrossel vai só para o TikTok (o YouTube é pulado em silêncio, não vira aviso de erro).
- A confirmar no 1º post real: se o TikTok aceita foto/carrossel pelo Buffer.

## 2026-11-22 — Teste do Buffer: chave salva mascarada
- **[motor]** O 1º teste com `BUFFER_API_KEY` falhou com "character 8226" — a chave foi copiada mascarada (••••) da tela do Buffer. Agora o robô avisa isso em português, sem chamar a API. Solução: criar chave nova e copiar o valor completo na hora.

## 2026-11-22 — Reel dinâmico ligado em produção
- Ramo juntado ao `main` (correções de fonte/foto/volume, Reel dinâmico, voz do Gemini com Kokoro de reserva, trilhas próprias, CTA "Compartilhe") e `reel_estilo: dinamico`.
- Achado antes de ligar: o robô de cliques não tinha `numpy`/`soundfile` (a prévia tinha, pelo workflow de teste) e os efeitos quebrariam; agora o robô instala na hora, só em rodada com Reel.
- A J261121-2 (aprovada, sem vídeo) é refeita na próxima rodada de cliques, já no estilo novo.

## 2026-11-22 — Trilhas próprias compostas por código (v8.2)
- **[motor]** `ferramentas/compor.py`: 5 trilhas de ~64 s em tom menor (tensão, trap, documentário, pulso, suspense) com piano de feltro, 808, cordas sintéticas, chimbal com balanço e eco — só numpy, sem direito autoral. Ficam em `assets/trilhas/` (MP3 a -18 LUFS) com o catálogo; o Reel sorteia uma.
- Openverse/Freesound deixados de lado por decisão do Igor: busca semanal pausada (workflow só pelo botão). Recomendação anotada: Freesound direto (chave grátis) se um dia quiser música de acervo.

## 2026-11-22 — Narração do Sabia Não?, trilhas do Openverse e CTA fixo (v8.1)
- **[motor]** Narração portada do Sabia Não?: Gemini TTS (`gemini-3.1-flash-tts-preview`, voz Kore, instrução de tom) grava o vídeo inteiro num pedido só e o robô corta nos silêncios; Kokoro (modelo completo, `pf_dora`, 1,05) grava por **bloco** e entra sozinho se o Gemini falhar. O Telegram mostra 🎙️ voz e 🎵 trilha.
- **[motor]** Trilhas do Openverse (`robo/trilhas.js`, workflow semanal "Jararaca Trilhas"), só CC0/domínio público. **Bug achado (vale para o Sabia Não?)**: CC0 + `category=music` sempre volta vazio — a categoria só tem Jamendo (licenças NC). Corrigido aqui buscando sem categoria e exigindo cara de música no título/tags. O catálogo do Sabia Não? está vazio por isso.
- CTA fixo `cta_fixo: Compartilhe` (os da IA saíam estranhos): legenda, último slide do carrossel e fim do Reel (tela e fala).
- Teste local: reserva Kokoro funcionou (21,6 s, 8 cortes, ~40 s para montar).

## 2026-11-22 — Reel dinâmico em teste (v8.0, estilo "segura mais")
- **[motor]** `robo/reel2.js`: corte a cada frase da fala (a voz agora devolve onde cada frase começa), fundo em vídeo do Pixabay/Pexels (`robo/fundo.js`, mesmo filtro da foto), legenda com destaque amarelo, número contando, cartão final amarelo e barra de progresso no lugar do "1 / 4".
- **[motor]** Trilha composta na hora (`ferramentas/trilha.py`: batida, baixo e fundo de tensão; whoosh nos cortes, "tum" no número) — sem direito autoral. Abaixa sozinha quando a voz fala. Trilhas próprias em `robo/trilhas/` têm preferência.
- Opcional: `reel_estilo: dinamico` no config (padrão segue `simples` até aprovar). Teto de 5 Mbps (fundo granulado estourava 80 MB). Local: 25 s, 8 cortes, ~1,5 min para montar.

## 2026-11-22 — Análise do 1º Reel (J261121-2) e limpeza do GitHub
- Três defeitos: 1ª tela na fonte reserva (o `document.fonts.ready` resolvia antes de o @import baixar; agora pede Anton/Archivo pelo nome), foto de **panqueca** em pauta de orçamento ("stack of coins" casou com "stack"; já tinha saído no post J261120-2) e voz baixa (-22,7 LUFS).
- **[motor]** Foto: veto a comida e a foto precisa ter nas tags uma palavra do assunto da busca (não vale "stack", "dark", "table"). Áudio do Reel nivelado em -14 LUFS (`loudnorm`), o padrão de Reels/Shorts/TikTok.
- A J261121-2 voltou para "aprovada sem vídeo": a próxima rodada de cliques refaz com as correções.
- Repositório pequeno (28 MB, 24 MB de histórico): nada urgente a apagar. Sugestões: apagar o ramo `ccr-…` já juntado, decidir o `motor-piloto` (63 commits atrás), retenção de logs do Actions em 7–14 dias.

## 2026-11-22 — Ramo da revisão, CTA, Buffer e Reel juntado ao main; receita da indústria digital
- **[motor]** `docs/industria-digital.md`: receita para publicar em todas as redes num clique (Meta direto + Buffer como ponte), formatos, onde está o dinheiro (vídeo), checklist de canal novo, regras por rede e lições. Feito para o Sabia Não?, o Fafito e os próximos canais.
- Decisão: o dono nunca sobe arquivo no Buffer; o robô manda texto + URL do repo de mídia e o Buffer baixa sozinho.
- Pendente para valer: segredo `BUFFER_API_KEY` no GitHub e `buffer_redes` no `config.yml`; 1º Reel de verdade na Meta.

## 2026-11-22 — Reel publicado pelo robô (v7.1)
- Aprovou um Reel narrado → o robô de cliques gera o vídeo (Kokoro + FFmpeg, instalados só quando há Reel), manda a prévia no Telegram e oferece 📤 Publicar / 🕗 Agendar. O MP4 fica em `pautas/<id>-arte/reel.mp4` (~5 MB por 25 s).
- **[motor]** Publicação: Instagram como REELS (vídeo por URL, espera até 5 min o processamento), Página do Facebook por `/videos`, e Buffer com o vídeo (YouTube Shorts com título e sem `<>`, TikTok, Threads…).
- Falha de arte/vídeo: até 3 tentativas automáticas; depois, ✅ Aprovar de novo tenta outra vez (sem falha registrada, o clique duplo continua sem efeito).
- Teste local da J261121-2: 25 s, 4 telas, 39 s para gerar. A publicação foi simulada; a Meta ainda não recebeu um Reel de verdade.

## 2026-11-21 — Slide de CTA opcional e outras redes pelo Buffer (v7.0)
- Botão 🧹 no ✏️ Ajustar liga/desliga o slide final de CTA do carrossel, por pauta (o CTA segue na legenda; sem ele cabe 1 fato a mais). Padrão geral em `slide_cta` no config.
- **[motor]** Buffer (API GraphQL nova, grátis, chave pessoal em `BUFFER_API_KEY`): no mesmo clique de publicar, depois do Instagram, o post vai para as redes de `buffer_redes`. Instagram e Facebook nunca vão por ele (seguem pela Meta). Nunca derruba o Instagram.
- Texto por rede: legenda inteira se couber; se não (Threads 500, X 280, Bluesky 300), gancho + 1ª frase + link do post no Instagram. X/Bluesky/Mastodon levam só 4 imagens; YouTube fica fora (só vídeo); Pinterest pede o quadro.
- Esquema conferido por introspecção da API (sem chave); a chamada de verdade ainda não foi testada — o 1º teste é o workflow Jararaca Instagram → teste.

## 2026-11-20 — Revisão do código: erros e melhorias gratuitas
- Cliques: webhook fora do lugar não segura mais post agendado nem arte atrasada (o erro sai depois delas); `TELEGRAM_CHAT_ID` com espaço/Enter no fim ignorava todo clique (agora `trim`); "quando 19h" virava quarta-feira.
- **[motor]** Instagram: quando os dois hosts falhavam, o "token inválido" do host errado escondia o motivo real da Meta. Legenda acima de 2.200 caracteres ou 30 hashtags é recusada antes de subir a arte.
- Reel: ID da pauta ia colado no shell do workflow (agora por variável e validado); voz padrão "antonio" quebrava o Kokoro. Voz Gemini com a chave no cabeçalho, não na URL.
- RSS: entidades hexa (`&#x201C;`) e emoji decodificados. Workflows com `cache: npm` (menos minutos). Ficou de fora, só anotado: arte antiga não é apagada quando o carrossel encolhe.

## 2026-11-19 — Guia do fluxo Telegram → Instagram
- **[motor]** `docs/fluxo-telegram-instagram.md`: as peças, o caminho de um clique, publicar, agendar, rede de segurança, segredos (só nomes) e as lições caras. Feito para colar em outro chat ou replicar no Sabia Não?.
- Conferido em produção (#135): a confirmação dos cliques roda depois do push. A J261113-2 está agendada para 20/11 às 18h, primeiro teste real do despertador.

## 2026-11-19 — Correção dos 3 graves da revisão (v6.1)
- **[motor]** Checkout com `ref: main` (cliques, diário, reel): a rodada pega o main de quando começa, não do disparo. Número da pauta = maior existente + 1.
- **[motor]** Publicação à prova de repetição: antes de publicar, confere pela legenda os 25 posts recentes; achou, marca publicada sem publicar de novo. `publicando` é gravado antes da Meta — sem conseguir conferir, recusa. A fila de cliques só é confirmada num passo depois do push.
- Carrossel: slide `final` (CTA) nunca vira "Fato"; máximo de 7 fatos (10 páginas), cortando os do meio; acima de 10 o Instagram recusa em vez de cortar. Arte da J261113-2 refeita (7 páginas, rodada #130). A J261118-1 já estava publicada (11h, com o "Fato 5" repetido) e teve a arte apagada por engano — restaurada do histórico. Lição: conferir o status no main antes de mexer em pauta.
- Ficam para depois os médios da revisão abaixo (clique durante o diário, agendado que some, erro da Meta mascarado, token no erro do `gh` etc.).

## 2026-11-19 — Revisão geral do código (só leitura)
- **[motor]** Mais grave: `actions/checkout` sem `ref` usa o commit do momento do disparo. Rodada que esperou na fila do `concurrency` trabalha numa cópia velha e pode publicar de novo um post já publicado ou sobrescrever pauta (com `rebase -X theirs`). Vale para cliques e diário.
- **[motor]** Publicação não é à prova de repetição: resposta perdida da Meta, push que falha ou fila confirmada antes do push levam a post duplicado.
- Carrossel: CTA que não começa com "Manda pro amigo" vira "Fato" extra (visto na J261118-1, lâmina 6/8 "Salva pra mostrar depois"); acima de 10 páginas o Instagram corta em silêncio.
- Os 3 graves foram corrigidos na entrada acima; os médios e baixos ficaram por fazer.

## 2026-11-19 — Webhook no ar (v6.0 instalada)
- Conferido com cliques reais: "⏳ recebido" na hora, robô respondendo **13–17 s** depois do clique (não 1–2 min), horário livre agendando e cancelando na pauta e na agenda do Worker. O despertador ainda não tocou de verdade (só na simulação).
- Faltava o segredo `JARARACA_WORKER_URL` no GitHub: sem ele o robô tentava `getUpdates` e levava 409 do webhook. Os 4 cliques ficaram guardados na fila do Worker e foram processados depois — a fila funcionou como planejado, inclusive com o GitHub cancelando 2 disparos.
- Cron dos cliques espaçado para a cada 3 h (34 → 8 rodadas/dia, ~1.000 → ~240 min/mês): virou rede de segurança. Desligando o Worker, tem de voltar a 30 min.
- Webhook ficou um dia ligado no @fafitoofertasbot (token trocado na instalação). Corrigido; `cloudflare/gravar-token.cmd` grava o token a partir da área de transferência.

## 2026-11-18 — Instalação do Worker (incompleta)
- Worker no ar em `jararaca.igorsantana-adm.workers.dev` e segredos no GitHub. Mas o TELEGRAM_TOKEN colado no Worker era de **outro bot**: o webhook foi ligado nele, e o bot do Jararaca ficou sem webhook. Estado e próximos passos em `docs/continuar-webhook.md`.
- **[motor]** `/instalar` e `/desinstalar` agora mostram qual bot (getMe) antes de mexer. O Worker ignora espaço/Enter no fim dos segredos e recusa ROBO_SECRET vazia (ela entrou vazia na 1ª tentativa).
- Lição: segredo colado em prompt oculto falha calado. Senha aleatória vai por pipe direto para o `wrangler secret put`, sem passar pela tela.

## 2026-11-18 — Webhook na Cloudflare e agendamento em horário livre (v6.0)
- **[motor]** Worker em `cloudflare/`: o Telegram entrega o clique, o Worker responde "recebido" na hora, guarda numa fila (Durable Object) e chama o GitHub (`repository_dispatch`). O robô lê a fila do Worker e só confirma no fim, mesma regra da correção do offset.
- **[motor]** A fila não vai no payload do disparo de propósito: o GitHub guarda só UMA rodada pendente por grupo de concorrência e cancela as outras, então clique dentro do payload se perderia.
- Agenda: o Worker guarda os horários e tem um despertador (alarm) que chama o GitHub no minuto marcado. Botão ⌨️ Outro dia/horário aceita "19h30", "amanhã 8h", "sex 18h", "22/11 9h" (até 60 dias).
- Sem os segredos `JARARACA_WORKER_*`, o robô segue no jeito antigo: o código pode subir antes da instalação. Avisos que antes só piscavam no botão viram mensagem (o "recebido" já ocupou o lugar).

## 2026-11-18 — Legenda na mensagem de publicar
- A mensagem com 📤 Publicar agora / 🕗 Agendar agora traz a legenda inteira (`legendaFinal`), exatamente como vai para o Instagram. Antes só dizia que ela "ia junto".
- Agendamento continua com 3 horários fixos (12h, 19h, amanhã 8h) e cai na rodada de cliques seguinte, que hoje roda de hora em hora.

## 2026-11-18 — Aprovar sem efeito: o offset salvo apagava os cliques
- Desde 16/11 às 14h57 o Telegram numerava os cliques abaixo do offset salvo (246883922). Como `getUpdates` com offset **apaga** tudo abaixo dele, cada rodada apagava os cliques sem ler e saía verde. Os cliques de 16 a 18/11 se perderam.
- **[motor]** Agora a leitura é sempre **sem offset**, o que não apaga nada, e a confirmação (offset = último processado + 1) só vem no fim da rodada. O `telegram_offset.json` virou só registro.
- **[motor]** Leitura ou confirmação recusada derruba o job. Fila vazia registra o `getWebhookInfo` e falha se houver webhook ou cliques parados.
- A 1ª correção (ler com offset e, se vier vazio, tentar sem) não servia: a 1ª leitura já apagava a fila. Simular com a regra real do Telegram pegou o erro.
- Conferido no ar em 18/11 às 15h55: J261118-1 e J261118-2 aprovadas, com arte gerada, na rodada #103.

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

## 2026-12-04 — Métricas diárias das outras redes
- Pedido do Igor (aba Métricas da Central). Novo `robo/metricas-diarias.js` + workflow **Jararaca Métricas** (todo dia 22h21, ~1 min): grava em `dados/metricas.jsonl` os números do Facebook (Meta) e do TikTok/YouTube (Buffer) dos posts dos últimos 14 dias, e em `dados/seguidores.jsonl` os seguidores de Instagram, Facebook e YouTube.
- YouTube: chave grátis `YOUTUBE_API_KEY` (passo a passo no docs/youtube.md do giro60); sem ela, só pula. TikTok: o Buffer não dá seguidores e não há fonte grátis simples.
- O relatório do Instagram da segunda (metricas/) não mudou. `buffer.js` passou a exportar `gql`.

## 05/12/2026 — métricas completas, parte 2 (pedido da Central)
- Facebook: a coleta pedia reações + comentários + compartilhamentos juntos e a Meta recusava tudo (erro #10, falta `pages_read_user_content` para comentários): a linha ficava só com horas_no_ar. Agora cada campo vai à parte e o que faltar vem dos insights por tipo de ação (`post_activity_by_action_type`; reel: `post_video_social_actions` e `post_video_likes_by_reaction_type`), que só precisam de `read_insights`.
- YouTube: o Buffer recusava TODO Short desde 23/11 ("YouTube posts require a category"). `montarPost` agora manda `categoryId: '25'` (Notícias e política, igual ao vídeo longo). Com isso a coleta pelo Buffer passa a achar os vídeos.
- Achado sem conserto aqui: desde 02/12 o Facebook não publica ("o token é da Página 1431993116671383, diferente do FB_PAGE_ID"). O Igor precisa conferir qual é a página certa.

## 07/12/2026 — X (Twitter) ligado pelo Buffer
- Pedido do Igor: `buffer_redes` agora é `[tiktok, youtube, twitter]`. O X (@jararacacorp) recebe o mesmo post no clique do Instagram: carrossel vai com as 4 primeiras imagens e o texto cortado em 280 (gancho + 1ª frase + link do post no Instagram); Reel vai como vídeo.
- Precisa: o X @jararacacorp conectado no Buffer do Jararaca (plano grátis = 3 canais: TikTok, YouTube e X). Sem isso, o robô avisa "nenhum canal twitter conectado no Buffer" e segue nas outras redes.
- Shorts: nada a mudar. O Reel já vai como Short no YouTube pelo Buffer (com a categoria 25 desde 05/12); post só de imagem não vai ao YouTube, porque ele só aceita vídeo.
- A coleta das 22h21 (`metricas-diarias.js`) já lê qualquer rede do Buffer: o X entra sozinho em `dados/metricas.jsonl` como rede `twitter`.
- Trava no `buffer.js`: canal do Buffer com nome de outro perfil (fafito, sabia, giro, varzeiro, e você) nunca recebe post do Jararaca, para o caso de a mesma conta do Buffer ter canais de outro robô.

## 10/12/2026 — vigia de riscos: o robô anota as próprias cotas em `dados/cotas.json`
- A Central (só lê) passa a avisar antes de faltar post. Novo `robo/cotas.js`: conta Gemini texto e voz (pedidos), Tavily (créditos/mês) e Pixabay; anota `esgotada_em` quando o Google diz "PerDay" ou a Tavily responde 432. Formato: `central/docs/formatos.md` → "Vigia de riscos".
- Diferente dos outros robôs: o vídeo é montado no `jararaca-midia`, que só devolve `pautas/`. Por isso a `producao` (última pronta, falhas seguidas) é lida no histórico das pautas ("arte/vídeo gerado" × "arte falhou"), e o gasto de voz/fotos feito lá NÃO entra na conta (só o daqui: diário, cliques, especiais, encomenda).
- Workflows diário, cliques, especiais e encomenda ganharam o passo "Salvar cotas", depois do salvamento normal e com `continue-on-error`: se falhar, as pautas já estão salvas. O uso da rodada passa por `.cotas-rodada.json` (fora do git). "conta" é apelido (serviço + 6 letras embaralhadas da chave), nunca a chave.

## 10/12/2026 — v13.2: dois especiais novos e prioridades na rodada diária
- Novos especiais com pesquisa + checagem completas (`diario.produzir`, busca sem limite de data via `dias_busca: 0`): segunda 20h07 → *Na conta de quem?* (rodízio de 12 produtos, 10 semanas sem repetir; publica terça 19h); sexta 20h07 → *Aconteceu nesse dia* (IA sugere fatos da data, checagem confirma) ou *Mito × Fato* se nenhum passar (sábado 19h).
- Decisão do dono: 2 dias fixos; notícia das 19h continua em domingo e quinta. Cron de especiais virou `0,1,2,4,5,6`, timeout 40 min, ganhou `TAVILY_API_KEY`.
- Triagem diária: +1/+2 para achado do Diário Oficial/Transparência, Prometeu × Fez e datas do calendário fixo (`CALENDARIO` em diario.js: IR, mínimo, LDO, Orçamento, Dia da Liberdade de Impostos).
- Não testado com IA/busca de verdade (só simulado): o 1º *Na conta de quem?* sai na segunda 14/12; vale olhar se a checagem acha o estudo do IBPT. **[motor]** busca sem janela de data e instrução de especial em `escrever`.

## 10/12/2026 — v13.3 (Etapa 3): 3 capas e slides internos variados no carrossel
- Capa: `foto` (padrão), `numero` (valor gigante + o que é) ou `documento` (papel redesenhado com o trecho grifado; só aceita com ato oficial na checagem e avisa no rodapé "Documento redesenhado"). Capa sem foto não gasta busca de foto.
- Slides do meio com `tipo`: fato, numero ("O número"), promessa ("Prometeram × Fizeram"), linha ("Como chegou aqui"), pra_voce ("Na prática, pra você"). Faltou campo → volta para fato; o último é sempre a punchline com a faixa de CTA. Máx. 2 especiais por carrossel (no prompt).
- Campos novos passam pelas travas (números checados, palavras proibidas), pelo revisor e aparecem no Telegram. Render conferido em Chromium (bug: classe `.marca` do base.css escondia o grifo → virou `.grifo`).
- Pendente: fundo animado de números/gráfico no Reel.

## 10/12/2026 — v13.3: fundo animado de números e gráfico no Reel (fim da Etapa 3)
- `reel_fundo: auto` (config): Reel com número na tela troca o vídeo do Pixabay por animação — grade que corre, os números da tela flutuando contornados e, com 2 a 4 valores da mesma unidade (R$ com R$, % com %), barras que crescem quando o bloco de cada valor entra. Sem número: vídeo como antes. `grafico` = sempre; `video` = desliga.
- Decisão: só números que já estão nas telas (já passaram pelas travas); nada de conta nova ("2,6× mais") para não precisar de trava nova. Com fundo animado o robô não busca vídeo (economiza Pixabay e o revisor de fundos).
- Prévia em Chromium com GSAP local (jsdelivr bloqueado na sessão). Bug achado no teste: "MIL" casava com "mi(lhões)" — ordem da escala corrigida. Não renderizado no HyperFrames de verdade ainda.

## 11/12/2026 — análise dos posts de 10 e 11/12
- O cron do GitHub está atrasando muito: a rodada das 6h08 (9h08 UTC) rodou às 18h17, 19h44, 20h59 e 23h31 de Brasília (07 a 10/12); o especial de terça (08/12) rodou na quarta 4h37 e o de quinta (10/12) não rodou. As notícias chegam à noite e só vão ao ar no dia seguinte (J261208-1 saiu 2 dias depois). Publicação agendada (Worker da Cloudflare) é pontual.
- Hoje até 7h40 nenhuma rodada; o único post do dia é a encomenda J261211-51 (12h), feita 3 min antes do merge da v13 → ainda no layout antigo (slide Compartilhe, princípio genérico, "Fato 4/5" em slide de opinião).
- 10/12: as 2 pautas da rodada (J261210-1/2) foram descartadas; a big tech voltou como encomenda. Métricas de 07 a 09/12: Reels com alcance 4–6 e 50–75% pulando nos 3 primeiros segundos; carrosséis com alcance 10–16; zero compartilhamentos.
- Proposta: o Worker da Cloudflare (cron trigger, plano grátis) dispara diário e especiais na hora certa; o cron do GitHub fica só de reserva com trava para não rodar duas vezes.

## 11/12/2026 — v13.4: Worker da Cloudflare dispara as rodadas na hora
- `cloudflare/wrangler.toml` ganhou Cron Triggers (9h08, 17h07 e 23h07 UTC) e o `worker.js` um `scheduled` que chama `repository_dispatch` "diario" (com a rodada manha/tarde) e "especial". Diário e Especiais aceitam esses eventos.
- O cron do GitHub virou reserva: chegando > 3 h atrasado não roda (só depois que o Worker disparou alguma rodada nas últimas 48 h, `memoria._worker`; antes do deploy, roda mesmo atrasado); rodada automática não repete (`memoria._rodadas`); manual roda sempre. O especial usa o dia do horário marcado (o de terça rodando na quarta preparava o tipo errado).
- Depende do dono rodar `npx wrangler deploy` em `cloudflare/` depois do merge (passo no LEIAME). Worker testado só com fetch simulado.
- Deploy do Worker (11/12): a Cloudflare recusou `7 23 * * 0,1,2,4,5,6` ("invalid cron string" — lá domingo não é 0). Virou `7 23 * * *` (todo dia; quarta sem especial, o robô para). Os dois primeiros horários foram aceitos.

## 11/12/2026 — análise de 2 Reels de referência (Legisverso e O Sócio)
- Rede do ambiente "Jararaca" passou a acesso livre (pedido do dono) para baixar Reels do Instagram com yt-dlp; quadros analisados com ffmpeg (as skills sugeridas não foram necessárias).
- Legisverso (61 s, 6,7 mil curtidas): animação 3D estilo blocos, legenda palavra a palavra no centro, título de cena no topo, ~17 cortes (1 a cada 3,5 s), números viram objeto (anos em blocos vermelho/azul, barras −10%/−30%). Gancho: pergunta "Lula sem salário?" já no 1º quadro.
- O Sócio (168 s, 36 mil curtidas): apresentador na metade de baixo + colagem em papel (recortes, grifo amarelo-limão, print de manchete grifado, linha do tempo). Gancho: frase-choque com foto do presidente nos 2 primeiros segundos; CTA "comenta LAMBARI" e "manda pra quem vende pela internet".
- Aproveitável sem quebrar travas: título de cena + legenda palavra a palavra, número virando objeto, print de manchete grifado (já temos a capa `documento`), CTA de comentário com palavra-chave. Foto de político (O Sócio) e caricatura de político (Legisverso) esbarram na regra "sem foto de político": decisão do dono.

## 11/12/2026 — protótipo de Reel 3D com bonecos de blocos
- `experimentos/prototipo-3d/` (cena.js + gerar.js): Three.js dentro do HyperFrames 0.9.104, cena de 9,4 s (Congresso genérico, boneco "deputado", 12 blocos de ano caindo e ficando vermelhos, 2022 azul), título de cena + legenda palavra por palavra. Tudo é função do tempo, o HyperFrames controla o relógio pelo GSAP.
- Render: ~45 s para 9,4 s em 4 núcleos com GPU por software (um Reel de 40 s daria uns 3 min). Three.js e GSAP vão locais (bundle do Three em IIFE com esbuild).
- Bug achado: no render do HyperFrames o canvas WebGL saía com retângulos vazados; resolvido copiando cada quadro para um canvas 2D.
- Só protótipo: fala e números de exemplo, sem voz e sem checagem; nada ligado ao robô.

## 11/12/2026 — protótipo de Reel em colagem de papel
- `experimentos/prototipo-colagem/gerar.js`: HTML + GSAP no HyperFrames, 10,4 s, mesmo tema do 3D. Papel com textura por filtro SVG (sem imagem), recortes com borda rasgada (polígono com semente fixa), fita adesiva, grifo amarelo-limão, manchete redesenhada (veículo fictício, rodapé "Manchete redesenhada"), número gigante, anos riscados com 2022 circulado, CTA "comenta CONTA" + "manda pra quem paga imposto".
- Render: ~38 s para 10,4 s (mais leve que o 3D, ~45 s para 9,4 s).
- Bugs do 1º render: `fromTo` do clarão sem `immediateRender: false` deixava a cena 1 lavada; risco com `scaleX(0) rotate()` no CSS não animava no GSAP (passou para `gsap.set`).
- Só protótipo; nada ligado ao robô.

## 11/12/2026 — v14.0 (etapa 1): kit do Reel 3D e decisão de estilo por pauta
- Decisão do dono: o estilo do Reel (atual, colagem, 3D) será escolhido pela pauta; colagem fica para depois do 3D.
- **[motor]** `robo/templates/reel3d-kit.js`: 4 cenários (congresso, plenário, rua, escritório), 8 bonecos por cargo (genéricos, nunca gente real), 7 ações, 6 objetos (blocos, barras, pilha de dinheiro, número, documento com carimbo, repasse de saco). `robo/reel3d.js`: `conferirCena` (fora do kit → padrão; número fora dos fatos checados → objeto sai) + `montarHtml`; teste novo em teste.js.
- Prévia com a pauta real J261210-2 (cenas escritas à mão, sem voz): 32,6 s renderizados em ~3 min 45 s (1 worker, GPU por software). Cena longa ganhou passeio de câmera.
- Pendente: IA escrever `cena3d` por bloco (prompt), voz + faster-whisper, Three.js no package.json/bundle, ligar ao `reel.js` e regra de escolha do estilo por pauta.

## 11/12/2026 — v14.0: Reel 3D ligado ao robô (escolha pela pauta)
- **[motor]** A IA preenche `estilo_visual` (padrao/3d) e, no 3D, `cena3d` por bloco (vocabulário fechado no schema e no prompt). Os textos das cenas passam pelas travas do texto (número fora dos fatos, palavra proibida); o parecer do Telegram mostra as cenas (🧊 REEL 3D).
- `reel.js`: Reel narrado vira 3D quando `reel_3d: auto` (novo no config) + a IA pediu 3D + 2/3 dos blocos têm cena; `sempre`/`nunca` forçam. Se o 3D falhar, sai o Reel HyperFrames de sempre.
- `reel3d.gerarReel3d`: mesma voz, faster-whisper, trilha e render do reel3 (exportados de lá); Three.js virou dependência (`three@0.170.0`, o build CJS é embrulhado como `window.THREE`); prévia: `node robo/reel3d.js <id>`.
- Testado de ponta a ponta aqui com Kokoro (sem chave do Gemini): 25 s em 3 min. Achado no teste: `three/build/three.cjs` não é exportado pelo pacote → `require.resolve('three')`. Não testado: a IA escrevendo `cena3d` de verdade (precisa do Gemini).

## 11/12/2026 — protótipo do formato bonecos de palito (ideia do stickman-video)
- Decisão do dono: palito vira mais um formato. `experimentos/prototipo-palito/gerar.js`: esqueleto em SVG com poses por quadros-chave cumulativos (x, y, lean, braços/pernas em graus, cara neutra/susto/feliz/bravo), corte seco a cada frase, impacto com estrela e tremor de câmera, rastro no objeto voando, etiqueta de cargo na cabeça. Feito no nosso HyperFrames (não no Remotion do original).
- Render: ~23 s para 11 s (o mais leve: 3D ~7 s por segundo de vídeo, colagem ~3,6, palito ~2,1).
- Pergunta do dono: bonecos parecidos com políticos, sem dizer quem são. Respondido com riscos (é caricatura do mesmo jeito; insinuar sem nomear é pior) e opções; decisão pendente.
- Teste da rodada normal com 3D: proposto rodar aqui antes do merge (chaves Gemini/Tavily pelo formulário seguro); aguardando o dono.

## 2026-12-11 — v14.1: caricaturas com nome e regras fixas **[motor]** + palito com duas pernas
- Reel 3D: pessoa real só se estiver nos fatos checados; sempre com etiqueta de nome; gesto forçado a "parado/apontar/segurar"; sem fala, sem emoção, sem repasse de dinheiro envolvendo a pessoa.
- Aparência (pele, cabelo, barba, terno, gravata sem cor de partido) só com `aprovado: true` em `config.yml → caricaturas`; sem aprovação o boneco sai em tom neutro (manequim) com o nome.
- Chaves `reel_caricaturas` e `caricaturas_pausadas`; pausa automática 16/08–31/10 em anos pares. Lula, Bolsonaro e Moraes cadastrados como rascunho (aprovado: false).
- Palito: perna direita sobrepunha a esquerda (sinal do ângulo); zoom 1,5→1,25 para não cortar as bordas.

## 2026-12-12 — v14.1: cadastro das caricaturas e galeria **[motor]**
- Lula aprovado pelo dono; outros 26 nomes frequentes cadastrados como rascunho (aprovado: false), incluindo Alckmin, Haddad, Motta, Alcolumbre, ministros do STF e governadores.
- Nova galeria (`experimentos/galeria-caricaturas/gerar.js`) mostra todos, 3 por quadro, para conferir antes de aprovar.
- Placas de nome limitadas a 1,6 de largura: com 3 pessoas lado a lado elas se sobrepunham.
- Mulheres ficam de fora por enquanto, porque o boneco do kit só tem cabelo curto. Os traços do kit são poucos, então quem identifica a pessoa é a etiqueta.

## 2026-12-12 — cadastro: Ratinho Jr e Zanin **[motor]**
- Mais 2 nomes em rascunho (29 no total, só Lula aprovado). Galeria refeita com todos. A rodada 3D real continua parada: o app do celular não salva as chaves (o formulário só mostra "Negar").

## 2026-12-12 — todas as caricaturas aprovadas **[motor]**
- O dono aprovou as 29 caricaturas da galeria (`aprovado: true`). Continuam valendo as regras fixas e a pausa eleitoral. A rodada 3D real segue sem as chaves do Gemini e do Tavily: rede liberada não basta.
## 14/12/2026 — arte "número": não repete o valor que já está no título
- Na imagem única variante NÚMERO, se a manchete já traz o valor (ex.: "Água mineral com 10,5% de imposto"), o número gigante sai e a manchete desce para o meio, grande, com o valor em amarelo (`valorNoTexto` em `robo/arte.js`; `templates/numero.html` virou blocos `html_topo`/`html_miolo`).
- Manchete sem o valor: igual a antes (título em cima + número gigante). "10,5%" dentro de "110,5%" não conta como repetido.
- Testes novos em `teste-arte.js`; `npm test` passa. Carrossel (capa número) não mudou.

## 2026-12-15 — botão de teste do Reel com a opção "3d" **[motor]**
- `reel.yml`: estilo agora aceita `3d` (força o `gerarReel3d`, que já voltava para o HyperFrames se falhasse). Serve para testar o 3D numa pauta sem esperar a IA escolher.
- Primeiro teste: pauta nova por encomenda (as anteriores ao merge não têm `cena3d`) e Reel com estilo 3d disparado desta branch.
- Bug achado no teste: a IA escrevia `cena3d` em todos os blocos mas não preenchia `estilo_visual` (campo opcional), e o `auto` nunca escolhia o 3D. Agora o campo é obrigatório no Reel; teste novo.

## 2026-12-16 — v15.0: tom mais ácido e temas variados
- Diagnóstico das 12 últimas pautas: quase todas sobre imposto/Orçamento, legenda com cara de matéria ("segundo…" em toda frase) e o mesmo fim ("a conta sobra pra você", "Você ainda confia…?").
- Prompts: tom "ácido e engraçado", doutrina só nos bastidores, lista de armas de humor, teste da punchline genérica, pergunta final divertida. Triagem dá pontos a absurdo concreto e tira 2 pontos de tema repetido e de pauta burocrática; calendário vale só +1.
- Trava nova: `frases_batidas` (config.yml) e legenda com mais de 2 "segundo…" viram alerta, e o robô reescreve sozinho. Duas fontes novas: proibições/burocracia e mordomias.
- Regras de fato e de linguagem (sem imputar crime) não mudaram. Testes novos em `teste.js`; `npm test` passa.

## 2026-12-16 — v15.0: teste antes do merge e pergunta no fim da legenda
- A encomenda sempre usava o código do main (`ref: main`): os 4 primeiros testes rodaram o tom antigo. Agora, disparada de outra branch, ela usa `robo/`, `config.yml` e `manual.txt` dessa branch e devolve o código do main antes de salvar (só a pauta vai para o main).
- Teste real (juízes acima do teto, J261216-51 antigo × J261216-52 novo): gancho "96,7% acima do teto. O teto é decorativo.", sem "máquina estatal"/"você ainda confia"; mas a legenda saiu sem pergunta → trava nova (legenda tem de terminar com "?", menos nos especiais).
- 3 pautas de notícias do mesmo dia foram barradas na checagem: a Tavily ainda não tinha matérias. Não é do tom novo.

## 2026-12-16 — v15.0: mais 2 testes (imagem e Reel) e ajustes no prompt
- Água mineral (imagem, J261216-53) e Desenrola 3.0 (Reel, J261216-54) refeitos com o tom novo: perguntas finais boas ("Chuta: quanto tempo até o copo d'água virar item de luxo?"), punchline "O boleto chega para quem paga em dia.".
- Problemas: a IA copiou literalmente exemplos do prompt ("Até a água mineral entrou no ajuste") → exemplos de casos reais saíram do prompt; e chamou dívida de cidadão de "calote alheio" → regra nova: nunca debochar do cidadão comum, só de quem decide.
- Slides do meio sem sermão (regra no prompt).

## 2026-12-17 — v15.0: último teste antes do merge
- Desenrola 3.0 em carrossel (J261217-51): sem deboche do endividado e sem slide de sermão (as duas correções funcionaram). Ficou mais informativo e menos ácido: notícia "boa" para o cidadão rende menos piada.
- CTA "Manda pra quem paga imposto…" saiu em 3 de 4 testes → "quem paga imposto" entrou em `frases_batidas`.

## 2026-12-17 — v15.1: botão 👁 Ver prévia **[motor]**
- Toda pauta nova ganha 👁 Ver prévia: monta arte/vídeo sem aprovar nem agendar e manda com os botões de aprovar. O ✅ Aprovar reaproveita a prévia; ajuste de texto/foto/CTA a apaga e, em pauta pendente, não remonta sozinho. Descartar apaga os arquivos.
- Render remoto aceita pauta pendente com `previa_pedida`; espera e relê o main (até 4×) se o clique ainda não foi salvo; antes de devolver, junta o vídeo à versão mais nova da pauta, para não desfazer uma aprovação ou ajuste feito durante a montagem.
- Prévia que falha não conta nas 3 tentativas da arte final. Custo estimado: 3 a 4 vídeos a mais por semana no repositório público (minutos ilimitados) e um pouco mais da cota de voz do Gemini (o Kokoro cobre).
- Só dá para testar depois do merge: os cliques e o render remoto rodam o código do main.

## 2026-12-18 — clique de aprovar não chegou: Worker fora do ar pelo endereço **[motor]**
- Desde 12h53 de 17/12 nenhum clique virou `repository_dispatch`; as rodadas de segurança (19h17 e uma manual às 21h15) quebraram com `Worker /fila falhou: fetch failed`.
- O endereço `jararaca.igorsantana-adm.workers.dev` não responde de fora (nem do GitHub nem daqui: sem conexão), mas o cron do Worker segue vivo (disparou o especial às 20h07). Sinal de que o endereço workers.dev foi desligado ou mudou de nome na Cloudflare.
- Conserto é do dono no painel da Cloudflare; se o endereço mudar, atualizar o segredo `JARARACA_WORKER_URL` e reabrir `/instalar?chave=…`. Cliques parados voltam quando o Worker responder (o Telegram reenvia por até 24 h).

## 2026-12-18 — Worker no endereço novo (jararaca.fafito.workers.dev) **[motor]**
- Causa confirmada: o nome da conta da Cloudflare mudou (mesmo caso dos outros 4 robôs em 17/12); o Worker agora responde em `jararaca.fafito.workers.dev`.
- O endereço passou para `cloudflare/endereco.txt` (vale mais que o segredo `JARARACA_WORKER_URL`, que ficou com o antigo); `gravar-token.ps1` também lê de lá. Teste novo em `teste-cliques.js`.
- Botão novo *Religar o Telegram (Cloudflare)* (`recepcao.yml`): chama o `/instalar` com o `JARARACA_WORKER_SECRET`, sem apagar cliques pendentes. Passo a passo em `cloudflare/LEIAME.md`.

## 2026-12-18 — Reel 3D saiu com "R$ 0" (J261217-3) **[motor]**
- A IA pôs `pilha` com "R$ 0" no 1º bloco (sem valor nos fatos) e a trava do 3D só barrava número fora dos fatos: zero passava.
- `conferirCena`: placa de `pilha`/`numero` sem número maior que zero sai (com aviso); prompt diz para não inventar "R$ 0". Teste novo em `teste.js`.
- J261217-3: objeto tirado e `arte` apagada para o vídeo ser refeito antes do horário (18/12 19h); continua aprovada e agendada.

## 2026-12-18 — carrossel de Cuba (J261218-51): 40% três vezes e CTA difícil
- Capa número 40% e, na página seguinte, "O número" 40% de novo (com texto sobre a foice, que não falava do 40%). Agora o slide "O número" com o mesmo valor da capa vira slide de fato (`montarArtes`); teste novo em `teste-arte.js`.
- CTA "Manda pra quem gosta de plano quinquenal" era jargão. Prompt pede linguagem popular, sem termo técnico, histórico ou ideológico.
- J261218-51: CTA trocado para "Manda pra quem acha Cuba um exemplo" e arte apagada para ser refeita antes das 12h; continua aprovada e agendada.

## 2026-12-18 — Cuba em Reel com vídeo no fundo (J261218-52)
- Pedido do Igor: o caso de Cuba em Reel, sem fundo preto. A encomenda pelo link foi barrada na checagem (busca fraca na 2ª vez); saiu por "roteiro reel:" com os fatos já checados no J261218-51.
- Novo campo da pauta `reel_fundo: video`: vale mais que o config (vídeo/foto do Pixabay no fundo, sem gráfico) e desliga o Reel 3D para essa pauta.
- J261218-51 (carrossel) saiu da agenda das 12h; continua aprovado. Legenda do Reel corrigida: o 95% é das entregas de leite.

## 2026-12-20 — Especial do YouTube voltou a gerar (HTTP 400 do Gemini) **[motor]**
- O "Jararaca no YouTube" falhou com "schema produces a constraint that has too many states": `minItems: 14` no roteiro, com a `cena3d` (cheia de enums) em cada bloco, estourava o limite do Gemini.
- O esquema do `youtube_longo` ficou leve: sem `cena3d` e sem `slides` (o 3D só vale para `reel_narrado`), mínimo de 3 blocos como no Reel. O tamanho (750+ palavras, 6 blocos por tema) segue cobrado no pedido.
- Teste novo em `robo/teste.js` trava o esquema leve e confere que o Reel continua com `cena3d`.

## 2026-12-20 — Reel 3D com mais variedade (v14.2) **[motor]**
- Pedido do Igor: os vídeos 3D estavam enjoativos. 7 lugares novos (tribunal, hospital, escola, mercado, posto, fábrica, casa: 11 no total) e 4 gestos novos (pensar, desanimar, acenar, correr).
- O código sorteia por pauta, sem a IA: clima (dia, tarde, nublado, noite, só nas cenas ao ar livre), câmera por cena (8 movimentos) e entrada dos bonecos (andar, cair, virar), sem repetir em cenas seguidas. Pessoa real não "cai do céu".
- Cenário e gesto saíram da lista fechada do esquema do Gemini (cada opção pesa; ver o 400 do YouTube hoje). Agora são texto livre: `conferirCena` devolve à lista com sinônimos (STF → tribunal). O pedido manda a história andar por lugares, e o Telegram avisa "vídeo repetitivo" se tudo cair num lugar só.
- Não testado contra o Gemini ao vivo (sem chave nesta sessão). Os quadros renderizados no Chromium ficaram bons.

## 2026-12-20 — Especial do YouTube gerado; upload do vídeo caiu num 403 passageiro **[motor]**
- PR #16 com merge na main e especial do YouTube rodado à mão: J261220-2 (28 blocos, 622 palavras, ~4 min, abaixo das 750 pedidas). Igor aprovou.
- O upload do vídeo para o jararaca-midia deu 403 "The rule did not run because of a timeout": falha passageira do GitHub, mas o robô culpou o JARARACA_PAT.
- `hospedar.js`: 403 desse tipo e 5xx agora tentam de novo (4 vezes, espera crescente, PUT com 3 min de prazo). A dica do token só aparece num 403 de verdade. Teste novo.

## 2026-12-20 — Vídeo longo sobe por git push no jararaca-midia **[motor]**
- PR #17 com merge feito. Investigando J261220-2 (2 falhas): o jararaca-midia não tem nenhum ruleset. O vídeo longo sobe de DENTRO do render remoto, pela API de arquivos com o ROBO_PAT (não o JARARACA_PAT). Funcionou em 07/12 (31 MB); hoje deu 403 duas vezes (27 MB).
- Agora, com `MIDIA_DIR` (cópia leve do jararaca-midia no workflow Render), `hospedar.subir` copia o arquivo e faz git push com o token do próprio workflow. Sem PAT e sem a API. A API fica de reserva fora do render.
- Mudança nos dois repositórios: `robo/hospedar.js` aqui e `.github/workflows/render.yml` lá (contents: write + checkout esparso). Teste novo com repositório git local.

## 2026-12-22 — Estoque de reserva (pedido do Igor)
- `robo/reserva.js`: se às 20h30 nada saiu nem está agendado, publica a reserva mais antiga, que já tem o ✅ do Igor. Sem ✅, não sai nunca.
- Às quartas (dia sem especial) chega 1 para aprovar, se há menos de 3: "Na conta de quem?" ou, se barrar, "Mito × Fato". Validade de 45 dias.
- Aprovar uma reserva guarda sem marcar horário. Para fazer à mão: Actions → especiais → tipo "reserva". Desligar: `reserva.ativo: false`.

## 2026-12-24 — Limpeza de pautas pendentes (pedido do Igor)
- Descartadas 7 pendentes: J261211-2, J261214-1, J261216-52, J261216-54, J261217-1, J261218-2 e J261220-4. Só mudou o status; nenhuma tinha arte nem horário. Depois, também as 3 aprovadas sem horário: J261213-1, J261218-51 e J261220-2.
- J261223-1 (reserva) segue pendente: o roteiro chama de MITO o que o FATO confirma (Ipea, Gini −15,9%). O Igor pediu a correção: roteiro reescrito (v2, só com os fatos já checados), travas ok, aprovada.
- Editor-chefe: tarefa agendada no Claude, todo dia às 15h12 (a rodada das 14h07 já terminou às 14h27), lê as pautas e só recomenda (não aprova, não descarta, não publica).

## 2026-12-24 — Vídeo longo por encomenda e vídeo longo → Reels (pedido do Igor)
- `/pauta vídeo longo: assunto` faz um vídeo de um assunto só. `/pauta reels do <id>` ou o botão ✂️ tiram um Reel por capítulo (`robo/cortes.js`).
- Reel novo em vez de corte: o longo é horizontal e o capítulo não se sustenta sozinho. Usa só os fatos já checados da pauta de origem.
- Ficam de fora os assuntos que já saíram em Reel ou foram descartados. Aprovado, vai para a reserva, para não tomar a vaga da notícia do dia.
- `diario.produzir` foi dividido: `redigir` é a metade do texto, sem mudar o caminho das pautas do dia.

## 2026-12-24 — Retrospectiva em vídeo longo pelo /pauta **[motor]**
- `/pauta retrospectiva 2026` era tratada como notícia: a IA inventou a manchete "Retrospectiva é anunciada" e a checagem barrou (certo). Agora vira o especial `retrospectiva` (youtube_longo), sem pesquisa nova.
- Usa até 8 casos publicados no ano com fato confirmado, revezando os meses e sem repetir assunto; também em Actions → especiais → retrospectiva. Link, carrossel ou imagem no pedido = pauta comum.
- Limite: o acervo começa em novembro/2026; o roteiro é instruído a dizer isso e a não contar desfecho que não foi checado.
- Testado de ponta a ponta com a IA simulada. Não testado com o Gemini real (a chave desta sessão deu 401).

## 2026-12-25 — Retrospectiva cobre o ano todo, um caso por mês (pedido do Igor) **[motor]**
- Troca a versão de ontem, que só usava o acervo (nov. e dez.). Mês com pauta publicada usa a melhor; nos outros, `robo/retrospectiva.js` busca manchetes daquele mês e a IA só escolhe entre elas.
- Cada caso pesquisado passa pela checagem normal (2 veículos ou fonte oficial), com até 3 tentativas por mês. Só fato CONFIRMADO vai ao roteiro. Mês sem caso é avisado no Telegram; com menos de 8 meses, não prepara.
- `pesquisar` aceita período `{ de, ate }`. Casos pesquisados ficam em `casos` na própria pauta (o ✂️ Reels lê de lá). Gasto estimado: 40 a 150 créditos da Tavily por pedido.
- Testado com IA, busca e Telegram simulados; falta a rodada real (qualidade das manchetes antigas e tamanho do texto).

## 2026-12-25 — Piloto de vídeo com IA no Fafito **[motor]**
- Pedido do Igor: vídeo de piada com cenas de IA. O piloto fica no repositório `fafito-ofertas` (`src/piada.py`) e não publica; nada mudou no código do Jararaca.
- Vale para todos os robôs: nenhum gerador de vídeo ou imagem da API do Gemini é grátis (tabela oficial de 25/12). O Veo foi desligado em 22/10/2026; o substituto, Gemini Omni 1.2 Flash, custa cerca de US$ 0,07 por segundo em 720p.
- Decisão do Igor: custo 0. O robô escreve o roteiro e monta; as cenas são feitas à mão num app grátis (Google Vids ou Flow) e entram pelo link do Google Drive.

## 25/12/2026 — [motor] filtro de assunto sério ampliado nos estilos
- Pedido do Igor: o filtro só pegava morte e tragédia; "homem é baleado" ou "casos de câncer" podiam sair com bonecos coloridos.
- `estilos.assuntoSerio` agora pega também violência, crime, doença, preconceito, desaparecimento, demissão em massa e fome. Nesses, só os estilos sóbrios da lista do canal.
- Ficam de fora de propósito: "tiro de meta", "presa" (bicho), técnico demitido. Mesmo `robo/estilos.js` nos cinco canais. Teste novo.

## 26/12/2026 — Rodízio de capas e o "R$ 24" que era R$ 24 bilhões
- Pedido do Igor: as capas saíam todas iguais. `robo/capas.js` reveza cupom fiscal (só com valor em R$), objeto gigante (só com figura certa, nunca em assunto sério) e a atual. Fica gravado em `modelo_capa`; liga e desliga em `config.yml → capas_rodizio`.
- Achado: `extrairValor` cortava as abreviações, e "R$ 24 BI" saiu "R$ 24" na capa da J261224-52 (agendada para 26/12 às 19h). Corrigido, com teste, e a capa dela foi refeita no mesmo modelo.
- Comparar os três pelo `modelo_capa` depois de umas 4 semanas: com 10 a 27 de alcance por post, antes disso é sorte.

## 2026-12-28 — Fonte única confiável aprova **[motor]**
- Pedido do Igor: "se tiver uma fonte única e ela for confiável, pode aprovar". Antes, fato com 1 veículo só virava FONTE ÚNICA (alerta "só pode aparecer atribuído") e, no fato central, derrubava a pauta.
- Agora vale como confirmado se o veículo for de confiança: Agência Brasil, g1, O Globo, Valor, Folha, Estadão, CNN Brasil, BBC, Reuters, AP e AFP (`diario.js → FONTES_UNICAS_CONFIAVEIS`; mais em `config.yml → fontes_unicas_confiaveis`). Os outros continuam precisando de um 2º veículo; o veto da IA vale. +1 teste. Mesma regra no Giro 60, VARzeiro, E Você? e Sabia Não.

## 2026-12-28 — Short do YouTube pela API primeiro, Buffer de reserva **[motor]**
- Pedido do Igor: os canais postam 2 vezes por dia e o Buffer grátis só deixa 1 post por dia no YouTube. Agora o Reel sobe no YouTube pela API oficial (os mesmos 3 segredos YOUTUBE_* do vídeo longo); se a API falhar, vai pelo Buffer como antes (`buffer.js → publicarNasRedes`, `config.yml → youtube_direto`).
- Se as duas falharem, o aviso no Telegram mostra os dois erros. As métricas do Buffer pulam o post que foi pela API (`via: 'api'`). +1 teste. Igual ao que já vale no Giro 60, VARzeiro, E Você? e Sabia Não.

## 2026-12-29 — Redator final: a última leitura do texto antes da voz **[motor]**
- Pedido do Igor: um passo de redator/editor final em todos os canais, para prevenir erro. O editor apontava o defeito, mas quem consertava era a reescrita do roteiro inteiro; se o defeito voltava, saía com "ficou assim". Foi ao ar, no E Você?, "Agora e com voce", sem nenhum acento.
- `robo/redator.js` (igual nos 5 canais): 1) limpeza pelo código (acento que falta, palavra dobrada, pontuação), que roda também no texto que você manda reescrever; 2) 1 pedido à IA por pauta, que devolve só o trecho errado e o certo. O código recusa correção que mexa em número, nome, negação ou "segundo/investigado", e desfaz a que cria alerta.
- O que contradiz os fatos vira alerta na mensagem do Telegram, antes do botão Aprovar.
- Fica gravado na parte REVISOR da mensagem o que ele mudou, recusou e barrou. IA fora do ar: vale a limpeza do código. Desliga em `config.yml → redator_final`. Testes em `robo/teste-redator.js`.

## 29/12/2026 — [motor] corte entre as falas na pausa de verdade
- O Igor viu no E Você? (E261229-1): legenda fora da voz. O corte entre os trechos caía na pausinha de uma vírgula, e a 1ª palavra de um trecho ia parar no anterior. `voz.escolherCortes`: a pausa comprida vale mais que a mais perto, sem saltar para uma longe.
- A hora de cada palavra aqui já vinha do faster-whisper (`ferramentas/palavras.py`): não mudou. +1 teste.

## 30/12/2026 — J261229-1 (BRB) saiu da agenda; trava "prejuízo privado" **[motor]**
- Pedido do Igor: a pauta das 19h de hoje dizia "O prejuízo é privado", mas o BRB é banco público (GDF). Saiu da agenda, voltou para pendente (v2) e o vídeo antigo foi apagado. Não chegou a ir ao ar.
- Texto: "BANCO PÚBLICO" no lugar de "PREJUÍZO PRIVADO"; "rombo" virou "dívida" e a manchete diz "obrigações": é como Agência Brasil e Congresso em Foco descrevem os R$ 24 bilhões. Prévia nova pedida; aprovar é com o Igor.
- `robo/publico.js` (+1 teste): texto que chama de privado o prejuízo de banco ou empresa pública vira alerta na revisão e não deixa aprovar, agendar nem publicar. Tirar da agenda continua funcionando.
- O despertador da Cloudflare pode tocar às 19h, mas só acorda o robô: quem decide é o horário gravado na pauta, que não existe mais.
- A lei foi sancionada em 24/12 (Lei 7.986/2026) e parte da imprensa fala em R$ 22 bilhões; o texto segue com "cerca de R$ 24 bilhões".

## 30/12/2026 — Roteiro "novos ministros" (20 nomes anunciados hoje)
- Pedido do Igor: Reel reclamando de cada indicado. Texto em `roteiros/2026-12-30-novos-ministros.txt`; fontes ao lado, em `-fontes.md`. Gancho: 5 dos 20 perderam a eleição em outubro.
- Vai pelo `/pauta roteiro reel:` (texto exato, sem checagem do robô), por isso a checagem foi feita antes, à mão.
- Versão 2, a pedido do Igor: mais claro e sem obrigação de citar todos ("relatou plano da educação não choca"). Ficaram 9 nomes, só casos que se entendem sem contexto.
- Fora de propósito: buscas da PF, denúncias e condenações (risco de imputar crime). Os 20 ministros anunciados antes ficam para uma parte 2.

## 30/12/2026 — Recorte de jornal na tela do Reel **[motor]**
- Pedido do Igor: mostrar a prova (matéria e aspas) enquanto a voz fala. No roteiro, linha `>> Veículo | data | frase | quem falou | palavras da fala em que entra`: não é narrada, vira um cartão com marca-texto (`reel3.js → janelasDeRecorte`).
- A frase tem de ser copiada letra por letra da matéria. O cartão usa só o nome do veículo, sem logotipo nem imitar a página. Os recortes saem listados na mensagem do Telegram e passam pelas travas.
- Pauta com recorte não vira Reel 3D (lá o cartão não existe). +1 teste. A 1ª encomenda deu HTTP 400 no Gemini (8 blocos + cena 3D): roteiro com recorte ou mais de 6 blocos vai com esquema leve. Levar aos outros canais só depois de aprovado aqui.

## 31/12/2026 — Aprovar e descartar por mensagem (botões da Central)
- Pedido do Igor: aprovar pela mesa dele no Escritório da Central. Lá o botão só abre este bot com `/pauta aprovar J…` (ou `descartar`) escrito; quem envia é ele.
- `cliques.js → lerDecisao`: a frase exata segue o mesmo caminho do clique em ✅/🗑 (mesmas travas; descartar pauta já aprovada pede confirmação). Com palavra a mais, continua sendo pauta sob encomenda.
- Usa o `/pauta` porque o Worker já o aceita: não foi preciso publicar o Worker de novo. +1 teste.

## 31/12/2026 — J261226-1 (R$ 4 trilhões) corrigida e agendada para 01/01 às 19h
- Pedido do Igor, a partir do aviso "falta o horário" do Escritório. A abertura dizia "um trilhão a cada 85 dias"; só o último trilhão levou 85 dias. Texto corrigido (v2) e vídeo montado de novo.
- O horário foi gravado direto na pauta, sem passar pelo despertador da Cloudflare: se nada acordar o robô às 19h, ela sai na conferência das 20h30 ou na rodada das 21h23.
