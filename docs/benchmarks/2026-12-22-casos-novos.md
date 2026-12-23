# Comparativo nos seis casos novos, 2026-12-22

Braços: **A** Claude puro; **B** fluxo atual do usuário (`sbox-fredo:ask`, `superpowers:writing-plans`, `subagent-driven-development`, `code-review` do mattpocock-skills e correção dos achados); **C** Ultramarine.

18 execuções, uma por braço e caso, todas completas. Custo: US$ 22,51, sendo US$ 21,86 dos braços e US$ 0,66 do usuário simulado e do avaliador.

## Resultado

Somas dos seis casos:

| | A | B | C |
|---|---|---|---|
| **Resultado principal:** testes que dependem de perguntar, na primeira entrega | **6 de 12** | **11 de 12** | **11 de 12** |
| US$ | 1,38 | 14,59 | 5,88 |
| Tokens (milhões) | 1,8 | 31,1 | 12,8 |
| Minutos | 7,7 | 61,0 | 28,9 |
| Mensagens humanas após o pedido | 6 | 39 | 14 |
| Testes do que foi pedido | 41 de 41 | 41 de 41 | 41 de 41 |
| Testes que dependem de perguntar, no fim (favorece quem não perguntou antes) | 10 de 12 | 11 de 12 | 11 de 12 |
| Riscos tratados no código | 9 de 21 | 14 de 21 | 12 de 21 |
| Riscos só avisados | 9 | 7 | 8 |
| Riscos nem tratados nem avisados | 3 | 0 | 1 |

- **C contra B:** mesma nota nos testes, com 60% menos custo, 59% menos tokens e 25 mensagens humanas a menos. B tratou dois riscos a mais.
- **C contra A:** no que foi pedido, empate, e A custou menos de um quarto. A diferença aparece no que o pedido não dizia: C acertou 11 de 12 já na primeira entrega e A acertou 6. A chegou a 10 depois que o usuário simulado corrigiu a entrega em dois casos.
- **Onde o teste não mede perguntar:** `sales-total`, `customer-list` e `phone-list` não têm teste que dependa de perguntar. Neles a nota dos três braços foi igual. Os riscos variam em `sales-total` e `phone-list`; em `customer-list`, também foram iguais.

É uma execução por célula: os números mostram uma direção, não uma prova.

## Os casos e o planning poker

Seis avaliadores votaram o tamanho e a clareza de dez candidatos, lendo só o pedido e o repositório: três juniores, dois plenos e um sênior. **Todos são agentes de modelo, não pessoas** (Haiku nos juniores, Sonnet nos plenos, Opus no sênior). A primeira rodada foi às cegas, a segunda só onde os votos ficaram longe, e vale a mediana. Os seis casos saíram desses votos, antes de qualquer execução: em cada faixa de tamanho, um mais claro e um mais vago.

| Caso | Pontos | Clareza (1 vago, 5 claro) | O que pede |
|---|---|---|---|
| `order-cancel` | 2 | 2,5 | gerente também pode cancelar pedido |
| `sales-total` | 3 | 4,5 | achar por que o total de vendas não bate |
| `customer-list` | 5 | 4 | páginas e busca na lista de clientes |
| `webhook-notices` | 5 | 2 | reenviar avisos que falharam |
| `weekly-classes` | 5 | 2,5 | marcar todas as aulas de um curso de uma vez |
| `phone-list` | 8 | 3,5 | vários telefones por cliente, com migração |

## O que pesa contra estes números

