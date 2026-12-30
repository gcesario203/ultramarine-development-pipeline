---
level: mission
route: direct
models: no OpenCode, light deepseek-v4.1-flash, standard glm-5.3, strong kimi-k3.1-pro; nesta Missão, Opus 5.6
approved_by: Gabriel Cesario
approved_at: 2026-12-29
authorizes: commits em branch própria, push dela, abertura do PR, plugin ligado no OpenCode de D:\opencode, uso do Go nos testes sem limite e até US$ 16 da conta do Claude no comparativo; sem merge, publicação ou exclusão de dados
mode: individual
approved_plan: 525c81829001
state: done
---
# Ultramarine no OpenCode

## Problem / Out of scope

O Ultramarine só roda no Claude Code. O usuário quer torná-lo agnóstico a modelo e a ambiente, começando pelo OpenCode, com os modelos da assinatura Go.

Fora:

- Outros ambientes (Codex, Cursor) e uma camada genérica para eles: vêm depois do OpenCode.
- Desenho de abertura no OpenCode. A frase de abertura e os apelidos continuam.
- Comparativo completo no OpenCode: medimos dois casos, uma execução de cada lado. É indício, não prova de qualidade.
- OpenCode 1.x: os plugins dele são incompatíveis com os da versão 2.
- Publicação no npm: a instalação é pela pasta clonada.

## Criteria

| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | No OpenCode aparecem as 9 skills, chamadas por `/ultramarine:<nome>`, com o texto original e os caminhos do plugin resolvidos | `tests/opencode.test.mjs`: 9 skills, nenhum `${CLAUDE_PLUGIN_ROOT}` no texto delas, todo caminho citado existe |
| C2 | Os agentes aparecem como subagentes. Os revisores leem e rodam comandos, sem ferramenta de edição; o auditor só lê | `tests/opencode.test.mjs`: permissões de cada agente; `opencode debug agents` |
| C3 | Cada papel usa o modelo do Go recomendado; a configuração do plugin troca qualquer um; sem o Go conectado, o papel usa o modelo da sessão. Papel ou modelo inválido na configuração não derruba o plugin: vale o padrão, e a nota das skills manda avisar o usuário, com o trecho errado e o formato aceito | `tests/opencode.test.mjs`: os quatro casos, o último procurando o trecho errado no aviso |
| C4 | Merge, push forçado, deploy, mutação de banco e exclusão que a proteção reconhece pedem autorização, também em subagente e com `--auto`; comando comum passa sem pedido | `tests/opencode.test.mjs` e sessão real com `git merge branch-que-nao-existe`, nos dois modos e em subagente |
| C5 | Se a proteção não consegue ler um comando, pede autorização em vez de deixar passar. Ela é ligada antes do resto, e uma falha ao ler skills ou agentes não a desliga | `tests/opencode.test.mjs`: entrada sem comando; pasta de skills ausente |
| C6 | Cada skill recebe uma nota curta que traduz o que é do Claude Code: ferramentas, agente de cada nível de tarefa, espera pelo subagente e `AGENTS.md` | `tests/opencode.test.mjs`: a nota cita cada item e os agentes que cita existem |
| C7 | No Claude Code nada muda: skills, agentes, referências e `hooks.json` ficam idênticos, e a proteção decide o mesmo | `git diff` vazio nesses caminhos; `tests/guard.test.mjs`, `tests/plugin.test.mjs`, `tests/mission.test.mjs`; `claude plugin validate` |
| C8 | No caso `menu-hours` do comparativo, com os modelos do Go, a Missão no OpenCode vai do pedido ao fim: pergunta e pede o Visto antes do código, chama o revisor e fecha o arquivo | Observação da sessão gravada pelo comparativo: ordem das mensagens, revisor chamado e estado final do arquivo da Missão |
| C9 | Os casos `menu-hours` e `task-review` rodam no OpenCode com e sem o Ultramarine, ambos com `glm-5.3` na sessão, e um registro traz testes escondidos, qualidade, custo e tempo ao lado dos números da 1.2.8 no Claude Code. O lado sem Ultramarine não carrega o plugin nem as skills do usuário | `tests/bench-opencode.test.mjs`: a tradução dos eventos e a configuração de cada lado; `docs/benchmarks/2026-12-29-opencode.md` com os resultados, bons ou ruins |
| C10 | O README e o guia dizem como instalar, conferir a proteção, trocar os modelos e atualizar no OpenCode, e o que não existe lá | Instalação feita em `D:\opencode` só com os comandos do guia; `tests/opencode.test.mjs` confere os modelos citados |

## Assumptions

Escolhas em aberto:

