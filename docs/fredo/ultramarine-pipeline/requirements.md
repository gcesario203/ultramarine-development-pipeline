Fredo-versão: 0.10.0
Harness: claude-code
Modelo: claude-opus-5-6
Revisão: 1

# Pipeline Ultramarine

## Problema

O Fredo funciona bem na sabatina (`ask`) e mal no resto: skills rígidas, ciclos longos de revisão e sessões grandes para problemas pequenos. Contagem parcial de 2026-12-22, em 71 tickets únicos (duas pastas de worktrees não terminaram a varredura):

- 36 pararam no `requirements.md`.
- 34 têm tamanho "grande"; nenhum "pequeno" foi encontrado.
- O `challenge` somou 382 vereditos negativos em 35 tickets; o `conform`, 55.
- A mediana de artefato por ticket "grande" é de cerca de 35 mil palavras.

O Ultramarine substitui esse fluxo por skills próprias, guiadas pela doutrina Teórico e Prático. Termos em `CONTEXT.md`; decisões de estrutura em `docs/adr/0001` e `docs/adr/0002`.

## Decisões (uma por linha, com a resposta do usuário)

- Q1 — Slug `ultramarine-pipeline`; o Fredo serve só para esta sabatina — sim
- Q2 — Plugin do Claude Code, para o autor primeiro e o time depois; sem outros harnesses agora — sim
- Q3 — Níveis Patrulha, Missão e Campanha; começa no menor e sobe só com motivo declarado; dinheiro, autenticação, dados pessoais e migração são no mínimo Missão — sim; a parte do dinheiro foi restringida na Q25
- Q4 — No máximo uma revisão do plano e uma rodada de correção após o code review; só bloqueia erro real, risco de segurança ou requisito descumprido — sim
- Q5 — Autônomo: código, testes, commits em branch própria, review e correções. Sempre humano: merge, deploy, publicação, migração em banco compartilhado, exclusão de dados e mudança de escopo. Push e PR são autorizados junto com o Visto do plano — sim
- Q6 — Uma entrada, 5 skills de fase, 3 skills avulsas (`security-guard`, `system-design`, `ui-ux-handler`) e Guias sob demanda — sim
- Q7 — Modelo forte no planejamento e na revisão, menor em tarefa bem especificada, médio quando exige julgamento; configurável e registrado por Missão — sim
- Q8 — Até 3 Lições por Missão; skill nova só após 2 ocorrências, em `.claude/skills/` do projeto e com Visto; skill sem uso é aposentada — sim
- Q9 — Skills e prompts entre agentes em inglês; conversa e documentos de aprovação no idioma do usuário — sim
- Q10 — Fluxo principal e poucos Guias primeiro, com teste antes do resto — sim; depois da Q22, vale como ordem de construção, não como limite da entrega
- Q11 — Um arquivo por Missão em `docs/ultramarine/missions/<data>-<slug>.md`: cabeçalho, definições, plano, Visto, resultado e diário; a Campanha tem só um índice — sim
- Q12 — O agente descobre os fatos e o humano responde e valida; mapa curto em `docs/ultramarine/recon.md`; banco só leitura e com autorização — sim; a skill de reconhecimento foi fundida na `intermission` na Q39, aprovado pelo usuário em 2026-12-25 (nome não informado)
- Q13 — Sabatina: Patrulha até 1 pergunta; quando a resposta depende do que só o usuário sabe e o repositório não resolve, lê antes e pergunta numa lista curta, até 3; Missão até 2 rodadas de 5; Campanha até 3 rodadas; dúvida restante vira suposição aprovada no Visto — sim; a parte da Patrulha foi mudada na Q35, aprovado pelo usuário em 2026-12-24 (nome não informado)
- Q14 — Chapter para 4 ou mais tarefas com pelo menos 2 independentes, até 3 agentes simultâneos; individual nos demais casos; escolha junto do Visto; mudado na Q57 — sim
- Q15 — Um revisor com contexto limpo no fim da Missão; revisor de segurança só com dinheiro, autenticação, dados pessoais, upload ou endpoint exposto — sim
- Q16 — Duas falhas seguidas exigem causa e permitem uma mudança de rota no escopo aprovado; se falhar de novo, volta ao humano — sim
- Q17 — Lições em `docs/ultramarine/lessons.md`, até 30 por projeto; as universais viram proposta para os Guias, sem dado de cliente — sim
- Q18 — Hook bloqueia as ações que exigem humano; reconhece só padrões conhecidos e não substitui permissões restritas — sim
- Q19 — Metas medidas nas 5 primeiras Missões reais, incluindo defeitos achados depois da entrega — sim
- Q20 — Sem ticket piloto; comparativo entre (A) Claude sem plugin, (B) `ask`, `writing-plans`, `tdd` ou `subagent-driven-development` e `code-review` do mattpocock, (C) Ultramarine e (D) Fredo completo, este pelo histórico e com 1 caso ao vivo; B é a referência principal — proposto pelo usuário, sim
- Q21 — Vitória: igualar ou superar B nos testes escondidos e gastar menos tokens; perder para A no ajuste pequeno indica Patrulha pesada demais — sim
- Q22 — Entrega: junto — o usuário prefere uma entrega única — (nome não informado)
- Q23 — RF-1 a RF-10 e RNF-1 a RNF-4 — confirmados em bloco
- Q24 — RF-11 a RF-14 e ordem de construção (fluxo principal, comparativo, depois skills avulsas e Guias) — confirmados em bloco
- Q25 — 2026-12-22: o piso de Missão por dinheiro vale quando a mudança afeta como ele é calculado, cobrado, movido ou guardado, não quando só muda a exibição — aprovado pelo usuário (nome não informado). Motivo: no caso `small` do comparativo, um pedido que só mudava a exibição de um preço passou pelas cinco fases; foi uma única execução, com 1,2 milhão de tokens, quase todos de leitura de cache. Arredondar, converter moeda, ocultar ou somar valores conta como cálculo — confirmado pelo usuário em 2026-12-22 (nome não informado). Detalhe do controlador, ainda não confirmado pelo usuário: antes de mudar, verifica-se quem usa o valor exibido, e o piso vale se ele alimenta um cálculo ou é guardado; se o código não responde, pergunta-se ao usuário
- Q26 — 2026-12-22: Intermissão antes do Reconhecimento: por heurísticas, um pedido claro vai direto para Execução, revisão e Finalização, com um único Visto; com decisão em aberto, segue o fluxo completo — proposto e aprovado pelo usuário (nome não informado)
- Q27 — 2026-12-22: casos novos do comparativo, dimensionados por planning poker com 3 juniores, 2 plenos e 1 sênior simulados, em vez de fácil, médio e difícil — proposto e aprovado pelo usuário (nome não informado)
- Q28 — 2026-12-22: nos casos novos, um usuário simulado responde às perguntas a partir de fatos escritos antes, um avaliador confere os riscos avisados, e o resultado principal é a primeira entrega, antes das correções desse usuário. Os prompts dos dois ficam em português, como exceção ao RNF-2, porque simulam uma pessoa que fala português e traduzi-los mudaria a medição — decisão de quem coordenou o trabalho, registrada depois da revisão da branch, cuja correção o usuário autorizou (nome não informado)
- Q29 — 2026-12-22: o caso ao vivo com o Fredo completo, braço D da Q20, foi dispensado; B continua a referência principal — aprovado pelo usuário (nome não informado)
- Q30 — 2026-12-23, versão 1.1.0: Guias novos de dependências e de leitura cara (cache, réplica e CQRS); `code-design` ganha níveis de domínio e pastas por assunto, só no que for novo: projeto existente mantém a estrutura — proposto e aprovado pelo usuário (nome não informado); a pasta de Guias deixou de existir na Q40
- Q31 — 2026-12-23, versão 1.1.0: personagens só na conversa: Guilliman é a voz da sessão principal, `reviewer` é o Bibliotecário, os agentes de segurança são o Capelão e os Guias são o Codex; o Visto continua só do usuário, documentos seguem em linguagem normal e "sem roleplay" desliga — aprovado pelo usuário (nome não informado)
- Q32 — 2026-12-23, versão 1.1.0: Missão ou Campanha nova abre com o desenho do arquivo enviado pelo usuário e o nome ULTRAMARINE; Patrulha e retomada não mostram — aprovado pelo usuário (nome não informado)
- Q33 — 2026-12-23, versão 1.1.1: um fato que só o usuário sabe não recebe valor recomendado nem é respondido pelo "sim" a tudo; a sabatina pergunta o que já foi combinado ou enviado fora do repositório; o plano de uma tela nova usa as decisões do `ui-ux-handler`; uma correção pequena que muda um critério de uma Missão fechada entra no Log dela — correções pedidas pelo usuário (nome não informado); texto de RF-3/C1 redigido pelo agente, a confirmar pelo usuário
- Q34 — 2026-12-23, versão 1.1.2: a Intermissão pergunta o que está em aberto antes de escrever o plano e, com as respostas, segue pela rota direta; o fluxo completo fica para quando não dá para saber o resultado ou cabe mais de uma área; um pedido pequeno e claro, em que tudo tem padrão seguro, não é interrompido: as escolhas vêm no topo do pedido de Visto — aprovado pelo usuário (nome não informado); texto de RF-15/C1, C2, C4 e C5, de RF-2/C1, de RF-4/C3 e da contagem de rodadas em RF-3/C1 redigido pelo agente, a confirmar pelo usuário; o "não dá para saber o resultado" foi precisado na Q57, que também define a área
- Q35 — 2026-12-24, versão 1.1.3: na Patrulha, lê-se antes o código e os documentos do pedido; até 1 pergunta, mas quando a resposta depende do que só o usuário sabe e o repositório não resolve, uma lista curta de até 3, e espera-se a resposta antes de responder; a resposta marca o que se apoia num fato que ninguém deu ou num "sim" puro; rascunhos só na pasta temporária do sistema, apagados no fim, e a resposta diz o que sobrou ou que nada sobrou. As regras de como perguntar ficam numa seção de `questions.md`, "How to ask", citada pela Patrulha, pela Campanha, pelo `recon`, pelo `system-design` e pelo `execute` (que pergunta assim a escolha que surge na execução); o resto do arquivo vale só numa Missão. Numa escolha do negócio ou num fato, a pessoa diz primeiro o que sabe, com as próprias palavras, e a recomendação vem depois, como o que será feito se ela não souber; só a escolha técnica mantém opções e recomendação; um número, prazo ou limite que o usuário pode dizer é fato, sem valor recomendado, mesmo sendo regra do negócio. Um "sim" fecha a escolha técnica, não responde fato e, numa escolha do negócio, só deixa seguir com a recomendação: ela vira `Decision: (yes only)` e aparece no topo do pedido de Visto, como `(yes only)`, ao lado de `(new)`; o limite de cada skill sobe de 1.000 para 1.500 palavras (RNF-4) — aprovado pelo usuário em 2026-12-24 (nome não informado); numa revisão, ver Q54; completada na Q69
- Q36 — 2026-12-25, versão 1.2.0: antes de agir, cada nível (Patrulha, Missão, Campanha) mostra as premissas de negócio em que vai se apoiar, numa lista curta que o usuário corrige; na Patrulha de uma pergunta de uma linha continua valendo no máximo 1 pergunta, não um questionário de premissas. Motivo: as sessões medidas em que a lista apareceu receberam correções que mudaram o resultado; as sem ela, não — aprovado pelo usuário em 2026-12-25 (nome não informado); na primeira mensagem de uma revisão, ver Q54
- Q37 — 2026-12-25, versão 1.2.0: pergunta cuja resposta é do usuário vai aberta primeiro; a recomendação que vem depois nunca oferece um padrão que jogue fora informação de que ele pode precisar (por exemplo, mostrar um valor arredondado ou truncado quando daria para mostrá-lo como veio) — aprovado pelo usuário em 2026-12-25 (nome não informado); complementa a Q33 e a Q35
- Q38 — 2026-12-25, versão 1.2.0: a revisão de um trabalho contra um pedido escrito (issue, ticket, especificação) lê o pedido e o trabalho, lista o que o pedido deixa em aberto como premissas, pergunta e espera antes do veredito; a saída "e o repositório não resolve" da Q35 não vale na revisão — aprovado pelo usuário em 2026-12-25 (nome não informado); a ordem da revisão foi mudada na Q54
- Q39 — 2026-12-25, versão 1.2.0: `recon` funde-se na `intermission`, que escreve ou atualiza o mapa `docs/ultramarine/recon.md`; o arquivo continua o mesmo — aprovado pelo usuário em 2026-12-25 (nome não informado); muda a Q12 (a skill de reconhecimento) e as menções ao `recon` na Q35
- Q40 — 2026-12-25, versão 1.2.0: a pasta solta de Guias (`references/guides/` e o `INDEX.md`) deixa de existir e cada Guia vai para a peça que roda quando o assunto aparece. Os sete de arquitetura (`code-design`, `hexagonal`, `modularization`, `integrations`, `saga`, `outbox`, `expensive-reads`) viram referências do `system-design`, lidas quando casam com a escolha; três viram regra de uma linha do `plan`: prova (`testing`), dependências (`dependencies`) e repetição (`idempotency-and-locks`, que o revisor de segurança também confere no piso de risco); três viram uma linha onde o assunto acontece: método (`development-driver`) na `intermission`, logs e métricas (`observability`) no `plan` e ramos e versões (`git-flow`) no `finish`. Muda a Q10, a Q30 e o RF-14 (Guias lidos sob demanda de um índice) — aprovado pelo usuário em 2026-12-25 (nome não informado); na revisão de código da 1.2.0, a regra de método passou para as Regras do `plan`, e a `intermission` aponta para ela
- Q41 — 2026-12-25, versão 1.2.0: toda escolha técnica com alternativas reais vira uma linha do arquivo da Missão antes do Visto: a escolha, a alternativa mais simples deixada de lado, o custo e o sinal para mudar — aprovado pelo usuário em 2026-12-25 (nome não informado); o custo ganhou unidade na Q55
- Q42 — 2026-12-25, versão 1.2.0: o `system-design` roda dentro de uma Missão, depois das perguntas e antes do plano, quando a Missão cria um serviço ou módulo novo ou muda como as partes se ligam (mudar só um campo não conta); o resultado vai para o arquivo da Missão e para o Visto, e só vira ADR se o usuário pedir — aprovado pelo usuário em 2026-12-25 (nome não informado)
- Q43 — 2026-12-25, versão 1.2.0: o `security-guard` roda dentro de uma Missão que toca o piso de risco (autenticação, dinheiro, dados pessoais, migração), na parte que a Missão vai mudar, antes do plano; uma Missão pequena nesse piso mantém o `security-guard` e o revisor de segurança — aprovado pelo usuário em 2026-12-25 (nome não informado)
- Q44 — 2026-12-25, versão 1.2.0: o `reviewer` roda em `sonnet` e, para cada critério, nomeia o teste que o prova; critério sem esse teste, ou com achado contra ele, é BLOCKER, nunca NOTE. Motivo: em sessões medidas do plugin, a revisão geral no Opus custou caro e não mudou o resultado — aprovado pelo usuário em 2026-12-25 (nome não informado)
- Q45 — 2026-12-25, versão 1.2.0: o arquivo da Missão e o plano são proporcionais: Missão pequena leva só premissas, decisões, critérios e tarefas, cerca de 600 palavras no máximo; a grande mantém a forma de hoje — aprovado pelo usuário em 2026-12-25 (nome não informado); muda a medida do RNF-1 só para a Missão pequena
- Q46 — 2026-12-25, versão 1.2.0: `hooks/guard.mjs` deixa de bloquear a remoção do rascunho da própria sessão na pasta temporária do sistema (`rm -rf`, `git worktree remove`) e as operações só de leitura; o resto que bloqueia hoje continua bloqueado — aprovado pelo usuário em 2026-12-25 (nome não informado)
- Q47 — 2026-12-25, versão 1.2.0: os comandos do próprio plugin são simples e literais, sem variável de shell em volta de `mission.mjs` nem `sed -i` no arquivo da Missão; o estado da Missão muda por um comando do `mission.mjs` — aprovado pelo usuário em 2026-12-25 (nome não informado)
- Q48 — 2026-12-25, versão 1.2.0: ficam como estão o `ultramarine:security-reviewer` e o Visto — aprovado pelo usuário em 2026-12-25 (nome não informado)
- Q49 — 2026-12-25, versão 1.2.0: dentro de uma Missão, o `system-design` não faz rodada própria de perguntas (um número que falta vira premissa), não pede aprovação nem nome (o Visto cobre), nunca chama o `start` e volta ao fluxo antes do plano; seus riscos viram critérios, como os do `security-guard`, que dentro de uma Missão não oferece correção pelo `start`. Uma chamada nova a um sistema que o projeto não controla conta como mudar como as partes se ligam — aprovado pelo usuário em 2026-12-25 (nome não informado); complementa a Q42 e a Q43; o que vira critério foi limitado na Q56
- Q50 — 2026-12-25, versão 1.2.0: critério que a definição deixa provar por observação ou verificação manual não é BLOCKER por não ter teste; o revisor confere se ele diz os passos e o que se vê, e a falta disso é NOTE. Critério que um teste pode provar continua BLOCKER sem esse teste, e teste que passaria sem o comportamento nunca é NOTE — aprovado pelo usuário em 2026-12-25 (nome não informado); muda a Q44
- Q51 — 2026-12-25, versão 1.2.0: o comando `state` do `mission.mjs` recusa `approved`, que só o `approve` grava depois do Visto, e só aceita `executing` a partir de `approved` ou `executing` — aprovado pelo usuário em 2026-12-25 (nome não informado); complementa a Q47 e a Q48; a regra de `done` e `partial` foi completada na Q58
- Q52 — 2026-12-25, versão 1.2.0: mesmo na pasta temporária, o `guard.mjs` pede autorização para apagar um alvo que é, contém ou fica dentro de uma pasta com `.git` (um worktree ou um clone); `git worktree remove` continua liberado ali, fora do repositório da sessão — aprovado pelo usuário em 2026-12-25 (nome não informado); muda a Q46
- Q53 — 2026-12-25, versão 1.2.0: as premissas mostradas ao usuário são só de negócio; escolha técnica com alternativa real vira linha de decisão do arquivo da Missão, não premissa — aprovado pelo usuário em 2026-12-25 (nome não informado); complementa a Q36 e a Q41
- Q54 — 2026-12-25, versão 1.2.1: uma revisão faz primeiro as suas perguntas em aberto, sozinhas, sem veredito e sem itens presumidos na mesma mensagem; sem nada em aberto, o veredito sai direto; o veredito, depois das respostas, também não traz lista de premissas: pergunta sem resposta é feita de novo ou marcada como "não revisado", nunca presumida — aprovado pelo usuário em 2026-12-25 (nome não informado), o veredito sem premissas em 2026-12-26; muda a Q38; a ordem dos achados na Q64
- Q55 — 2026-12-25, versão 1.2.1: o custo de uma decisão técnica é dito na unidade do requisito que ela toca (latência, memória, vazão, tamanho), estimado ou medido, ao lado do número do usuário, se ele deu um; a decisão que não toca nenhum requisito assim diz o custo em palavras, sem número inventado; um número de desempenho ganha um critério com teste nesse tamanho, ou no maior que a máquina consegue rodar, com o motivo — aprovado pelo usuário em 2026-12-25 (nome não informado), a regra sem número em 2026-12-26; a prova no repositório na Q60
- Q56 — 2026-12-25, versão 1.2.1: dentro de uma Missão, só um achado do `security-guard` que deixaria o dinheiro errado, vazaria dado, contornaria um acesso ou perderia dado vira critério; os demais viram notas em Assumptions — aprovado pelo usuário em 2026-12-25 (nome não informado); muda a Q49 só nesse ponto; a proteção que pode recusar quem usa hoje na Q65
- Q57 — 2026-12-25, versão 1.2.1: contrato, especificação ou issue não conta como "resultado que não dá para dizer", a menos que uma resposta ainda não consiga resolver; o que nomeia rotas, arquivos ou módulos também define a área; `chapter` só com 8 ou mais tarefas, ao menos 3 independentes e sem arquivo em comum — aprovado pelo usuário em 2026-12-25 (nome não informado); precisa a Q34; muda a Q14
- Q58 — 2026-12-25, versão 1.2.1: o `state` só grava `done` ou `partial` a partir de `executing`, de `stopped` (as skills exigem a aceitação nomeada no Log antes de fechar uma Missão parada), ou de um estado já fechado; nunca a partir de `draft` ou `approved` — aprovado pelo usuário em 2026-12-25 (nome não informado); completa a Q51
- Q59 — 2026-12-27, versão 1.2.2: antes das Lições, o `finish` atualiza o README do projeto, na língua dele (na do usuário, se o README for novo) e em poucas linhas, com o que a Missão deixa: o que mudou para quem usa e como usar, só o que o Result mostra como resolvido (critério parcial ou que falhou aparece como pendente ou fica de fora); cada limite de tamanho, tempo ou taxa, com o número do Result e o teste ou script do repositório que o mediu, e qualquer outro limite dito como não medido; cada linha `Technical decision:` que continua valendo, com a escolha, o custo medido no Result ou, sem medição, o da própria linha, e quando mudar. Escreve só a partir do arquivo da Missão e do código, e mexe só nessas linhas, sem reescrever o resto do README; Missão que não deixa nada disso não escreve nada, e `README.md` só é criado quando há o que escrever. O README vai no commit da Missão, e o relatório diz se ele mudou. ADR só se o usuário pedir, pelo `system-design` (Q42). Uma medição feita fora do repositório não entra no README como medida: o limite aparece como não medido. Motivo: nas sessões medidas da 1.2.1, as decisões e as medições ficaram só no arquivo da Missão, que quem mantém o código não abre — aprovado pelo usuário em 2026-12-27 (nome não informado)
- Q60 — 2026-12-27, versão 1.2.2: o critério de desempenho da Q55 é provado por um teste ou script entregue no repositório, rodado no tamanho do critério; no Result, uma medição feita por arquivo fora do repositório pode ser relatada, mas deixa o critério `partial` — aprovado pelo usuário em 2026-12-27 (nome não informado); completa a Q55
- Q61 — 2026-12-27, versão 1.2.3: a recomendação é a opção que serve a quem usa o resultado e ao usuário que responde por ele, e o motivo diz o que ganham ou evitam; silêncio do contrato, da especificação ou do pedido nunca é o motivo; se a melhor opção custa mais, ela é recomendada assim mesmo, com o custo dito; a resposta sobre uma regra não derruba a recomendação sobre outra, a menos que a torne errada, e então a mudança é dita — aprovado pelo usuário em 2026-12-27 (nome não informado); completa a Q37; completada na Q67
- Q62 — 2026-12-27, versão 1.2.3: uma recomendação aceita é o mínimo, não o teto (um limite aceito é exato): o critério diz o que a pessoa consegue fazer com o resultado e inclui o que serve ao mesmo fim por pouco custo, cada acréscimo como `Decision: (new)`; uma capacidade nova continua sendo pergunta ou fica de fora; o plano escrito pela `intermission` também passa pelas Regras do `plan` — aprovado pelo usuário em 2026-12-27 (nome não informado)
- Q63 — 2026-12-27, versão 1.2.3: cada falha que a Missão cria ou muda tem, no critério, uma mensagem que diz o que houve, onde, com o trecho do que ela mandou que causou a falha, e o que é aceito ou o que fazer; nunca detalhes internos nem se a conta ou o dado de outra pessoa existe; a falha interna também fica registrada, exceção à regra de logs do `plan`; a pessoa pode rever o que mandou, menos um segredo, e um registro ou mensagem que outros leem não leva dado pessoal nem segredo — aprovado pelo usuário em 2026-12-27 (nome não informado); completada na Q68
- Q64 — 2026-12-27, versão 1.2.3: uma revisão separa o que bloqueia o merge (quebra o que foi pedido, deixa o dinheiro errado, deixa alguém passar por um acesso, perde ou expõe dado, ou impede alguém de usar o que usa hoje), com o dano, do que pode esperar, com o motivo, do mais grave ao menos grave; teste que falta ou é fraco pode esperar, a menos que seja o que foi pedido; se nada pode esperar, a revisão diz isso — aprovado pelo usuário em 2026-12-27 (nome não informado); completa a Q54; completada na Q66
- Q65 — 2026-12-27, versão 1.2.3: dentro de uma Missão, o achado do `security-guard` cuja correção pode recusar quem hoje alcança ou usa o que já existe (por endereço ou host, login, permissão ou taxa) não vira critério sozinho: é pergunta, só no fluxo completo e se ainda há rodada, ou `Decision: (new)` com quem seria recusado, o risco e a recomendação: fechar, do jeito que recusa menos gente, quando alguém alcança dado, dinheiro ou ação que não é seu; senão, deixar o acesso como está; recusar só entrada malformada ou hostil não conta, e regra de acesso já dita pelo usuário ou pelo projeto é aplicada — aprovado pelo usuário em 2026-12-27 (nome não informado); muda a Q56 só nesse ponto; o que se recomenda fechar na Q67
- Q66 — 2026-12-27, versão 1.2.4: cada achado de uma revisão, nos dois grupos, diz onde está (arquivo e função ou linha; se algo falta, onde deveria estar) e como ver o problema: a entrada ou os passos, o que acontece e o que deveria acontecer — aprovado pelo usuário em 2026-12-27 (nome não informado); completa a Q64
- Q67 — 2026-12-27, versão 1.2.4: uma correção preserva o que foi pedido antes dela: quando fechar uma brecha custaria algo que o usuário pediu, a recomendação mantém os dois em todo caso que os documentos e o código do projeto permitem, e deixa aberto só o caso raro, dizendo o que teria de acontecer para ele ocorrer e o dano que causaria; o caso comum nunca é sacrificado por um que alguém teria de montar de propósito, nem se restringe um formato que o projeto diz ser livre; o que só outro sistema ou equipe pode fechar é avisado, e só é construído se o usuário pedir; não é caso raro a falha por onde alguém alcança dado, dinheiro ou ação que não é seu, nem a brecha que, em uso normal, deixa o dinheiro errado ou perde dado: a recomendação é fechar, do jeito que menos custa ao que foi pedido; se o usuário ainda escolher fechar o resto, é construído; a regra vale também para as correções da Patrulha e para as brechas que o `plan` fecha, no lugar da exceção "a menos que desfaça o pedido": a brecha deixada aberta, ou fechada à custa de algo pedido, é `Decision: (new)`, com a consequência e o custo — aprovado pelo usuário em 2026-12-27 (nome não informado); completa a Q61 e muda a Q65 só no que se recomenda fechar; completada na Q71
- Q68 — 2026-12-27, versão 1.2.4: a mensagem de uma falha cita o trecho que a pessoa mandou e que a causou; só a linha, a coluna ou o campo não basta, e o teste do critério procura o trecho na mensagem; um segredo continua fora; se nada do que foi mandado causou a falha, nada é citado, e a mensagem diz o que falta, se algo falta; um trecho longo é encurtado — aprovado pelo usuário em 2026-12-27 (nome não informado); completa a Q63
- Q69 — 2026-12-27, versão 1.2.5: o fato sem o qual o resultado fica errado ou não funciona no uso normal, sem resposta, respondido só em parte ou nunca perguntado, é perguntado de novo no topo de cada pedido de Visto, de forma direta e só sobre o que falta, até o usuário responder ("não sei" é resposta) ou assinar sem responder; o valor dito junto com o nome é uma mudança: o plano é corrigido e o Visto, pedido de novo; o pedido diz o valor que será usado, que respeita o que ele já respondeu, e o que dá errado se for outro; a entrega funciona com esse valor, sem ficar para alguém configurar antes do primeiro uso, e avisa de novo, também quando a resposta foi "não sei"; só um segredo, ou um valor que aponta para uma conta, pessoa, e-mail ou endereço web reais e que nada do que foi lido informa, fica sem valor: o usuário ouve antes o que não vai funcionar até ser configurado, o resto funciona, e o segredo nunca é pedido na conversa; não ter certeza de outro valor não é esse caso — aprovado pelo usuário em 2026-12-27 (nome não informado); completa a Q35
- Q70 — 2026-12-28, versão 1.2.6: cada pedido de Visto, também numa Missão pequena, diz, nas palavras de quem usa o resultado, o que se poderia esperar e não virá: o que o arquivo põe fora do escopo, o que é lido ou decidido uma vez só e exige reiniciar ou um passo manual para mudar, o que acontece sem deixar registro, e quem ou o que é recusado quando falta algo; uma linha para cada, com o efeito, tão clara quanto no arquivo; o que ninguém perguntou e mudaria o resultado é `Decision: (new)`, no topo; fica fora o que o próprio pedido excluiu e o que ninguém esperaria — aprovado pelo usuário em 2026-12-28 (nome não informado)
- Q71 — 2026-12-28, versão 1.2.6: um limite é o que nenhum trabalho neste projeto pode fazer, custe o que custar; é dito uma vez, com o motivo, o que fica descoberto e quem poderia cobrir; se a resposta pede de novo, o plano não muda, nenhuma parte é acrescentada, nenhuma regra nova é lida nas palavras, e uma só pergunta resolve: seguir com o limite ou parar; uma parte que ajudaria outro sistema a cobrir é oferecida nessa pergunta e só é construída se o usuário escolher; a próxima resposta que aprova assina o plano, mesmo que peça de novo, e a que não aceita seguir sem isso para a Missão; o critério promete só o que pode ser feito, `authorizes:` nomeia o limite e a entrega repete o aviso — aprovado pelo usuário em 2026-12-28 (nome não informado); completa a Q67

