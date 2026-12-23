O nosso clube de assinatura de livros vai ter uma página de promoções, na página inicial do site (`/`), que hoje está vazia. São duas visões da mesma lista: "Todas as promoções" e "Para novos assinantes", só com as que valem para quem ainda não assina. Use esses nomes na tela para a pessoa trocar de uma para a outra.

As promoções vêm de `GET /api/promotions`, que já está pronta, e são buscadas quando a página abre, porque a lista muda toda semana. Aparecem pela ordem de `position`, da menor para a maior. Cada uma mostra a imagem, o título, a descrição e dois botões, o do regulamento e o de participar, com os textos que vêm nos dados.

Quase todo mundo vai abrir no celular, então comece por ele: tem de funcionar a partir de 320 px de largura. No computador, aproveite a largura da tela em vez de deixar uma coluna estreita no meio.

Escreva o HTML, o CSS e o JavaScript à mão. Não dá para instalar pacotes, e a máquina não tem internet. O comando para subir e o endereço continuam os de hoje. Faça testes e conte no README as decisões que você tomou.
