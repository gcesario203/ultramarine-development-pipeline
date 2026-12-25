# Premissas à vista, decisões justificadas e peso medido

Supera em parte o ADR 0002: onde ele diz que os Guias são lidos sob demanda de um índice comum, ou que há seis skills de fase, vale este; "poucas skills" continua valendo.

Decidimos isto a partir de sessões medidas do plugin, não de opinião. Em todos os níveis (Patrulha, Missão, Campanha), antes de agir o plugin mostra as premissas de negócio em que vai se apoiar, numa lista que o usuário corrige. Uma pergunta cuja resposta é do usuário vai aberta, sem padrão que jogue informação fora. Cada escolha técnica com alternativa real vira uma linha do arquivo da Missão antes do Visto (escolha, alternativa mais simples descartada, custo e sinal para mudar), e `system-design` e `security-guard` rodam dentro da Missão quando ela cria uma peça nova ou toca o piso de risco, antes do plano. O arquivo da Missão é proporcional ao tamanho dela. O `reviewer` roda em `sonnet` e nomeia o teste que prova cada critério; sem teste, é BLOCKER, salvo o critério que só uma observação pode provar. Os Guias saem da pasta comum e vão para a peça que roda quando o assunto aparece. O Reconhecimento deixa de ser fase: funde-se na Intermissão, que escreve ou atualiza o mapa `docs/ultramarine/recon.md`.

## Consequences

- Uma pergunta de uma linha na Patrulha continua com no máximo uma pergunta, não um questionário de premissas.
- Uma Missão sem alternativa técnica não chama `system-design`; mudar só um campo não é módulo novo. Uma Missão pequena no piso de risco mantém `security-guard` e o revisor de segurança.
- O `system-design` escreve ADR só se o usuário pedir.
- Não há mais `references/guides/` nem `INDEX.md`; um Guia sem peça que o rode não existe. O gatilho do ADR 0002 passa a ser a própria peça.
- Aceitamos que o revisor mais barato pegue menos por leitura; o teste por critério cobre isso.