## Requisitos funcionais (Histórias com Cenários)

RF-1 — Como dev, quero uma entrada única, para não escolher skill
- RF-1/C1 — Dado um ajuste pequeno e reversível Quando peço Então ele é feito sem arquivo criado pela pipeline
- RF-1/C2 — Dado um pedido que toca autenticação, dados pessoais ou migração, ou afeta como o dinheiro é calculado, cobrado, movido ou guardado (Q25) Quando peço Então vira no mínimo Missão, com o motivo na tela
- RF-1/C3 — Dado "Faça um CRM" Quando peço Então recebo a lista de Missões para aprovar, sem código escrito

RF-15 — Como dev, quero uma Intermissão, para um pedido claro não pagar o fluxo inteiro
- RF-15/C1 — Dada uma Missão com pedido claro, ou com as perguntas da Intermissão já respondidas, Quando ela termina Então recebo uma única mensagem com entendimento, critérios, suposições e riscos, com as escolhas de padrão seguro de um pedido pequeno no topo, marcadas como novas, e meu Visto leva direto à Execução
- RF-15/C2 — Dado um pedido cujo resultado não dá para saber, ou em que cabe mais de uma área, Quando a Intermissão termina Então o fluxo completo começa, com o motivo na tela
- RF-15/C3 — Dada uma Missão direta Quando surge na Execução uma decisão em aberto Então ela para e volta ao Planejamento, com novo Visto
- RF-15/C4 — Dado um pedido, mesmo vago, em uma única área conhecida, com algo em aberto sem padrão seguro Quando a Intermissão lê o pedido Então recebo uma única mensagem curta com até 5 perguntas, na ordem: regras e limites de negócio que ninguém disse, fatos que só eu tenho, quem mais é afetado; com o que será feito sem resposta e, à parte, as escolhas técnicas e o que será suposto, antes de existir plano ou arquivo da Missão
- RF-15/C5 — Dada uma escolha de negócio descoberta só no planejamento Quando recebo o pedido de Visto Então ela aparece no topo, marcada como nova

