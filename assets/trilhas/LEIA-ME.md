# Trilhas de fundo do Reel

**Hoje (22/11/2026):** a biblioteca tem 5 trilhas **próprias**, compostas por código (`ferramentas/compor.py`):
tensão, trap, documentário, pulso e suspense. Sem direito autoral (nada é baixado). O Reel sorteia uma por vídeo,
sem repetir as 3 últimas. Para refazer ou criar outra: `python3 ferramentas/compor.py <pasta> <estilo>`.
A busca no Openverse (abaixo) está **pausada**; o workflow "Jararaca Trilhas" só roda pelo botão.

## Openverse (pausado)

Mesmo esquema do robô Sabia Não? (decisão do Igor, 22/11/2026: o robô escolhe sozinho, sem aprovar música a música).

- **Fonte:** Openverse (api.openverse.org), acervo aberto do WordPress, API oficial e sem chave.
- **Licença:** só **CC0** e **domínio público** (`pdm`): uso comercial liberado e **sem crédito**.
- **Clima:** tensão, batida, documentário. Sem voz cantada, terror, música infantil ou 8-bit.
- **Quando:** workflow "Jararaca Trilhas" toda segunda de madrugada (ou pelo botão Run workflow), 3 faixas novas por vez,
  biblioteca de até 25 (as mais antigas saem). Cada faixa é cortada em 90 s.
- **Registro:** `catalogo.json` guarda título, autor, licença, link da licença e a página de origem de cada arquivo.
- **Uso:** o Reel dinâmico sorteia uma por vídeo, sem repetir as 3 últimas, e a música abaixa sozinha enquanto a voz fala.
  Biblioteca vazia: o robô usa a trilha que ele mesmo compõe (`ferramentas/trilha.py`).

**Se uma música der problema** (reclamação de direitos, som tirado no Instagram, ou você não gostou): apague o `.mp3`
dela nesta pasta pelo site do GitHub e a linha dela no `catalogo.json`.
