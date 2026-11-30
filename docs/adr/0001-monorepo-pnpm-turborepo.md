# ADR 0001 — Monorepo pnpm + Turborepo

- **Statut :** accepté
- **Date :** 2026-11-30
- **Ticket :** CAP-14

## Contexte

L'API et l'app partagent des types et des schémas de validation (Zod). Nous voulons une seule base de code, des commandes uniformes et des builds incrémentaux.

## Décision

- **pnpm workspaces** (`apps/*`, `packages/*`) avec l'installation isolée par défaut de pnpm. Expo la prend en charge depuis la SDK 54 ; Metro est configuré automatiquement pour les monorepos, sans `metro.config.js`. En cas de problème, repli possible sur `nodeLinker: hoisted` dans `pnpm-workspace.yaml`.
- **Turborepo** orchestre `dev`, `build`, `lint`, `typecheck` et `test`. Chaque tâche dépend du `build` des paquets internes (`^build`).
- **Node.js 26** (Active LTS), fixé dans `.nvmrc` et `engines`.
- **`packages/shared` est compilé** en ESM dans `dist/` (avec `.d.ts`) plutôt que consommé en source. L'API l'importe comme n'importe quel paquet Node, sans transpilation spécifique, et Metro le résout sans configuration. En `dev`, `tsc --watch` recompile le paquet et `tsx watch` redémarre l'API.
- **`packages/config`** porte les tsconfig de base (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), une configuration ESLint flat pour les paquets Node et la configuration Prettier commune. L'app utilise `eslint-config-expo`.
- **Routes Expo dans `apps/mobile/app/`**, conformément à la structure du README, et non dans `src/app/` (la valeur par défaut des nouveaux projets de la SDK 58). Le code hors routes vit à côté : `components/`, `features/`, `theme/`. Les tests de l'app sont dans `__tests__/`, car tout fichier placé dans `app/` devient une route.
- **Tests :** Vitest pour l'API et `shared`, Jest (`jest-expo`) et React Native Testing Library pour l'app.
- **ESLint 9** sur tout le monorepo : `eslint-config-expo` dépend d'`eslint-plugin-react`, qui ne prend pas encore en charge ESLint 10.
- **TypeScript 6.0**, la version attendue par la SDK Expo 58, sur tout le monorepo.
- La tâche `dev` d'Expo n'est **pas** déclarée `interactive` dans Turborepo : cela imposerait le TUI et ferait échouer `pnpm dev` hors terminal interactif.
- pnpm 12 bloque les scripts d'installation : seuls ceux listés dans `allowBuilds` (`pnpm-workspace.yaml`) s'exécutent.

## Conséquences

- Une modification de `shared` nécessite une compilation, assurée automatiquement par Turborepo et par le mode watch en `dev`.
- Passer à ESLint 10 sera possible quand `eslint-plugin-react` le prendra en charge.
