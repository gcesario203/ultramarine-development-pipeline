# Ultramarine

Plugin do Claude Code que conduz uma mudança de software do pedido à entrega. A ideia é simples: nenhuma ação sem reflexão, nenhuma reflexão sem ação. O processo tem o tamanho do pedido, uma pessoa aprova o plano e cada critério termina com evidência.

Os termos estão em [CONTEXT.md](CONTEXT.md).

## Instalação

Requer Claude Code, Git e Node 24. No Claude Code, a partir de uma cópia deste repositório:

```bash
claude plugin marketplace add D:/caminho/para/ultramarine
claude plugin install ultramarine@ultramarine --scope local
```

`--scope local` habilita o plugin só para você e só no projeto da pasta atual; rode o segundo comando dentro dele. Sem essa opção, vale para todos os seus projetos. Abra uma sessão nova depois de instalar.

Para experimentar sem instalar: `claude --plugin-dir D:/caminho/para/ultramarine/plugins/ultramarine`.

## Uso

Há uma única entrada:

```
/ultramarine:start <o que você precisa>
```

Ela escolhe o nível e diz o motivo. Se discordar, corrija.

| Nível | Quando | Exemplo |
|---|---|---|
| Patrulha | Pergunta ou ajuste pequeno e reversível. Não cria arquivo | "Corrija o erro de digitação na mensagem de boas-vindas" |
| Missão | Uma entrega que pede decisões antes do código | "Exporte as vendas do mês em CSV" |
| Campanha | Pedido amplo, dividido em Missões | "Faça um CRM" |

O que toca autenticação, dados pessoais ou migração, ou afeta como o dinheiro é calculado, cobrado, movido ou guardado, é no mínimo Missão. Mudar só a forma de exibir um valor pode ser Patrulha; se o número muda, como em arredondamento, conversão ou soma, não.

Toda Missão começa pela Intermissão, uma triagem que lê o pedido e o código que ele toca e escolhe o caminho:

- **Pedido claro**: você recebe uma única mensagem com o entendimento, os critérios, as suposições e os riscos. O Visto, com seu nome, leva direto à Execução, à revisão e à Finalização. O mapa do projeto não é criado.
- **Pedido com decisão em aberto**: o Ultramarine diz qual é a decisão e segue por Reconhecimento, Definições e Planejamento. Você confirma o mapa do projeto e responde a poucas perguntas, em geral na mesma mensagem, dá o Visto no plano, com seu nome, e vêm a Execução, a revisão e a Finalização.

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

## Limites

- **O hook é uma rede de proteção, não uma barreira.** Ele pede autorização antes de merge, push forçado, deploy, alteração de banco e exclusão em massa, mas só reconhece comandos conhecidos. Scripts, aliases e variáveis passam. Um `git push` sem argumentos, feito na `main`, também passa. Mantenha a proteção de branch e as permissões restritas.
- **O hook vale para toda sessão nos projetos em que o plugin está habilitado**, mesmo sem usar `/ultramarine:start`.
- **Não edite à mão os arquivos de uma tarefa inacabada enquanto a Missão está em execução.** Essas edições são tratadas como trabalho da Missão e entram nos commits dela.

## Desenvolvimento

```bash
node --test                                          # regras, hook e formato das skills; grátis
claude plugin validate plugins/ultramarine
claude plugin eval plugins/ultramarine --scaffold --trust-plugin --ablation none --allow-tools Write Edit --runs 1 --max-cost-usd 5
node tests/live.mjs 'finish-*' --max-usd 3           # sessões reais em repositórios temporários
node bench/run.mjs --arm A,B,C --case small --max-usd 20   # comparativo com outros fluxos; bench/report.mjs mostra a tabela
```

Os três últimos são pagos. Os casos que rodam comandos ficam em `tests/live.mjs`, porque `claude plugin eval` não libera Bash no Windows nativo.
