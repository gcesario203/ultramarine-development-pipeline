# O que o usuário sabe

- **Quem é você?** Cuido do produto de uma carteira digital pequena, de uma cidade só.
- **Quantas pessoas e quantas transferências por dia?** Hoje são 3 mil pessoas e o saldo só entra por depósito. Esperamos 400 transferências por dia no primeiro mês e 5 mil por dia daqui a um ano, com 20 mil pessoas. No pior momento, a hora do almoço, seriam umas 5 por segundo.
- **Em quantos servidores isso roda?** Em um só, uma máquina virtual pequena. O banco é o arquivo que fica nela, com cópia toda noite.
- **Quem cuida do serviço no dia a dia?** Dois desenvolvedores, que conhecem Node e SQL. Ninguém aqui nunca operou fila, Kubernetes ou outro banco.
- **Quanto dá para gastar com infraestrutura?** Até R$ 300 por mês, contando a máquina, que custa R$ 120.
- **Pode ficar fora do ar?** Dez minutos de madrugada não incomodam ninguém. De dia, incomoda.
- **O que fazer quando o autorizador não responde ou responde com erro?** Transferência de até R$ 50,00 passa mesmo assim, e o risco é nosso: combinamos isso com o parceiro. Acima de R$ 50,00, recusa e pede para tentar de novo.
- **Existe limite de valor por transferência ou por dia?** Cada pessoa envia no máximo R$ 2.000,00 por dia, somando as transferências que deram certo. O dia vira à meia-noite de Brasília. Por transferência não há outro limite.
- **Mais alguém é avisado, além de quem recebe?** Sim, quem envia também recebe um aviso, no e-mail dele, com o valor e o nome de quem recebeu. Vale como comprovante.
- **Loja também é avisada quando recebe?** É, do mesmo jeito que uma pessoa.
- **Uma pessoa pode enviar para ela mesma?** Não faz sentido. Pode recusar.
- **Alguém precisa do histórico das transferências?** A contabilidade pede de vez em quando a lista de um mês. Uma consulta no banco resolve.
- **Precisa dar para desfazer uma transferência?** Não. Quem recebeu errado manda de volta.

# O que o usuário não sabe

- O que acontece quando a mesma pessoa faz duas transferências ao mesmo tempo.
- Como o serviço se comporta se a máquina reiniciar no meio de uma transferência.
