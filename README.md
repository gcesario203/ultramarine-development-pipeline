<div align="center">

# ⚔️ ULTRAMARINE

**Nenhuma ação sem reflexão. Nenhuma reflexão sem ação.**

Um plugin do Claude Code e do OpenCode que leva uma mudança de software do pedido à entrega:<br>
pergunta antes de supor, espera a sua aprovação e prova o que entregou.

[Começar](#-começar) · [Como funciona](#-como-funciona) · [Vale a pena?](#-vale-a-pena) · [Guia completo](docs/guia.md) · [Termos](CONTEXT.md)

</div>

---

## 🎯 Por que existe

Você pede "exporte as vendas do mês em CSV". Um agente apressado escreve o código na hora. Só depois você descobre que as vendas canceladas entraram na soma.

O Ultramarine pergunta **antes**. A regra que só existe na sua cabeça vira critério, o critério ganha uma prova, e a Missão só vira código com o seu **Visto**.

- **Pergunta o que importa.** Cada pergunta vem com o motivo e com o que ele fará se você não responder.
- **Mostra o que não vai fazer.** Suposições, riscos e o que fica de fora aparecem antes do código.
- **Prova o que fez.** Cada critério termina com evidência. O que não deu para provar é dito, não escondido.
- **Tem o tamanho do pedido.** Um erro de digitação não vira um projeto.

## 🚀 Começar

Você precisa do Claude Code, do Git e do Node 24, e de um projeto com pelo menos um commit.

```bash
git clone git@github.com:gcesario203/ultramarine-development-pipeline.git D:/caminho/para/ultramarine
claude plugin marketplace add D:/caminho/para/ultramarine

# dentro do projeto em que você vai trabalhar
claude plugin install ultramarine@ultramarine --scope local
```

Abra uma sessão nova na raiz do projeto e peça:

```
/ultramarine:start exporte as vendas do mês em CSV
```

É a única entrada de que você precisa para mudar o software. Para retomar um trabalho aberto, chame de novo. Atualização e teste da instalação estão no [guia](docs/guia.md#instalação).

Usa o **OpenCode**, com os modelos do Go ou outros? O pedido é o mesmo, e a instalação está no [guia](docs/guia.md#opencode).

## 🧭 Como funciona

O `start` escolhe o nível e diz o motivo. Se discordar, corrija.

| Nível | Quando | Exemplo |
|---|---|---|
| 🔎 **Patrulha** | Pergunta ou ajuste pequeno e reversível | "Corrija o erro de digitação na mensagem de boas-vindas" |
| 🛡️ **Missão** | Uma entrega que pede decisões antes do código | "Exporte as vendas do mês em CSV" |
| 🏰 **Campanha** | Pedido amplo, dividido em Missões | "Faça um CRM" |

Mexeu em autenticação, dinheiro, dados pessoais ou migração? É no mínimo Missão.

```mermaid
flowchart TD
    P([Seu pedido]) --> I[Intermissão<br/>lê o código e pergunta]
    I -->|dá para planejar| L[Planejamento<br/>critérios e riscos]
    I -->|resultado incerto| D[Definições<br/>problema e escopo]
    D --> L
    L --> V{{Seu Visto}}
    V -->|aprovado| E[Execução<br/>código, testes e revisão]
    V -->|ajustar| L
    E -->|nova decisão| L
    E --> F[Finalização<br/>entrega com evidência]
```

Na Finalização, o README do projeto ganha, em poucas linhas, o que mudou para quem usa, os limites medidos e as decisões técnicas que continuam valendo.

Toda Missão termina em um estado claro:

| Estado | Significado |
|---|---|
| ✅ `done` | Todos os critérios resolvidos, com evidência |
| 🟡 `partial` | Algo não foi resolvido ou depende de uma pessoa conferir |
| 🛑 `stopped` | Não dá para seguir dentro do plano aprovado |

### Quem manda é você

O Visto autoriza commits em uma branch própria e, se você quiser, push e PR. **Merge, deploy, publicação, migração em banco compartilhado e exclusão de dados** são sempre perguntados na hora.

Um hook também pede autorização antes dos comandos perigosos que reconhece. É uma rede de proteção, não uma barreira: veja os [limites](docs/guia.md#limites).

## 🧰 Skills avulsas

Funcionam sem Missão e não alteram o código do projeto.

| Skill | O que entrega |
|---|---|
| `/ultramarine:security-guard` | Auditoria de segurança por leitura do código, com severidade, evidência e correção |
| `/ultramarine:system-design` | A opção mais simples que atende, comparada com uma alternativa, com diagramas C4 e o sinal para evoluir |
| `/ultramarine:ui-ux-handler` | Análise de telas: onde está o problema, o que acontece com a pessoa e a correção |

<details>
<summary><b>Referências de arquitetura</b></summary>

<br>

São 7 textos curtos em `plugins/ultramarine/skills/system-design/references/`, lidos pelo `system-design` só quando o assunto da escolha aparece. Cada um diz quando usar, quando não usar e como provar que funcionou.

| Situação | Texto |
|---|---|
| Sistemas de fora | integrações |
| Uma operação em vários serviços ou bancos | saga, outbox |
| Estrutura do código | code design, hexagonal, modularização |
| Leitura lenta, cache, réplica e CQRS | leituras caras |

</details>

## 📊 Vale a pena?

Depende do pedido. Medimos a 1.2.8 contra o Claude puro em quatro casos, conduzidos pelo Sonnet 5.6, em dezembro de 2026. Os números são médias:

| Caso | Testes escondidos<br>Ultramarine × puro | Qualidade<br>Ultramarine × puro | Custo |
|---|---|---|---|
| Pontuação de fraude | **10,5** × 7,5 de 11 | **8,8** × 7,3 de 12 | 7× |
| Visualizador de JSON | **9** × 8 de 9 | **13,5** × 9,3 de 14 | 9× |
| Horários de cardápio | **9,3** × 9 de 10 | 9,5 × 9,5 de 12 | 4× |
| Revisão de uma tarefa | **4** × 3,5 de 5 | **12** × 11,3 de 12 | 1,8× |

**Use** quando as regras do negócio estão na sua cabeça e um erro sai caro. **Não use** para o que é pequeno e já está claro: o Claude puro resolve por menos.

> São só duas a quatro execuções por caso, e as versões foram ajustadas olhando para estes mesmos casos. Leia como indício, não como garantia. Em "Horários de cardápio", valem as quatro execuções feitas depois de corrigir um defeito que, antes, deixou uma entrega com 1 de 10. O texto da versão ainda mudou depois dessas medições. O [registro completo](docs/benchmarks/2026-12-29-versao-1.2.8.md) conta isso e o que não melhorou: ele ainda escreve código a mais com frequência.

**No OpenCode**, com os [modelos recomendados](docs/guia.md#modelos), o Ultramarine passou em 9 e 9 de 10 testes em "Horários de cardápio" e em 9 e 10 de 11 em "Pontuação de fraude", por US$ 0,41 a 0,76 cada, a preço de tabela. O DeepSeek sozinho fez 7 e 7 de 11. Com o `glm-5.3`, oscilou entre 10 e **2** de 11. Em três das seis entregas de "Pontuação de fraude", uma proteção que ele mesmo acrescentou recusava o uso normal. O [registro](docs/benchmarks/2026-12-29-opencode.md) tem os custos e os detalhes.

## 🎭 Roleplay

Em uma Missão, quem fala com você é Guilliman, o Primarca: uma frase na abertura, outra no fechamento. Ele propõe e nunca aprova.

| Apelido | O que é |
|---|---|
| Marines | Agentes que fazem as tarefas |
| Bibliotecário | Revisor da entrega |
| Capelão | Agentes de segurança |
| Codex | Referências de arquitetura |

Plano, riscos, perguntas, commits e PR ficam sempre em linguagem comum. Não curtiu? Diga "sem roleplay"; para religar, "com roleplay".

## 📁 O que fica no seu projeto

```
docs/ultramarine/
├── recon.md       mapa do projeto
├── missions/      um arquivo por Missão: critérios, plano, Visto, resultado e registro
├── campaigns/     a lista de Missões de cada Campanha
└── lessons.md     o que se aprendeu e serve para a próxima
```

Tudo em Markdown e no Git, criado só quando é preciso. Daqui a seis meses, dá para saber o que foi decidido, por quem e com qual prova.

## 🔧 Desenvolvimento

```bash
node --test                                          # regras, hook e formato das skills; grátis
claude plugin test plugins/ultramarine               # desenho de abertura; grátis
claude plugin validate plugins/ultramarine
```

<details>
<summary><b>Avaliações pagas</b></summary>

<br>

```bash
claude plugin eval plugins/ultramarine --scaffold --trust-plugin --ablation none --allow-tools Write Edit --runs 1 --judge-model sonnet --max-cost-usd 5
node tests/live.mjs 'finish-*' --max-usd 3           # sessões reais em repositórios temporários
node bench/run.mjs --case small --max-usd 20         # comparativo com o Claude puro; bench/report.mjs mostra a tabela
```

O juiz padrão das avaliações, Haiku, reprovou respostas certas; use o Sonnet. Os casos que rodam comandos ficam em `tests/live.mjs`, porque `claude plugin eval` não libera Bash no Windows nativo.

</details>

O lado do OpenCode é um arquivo só, `plugins/ultramarine/opencode/index.js`, testado na 2.7.0, no Windows. O que decide a forma dele:

- **Lê as skills e os agentes originais e os traduz ao abrir**, em vez de manter uma cópia. Fica preso à API de plugins do OpenCode 2. Mude quando um segundo ambiente precisar da mesma tradução.
- **Tem três marines, um por nível de tarefa**, porque lá a chamada de um agente não aceita modelo. Mude quando aceitar.
- **A proteção pergunta com o sinal `required`**, que nem o `--auto` responde. O sinal não está na documentação do OpenCode: [confira](docs/guia.md#opencode) a cada versão nova.

O comparativo também roda lá: `node bench/run.mjs --on opencode --arm A,C --case small --max-usd 12`.

As decisões de estrutura estão em [docs/adr](docs/adr), e os comparativos, em [docs/benchmarks](docs/benchmarks).

---

<div align="center">
<sub>

Os nomes vêm de Warhammer 40,000, marca da Games Workshop. Este projeto não é afiliado a ela nem endossado por ela. Ideias e fontes em [CREDITS.md](plugins/ultramarine/CREDITS.md).

**Teórico:** pense antes. **Prático:** prove depois.

</sub>
</div>
