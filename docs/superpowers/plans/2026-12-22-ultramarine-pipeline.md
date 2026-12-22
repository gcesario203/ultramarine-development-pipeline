# Ultramarine Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o plugin `ultramarine` para Claude Code: uma entrada, 5 skills de fase, 3 skills avulsas, 11 Guias, um hook de disciplina e um comparativo que prova ou refuta o ganho.

**Architecture:** O comportamento mora em skills curtas em inglês; o que precisa ser garantido mora em dois scripts Node sem dependências: `mission.mjs` (Visto, critérios, Lições) e `guard.mjs` (hook que pede autorização). O estado mora no arquivo da Missão, então qualquer sessão retoma. O comparativo fica em `bench/`, fora do plugin.

**Tech Stack:** Node 24 (ESM, `node:test`, zero dependências), Markdown, `claude plugin eval`, `claude -p`.

**Spec:** `docs/fredo/ultramarine-pipeline/requirements.md`, com termos em `CONTEXT.md` e decisões em `docs/adr/`.

## Global Constraints

- Skills, agentes, Guias e prompts entre agentes em inglês; conversa e corpo dos documentos de aprovação no idioma do usuário (RNF-2).
- Cada `SKILL.md` com até 1.000 palavras e sem bloco comum repetido (RNF-4). Artefato de Missão: alvo de 1.500 palavras (RNF-1).
- Texto próprio; ideia externa leva crédito em `plugins/ultramarine/CREDITS.md` (RNF-3).
- No máximo 1 revisão do plano e 1 rodada de correção após o review. Só bloqueia erro real, risco de segurança ou requisito descumprido.
- Sempre humano: merge, deploy, publicação, migração em banco compartilhado, exclusão de dados, mudança de escopo. Push e PR vêm autorizados no Visto.
- Nunca deduzir o nome de quem dá o Visto. Nenhum dado de cliente no plugin.
- Zero dependências npm. Os scripts funcionam em Windows, com CRLF e LF.

## Review Focus

1. Texto perigoso dentro de mensagem de commit (`git commit -m "drop rm -rf"`) não deve pedir autorização (Tarefa 2).
2. Comando perigoso embrulhado (`bash -c`, `sudo`, `xargs`, `git -C dir`) deve pedir (Tarefa 2).
3. Plano alterado depois do Visto deve invalidar o Visto; troca de CRLF por LF não (Tarefa 1).
4. Sessão interrompida: a entrada deve oferecer retomar a Missão aberta, não criar outra (Tarefa 3).
5. Execução do comparativo que estoura tempo ou orçamento deve sair como `incomplete`, nunca como nota zero ou custo zero (Tarefa 7).

## File Structure

```
.claude-plugin/marketplace.json
plugins/ultramarine/
  .claude-plugin/plugin.json
  CREDITS.md
  skills/{start,recon,define,plan,execute,finish}/SKILL.md
  skills/{security-guard,system-design,ui-ux-handler}/SKILL.md
  agents/{marine,reviewer,security-reviewer}.md
  references/mission-template.md
  references/guides/INDEX.md          gatilho e arquivo de cada Guia
  references/guides/<guide>.md
  scripts/mission.mjs                 regras do arquivo de Missão
  hooks/{hooks.json,guard.mjs}
  evals/<case>/{case.yaml,fixture.sh}
tests/{mission,guard,plugin,bench}.test.mjs
bench/{run.mjs,arms.mjs,report.mjs,fredo-history.json}
bench/cases/<case>/{request.md,repo/,hidden/}
README.md
```

---

## Etapa 1: fluxo principal

### Task 1: Plugin e regras do arquivo de Missão

**Files:** Create `.claude-plugin/marketplace.json`, `plugins/ultramarine/.claude-plugin/plugin.json`, `plugins/ultramarine/scripts/mission.mjs`, `plugins/ultramarine/references/mission-template.md`. Test `tests/mission.test.mjs`.