RF-2 — Como dev, quero Reconhecimento, para o agente conhecer o terreno
- RF-2/C1 — Dado um projeto sem mapa Quando inicio uma Missão Então `recon.md` é criado e pede minha confirmação; exceção: a rota direta (RF-15/C1), de um pedido claro ou, mesmo vago, com as perguntas da Intermissão já respondidas, não cria mapa
- RF-2/C2 — Dado um mapa existente Quando inicio outra Missão Então só a área tocada é conferida

RF-3 — Como dev, quero uma sabatina curta, para definir o que é resolver
- RF-3/C1 — Dada uma Missão Quando a sabatina ocorre Então há no máximo 2 rodadas de 5 perguntas, contando a da Intermissão e sem contar a confirmação do mapa; numa escolha do negócio, primeiro a pessoa diz o que sabe e a recomendação vem depois; um "sim" puro deixa a escolha como suposição, mostrada em destaque no pedido de Visto; um fato que só o usuário sabe é perguntado aberto, sem valor recomendado, e o "sim" a tudo não o responde — texto aprovado pelo usuário em 2026-12-24 (nome não informado)
- RF-3/C2 — Dada uma dúvida restante Quando o limite acaba Então ela aparece como suposição no Visto

RF-4 — Como responsável, quero aprovar o plano, para nada ser executado sem Visto
- RF-4/C1 — Dado um plano sem Visto Quando peço a execução Então ela não começa
- RF-4/C2 — Dado um plano aprovado Quando a Execução inicia Então o arquivo mostra nome, data, autorização e modo (individual ou Chapter)
- RF-4/C3 — Dado um plano bom com um Visto que não vale Quando a Execução o recusa Então o Planejamento mostra o plano como está, conta o código já escrito, se houver, e pede um novo Visto