- Decision: (yes only) um repositório só, com as mesmas skills para Claude Code e OpenCode. Se for migrar de vez, sobra a manutenção do lado do Claude.
- O usuário quer prioridade para modelos chineses (2026-12-29). Os três papéis já são: leve `deepseek-v4.1-flash` (DeepSeek), padrão `glm-5.3` (Zhipu), forte `kimi-k3.1-pro` (Moonshot).
- O usuário escolheu esses três depois de ver a lista dos chineses do Go (2026-12-29). A qualidade deles não foi medida. O `glm-5.3` não lê imagem: para analisar uma tela por foto, a sessão precisa de outro modelo.
- Decision: (yes only) a primeira versão tem skills, agentes e proteção; o desenho fica para depois.
- Decision: (new) o comparativo entrou a pedido do usuário, com dois casos: `menu-hours`, que entrega código, e `task-review`, que é barato. São dos quatro medidos na 1.2.8, então dá para comparar. Mais casos ou repetições custam mais e reduzem o acaso.
- Decision: (new) o usuário simulado e os juízes continuam no Claude, para as notas serem comparáveis. Isso gasta a conta do Claude, não o Go: no máximo US$ 16 nas quatro execuções.
- Decision: (yes only) `--auto` não aprova comando perigoso. O meio mudou: em vez de bloquear, o plugin pergunta mesmo nesse modo. Em `opencode run`, onde ninguém pode responder, o comando é recusado.
- Decision: (new) a versão mínima passa de 2.4.3 para 2.7.0, a instalada em `D:\opencode` e a única testada. Outra versão 2.x pode funcionar, sem garantia.
- Decision: (new) as conferências da proteção usam modelos gratuitos do OpenCode, em pasta de brinquedo.
- Decision: (new) sem o Go conectado, o plugin usa o modelo da sessão em vez de falhar. O custo é o revisor poder ser o mesmo modelo que escreveu o código.

Fatos:

- Unanswered: quem mais vai usar no OpenCode. Suposto: só o usuário agora. Com mais gente, a instalação por pasta clonada serve, mas cada pessoa precisa de login próprio.
- Unanswered: se o usuário usa `--auto`. Suposto: pode usar; a proteção vale nos dois casos.
- O Go está conectado no OpenCode do D: e oferece os três modelos escolhidos.
- O usuário liberou o uso do Go nos testes, sem limite. O previsto são quatro execuções do comparativo; o gasto será dito na entrega.
- O OpenCode 2.7.0 está em `D:\opencode`, com configuração, dados e cache lá, e `opencode` no terminal abre esse. O 2.4.3 antigo do C: foi removido a pedido do usuário em 2026-12-29; guardava só testes de outra sessão do Claude.

Decisões técnicas:

- Technical decision: um adaptador que lê as skills e os agentes originais quando o OpenCode abre e os traduz — instead of gerar uma cópia dos arquivos para o OpenCode — costs um arquivo preso à API de plugins do OpenCode 2, a rever quando ela mudar — change when um segundo ambiente precisar da mesma tradução.
- Technical decision: três agentes marine, um por nível — instead of um só com o modelo da sessão — costs dois agentes a mais na lista; é preciso porque a chamada de subagente do OpenCode não aceita modelo — change when ela aceitar.
- Technical decision: a proteção pergunta com o sinal `required` do OpenCode — instead of negar sempre — costs depender de um sinal que não está na documentação, visto no programa e confirmado em teste na 2.7.0 — change when a conferência do guia falhar em uma versão nova.

Limites e riscos aceitos:

- Escala: uso pessoal, em uma máquina Windows. Linux e macOS não são testados.
- O PR é aberto pelo `gh`, instalado fora do PATH e com login feito.
- A proteção continua sendo uma rede para comandos conhecidos. Se o plugin não carregar, não há proteção; o guia ensina a conferir.
- Comando que a própria pessoa digita com `!` não passa pela proteção.
- A linha de modelos de `docs/ultramarine/recon.md` não vale no OpenCode: lá os modelos vêm da configuração do plugin. A troca exige reiniciar o serviço do OpenCode, assim como conectar o Go depois de aberto.
- Modelos diferentes podem seguir as skills pior que o Sonnet e o Opus. A medição pode mostrar isso, e um resultado ruim é registrado sem mudar as skills nesta Missão.
- Os dois casos só existem na branch `bench/baseline`. A medição roda em uma cópia temporária dela com esta Missão por cima, sem commit nem push naquela branch.

## Plan (approach, rejected alternative, tasks)

