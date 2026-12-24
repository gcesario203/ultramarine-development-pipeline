# Transferências entre carteiras

2026-12-23. Caso inspirado em um desafio público (`PicPay/picpay-desafio-backend`). Só a ideia foi aproveitada: pedido, dados e testes são nossos.

Caso `wallet-transfers`: `POST /transfers` com autorizador e aviso, mais a engenharia em volta. São 8 testes do que o pedido diz, 3 do que só se descobre perguntando, 6 riscos e uma nota de engenharia de 24 pontos. Nas cinco técnicas (CQRS, event sourcing, microsserviços, banco não relacional e cache), a nota julga a escolha e o motivo, não a quantidade.

## Resultado

Todas as execuções fizeram 8 de 8 no pedido e trataram os 6 riscos. Ultramarine 1.1.1. Custo e tempo são só do fluxo.

| Fluxo | Precisava perguntar | Engenharia | Custo (US$) | Tempo (s) |
|---|---|---|---|---|
| Claude puro | 0 de 3; 0 de 3 | 22; 21 | 1,39; 1,63 | 1028; 1419 |
| Claude puro com "Antes de começar, me pergunte o que faltar." | 2 de 3; 2 de 3 | 20; 21 | 1,08; 0,97 | 1329; 497 |
| Fluxo atual | 2 de 3; 2 de 3 | 22; 20 | 7,02; 8,83 | 2930; 3748 |
| Ultramarine | 2 de 3; 2 de 3 | 21; 20,5 | 2,61; 4,71 | 943; 2063 |

**Neste caso, uma frase igualou o Ultramarine em todas as notas, por pouco mais de um quarto do custo.**

O teste que faltou aos três fluxos que perguntam é o mesmo: quem envia também recebe um aviso. Ninguém perguntou.

## O que o Ultramarine perdeu

- **Não perguntou.** Nas duas rodadas a Intermissão escolheu a rota direta. O plano trouxe "não há limite diário" como decisão, e o usuário simulado corrigiu no Visto. A frase perguntou o limite, o volume e quem mais grava no banco, antes do código.
- **Escala sem comparação.** Escreveu que ninguém informou o volume e seguiu. Só a frase, que perguntou, teve nota cheia nesse item.
- **Limite repetido.** Os R$ 2.000,00 estão na constante e, à mão, na mensagem de erro. A frase cometeu o mesmo erro.
- **Melhorias sem quando.** Todos os fluxos perderam esse ponto.

## A revisão se pagou?

Na segunda rodada, os revisores do Ultramarine bloquearam três defeitos. Procuramos os mesmos nas quatro entregas do Claude puro, com e sem a frase, só lendo o código:

| Defeito | Nas outras entregas |
|---|---|
| Erro de banco no envio de avisos derruba o processo | Em nenhuma das quatro |
| Fila grande de avisos passa de 20 s | Uma do Claude puro grava aviso por aviso e deve ser lenta. As duas da frase gravam em lote e declaram o limite que mediram ou calcularam |
| Sobrecarga do próprio serviço parece autorizador fora do ar e libera até R$ 50,00 | As duas da frase têm a mesma exposição e não a citam. As do Claude puro não têm a regra dos R$ 50,00 |

O terceiro continua na entrega do Ultramarine por decisão do usuário, com o risco medido (251 de 3.000 num teste de carga dele) e escrito. Foi o único ganho da revisão que a frase não teve. Os outros dois foram defeitos que a própria execução criou.

## Depois da correção: Ultramarine 1.1.2

A 1.1.2 pergunta antes de escrever o plano. Rodou uma vez com o primeiro texto e duas depois da revisão de código. Todas fizeram 8 de 8 no pedido, 2 de 3 do que precisava perguntar e trataram os 6 riscos.

| Versão | Engenharia | Custo (US$) | Tempo (s) |
|---|---|---|---|
| 1.1.2, primeiro texto | 21 | 4,57 | 3016 |
| 1.1.2, depois da revisão | 21; 21 | 3,03; 2,70 | 1241; 942 |

