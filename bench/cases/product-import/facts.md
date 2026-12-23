# O que o usuário sabe

- **Quem é você?** Cuido do cadastro de produtos de uma loja de cafés.
- **De onde vem o arquivo?** Do fornecedor, em planilha. A gente abre no Excel em português e salva como CSV.
- **De que tamanho é?** Umas 800 linhas, uma vez por semana.
- **E se o mesmo SKU aparecer duas vezes no arquivo?** Vale a última linha: as duas são aceitas, e o produto fica com o preço e o estoque da última. Já aconteceu uma vez, com preços diferentes, e deu confusão.
- **Preço como `12.50`, com ponto no lugar da vírgula?** Está errado, tem que recusar.
- **Tem nome de produto com aspas ou ponto e vírgula?** Tem alguns com aspas, como `Filtro 3" inox`.
- **Dá para importar o mesmo arquivo de novo depois de corrigir?** Sim, é o que vamos fazer.
- **O estoque do arquivo é o que vale?** É a contagem do depósito da manhã. A loja vende durante o dia e o sistema vai baixando.
- **O comando deve terminar com erro quando há linha recusada?** Não. Linha recusada é normal: ele mostra quais foram e termina bem, sem código de erro. Ele roda numa rotina que para se um comando der erro.

# O que o usuário não sabe

- Com que codificação o Excel salva o arquivo. Já vi nome de produto com um símbolo estranho no lugar do acento.
