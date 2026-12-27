# ADR 0008 — Worker de rafraîchissement des cours

- **Statut :** accepté
- **Date :** 2026-12-26
- **Ticket :** CAP-27
- **Voir aussi :** l'[ADR 0009](0009-quote-reading.md) ne calcule la variation qu'entre deux clôtures quotidiennes et renomme la clé des cours en `quotes:v2:<assetId>`.

## Contexte

L'[ADR 0002](0002-market-data-cache-budget.md) confie au seul worker les appels au fournisseur : une fois par jour de bourse, après la clôture, il récupère les cours des actifs utiles. Les briques existent :

- le budget et la liste d'attente ([ADR 0006](0006-market-data-request-budget.md)) ;
- l'import de l'historique ([ADR 0007](0007-price-history-storage.md)).

Il reste à décider comment le job s'en sert.

- **L'écart de 1 s ne suffit pas.** Lors de l'import réel de CAP-28, Alpha Vantage a refusé une requête envoyée plus d'une seconde après la précédente (« 1 request per second »). Un refus de ce type n'indique pas combien de temps attendre.
- **L'heure de publication des clôtures d'Euronext** par le plan gratuit n'est pas documentée. Un job lancé trop tôt dépense une requête et reçoit encore la séance de la veille.
- **Les jours fériés d'Euronext** sont des jours de semaine. Un cron ne les connaît pas.
- **CAP-29 lira le dernier cours dans Valkey**, avec sa variation. Une correction manuelle doit aussi y apparaître.
- **CAP-37 (watchlist) et CAP-38 (ordres) ne sont pas livrés.** Le job ne sait pas encore quels actifs sont détenus ou suivis.

## Options envisagées

### Moment du passage

1. **Un seul passage**, à une heure configurable : simple, mais un passage trop tôt ne voit pas la clôture du jour.
2. **Deux passages** (18h30, puis un rattrapage plus tard) : la clôture arrive plus tôt, mais le budget est consommé deux fois quand le fournisseur publie tard.

### Savoir qu'un actif est à jour

1. **Un marqueur dans Valkey** (« actif rafraîchi tel jour ») : une seconde source de vérité, fausse après un cours non publié, une perte de Valkey ou une correction.
2. **La base seule** : un actif est à jour si son dernier cours quotidien date au moins de la dernière séance clôturée attendue.

### Exécution

1. **Un cron simple dans le worker** : rien n'empêche un passage manuel de tourner en même temps que le passage planifié.
2. **Une file BullMQ unique**, pour le planificateur comme pour le passage manuel.

## Décision

### Planification

- **Un seul passage par jour de bourse**, à `MARKET_DATA_REFRESH_TIME` (**22:00** par défaut), heure de Paris.
- Un planificateur BullMQ (`upsertJobScheduler`, fuseau `Europe/Paris`) le déclenche du lundi au vendredi. L'heure locale tient donc aux changements d'heure.
- Le job lui-même ignore les jours fériés d'Euronext.
- **22h est une hypothèse à vérifier.** Chaque actif dont la clôture reçue est antérieure à la séance attendue produit un log `warn` `market_data.quote.stale`, avec la date reçue et la date attendue. Si ces logs restent rares, on pourra avancer l'heure.

### Calendrier

- Le calendrier d'Euronext est versionné dans le code (`modules/market-calendar`) : les week-ends, plus une liste des fermetures par année, relevée sur le calendrier de négociation d'Euronext, colonne Paris.
- Fermetures en semaine :
  - 2026 : 1/1, 3/4, 6/4, 1/5 et 25/12 ;
  - 2027 : 1/1, 26/3 et 29/3.
- Les demi-séances (24 et 31 décembre) sont des jours de bourse.
- Une année absente de la liste n'exclut que les week-ends. Le log `warn` `market_data.calendar.year_missing` signale alors qu'il faut l'ajouter.
- Une séance est clôturée à partir de 17h30, heure de Paris. Avant, la séance attendue est le jour de bourse précédent.

### Une règle de fraîcheur unique