RF-5 — Como dev, quero Execução autônoma e limitada, para não haver loop
- RF-5/C1 — Dadas duas falhas seguidas na tarefa Quando a única nova rota também falha Então a pipeline para e mostra o que tentou
- RF-5/C2 — Dada uma Missão terminada Quando leio o resultado Então cada critério está resolvido, parcial ou falhou, com evidência

RF-6 — Como dev, quero revisão com contexto limpo, para achar o que o autor não viu
- RF-6/C1 — Dada a Execução terminada Quando a revisão roda Então ela recebe só diff, critérios e decisões aceitas
- RF-6/C2 — Dado um bloqueio após uma rodada de correção Quando ele persiste Então a decisão vem para mim

RF-7 — Como responsável, quero bloqueio real de ação perigosa, para manter a disciplina
- RF-7/C1 — Dado merge, push forçado, deploy conhecido ou comando destrutivo Quando o agente tenta Então o hook barra e pede autorização

RF-8 — Como time, quero Lições reaproveitadas, para errar menos
- RF-8/C1 — Dada uma Missão encerrada Quando finaliza Então há de zero a 3 Lições com evidência
- RF-8/C2 — Dado um padrão repetido em 2 Missões Quando a segunda termina Então recebo proposta de skill, criada só com meu Visto