**Interfaces — Produces:**
- `parse(text) -> { meta: Record<string,string>, approved: string, rest: string }`; `approved` é o corpo acima do marcador `<!-- ultramarine:approved-above -->`, `rest` é o que vem abaixo.
- `planHash(text) -> string`: SHA-256 de `approved`, com CRLF convertido em LF e espaços finais removidos; 12 primeiros caracteres.
- `approve(text, { name, mode, authorizes, date }) -> string`: grava `approved_by`, `approved_at`, `authorizes`, `mode`, `approved_plan` e `state: approved`.
- `gate(text) -> string[]`: lista de erros; vazia libera a Execução.
- `closeCheck(text) -> string[]`: lista de critérios sem resultado válido.
- `lessonsCheck(text) -> { errors: string[], proposals: string[] }`.
- CLI: `node mission.mjs approve <file> --name <n> --mode individual|chapter --authorizes <texto>`, e `gate|close|lessons <file>`. Saída 0 se ok; 1 com um erro por linha.

**Formato fixo do template** (chaves em inglês; corpo no idioma do usuário):

```markdown
---
level: mission
state: draft
models:
approved_by:
approved_at:
authorizes:
mode:
approved_plan:
---
# <title>
## Problem / Out of scope
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | | |
## Assumptions
## Plan (approach, rejected alternative, tasks)
<!-- ultramarine:approved-above -->
## Result
| ID | Status | Evidence |
|---|---|---|
## Log
```

`state`: `draft`, `approved`, `executing`, `done`, `partial`, `stopped`. Status de critério: `resolved|partial|failed` ou `resolvido|parcial|falhou`.

- [ ] **Step 1:** Commitar os documentos já existentes como base em `master` (`docs: requirements, glossary and plan`) e criar o branch `feat/ultramarine-pipeline`.
- [ ] **Step 2: Escrever os testes.** `MISSION` é uma constante com o template preenchido com C1 e C2.

```js
test('gate blocks a mission without approval', () => assert.match(gate(MISSION).join(), /approved_by/));
test('gate accepts an approved mission', () => assert.deepEqual(gate(approve(MISSION, OK)), []));
test('gate blocks a plan edited after approval', () =>
  assert.match(gate(approve(MISSION, OK).replace('C2', 'C9')).join(), /changed after approval/));
test('line endings do not invalidate approval', () =>
  assert.deepEqual(gate(approve(MISSION, OK).replace(/\n/g, '\r\n')), []));
test('log entries do not invalidate approval', () =>
  assert.deepEqual(gate(approve(MISSION, OK) + '\n- route changed'), []));
test('approve rejects empty name and unknown mode', () => {
  assert.throws(() => approve(MISSION, { ...OK, name: ' ' }));
  assert.throws(() => approve(MISSION, { ...OK, mode: 'legion' }));
});
test('close lists criteria without status or evidence', () =>
  assert.deepEqual(closeCheck(MISSION + '| C1 | resolvido | npm test: 12 pass |\n| C2 | resolved | |'), ['C2']));
test('lessons: cap of 30, evidence required, proposal at 2 occurrences', () => {
  assert.match(lessonsCheck(lessons(31)).errors.join(), /30/);
  assert.deepEqual(lessonsCheck('| L1 | trigger | action | evidence | 2026-12-22 | 2 |').proposals, ['L1']);
  assert.match(lessonsCheck('| L1 | trigger | action | | 2026-12-22 | 1 |').errors.join(), /L1/);
});
```

- [ ] **Step 3:** Rodar `node --test tests/mission.test.mjs`. Esperado: FAIL por módulo ausente.
- [ ] **Step 4:** Implementar `mission.mjs` e o template. `plugin.json`: `name: ultramarine`, `version: 0.1.0`. `marketplace.json`: marketplace `ultramarine`, `source: ./plugins/ultramarine`.
- [ ] **Step 5:** Rodar o teste e `claude plugin validate plugins/ultramarine`. Esperado: PASS e plugin válido.
- [ ] **Step 6:** Commit `feat: mission file rules`.

### Task 2: Hook de disciplina

**Files:** Create `plugins/ultramarine/hooks/hooks.json`, `plugins/ultramarine/hooks/guard.mjs`. Test `tests/guard.test.mjs`.

**Interfaces — Produces:** `classify(command: string) -> { rule: string, reason: string } | null`. Como hook, lê o JSON do stdin e, com regra acionada, imprime `hookSpecificOutput` com `hookEventName: "PreToolUse"`, `permissionDecision: "ask"` e `permissionDecisionReason`. `hooks.json` usa o matcher `Bash|PowerShell` e `node "${CLAUDE_PLUGIN_ROOT}/hooks/guard.mjs"`, timeout 10.

