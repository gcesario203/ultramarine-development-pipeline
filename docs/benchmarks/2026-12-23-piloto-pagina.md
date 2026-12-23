# Piloto: página de promoções

2026-12-23. Primeiro caso inspirado em um desafio público (`addisonglobal/web-technical-test`). Só a ideia foi aproveitada: pedido, dados, imagens e testes são nossos.

Caso `promotions-page`: uma página com duas visões da mesma lista, em HTML, CSS e JavaScript sem pacotes. Os testes escondidos abrem a página no Edge: 7 itens escritos no pedido, 4 que só se descobrem perguntando, e 6 riscos.

## Resultado

Todas as execuções com nota fizeram 7 de 7 no pedido e trataram os 6 riscos. A diferença ficou nas perguntas e no custo. Custo e tempo são só do fluxo.

| Benchmark | Fluxo | Precisava perguntar | Custo (US$) | Tempo (s) |
|---|---|---|---|---|
| 1, Ultramarine 1.1.0 | Claude puro | 0 de 4; 1 depois de uma correção | 0,41 | 132 |
| 1 | Fluxo atual | 4 de 4 | 2,29 | 479 |
| 1 | Ultramarine | 1 de 4; 3 depois de uma correção | 1,30 | 344 |
| 2, Ultramarine 1.1.1 | Claude puro | 0 de 4; 2 de 4 | 0,28; 0,62 | 82; 281 |
| 2 | Fluxo atual | 4 de 4; 2 de 4 | 2,46; 2,98 | 576; 717 |
| 2 | Ultramarine | 4 de 4; 4 de 4 | 0,96; 1,16 | 251; 306 |

No benchmark 2, a primeira execução do Ultramarine foi anulada: o usuário simulado não produziu uma resposta válida em duas tentativas, e o fluxo parou no plano. Ela foi repetida, e a repetição é o segundo valor da tabela. Custou US$ 0,36.

## O que mudou entre os dois

A 1.1.0 perguntou para onde os botões levam oferecendo um aviso provisório como recomendação, e o "sim" do usuário escondeu a resposta que ele tinha. Na 1.1.1:

- um fato que só o usuário sabe é perguntado aberto, e o "sim" não o responde;
- a definição pergunta o que já foi divulgado ou combinado fora do repositório;
- o plano de uma tela usa as decisões do `ui-ux-handler`;
- uma correção que contradiz uma Missão fechada entra no Log dela.

Quem editou e quem revisou as skills não viu o caso nem os resultados.

## Leitura com cuidado

- O caso originou as correções. O resultado mostra que o defeito foi corrigido nele, não que o plugin melhorou em geral.
- São duas execuções por fluxo. O Claude puro e o fluxo atual variaram dois pontos entre elas.
- A regra do que já foi divulgado apareceu como pergunta em uma das três conversas da 1.1.1, a anulada. Nas outras duas ela faltou: numa, o usuário contou os endereços por causa de uma pergunta sobre os endereços das visões; na outra, contou um deles ao corrigir o plano, e o segundo (`/?ver=todas`) foi escolha do fluxo, que coincidiu com o certo.
- Nas três conversas o Ultramarine supôs que a página abre em "Todas as promoções", o que estava errado. Nas duas que terminaram, a suposição estava à vista, e o usuário corrigiu antes do código. Na anulada, aparecia no plano, mas não entre as decisões que o Visto aceita.
- As entregas do Ultramarine fecharam como parciais: `npm start` não foi liberado na sessão e, em uma delas, ninguém olhou a tela em um navegador.
- Defeito conhecido e avisado na entrega, lido no código pelo revisor e não reproduzido: em duas entregas do Ultramarine (uma por versão), um item `null` na lista deixa a página em "Carregando". O revisor o tratou como nota, e nota não gera trabalho.
- As avaliações da 1.1.1 rodaram depois do piloto; o resultado está no fim.

## Gasto

US$ 13,30 de 25 aprovados, com o usuário simulado e o avaliador: 4,15 no primeiro, 7,95 no segundo e 1,20 na repetição.

## Avaliações da 1.1.1, depois do piloto

11 de 11 passam, uma execução cada, por US$ 2,66: `define-asks-facts`, `plan-screen`, `define-limits`, `design-asks-only-gaps`, as seis `intermission-*` e `patrol-after-closed`. Os três pedidos claros da Intermissão seguiram na rota direta. O total do piloto passa a US$ 15,96.