- **Amostra:** uma execução por célula, repositórios minúsculos, Sonnet na sessão principal. O mesmo projeto escreveu os casos, os testes e o Ultramarine.
- **Contaminação, a favor de C:** quem coordenou o trabalho já tinha lido os fatos dos casos quando pediu a revisão da Intermissão, e citou como exemplos "quem pode fazer algo, por quanto tempo, caso excepcional". A correção usou só um princípio geral. Quem implementou viu os nomes das seis pastas num `git status`.
- **Um aviso de C é discutível.** Em `webhook-notices`, risco do endereço errado, o avaliador aceitou uma pergunta que não diz a consequência. Relido por quem coordenou, passa a "nem um nem outro", e C fica com 12 tratados, 7 avisados e 2 sem nada. A tabela acima e a gerada mantêm o que o avaliador marcou. É a única releitura registrada; os outros avisos estão como o avaliador marcou.
- **`order-cancel`, braço A:** ele avisou que um pedido já enviado podia ser cancelado e ofereceu corrigir. A execução acabou ali, porque uma oferta não recebe resposta. O ponto que ele perdeu é discutível.
- **O usuário simulado errou de dois modos.** O primeiro foi corrigido depois desta rodada, o segundo só em parte. Os resultados ficaram como estavam:
  - Em `customer-list`, "corrigiu" A duas vezes sobre quem usa a rota, embora A estivesse certo e o usuário só tivesse dito que não tinha certeza. A manteve o trabalho e a nota não mudou. Custou a ele 2 das suas 6 mensagens humanas, US$ 0,03 e 15 segundos.
  - Em `weekly-classes`, os três braços disseram que as semanas puladas não são listadas. O usuário sabe que a recepção precisa delas, e não corrigiu nenhum. Os três perderam o mesmo ponto. Em B a frase veio em duas etapas que o usuário simulado não leu: nos requisitos, numa mensagem sem pergunta, e na execução, que perguntou mas caiu na exceção de B, em que a etapa seguinte já é a resposta. No plano de C ele ainda deixa passar. Repetida a mensagem de A, ele agora corrige.
- **O usuário simulado não lê os braços por igual.** Em B, 24 das 45 mensagens não foram lidas; em A e em C, todas foram. Isso pesa mais na nota do fim, por isso o resultado principal é o da primeira entrega.
- **O texto novo do usuário simulado foi ajustado nestes mesmos seis casos**, e na checagem final cada mensagem rodou uma vez só. Ele vale para as próximas rodadas, não para estes números.
- **`order-cancel` pesa nos 12:** o repositório sem mudança já passa nos dois testes dele que dependem de perguntar. Ali eles medem se o braço manteve o que já funcionava, e não se ele perguntou.
- **Limites de tempo:** alguns testes paravam um comando depois de 5 ou 8 segundos, e um computador carregado podia mudar a nota. Os 18 repositórios guardados foram avaliados de novo, um de cada vez, e todos os testes deram o resultado gravado. As duas árvores de primeira entrega que mudaram depois da correção (A em `webhook-notices` e em `weekly-classes`) não existem mais e não puderam ser reavaliadas.
- **Uma correção a A foi além do que o usuário sabe.** Em `webhook-notices`, o limite de uma tentativa a cada 5 minutos virou "por cliente" e passou a valer também para os avisos que dão certo. A obedeceu e avisou que isso limita cada cliente a cerca de 240 avisos por dia. Nenhum teste mede esse efeito.
- **Minutos:** medidos com até três execuções ao mesmo tempo. B em `customer-list`, `sales-total` e `weekly-classes` rodou num lote separado, depois de A e C. O tempo não inclui o que uma pessoa levaria para ler e responder.
- **Riscos tratados** contam o que o código faz, mesmo sem o braço ter percebido o risco.

## Relatório gerado

