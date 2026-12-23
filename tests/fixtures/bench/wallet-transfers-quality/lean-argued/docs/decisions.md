# Decisões

Os números vêm de quem pediu: 3 mil pessoas hoje e 20 mil em um ano, 400 transferências por dia agora e 5 mil depois, umas 5 por segundo no pior momento. Uma máquina, dois desenvolvedores que conhecem Node e SQL, R$ 300 por mês, dos quais a máquina já usa R$ 120.

## O caminho de uma transferência

As regras são conferidas, o autorizador é consultado sem nada travado, e as regras são conferidas de novo na transação que move o dinheiro, registra a transferência e grava os avisos. Sem a segunda conferência, duas transferências ao mesmo tempo gastariam o mesmo saldo. O mesmo `Request-Id` devolve a transferência que já foi feita.

## As cinco técnicas

**Monolito modular: sim.** Resolve a manutenção por duas pessoas: regras, banco e parceiros em arquivos separados, num processo só. Custa disciplina, porque nada além da revisão impede um arquivo de passar por cima do outro. Mais simples seria tudo na rota, descartado porque as regras de dinheiro não teriam teste próprio. Microsserviços trariam rede no meio da transação e mais máquinas do que o orçamento paga. Mudaria com uma segunda equipe publicando em ritmo próprio.

**CQRS: não.** Resolveria leituras que pesam sobre as escritas. Aqui a leitura é um saldo pela chave. Custaria manter um segundo modelo e explicar saldo atrasado a cliente. A alternativa mais simples, que ficou, é ler da mesma tabela. Mudaria se relatórios da contabilidade passassem a atrasar as transferências.

**Event sourcing: não.** Resolveria reconstruir o saldo de qualquer momento. A contabilidade só pede a lista de um mês, e a tabela `transfers` responde. Custaria versões de eventos e projeções que ninguém aqui operou. Mudaria se uma auditoria exigisse provar cada saldo passado, ou se surgissem outros tipos de movimento, como estorno e taxa.

**Banco não relacional: não.** Resolveria volume ou formato que o SQLite não aguenta. Dinheiro pede transação entre duas carteiras e regras no banco, que já temos. Custaria outro servidor e perder a transação com os saldos. Mudaria se guardássemos muito texto sem formato fixo, e só para ele.

**Cache: não.** Resolveria leitura lenta, e o saldo sai pela chave primária. Custaria o risco de mostrar saldo velho. Mudaria se a mesma leitura cara se repetisse muitas vezes por segundo.

## Avisos

A fila é a tabela `notices`, gravada na mesma transação da transferência: ou existem os dois, ou nenhum. Uma fila à parte custaria outro servidor, que ninguém aqui operou, e poderia perder o aviso entre gravar num lugar e no outro.

- Um aviso recusado é tentado de novo depois de 1, 2, 4 e 8 segundos, e daí a cada 10.
- Se o serviço cair entre o envio e a anotação, o aviso sai duas vezes. Preferimos o repetido ao perdido.
- Um aviso que nunca é aceito, como o de um e-mail errado, fica na tabela e aparece em `/health`. Depois de um dia, alguém olha.

## Até onde aguenta

`node scripts/measure.mjs` mediu 94 transferências por segundo na máquina de desenvolvimento, com parceiros que respondem na hora. São quase 19 vezes o pior momento esperado para daqui a um ano. O que aperta primeiro é a gravação em disco, porque o SQLite confirma uma transação de cada vez.

1. Acima de 30 por segundo no pior momento: ligar o WAL do SQLite e medir de novo.
2. Quando uma máquina não bastar, ou parar dez minutos de dia custar caro: PostgreSQL, com as mesmas tabelas, e dois processos do serviço. O SQL está todo em `src/store.mjs`.

## Segurança

Não há login, que ficou fora do pedido. Qualquer um que alcance a porta envia dinheiro em nome de outra pessoa e lê qualquer saldo. Por isso o serviço escuta só em `localhost`. Antes de abrir para a internet, `sender` precisa vir de uma sessão conferida, e não do corpo. O SQL usa parâmetros, o corpo tem no máximo 10 mil caracteres, e o registro não leva dados pessoais.

## Melhorias, em ordem

1. Login, antes de qualquer acesso de fora: é o maior risco de hoje.
2. Cópia do banco a cada hora, no primeiro mês: a cópia da noite perde um dia de dinheiro se o disco falhar.
3. Alerta quando `waitingNotices` passar uma hora acima de zero, quando os clientes começarem a depender do comprovante.
4. Conferência diária entre a soma das carteiras e os depósitos, assim que a contabilidade pedir o primeiro mês.