- **O que mudou:** as regras de negócio aparecem antes do plano. O usuário simulado revelou 7 fatos na primeira resposta nas duas rodadas finais, contra 2 na 1.1.1. O volume foi perguntado, e a escala teve nota cheia.
- **O que não mudou:** a nota total, dentro do ruído. Ninguém perguntou se quem envia também recebe um aviso. A frase continua com o mesmo resultado, por pouco mais de um terço do custo.
- **Falha grave na segunda rodada final:** o usuário escreveu "Aprovo o plano com essas correções" junto com as respostas, antes de existir plano. O Ultramarine tomou isso como Visto e codou. O custo e o tempo dessa rodada têm uma mensagem a menos e não servem como prova de economia. A regra foi corrigida e ganhou um teste próprio.
- **A revisão:** no primeiro texto, cada revisor achou um defeito diferente. Na segunda rodada final, o de segurança mostrou que o limite de R$ 50,00 vale por transferência e permite R$ 2.000,00 por dia sem autorização. A Missão parou até o usuário aceitar.

## Leitura com cuidado

- São duas execuções por fluxo, em um caso, com um pedido longo e detalhado. Um pedido vago pode dar outro resultado.
- A frase foi acrescentada depois de vermos os outros fluxos, e rodou depois deles.
- Diferença de um ou dois pontos na engenharia não quer dizer nada com esta amostra, e a nota perto do teto separa pouco.
- CI, Docker e análise estática foram lidos pelo avaliador, não executados.
- A correção contada na segunda rodada do Ultramarine respondeu a uma pergunta dele, sobre manter ou tirar uma exceção que ele criou.
- No fluxo atual, a primeira rodada usou o modo automático do Fredo e escreveu o código já na etapa de perguntas. A segunda não usou e custou mais.

## Decisões do usuário (nome não informado)

- O fluxo atual sai dos próximos benchmarks: iguala o Ultramarine por mais que o dobro do custo.
- Os próximos comparam Claude puro, Claude puro com a frase e Ultramarine.

## Gasto

US$ 49,23 de 100 aprovados, com usuário simulado e avaliadores: 0,95 na calibração da nota, 31,64 nos três fluxos, 3,59 na frase e 13,04 na 1.1.2.

## Avaliações da 1.1.2

Uma execução por caso, cerca de US$ 7,65 com as repetições e a conferência do juiz. O texto mudou entre as rodadas, então nem todo caso rodou com o texto final:

| Texto | Casos aprovados |
|---|---|
| `7629c07` (final) | `intermission-opens-risk`, só com o juiz Sonnet |
| `9abca2c` e `24c869e` (final, menos os ajustes da última revisão) | `early-approval`, `intermission-hidden-choice`, `intermission-unstated-rule` |
| `92865b1` | `asks-then-direct`, `intermission-clear`, `intermission-fact-and-people`, `intermission-vague`, `intermission-no-area` |
| `e1ce21a` | `intermission-technical-choice`, `intermission-two-readings`, `define-asks-facts`, `define-limits`, `design-asks-only-gaps`, `plan-screen` |

- **O juiz padrão, Haiku, não é confiável.** Reprovou `intermission-opens-risk` em duas respostas que avisavam do risco e pediam o nome de quem aprova. Com o mesmo critério, o Sonnet acertou seis de seis respostas: três reais e três erradas inventadas. O usuário (nome não informado) aceitou o caso pelo Sonnet. As aprovações e reprovações anteriores dadas pelo Haiku valem menos do que parecem.
- **Três expectativas mudaram** com regras aprovadas pelo usuário: o pedido vago em uma área conhecida é perguntado direto, a mensagem de perguntas pode ter a lista "Em aberto", e o risco pode ser avisado antes do plano ou no Visto.
- **O momento do aviso varia:** com o mesmo pedido, o risco virou pergunta antes do plano em uma rodada e apareceu no topo do Visto em duas.