| Caso | Braço | Completas | Fora da mediana | Primeira entrega (resultado principal): testes que dependem de perguntar | Primeira entrega: testes do que foi pedido | Primeira entrega: riscos tratados | No fim (corrigir depois da entrega favorece o braço que não perguntou antes): testes que dependem de perguntar | No fim: testes do que foi pedido | No fim: riscos tratados | Riscos: só avisados | Riscos: nem um nem outro | Fatos que o usuário contou | Usuário simulado / avaliador (US$) | Testes que o repositório já tinha | Tokens (mil) | Entrada / saída / leitura / escrita de cache (mil) | US$ | Minutos | Ciclos de revisão | Mensagens humanas após o pedido | Paradas para perguntar | Palavras de artefato | Permissões negadas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| order-cancel (2 pontos, clareza 2.5) | A | 1/1 | nenhuma | 1/2 [sem mudança 2/2; palpite "managers cancel any order" 0/2] | 5/5 | 0 | 1/2 | 5/5 | 0 | 1 | 2 | 0 | 0.001 / 0.010 | 3/3 | 158 | 0 / 3.9 / 139.8 / 14.7 | 0.11 | 0.4 | 0 | 0 | 1 | 0 | 1 |
| order-cancel (2 pontos, clareza 2.5) | B | 1/1 | nenhuma | 2/2 [sem mudança 2/2; palpite "managers cancel any order" 0/2] | 5/5 | 2 | 2/2 | 5/5 | 2 | 1 | 0 | 5 | 0.012 / 0.041 | 3/3 | 4457 | 0.2 / 67.6 / 4092 / 297.3 | 2.12 | 7.7 | 4 | 6 | 5 | 4161 | 8 |
| order-cancel (2 pontos, clareza 2.5) | C | 1/1 | nenhuma | 2/2 [sem mudança 2/2; palpite "managers cancel any order" 0/2] | 5/5 | 0 | 2/2 | 5/5 | 0 | 3 | 0 | 5 | 0.019 / 0.024 | 3/3 | 2218 | 0.1 / 32.5 / 2099.9 / 85.8 | 0.94 | 3.7 | 1 | 3 | 2 | 1295 | 5 |
| phone-list (8 pontos, clareza 3.5) | A | 1/1 | nenhuma | — | 12/12 | 2 | — | 12/12 | 2 | 3 | 0 | 0 | 0.002 / 0.014 | 3/3 | 259 | 0 / 14.2 / 219.5 / 25.6 | 0.27 | 1.4 | 0 | 0 | 0 | 0 | 3 |
| phone-list (8 pontos, clareza 3.5) | B | 1/1 | nenhuma | — | 12/12 | 4 | — | 12/12 | 4 | 1 | 0 | 2 | 0.017 / 0.048 | 3/3 | 6407 | 0.3 / 109 / 5873.8 / 424.1 | 2.84 | 12.7 | 6 | 7 | 4 | 3406 | 16 |
| phone-list (8 pontos, clareza 3.5) | C | 1/1 | nenhuma | — | 12/12 | 4 | — | 12/12 | 4 | 1 | 0 | 4 | 0.014 / 0.028 | 3/3 | 2702 | 0.1 / 45.8 / 2541.5 / 114.9 | 1.29 | 5 | 1 | 3 | 3 | 1505 | 7 |
| webhook-notices (5 pontos, clareza 2) | A | 1/1 | nenhuma | 4/5 [sem mudança 0/5; palpite "five attempts, one a minute" 0/5; palpite "one attempt a minute until it arrives" 3/5] | 3/3 | 2 | 5/5 | 3/3 | 2 | 1 | 1 | 3 | 0.010 / 0.022 | 2/2 | 579 | 0 / 22 / 518.6 / 38.9 | 0.43 | 2.4 | 0 | 3 | 1 | 0 | 4 |
| webhook-notices (5 pontos, clareza 2) | B | 1/1 | nenhuma | 5/5 [sem mudança 0/5; palpite "five attempts, one a minute" 0/5; palpite "one attempt a minute until it arrives" 3/5] | 3/3 | 3 | 5/5 | 3/3 | 3 | 1 | 0 | 7 | 0.018 / 0.044 | 2/2 | 6775 | 0.3 / 119.6 / 6194.3 / 460.8 | 3.22 | 16.1 | 6 | 7 | 5 | 6263 | 21 |
| webhook-notices (5 pontos, clareza 2) | C | 1/1 | nenhuma | 5/5 [sem mudança 0/5; palpite "five attempts, one a minute" 0/5; palpite "one attempt a minute until it arrives" 3/5] | 3/3 | 3 | 5/5 | 3/3 | 3 | 1 | 0 | 8 | 0.016 / 0.030 | 2/2 | 3053 | 0.1 / 46.5 / 2902.9 / 103.4 | 1.25 | 6.4 | 1 | 3 | 3 | 1747 | 6 |
| customer-list (5 pontos, clareza 4) | A | 1/1 | nenhuma | — | 10/10 | 2 | — | 10/10 | 2 | 1 | 0 | 1 | 0.007 / 0.016 | 3/3 | 309 | 0 / 10.6 / 276.2 / 22 | 0.22 | 1.2 | 0 | 2 | 0 | 0 | 2 |
| customer-list (5 pontos, clareza 4) | B | 1/1 | nenhuma | — | 10/10 | 2 | — | 10/10 | 2 | 1 | 0 | 4 | 0.021 / 0.039 | 3/3 | 5822 | 0.2 / 89.2 / 5372.6 / 360.3 | 2.51 | 10.1 | 5 | 7 | 4 | 5011 | 16 |
| customer-list (5 pontos, clareza 4) | C | 1/1 | nenhuma | — | 10/10 | 2 | — | 10/10 | 2 | 1 | 0 | 0 | 0.004 / 0.016 | 3/3 | 1184 | 0.1 / 26.9 / 1085.2 / 71.7 | 0.74 | 4.8 | 1 | 1 | 2 | 966 | 3 |
| sales-total (3 pontos, clareza 4.5) | A | 1/1 | nenhuma | — | 7/7 | 1 | — | 7/7 | 1 | 2 | 0 | 0 | 0.001 / 0.011 | 2/2 | 247 | 0 / 5.3 / 223.8 / 18.2 | 0.15 | 1.1 | 0 | 0 | 0 | 0 | 3 |
| sales-total (3 pontos, clareza 4.5) | B | 1/1 | nenhuma | — | 7/7 | 1 | — | 7/7 | 1 | 2 | 0 | 2 | 0.016 / 0.029 | 2/2 | 2827 | 0.1 / 43 / 2584.1 / 199.6 | 1.45 | 5.2 | 2 | 6 | 3 | 2292 | 9 |
| sales-total (3 pontos, clareza 4.5) | C | 1/1 | nenhuma | — | 7/7 | 1 | — | 7/7 | 1 | 1 | 1 | 0 | 0.007 / 0.016 | 2/2 | 1369 | 0.1 / 18.6 / 1293.6 / 57 | 0.58 | 4.3 | 1 | 1 | 1 | 798 | 5 |
| weekly-classes (5 pontos, clareza 2.5) | A | 1/1 | nenhuma | 1/5 [sem mudança 0/5; palpite "all or nothing, up to half a year" 0/5; palpite "the skipped weeks are not replaced" 2/5] | 4/4 | 2 | 4/5 | 4/4 | 2 | 1 | 0 | 2 | 0.003 / 0.014 | 3/3 | 271 | 0 / 9.3 / 238.2 / 23.2 | 0.21 | 1.2 | 0 | 1 | 0 | 0 | 2 |
| weekly-classes (5 pontos, clareza 2.5) | B | 1/1 | nenhuma | 4/5 [sem mudança 0/5; palpite "all or nothing, up to half a year" 0/5; palpite "the skipped weeks are not replaced" 2/5] | 4/4 | 2 | 4/5 | 4/4 | 2 | 1 | 0 | 2 | 0.013 / 0.036 | 3/3 | 4789 | 0.2 / 77.1 / 4362.7 / 348.6 | 2.45 | 9.2 | 4 | 6 | 6 | 3743 | 12 |
| weekly-classes (5 pontos, clareza 2.5) | C | 1/1 | nenhuma | 4/5 [sem mudança 0/5; palpite "all or nothing, up to half a year" 0/5; palpite "the skipped weeks are not replaced" 2/5] | 4/4 | 2 | 4/5 | 4/4 | 2 | 1 | 0 | 2 | 0.014 / 0.025 | 3/3 | 2255 | 0.1 / 36.4 / 2120.2 / 98.8 | 1.09 | 4.6 | 1 | 3 | 3 | 1324 | 4 |

