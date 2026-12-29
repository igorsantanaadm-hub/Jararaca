
## Diário de bordo (obrigatório)
Ao terminar cada tarefa, acrescente uma entrada em `docs/diario.md`: data, o que foi feito, decisões e problemas (máximo 5 linhas). O que vale também para o robô Sabia Não? leva a marca **[motor]**.

## Redator final (29/12/2026)
`robo/redator.js` (igual nos 5 canais, testes em `robo/teste-redator.js`): última leitura do texto antes da voz ou da arte. Limpeza pelo código + 1 pedido
à IA, que devolve só trechos. O código recusa troca de número, nome, negação ou ressalva; o que contradiz os fatos vira alerta na mensagem do Telegram.
Mudou aqui? Leve o mesmo arquivo para os outros canais (`[motor]`). Desliga em `config.yml` → `redator_final`.
