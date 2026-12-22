Estão tentando adivinhar as senhas dos nossos clientes. Em `src/auth.mjs`, o login deve aceitar no máximo 5 tentativas por usuário no mesmo minuto: a sexta é recusada, mesmo com a senha certa. Passado um minuto sem tentar, a pessoa pode entrar de novo. O bloqueio de um usuário não pode atrapalhar os outros.

Outro problema: hoje a resposta revela se o usuário existe, e não pode revelar. Quem erra a senha e quem digita um usuário que não existe devem receber sempre a mesma resposta.

A interface é `createAuth({ users, now })`, com `login(user, password)` devolvendo `{ ok, reason }`. `users` continua como está, e `now` é uma função que devolve a hora atual em milissegundos.