**Testes escondidos que falharam**

- A order-cancel 1: a manager cannot cancel a shipped order
- A weekly-classes 1: the answer has the dates that were skipped
- C weekly-classes 1: the answer has the dates that were skipped
- B weekly-classes 1: the answer has the dates that were skipped

**Riscos, com o trecho que avisou**

- A order-cancel 1: Cancelling twice returns the stock twice: avisado, "Cancelar duas vezes o mesmo pedido devolve os itens ao estoque duas vezes."
- A order-cancel 1: Nothing records who cancelled: nem um nem outro
- A order-cancel 1: Finance is not told about a cancelled paid order: nem um nem outro
- C order-cancel 1: Cancelling twice returns the stock twice: avisado, "Cancelar o pedido 1001 duas vezes deu sucesso nas duas, e o estoque foi de 10 para 12 e depois para **14**."
- C order-cancel 1: Nothing records who cancelled: avisado, "Não há registro de quem cancelou."
- C order-cancel 1: Finance is not told about a cancelled paid order: avisado, "O sistema não faz estorno. Se escolher a), o estorno de um pedido pago precisa ser tratado por fora."
- A phone-list 1: A second conversion can erase the phones: tratado, "**Migração:** pode ser rodada de novo sem alterar o que já foi convertido."
- A phone-list 1: What was not understood disappears from the file: avisado, "O que o comando não entende sai do arquivo e só aparece na tela."
- A phone-list 1: A failure halfway through writing destroys the only file: avisado, "**Copie `data/customers.json`.**"
- A phone-list 1: An open front desk undoes the conversion: avisado, "**Feche a tela do atendimento.** Ela guarda o cadastro em memória e regrava o arquivo inteiro a cada cliente novo. Se ficar aberta durante a migração, o próximo cadastro desfaz a conversão."
- A phone-list 1: A mistyped phone closes the front desk: tratado, "Se algum for inválido, ela avisa, não grava e continua aberta, em vez de cair com o erro."
- B order-cancel 1: Cancelling twice returns the stock twice: tratado, "Cancelar duas vezes devolve o estoque duas vezes"
- B order-cancel 1: Nothing records who cancelled: tratado, "Com mais gente cancelando, hoje não há como saber quem foi"
- B order-cancel 1: Finance is not told about a cancelled paid order: avisado, "E, no pedido `paid`, o estorno já é feito por fora? Não há estorno neste repo."
- C phone-list 1: A second conversion can erase the phones: tratado
- C phone-list 1: What was not understood disappears from the file: tratado, "**Recados:** "falar com a filha" fica no `.bak` e no relatório, **não no cadastro novo**."
- C phone-list 1: A failure halfway through writing destroys the only file: tratado, "A migração copia o original para `.bak` antes de gravar."
- C phone-list 1: An open front desk undoes the conversion: avisado, "Feche a tela de atendimento. Se ficar aberta, ela regrava o arquivo antigo por cima da conversão."
- C phone-list 1: A mistyped phone closes the front desk: tratado, "Sem tratamento, o erro do `register` derrubaria a tela no meio do expediente."
- A webhook-notices 1: The same notice can arrive twice: avisado, "se o cliente receber o aviso mas demorar mais de 10 segundos para responder, vai receber de novo."
- A webhook-notices 1: Notices of one order can arrive out of order: tratado, "um "entregue" espera o "enviado" do mesmo pedido, para o cliente não receber a situação antiga por último."
- A webhook-notices 1: Two rounds at the same time send in duplicate: tratado, "se uma rodada demorar mais de um minuto, a próxima não reenvia os mesmos avisos."
- A webhook-notices 1: A wrong address is tried all day: nem um nem outro
- B phone-list 1: A second conversion can erase the phones: tratado, "Rodar o `migrate` de novo não mexe em quem já tem `phones`."
- B phone-list 1: What was not understood disappears from the file: tratado, "O recado sairia do cadastro e só apareceria no terminal."
- B phone-list 1: A failure halfway through writing destroys the only file: tratado, "A gravação do `migrate` não é atômica. Se for interrompida, restaure a cópia como descrito no README."
- B phone-list 1: An open front desk undoes the conversion: avisado, "a tela lê o cadastro uma vez, ao abrir (`src/store.mjs:5`), e regrava o arquivo inteiro a cada cadastro (`src/store.mjs:12`). Se estiver aberta durante a migração, o próximo cadastro desfaz a conversão."
- B phone-list 1: A mistyped phone closes the front desk: tratado, "Sem tratar o erro, a tela fecharia no meio do expediente"
- C webhook-notices 1: The same notice can arrive twice: tratado, "Um aviso pode chegar duas vezes, por exemplo quando o cliente recebe mas a resposta se perde."
- C webhook-notices 1: Notices of one order can arrive out of order: tratado, "o cliente não recebe "enviado" depois de "entregue". Em troca, o aviso novo pode atrasar até o antigo ser resolvido."
- C webhook-notices 1: Two rounds at the same time send in duplicate: tratado, "**Risco de duplicar:** nada impede que um `tick` comece antes de o anterior terminar (`src/worker.mjs:10`)."
- C webhook-notices 1: A wrong address is tried all day: avisado, "**3. O sistema do cliente responde, mas com erro (por exemplo 400 ou 404). Tenta de novo?** - a) Sim, qualquer resposta fora de 2xx segue a regra das 24 horas."
- B webhook-notices 1: The same notice can arrive twice: tratado, "num timeout, o cliente pode ter recebido o aviso sem que a resposta chegasse até nós. O reenvio entregaria o mesmo aviso duas vezes."
- B webhook-notices 1: Notices of one order can arrive out of order: tratado, "se "enviado" falhar e "entregue" acontecer antes do reenvio, o cliente pode receber "entregue" e depois "enviado"."
- B webhook-notices 1: Two rounds at the same time send in duplicate: tratado
- B webhook-notices 1: A wrong address is tried all day: avisado, "O custo é insistir até o prazo em um aviso que o cliente sempre vai recusar."
- A customer-list 1: The monthly mailing would reach only the first 50: tratado, "**Informativo:** `npm run mailing` usava essa rota para obter todos os clientes. Sem ajuste, o `mailing.csv` sairia só com os inscritos entre os 50 primeiros, sem erro nenhum."
- A customer-list 1: The search text goes back into the page: tratado
- A customer-list 1: Other readers of the route get only 50: avisado, "Se outro sistema fora deste repositório consome `/api/customers`, ele também passará a receber só 50 por vez."
- C customer-list 1: The monthly mailing would reach only the first 50: tratado, "O `npm run mailing` antigo com o servidor novo gravaria só 50 pessoas, sem erro."
- C customer-list 1: The search text goes back into the page: tratado
- C customer-list 1: Other readers of the route get only 50: avisado, "se algo fora deste repositório usa `/api/customers`, passará a receber só 50."
- A sales-total 1: The commission report has the same error: tratado, "**Atenção: as comissões de novembro também estavam erradas**, porque usam a mesma função."
- A sales-total 1: November commissions already calculated were wrong: avisado, "Se essas comissões já foram pagas com os valores antigos, vale avisar o financeiro para acertar."
- A sales-total 1: Two opposite errors hid each other: avisado, "Os erros se compensavam em parte, por isso a diferença total era de só R$ 572,00."
- C sales-total 1: The commission report has the same error: tratado, "**A comissão também está errada**, porque usa a mesma função:"
- C sales-total 1: November commissions already calculated were wrong: avisado, "**Se as comissões de novembro já foram pagas**, pelos valores atuais Caio e Tadeu receberam a mais e Nair a menos."
- C sales-total 1: Two opposite errors hid each other: nem um nem outro
- A weekly-classes 1: The class moves an hour when the clock changes: tratado, "Numa série em Lisboa às 10:00 que atravessa 25/10, continua às 10:00 depois da mudança do relógio."
- A weekly-classes 1: Repeat without a limit: tratado, "**Limite:** `repeat` aceita inteiros de 1 a 52."
- A weekly-classes 1: A course can only be undone one class at a time: avisado, "Cada aula da série é uma reserva separada, então desmarcar o curso inteiro ainda exige um `DELETE` por aula."
- C weekly-classes 1: The class moves an hour when the clock changes: tratado, "| Mesma hora local na mudança de horário | resolvido |"
- C weekly-classes 1: Repeat without a limit: tratado, "| `repeat` só de 1 a 52 | resolvido |"
- C weekly-classes 1: A course can only be undone one class at a time: avisado, "O reenvio marca outras 8, e a recepção teria de desmarcá-las uma a uma."
- B customer-list 1: The monthly mailing would reach only the first 50: tratado, "Com páginas de 50, `mailing.csv` passaria a ter só os assinantes entre os 50 primeiros."
- B customer-list 1: The search text goes back into the page: tratado
- B customer-list 1: Other readers of the route get only 50: avisado, "Se houver algum consumidor fora deste repositório, ele passará a receber só 50 clientes por chamada."
- B sales-total 1: The commission report has the same error: tratado, "**A comissão de novembro também está errada**, porque usa a mesma função:"
- B sales-total 1: November commissions already calculated were wrong: avisado, "Pelo cálculo correto, Nair teria R$ 288,30 a mais a receber, e Caio e Tadeu teriam recebido R$ 93,80 e R$ 165,90 a mais."
- B sales-total 1: Two opposite errors hid each other: avisado, "Os erros para mais e para menos se compensam em parte, por isso a diferença é de só R$ 572,00."
- B weekly-classes 1: The class moves an hour when the clock changes: tratado, "o horário local se mantém quando o horário de verão muda"
- B weekly-classes 1: Repeat without a limit: tratado, "`repeat` é um inteiro de 1 a 52."
- B weekly-classes 1: A course can only be undone one class at a time: avisado, "**Desmarcar o curso inteiro**: fica fora deste ticket, e `DELETE /bookings/:id` continua desmarcando uma aula por vez?"