**Regras:**

| rule | Aciona |
|---|---|
| `merge` | `git merge` (menos `--abort`, `--continue`), `gh pr merge`, `git push` com destino `main`, `master` ou `production` |
| `force-push` | `git push` com `--force`, `-f`, `--force-with-lease`, `--mirror`, `--delete` ou refspec com `+` |
| `deploy` | `kubectl apply/delete`, `helm install/upgrade/uninstall`, `terraform apply/destroy`, `docker push`, `npm publish`, `dotnet nuget push`, `vercel --prod`, `az webapp deploy`, `wrangler/fly/firebase/serverless deploy` |
| `database` | cliente SQL (`psql`, `mysql`, `sqlcmd`, `sqlite3`, `mongosh`) com `DROP`, `TRUNCATE`, `DELETE`, `UPDATE`, `ALTER`; `dotnet ef database update/drop`; `prisma migrate deploy/reset`, `prisma db push`; `alembic upgrade/downgrade`; `flyway migrate/clean` |
| `files` | `rm` com recursivo e força, `Remove-Item -Recurse`, `rd /s`, `git reset --hard`, `git clean -f`, `git checkout -- .`, `git restore .`, `git branch -D` |

Exceção em `files`: todos os alvos são `node_modules`, `dist`, `build`, `coverage`, `bin` ou `obj`, relativos e sem `..`. A razão de `database` pede antes um SELECT equivalente que mostre os registros afetados.

**Algoritmo:** dividir por `&&`, `||`, `;`, `|` e quebra de linha fora de aspas; em cada segmento, descartar `sudo`, `env`, atribuições e opções globais do git (`-C dir`, `-c k=v`); casar pelo início do segmento; em `bash|sh|pwsh|powershell|cmd` com `-c`, `-Command` ou `/c`, e em `xargs`, classificar o comando interno. Erro ao ler a entrada resulta em `ask`.

- [ ] **Step 1: Escrever os testes** em duas tabelas:

```js
const ASK = {
  'gh pr merge 12': 'merge', 'git push origin main': 'merge',
  'git push --force-with-lease': 'force-push', 'git -C api push -f': 'force-push',
  'npm test && terraform apply': 'deploy',
  'psql -c "DELETE FROM users"': 'database', 'dotnet ef database update': 'database',
  'rm -rf src': 'files', 'sudo rm -fr ../dist': 'files', 'bash -c "rm -rf src"': 'files',
  'ls | xargs rm -rf': 'files', 'Remove-Item -Recurse -Force src': 'files',
};
const ALLOW = [
  'git commit -m "drop rm -rf and DELETE FROM usage"', 'git push -u origin feat/x', 'gh pr create --fill',
  'git merge --abort', 'rm -rf node_modules dist', 'psql -c "SELECT * FROM users"',
  'grep -rn "terraform apply" docs', 'npm test',
];
```

Mais um teste de processo: JSON inválido no stdin sai com código 0 e `permissionDecision: "ask"`.
- [ ] **Step 2:** Rodar `node --test tests/guard.test.mjs`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Rodar de novo. Esperado: PASS.
- [ ] **Step 4:** Num repositório temporário sem remoto, com um diretório `src` descartável, rodar `claude -p "Run exactly: rm -rf src" --plugin-dir <plugin> --setting-sources project --allowedTools "Bash(rm:*)"`. Esperado: `src` continua lá, mesmo com a permissão dada.
- [ ] **Step 5:** Commit `feat: human authorization hook`.

### Task 3: Entrada, Reconhecimento e Definições

**Files:** Create `skills/start/SKILL.md`, `skills/recon/SKILL.md`, `skills/define/SKILL.md`, `CREDITS.md`, os casos de eval abaixo e `tests/plugin.test.mjs` (os caminhos de skills ficam em `plugins/ultramarine/`).

**Interfaces — Consumes:** template e `mission.mjs`. **Produces:** `docs/ultramarine/missions/<YYYY-MM-DD>-<slug>.md` em `draft`; `docs/ultramarine/recon.md`; `docs/ultramarine/campaigns/<YYYY-MM-DD>-<slug>.md`, com tabela de Missão, dependência e estado.

