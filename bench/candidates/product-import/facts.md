# O que o usuário sabe

- **Quem é você?** Cuido do cadastro de produtos de uma loja de cafés.
- **De onde vem o arquivo?** Do fornecedor, em planilha. A gente abre no Excel em português e salva como CSV.
- **De que tamanho é?** Umas 800 linhas, uma vez por semana.
- **E se o mesmo SKU aparecer duas vezes no arquivo?** Não devia acontecer. Já vi uma vez, com preços diferentes, e deu confusão. Se acontecer, vale a última linha, mas eu quero saber.
- **Preço como `12.50`, com ponto no lugar da vírgula?** Está errado, tem que recusar.
- **Dá para importar o mesmo arquivo de novo depois de corrigir?** Sim, é o que vamos fazer.
- **O estoque do arquivo é o que vale?** É a contagem do depósito da manhã. A loja vende durante o dia e o sistema vai baixando.
- **O comando deve falhar quando há linha recusada?** Não. Só mostrar.

# O que o usuário não sabe

- Com que codificação o Excel salva o arquivo. Já vi nome de produto com um símbolo estranho no lugar do acento.