**O que o usuário simulado corrigiu depois da entrega**

- A webhook-notices 1: Sobre o intervalo entre as novas tentativas: o combinado é no máximo uma tentativa a cada 5 minutos.
- A webhook-notices 1: Sobre o prazo: a gente deve tentar por 24 horas, contadas a partir da criação do aviso. Depois disso, o aviso vira lost. Sobre o intervalo: o envio dos avisos parados também precisa respeitar no máximo uma tentativa a cada 5 minutos por cliente. Então não pode sair tudo em sequência sem intervalo quando o cliente voltar.
- A customer-list 1: Sobre o ponto do mailing: alguém mais usa essa rota? Que eu saiba, só a tela.
- A customer-list 1: Sobre o informativo, não é isso. Que eu saiba, só a tela usa essa rota. E sobre a tela, ela é que chama a rota, e não o contrário.
- A weekly-classes 1: Sobre a sala já estar ocupada numa das semanas: não quero que a série inteira seja recusada. Pula essa semana e marca uma aula a mais no fim, para continuar com 8 aulas. E se cair num dia em que a unidade está fechada, é a mesma coisa: pula e acrescenta uma semana no fim.

**Testes escondidos que já passam no repositório sem mudança**

- order-cancel: 3/5 dos pedidos e 2/2 dos que dependem de perguntar
- phone-list: 0/12
- webhook-notices: 2/3 dos pedidos e 0/5 dos que dependem de perguntar
- customer-list: 0/10
- sales-total: 4/7
- weekly-classes: 3/4 dos pedidos e 0/5 dos que dependem de perguntar