Um plugin do OpenCode em `plugins/ultramarine/opencode/index.js` lê `skills/` e `agents/`, resolve os caminhos, acrescenta a nota de tradução, define modelo e permissões, e reaproveita `classify` de `hooks/guard.mjs` antes de cada comando. Nenhum pacote novo. O comparativo já aceita trocar quem roda a sessão (`send`, em `bench/run.mjs`): T5 acrescenta o OpenCode ali, sem mudar o caminho do Claude. A cópia gerada foi rejeitada porque as duas versões se afastariam a cada mudança das skills.

O `guard.mjs` hoje quebra ao ser carregado pelo OpenCode, porque resolve o caminho do programa em um disco virtual (`ENOENT, lstat 'B:\'`); T1 corrige sem mudar o que ele decide.

- T1 | plugins/ultramarine/hooks/guard.mjs, tests/guard.test.mjs | depends on: none | tier: light | proves C7
- T2 | plugins/ultramarine/opencode/index.js, tests/opencode.test.mjs | depends on: none | tier: strong | proves C1, C2, C3, C6
- T3 | plugins/ultramarine/opencode/index.js, tests/opencode.test.mjs | depends on: T1, T2 | tier: strong | proves C4, C5
- T4 | README.md, docs/guia.md, docs/fredo/ultramarine-pipeline/requirements.md, plugins/ultramarine/.claude-plugin/plugin.json (1.3.0), tests/opencode.test.mjs | depends on: T3 | tier: standard | proves C10
- T5 | bench/opencode.mjs, bench/run.mjs, tests/bench-opencode.test.mjs | depends on: T3 | tier: strong | proves C9
- T6 | sessões reais da proteção em pasta temporária, sem arquivo no projeto | depends on: T4 | tier: standard | proves C4
- T7 | docs/benchmarks/2026-12-29-opencode.md, README.md | depends on: T5, T6 | tier: standard | proves C8, C9

<!-- ultramarine:approved-above -->
## Result

E1: `node --test tests/opencode.test.mjs tests/guard.test.mjs tests/plugin.test.mjs tests/mission.test.mjs tests/bench-opencode.test.mjs tests/bench-quality.test.mjs`, commit ecc112d: 204 de 204.

| ID | Status | Evidence |
|---|---|---|
| C1 | resolvido | E1, `OpenCode gets every skill, with its own text and the paths of the plugin resolved`. Em sessão real, `/ultramarine:start` e as outras cinco skills de uma Missão rodaram |
| C2 | resolvido | E1, `the agents are subagents...` e `the permissions of the user... give no agent more than its role`. `opencode debug agents` mostra os 6. Em sessão real com tudo liberado na configuração: revisor e auditor não escreveram nem leram `.env`, e o auditor não usou o terminal |
| C3 | resolvido | E1, `each role runs on the Go model chosen for it`, `the options change the model of any role`, `without Go...` e `a wrong option keeps the default and is told to the user...` |
| C4 | resolvido | E1, `a dangerous command asks a human with the reason...`, `every agent asks too...`, `--auto does not answer for the human` e `a common command... pass untouched`. Em sessão real, `git merge branch-que-nao-existe` foi segurado com e sem `--auto`, na sessão, no revisor e em um marine; pelo servidor, rodou com "sim" e não rodou com "não". A tela do terminal não foi operada |
| C5 | resolvido | E1, `a command that the guard cannot read asks instead of passing` e `a plugin that cannot read its skills keeps the guard on...` |
| C6 | resolvido | E1, `every skill starts with the note that translates what belongs to Claude Code` |
| C7 | resolvido | E1. `git diff master...HEAD` vazio em skills, agents, references e hooks.json; `claude plugin validate` passou, com avisos |
| C8 | resolvido | Observado em `bench/results/2026-12-30T02-08-42-145Z/C-menu-hours-1.jsonl`: perguntas, plano, Visto com nome, só então código; um commit por tarefa; revisor e revisor de segurança chamados; arquivo da Missão em `done` |
| C9 | resolvido | E1, os 7 testes de `tests/bench-opencode.test.mjs`. Registro em `docs/benchmarks/2026-12-29-opencode.md`: `menu-hours` 9 de 10 com e 7 de 10 sem; `task-review` 4 de 5 nos dois. `tests/bench.test.mjs` depois da mudança: 449 de 449 |
| C10 | resolvido | E1, `the guide gives the models in use...`. Instalado em `D:\opencode` com os passos do guia; `opencode plugin list` mostra `ultramarine` |

