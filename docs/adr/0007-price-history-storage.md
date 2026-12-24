# ADR 0007 — Historique des cours : granularités, corrections et écarts

- **Statut :** accepté
- **Date :** 2026-12-24
- **Ticket :** CAP-28

## Contexte

L'[ADR 0002](0002-market-data-cache-budget.md) fixe un historique en trois couches : hebdomadaire depuis la cotation (`TIME_SERIES_WEEKLY`, une requête par nouvel actif), quotidien sur les 100 dernières séances (`TIME_SERIES_DAILY` compact, le job quotidien), puis accumulation des clôtures quotidiennes. Une clôture quotidienne remplace la clôture hebdomadaire de la même semaine. CAP-28 doit écrire ces cours en base. Plusieurs règles restaient à préciser :

- **Les dates hebdomadaires ne sont pas des vendredis.** Une vraie réponse pour `CW8.PAR` (fixtures de CAP-25) date la semaine en cours du **mardi 22/12** : c'est le dernier jour publié, et le point change au fil de la semaine. Comparer les dates ne suffit pas pour savoir si deux cours tombent dans la même semaine.
- **Les cours ne sont pas ajustés des divisions de parts** sur le plan gratuit. Un écart anormal doit être signalé, et un cours erroné doit pouvoir être corrigé à la main. Or le job quotidien recharge les 100 dernières séances : il ne doit jamais écraser une correction.
- **Les cours sont des décimaux exacts**, transportés en chaînes. Le choix de la bibliothèque de décimaux est reporté au moteur de performance (CAP-7). La détection d'écart doit pourtant comparer deux cours.
- **La valorisation (CAP-44) n'existe pas encore**, mais elle doit être recalculée après chaque modification de l'historique.

## Options envisagées

### Même semaine

1. **Même date** : un cours quotidien ne remplace que le point hebdomadaire de même date. Insuffisant : le point de la semaine en cours, daté d'un mardi, survivrait à côté des cours du mercredi, du jeudi et du vendredi.
2. **Semaine ISO** (du lundi au dimanche, `date_trunc('week')` dans PostgreSQL) : retenue.

### Corrections

1. **Modifier le cours brut** : la correction serait perdue au prochain import.
2. **Colonne de correction dans la table des cours** : perdue si la ligne hebdomadaire est remplacée.
3. **Table séparée, clé `(actif, date)`** : retenue. Les imports n'y écrivent jamais.

### Calcul des écarts

1. **Bibliothèque de décimaux en TypeScript** : anticiperait le choix de CAP-7.
2. **`Number()`** : interdit sur un cours.
3. **SQL en `numeric`** : retenu. Le calcul est exact, et il n'y a aucune bibliothèque à choisir.

## Décision

### Tables

- **`asset_prices`** : `(asset_id, date)` en clé primaire, `close numeric` sans échelle imposée, pour que `"707.5400"` revienne tel quel. Viennent ensuite `granularity` (`daily` ou `weekly`), `fetched_at`, et la contrainte `close > 0`. Ce sont les cours bruts du fournisseur, jamais des performances.
- **`asset_price_corrections`** : `(asset_id, date)` en clé primaire, `close > 0` et `reason` obligatoire.
- Les deux tables ont une clé étrangère vers `assets` en **`ON DELETE RESTRICT`** : un actif qui a un historique ne disparaît pas par accident.
- **Cours retenu** : la correction s'il y en a une, sinon le cours brut. Une correction dont le cours brut a disparu est ignorée.

### Règles d'import

- **Le fournisseur est appelé avant toute écriture**, puis l'import entier tient dans une transaction. Une requête refusée (quota, symbole inconnu…) ne laisse aucune donnée partielle, et son erreur remonte telle quelle au worker. Un cours invalide fait échouer tout l'import.
- **Un verrou consultatif par actif** (`pg_advisory_xact_lock`) sérialise les imports et les corrections d'un même actif, sans jamais bloquer les autres.
- **Un cours quotidien** :
  - est inséré s'il manque, ce qui comble les jours manqués ;
  - met à jour le cours brut s'il a changé ;
  - change en `daily` le point hebdomadaire de même date, sans le supprimer. Si le cours ne diffère que par son écriture (`707.54` et `707.5400`), la chaîne déjà stockée est conservée.
- **Un cours hebdomadaire** est ignoré si sa semaine ISO contient déjà un cours quotidien de date égale ou postérieure, ou un point hebdomadaire plus récent. Il n'écrase jamais un cours quotidien.
- **Un point hebdomadaire ne survit que s'il est le dernier cours de sa semaine ISO.** Il est supprimé dès qu'un cours plus récent de la même semaine existe, quotidien ou hebdomadaire. Une semaine couverte en partie, par des cours quotidiens antérieurs au point hebdomadaire, garde ce point.
- **Rejouer un import ne change rien** : les lignes identiques ne sont pas réécrites, `fetched_at` compris. Le détail vient de `INSERT … ON CONFLICT DO UPDATE … RETURNING old, new`, qui est atomique.
- **Trou de plus de 100 séances** : si les séances reçues ne rejoignent pas le dernier cours quotidien déjà connu, `importDailyHistory` le signale dans son résultat (`gap`) et dans un log `warn`. `importWeeklyHistory` est rejouable et comble alors les semaines manquantes. CAP-27 décide quand le relancer.
- **Un actif sans symbole résolu** (`to_verify`) n'est jamais demandé au fournisseur.

### Corrections manuelles

- Elles servent à corriger **un cours erroné**, jamais une division de parts. Une division ajustera les quantités et le PRU, jamais les cours bruts : c'est l'objet d'un ticket séparé.
- Une correction est refusée s'il n'existe aucun cours brut à cette date.
- `pnpm prices:correct` ajoute, modifie ou supprime une correction.