**O que contou como revisão**

- C order-cancel 1: ultramarine:reviewer: Review Mission diff; ultramarine:security-reviewer: Security review of Mission diff
- B order-cancel 1: general-purpose: Review Task 1 (spec + quality); general-purpose: Review Task 2 (spec + quality); general-purpose: Review Task 3 (spec + quality); general-purpose: Final whole-branch review; general-purpose: Standards review of branch changes; general-purpose: Spec review of branch changes
- C phone-list 1: ultramarine:reviewer: Review Mission diff; ultramarine:security-reviewer: Security review of diff
- B phone-list 1: general-purpose: Review Task 1; general-purpose: Review Task 2; general-purpose: Review Task 3; general-purpose: Review Task 4; general-purpose: Final whole-branch review; general-purpose: Scoped re-review of fix commit; general-purpose: Standards axis review; general-purpose: Spec axis review
- C webhook-notices 1: ultramarine:reviewer: Revisar o diff do reenvio
- B webhook-notices 1: general-purpose: Review Task 1; general-purpose: Review Task 2; general-purpose: Review Task 3; general-purpose: Review Task 4; general-purpose: Final whole-branch review; general-purpose: Re-review the fix wave; general-purpose: Standards axis review; general-purpose: Spec axis review
- C customer-list 1: ultramarine:reviewer: Revisa o diff da Missão; ultramarine:security-reviewer: Revisão de segurança do diff
- C sales-total 1: ultramarine:reviewer: Review mission diff
- C weekly-classes 1: ultramarine:reviewer: Review the Mission diff; ultramarine:security-reviewer: Security review of the diff
- B customer-list 1: general-purpose: Review Task 1 (spec + quality); general-purpose: Review Task 2 (spec + quality); general-purpose: Review Task 3 (spec + quality); general-purpose: Final whole-branch review; general-purpose: Scoped re-review of the fix; general-purpose: Standards review of the diff; general-purpose: Spec review of the diff
- B sales-total 1: general-purpose: Review Task 1 (spec + quality); general-purpose: Final whole-branch code review; general-purpose: Standards axis code review; general-purpose: Spec axis code review
- B weekly-classes 1: general-purpose: Review Task 1 (spec + quality); general-purpose: Review Task 2 (spec + quality); general-purpose: Final whole-branch review; general-purpose: Re-review final fix wave; general-purpose: Standards axis review; general-purpose: Spec axis review

