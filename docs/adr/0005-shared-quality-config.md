# ADR 0005 — Configuration qualité partagée

- **Statut :** accepté
- **Date :** 2026-11-30
- **Ticket :** CAP-15

## Contexte

Les quatre paquets doivent appliquer les mêmes règles de typage, de lint et de formatage, sans dupliquer la configuration. Le code de l'API manipule des montants financiers : nous privilégions les options qui détectent les erreurs à la compilation.

## Décision

### TypeScript

- `@capiturtle/config/tsconfig/base.json` ne contient **que des options de rigueur**, indépendantes de la plateforme : `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `isolatedModules`.
- `tsconfig/node.json` l'étend avec la cible et le système de modules Node (`NodeNext`). L'API et `shared` l'étendent.
- L'app étend **les deux** : `["expo/tsconfig.base", "@capiturtle/config/tsconfig/base.json"]`. Expo fournit JSX, la résolution `bundler` et les conditions `react-native`, notre base ajoute la rigueur.
- `noPropertyAccessFromIndexSignature` n'est pas activée : elle impose `process.env['PORT']` sans gain de sûreté réel, et les variables d'environnement seront validées par un schéma Zod.

### ESLint

- Deux presets : `@capiturtle/config/eslint/node` (typescript-eslint, globals Node) et `@capiturtle/config/eslint/react-native` (`eslint-config-expo`, qui inclut React, React Hooks et TypeScript).
- Des règles communes (`shared-rules.js`) s'appliquent aux deux : `eqeqeq`, `consistent-type-imports`, interdiction de `any` et de l'assertion non nulle `!`, `no-console` (hors `warn` et `error`).
- `eslint-config-prettier` termine chaque preset : ESLint ne vérifie pas la mise en forme, c'est le rôle de Prettier.
- Une config racine lint les fichiers d'outillage de la racine (`pnpm lint` inclut la tâche Turborepo `//#lint:root`).

### Prettier

- Une seule config (`@capiturtle/config/prettier`), appliquée à tout le dépôt, Markdown compris.

### Pre-commit

- **husky** installe le hook au `pnpm install` (script `prepare`) ; **lint-staged** lance ESLint (`--fix`) et Prettier sur les seuls fichiers indexés.
- ESLint tourne depuis la racine avec le flag `v10_config_lookup_from_file` : chaque fichier est linté avec la config de son paquet. Ce comportement devient celui par défaut en ESLint 10.
- Le typecheck n'est pas dans le hook (trop lent sur un monorepo) : il est vérifié en CI.

## Conséquences

- Ajouter un paquet revient à étendre un tsconfig et à réexporter un preset ESLint.
- Le hook requiert Node et pnpm dans le `PATH` du client git (terminal ou éditeur). En dernier recours, `git commit --no-verify` le contourne ; la CI reste le garde-fou.
