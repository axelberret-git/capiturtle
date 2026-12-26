# CLAUDE.md — CapiTurtle

Contexte du projet pour Claude Code. Le détail complet (architecture, déploiement, variables d'environnement) est dans `README.md`.

## Le produit

- **Nom :** CapiTurtle (jeu de mots _capital_ + _turtle_ : « la tortue qui capitalise »)
- **Slogan :** _Compound. Repeat._
- **Objectif :** application de suivi de patrimoine boursier pour l'investisseur long terme qui pratique le DCA. Une alternative personnelle à Finary, centrée sur les ETF.
- **Public :** d'abord usage personnel, puis potentiellement ouverte au public. Elle doit rassurer les investisseurs expérimentés ou plus âgés tout en restant accueillante pour les débutants.
- **Principe clé :** c'est l'utilisateur qui alimente l'application. Il crée ses enveloppes et saisit ses ordres, y compris des ordres anciens, sans limite d'ancienneté.
- **Plateformes :** iOS, Android et web, à partir d'une seule base de code.

## Périmètre du MVP

1. **Compte :** inscription, connexion, réinitialisation du mot de passe, suppression du compte avec export des données (RGPD).
2. **Enveloppes :** PEA, CTO et assurance-vie. Le type d'enveloppe est une énumération extensible (crypto, immobilier, PER et PEE viendront après le MVP).
3. **Recherche d'actif :** par ISIN, ticker ou nom (via OpenFIGI en priorité, pour ne pas consommer le budget de cours), avec choix de la place de cotation quand il y en a plusieurs.
4. **Ordres :** achat ou vente avec enveloppe, actif, quantité (décimale), montant total **ou** prix unitaire, frais, **date et heure d'exécution**.
   - Exemple : 10 parts d'ETF S&P 500 pour 140 € sur le PEA, exécuté le 05/12/2026 à 09:12 → prix unitaire 14 €.
   - Un ordre antérieur, même ancien de plusieurs années, ne demande aucun téléchargement : l'historique hebdomadaire couvre toute la vie de l'actif. Il déclenche seulement un recalcul.
5. **Performance :** valeur, montant investi, +/- value en € et en %, au niveau **actif**, **enveloppe** et **patrimoine**, sur les périodes **1J, 5J, 1M, 3M, YTD, 1A, 5A, Tout**.
6. **Répartition :** par actif, par type d'actif ou par enveloppe, sur le patrimoine entier ou sur une sélection d'enveloppes (ex. PEA + CTO).
7. **Plans DCA :** montant, fréquence, jour, rappel push, ordre pré-rempli, suivi du plan.
8. **Exports :** rapport PDF professionnel (synthèse, graphiques, répartition, une sous-partie par enveloppe, positions, ordres, méthodologie) et CSV simple.
9. **Watchlist**, mode clair et mode sombre, indicateur de fraîcheur des cours (« Clôture du 28/11 »).

**Après le MVP :** gamification professionnelle du DCA (objectifs, séries de versements, jalons ; jamais d'incitation au trading), crypto, immobilier, PER, PEE, import des relevés de courtiers, dividendes, multi-devises, alertes de prix.

**Question ouverte :** le MVP suppose des actifs cotés en euros. Le multi-devises (actifs en USD) reste à arbitrer.

## Stack

| Couche            | Choix                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo          | pnpm workspaces + Turborepo : `apps/mobile`, `apps/api`, `packages/shared`, `packages/config`                                     |
| App               | React Native + Expo (Expo Router), TypeScript strict, TanStack Query, Zustand, MMKV, Victory Native (Skia)                        |
| API               | Node.js LTS + Fastify, Drizzle ORM, PostgreSQL, Zod (schémas partagés dans `packages/shared`)                                     |
| Cache et jobs     | Valkey (compatible Redis) + BullMQ (worker séparé)                                                                                |
| Authentification  | Better Auth (Argon2)                                                                                                              |
| Données de marché | Alpha Vantage, plan gratuit (cours de clôture, historique) et OpenFIGI (ISIN → ticker), derrière l'interface `MarketDataProvider` |
| PDF               | Gotenberg (conteneur HTML → PDF)                                                                                                  |
| Infrastructure    | Docker Compose sur une VM Ubuntu Server LTS (Proxmox), Caddy (HTTPS), GitHub Actions → GHCR                                       |
| Secrets           | GitHub Environments, avec une copie de secours dans Bitwarden. Jamais de secret dans le dépôt.                                    |

## Règles d'architecture à respecter

- **L'API n'appelle jamais le fournisseur de cours pour répondre à un utilisateur.** Elle lit Valkey et PostgreSQL. Seul le worker consomme des requêtes.
- **Budget Alpha Vantage (plan gratuit) :** 25 requêtes par jour et 5 par minute, 1 requête par actif. Token bucket par minute et compteur journalier dans Valkey. Priorité : clôtures des actifs détenus, puis historique des nouveaux actifs, puis watchlist. Une requête hors budget est reportée au lendemain. Au moins 13 s entre deux requêtes (`MARKET_DATA_MIN_INTERVAL_MS`, voir `docs/adr/0008-quote-refresh-worker.md`). Compteur journalier calé sur l'heure de remise à zéro du fournisseur (configurable). Si les actifs à rafraîchir dépassent le budget, le worker écrit un log `warn` et l'endpoint d'administration (`ADMIN_API_TOKEN`) le signale. Capacité : environ 20 actifs distincts (voir `docs/adr/0002-market-data-cache-budget.md` et `docs/adr/0006-market-data-request-budget.md`).
- Pas de temps réel : le worker récupère les **cours de clôture une fois par jour de bourse**, à 22h, heure de Paris (`MARKET_DATA_REFRESH_TIME`), bien après la clôture d'Euronext à 17h30, uniquement pour les actifs détenus ou suivis par au moins un utilisateur. Le calendrier des fermetures d'Euronext est versionné dans le code. Un actif est à jour quand son dernier cours quotidien en base date au moins de la dernière séance clôturée : aucun marqueur dans Valkey.
- **Historique en trois couches :** hebdomadaire depuis la cotation (1 requête par nouvel actif), quotidien sur les 100 dernières séances, puis accumulation des clôtures quotidiennes. On stocke les cours, jamais les performances (toujours recalculées).
- **Symbole fournisseur (bloquant) :** OpenFIGI renvoie un ticker et un code de place (exchCode / MIC), alors qu'Alpha Vantage attend `CW8.PAR`. Chaque actif stocke son symbole fournisseur, dérivé par une table de correspondance par place (Euronext Paris → `.PAR`, Amsterdam → `.AMS`) ; `SYMBOL_SEARCH` sert de vérification en dernier recours, dans le respect du budget.
- **Cours non ajustés des divisions de parts** (plan gratuit) : un écart anormal entre deux clôtures consécutives est signalé (log `warn`, jamais corrigé automatiquement). Un cours erroné se corrige à la main dans une table à part, que les imports n'écrasent jamais ; une division de parts ajuste les quantités et le PRU, jamais les cours bruts. Un cours quotidien remplace le point hebdomadaire de sa semaine ISO (voir `docs/adr/0007-price-history-storage.md`).
- **Deux niveaux de cache :** sur l'appareil (TanStack Query + MMKV, affichage instantané puis mise à jour en arrière-plan) et sur le serveur (Valkey, mutualisé entre utilisateurs).
- Montants en **décimal exact**, jamais en flottant. Arrondi uniquement à l'affichage.
- Toutes les données sont rattachées à un utilisateur. Chaque requête est filtrée par propriétaire.

## Méthodologie de calcul

- **PRU :** prix moyen pondéré, frais inclus. Une vente ne modifie pas le PRU.
- **Montant investi :** achats (frais inclus) moins le coût d'acquisition des parts vendues.
- **+/- value latente :** valeur − quantité × PRU.
- **+/- value réalisée :** (prix de vente − PRU) × quantité vendue − frais.
- **Performance sur une période :** gain en € = valeur de fin − valeur de début − apports nets de la période. Le pourcentage suit la **méthode de Dietz modifiée** : un versement n'est jamais compté comme un gain.
- **1J** compare la dernière clôture à celle de la séance précédente ; **YTD** part de la dernière clôture de l'année précédente.
- La valeur de début d'une période se lit sur la **dernière clôture connue** à cette date. Au-delà des 100 dernières séances, l'historique est hebdomadaire : au plus une semaine d'écart, et la courbe avance par paliers d'une semaine.
- Tout le calcul vit dans un module unique de l'API, couvert par des tests de référence.

## Identité visuelle

### Logo

Une tortue vue de profil, en contour bleu nuit épais. Sa carapace ivoire est traversée par une courbe dorée ascendante (une courbe de capitalisation). Style flat, pas de vert. Le fichier source actuel est un PNG de 261 px : il faut le vectoriser en SVG pour l'icône d'application (1024 × 1024).

### Palette

L'idée : du **bleu nuit** pour la confiance et le sérieux, de l'**or** pour le capital qui s'accumule (la tortue n'est pas verte), et un fond **ivoire** chaleureux plutôt qu'un blanc clinique.

**Mode clair**

| Rôle                                | Couleur             |
| ----------------------------------- | ------------------- |
| Primaire (texte principal, boutons) | `#0F2A44` bleu nuit |
| Accent (logo, graphiques, icônes)   | `#C8963E` or        |
| Texte doré                          | `#8A5E1A`           |
| Fond                                | `#F7F4EE` ivoire    |
| Bordures                            | `#E2DCCF`           |
| Texte secondaire                    | `#5B6472` ardoise   |
| Hausse                              | `#1F7A52`           |
| Baisse                              | `#B83A33`           |

**Mode sombre**

| Rôle              | Couleur        |
| ----------------- | -------------- |
| Fond              | `#0B1622` nuit |
| Surface (cartes)  | `#13233A`      |
| Bordures          | `#1E3150`      |
| Accent et boutons | `#D9A94E` or   |
| Texte principal   | `#E8E4DA`      |
| Texte secondaire  | `#9AA6B8`      |
| Hausse            | `#3FB27F`      |
| Baisse            | `#E5675F`      |

**Règles :**

- L'or `#C8963E` sur fond clair a un contraste de 2,4:1 : **jamais pour du texte**. Utiliser `#8A5E1A` (5,2:1) pour un texte doré.
- Tout le texte respecte au minimum le niveau WCAG AA (4,5:1).
- Le vert et le rouge servent **uniquement** aux hausses et baisses, jamais à la marque.
- Une variation est toujours accompagnée d'un signe **+ ou −**, pour les daltoniens.

### Typographie (proposition à valider)

- **Inter** pour toute l'interface, via `@expo-google-fonts/inter`. Graisses 400, 500 et 600.
- **Chiffres tabulaires** (`fontVariant: ['tabular-nums']`) pour tous les montants et pourcentages, afin que les colonnes restent alignées.
- Échelle de tailles : 12, 14, 16 (corps de texte), 20, 24, 32 (montant principal).
- Formatage en français : `1 234,56 €`, `+2,6 %`.
- Prise en charge des tailles de police du système ; zones tactiles d'au moins 44 × 44 points.

### Ton de l'interface

Professionnel, calme et rassurant. Phrases courtes, vouvoiement ou tutoiement à trancher, aucun jargon inutile. L'application ne donne jamais de conseil en investissement et n'incite jamais à trader.

## Conventions de développement

- Le code, les identifiants et les commentaires sont en anglais ; les textes de l'interface sont en français.
- Les commits suivent Conventional Commits, rédigés en anglais, avec la clé Jira : `feat(portfolio): compute average cost [CAP-43]`.
- Branches : `feat/CAP-123-description` ou `fix/CAP-456-description`. Merge sur `main` uniquement par pull request, avec la CI au vert.
- Toute décision d'architecture est consignée dans `docs/adr/`.

## Suivi du projet

- Jira, projet **CAP** : https://axelberret-1789127639795.atlassian.net/jira/software/projects/CAP
- Les jalons et les epics correspondants :

| Jalon           | Epics                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| M0 Fondations   | CAP-1 (monorepo et CI), CAP-2 (infrastructure)                                                         |
| M1 Données      | CAP-3 (données de marché)                                                                              |
| M2 Portefeuille | CAP-4 (authentification), CAP-5 (actifs et ISIN), CAP-6 (enveloppes et ordres), CAP-11 (design system) |
| M3 Performance  | CAP-7 (moteur de performance), CAP-8 (tableaux de bord), CAP-9 (plans DCA)                             |
| M4 Exports      | CAP-10 (PDF et CSV)                                                                                    |
| M5 Publication  | CAP-12 (web et stores)                                                                                 |
| Après le MVP    | CAP-13 (idées)                                                                                         |

- Pour commencer : CAP-14 (initialiser le monorepo).
