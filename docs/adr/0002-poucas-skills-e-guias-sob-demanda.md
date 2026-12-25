# Poucas skills e Guias sob demanda

> Superado em parte pelo ADR 0003: os Guias não são mais lidos de um índice comum, e o Reconhecimento foi fundido na Intermissão, que escreve o mapa, então as skills de fase são cinco e a rota direta usa quatro; "poucas skills" continua valendo.

A ideia inicial previa uma skill para cada tema (code-design, git-flow, saga, outbox e outros). Decidimos ter uma entrada, seis skills de fase (Intermissão, Reconhecimento, Definições, Planejamento, Execução e Finalização) e poucas skills avulsas (`security-guard`, `system-design`, `ui-ux-handler`); os demais temas são Guias, lidos só quando um gatilho aparece. Assim o contexto carrega apenas o que a Missão exige. Pela mesma razão, a rota direta usa só quatro das seis fases: pula Reconhecimento e Definições.

## Consequences

- Todo Guia diz quando usar, quando não usar e como provar que funcionou.
- O comando `log` com heredoc entre aspas se repete em `start`, `execute` e `finish`, como exceção ao RNF-4 (nenhum bloco comum repetido): ele impede que um texto não confiável vire comando.
- Um Guia sem gatilho claro nunca é lido, então o gatilho faz parte da entrega do Guia.