RF-9 — Como dev, quero Guias por gatilho, para ter protocolo sem peso
- RF-9/C1 — Dada uma integração sem idempotência documentada Quando o plano sai Então ele proíbe retry de escrita e prevê consulta de status e reconciliação
- RF-9/C2 — Dada uma Missão sem integração Quando o plano sai Então o Guia de integrações não foi lido

RF-10 — Como autor, quero o comparativo, para provar o ganho
- RF-10/C1 — Dados os casos (ajuste pequeno, `login-rate-limit` e integração com timeout ambíguo) e os braços Quando rodo Então recebo uma tabela com nota dos testes escondidos, tokens, custo, tempo e ciclos

### Acrescentados pela entrega única

RF-11 — Como dev, quero `security-guard`, para achar brechas cruzando frontend, backend e infraestrutura
- RF-11/C1 — Dado um projeto Quando rodo a auditoria Então recebo tabela priorizada com severidade, local, evidência, exploração, impacto e correção, sem alteração de código
- RF-11/C2 — Dada uma API que aceita `userId` de outro usuário e um frontend que esconde a ação Quando audito Então a falha é relatada com os dois lados citados
- RF-11/C3 — Dado um projeto sem frontend Quando audito Então os itens de frontend saem como não aplicáveis, sem achado inventado

