# Peso proporcional ao risco e revisão com limite fixo

No Fredo, a predecessora desta pipeline, 34 tickets saíram classificados como "grande", nenhum como "pequeno", e a revisão de documento somou 382 vereditos negativos em 35 tickets (contagem parcial de 2026-12-22). Decidimos que todo trabalho começa no menor nível (Patrulha, Missão, Campanha) e só sobe com motivo declarado, e que há no máximo uma revisão do plano e uma rodada de correção após o code review; depois disso, uma pessoa decide.

## Consequences

- Autenticação, dados pessoais, migração e mudança em como o dinheiro é calculado, cobrado, movido ou guardado são no mínimo Missão, qualquer que seja o tamanho. Mudar só a exibição de um valor não conta, desde que o número não mude (Q25 dos requisitos, 2026-12-22).
- Só bloqueia o achado que causa erro real, risco de segurança ou requisito descumprido. O resto vira nota, e aceitamos que alguns defeitos menores passem.
