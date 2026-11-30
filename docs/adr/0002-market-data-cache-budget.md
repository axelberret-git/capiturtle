# ADR 0002 — Données de marché : fournisseur, cache et budget de requêtes

- **Statut :** accepté
- **Date :** 2026-11-30
- **Ticket :** CAP-17

## Contexte

Le public cible détient surtout des **ETF éligibles au PEA, cotés sur Euronext Paris**. L'application a besoin, pour chaque actif :

- du **dernier cours** (valeur actuelle) ;
- d'un **historique de clôtures**, pour les graphiques et la performance par période, y compris pour des ordres anciens de plusieurs années.

En phase personnelle, le budget est nul : il faut un fournisseur gratuit qui couvre Euronext. Les fournisseurs facturent à la requête, ce qui impose un cache serveur mutualisé et un budget strict.

L'investisseur long terme n'a **pas besoin du temps réel** : un cours de clôture actualisé chaque soir suffit, à condition d'afficher clairement sa date.

## Constats (tests du 2026-11-30)

Les offres gratuites ont été testées sur de vrais appels d'API, avec l'ETF `SPEA` (iShares S&P 500 Swap PEA) et `CW8` (Amundi MSCI World), cotés sur Euronext Paris.

| Fournisseur             | Plan gratuit                | Euronext                                                                                     |
| ----------------------- | --------------------------- | -------------------------------------------------------------------------------------------- |
| Twelve Data             | 8 requêtes/min, 800/jour    | ❌ « available starting with the Grow or Venture plan », en clôture seulement                |
| Finnhub                 | 60 requêtes/min             | ❌ « You don't have access to this resource » ; clôture seulement, même au plan le plus cher |
| Financial Modeling Prep | 250 requêtes/jour           | ❌ Marchés américains seulement (documentation)                                              |
| Yahoo Finance           | Pas d'API officielle        | ✅ Retardé de 15 min, mais usage automatisé interdit par les conditions, quotas non publiés  |
| **Alpha Vantage**       | **25 requêtes/jour, 5/min** | ✅ Voir le détail ci-dessous                                                                 |

Détail Alpha Vantage, plan gratuit :

| Fonction                                | Résultat                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------ |
| `SYMBOL_SEARCH`                         | ✅ Trouve `SPEA.PAR` (nom, type ETF, place Paris, devise EUR)            |
| `GLOBAL_QUOTE`                          | ✅ Dernier cours, clôture précédente, variation                          |
| `TIME_SERIES_DAILY` (compact)           | ✅ Les 100 dernières séances                                             |
| `TIME_SERIES_DAILY` (`outputsize=full`) | ❌ Premium                                                               |
| `TIME_SERIES_WEEKLY`                    | ✅ Historique complet : 917 semaines pour `CW8.PAR`, depuis juillet 2009 |
| Cours ajustés (divisions de parts)      | ❌ Premium                                                               |

## Options envisagées

1. **Plan payant en clôture** (Twelve Data Grow, EODHD) : couverture fiable et licence claire, mais un coût mensuel injustifié en phase personnelle.
2. **Yahoo Finance non officiel** : gratuit et retardé de 15 minutes, mais contraire aux conditions d'utilisation, sans quota garanti, et susceptible de casser sans préavis. Écarté comme fondation.
3. **Alpha Vantage gratuit, en clôture quotidienne**, avec un historique reconstitué en trois couches. Retenu.

## Décision

### Fournisseur

**Alpha Vantage (plan gratuit)** est le fournisseur de cours du MVP, derrière l'interface `MarketDataProvider`. **OpenFIGI** reste chargé de la correspondance ISIN → ticker. Chaque actif stocke son **symbole fournisseur** (ex. `CW8.PAR`), dérivé du ticker et du code de place OpenFIGI par une table de correspondance (Euronext Paris → `.PAR`, Amsterdam → `.AMS`), avec `SYMBOL_SEARCH` en vérification de dernier recours. Le prototype de l'adaptateur et la lecture des conditions d'utilisation se font dans CAP-3.

### Seul le worker appelle le fournisseur

**L'API n'appelle jamais le fournisseur pour répondre à un utilisateur.** Elle lit uniquement Valkey et PostgreSQL. Toute requête au fournisseur passe par un job BullMQ exécuté par le worker, sous le contrôle du budget.

### Deux niveaux de cache, plus la persistance

| Niveau      | Technologie           | Rôle                                                                                                               |
| ----------- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Appareil    | TanStack Query + MMKV | Affiche instantanément les dernières données connues, même hors ligne, puis les met à jour en arrière-plan.        |
| Serveur     | Valkey                | Dernier cours de chaque actif, servi à tous les utilisateurs qui le suivent. Compteurs de budget et files de jobs. |
| Persistance | PostgreSQL            | Historique des clôtures de chaque actif, conservé indéfiniment. Source des calculs de performance.                 |

