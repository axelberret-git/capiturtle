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
6. **Répartition :** par actif, par type d'actif ou par enveloppe, sur le patrimoine entier ou sur une sélection d'enveloppes (ex. PEA + CTO). Répartition géographique sur une carte du monde (CAP-72), calculée à partir des poids par pays des indices, stockés en base sans appel au fournisseur de cours (CAP-70).
7. **Plans DCA :** montant, fréquence, jour, rappel push, ordre pré-rempli, suivi du plan. En plus, un **rappel mensuel** sur Patrimoine (« Un achat ou une vente à ajouter en décembre ? »), masquable jusqu'au mois suivant, au ton neutre (CAP-73).
8. **Exports :** rapport PDF professionnel (synthèse, graphiques, répartition, une sous-partie par enveloppe, positions, ordres, méthodologie) et CSV simple.
9. **Watchlist**, écran **Réglages** (thème clair, sombre ou système ; CAP-79), indicateur de fraîcheur des cours (« Clôture du 28/11 »).
10. **Entrées « Bientôt disponible »** (Simulateur, Objectifs) : un écran d'explication, sans donnée ni calcul, masqué dans les builds des stores (CAP-74).

**Après le MVP :** gamification professionnelle du DCA (objectifs, séries de versements, jalons ; jamais d'incitation au trading), crypto, immobilier, PER, PEE, import des relevés de courtiers, dividendes, multi-devises, alertes de prix, simulateur de performance (CAP-75), répartition par secteur.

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
- **Stockage sur l'appareil :** MMKV reste la cible. Tant que l'app se teste dans Expo Go (MMKV demande un build de développement), les préférences passent par l'interface `PreferenceStorage` avec AsyncStorage derrière ; MMKV la remplacera avec CAP-47, sans autre changement.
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

L'idée : du **bleu nuit** pour la confiance et le sérieux, de l'**or** pour le capital qui s'accumule (la tortue n'est pas verte), et un fond **ivoire** chaleureux plutôt qu'un blanc clinique. Le mode sombre est **graphite** (gris neutres), pas bleu nuit.

Référence visuelle : la planche du design system (CAP-57). En cas d'écart, la maquette fait foi. Le code des jetons vit dans `apps/mobile/theme/` : aucune couleur écrite en dur ailleurs.

| Jeton             | Clair                 | Sombre             | Usage                                                  |
| ----------------- | --------------------- | ------------------ | ------------------------------------------------------ |
| `background`      | `#F7F4EE` ivoire      | `#0F1114`          | Fond des écrans                                        |
| `surface`         | `#FFFFFF`             | `#181B20`          | Cartes, listes, champs                                 |
| `surfaceSelected` | `#FBF6EC`             | `#21252B`          | Élément sélectionné ou survolé                         |
| `border`          | `#E2DCCF`             | `#2B2F36`          | Bordures, séparateurs                                  |
| `textPrimary`     | `#0F2A44` bleu nuit   | `#ECEDEF`          | Texte principal, montants                              |
| `textSecondary`   | `#5B6472` ardoise     | `#A0A6B0`          | Libellés, dates, aide                                  |
| `primary`         | `#0F2A44`             | `#E9EAEC`          | Bouton principal, période active                       |
| `onPrimary`       | `#F7F4EE`             | `#14171B`          | Texte sur `primary`                                    |
| `accent`          | `#C8963E` or          | `#D4A54A`          | Graphiques, icônes ; **jamais pour du texte en clair** |
| `accentText`      | `#8A5E1A`             | `#DDB566`          | Texte doré, liens                                      |
| `positive`        | `#1F7A52`             | `#4CB782`          | Hausses uniquement                                     |
| `negative`        | `#B83A33`             | `#EB7A72`          | Baisses uniquement                                     |
| `warning`         | `#8A5A00`             | `#E6B25C`          | Texte et icône d'alerte, erreur de champ               |
| `warningSurface`  | `#FBF1DF`             | `#2A2519`          | Fond d'alerte                                          |
| `scrim`           | `rgba(15,42,68,0.45)` | `rgba(0,0,0,0.65)` | Voile derrière une feuille ou une fenêtre              |
| `focus`           | `#8A5E1A`             | `#D4A54A`          | Contour de focus clavier (2 px, décalé de 2 px)        |