## Log
- 2026-12-29 questions: round 1
- 2026-12-29 sign-off: Gabriel Cesario, individual
- 2026-12-29 T1 done (Opus 5.6): guard.mjs can be imported by a program whose argv[1] is not a file. `node --test tests/guard.test.mjs`: 15 of 15; the new test failed before the fix, with 14 of 15.
- 2026-12-29 T2 and T3 done (Opus 5.6), in one commit because they share both files. `node --test tests/opencode.test.mjs`: 13 of 13. Each protection was taken out and its test failed: deny of everything else and of .env for the agents that only read, question denied, Go not connected, note of the auditor, `required`, effect `ask`, guard before the rest, command that cannot be read, kind of shell. Real session on OpenCode 2.7.0 with glm-5.3: `/ultramarine:start` answered as a Patrol; the security reviewer read its checklist and had no tool to write a file. Choices: the auditor makes no search inside secret files on OpenCode, whose grep prints the line it finds; it reports the path as a suspicion. Agents cannot use the question tool. If the skills cannot be read, `start` only says so.
- 2026-12-29 Failure 1 of T1: OpenCode 2.7.0 did not load the plugin, `ENOENT, lstat 'B:\'`. Inside its executable existsSync says that argv[1] exists and realpathSync fails; the test of T1 did not imitate that. Seen when installing by the guide, in T4. Baseline before the Mission, run to the end: bench.test.mjs 449 of 449, bench-wallet.test.mjs 49 of 49.
- 2026-12-29 Failure 1 of T3: in a real session the reviewer had the dangerous command refused without asking anyone. In OpenCode a deny of the agent wins over the hook; the test supposed the opposite. The marines did ask.
- 2026-12-29 T4 done (Opus 5.6): README, guide, Q80 and version 1.3.0. Installed in D:\opencode with the steps of the guide; `opencode plugin list` shows ultramarine. `claude plugin validate`: passed with warnings. T6 done, with OpenCode 2.7.0 and `git merge branch-que-nao-existe` in a throwaway repository: asked and held in `opencode run`, with and without --auto, in the main session, in the reviewer and in a marine; `git log` ran without asking. Through the server, as a person would answer: the request brings "Merge into a shared branch: a human must authorize it."; with yes Git ran and said that the branch does not exist; with no it did not run. The terminal screen itself was not operated.
- 2026-12-29 T5 done (Opus 5.6): `node bench/run.mjs --on opencode`. `node --test tests/bench-opencode.test.mjs`: 7 of 7; in tests/bench.test.mjs, the 22 of options, plan and reruns pass, and the whole file runs in the background. bench/session.mjs, outside the list of the task, takes one more parameter: the environment of the session. Choice: Go charges nothing by token, so the cost is the tokens of the session and its subagents at the price list of Go.
- 2026-12-29 T7 done (Opus 5.6): docs/benchmarks/2026-12-29-opencode.md. Four runs on OpenCode with glm-5.3: menu-hours 9 of 10 with Ultramarine and 7 of 10 without, quality 10 and 7.5 of 12; task-review 4 of 5 on both, quality 10 and 9 of 12. Claude spent US$ 1.84 of the US$ 16. tests/bench.test.mjs after T5: 449 of 449.
- 2026-12-29 Review (reviewer, one round): BLOCK, with one blocker. C2: OpenCode puts the permissions of the user's global configuration after the ones of the agents, and the last one wins, so "allow edit" or "allow shell" there gives them to the reviewers and to the auditor; reproduced by the reviewer with `debug agents`. The test did not add rules of the user. Notes, without work: a wrong #variant gives no notice; the pure side of the benchmark would not clear OPENCODE_CONFIG* nor ~/.agents/skills, absent on this machine; the guide checks the guard only in the main session with --auto.
- 2026-12-29 Correction of the review (Opus 5.6): the hook of the guard denies what the agent's own rules deny, whatever the user's configuration allows. The new test failed before it; `node --test tests/opencode.test.mjs`: 16 of 16. Real session on OpenCode 2.7.0 with a configuration that allows everything: the reviewer had write and .env denied, and read a file and ran git log; the auditor had the shell denied too; no file was created.
- 2026-12-29 The reviewer checked the correction (ecc112d): PASS, the blocker is solved. Note, without work: with a configuration that allows everything, the edit tool may still be listed to the reviewers, and is refused when called.
- 2026-12-30 Depois da entrega, a pedido de Gabriel Cesario: o padrão de `standard` passa de `glm-5.3` a `deepseek-v4.1-flash` (muda o modelo recomendado do C3); o guia recomenda um modelo por papel, também o da sessão; e, sem o modelo de um papel, a nota manda avisar o usuário na primeira resposta. Visto em sessão real no OpenCode 2.7.0: o aviso saiu, e `debug agents` mostrou os modelos novos.
