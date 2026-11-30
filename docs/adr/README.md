# Décisions d'architecture (ADR)

Chaque décision structurante est consignée dans un ADR (_Architecture Decision Record_) : le contexte, les options envisagées, la décision et ses conséquences. Pour en rédiger un nouveau, partir du [modèle](template.md).

| N°                                       | Décision                                                      | Statut  |
| ---------------------------------------- | ------------------------------------------------------------- | ------- |
| [0001](0001-stack.md)                    | Choix de la stack : Expo, Fastify, PostgreSQL, Valkey         | Accepté |
| [0002](0002-market-data-cache-budget.md) | Cache des données de marché et budget Twelve Data             | Accepté |
| [0003](0003-performance-methodology.md)  | Méthodologie de calcul : PRU et performance (Dietz modifiée)  | Accepté |
| [0004](0004-monorepo-pnpm-turborepo.md)  | Monorepo pnpm + Turborepo                                     | Accepté |
| [0005](0005-shared-quality-config.md)    | Configuration qualité partagée (TypeScript, ESLint, Prettier) | Accepté |
