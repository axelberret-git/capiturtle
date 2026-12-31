# ADR 0010 — Formatage de l'affichage : nombres, pourcentages et dates en français

- **Statut :** proposé
- **Date :** 2026-12-31
- **Ticket :** CAP-57

## Contexte

L'application affiche des montants, des variations, des pourcentages, des quantités et des dates, sur iOS, Android et le web. Plusieurs contraintes pèsent sur leur formatage :

- **Décimal exact :** l'API envoie les montants en chaînes décimales (`"4964.9"`), calculées dans le type `numeric` de PostgreSQL. Un passage par un flottant fausse les grands montants (au-delà de 16 chiffres significatifs) et certains arrondis (`2.675` vaut 2,67499… en flottant).
- **Pourcentages :** l'[ADR 0003](0003-performance-methodology.md) prévoit 2 décimales à l'affichage pour les montants et les pourcentages. Le ticket CAP-57, la maquette et l'[ADR 0008](0008-quote-refresh-worker.md) en affichent une seule (`+8,5 %`).
- **Unité :** le `changePct` de l'API est un pourcentage, pas un ratio : `"0.8147"` signifie 0,8147 % ([ADR 0009](0009-quote-reading.md)). Il est arrondi à 4 décimales dans Valkey.
- **Moteur JavaScript :** sous Hermes, `Intl.NumberFormat` ne prend pas en charge `signDisplay` sur iOS, et la documentation de Hermes ne liste pas `formatToParts` pour `Intl.DateTimeFormat`. Le résultat doit pourtant être identique sur les trois plateformes.
- **Lisibilité :** une variation porte toujours un signe en plus de sa couleur, pour les daltoniens ; le vrai signe moins (U+2212) est plus lisible que le trait d'union.

## Options envisagées

1. **`Intl.NumberFormat` et `toFixed` sur des `number`** : rien à écrire, mais un passage par le flottant, et un résultat qui diffère selon le moteur (signe, espaces).
2. **Un arrondi écrit à la main sur des chaînes** : aucune dépendance, mais plus de code à maintenir pour les retenues (`999.995` → `1 000,00`) et les cas limites.
3. **`big.js` dans un seul module de formatage** : une petite bibliothèque reconnue (environ 6 Ko, sans dépendance, compatible Hermes), dont le mode `roundHalfUp` arrondit la demie en s'éloignant de zéro. Elle servira aussi au formulaire d'ordre (prix unitaire = montant ÷ quantité).

## Décision

L'option 3. Le formatage vit dans `apps/mobile/format/` ; `big.js` n'est importé que par `format/number.ts` (règle ESLint).

**Nombres**

- **Entrée :** une chaîne décimale simple (`"-24"`, `"4964.9"`), jamais un `number` : `big.js` est en mode strict et refuse un `number`. Une entrée invalide affiche « — », jamais `NaN`.
- **Arrondi :** à l'affichage seulement, au plus proche, la demie s'éloignant de zéro (`0.005` → `0,01`, `-0.005` → `−0,01`).
- **Signe :** décidé **après** l'arrondi. Une valeur qui s'arrondit à zéro s'affiche sans signe (`-0.001` € → `0,00 €`), car `big.js` garde le signe d'un zéro arrondi (`"-0.00"`).
- **Séparateurs :** espace fine insécable (U+202F) entre les milliers, virgule décimale, espace insécable (U+00A0) avant `€` et `%`.

| Donnée        | Décimales                    | Exemple                           |
| ------------- | ---------------------------- | --------------------------------- |
| Montant       | 2                            | `4 964,90 €`, `−24,00 €`          |
| Variation (€) | 2, toujours signée sauf zéro | `+387,90 €`, `−24,00 €`, `0,00 €` |
| Pourcentage   | **1**, signé sauf zéro       | `+8,5 %`, `−6,4 %`, `0,0 %`       |
| Quantité      | exacte, sans zéro final      | `120`, `12,5`                     |

- **Variation « € et % » :** chaque partie prend son signe selon sa propre valeur arrondie ; la couleur suit le montant en €. Exemple : `+0,50 € (0,0 %)`, en vert.

**Dates**

- **Clôture :** un jour, pas un instant. `"2026-12-23"` → « Clôture du 23/12 », sans conversion de fuseau.
- **Date d'un ordre :** un instant ISO avec son décalage (`Z` ou `+01:00`), affiché à l'heure de Paris : `07/12/2026 à 09:12`. Le texte vient de `Intl.DateTimeFormat.format()` avec `timeZone: "Europe/Paris"`, des champs numériques à 2 chiffres et `hourCycle: "h23"`, dont on extrait les nombres. Un instant sans décalage est ambigu : refusé.

**Ce qui ne change pas :** les calculs restent en décimal exact, sans arrondi intermédiaire ; l'API garde `changePct` à 4 décimales ; les exports CSV gardent leur propre précision. Cet ADR ne concerne que l'affichage dans l'application.

## Conséquences

- **Plus simple :** un seul endroit pour le formatage, testé sur tous les cas du brief CAP-57 (grands montants, arrondis, presque zéro, heure d'été et d'hiver, minuit). Les écrans n'ont jamais à manipuler de nombre.
- **Remplace en partie l'ADR 0003 :** les pourcentages s'affichent avec **une** décimale, pas deux. Le reste de l'ADR 0003 est inchangé.
- **Risque :** la conversion en heure de Paris dépend de la prise en charge des fuseaux par Hermes. Elle est vérifiée sur appareil ; en cas d'absence, la date d'un ordre affiche « — » au lieu de faire planter l'app. Une table des changements d'heure européens écrite dans le code serait alors le repli.
- **Dépendance :** `big.js` 7, sans dépendance transitive. À réexaminer si le moteur de calcul de l'API (CAP-7) choisit une autre bibliothèque décimale : l'app pourra s'aligner.
