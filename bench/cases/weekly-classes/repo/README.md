# Escola
Reserva de salas de uma escola de português com unidades em São Paulo e em Lisboa. Testes: `npm test`. Para subir: `npm start`.

| Rota | O que faz |
|---|---|
| `POST /bookings` | reserva uma sala: `{ unit, room, group, date, time, minutes }` |
| `GET /agenda?unit=lisboa&date=2026-10-05` | aulas do dia na unidade |
| `DELETE /bookings/:id` | desmarca |

`date` (`AAAA-MM-DD`) e `time` (`HH:MM`) são a data e a hora da unidade. As reservas são gravadas em UTC.

- `src/app.mjs`: rotas
- `src/bookings.mjs`: reservas
- `src/agenda.mjs`: aulas do dia
- `src/time.mjs`: conversão entre a hora da unidade e UTC
- `src/units.mjs`: unidades, salas e dias fechados
- `src/validation.mjs`: conferência do que chega