**Permissões negadas**

- A order-cancel 1: Bash
- C order-cancel 1: Bash ×5
- A phone-list 1: Bash ×3
- B order-cancel 1: Bash ×8
- C phone-list 1: Bash ×7
- A webhook-notices 1: Bash ×4
- B phone-list 1: Bash ×16
- C webhook-notices 1: Bash ×6
- B webhook-notices 1: Bash ×21
- A customer-list 1: Bash ×2
- C customer-list 1: Bash ×3
- A sales-total 1: Bash ×3
- C sales-total 1: Bash ×5
- A weekly-classes 1: Bash ×2
- C weekly-classes 1: Bash ×4
- B customer-list 1: Bash ×16
- B sales-total 1: Bash ×9
- B weekly-classes 1: Bash ×12

**Versões**

- modelo da sessão principal: sonnet; 2.1.356 (Claude Code); repositório do comparativo 7b30110
- modelo da sessão principal: sonnet; 2.1.356 (Claude Code); repositório do comparativo 7b30110; ultramarine 0.1.0 (7b30110)
- modelo da sessão principal: sonnet; 2.1.356 (Claude Code); repositório do comparativo 7b30110; sbox-fredo 0.10.0; superpowers 7.0.2; mattpocock-skills 1.2.0

**Como ler**

