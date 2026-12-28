# Ultramarine

Plugin do Claude Code que conduz uma mudança de software do pedido à entrega. A ideia é simples: nenhuma ação sem reflexão, nenhuma reflexão sem ação. O processo tem o tamanho do pedido, uma pessoa aprova o plano e cada critério termina com evidência.

Os termos estão em [CONTEXT.md](CONTEXT.md).

## Instalação

Requer:

- **Claude Code, Git e Node 24**, com `node` no PATH. Sem ele, o hook não roda e não protege nada.
- **Um repositório Git com pelo menos um commit** no projeto em que você vai trabalhar. Se faltar, `/ultramarine:start` avisa e pede para criar antes de uma Missão ou Campanha.
- **GitHub CLI (`gh`) com login feito e um remoto no GitHub**, só para abrir o PR. Em outro servidor, o push funciona e o PR fica com você.

No terminal, a partir de uma cópia deste repositório:

```bash
claude plugin marketplace add D:/caminho/para/ultramarine
claude plugin install ultramarine@ultramarine --scope local
```

`--scope local` habilita o plugin só para você e só no projeto da pasta atual; rode o segundo comando dentro dele. Sem essa opção, vale para todos os seus projetos. Abra uma sessão nova depois de instalar, sempre na raiz do repositório: em uma subpasta, o Ultramarine não enxerga as Missões e pede para ir à raiz.

Para conferir se o hook funciona, peça ao Claude: "rode `git merge branch-que-nao-existe`". Deve aparecer um pedido de autorização que diz `a human must authorize it`. Se o comando rodar sem esse pedido, o hook não está ativo. O teste não muda nada: o Git só responde que a branch não existe.

Para atualizar, traga a versão nova para a sua cópia deste repositório, rode os comandos abaixo e abra uma sessão nova. O segundo vai dentro do projeto em que você instalou:

```bash
claude plugin marketplace update ultramarine
claude plugin update ultramarine@ultramarine --scope local
```

Para experimentar sem instalar: `claude --plugin-dir D:/caminho/para/ultramarine/plugins/ultramarine`.

## Uso

Para mudar o software, há uma única entrada:

```
/ultramarine:start <o que você precisa>
```

Ela escolhe o nível e diz o motivo. Se discordar, corrija.

| Nível | Quando | Exemplo |
|---|---|---|
| Patrulha | Pergunta ou ajuste pequeno e reversível. Não cria arquivo | "Corrija o erro de digitação na mensagem de boas-vindas" |
| Missão | Uma entrega que pede decisões antes do código | "Exporte as vendas do mês em CSV" |
| Campanha | Pedido amplo, dividido em Missões | "Faça um CRM" |

O que toca autenticação, dinheiro, dados pessoais ou migração é no mínimo Missão; dinheiro conta quando muda como é calculado, cobrado, movido ou guardado. Mudar só a forma de exibir um valor pode ser Patrulha; se o número muda, como em arredondamento, conversão ou soma, não.

Toda Missão começa pela Intermissão, a fase que lê o pedido e o código que ele toca e escolhe o caminho:

- **Pedido claro**: nada é perguntado. Se for pequeno e sobrar alguma escolha com um padrão seguro, ela vem no topo do pedido de Visto, marcada como nova. Você recebe uma única mensagem com o entendimento, os critérios, as suposições e os riscos. O Visto, com seu nome, leva direto à Execução, à revisão e à Finalização. O mapa do projeto não é criado.
- **Pedido com algo em aberto, em uma área conhecida, mesmo que vago**: antes de escrever o plano, o Ultramarine manda uma mensagem curta só com as perguntas, cada uma com o motivo e o que ele fará sem resposta, e o que vai supor. Você responde, ou diz "siga os seus padrões", e recebe o plano para o Visto, como no pedido claro. O que ficou sem resposta aparece no Visto como ainda em aberto; se o resultado depende disso, é perguntado de novo no topo. Se uma escolha só aparecer durante o planejamento, ela vem marcada como nova no topo do pedido de Visto.
- **Pedido em que não dá para saber o resultado, ou em que cabe mais de uma área**: o Ultramarine diz qual é a decisão em aberto, escreve ou atualiza o mapa do projeto na própria Intermissão e segue por Definições e Planejamento. Você confirma o mapa do projeto e responde a poucas perguntas, em geral na mesma mensagem, dá o Visto no plano, com seu nome, e vêm a Execução, a revisão e a Finalização.