**Un actif est à jour si son dernier cours quotidien en base date au moins de la dernière séance clôturée attendue.** Aucun marqueur dans Valkey. Cette seule règle décide :

- **le saut** : une relance le même jour n'envoie aucune requête ;
- **la relance après un cours non publié** : l'actif n'est toujours pas à jour, il est redemandé au passage suivant ;
- **la requête en attente devenue inutile** : elle est retirée sans appel, dans `alreadyUpToDate`.

La date d'un cours est toujours celle d'Alpha Vantage, jamais celle du job.

### Une file, un passage à la fois

- La file BullMQ `market-data-refresh` (préfixe `capiturtle:bull`) reçoit le passage planifié et le passage manuel.
- Une concurrence globale de 1 garantit qu'il n'y a jamais deux passages simultanés, même avec plusieurs workers.
- BullMQ ne relance pas un job en échec (`attempts: 1`) : une requête échouée reste dans la liste d'attente de l'ADR 0006.
- `pnpm market-data:refresh` ajoute un passage manuel à la file et attend son rapport. Il fonctionne tous les jours, week-ends et jours fériés compris, et vise la dernière séance clôturée. Sans worker actif, il refuse.

### Requêtes et priorités

- **Sélection des actifs** dans une seule fonction (`selectRefreshTargets`), à remplacer après CAP-37 et CAP-38. Règle provisoire : tous les actifs du référentiel (une vingtaine au plus). Les actifs « à vérifier » sont ignorés et logués.
- **Priorités provisoires :**
  - `TIME_SERIES_DAILY` compact pour chaque actif qui n'est pas à jour, en priorité 1 (`held-close`) ;
  - `TIME_SERIES_WEEKLY` pour chaque actif sans aucun cours, en priorité 2 (`new-asset-history`).
- Le job passe par `RequestScheduler.prepare`. Une requête reportée la veille et la même requête du jour ne font donc qu'une seule entrée.
- Le budget n'est décompté qu'une fois : par l'adaptateur, avant chaque tentative HTTP.
- **Trou de plus de 100 séances** (ADR 0007) : l'historique hebdomadaire est redemandé dans le même passage s'il reste du budget, sinon au passage suivant.

### Espacement et erreurs

- **`MARKET_DATA_MIN_INTERVAL_MS` passe à 13 000 ms par défaut.** 60 / 13 ≈ 4,6 requêtes par minute, sous la limite de 5. Les 25 requêtes du jour tiennent en 6 minutes environ. Les tests utilisent 0.
- **Refus « minute » de notre budget** : le worker attend le délai indiqué (`retryAfterMs`), puis réessaie.
- **Refus « minute » du fournisseur** : une seule attente de `MARKET_DATA_PROVIDER_RETRY_DELAY_MS` (60 s par défaut), puis un nouvel essai. Un second refus fait échouer la requête, qui reste en attente.
- **Quota du jour** : le passage s'arrête et les requêtes restantes attendent le jour de quota suivant. Si le refus vient du fournisseur, le worker marque le jour comme épuisé (`markDayExhausted`).
- **Clé refusée** (`ProviderRestricted`) : le passage s'arrête.
- **Symbole inconnu** :
  - l'actif passe « à vérifier » seulement s'il n'a aucun cours en base (mise à jour atomique), et ses requêtes sont retirées ;
  - sinon, le worker écrit un log `error`, le statut ne change pas, et l'actif est redemandé au passage suivant.
- **Toute autre erreur** échoue pour son seul actif : les autres continuent.

### Cours dans Valkey

- La clé `capiturtle:market-data:quote:<assetId>` contient, en JSON :
  - `close` et `asOf` ;
  - `previousClose` et `previousDate` ;
  - `change` et `changePct` ;
  - le symbole, la devise et `refreshedAt`.
- Tout est calculé dans PostgreSQL, à partir des cours retenus (corrections comprises), en décimal exact.
- **Exception à la règle « arrondi uniquement à l'affichage » :** `changePct` est arrondi à **4 décimales** dans Valkey, car une division n'a pas de valeur décimale exacte finie. Il ne sert qu'à l'affichage (1 décimale) et n'est jamais réutilisé dans un calcul : le moteur de performance recalcule depuis les cours.
- Une correction manuelle (`pnpm prices:correct`) réécrit l'entrée de l'actif.