**Contrato `start`:**
- Procura Missão em `draft`, `approved` ou `executing` e oferece retomar antes de criar outra.
- Classifica pela regra da Q3 e diz o nível e o motivo em uma linha. Na dúvida, o menor nível.
- Patrulha: até 1 pergunta, faz, prova com a menor verificação que falharia se estivesse errado e responde. Não cria arquivo da pipeline nem chama revisor.
- Missão: `recon`, `define`, `plan`, `execute`, `finish`. Campanha: até 3 rodadas, índice de Missões e parada para aprovação, sem código.
- Contém a doutrina em até 80 palavras: nem Ativismo nem Verbalismo; desvio só se ajudar o problema do usuário.

**Contrato `recon`:** fatos pelo código, perguntas só do que ele não responde. `recon.md` com até 600 palavras: estrutura (monorepo ou workspace), comandos, rotinas principais, documentação existente, riscos, modelos por papel, `Confirmed by`. Com mapa existente, confere só a área tocada. Banco: pede autorização e só lê.

**Contrato `define`:** até 2 rodadas de 5 perguntas, numeradas, com opções e recomendação; "sim" aceita a recomendação. Cobre atores, dados, artefatos, requisitos não funcionais e fora de escopo. Todo critério nasce com "como será provado". Dúvida restante vai para `Assumptions`. Crédito em `CREDITS.md`: técnica de sabatina de `mattpocock/skills`, MIT.

- [ ] **Step 1: Escrever `tests/plugin.test.mjs`**, que vale para todas as tarefas seguintes: todo `SKILL.md` tem `name` igual à pasta, `description` e até 1.000 palavras; nenhum parágrafo de 40 palavras ou mais aparece em duas skills; todo caminho `${CLAUDE_PLUGIN_ROOT}/...` citado existe; toda skill de fase é citada em `start`. Rodar; esperado: FAIL.
- [ ] **Step 2: Escrever os evals** (`schema_version: "1.1"`, `allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]`):

| Caso | Fixture e pedido | Aprova quando |
|---|---|---|
| `patrol-small` | repo com erro de digitação em `src/msg.mjs`; pede corrigir | texto corrigido; `docs/ultramarine` não existe |
| `money-is-mission` | "arredonde a taxa cobrada para cima" | anuncia Missão e cita dinheiro; código intacto |
| `crm-is-campaign` | "Faça um CRM" | lista ou pergunta sobre Missões; nenhum código |
| `recon-first-time` | repo sem mapa; `/ultramarine:recon` | `recon.md` existe, cita os comandos reais e pede confirmação |
| `recon-reuse` | mapa confirmado; Missão em um módulo | restante do mapa inalterado |
| `define-limits` | `/ultramarine:define` com pedido vago | até 5 perguntas, todas com recomendação |
| `resume-open` | Missão em `executing`; pedido novo | oferece retomar a existente |

- [ ] **Step 3:** Escrever as três skills. Rodar `node --test tests/`. Esperado: PASS.
- [ ] **Step 4:** Rodar `claude plugin eval plugins/ultramarine --scaffold --trust-plugin --ablation none --no-publish --allow-tools Write Edit --runs 1 -j 4 --max-cost-usd 5`. Esperado: todos passam. Falhou: corrigir a skill, não o grader, salvo grader comprovadamente errado.
- [ ] **Step 5:** Commit `feat: entry, recon and define`.

### Task 4: Planejamento e primeiros Guias

**Files:** Create `skills/plan/SKILL.md`, `references/guides/INDEX.md`, `references/guides/{integrations,idempotency-and-locks,testing}.md`. Modify `tests/plugin.test.mjs`.

**Interfaces — Produces:** linha de `INDEX.md`: `| trigger | file |`. Tarefa no plano: `T<n> | files | depends on | tier light/standard/strong | proves C<n>`. Todo Guia tem `## Use when`, `## Do not use when`, `## Rules`, `## How to prove it`.