### Historique en trois couches

| Période couverte                 | Source                                                  | Coût                         |
| -------------------------------- | ------------------------------------------------------- | ---------------------------- |
| Depuis la cotation de l'actif    | `TIME_SERIES_WEEKLY` : une clôture par semaine          | 1 requête, une seule fois    |
| Les 100 dernières séances        | `TIME_SERIES_DAILY` (compact) : une clôture par séance  | Inclus dans le job quotidien |
| À partir de l'arrivée de l'actif | Accumulation : chaque clôture quotidienne est conservée | Inclus dans le job quotidien |

- Chaque clôture est stockée avec sa **granularité** (quotidienne ou hebdomadaire). Une clôture quotidienne remplace toujours la clôture hebdomadaire de la même semaine.
- On stocke les **cours**, jamais les performances : celles-ci sont recalculées à partir des ordres et des cours, car un ordre peut être ajouté, corrigé ou supprimé après coup ([ADR 0003](0003-performance-methodology.md)).
- Un actif téléchargé une fois sert à tous les utilisateurs qui le détiennent.

### Rafraîchissement

- **Une fois par jour de bourse, après la clôture** de la place de cotation (Euronext : 17h30, heure de Paris). L'heure exacte du job, après la publication des cours par Alpha Vantage, est calée dans CAP-3.
- Le job quotidien appelle `TIME_SERIES_DAILY` (compact) pour chaque actif détenu ou suivi : une seule requête met à jour le dernier cours et **comble automatiquement les jours manqués** (panne, jour férié), sur 100 séances.
- **Nouvel actif :** une requête `TIME_SERIES_WEEKLY` pour l'historique ancien, puis il rejoint le job quotidien. Un ordre ancien ne demande donc plus de téléchargement complémentaire : l'historique hebdomadaire couvre déjà toute la vie de l'actif.

### Budget de requêtes

| Mécanisme           | Règle                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Limiteur par minute | _Token bucket_ de 5 jetons par minute dans Valkey (`MARKET_DATA_MINUTE_REQUESTS`).                         |
| Compteur journalier | 25 requêtes par jour (`MARKET_DATA_DAILY_REQUESTS`), remis à zéro à l'heure du quota du fournisseur.       |
| Priorité            | 1. Clôtures des actifs détenus. 2. Historique des nouveaux actifs. 3. Actifs seulement suivis (watchlist). |
| Report              | Une requête qui dépasse le budget est reportée au lendemain, jamais abandonnée.                            |

**Capacité :** une requête par actif et par jour, plus une requête unique par nouvel actif. Le plan gratuit couvre environ **20 actifs distincts**, quel que soit le nombre d'utilisateurs, avec une marge pour l'arrivée de nouveaux actifs.

### Recherche d'actif

La recherche par ISIN, nom ou ticker passe en priorité par **OpenFIGI**, qui ne consomme pas le budget Alpha Vantage. `SYMBOL_SEARCH` d'Alpha Vantage, déclenché par un utilisateur, contredirait la règle « seul le worker appelle le fournisseur » ; son usage éventuel (en dernier recours, avec cache) est tranché dans CAP-3 et CAP-5.

## Conséquences

- **Plus simple :** la consommation est minime et prévisible ; l'API répond vite, sans dépendre de la disponibilité du fournisseur ; aucun coût en phase personnelle.
- **Affichage :** les cours datent de la dernière clôture. L'indicateur de fraîcheur l'affiche (« Clôture du 28/11 »), et l'application ne présente jamais un cours ancien comme un cours du jour.
- **Précision :** avant les 100 dernières séances, l'historique n'a qu'un point par semaine. Les graphiques longs (1A, 5A, Tout) n'en souffrent pas ; la valeur de début d'une période ancienne est lue sur la clôture de la semaine ([ADR 0003](0003-performance-methodology.md)).
- **Risque :** les cours ne sont pas ajustés des divisions de parts (fonction premium). Une division, rare pour un ETF, devra être corrigée manuellement dans l'historique.
- **Limite de capacité :** au-delà d'environ 20 actifs distincts, il faudra un plan payant ou un second fournisseur. L'interface `MarketDataProvider` permet de basculer sans toucher au reste du code.
- **Licence, à vérifier dans CAP-3 :** les conditions d'utilisation de la clé gratuite Alpha Vantage. Une ouverture au public nécessitera de toute façon un plan avec droits d'affichage.