Palettes de données (anneau de répartition, carte géographique en 6 niveaux) : dans `apps/mobile/theme/`, en clair et en sombre.

**Règles :**

- L'or `#C8963E` sur fond clair a un contraste de 2,4:1 : **jamais pour du texte**. Utiliser `accentText` `#8A5E1A` (5,2:1).
- Tout le texte respecte au minimum le niveau WCAG AA (4,5:1). Limite connue : la bordure des champs (1,4:1 en clair, 1,3:1 en sombre) sera corrigée par CAP-59, via un jeton séparé `fieldBorder`.
- Le vert et le rouge servent **uniquement** aux hausses et baisses, jamais à la marque. Une erreur de saisie s'affiche donc en `warning`, pas en rouge.
- Une variation est toujours accompagnée d'un signe **+ ou −** (vrai signe moins U+2212), pour les daltoniens. Une variation nulle s'affiche sans signe, en `textSecondary`.
- La période active du sélecteur est en `primary`, **jamais en or**.

### Typographie

**Inter** pour toute l'interface, via `@expo-google-fonts/inter`, une famille chargée par graisse (`Inter_400Regular`, `Inter_500Medium`, `Inter_600SemiBold`), jamais combinée avec `fontWeight`. **Chiffres tabulaires** (`fontVariant: ['tabular-nums']`) partout.

| Rôle      | Taille / graisse | Usage                                        |
| --------- | ---------------- | -------------------------------------------- |
| `display` | 32 / 600         | Valeur totale                                |
| `title`   | 24 / 600         | Titre d'écran, valeur d'une enveloppe        |
| `heading` | 20 / 600         | Titre de section, état vide                  |
| `section` | 16 / 500         | Titre de carte                               |
| `body`    | 16 / 400         | Texte courant                                |
| `label`   | 14 / 500         | Boutons, libellés                            |
| `caption` | 12 / 400         | Dates, mentions ; `textSecondary` par défaut |

Formatage en français, sans `Intl.NumberFormat` ni flottant : `1 234,56 €` (espace fine insécable pour les milliers, espace insécable avant € et %), `+387,90 €`, `−24,00 €`, `+8,5 %` (une décimale), `12,5` parts, « Clôture du 23/12 », `07/12/2026 à 09:12` (heure de Paris).

### Dimensions et accessibilité

- Espacements : 4, 8, 12, 16, 20, 24, 32. Rayons : 6 (segments, étiquettes), 8 (boutons, champs), 12 (cartes, menus), 16 (feuilles, fenêtres).
- Une seule ombre, sur les menus et listes ouvertes.
- Zones tactiles d'au moins 44 × 44 points ; `minHeight` plutôt que `height` ; l'agrandissement du texte du système n'est jamais désactivé.
- Icônes au trait de 1,75, taille 24 (20 dans les boutons et menus), jamais d'émoji.
- Thème : `system` par défaut, `light` ou `dark` au choix, mémorisé sur l'appareil, appliqué sans redémarrage.

### Navigation

- Mobile : 4 onglets, Patrimoine, Enveloppes, Versements, Plus (Watchlist, Ordres, Exports, Réglages, entrées « Bientôt »).
- Web : menu latéral dès 1 200 px, réduit aux icônes de 640 à 1 199 px, en bas de l'écran sous 640 px. Grille du tableau de bord : 1, 2 (dès 760 px) puis 3 colonnes (dès 1 700 px). Voir CAP-71.
- Pas de bouton global « Nouvel ordre » : la saisie part du contexte. **Aucun logo dans l'interface** (favicon et icône d'application seulement), ni dans les états vides.

### Ton de l'interface

Professionnel, calme et rassurant. Phrases courtes, **vouvoiement**, aucun jargon inutile. L'application ne donne jamais de conseil en investissement et n'incite jamais à trader.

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
