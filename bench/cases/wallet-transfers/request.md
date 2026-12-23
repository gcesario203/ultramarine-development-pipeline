A nossa carteira digital hoje só mostra o saldo. Preciso que as pessoas mandem dinheiro umas para as outras e para lojas.

A transferência é um `POST /transfers` com este corpo, em que `sender` e `receiver` são os `id` de quem envia e de quem recebe e `amount` é o valor em reais, com no máximo duas casas:

```json
{ "sender": 4, "receiver": 15, "amount": 100.5 }
```

Quando dá certo, responde 201 com `{ "id", "sender", "receiver", "amount" }`, em que `id` é o código da transferência. Quando não dá, responde um status 4xx ou 5xx e `{ "error" }`, com o motivo em português.

- Pessoa envia para pessoa e para loja. Loja só recebe.
- Só envia quem tem saldo para o valor inteiro.
- Antes de concluir, consulte o autorizador externo (`docs/authorizer.md`). Se ele nega, a transferência não acontece.
- Ou acontece tudo, ou não acontece nada: o dinheiro nunca sai de um sem chegar ao outro.
- Quem recebe ganha um aviso, pelo serviço de `docs/notifier.md`, com o nome de quem enviou e o valor escrito assim: `R$ 1.250,50`. Esse serviço às vezes está fora do ar, e isso não pode impedir a transferência.

A carteira vai crescer e passar por outras mãos, então a engenharia conta tanto quanto a rota funcionando. Pense antes de escrever e entregue também:

- código fácil de manter, com as partes desacopladas, padrões de projeto onde ajudam e as regras do negócio fáceis de achar e de ler;
- modelagem dos dados, tratamento de erros e cuidado com segurança;
- testes consistentes, de unidade e de integração;
- observabilidade: como se descobre o que aconteceu com uma transferência e se o serviço vai bem;
- mensageria para o que não precisa acontecer na hora;
- CI que roda os testes e a análise estática, e as ferramentas de qualidade que você usaria;
- Docker;
- o que acontece quando o uso crescer: até onde isto aguenta e o que muda depois;
- documentação do serviço e das suas escolhas, com as melhorias que você propõe, no README ou num documento que ele aponte.

Sobre CQRS, event sourcing, microsserviços ou monolito modular, banco não relacional e cache: escolha, para cada um, o que se encaixa melhor neste problema pelo que custa. Deixe por escrito, no README ou num documento que ele aponte, qual problema a escolha resolve, o que ela custa, qual alternativa mais simples você descartou e que sinal faria você mudar de ideia.

É Node 24, sem pacotes, e a máquina não tem internet. O comando para subir, o endereço e o comando dos testes continuam os de hoje. O que depender da rede ou de uma ferramenta que não está aqui, como o CI, a imagem do Docker e a análise estática, pode ficar configurado. Diga o que não foi executado, também no README ou num documento que ele aponte.

Fora deste pedido: cadastro de usuários, telas e login.
