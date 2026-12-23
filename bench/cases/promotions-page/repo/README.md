# Site do clube de livros
Precisa só do Node 24, sem pacotes. Para subir: `npm start`, e o site fica em http://localhost:3000. Testes: `npm test`.

- `/`: página inicial, ainda vazia
- `GET /api/promotions`: lista das promoções em JSON
- Qualquer outro endereço é um arquivo de `public/`

Variáveis de ambiente:

- `PORT`: porta do site. Sem ela, 3000
- `PROMOTIONS_FILE`: arquivo com as promoções. Sem ela, `data/promotions.json`. O arquivo é lido a cada pedido

Campos de uma promoção:

- `id`: código da promoção
- `title` e `description`: textos
- `image`: endereço da imagem
- `newSubscribersOnly`: `true` quando só vale para quem ainda não assina
- `termsLabel`: texto do botão do regulamento
- `joinLabel`: texto do botão de participar
- `position`: número que dá a ordem na página

Código:

- `src/server.mjs`: sobe o site
- `src/app.mjs`: rotas