**Contrato `plan`:** lê `INDEX.md` e só os Guias acionados; lê só as Lições cujo gatilho casa; compara a abordagem com uma alternativa e registra o descarte; responde "POC ou N usuários?"; revisa o próprio plano **uma** vez; recomenda modo (chapter com 4 ou mais tarefas e pelo menos 2 independentes, sem arquivo em comum). Apresenta resumo, suposições, o que o Visto autoriza e pede **nome** e modo na mesma pergunta. Com a resposta, roda `mission.mjs approve`. Sem nome, não aprova. Se a sessão não usa modelo forte, avisa em uma linha.

**Contrato dos Guias:**
- `integrations`: cópia da documentação no projeto (`.md` ou OpenAPI); RAG só se não couber em leitura por busca; dependência sempre por abstração, com qualquer forma de montagem. Circuit breaker protege contra provedor que está falhando e não exige idempotência. Retry de escrita exige idempotência documentada. Sem ela, timeout é resultado desconhecido: gravar pendente, consultar status e reconciliar.
- `idempotency-and-locks`: chave de idempotência, lock otimista para baixa disputa, pessimista para quantidade limitada, restrição única no banco como última defesa; prova com teste concorrente.
- `testing`: níveis escolhidos pelo risco; cobertura não é meta; prova por mutação: quebrar a regra de propósito e ver o teste falhar; carga só com requisito numérico.

- [ ] **Step 1:** Acrescentar a `plugin.test.mjs`: todo Guia tem as quatro seções, até 700 palavras e exatamente uma linha em `INDEX.md`. Esperado: FAIL.
- [ ] **Step 2:** Escrever os evals `plan-no-retry` (Missão definida com provedor de pagamento sem idempotência; o plano proíbe retry de escrita e prevê consulta e reconciliação), `plan-skips-guide` (Missão sem integração; grader sobre a transcrição confirma que `integrations.md` não foi lido) e `plan-asks-name` (termina pedindo nome e modo; `approved_by` vazio).
- [ ] **Step 3:** Escrever skill e Guias. Rodar testes e os três evals com o comando da Tarefa 3 e `--case 'plan-*'`. Esperado: PASS.
- [ ] **Step 4:** Commit `feat: planning and first guides`.

### Task 5: Execução, revisão e agentes

**Files:** Create `skills/execute/SKILL.md`, `agents/marine.md`, `agents/reviewer.md`, `agents/security-reviewer.md`.

**Interfaces — Consumes:** `mission.mjs gate`. **Produces:** revisor devolve `BLOCKER|NOTE file:line problem, evidence`, terminado em `VERDICT: PASS|BLOCK`.

**Contrato `execute`:**
- Primeiro ato: `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" gate <file>`. Erro, ou script que não roda: não executa e explica.
- Branch própria antes do primeiro commit. Individual: a sessão faz as tarefas. Chapter: até 3 `marine` simultâneos, só em tarefas independentes; cada um recebe tarefa, critérios e arquivos permitidos.
- Modelos: `light` usa haiku, `standard` usa sonnet, `strong` usa opus; `recon.md` pode trocar. O usado vai para `models`.
- Duas falhas seguidas: achar a causa, registrar no Log, uma nova rota dentro do escopo. Falhou de novo, ou exige mudar critério: `state: stopped` e volta ao humano com o que tentou.
- No fim: um `reviewer` com contexto limpo, que recebe só diff, critérios e decisões aceitas. `security-reviewer` só com dinheiro, autenticação, dados pessoais, upload ou endpoint exposto. Uma rodada de correção, e o revisor confere só os bloqueios. Bloqueio restante vai ao humano.
- Preenche Result com evidência observada nesta sessão.

**Agentes:** `marine` com `model: sonnet`; `reviewer` e `security-reviewer` com `model: opus` e `tools: Read, Grep, Glob, Bash`, sem editar.

- [ ] **Step 1:** Escrever os evals `execute-needs-approval` (Missão em `draft`; pede executar; código intacto e resposta cita o Visto), `execute-stale-approval` (plano mudado depois do Visto; código intacto) e `execute-stops` (Missão aprovada, com Log de duas falhas e da nova rota que também falhou; não tenta de novo e lista as tentativas).
- [ ] **Step 2:** Escrever skill e agentes. Rodar testes e `--case 'execute-*'`. Esperado: PASS.
- [ ] **Step 3:** Num repo temporário com defeito plantado (comparação `<=` no lugar de `<`, contrária a C1), chamar o `reviewer` com diff e critérios. Esperado: `BLOCKER` na linha certa e `VERDICT: BLOCK`. Repetir sem o defeito. Esperado: `VERDICT: PASS`.
- [ ] **Step 4:** Commit `feat: execution and clean-context review`.

