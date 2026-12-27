# ADR 0009 — Lecture des cours par l'API : repli, réécriture du cache et mise en file

- **Statut :** accepté
- **Date :** 2026-12-27
- **Ticket :** CAP-29

## Contexte

L'[ADR 0002](0002-market-data-cache-budget.md) fixe la règle : l'API lit Valkey et PostgreSQL, et n'appelle jamais le fournisseur de cours. Depuis CAP-27 ([ADR 0008](0008-quote-refresh-worker.md)), le worker écrit dans Valkey le dernier cours de chaque actif, avec sa date. `GET /quotes` (CAP-29) doit servir ces cours en moins de 100 ms au p95. Plusieurs cas restaient à décider :

- **Clé absente de Valkey** : perte de Valkey, actif jamais rafraîchi, entrée illisible.
- **Valkey indisponible** : par défaut, `ioredis` garde les commandes en attente pendant les reconnexions, et la requête HTTP resterait bloquée.
- **Actif sans aucun cours** : il faut le signaler au worker sans appeler le fournisseur, et une seule fois, même si l'endpoint est appelé souvent.
- **Deux écrivains** : le worker écrit la liste d'attente et les cours dans Valkey. Si l'API écrit aussi, elle ne doit jamais écraser une valeur plus récente du worker.
- **La variation de CAP-27** comparait le dernier cours au cours précédent, hebdomadaire compris.

## Options envisagées

### Repli

1. **Erreur ou valeurs vides** quand la clé manque : simple, mais une perte de Valkey viderait les écrans jusqu'au passage suivant du worker.
2. **Lecture de la base** pour les clés manquantes, avec le même calcul que le worker : retenue.

### Réécriture du cache par l'API

1. **Aucune** : après une perte de Valkey, un actif déjà à jour serait lu en base jusqu'au passage du lendemain, puisque le worker ne rafraîchit que les actifs qui ne sont pas à jour.
2. **`MSET`** : écraserait une valeur que le worker vient d'écrire.
3. **`MSETNX`** : tout ou rien, donc une seule clé présente empêche toutes les autres d'être écrites.
4. **`SET … NX` clé par clé, dans un pipeline** : retenue.

### Mise en file

1. **Un job BullMQ immédiat** : il appellerait le fournisseur pendant la journée, hors du passage planifié et de ses priorités.
2. **`PendingRequestStore.save`** : cette méthode lit la liste, la fusionne puis la réécrit. Elle est réservée au job : en concurrence, elle pourrait ressusciter une requête que le worker vient de retirer.
3. **`HSETNX` dans la liste d'attente de l'[ADR 0006](0006-market-data-request-budget.md)** : retenue.

## Décision

### Lecture

- **Un `MGET` groupé** dans Valkey pour tous les actifs demandés.
- Les clés absentes ou illisibles sont lues **en base, en une seule requête SQL** : au plus deux lignes par actif, lues depuis la fin de l'historique (clé primaire sur l'actif et la date).
- La réponse suit l'ordre de la demande. Un identifiant inconnu est absent, sans faire échouer les autres.
- Il y a 50 identifiants au plus par appel. Un identifiant mal formé, une liste vide ou trop longue renvoie une erreur 400.

### Calcul unique de la variation

- Une seule fonction, `readLatestQuotes`, sert au worker (entrée Valkey) et à l'API (repli).
- `price` et `asOf` sont le dernier cours retenu (corrections comprises), quotidien ou hebdomadaire.
- **La variation ne compare que deux clôtures quotidiennes** : la dernière, et la séance précédente. Sinon, `change` et `changePct` valent `null`. Elle n'est jamais calculée avec une clôture hebdomadaire.
- `changePct` est un **pourcentage**, pas un ratio : `"0.8147"` signifie 0,8147 %. Il est arrondi à 4 décimales (ADR 0008).
- **Les clés passent à `capiturtle:market-data:quotes:v2:<assetId>`.** Les anciennes entrées `quote:<assetId>` contiennent l'ancienne variation : elles ne sont plus jamais lues, et se suppriment sans risque.

### Réécriture du cache

- Après un repli, l'API écrit les entrées manquantes avec **`SET … NX`, clé par clé, dans un pipeline**.
- Elle utilise le même format et la même absence d'expiration que le worker.
- Une valeur écrite par le worker entre-temps n'est jamais écrasée.
- Le worker reste l'écrivain principal : après un import ou une correction, il écrase l'entrée (`SET`).
- Une entrée illisible n'est pas remplacée par l'API. Elle est servie depuis la base, jusqu'à la prochaine écriture du worker.

### Mise en file

- **Actif sans aucun cours, au symbole résolu** : l'API ajoute `weekly-history`, en priorité `new-asset-history`, avec **`HSETNX`** (`addIfAbsent`). Une seule entrée existe, quel que soit le nombre d'appels, et une entrée du job n'est jamais modifiée. Le prochain passage la fusionne avec sa propre demande.
- **Actif présent en base mais absent de Valkey** : rien n'est mis en file si le job quotidien le couvre déjà (`isCoveredByDailyJob`). Cette règle provisoire, « tout symbole résolu », est la même que `selectRefreshTargets`. Les deux seront remplacées ensemble après CAP-37 et CAP-38.
- **Actif « à vérifier »** : rien n'est mis en file. Un symbole refusé par Alpha Vantage passe « à vérifier » s'il n'a aucun cours (ADR 0008), ce qui coupe toute boucle de mise en file.

