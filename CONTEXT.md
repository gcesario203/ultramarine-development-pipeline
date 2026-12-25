# Ultramarine

Pipeline de desenvolvimento de software com agentes, guiada pela doutrina Teórico e Prático: nenhuma ação sem reflexão, nenhuma reflexão sem ação.

## Language

### Doutrina

**Teórico**:
A análise de um problema que termina em uma abordagem escolhida e em critérios que dizem o que significa resolvê-lo.
_Avoid_: Brainstorm, estudo

**Prático**:
A execução da abordagem do Teórico, que responde a cada critério com evidência: resolvido, parcial ou falhou.
_Avoid_: Implementação, mão na massa

**Ativismo**:
O extremo a evitar em que há ação sem reflexão e nada se aprende.

**Verbalismo**:
O extremo a evitar em que há reflexão sem ação e nada muda.

### Níveis de trabalho

**Patrulha**:
Um pedido pequeno e reversível, ou uma pergunta, resolvido sem arquivo obrigatório.
_Avoid_: Tarefa rápida, quick fix

**Missão**:
Uma entrega que cabe em um único ciclo das cinco fases, quatro delas na rota direta, e em um único arquivo.
_Avoid_: Ticket, história, feature

**Campanha**:
Um pedido amplo, dividido em Missões que rodam cada uma por conta própria.
_Avoid_: Épico, projeto

### Fases

São cinco. A rota direta usa quatro: Intermissão, Planejamento, Execução e Finalização.

**Intermissão**:
A fase que abre uma Missão, pergunta antes do plano o que o pedido deixa em aberto e escolhe entre a rota direta, que vai logo ao Planejamento, e o fluxo completo, que antes passa por Definições. Também escreve ou atualiza o mapa do projeto, `docs/ultramarine/recon.md`. As duas têm um único Visto.
_Avoid_: Triagem, briefing

**Reconhecimento**:
Na versão 1.2 deixou de ser uma fase e foi fundido na Intermissão, que escreve o mapa do projeto: onde e em que condições o trabalho acontece.
_Avoid_: Discovery, exploração

**Definições**:
A fase que estabelece o que deve ser resolvido, para quem e com quais critérios.
_Avoid_: Spec, levantamento

**Planejamento**:
A fase que escolhe como resolver e termina no Visto humano.
_Avoid_: Design

**Execução**:
A fase que realiza o plano e reúne evidência para cada critério.
_Avoid_: Desenvolvimento

**Finalização**:
A fase que verifica se a entrega é segura, a entrega e registra o que se aprendeu.
_Avoid_: Fechamento, release

### Governo

**Premissa**:
O que o plugin vai tratar como verdade sobre o negócio do usuário ao agir, mostrado numa lista curta antes do trabalho para que ele corrija.
_Avoid_: Suposição escondida, padrão

**Visto**:
A aprovação de uma pessoa identificada, com data e com o que ela autorizou.
Nos textos em inglês, chama-se *sign-off*, e a conferência dele pelo script, *gate*. Esses dois nomes ficam fora do texto em português.
_Avoid_: Ok

**Piso de risco**:
Mudança que toca autenticação, dinheiro, dados pessoais ou migração; dinheiro conta quando muda como é calculado, cobrado, movido ou guardado, não quando só é mostrado. Nele, o pedido é ao menos uma Missão, que roda o `security-guard` antes do plano e o revisor de segurança na entrega. O revisor de segurança também roda em upload e em endpoint exposto, que não são piso.
Nos textos em inglês, chama-se *risk floor*.
_Avoid_: Área sensível, dado crítico

**Referência de arquitetura**:
Um dos textos curtos do `system-design` (integrações, saga, outbox e outros), lido por ele só quando casa com a escolha em jogo. Substitui os antigos Guias e sua pasta comum. Na conversa, o apelido é Codex.
_Avoid_: Guia, skill micro, protocolo

**Lição**:
Uma observação com evidência, colhida em uma Missão e reaproveitável em outra.
_Avoid_: Retro, aprendizado

### Roleplay

São apelidos, usados só na conversa de uma Missão. Arquivos, comandos, commits e PR usam os nomes técnicos.

**Primarca**:
A voz da sessão principal, inspirada em Roboute Guilliman. Conduz e propõe; o Visto é sempre de uma pessoa.
_Avoid_: Aprovador, chefe

**Marine**:
O agente que realiza uma tarefa do plano no modo `chapter` (`marine`).

**Bibliotecário**:
O agente que revisa a entrega com contexto limpo (`reviewer`).

**Capelão**:
Os agentes de segurança: o que revisa a entrega (`security-reviewer`) e o que audita o projeto (`security-auditor`), quando a auditoria é pedida durante uma Missão.