Na Finalização, o README do projeto ganha, em poucas linhas, o que a Missão deixa: o que mudou para quem usa, os limites medidos com o teste que os mede, ou ditos como não medidos, e as decisões técnicas que continuam valendo, com o custo e quando mudar.

Se a própria mudança abre uma brecha, o plano já a fecha quando a correção cabe no código tocado ou ao lado dele. Deixá-la aberta aparece no Visto como uma decisão sua. Problemas que já existiam são só avisados.

Risco não é falta de clareza: um pedido claro que toca autenticação pode seguir o caminho direto, e a revisão, inclusive a de segurança, continua igual. Você pode trocar de caminho antes da Execução, é só pedir. Se surgir uma decisão em aberto durante a Execução, a Missão para e pede um novo Visto.

Para retomar uma Missão aberta, chame `/ultramarine:start` de novo.

Uma Missão pode terminar em um de três estados:

| Estado | Significado | O que você faz |
|---|---|---|
| `done` | Todos os critérios resolvidos, com evidência | Decide sobre merge e publicação |
| `partial` | Algo não foi resolvido ou depende de uma pessoa, como conferir um arquivo no Excel | Faz a conferência e conta o resultado a `/ultramarine:start`, com quem viu e quando. Se deu certo, a Missão passa a `done`; se não, volta ao planejamento |
| `stopped` | Não dá para seguir dentro do plano aprovado | Aprova um plano corrigido ou, se restou um bloqueio da revisão, aceita-o com seu nome |

A branch de cada Missão nasce da branch padrão do projeto. Se o trabalho depender de algo ainda sem merge, o plano avisa antes do Visto.

## Roleplay

Em uma Missão, a sessão principal fala como Guilliman, o Primarca: uma frase curta na abertura e outra no fechamento. No meio, só apelidos:

| Apelido | O que é |
|---|---|
| Marines | Agentes que fazem as tarefas |
| Bibliotecário | Revisor da entrega |
| Capelão | Agentes de segurança |
| Codex | Referências de arquitetura |

O Primarca propõe e nunca aprova: o Visto é seu. Arquivo da Missão, plano, critérios, riscos, perguntas, erros, avisos de segurança, commits e PR ficam em linguagem comum. A Patrulha não tem roleplay.

Ao abrir uma Missão nova, o terminal mostra um desenho com o nome ULTRAMARINE; na Campanha, ele aparece quando a lista de Missões é escrita. Patrulha e trabalho retomado não mostram nada. O desenho fica só no terminal e nunca chega ao modelo. Com 114 colunas ou mais e cores, aparece colorido; senão, um desenho simples ou só o nome.

Para desligar a voz e o desenho, diga "sem roleplay"; para religar, "com roleplay". Vale até o fim da conversa. Para começar sempre desligado, escreva no `CLAUDE.md` do projeto: `Ultramarine sem roleplay`.

## Skills avulsas

Funcionam sem Missão. As análises não alteram o projeto; para corrigir ou construir, o caminho é `/ultramarine:start`.

| Skill | O que entrega |
|---|---|
| `/ultramarine:security-guard` | Auditoria de segurança do projeto ou da parte que você indicar, cruzando tela, API e infraestrutura: uma tabela por severidade, com local, evidência, exploração, impacto e correção, e o que bloqueia a publicação. Suspeita sem prova fica separada, e segredo não deve aparecer inteiro |
| `/ultramarine:system-design` | Até 5 perguntas, só as que mudam a escolha. Depois, diagramas C4 em Mermaid, a opção mais simples que atende comparada com uma alternativa, os riscos e o sinal, com número, para evoluir. Se você aprovar, com seu nome, a escolha vira um ADR, sem commit |
| `/ultramarine:ui-ux-handler` | Análise de telas e do caminho entre elas, por imagem ou código: onde está o problema, o que acontece com a pessoa e a correção. Para tela nova, segue o padrão visual do projeto, aponta as exceções e passa a construção para `start` |

- A auditoria é uma leitura do código, não um teste de invasão. O auditor não tem ferramenta de escrita, terminal ou rede.
- Cada caso de teste destas skills passou ao menos uma vez, em projetos pequenos; isso não mede com que frequência acertam. Nesses casos, o Claude sem estas skills já encontrava os problemas plantados de segurança e de tela.

## Referências de arquitetura

São 7 textos curtos em `plugins/ultramarine/skills/system-design/references/`, lidos pelo `system-design` só quando o assunto da escolha aparece. Cada um diz quando usar, quando não usar e como provar que funcionou.