RF-12 — Como dev, quero `system-design`, para escolher arquitetura do tamanho do problema
- RF-12/C1 — Dada uma POC de poucos usuários Quando desenho o sistema Então recebo diagrama C4 em Mermaid, a opção mais simples que atende e o sinal que justificaria evoluir
- RF-12/C2 — Dada uma escolha com alternativa defensável Quando ela é aprovada Então vira ADR com o que foi descartado e por quê

RF-13 — Como dev, quero `ui-ux-handler`, para revisar telas e o fluxo entre elas
- RF-13/C1 — Dadas uma ou mais telas Quando peço a análise Então cada problema cita tela, efeito no usuário e correção
- RF-13/C2 — Dado um projeto com padrão visual próprio Quando peço tela nova Então a proposta usa esse padrão e destaca qualquer exceção

RF-14 — Como dev, quero os demais Guias, para aplicar a experiência acumulada quando couber — onde cada Guia mora mudou na Q40
- RF-14/C1 — Dados os Guias code-design, development-driver, testes, git-flow, observabilidade, integrações, idempotência e locks, saga, outbox, hexagonal e modularização Quando abro qualquer um Então ele diz quando usar, quando não usar e como provar que funcionou
- RF-14/C2 — Dado um projeto em DDD com monolito modular Quando o plano sai Então ele propõe arquitetura hexagonal; em CRUD simples, propõe camadas

## Referências de tela

nenhuma

## Requisitos não funcionais (RNF-1, ...)

- RNF-1 — Mediana de até 1.500 palavras de artefato por Missão — a Missão pequena é proporcional na Q45
- RNF-2 — Skills e prompts entre agentes em inglês; conversa e documentos de aprovação no idioma do usuário, exceto os títulos de seção e as colunas do arquivo da Missão, que ficam em inglês
- RNF-3 — Texto próprio; ideia externa leva crédito
- RNF-4 — Cada skill com até 1.500 palavras e sem bloco comum repetido — o limite era 1.000; 1.500 aprovado pelo usuário em 2026-12-24 (nome não informado)

## Fora de escopo

- Suporte a OpenCode, Cursor e outros harnesses
- Merge, deploy e publicação sem autorização humana
- Meta de cobertura de código
- Migrar dossiês antigos do Fredo
- Repetir tickets reais já entregues: vem depois do comparativo, em cópia isolada, com tickets escolhidos pelo usuário

## Perguntas em aberto (deve ficar vazia)