### Écarts anormaux

- Un écart est signalé quand `abs(close − previous) > threshold × previous`, entre deux cours retenus consécutifs, en `numeric`, sans division. Le seuil vaut `MARKET_DATA_PRICE_JUMP_THRESHOLD` (`0.30` par défaut). Un écart d'exactement 30 % n'est pas signalé.
- L'écart est **signalé, jamais corrigé**, uniquement par un log `warn` (`market_data.price.anomaly`) et dans le résultat de l'opération. Il n'est pas enregistré en base.
- Après un import ou une correction, seules les paires dont le cours le plus récent est à une date modifiée ou postérieure sont examinées. `pnpm prices:jumps` examine tout l'historique d'un actif.

### Signal « historique modifié »

- Après le commit, les imports et les corrections appellent l'écouteur injecté `onHistoryChanged({ assetId, earliestChangedDate })`. CAP-27 le branchera sur une file, et CAP-44 recalculera la valorisation à partir de cette date.
- Le signal part quand un cours est inséré, quand un cours brut change, quand un point hebdomadaire est supprimé, et quand une correction est ajoutée, supprimée ou change de cours.
- Il ne part pas pour un changement de granularité seul, ni pour une modification de la seule raison d'une correction.

## Vérification sur les vraies données (2026-12-24)

Import réel de `CW8.PAR` (Amundi MSCI World, Euronext Paris), lancé à la main, pour 4 requêtes du budget.

| Constat                 | Détail                                                                                                                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Historique hebdomadaire | 921 points reçus, du 20/07/2009 au 23/12/2026 ; 901 conservés                                                                                                                                                                                               |
| Date d'une semaine      | Son dernier jour d'échanges : 826 vendredis, 49 jeudis, 19 mercredis, 5 mardis, 2 lundis                                                                                                                                                                    |
| Semaines vides          | Jusqu'à 21 jours sans aucun point en 2009-2010 : l'ETF ne s'échangeait pas toutes les semaines                                                                                                                                                              |
| Semaines en double      | 20 semaines ISO avec deux points, toujours un lundi ou un mardi suivi d'un jeudi ou d'un vendredi : autour de Noël et du Nouvel An (2012, 2013, 2014, 2019, 2024) et en 2009-2011. Alpha Vantage semble couper la semaine quand les échanges s'interrompent |
| Historique quotidien    | 100 séances, du 06/08 au 23/12/2026 : 79 cours insérés, 21 points hebdomadaires passés en `daily`, aucun supprimé. Chaque point hebdomadaire de la période tombe à la date d'une séance                                                                     |
| Écarts de plus de 30 %  | Aucun sur 17 ans d'historique                                                                                                                                                                                                                               |
| Requête trop rapprochée | Une requête envoyée plus d'une seconde après la précédente a été refusée (« 1 request per second »). Elle est passée avec 5 s d'attente. L'import refusé n'a rien écrit                                                                                     |

Les règles de cet ADR s'appliquent sans changement :

- **Semaines en double :** la règle « le dernier cours de la semaine ISO » garde la vraie clôture de fin de semaine et supprime le point de début de semaine. Le premier import a donc supprimé 20 points. Un rejeu les ignore, et ne change plus rien.
- **Passage au quotidien :** une date hebdomadaire est la dernière séance de sa semaine, donc la même date qu'un cours quotidien. Le passage se fait par conversion, sans suppression.

## Conséquences

- **Plus simple :** les règles tiennent dans quelques requêtes SQL atomiques, rejouables sans effet. Les corrections survivent à tous les imports, et aucun cours ne passe jamais par un flottant.
- **Limite du signal :** si le processus s'arrête entre le commit et `onHistoryChanged`, le signal est perdu. Un nouvel import ne le réémet pas, puisqu'il ne trouve plus rien à changer. Le rattrapage sera traité dans CAP-44.
- **PostgreSQL 18 au minimum**, pour `RETURNING old/new`. Le projet utilise PostgreSQL 19 en local et en CI ; la production (CAP-20) doit garder la même version majeure.
- **Correction orpheline :** si un point hebdomadaire corrigé est remplacé par un cours plus récent de sa semaine, sa correction est ignorée et un log `warn` (`market_data.price.correction_orphaned`) le signale. Le cas reste rare : le point de la semaine en cours n'a guère de raison d'être corrigé.
- **Détection de trou prudente :** la règle exige que les séances reçues recouvrent le dernier cours quotidien connu. Sans calendrier de bourse, deux séries simplement adjacentes sont donc signalées comme un trou. Relancer l'import hebdomadaire coûte une requête.
- **Écart réel sur l'historique ancien :** l'[ADR 0003](0003-performance-methodology.md) annonce « au plus une semaine d'écart » au-delà des 100 dernières séances. Sur un actif peu échangé, la dernière clôture connue peut dater de **trois semaines** : c'était le cas de CW8 en 2009-2010. C'est à prendre en compte par CAP-44, et à afficher dans la méthodologie du rapport PDF.
- **Espacement des requêtes :** l'écart minimal de 1 s de l'[ADR 0006](0006-market-data-request-budget.md) ne suffit pas toujours. Un refus « minute » du fournisseur n'indique pas combien de temps attendre. Le réglage `MARKET_DATA_MIN_INTERVAL_MS` et l'attente du worker sont à revoir dans CAP-27 ou dans un ADR qui remplace l'ADR 0006. Cet ADR ne change rien au budget.
- **Faux positifs possibles :** sur un historique hebdomadaire, un seuil de 30 % peut signaler un krach réel. Le seuil est configurable, et rien n'est jamais corrigé automatiquement.
- **À réexaminer** avec le ticket des divisions de parts, et quand CAP-44 lira l'historique.