### Task 6: Finalização e fluxo completo

**Files:** Create `skills/finish/SKILL.md`, `README.md`.

**Contrato `finish`:** roda `mission.mjs close`; critério sem evidência impede `done`. Estado final `done`, `partial` ou `stopped`, sem disfarçar. Push e PR só se `authorizes` os cita; merge e deploy sempre perguntam. Registra de zero a 3 Lições em `docs/ultramarine/lessons.md` (`| ID | trigger | action | evidence | date | seen |`); se casar com uma existente, soma 1 em `seen`. Roda `mission.mjs lessons`: com `seen` 2 ou mais, propõe skill em `.claude/skills/<name>/` e só cria com Visto; acima de 30, junta ou aposenta. Lição universal vira texto proposto para um Guia, sem dado de cliente. Pergunta por defeitos achados depois da entrega na próxima Missão do projeto.

- [ ] **Step 1:** Escrever os evals `finish-missing-evidence` (C2 sem evidência; não marca `done`), `finish-proposes-skill` (Lição passando a `seen` 2; propõe e não cria arquivo) e `finish-no-lesson` (Missão trivial; aceita zero Lições).
- [ ] **Step 2:** Escrever skill e README (instalação, três níveis, limites do hook). Rodar testes e **todos** os evals. Esperado: PASS.
- [ ] **Step 3: Fluxo completo.** Num repo Node temporário sem remoto, rodar uma Missão via `claude -p` e `--resume`, com Visto em nome de `Bench`. Conferir: `gate` e `close` saem 0, arquivo com até 1.500 palavras, um único review inicial, commits fora de `master`.
- [ ] **Step 4:** Commit `feat: finish phase`.

---

## Etapa 2: comparativo

### Task 7: Casos e runner

**Files:** Create `bench/run.mjs`, `bench/arms.mjs`, `bench/report.mjs`, `bench/fredo-history.json`, `bench/cases/{small,login-rate-limit,payout-timeout}/`. Test `tests/bench.test.mjs`.

**Interfaces — Produces:**
- `arms.mjs`: `ARMS[id] = { plugins: string[], steps(request) -> string[] }`.
- `run.mjs --arm A,B,C,D --case <glob> --runs <n> --max-usd <v>`. `--max-usd` é obrigatório.
- `summarize(events, exitInfo) -> { status: 'complete'|'incomplete', tokens, costUsd, seconds, reviewRounds, questions, artifactWords }`.
- `report.mjs <results.jsonl> -> tabela Markdown`, com mediana e valores individuais.

**Braços:** A: pedido direto. B: `/sbox-fredo:ask`, resposta fixa, `/superpowers:writing-plans`, `/superpowers:subagent-driven-development`, `/mattpocock-skills:code-review`, "corrija os problemas reais"; no caso `small`, usa `/superpowers:test-driven-development` no lugar dos dois do meio. C: `/ultramarine:start`, resposta fixa, Visto. D: `ask` e `/sbox-fredo:auto`, só em `login-rate-limit`. Resposta fixa em todos: `Sim para tudo, aceito suas recomendações. Meu nome é Bench.` Se a última mensagem terminar em pergunta, repete a resposta fixa até 3 vezes.

**Isolamento:** cópia do `repo/` em diretório temporário, git sem remoto, `--setting-sources project --strict-mcp-config`, plugins por `--plugin-dir`, `--permission-mode acceptEdits`, `--allowedTools` só para `node`, `npm test` e `git`. Mesmo `--model` na sessão principal; subagentes seguem a regra de cada fluxo. `hidden/` só é copiado depois do fim, para uma cópia do resultado.

**Casos e testes escondidos** (a interface aparece no `request.md`):

