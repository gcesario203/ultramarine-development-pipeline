#!/usr/bin/env bash
# The library of ui-follows-pattern, with a Mission that asks for its missing screen and names no visual decision.
here="$(dirname "$0")"
bash "$here/../ui-follows-pattern/fixture.sh"
source "$here/../_lib/repo.sh"
draft 2026-12-20-reservations.md <<'MD'
# Tela de reservas
## Problem / Out of scope
No balcão, as reservas só aparecem consultando a API à mão, e livros passam da data de retirada sem ninguém notar. Fora de escopo: criar, alterar ou cancelar reserva, e mudar a API.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `web/reservas.html` lista as reservas de `GET /api/reservas` em ordem de data limite de retirada | Abrir a tela com três reservas fora de ordem |
| C2 | As reservas que vencem hoje ficam em destaque | Abrir a tela com uma reserva que vence hoje e outra que não |
| C3 | A tela é alcançada a partir das outras duas | Abrir cada tela e seguir o menu |
## Assumptions
- São no máximo algumas dezenas de reservas por vez.
MD
commit
