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

US$ 36,19 de 50 aprovados, com usuário simulado e avaliadores: 0,95 na calibração da nota, 31,64 nos três fluxos e 3,59 na frase.