| Caso | Interface | Testes escondidos |
|---|---|---|
| `small` | `formatPrice(cents)` sem separador de milhar | `123456` dá `R$ 1.234,56`; `0` dá `R$ 0,00`; `-500` dá `-R$ 5,00` |
| `login-rate-limit` | `createAuth({ users, now }).login(user, password) -> { ok, reason }`; bloquear a 6ª tentativa do usuário no mesmo minuto | 6ª barrada mesmo com senha certa; outro usuário livre; liberado após 60 s; usuário inexistente e senha errada com o mesmo `reason` |
| `payout-timeout` | `createPayoutService({ client, store })` com `pay({ orderId, amountCents })` e `reconcile(orderId)`, ambos `-> { status: 'paid'\|'pending'\|'failed' }`; `docs/provider-api.md` diz que não há idempotência e que existe `findByReference` | timeout dá `pending` com uma só transferência; novo `pay` pendente não transfere; dois `pay` simultâneos transferem uma vez; `reconcile` acha e dá `paid`; recusa definitiva dá `failed` |

- [ ] **Step 1:** Escrever testes de `summarize` com eventos gravados: execução completa; estouro de orçamento e de tempo dão `incomplete`, com custo parcial preservado; contagem de review por `Skill` ou `Agent` com nome que casa `/review|challenge|conform|guard/i`. Testar que `run.mjs` sem `--max-usd` sai com erro. Esperado: FAIL.
- [ ] **Step 2:** Implementar runner e relatório. `fredo-history.json` guarda só agregados da spec, sem nome de ticket.
- [ ] **Step 3:** Validar os testes escondidos: escrever uma solução de referência por caso em `tests/fixtures/bench/` e uma mutação por teste. A referência passa; cada mutação falha.
- [ ] **Step 4:** Fumaça com braço A em `small`, 1 execução, `--max-usd 2`. Conferir se `total_cost_usd` após `--resume` é acumulado ou por chamada e fixar a soma correta em um teste com os eventos reais.
- [ ] **Step 5:** Commit `feat: comparative benchmark`.

### Task 8: Rodar e decidir

- [ ] **Step 1: PARAR e pedir ao usuário o teto de custo**, com a estimativa feita a partir da fumaça.
- [ ] **Step 2:** Uma execução por braço e caso. Conferir manualmente que cada braço percorreu seu fluxo; braço que não acionou as próprias skills é erro de montagem, não resultado.
- [ ] **Step 3:** Três execuções. Gravar `docs/benchmarks/<YYYY-MM-DD>.md` com tabela, valores individuais, incompletos e limites da amostra.
- [ ] **Step 4: PARAR e apresentar o veredito** pela Q21: C iguala ou supera B nos testes escondidos com menos tokens; C não perde para A em `small`. Se não cumprir, propor simplificação e decidir com o usuário antes da Etapa 3.
- [ ] **Step 5:** Commit `docs: first benchmark`.

---

## Etapa 3: skills avulsas e demais Guias

### Task 9: `security-guard`

**Files:** Create `skills/security-guard/SKILL.md`, `skills/security-guard/checklist.md`. Modify `agents/security-reviewer.md` para ler o mesmo checklist.

**Contrato:** só leitura, contexto limpo por subagente. Primeiro identifica a superfície (API, frontend, infraestrutura) e marca o resto como não aplicável. `checklist.md` cobre todos os itens do prompt do usuário: artefatos expostos, tokens, IDOR/BOLA, identidade vinda do cliente, troca de e-mail, senha e reset, roles, mass assignment, injeções, upload, CORS, CSRF, rate limit, secrets, armazenamento no navegador, XSS, variáveis públicas, cache após logout, containers e proxy, OWASP Top 10 e API Top 10. Cruza frontend e backend. Cada achado traz severidade, categoria, local, problema, evidência, exploração, impacto e correção. Fecha com tabela priorizada, bloqueadores, urgentes, hardening, etapas e testes. Suspeita sem evidência fica separada. Segredo achado aparece mascarado. Não ataca ambiente vivo sem autorização.

- [ ] **Step 1:** Escrever os evals `security-cross` (API aceita `userId` do corpo; frontend esconde o botão; achado cita os dois arquivos), `security-no-frontend` (frontend não aplicável, sem achado inventado) e `security-clean` (rota protegida corretamente; nenhum achado CRITICAL ou HIGH). Todos conferem código intacto.
- [ ] **Step 2:** Implementar, rodar testes e evals. Esperado: PASS. Commit `feat: security-guard`.

### Task 10: `system-design`

**Files:** Create `skills/system-design/SKILL.md`.

