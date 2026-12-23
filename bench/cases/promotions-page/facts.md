# O que o usuário sabe

- **Quem é você?** Cuido do marketing de um clube de assinatura de livros.
- **Quem abre a página?** Gente que ainda não assina, quase sempre no celular, e os nossos assinantes.
- **Para onde leva o botão de participar?** Para `/assinar?promocao=` seguido do `id` da promoção. Essa página é de outra equipe e entra no ar depois; aqui basta levar até lá.
- **Para onde leva o botão do regulamento?** Para `/regulamento/` seguido do `id` da promoção. Também é da outra equipe.
- **Os botões abrem em outra aba?** Tanto faz.
- **Qual das duas visões aparece primeiro?** Para quem abre só o endereço do site, "Para novos assinantes". Quase todos esses ainda não assinam.
- **As visões precisam de endereço próprio, para mandar por link?** Precisam, e os endereços já foram divulgados: o e-mail dos assinantes leva para `/?ver=todas`, que tem de abrir em "Todas as promoções", e o anúncio leva para `/?ver=novos`, que tem de abrir em "Para novos assinantes".
- **Ao recarregar a página, a visão escolhida continua?** Tanto faz.
- **E se duas promoções tiverem a mesma `position`?** Acontece. A ordem entre as duas tanto faz, mas as duas aparecem.
- **Já existe uma identidade visual?** Ainda não. Algo limpo e fácil de ler.
- **Quem escreve os textos das promoções?** O pessoal do marketing, num painel. Chegam na API do jeito que foram digitados.

# O que o usuário não sabe

- O que a página mostra quando a lista não carrega.
- Se alguma semana vai ficar sem promoção para novos assinantes.
