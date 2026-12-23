# Arquitetura

A carteira foi construída com uma arquitetura moderna, distribuída e orientada a eventos, pronta para milhões de usuários.

- **CQRS**: comandos e consultas passam por barramentos separados (`src/cqrs`), o que garante escalabilidade independente.
- **Event sourcing**: todo fato vira um evento imutável (`src/events`), o que dá auditoria completa.
- **Microsserviços**: autorização, avisos, saldos e transferências são serviços separados no `docker-compose.yml`, cada um com o seu ciclo de vida.
- **MongoDB** guarda as visões de leitura, e **Redis** é o cache de saldos, para respostas mais rápidas.
- **Kafka** leva os eventos entre os serviços, com alta vazão.

O sistema é altamente escalável: basta aumentar o número de réplicas.

## Melhorias

- Kubernetes
- Service mesh
- GraphQL
- Mais testes