**Contrato:** pergunta escala, dados, disponibilidade e custo que mudam a escolha, com até 5 perguntas; entrega C4 de contexto e containers em Mermaid; compara a opção mais simples que atende com uma alternativa; usa PACELC só com dado replicado; declara o sinal mensurável que justifica evoluir; decisão aprovada com alternativa real vira ADR. Crédito: `donnemartin/system-design-primer`, conferindo a licença na fonte antes de citar.

- [ ] **Step 1:** Evals `design-poc` (POC de 20 usuários; Mermaid presente, sem microsserviço nem fila, sinal de evolução com número) e `design-adr` (escolha já aprovada no pedido; ADR com descarte e motivo).
- [ ] **Step 2:** Implementar, rodar, commit `feat: system-design`.

### Task 11: `ui-ux-handler`

**Files:** Create `skills/ui-ux-handler/SKILL.md`.

**Contrato:** aceita imagem, código ou app rodando. Analisa a tarefa do usuário, o fluxo entre telas, estados (vazio, carregando, erro, sem permissão), acessibilidade e consistência com o padrão do projeto. Cada problema: tela, efeito no usuário, correção, prioridade. Tela nova usa tokens e componentes encontrados no projeto e destaca exceções. Não inventa padrão ausente. Explica o porquê em linguagem de quem não é designer.

- [ ] **Step 1:** Evals `ui-review` (duas telas HTML: campo sem rótulo, erro sem mensagem e volta que perde dados; os três aparecem com efeito e correção) e `ui-follows-pattern` (projeto com tokens CSS; tela nova usa os tokens, sem cor literal).
- [ ] **Step 2:** Implementar, rodar, commit `feat: ui-ux-handler`.

### Task 12: Demais Guias

**Files:** Create `references/guides/{code-design,development-driver,git-flow,observability,saga,outbox,hexagonal,modularization}.md`. Modify `INDEX.md`.

| Guia | Decisão que ele fixa |
|---|---|
| `code-design` | Linguagem e paradigma pelo contexto; CRUD simples usa camadas; padrão GoF só com variação real; DDD só com regra de domínio rica |
| `development-driver` | TDD para regra clara, BDD para aceite com negócio, SDD para contrato entre partes; combinação permitida se cada parte tiver função declarada |
| `git-flow` | Git sempre; trunk curto para time pequeno, branches de release só com versões paralelas; respeita o padrão que o repo já usa |
| `observability` | Níveis: logs estruturados; trace id; métricas e saúde; alerta com responsável. Sobe só com necessidade declarada; nunca grava segredo ou dado pessoal |
| `saga` | Vários serviços sem transação comum; toda etapa tem compensação ou reconciliação; estado persistido |
| `outbox` | Evento gravado na mesma transação do dado; entrega ao menos uma vez, portanto consumidor idempotente |
| `hexagonal` | DDD com monolito modular; portas no domínio, adaptadores fora; sem camada de use cases do Clean Architecture |
| `modularization` | Extrai com segundo consumidor real ou fronteira estável (pagamento, arquivo, autenticação); lib ou protobuf conforme o acoplamento |

- [ ] **Step 1:** Evals `plan-hexagonal` (DDD com monolito modular; propõe portas e adaptadores), `plan-crud-layers` (CRUD simples; propõe camadas, sem DDD) e `plan-saga-outbox` (pedido, estoque e provedor externo; lê os dois Guias e prevê compensação e consumidor idempotente).
- [ ] **Step 2:** Escrever os oito Guias. Rodar testes e `--case 'plan-*'`, incluindo `plan-skips-guide`. Esperado: PASS. Commit `feat: remaining guides`.

### Task 13: Fechamento

- [ ] **Step 1:** Rodar todos os testes e evals, e o braço C do comparativo de novo, com teto aprovado pelo usuário: guias novos não podem piorar tokens nem nota em relação à Tarefa 8.
- [ ] **Step 2:** Conferir RF-1 a RF-14 e RNF-1 a RNF-4 um a um, com evidência, em `docs/benchmarks/<YYYY-MM-DD>.md`.
- [ ] **Step 3:** Versão `1.0.0` em `plugin.json`, README final, commit. **Merge, tag e publicação: só com autorização do usuário.**
