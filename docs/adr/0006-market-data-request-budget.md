# ADR 0006 — Budget de requêtes : remise à zéro, espacement et administration

- **Statut :** accepté
- **Date :** 2026-12-24
- **Ticket :** CAP-26
- **Voir aussi :** l'[ADR 0008](0008-quote-refresh-worker.md) porte l'écart minimal par défaut à 13 s, après un refus du fournisseur observé lors de CAP-28.

## Contexte

L'[ADR 0002](0002-market-data-cache-budget.md) fixe le principe du budget Alpha Vantage : un token bucket par minute, un compteur journalier, trois niveaux de priorité et le report au lendemain. Sa mise en œuvre (CAP-26) a demandé de trancher quatre points que l'ADR laissait ouverts :

- **L'heure de remise à zéro du quota journalier.** Alpha Vantage ne la documente pas. Ses réponses indiquent le fuseau `US/Eastern`, même pour Euronext Paris.
- **Les rafales.** Les tests de CAP-25 ont montré que le plan gratuit refuse plus d'environ 1 requête par seconde (« spreading out … 1 request per second »). Un token bucket de 5 jetons par minute autoriserait pourtant 5 appels d'affilée.
- **L'endpoint d'administration.** Il expose la consommation, alors que l'authentification (CAP-4) et les rôles n'existent pas encore.
- **Le canal de l'alerte de dépassement.**

## Options envisagées

1. **Remise à zéro :** minuit UTC, minuit à Paris, ou minuit à New York. Minuit à New York est l'hypothèse plausible la plus tardive : si elle est fausse, on perd au plus quelques heures de capacité, sans jamais dépasser le quota.
2. **Espacement :** se fier au seul token bucket, ou ajouter un écart minimal entre deux requêtes.
3. **Administration :** un jeton statique, une route réservée au réseau interne (non publiée par Caddy), ou attendre CAP-4.
4. **Alerte :** un log structuré, ou une notification externe (e-mail, webhook), qui demanderait un service et un secret de plus.

## Décision

- **Remise à zéro configurable** (`MARKET_DATA_QUOTA_RESET_TIME`, `MARKET_DATA_QUOTA_RESET_TIMEZONE`), par défaut **minuit à New York**. Le compteur journalier est rangé par « jour de quota ». Si Alpha Vantage refuse malgré tout pour la journée, le worker marque le jour comme épuisé (`markDayExhausted`) : notre compteur s'est désynchronisé.
- **Écart minimal de 1 s** entre deux requêtes (`MARKET_DATA_MIN_INTERVAL_MS`), en plus du token bucket. Un refus « minute » indique le délai d'attente (`retryAfterMs`).
- **Atomicité :** la vérification du compteur journalier, de l'écart minimal et du bucket, puis la consommation, se font en un seul script Lua exécuté par Valkey. Plusieurs workers ne peuvent donc pas dépasser le budget ensemble.
- **Report :** une requête reste dans une liste d'attente Valkey jusqu'à ce que le fournisseur y réponde. Elle est servie le lendemain, en tête de sa priorité (la plus ancienne d'abord). Une requête d'un actif devenu détenu prend la priorité la plus haute sans perdre son ancienneté.
- **Administration :** `GET /admin/market-data/budget`, protégé par un **jeton statique** (`ADMIN_API_TOKEN`, 32 caractères au moins), comparé en temps constant. Sans jeton configuré, la route n'existe pas (404). Elle lit Valkey et n'appelle jamais le fournisseur. À remplacer par un rôle administrateur après CAP-4.
- **Alerte :** un **log `warn` structuré** (`market_data.budget.over_daily_limit`), avec la demande et le budget, et un champ `overload` dans l'endpoint d'administration. CAP-24 (supervision) pourra router ce log.
- **Tests :** les scripts Lua sont testés contre un vrai Valkey, y compris en CI (service `valkey/valkey:9-alpine`).

## Conséquences

- **Plus sûr :** aucune rafale, aucun dépassement en cas de workers concurrents, aucune requête perdue en cas de panne au milieu du job.
- **Prudent mais imprécis :** tant que l'heure réelle de remise à zéro n'est pas observée, la capacité peut être sous-utilisée quelques heures. Le job quotidien tourne vers 18h30 à Paris, loin de minuit à New York : l'effet est nul en pratique.
- **Provisoire :** le jeton statique d'administration est un secret de plus (GitHub Environments et Bitwarden, CAP-21) jusqu'à CAP-4.
- **CI :** le job de CI démarre un conteneur Valkey, et `VALKEY_URL` est transmis aux tests par Turborepo (`passThroughEnv`).