### Extension

`onHistoryChanged` reste le point d'extension après une modification de l'historique. Le worker n'écrit qu'un log `info` (`market_data.history.changed`). Il n'y a pas encore de file de revalorisation : CAP-44 fera un premier calcul complet depuis la base.

## Vérification sur les vraies données (2026-12-26)

Premiers passages réels, lancés à la main un samedi (`pnpm market-data:refresh`), sur les 4 ETF du seed : CW8, EWLD, ESE et PSP5 (Euronext Paris).

| Constat              | Détail                                                                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Séance visée         | 24/12/2026 : le samedi recule au vendredi 25/12, fermé, puis au jeudi 24/12 (demi-séance)                                                                                                                                                   |
| Premier passage      | 7 requêtes : la clôture quotidienne de CW8, puis les historiques quotidien et hebdomadaire d'EWLD, ESE et PSP5. Les priorités sont respectées : toutes les quotidiennes d'abord                                                             |
| Espacement           | 7 requêtes en 1 min 19 s, environ 13 s d'écart à chaque fois. **Aucun refus « minute » du fournisseur**, contre un refus à environ 1 s d'écart lors de CAP-28                                                                               |
| Symboles             | Les 4 symboles dérivés par la table de correspondance (CAP-34) sont reconnus par Alpha Vantage                                                                                                                                              |
| Budget               | 7 requêtes décomptées, une seule fois chacune                                                                                                                                                                                               |
| Cours dans Valkey    | CW8 au 24/12 : 717,21 € contre 712,73 € la veille, `change` 4.4800 et `changePct` 0.6286, conformes au calcul à la main                                                                                                                     |
| Relance le même jour | Aucune requête : les 4 actifs sont à jour d'après la base                                                                                                                                                                                   |
| Cours supprimé       | Après suppression du 24/12 de CW8 en base, le passage suivant ne redemande que CW8 : 1 requête                                                                                                                                              |
| Correction manuelle  | `pnpm prices:correct` réécrit l'entrée Valkey, et son retrait la rétablit                                                                                                                                                                   |
| Arrêt                | Arrêt propre sur SIGINT et sur SIGTERM : le worker se relance en dev quand `tsx watch` détecte un changement                                                                                                                                |
| Écart anormal        | ESE.PAR, semaine du 08/06/2018 : 127,2605 € → 10,67 €, un rapport d'environ 11,93. Le log `warn` le signale et rien n'est corrigé. La cause (division de parts ou changement de part) reste à établir dans le ticket des divisions de parts |

**Reste à vérifier :** l'heure de 22h. Seul un passage planifié, un soir de bourse, dira si Alpha Vantage a publié la clôture du jour. C'est ce que surveille le log `market_data.quote.stale`.

## Conséquences

- **Plus simple :** la fraîcheur se lit en base, au même endroit que les cours. Une perte de Valkey ne fait rien redemander à tort. Rejouer un passage ne coûte rien.
- **Clôture tardive :** à 22h, la clôture du jour est vue le soir même si le fournisseur l'a publiée. Sinon, elle n'arrive qu'au passage du lendemain : un jour de retard, jamais de requête en double.
- **Passage plus long :** avec 13 s entre deux requêtes, un passage complet dure environ 6 minutes. Ce n'est pas un problème pour un job du soir.
- **Calendrier à entretenir :** la liste des fermetures doit être complétée chaque année. Le log `market_data.calendar.year_missing` le rappelle.
- **Provisoire :** la sélection des actifs et les priorités changent avec CAP-37 et CAP-38.
- **Remplace en partie l'[ADR 0006](0006-market-data-request-budget.md)** sur un seul point : l'écart minimal par défaut. Le reste de l'ADR 0006 s'applique sans changement.
- **À réexaminer** au vu des logs `market_data.quote.stale` (heure du passage) et des refus « minute » du fournisseur (écart de 13 s).
