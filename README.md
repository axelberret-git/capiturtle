<div align="center">

<img src="docs/assets/icon.png" alt="Logo CapiTurtle" width="140" />

# CapiTurtle

**Compound. Repeat.**

Suivi de portefeuille boursier orienté investissement long terme et DCA, sur iOS, Android et web.

![Statut](https://img.shields.io/badge/statut-en%20développement-C8963E)
![Plateformes](https://img.shields.io/badge/plateformes-iOS%20%7C%20Android%20%7C%20Web-0F2A44)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-0F2A44)
![Licence](https://img.shields.io/badge/licence-propriétaire-5B6472)

</div>

---

## Sommaire

1. [Vision](#vision)
2. [Fonctionnalités](#fonctionnalités)
3. [Méthodologie de calcul](#méthodologie-de-calcul)
4. [Stack technique](#stack-technique)
5. [Architecture](#architecture)
6. [Données de marché et budget de requêtes](#données-de-marché-et-budget-de-requêtes)
7. [Rapports et exports](#rapports-et-exports)
8. [Structure du dépôt](#structure-du-dépôt)
9. [Démarrage en local](#démarrage-en-local)
10. [Variables d'environnement](#variables-denvironnement)
11. [Gestion des secrets](#gestion-des-secrets)
12. [Déploiement](#déploiement)
13. [Sauvegardes et migration de serveur](#sauvegardes-et-migration-de-serveur)
14. [Qualité et conventions](#qualité-et-conventions)
15. [Sécurité](#sécurité)
16. [Scalabilité](#scalabilité)
17. [Feuille de route](#feuille-de-route)
18. [Licence](#licence)

---

## Vision

CapiTurtle est une application de suivi de patrimoine boursier pensée pour l'investisseur patient : celui qui investit régulièrement (DCA), sur le long terme, principalement via des ETF.

**Principes produit :**

- **Rassurant** : une interface sobre et lisible, adaptée aux investisseurs expérimentés comme aux débutants.
- **Rapide** : l'application affiche instantanément les dernières données connues, puis les rafraîchit en arrière-plan.
- **Sobre en ressources** : aucune requête vers les fournisseurs de données n'est déclenchée directement par un utilisateur ; tout passe par un cache mutualisé.
- **Portable** : l'ensemble de la plateforme est conteneurisé et peut être déplacé d'un serveur à un autre en quelques minutes.

---

## Fonctionnalités

### MVP (v1)

L'utilisateur alimente lui-même l'application : il crée ses enveloppes, puis y saisit ses ordres, y compris des ordres passés, sans limite d'ancienneté.

| Domaine     | Fonctionnalité                                                                                                                             | Statut     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Compte      | Inscription, connexion, déconnexion, réinitialisation du mot de passe, suppression du compte                                               | 🔲 À faire |
| Enveloppes  | Création d'enveloppes **PEA**, **CTO** et **assurance-vie** (nom, établissement, date d'ouverture)                                         | 🔲 À faire |
| Recherche   | Recherche d'un actif par **ISIN**, ticker ou nom, avec choix de la place de cotation                                                       | 🔲 À faire |
| Recherche   | Fiche actif : dernière clôture, variation de la dernière séance, place de cotation, devise                                                 | 🔲 À faire |
| Ordres      | Saisie d'un ordre d'achat ou de vente : enveloppe, actif, **quantité**, **montant ou prix unitaire**, frais, **date et heure d'exécution** | 🔲 À faire |
| Ordres      | Saisie d'**ordres antérieurs** (ex. un achat de juillet 2026 saisi en décembre 2026)                                                       | 🔲 À faire |
| Ordres      | Historique des ordres : filtre, modification, suppression avec recalcul automatique                                                        | 🔲 À faire |
| DCA         | Plan DCA : actif, enveloppe, montant, fréquence, jour ; rappel et ordre pré-rempli                                                         | 🔲 À faire |
| Performance | Par **actif**, **enveloppe** et **patrimoine** : valeur, **montant investi**, **+/- value en € et en %**                                   | 🔲 À faire |
| Performance | Périodes **1J, 5J, 1M, 3M, YTD, 1A, 5A, Tout**                                                                                             | 🔲 À faire |
| Performance | Plus-values réalisées sur les ventes                                                                                                       | 🔲 À faire |
| Graphiques  | Évolution de la valeur et du montant investi sur la période choisie                                                                        | 🔲 À faire |
| Répartition | Répartition par actif, type d'actif et enveloppe, sur le patrimoine entier ou une **sélection d'enveloppes** (ex. PEA + CTO)               | 🔲 À faire |
| Répartition | Répartition géographique sur une carte du monde, à partir des poids par pays des indices                                                   | 🔲 À faire |
| DCA         | Rappel mensuel de saisie des ordres (« Un achat ou une vente à ajouter en décembre ? »)                                                    | 🔲 À faire |
| Exports     | **Rapport PDF** professionnel : période, graphiques, répartition, sous-partie par enveloppe, positions, ordres                             | 🔲 À faire |
| Exports     | **Export CSV** simple : ordres, positions, performance                                                                                     | 🔲 À faire |
| Watchlist   | Liste d'actifs suivis sans position                                                                                                        | 🔲 À faire |
| Interface   | Mode clair, sombre ou système, au choix dans les Réglages                                                                                  | 🔲 À faire |
| Interface   | Indicateur de fraîcheur des cours (« Clôture du 28/11 »)                                                                                   | 🔲 À faire |

**Exemple :** un utilisateur verse 140 € sur son PEA et achète 10 parts d'un ETF S&P 500, ordre exécuté le 05/12/2026 à 09:12. Il saisit l'enveloppe, l'actif, la quantité (10), le montant (140 €) et la date et l'heure. Le prix unitaire (14 €) est calculé automatiquement, et l'ordre est immédiatement pris en compte dans toutes les performances.

### Versions suivantes

| Domaine    | Fonctionnalité                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------- |
| Enveloppes | Wallet **crypto**, **immobilier**, **PER**, **PEE**, comptes épargne                                                 |
| Engagement | **Gamification** professionnelle pour rendre le DCA motivant (objectifs, séries de versements, jalons de patrimoine) |
| Import     | Import CSV des relevés de courtiers (Boursorama, Trade Republic, Degiro…)                                            |
| Revenus    | Suivi des dividendes et du rendement                                                                                 |
| Analyse    | Répartition par secteur (composition des ETF)                                                                        |
| Analyse    | Simulateur d'intérêts composés et projection DCA                                                                     |
| Alertes    | Notifications de seuil de prix et de variation                                                                       |
| Devises    | Multi-devises avec conversion automatique                                                                            |
| Plateforme | Internationalisation (FR, EN)                                                                                        |
| Offre      | Comptes multiples, abonnement et fonctionnalités premium                                                             |

---

## Méthodologie de calcul

| Indicateur                      | Calcul                                                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PRU**                         | Prix moyen pondéré d'acquisition, frais inclus, recalculé à chaque achat. Une vente ne modifie pas le PRU.                                                                |
| **Montant investi**             | Somme des achats (frais inclus) moins le coût d'acquisition des parts vendues.                                                                                            |
| **Valeur**                      | Quantité détenue × dernier cours connu.                                                                                                                                   |
| **+/- value latente**           | Valeur − (quantité × PRU), en € et en % du coût d'acquisition.                                                                                                            |
| **+/- value réalisée**          | (Prix de vente − PRU) × quantité vendue − frais de vente.                                                                                                                 |
| **Performance sur une période** | Gain en € = valeur de fin − valeur de début − apports nets de la période. Le % utilise la méthode de **Dietz modifiée** : un versement n'est jamais compté comme un gain. |
| **Historique**                  | Valorisation quotidienne reconstituée à partir des ordres et des cours de clôture, y compris pour les ordres antérieurs.                                                  |

La période **1J** compare la dernière clôture à celle de la séance précédente. **YTD** part de la dernière clôture de l'année précédente. La valeur de début d'une période se lit sur la dernière clôture connue à cette date : au-delà des 100 dernières séances, l'historique est hebdomadaire, avec au plus une semaine d'écart.

Ces calculs sont centralisés dans un module unique de l'API, couvert par des tests unitaires. Règles détaillées et exemples chiffrés : [ADR 0003](docs/adr/0003-performance-methodology.md).

---

## Stack technique

Les raisons de ces choix et les options écartées sont décrites dans l'[ADR 0001](docs/adr/0001-stack.md). Toutes les décisions sont listées dans [docs/adr/](docs/adr/README.md).

### Application (iOS, Android, Web)

| Brique          | Choix                     | Rôle                                      |
| --------------- | ------------------------- | ----------------------------------------- |
| Framework       | **React Native + Expo**   | Une base de code pour iOS, Android et Web |
| Navigation      | **Expo Router**           | Routage par fichiers, liens profonds      |
| Langage         | **TypeScript** (strict)   | Typage de bout en bout                    |
| Données serveur | **TanStack Query**        | Cache côté client, stale-while-revalidate |
| État local      | **Zustand**               | État d'interface léger                    |
| Stockage local  | **MMKV**                  | Persistance rapide du cache hors ligne    |
| Graphiques      | **Victory Native** (Skia) | Graphiques performants sur mobile         |
| Validation      | **Zod**                   | Schémas partagés avec l'API               |

### Backend

| Brique            | Choix                                   | Rôle                                                  |
| ----------------- | --------------------------------------- | ----------------------------------------------------- |
| Runtime           | **Node.js LTS**                         | Exécution de l'API et du worker                       |
| Framework HTTP    | **Fastify**                             | API REST rapide et légère                             |
| Base de données   | **PostgreSQL**                          | Utilisateurs, portefeuilles, transactions, historique |
| ORM               | **Drizzle ORM**                         | Requêtes typées et migrations SQL                     |
| Cache             | **Valkey** (compatible Redis)           | Cache des cours, compteurs de requêtes, files de jobs |
| Jobs              | **BullMQ**                              | Rafraîchissement planifié des cours                   |
| Authentification  | **Better Auth**                         | Sessions, mots de passe, extensible OAuth             |
| Documentation API | **OpenAPI** (généré depuis les schémas) | Contrat d'API                                         |
| Rapports PDF      | **Gotenberg** (conteneur HTML → PDF)    | Génération des rapports de performance                |

### Fournisseurs de données

| Fournisseur       | Usage                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| **Alpha Vantage** | Cours de clôture et historiques (plan gratuit, voir [ADR 0002](docs/adr/0002-market-data-cache-budget.md)) |
| **OpenFIGI**      | Correspondance ISIN → ticker et place de cotation (gratuit, sans consommer le budget Alpha Vantage)        |

### Infrastructure

| Brique            | Choix                                                        |
| ----------------- | ------------------------------------------------------------ |
| Hôte              | VPS **Proxmox**, VM **Ubuntu Server LTS**                    |
| Conteneurs        | **Docker** + **Docker Compose**                              |
| Reverse proxy     | **Caddy** (HTTPS automatique Let's Encrypt)                  |
| CI/CD             | **GitHub Actions**                                           |
| Registre d'images | **GitHub Container Registry** (GHCR)                         |
| Secrets           | **GitHub Environments**, copie de secours dans **Bitwarden** |
| Monorepo          | **pnpm workspaces** + **Turborepo**                          |

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        M[App mobile<br/>iOS / Android]
        W[App web]
    end

    subgraph VM["VM Ubuntu Server (Proxmox)"]
        C[Caddy<br/>HTTPS]
        A[API Fastify]
        K[Worker BullMQ]
        P[(PostgreSQL)]
        V[(Valkey)]
        G[Gotenberg<br/>PDF]
    end

    AV[Alpha Vantage]
    OF[OpenFIGI]

    M --> C
    W --> C
    C --> A
    A --> V
    A --> P
    K --> V
    K --> P
    K --> AV
    A -. ISIN inconnu .-> OF
    K --> G
```

**Règle clé :** l'API ne contacte jamais le fournisseur de cours pour répondre à un utilisateur. Elle lit le cache Valkey et la base PostgreSQL. Seul le worker consomme des requêtes, selon un budget contrôlé.

### Les deux niveaux de cache

1. **Sur l'appareil** (TanStack Query + MMKV) : l'application affiche immédiatement les dernières valeurs connues, même hors ligne, puis les met à jour en arrière-plan.
2. **Sur le serveur** (Valkey) : un cours n'est demandé qu'une seule fois au fournisseur, puis servi à tous les utilisateurs qui suivent cet actif.

---

## Données de marché et budget de requêtes

Les fournisseurs de données facturent à la requête, et les places européennes sont rarement couvertes par les offres gratuites. Le MVP s'appuie sur le plan gratuit d'**Alpha Vantage** (**25 requêtes par jour, 5 par minute**), qui couvre les ETF d'Euronext Paris. La consommation est pilotée de façon stricte. Les tests des fournisseurs et le détail des règles sont dans l'[ADR 0002](docs/adr/0002-market-data-cache-budget.md).

L'investisseur long terme n'a pas besoin du temps réel : l'application travaille sur les **cours de clôture**, actualisés chaque soir, et affiche toujours leur date.

### Règles de rafraîchissement

| Règle                    | Détail                                                                                                                                                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actifs actifs uniquement | Seuls les actifs détenus ou suivis par au moins un utilisateur sont rafraîchis.                                                                                                                                                                   |
| Une fois par jour        | À 22h, heure de Paris (`MARKET_DATA_REFRESH_TIME`), bien après la clôture d'Euronext (17h30), les jours de bourse. Les fermetures d'Euronext sont versionnées dans le code.                                                                       |
| À jour                   | Un actif est à jour quand son dernier cours quotidien en base date au moins de la dernière séance clôturée. Une relance le même jour ne coûte rien ; un cours non encore publié est redemandé au passage suivant (log `market_data.quote.stale`). |
| Un passage à la fois     | Le passage planifié et `pnpm market-data:refresh` passent par la même file BullMQ : jamais deux passages simultanés.                                                                                                                              |
| Erreurs                  | Une erreur sur un actif n'arrête pas les autres. Le quota du jour ou une clé refusée arrêtent le passage ; les requêtes restantes attendent.                                                                                                      |
| Dernier cours            | Écrit dans Valkey avec sa date, la clôture précédente et la variation, corrections comprises ([ADR 0008](docs/adr/0008-quote-refresh-worker.md)).                                                                                                 |
| Rattrapage automatique   | Le job quotidien récupère les 100 dernières séances : un jour manqué (panne, jour férié) se comble au passage suivant.                                                                                                                            |
| Limiteur par minute      | Un « token bucket » dans Valkey garantit de ne jamais dépasser la limite par minute.                                                                                                                                                              |
| Budget journalier        | Compteur de requêtes dans Valkey. Une requête qui dépasse le budget est reportée au lendemain, jamais abandonnée.                                                                                                                                 |
| Priorité                 | Clôtures des actifs détenus, puis historique des nouveaux actifs, puis actifs seulement suivis.                                                                                                                                                   |
| Espacement               | Au moins 13 secondes entre deux requêtes : le plan gratuit refuse les rafales, même à plus d'une seconde d'écart.                                                                                                                                 |
| Remise à zéro            | Le compteur journalier suit l'heure de remise à zéro du quota du fournisseur (configurable, minuit à New York par défaut), pas minuit à Paris.                                                                                                    |
| Alerte de dépassement    | Quand les actifs à rafraîchir dépassent le budget quotidien, le worker écrit un log `warn` (`market_data.budget.over_daily_limit`) et l'endpoint d'administration le signale.                                                                     |
| Administration           | `GET /admin/market-data/budget`, protégé par `ADMIN_API_TOKEN` : consommation du jour, requêtes en attente, alerte en cours. L'endpoint lit Valkey, il n'appelle jamais le fournisseur.                                                           |
| Recherche ISIN           | La correspondance ISIN → ticker passe par OpenFIGI, mise en cache 30 jours, sans consommer le budget Alpha Vantage.                                                                                                                               |
| Symbole fournisseur      | Chaque actif stocke son symbole Alpha Vantage (ex. `CW8.PAR`), dérivé du ticker et du code de place OpenFIGI par une table de correspondance (Euronext Paris → `.PAR`, Amsterdam → `.AMS`).                                                       |

### Historique des cours

| Période couverte                 | Source                                   | Coût                         |
| -------------------------------- | ---------------------------------------- | ---------------------------- |
| Depuis la cotation de l'actif    | Une clôture par semaine                  | 1 requête, une seule fois    |
| Les 100 dernières séances        | Une clôture par séance                   | Inclus dans le job quotidien |
| À partir de l'arrivée de l'actif | Chaque clôture quotidienne est conservée | Inclus dans le job quotidien |

Règles de stockage ([ADR 0007](docs/adr/0007-price-history-storage.md)) :

- On stocke les **cours bruts** du fournisseur, en décimal exact. Les performances ne sont jamais stockées.
- Un cours quotidien remplace le point hebdomadaire de sa **semaine ISO**. Un point hebdomadaire n'écrase jamais un cours quotidien.
- Rejouer un import ne change rien. Si plus de 100 séances ont été manquées, l'import quotidien le signale et l'historique hebdomadaire est rechargé pour combler le trou.
- Un écart de plus de 30 % entre deux clôtures consécutives (`MARKET_DATA_PRICE_JUMP_THRESHOLD`) est signalé dans les logs, jamais corrigé automatiquement : une division de parts ou un cours erroné.
- Un cours erroné se corrige à la main. La correction est stockée à part et survit aux imports suivants. Une division de parts ne se corrige pas sur les cours : elle ajustera les quantités et le PRU (ticket dédié).

```bash
pnpm prices:jumps -- --asset CW8.PAR        # Écarts anormaux sur tout l'historique
pnpm prices:correct -- --asset CW8.PAR --date 2026-12-16 --close 690.50 --reason "Cours erroné"
pnpm prices:correct -- --asset CW8.PAR --date 2026-12-16 --remove
```

Un actif téléchargé une fois sert à tous les utilisateurs qui le détiennent. Un **ordre antérieur**, même de plusieurs années, ne demande aucun téléchargement supplémentaire : l'historique hebdomadaire couvre déjà toute la vie de l'actif. La valorisation passée est simplement recalculée.

### Estimation de la consommation

```
requêtes/jour ≈ nombre d'actifs distincts + nouveaux actifs du jour
```

Le plan gratuit supporte environ **20 actifs distincts**, avec une marge pour l'arrivée de nouveaux actifs. Ce nombre ne dépend pas du nombre d'utilisateurs.

### Lecture des cours par l'API

`GET /quotes?assetIds=<uuid>,<uuid>` renvoie le dernier cours de chaque actif, avec la date de sa clôture ([ADR 0009](docs/adr/0009-quote-reading.md)) :

```json
{
  "quotes": [
    {
      "assetId": "2b3d9bf7-3041-45a6-ae3e-1ff89b603fc0",
      "price": "717.2100",
      "change": "4.4800",
      "changePct": "0.6286",
      "asOf": "2026-12-24"
    }
  ]
}
```

| Règle               | Détail                                                                                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format              | `price`, `change` et `changePct` sont des chaînes décimales exactes. `changePct` est un pourcentage à 4 décimales (`"0.6286"` = 0,6286 %). `asOf` est la date de la clôture, jamais l'heure de la requête. |
| Variation           | Entre les deux dernières clôtures **quotidiennes** seulement. Sinon, `change` et `changePct` valent `null`.                                                                                                |
| Sources             | Valkey d'abord, en une seule lecture groupée. Sinon, la base en une seule requête SQL, puis les entrées manquantes sont réécrites dans Valkey (`SET NX` : jamais par-dessus le worker).                    |
| Actif sans cours    | Ses quatre valeurs sont à `null`. Son historique est mis en file pour le prochain passage du worker, une seule fois (`HSETNX`). Aucun appel au fournisseur.                                                |
| Identifiants        | 50 au plus, séparés par des virgules. Un identifiant inconnu est absent de la réponse ; un identifiant mal formé renvoie une erreur 400.                                                                   |
| Valkey indisponible | Réponse servie depuis la base, sans erreur. Un log `warn` au plus par minute.                                                                                                                              |
| Authentification    | Aucune pour l'instant : CAP-30 protégera la route.                                                                                                                                                         |
| Documentation       | `GET /openapi.json`, générée depuis les schémas Zod partagés. Servie hors production uniquement.                                                                                                           |

Les clés `capiturtle:market-data:quote:<assetId>` de CAP-27 ne sont plus lues : leur variation pouvait comparer un cours hebdomadaire. Pour les supprimer, une fois pour toutes :

```bash
docker compose -f infra/docker-compose.dev.yml exec -T valkey sh -c \
  "valkey-cli --scan --pattern 'capiturtle:market-data:quote:*' | xargs -r valkey-cli del"
```

### Abstraction du fournisseur

Les fournisseurs sont accessibles via une interface `MarketDataProvider` (cours, historique, recherche). Changer de fournisseur ou de plan ne demande qu'un nouvel adaptateur, sans toucher au reste du code.

> **Limites connues du plan gratuit :** pas de temps réel ; un point par semaine au-delà des 100 dernières séances ; cours non ajustés des divisions de parts ; environ 20 actifs distincts. L'usage gratuit est réservé à un cadre personnel : une ouverture au public nécessitera un plan avec droits d'affichage.

---

## Rapports et exports

### Rapport PDF

Généré à la demande, de façon asynchrone (job BullMQ), à partir d'un template HTML converti en PDF par Gotenberg.

| Section              | Contenu                                                                      |
| -------------------- | ---------------------------------------------------------------------------- |
| Page de garde        | Logo, titulaire, période couverte, date d'édition                            |
| Synthèse             | Valeur du patrimoine, montant investi, +/- value en € et en % sur la période |
| Graphiques           | Évolution de la valeur et du montant investi                                 |
| Répartition          | Par enveloppe, par actif, par type d'actif                                   |
| Détail par enveloppe | Une sous-partie par enveloppe : synthèse, graphique, répartition, positions  |
| Positions            | Quantité, PRU, cours, valeur, montant investi, +/- value latente             |
| Ordres               | Liste exhaustive des ordres de la période                                    |
| Méthodologie         | Rappel des méthodes de calcul et des sources de cours                        |
| Mentions             | Document informatif, ne constitue pas un conseil en investissement           |

### Export CSV

Format volontairement simple, séparateur `;`, encodage UTF-8, dates ISO 8601, montants en euros avec le point comme séparateur décimal.

| Fichier           | Colonnes                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| `ordres.csv`      | date_execution, enveloppe, isin, ticker, nom, sens, quantite, prix_unitaire, frais, montant_total           |
| `positions.csv`   | enveloppe, isin, ticker, nom, quantite, pru, cours, valeur, montant_investi, plus_value_eur, plus_value_pct |
| `performance.csv` | date, perimetre, valeur, montant_investi, plus_value_eur                                                    |

---

## Structure du dépôt

```
capiturtle/
├── apps/
│   ├── mobile/                # Application Expo (iOS, Android, Web)
│   │   ├── app/               # Écrans (Expo Router)
│   │   ├── components/
│   │   ├── features/          # portfolio, dca, search, auth…
│   │   ├── format/            # Formatage français des nombres et des dates (ADR 0010)
│   │   ├── dev/               # Écrans de développement, absents des builds de production
│   │   └── theme/             # Palette, typographie, espacements, thème clair et sombre
│   └── api/                   # Backend Fastify
│       ├── src/
│       │   ├── modules/       # auth, assets, envelopes, orders, dca, performance, reports
│       │   ├── reports/       # Templates HTML des rapports PDF
│       │   ├── providers/     # alpha-vantage, openfigi (MarketDataProvider)
│       │   ├── jobs/          # Worker BullMQ : rafraîchissement, clôtures
│       │   ├── db/            # Schéma Drizzle, migrations, seed
│       │   └── lib/           # Cache, budget de requêtes, logs
│       ├── drizzle/           # Migrations SQL générées (versionnées)
│       └── Dockerfile
├── packages/
│   ├── shared/                # Types et schémas Zod partagés
│   └── config/                # ESLint, TypeScript, Prettier
├── infra/
│   ├── docker-compose.yml     # Production
│   ├── docker-compose.dev.yml # Services locaux (Postgres, Valkey)
│   ├── Caddyfile
│   ├── README.md              # Préparation de la VM
│   └── scripts/               # Provisionnement, sauvegarde, déploiement
├── docs/
│   ├── assets/                # Logo, captures
│   └── adr/                   # Décisions d'architecture
├── .github/workflows/         # CI et déploiement
├── .env.example
├── turbo.json
└── pnpm-workspace.yaml
```

---

## Démarrage en local

### Prérequis

- Node.js LTS et pnpm
- Docker et Docker Compose
- Une clé API Alpha Vantage (plan gratuit)
- Expo Go sur un téléphone, ou un simulateur iOS / Android

### Installation

```bash
git clone git@github.com:<utilisateur>/capiturtle.git
cd capiturtle
pnpm install
cp .env.example .env              # puis renseigner les valeurs

docker compose -f infra/docker-compose.dev.yml up -d --wait   # Postgres + Valkey
pnpm db:migrate                   # Applique les migrations
pnpm db:seed                      # Facultatif : quelques ETF de test
pnpm dev                          # Lance l'API et l'app Expo
pnpm worker:dev                   # Facultatif : le worker des cours (clé Alpha Vantage requise)
```

### Services locaux (Docker)

En local, Docker ne fait tourner que PostgreSQL et Valkey. L'API, le worker et l'app Expo tournent directement sur la machine (`pnpm dev`, plus `pnpm worker:dev` pour le worker), pour le rechargement à chaud et Expo Go. Le worker est lancé à part : il consomme le budget Alpha Vantage chaque soir de bourse.

| Service    | Image                    | Port             | Volume                  |
| ---------- | ------------------------ | ---------------- | ----------------------- |
| PostgreSQL | `postgres:19-alpine`     | `127.0.0.1:5432` | `capiturtle_pg_dev`     |
| Valkey     | `valkey/valkey:9-alpine` | `127.0.0.1:6379` | `capiturtle_valkey_dev` |

Les versions majeures sont figées : le compose de production reprend les mêmes. Les ports ne sont liés qu'à `127.0.0.1`, donc inaccessibles depuis le réseau. Les identifiants de développement (`capiturtle` / `capiturtle`, base `capiturtle`) correspondent à `DATABASE_URL` et `VALKEY_URL` dans `.env.example`.

### Tester sur un téléphone avec Expo Go

Par défaut, l'API n'écoute que sur `127.0.0.1` (`API_HOST`) : elle est invisible depuis le réseau local, ce qui compte tant que l'authentification (CAP-30) n'est pas livrée. Un téléphone avec Expo Go passe par le réseau local : pour un test, il faut l'ouvrir temporairement.

1. Mettre `API_HOST=0.0.0.0` dans `.env`, puis relancer `pnpm dev`. `::` a le même effet : l'API est alors exposée sur toutes les interfaces, en IPv4 comme en IPv6.
2. Faire pointer `EXPO_PUBLIC_API_URL` vers l'adresse IP locale de la machine (par exemple `http://192.168.1.20:3000`), car `localhost` désigne le téléphone lui-même. Cette étape ne servira qu'une fois l'app branchée sur l'API : aujourd'hui, l'app ne lit pas encore cette variable (et Expo lit le `.env` de `apps/mobile/`, pas celui de la racine).
3. Connecter le téléphone au même réseau, un réseau de confiance, et autoriser le port de l'API dans le pare-feu si besoin.
4. Vérifier depuis le navigateur du téléphone : `http://<IP locale>:3000/health` doit répondre.
5. Revenir à `API_HOST=127.0.0.1` après le test, tant que l'authentification n'est pas livrée.

L'adresse IP locale s'obtient avec `ip -4 addr` (Linux) ou `ipconfig getifaddr en0` (macOS).

En production, le conteneur de l'API définit `API_HOST=0.0.0.0` pour que Caddy puisse le joindre. L'API reste protégée : seul Caddy publie des ports (CAP-20).

```bash
# Démarrer et attendre que les healthchecks passent
docker compose -f infra/docker-compose.dev.yml up -d --wait

# Vérifier l'état
docker compose -f infra/docker-compose.dev.yml ps

# Arrêter (les données sont conservées)
docker compose -f infra/docker-compose.dev.yml down

# Remettre à zéro : ⚠️ efface toutes les données locales (base et cache)
docker compose -f infra/docker-compose.dev.yml down -v
```

### Base de données

Le schéma Drizzle vit dans `apps/api/src/db/schema.ts`. Après une modification :

```bash
pnpm db:generate -- --name add_watchlist   # Écrit apps/api/drizzle/XXXX_add_watchlist.sql
pnpm db:migrate                            # L'applique sur DATABASE_URL
```

- La migration générée se relit puis se commite avec le schéma. La CI échoue si le schéma a changé sans migration.
- `pnpm db:seed` insère quelques ETF S&P 500 et MSCI World cotés sur Euronext Paris. Il est idempotent : un actif déjà présent n'est ni dupliqué ni modifié.
- Les commandes lisent `DATABASE_URL` dans `.env`, ou dans l'environnement s'il la définit déjà.
- Les tests d'intégration créent une base éphémère par fichier de test sur ce même serveur, puis la suppriment.

### Commandes utiles

| Commande                   | Effet                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm dev`                 | Lance tous les services en mode développement                                         |
| `pnpm worker:dev`          | Lance le worker des cours (il appelle Alpha Vantage chaque soir de bourse)            |
| `pnpm market-data:refresh` | Lance un passage de rafraîchissement maintenant, via le worker, et affiche le rapport |
| `pnpm build`               | Construit tous les paquets                                                            |
| `pnpm lint`                | Analyse statique                                                                      |
| `pnpm typecheck`           | Vérification des types                                                                |
| `pnpm test`                | Tests unitaires et d'intégration                                                      |
| `pnpm format`              | Formate le code avec Prettier (`pnpm format:check` en CI)                             |
| `pnpm db:generate`         | Génère une migration depuis le schéma Drizzle                                         |
| `pnpm db:migrate`          | Applique les migrations                                                               |
| `pnpm db:seed`             | Applique les migrations puis insère les données de test                               |
| `pnpm prices:jumps`        | Liste les écarts anormaux de l'historique d'un actif                                  |
| `pnpm prices:correct`      | Corrige un cours erroné, ou supprime la correction                                    |

---

## Variables d'environnement

Toutes les variables sont listées dans `.env.example`. Aucun secret n'est versionné.

| Variable                              | Service     | Description                                                                      |
| ------------------------------------- | ----------- | -------------------------------------------------------------------------------- |
| `NODE_ENV`                            | API, worker | `development` ou `production`                                                    |
| `API_PORT`                            | API         | Port d'écoute de l'API                                                           |
| `API_HOST`                            | API         | Adresse d'écoute de l'API (`127.0.0.1`) ; `0.0.0.0` ou `::` l'exposent au réseau |
| `DATABASE_URL`                        | API, worker | Connexion PostgreSQL                                                             |
| `VALKEY_URL`                          | API, worker | Connexion Valkey                                                                 |
| `AUTH_SECRET`                         | API         | Clé de signature des sessions                                                    |
| `CORS_ORIGINS`                        | API         | Origines autorisées (app web)                                                    |
| `ALPHA_VANTAGE_API_KEY`               | Worker      | Clé API Alpha Vantage                                                            |
| `MARKET_DATA_DAILY_REQUESTS`          | Worker      | Budget journalier (25 en plan gratuit)                                           |
| `MARKET_DATA_MINUTE_REQUESTS`         | Worker      | Limite par minute (5 en plan gratuit)                                            |
| `MARKET_DATA_MIN_INTERVAL_MS`         | Worker      | Écart minimal entre deux requêtes (13000 ms)                                     |
| `MARKET_DATA_QUOTA_RESET_TIME`        | API, worker | Heure de remise à zéro du quota journalier du fournisseur (`00:00`)              |
| `MARKET_DATA_QUOTA_RESET_TIMEZONE`    | API, worker | Fuseau de cette heure (`America/New_York`)                                       |
| `ADMIN_API_TOKEN`                     | API         | Jeton des endpoints d'administration ; vide, ils répondent 404                   |
| `MARKET_DATA_PRICE_JUMP_THRESHOLD`    | Worker      | Écart signalé entre deux clôtures consécutives (`0.30`, soit 30 %)               |
| `MARKET_DATA_REFRESH_TIME`            | Worker      | Heure du rafraîchissement quotidien, heure de Paris, en semaine (`22:00`)        |
| `MARKET_DATA_PROVIDER_RETRY_DELAY_MS` | Worker      | Attente avant un nouvel essai après un refus « minute » du fournisseur (`60000`) |
| `OPENFIGI_API_KEY`                    | API         | Optionnelle, augmente les quotas OpenFIGI                                        |
| `DOMAIN`                              | Caddy       | Nom de domaine public                                                            |
| `ACME_EMAIL`                          | Caddy       | E-mail pour les certificats Let's Encrypt                                        |
| `EXPO_PUBLIC_API_URL`                 | App         | URL publique de l'API                                                            |

---

## Gestion des secrets

| Emplacement                                       | Rôle                                                                                                                                                      |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GitHub Environments** (`staging`, `production`) | Source utilisée par la CI/CD. Les secrets sont injectés au moment du déploiement.                                                                         |
| **Bitwarden**                                     | Coffre de secours. Les secrets GitHub ne sont plus lisibles une fois enregistrés : Bitwarden permet de les retrouver ou de reconstruire un environnement. |
| **Serveur**                                       | Le fichier `.env` est généré par le workflow de déploiement, avec des droits restreints (`chmod 600`), et n'est jamais commité.                           |

**Règles :**

- Toute création ou rotation de secret est faite dans Bitwarden **et** dans GitHub.
- Un secret par environnement : aucune clé partagée entre staging et production.
- Les clés exposées dans un log ou un commit sont révoquées immédiatement.

---

## Déploiement

### Cible

- VPS **Proxmox** hébergeant une **VM Ubuntu Server LTS** dédiée.
- Docker et Docker Compose installés sur la VM.
- Services : `caddy`, `api`, `worker`, `web`, `postgres`, `valkey`, `gotenberg`.
- Seuls les ports 80 et 443 sont exposés publiquement (Caddy).
- Préparation de la VM (utilisateur `deploy`, SSH par clé, UFW, fail2ban, Docker) : voir [`infra/README.md`](infra/README.md).

### Pipeline CI/CD (GitHub Actions)

```mermaid
flowchart LR
    PR[Pull request] --> CI[Lint, typecheck, tests]
    CI --> MAIN[Merge sur main]
    MAIN --> BUILD[Build des images Docker]
    BUILD --> GHCR[Push sur GHCR]
    GHCR --> DEPLOY[Déploiement SSH sur la VM]
    DEPLOY --> UP["docker compose pull<br/>+ migrations + up -d"]
    UP --> CHECK[Health check]
```

1. Chaque pull request exécute le lint, la vérification des types et les tests.
2. Un merge sur `main` construit les images, versionnées par le SHA du commit, et les publie sur GHCR.
3. Le workflow se connecte à la VM en SSH, génère le `.env` depuis les secrets GitHub, applique les migrations et relance les services.
4. Un health check (`/health`) valide le déploiement. En cas d'échec, l'image précédente est redéployée.

Les applications mobiles sont construites et publiées séparément via **EAS Build** (Expo) vers TestFlight et la Play Console.

---

## Sauvegardes et migration de serveur

| Élément         | Méthode                                                    | Fréquence             |
| --------------- | ---------------------------------------------------------- | --------------------- |
| Base PostgreSQL | `pg_dump` compressé, conservé 14 jours, copie hors serveur | Quotidienne           |
| VM complète     | Sauvegarde Proxmox (vzdump)                                | Hebdomadaire          |
| Secrets         | Bitwarden                                                  | À chaque modification |

**Migrer vers un nouveau serveur :**

1. Installer Docker sur la nouvelle VM.
2. Ajouter la nouvelle VM comme cible dans les secrets GitHub (hôte, clé SSH).
3. Restaurer le dernier dump : `infra/scripts/restore.sh <fichier>`.
4. Relancer le workflow de déploiement.
5. Mettre à jour l'enregistrement DNS.

Valkey ne contient que des données reconstructibles (cache et compteurs) : il n'est pas sauvegardé.

---

## Qualité et conventions

| Sujet      | Convention                                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Branches   | `main` protégée ; branches `feat/CAP-123-description`, `fix/CAP-456-description`                                                             |
| Commits    | [Conventional Commits](https://www.conventionalcommits.org/) en anglais, avec la clé Jira : `feat(portfolio): compute average cost [CAP-42]` |
| Revue      | Merge uniquement via pull request avec CI au vert                                                                                            |
| Tests API  | Vitest (unitaires) et tests d'intégration sur une base PostgreSQL éphémère                                                                   |
| Tests app  | Jest + React Native Testing Library                                                                                                          |
| Formatage  | Prettier, ESLint, `typecheck` en CI                                                                                                          |
| Pre-commit | Hook husky + lint-staged : ESLint et Prettier sur les fichiers indexés                                                                       |
| Décisions  | Toute décision d'architecture est consignée dans `docs/adr/`                                                                                 |
| Suivi      | Tickets dans le projet Jira **CAP**                                                                                                          |

---

## Sécurité

- HTTPS obligatoire (Caddy, renouvellement automatique des certificats).
- Mots de passe hachés (Argon2) et sessions sécurisées via Better Auth.
- Limitation de débit sur l'API (`@fastify/rate-limit`), renforcée sur les routes d'authentification.
- Validation systématique des entrées par schémas Zod.
- Accès aux données strictement limité à l'utilisateur propriétaire.
- PostgreSQL et Valkey accessibles uniquement sur le réseau Docker interne.
- Conteneurs exécutés avec un utilisateur non root.
- Dépendances surveillées par Dependabot.

---

## Scalabilité

L'architecture est conçue pour passer d'un usage personnel à une offre publique sans réécriture.

| Axe                | Préparation                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| Montée en charge   | API sans état : plusieurs instances derrière Caddy sont possibles sans modification.                      |
| Coût des données   | Le cache mutualisé rend la consommation proportionnelle au nombre d'actifs, pas au nombre d'utilisateurs. |
| Fournisseurs       | Interface `MarketDataProvider` : changement ou ajout de fournisseur sans impact sur le métier.            |
| Multi-utilisateurs | Toutes les données sont rattachées à un utilisateur dès la v1.                                            |
| Infrastructure     | Docker Compose aujourd'hui ; les mêmes images peuvent être déployées sur Kubernetes ou un PaaS.           |
| Base de données    | PostgreSQL managé ou répliqué possible sans changement de code.                                           |
| Licences           | Le passage à un public externe nécessite un plan de données avec droits d'affichage.                      |

---

## Feuille de route

| Jalon                 | Contenu                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| **M0 — Fondations**   | Monorepo, CI, infrastructure Docker, déploiement sur la VM                                        |
| **M1 — Données**      | Intégration Alpha Vantage et OpenFIGI, cache, worker, historique des cours, budget de requêtes    |
| **M2 — Portefeuille** | Authentification, enveloppes, recherche ISIN, saisie des ordres (y compris antérieurs)            |
| **M3 — Performance**  | Moteur de calcul, périodes, tableaux de bord, répartition, plans DCA                              |
| **M4 — Exports**      | Rapport PDF et export CSV                                                                         |
| **M5 — Publication**  | Version web en production, TestFlight, Play Store (test interne)                                  |
| **Ensuite**           | Gamification, crypto, immobilier, PER, PEE, import courtiers, dividendes, alertes, offre publique |

Le détail est suivi dans le projet Jira **CAP**.

---

## Licence

Logiciel propriétaire. Tous droits réservés © Axel Berret.