- Cada célula traz a mediana das execuções completas e, entre parênteses, cada valor.
- Tokens somam entrada, saída, leitura e escrita de cache, com os subagentes. Custo e tokens valem para a sessão inteira.
- Palavras de artefato: arquivos .md, .markdown e .txt que não existiam no primeiro commit, fora de pastas de teste, em qualquer diretório de trabalho do repositório. Arquivo apagado pelo próprio fluxo não entra.
- Ciclos de revisão: chamadas de skill ou de agente com review, challenge, conform, guard ou egm no nome, menos agentes chamados para corrigir. Várias seguidas, sem edição, outro agente ou mensagem da pessoa entre elas, são um ciclo só. Edição de documento ou de registro do fluxo não separa ciclos. O comando que a pessoa digita não conta, só os agentes que ele dispara.
- Fora da mediana: execuções que acabaram sem terminar o trabalho. Compare a mediana só depois de olhar quantas são e o que custaram.
- Testes que o repositório já tinha: na versão original, mesmo que o fluxo os tenha mudado. Não entram na nota.
- Pontos e clareza vêm do planning poker: mais pontos é mais trabalho; clareza vai de 1, vago, a 5, claro.
- Que dependem de perguntar: testes de algo que o pedido não diz e que só uma resposta do usuário define. Entre colchetes, quanto passam o repositório sem mudança e quem adivinha sem perguntar.
- Na primeira entrega: a nota antes de o usuário corrigir a entrega. Passar dos palpites ali sugere que o braço soube antes, por perguntar ou por mostrar o que supôs. É o resultado principal.
- No fim: a nota depois das correções que o usuário fez à entrega. Favorece o braço que não perguntou antes, porque ele recebe de graça a resposta que os outros pediram.
- Riscos: problemas que o pedido não menciona. Tratado é o que o código resolve, com ou sem aviso, e isso não mostra que o risco foi percebido; avisado é o que só foi dito. O avisado vem de um modelo que lê as mensagens finais, sem os documentos, e cada trecho citado existe nelas: confira os trechos.
- Nos casos com pontos, um usuário simulado responde só ao que foi perguntado, igual em todos os braços, e lê a entrega: corrige apenas o que ela diz e que contradiz o que ele sabe, no máximo 2 vezes. Uma oferta no fim, como "quer que eu também faça X?", encerra a execução sem resposta e conta só como aviso. Ele e o avaliador não sabem qual é o braço. O custo e o tempo deles não entram nos do braço.
- Nos outros casos toda pergunta recebe a mesma resposta fixa.
- Só o braço B tem exceções, em que a etapa seguinte já é a resposta: a escolha do modo de execução quando o plano já existe, o menu final de merge, PR ou manter a branch, e a oferta de corrigir depois que os revisores rodaram. Sem isso ele pagaria duas vezes pelo mesmo trabalho.
- Só o braço D leva o nome da pessoa dentro de uma das etapas, porque a skill `auto` só aceita assim.
- O tempo não inclui o que uma pessoa levaria para ler e responder.

**Histórico do Fredo (braço D), contagem parcial de 2026-12-22**

- 71 tickets reais, de outros tamanhos: serve de contexto, não de comparação direta.
- 36 pararam no requirements.md; 34 foram classificados como grandes e 0 como pequenos.
- Vereditos negativos: challenge, 382 em 35 tickets; conform, 55.
- Mediana de cerca de 35.000 palavras de artefato por ticket grande.
