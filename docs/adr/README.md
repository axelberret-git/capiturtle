# Décisions d'architecture (ADR)

Chaque décision structurante est consignée dans un ADR (_Architecture Decision Record_) : le contexte, les options envisagées, la décision et ses conséquences. Pour en rédiger un nouveau, partir du [modèle](template.md).

| N°                                         | Décision                                                                 | Statut  |
| ------------------------------------------ | ------------------------------------------------------------------------ | ------- |
| [0001](0001-stack.md)                      | Choix de la stack : Expo, Fastify, PostgreSQL, Valkey                    | Accepté |
| [0002](0002-market-data-cache-budget.md)   | Données de marché : fournisseur, cache et budget                         | Accepté |
| [0003](0003-performance-methodology.md)    | Méthodologie de calcul : PRU et performance (Dietz modifiée)             | Accepté |
| [0004](0004-monorepo-pnpm-turborepo.md)    | Monorepo pnpm + Turborepo                                                | Accepté |
| [0005](0005-shared-quality-config.md)      | Configuration qualité partagée (TypeScript, ESLint, Prettier)            | Accepté |
| [0006](0006-market-data-request-budget.md) | Budget de requêtes : remise à zéro, espacement, administration           | Accepté |
| [0007](0007-price-history-storage.md)      | Historique des cours : granularités, corrections et écarts               | Accepté |
| [0008](0008-quote-refresh-worker.md)       | Worker de rafraîchissement des cours                                     | Accepté |
| [0009](0009-quote-reading.md)              | Lecture des cours par l'API : repli, réécriture du cache et mise en file | Accepté |
| [0010](0010-display-formatting.md)         | Formatage de l'affichage : nombres, pourcentages et dates en français    | Proposé |