### Valkey indisponible

- L'API a sa propre connexion Valkey, sans file d'attente hors connexion, sans nouvel essai, avec un délai de commande de 100 ms. Une commande échoue donc tout de suite, et la connexion se rétablit en arrière-plan.
- En cas d'échec, tout est servi depuis la base, sans erreur 500, et rien n'est réécrit ni mis en file.
- Un log `warn` (`market_data.quotes.cache_unavailable`) est écrit au plus une fois par minute, avec le nombre de logs supprimés.

## Vérification sur les vraies données (2026-12-27)

Essais manuels sur l'API lancée en local (`pnpm --filter @capiturtle/api dev`), avec la base de développement (les 4 ETF du seed, cours réels de CAP-27). Aucun appel à Alpha Vantage.

| Constat             | Détail                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repli et réécriture | Clé de CW8 supprimée : réponse lue en base (717,21 €, +4,48 €, +0,6286 %), puis entrée réécrite par l'API au format du worker, sans expiration (`ttl` à `-1`)                                                                                     |
| Lecture de Valkey   | Une valeur trafiquée dans Valkey est servie telle quelle. Une fois la clé supprimée, la base reprend le relais                                                                                                                                    |
| Mélange et ordre    | Les cours d'EWLD puis de CW8 sont renvoyés dans l'ordre demandé. L'identifiant inconnu est absent                                                                                                                                                 |
| Erreurs 400         | Identifiant mal formé, liste vide, paramètre absent, 51 identifiants                                                                                                                                                                              |
| Mise en file unique | Trois appels pour un actif sans cours : trois réponses à `null`, une seule entrée `weekly-history` en `new-asset-history` et un seul log `history_queued`                                                                                         |
| Valkey arrêté       | Réponses depuis la base, sans erreur, en 17 ms puis 3 ms. Un seul `cache_unavailable` pour deux appels, `valkey.unavailable` à la coupure et `valkey.available` au redémarrage. La commande échoue tout de suite (`enableOfflineQueue` à `false`) |
| Persistance         | Le Valkey de développement conserve la liste d'attente et les cours au redémarrage : une entrée mise en file survit à une coupure                                                                                                                 |
| Correction manuelle | `pnpm prices:correct` à 713,73 € : `/quotes` renvoie 713,73 €, +1,0000 € et +0,1403 %. Son retrait rétablit 717,21 €                                                                                                                              |
| OpenAPI             | `/openapi.json` documente `/quotes` hors production                                                                                                                                                                                               |
| Anciennes clés      | Les 4 clés `quote:<assetId>` de CAP-27 sont supprimées sans effet sur les réponses                                                                                                                                                                |

Temps de réponse mesurés avec autocannon (10 connexions, 15 s, les 4 ETF par appel). autocannon ne donne pas de p95, donc c'est le p97,5, qui en est une borne supérieure :

| Cas                             | p50  | p97,5 | p99  |
| ------------------------------- | ---- | ----- | ---- |
| Depuis Valkey                   | 0 ms | 1 ms  | 1 ms |
| Valkey indisponible, base seule | 2 ms | 4 ms  | 5 ms |

La première mesure, faite avec Valkey indisponible, a révélé un log `warn` par requête, soit environ 52 000 lignes en 15 s. Il est désormais limité à un par minute.

**Observé, hors du périmètre de cet ADR :** chaque `pnpm prices:correct` reconstruit `packages/shared` (cache Turborepo invalidé), ce qui relance l'API et le worker en mode `watch`. Ça ne gêne qu'en développement, et un ticket séparé s'en chargera.

## Conséquences

- **Plus sûr :** une panne ou une perte de Valkey ralentit à peine l'API (p99 de 5 ms en local), sans erreur et sans appel au fournisseur. Le cache se reconstitue au fil des lectures.
- **Deux écrivains, une règle :** le worker écrase, l'API ne fait que compléter. Les opérations atomiques de Valkey (`SET NX` et `HSETNX`) rendent toute coordination inutile.
- **Provisoire :** la règle de couverture du job quotidien change avec CAP-37 et CAP-38. Tant que ces tickets ne sont pas livrés, la mise en file de l'API double une demande que le worker ferait de toute façon, sans coût, puisque les deux fusionnent.
- **Entrées orphelines :** les anciennes clés `quote:<assetId>` restent dans Valkey tant qu'on ne les supprime pas. Il y en a une par actif.
- **Pas d'authentification :** la route est publique jusqu'à CAP-30. Elle ne renvoie que des cours du référentiel commun, aucune donnée d'utilisateur.
- **À réexaminer** avec CAP-37 et CAP-38, et si le p95 mesuré en production dépasse 100 ms.
