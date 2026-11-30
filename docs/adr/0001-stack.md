# ADR 0001 — Choix de la stack : Expo, Fastify, PostgreSQL, Valkey

- **Statut :** accepté
- **Date :** 2026-11-30
- **Ticket :** CAP-17

## Contexte

CapiTurtle doit tourner sur **iOS, Android et web** à partir d'une seule base de code, développée et maintenue par une seule personne. Le projet commence en usage personnel mais doit pouvoir s'ouvrir au public sans réécriture.

Contraintes qui pèsent sur le choix :

- **Exactitude financière :** les montants sont stockés et calculés en décimal exact, jamais en flottant.
- **Données multi-utilisateurs dès la v1 :** chaque donnée est rattachée à un utilisateur, et chaque requête est filtrée par propriétaire.
- **Budget de données de marché très serré** (plan gratuit, quelques dizaines de requêtes par jour) : un cache serveur mutualisé et des jobs planifiés sont indispensables (voir [ADR 0002](0002-market-data-cache-budget.md)).
- **Hébergement autonome :** une VM sur Proxmox, avec Docker Compose. Aucun service managé payant n'est requis.
- **Un seul langage** du client au serveur, pour partager les types et les schémas de validation.

## Options envisagées

### Application

1. **React Native + Expo** : une base de code pour iOS, Android et web ; TypeScript partagé avec l'API ; mises à jour à distance (EAS Update) ; builds cloud sans Mac obligatoire (EAS Build).
2. **Flutter** : très bonnes performances graphiques, mais en Dart. Aucun partage de code ni de types avec un backend TypeScript.
3. **Applications natives (Swift, Kotlin) + site web** : trois bases de code à maintenir seul. Écarté.
4. **PWA seule** : une seule base de code, mais les notifications push et le stockage hors ligne sont limités sur iOS, et il n'y a pas de présence dans les stores.

### API

1. **Fastify** : rapide, validation et sérialisation par schémas, génération OpenAPI, écosystème de plugins officiels (rate limit, CORS, cookies).
2. **Express** : très répandu, mais pas de validation par schéma native et un développement ralenti.
3. **NestJS** : structuré, mais lourd (décorateurs, injection de dépendances) pour une petite équipe et un périmètre modeste.

### Base de données

1. **PostgreSQL** : relationnel, transactions ACID, type `NUMERIC` exact pour les montants, contraintes d'intégrité (clés étrangères, unicité), fonctions de fenêtrage utiles aux calculs de séries temporelles.
2. **MongoDB** : schéma souple, mais les données (utilisateurs, enveloppes, ordres, cours) sont fortement relationnelles, et les montants exacts passent par `Decimal128`, moins outillé côté ORM.
3. **SQLite** : simple, mais un seul écrivain à la fois, alors que l'API et le worker écrivent en parallèle.

### Cache et files de jobs

1. **Valkey** : fork de Redis maintenu par la Linux Foundation, sous licence BSD, compatible avec le protocole Redis et donc avec BullMQ.
2. **Redis** : fonctionnellement équivalent, mais sa licence a changé à plusieurs reprises depuis 2024. Valkey offre la même compatibilité avec une licence permissive stable.
3. **Cache en mémoire du processus** : perdu à chaque redémarrage, non partagé entre l'API et le worker, et inutilisable pour une file de jobs.

## Décision

| Couche           | Choix                                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| Application      | **React Native + Expo** (Expo Router), TypeScript strict                  |
| API              | **Node.js LTS + Fastify**, schémas **Zod** partagés via `packages/shared` |
| Base de données  | **PostgreSQL**, avec **Drizzle ORM** et des migrations SQL versionnées    |
| Cache et jobs    | **Valkey** + **BullMQ**, le worker tourne dans un processus séparé        |
| Authentification | **Better Auth** (Argon2)                                                  |
| Rapports PDF     | **Gotenberg** (conteneur HTML → PDF)                                      |

Règles qui en découlent :

- Les montants sont stockés en `NUMERIC` dans PostgreSQL et manipulés avec une bibliothèque décimale côté TypeScript, jamais avec `number`. Le choix de la bibliothèque relève du moteur de performance (CAP-7).
- Les schémas Zod de `packages/shared` sont la source unique des contrats entre l'app et l'API.
- L'API est sans état : sessions en base, cache dans Valkey. Plusieurs instances peuvent tourner derrière Caddy.
- Valkey ne contient que des données reconstructibles (cache, compteurs, files) : il n'est pas sauvegardé.

## Conséquences

- **Plus simple :** un seul langage et des types partagés de bout en bout ; un seul déploiement Docker Compose ; aucun service managé à payer.
- **Plus difficile :** les modules natifs hors Expo Go demandent un _development build_. Les montées de version du SDK Expo se font en bloc (`expo install --fix`), ce qui explique les exclusions dans la configuration Dependabot.
- **Risque :** les performances des graphiques sur mobile. Victory Native (Skia) est retenu pour y répondre ; à réévaluer si les séries longues (5A, Tout) sont lentes.
- **À réexaminer** si l'application dépasse ce qu'une seule VM peut servir : les mêmes images peuvent alors être déployées sur Kubernetes ou un PaaS, avec un PostgreSQL managé.