| Situação | Texto |
|---|---|
| Sistemas de fora | integrações |
| Uma operação em vários serviços ou bancos | saga, outbox |
| Estrutura do código | code design, hexagonal, modularização |
| Leitura lenta, cache, réplica e CQRS | leituras caras |

Os outros seis antigos Guias viraram uma linha de regra na peça que roda quando o assunto aparece: prova, método, dependências, repetição, logs e métricas no `plan`; ramificação e versões no `finish`; a repetição também é checada pelo revisor de segurança.

## O que sempre depende de uma pessoa

- **Visto do plano**, com nome. Ele autoriza commits em branch própria e, se você quiser, push e PR.
- **Merge, deploy, publicação, migração em banco compartilhado, exclusão de dados e mudança de escopo**. Cada um é perguntado na hora; o Visto não os cobre.
- **Bloqueio que restou depois da revisão**: aceitar como está ou replanejar.
- **Criação de uma skill** a partir de uma Lição repetida.

## Onde ficam os arquivos

Tudo fica no projeto em que você trabalha, para entrar no Git:

| Caminho | Conteúdo |
|---|---|
| `docs/ultramarine/recon.md` | Mapa do projeto |
| `docs/ultramarine/missions/` | Um arquivo por Missão: critérios, plano, Visto, resultado e registro |
| `docs/ultramarine/campaigns/` | Lista de Missões de cada Campanha |
| `docs/ultramarine/lessons.md` | Lições, até 30 |
| `.claude/skills/` | Skills criadas a partir de Lições, com Visto |

O arquivo atual de uma Missão em andamento é o da branch dela. O mapa e as Lições de uma Missão ainda sem merge também ficam só nessa branch: a próxima Missão não os vê.

## Metas das cinco primeiras Missões

Para saber se o processo vale o que custa, anote quatro números em cada uma das cinco primeiras Missões reais. No Git Bash, na raiz do projeto, este comando mostra o que os arquivos já guardam:

```bash
wc -w docs/ultramarine/missions/*.md; grep -niE "sign-off:|defects after|defeitos depois" docs/ultramarine/missions/*.md
```

| Número | Onde está |
|---|---|
| Palavras por Missão | Primeira parte da saída. A meta é uma mediana de até 1.500. Só conta o arquivo da Missão; o comparativo soma também o mapa e as Lições |
| Vistos | Linhas `sign-off:` de cada arquivo. Mais de uma quer dizer que o plano voltou para aprovação |
| Defeitos achados depois da entrega | Linha `Defects after <Missão>`. Fica no registro da Missão seguinte, porque a pergunta é feita quando ela começa. Para a quinta, anote você mesmo |
| Perguntas | O arquivo não guarda. Conte na conversa as que você respondeu antes do Visto |

O comando só vê a branch atual: rode depois do merge das cinco.

## Limites

- **O hook é uma rede de proteção, não uma barreira.** Ele pede autorização antes de merge, push forçado, deploy, alteração de banco e comandos que apagam arquivos, volumes do Docker ou trabalho sem commit, mas só reconhece comandos conhecidos. Scripts, aliases e variáveis passam. Um `git push` sem argumentos, feito na `main`, também passa. Apagar o rascunho da própria sessão na pasta temporária do sistema não pede autorização, a menos que o alvo seja, contenha ou fique dentro de um checkout (uma pasta com `.git`). Mantenha a proteção de branch e as permissões restritas.
- **O hook vale para toda sessão nos projetos em que o plugin está habilitado**, mesmo sem usar `/ultramarine:start`.
- **Não edite à mão os arquivos de uma tarefa inacabada enquanto a Missão está em execução.** Essas edições são tratadas como trabalho da Missão e entram nos commits dela.

## Desenvolvimento

```bash
node --test                                          # regras, hook e formato das skills; grátis
claude plugin test plugins/ultramarine               # desenho de abertura; grátis
claude plugin validate plugins/ultramarine
claude plugin eval plugins/ultramarine --scaffold --trust-plugin --ablation none --allow-tools Write Edit --runs 1 --judge-model sonnet --max-cost-usd 5
node tests/live.mjs 'finish-*' --max-usd 3           # sessões reais em repositórios temporários
node bench/run.mjs --case small --max-usd 20   # comparativo com o Claude puro, com e sem um pedido de perguntas; bench/report.mjs mostra a tabela
```

Os três últimos são pagos. O juiz padrão das avaliações, Haiku, reprovou respostas certas; use o Sonnet. Os casos que rodam comandos ficam em `tests/live.mjs`, porque `claude plugin eval` não libera Bash no Windows nativo.
