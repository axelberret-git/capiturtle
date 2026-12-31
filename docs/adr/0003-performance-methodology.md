# ADR 0003 — Méthodologie de calcul : PRU et performance (Dietz modifiée)

- **Statut :** accepté
- **Date :** 2026-11-30
- **Ticket :** CAP-17
- **Voir aussi :** l'[ADR 0010](0010-display-formatting.md) affiche les pourcentages avec une décimale, et non deux. Les calculs ne changent pas.

## Contexte

L'application affiche, au niveau **actif**, **enveloppe** et **patrimoine**, la valeur, le montant investi et la +/- value en € et en %, sur les périodes **1J, 5J, 1M, 3M, YTD, 1A, 5A, Tout**.

Le public pratique le **DCA** : il verse régulièrement de l'argent. Une performance naïve, (valeur de fin − valeur de début) ÷ valeur de début, compterait chaque versement comme un gain. C'est précisément l'erreur qui fausse les tableaux de bord des investisseurs réguliers.

Les calculs doivent aussi être **reproductibles** et **compréhensibles** : le rapport PDF expose la méthodologie, et l'application ne doit jamais flatter la performance.

## Options envisagées

### Prix de revient

1. **PRU (prix moyen pondéré), frais inclus** : la convention des courtiers français et de l'administration fiscale pour le PEA et le CTO. L'utilisateur peut comparer avec son relevé.
2. **FIFO** (premier entré, premier sorti) : utilisé dans d'autres pays, mais il ne correspond pas à ce que l'utilisateur voit chez son courtier français.

### Performance sur une période

1. **Rendement simple** : faux dès qu'il y a un versement pendant la période. Écarté.
2. **TWR** (_time-weighted return_) : neutralise totalement les flux, mais exige une valorisation exacte à chaque flux. Il mesure la performance des actifs, pas celle de l'investisseur.
3. **Dietz modifiée** : approximation du rendement pondéré par les capitaux. Chaque flux est pondéré par le temps qu'il est resté investi. Elle ne demande que la valeur de début, la valeur de fin et la liste datée des flux.
4. **TRI / XIRR** : précis, mais il se calcule par itérations et donne un taux annualisé, peu lisible sur des périodes courtes (1J, 5J).

## Décision

**PRU frais inclus** pour le prix de revient, et **Dietz modifiée** pour le pourcentage de performance d'une période.

### Définitions

| Indicateur               | Calcul                                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PRU**                  | (coût des parts détenues + quantité achetée × prix + frais d'achat) ÷ nouvelle quantité, recalculé à chaque achat. Une vente ne modifie pas le PRU. |
| **Montant investi**      | Achats (frais inclus) − coût d'acquisition des parts vendues. Il vaut toujours quantité détenue × PRU.                                              |
| **Valeur**               | Quantité détenue × dernier cours connu.                                                                                                             |
| **+/- value latente**    | Valeur − quantité × PRU. En % : rapportée au montant investi.                                                                                       |
| **+/- value réalisée**   | (prix de vente − PRU) × quantité vendue − frais de vente.                                                                                           |
| **Gain sur une période** | V₁ − V₀ − F, où F est la somme des flux nets de la période.                                                                                         |
| **Performance (%)**      | Dietz modifiée : (V₁ − V₀ − F) ÷ (V₀ + Σ wᵢ × Fᵢ), avec wᵢ = (T − tᵢ) ÷ T.                                                                          |

- V₀ et V₁ sont les valeurs de début et de fin de période, T la durée de la période et tᵢ le moment du flux Fᵢ depuis le début de la période. La pondération est calculée **en jours**.
- **Flux :** l'application ne suit pas le solde espèces des enveloppes. Chaque achat est donc un flux entrant (montant payé, frais inclus) et chaque vente un flux sortant (produit net de frais). Les frais d'achat réduisent ainsi la performance, ce qui est voulu.

### Règles

- **Bornes des périodes :** 1J compare la dernière clôture à celle de la séance précédente. YTD part de la dernière clôture de l'année précédente. « Tout » part de V₀ = 0, au premier ordre. Au-delà des 100 dernières séances, l'historique est hebdomadaire : la valeur de début se lit sur la dernière clôture connue à la date de début, avec au plus une semaine d'écart.
- **Ordre des opérations :** les ordres sont rejoués dans l'ordre de leur date et heure d'exécution. Un ordre antérieur saisi plus tard déclenche un recalcul complet de l'actif concerné.
- **Position soldée :** quand la quantité revient à zéro, le PRU est réinitialisé. Un nouvel achat repart d'un nouveau PRU.
- **Agrégation :** les montants (valeur, investi, gains) s'additionnent de l'actif à l'enveloppe puis au patrimoine. Les pourcentages ne s'additionnent jamais : ils sont recalculés à chaque niveau, à partir des flux et des valeurs agrégés.
- **Précision :** tous les calculs se font en décimal exact. L'arrondi n'intervient qu'à l'affichage (2 décimales pour les montants et les pourcentages).
- **Dénominateur nul :** si V₀ + Σ wᵢ × Fᵢ vaut zéro, le pourcentage est indéfini et affiché « — », jamais 0 % ni l'infini.
- **Un seul module :** tout le calcul vit dans un module unique de l'API, couvert par des tests de référence qui reprennent au minimum les exemples ci-dessous.

### Exemples de référence

**PRU, montant investi et +/- values**

| Étape                               | Quantité | Coût des parts détenues    | PRU     |
| ----------------------------------- | -------- | -------------------------- | ------- |
| Achat 10 parts à 14 €, 1 € de frais | 10       | 140 + 1 = 141 €            | 14,10 € |
| Achat 5 parts à 16 €, 1 € de frais  | 15       | 141 + 80 + 1 = 222 €       | 14,80 € |
| Vente 6 parts à 18 €, 1 € de frais  | 9        | 222 − 6 × 14,80 = 133,20 € | 14,80 € |

- +/- value réalisée sur la vente : (18 − 14,80) × 6 − 1 = **18,20 €**.
- Montant investi après la vente : **133,20 €**, soit 9 × 14,80.
- Au cours de 17 €, la valeur est de 153 € et la +/- value latente de 153 − 133,20 = **+19,80 €**, soit **+14,86 %**.

**Performance d'un mois avec un versement**

- Valeur au début du mois : V₀ = 1 000 €. Valeur à la fin : V₁ = 1 400 €.
- Achat de 300 € le 10ᵉ jour d'une période de 30 jours, donc w = (30 − 10) ÷ 30 = 2/3.
- Gain = 1 400 − 1 000 − 300 = **+100 €**.
- Performance = 100 ÷ (1 000 + 300 × 2/3) = 100 ÷ 1 200 = **+8,33 %**.
- Le rendement simple aurait affiché +40 %, en comptant le versement comme un gain.

## Conséquences

- **Plus simple :** les chiffres sont comparables aux relevés des courtiers français (PRU), et un versement n'est jamais présenté comme un gain.
- **Plus difficile :** la Dietz modifiée reste une approximation. Elle s'écarte du TWR quand de gros flux coïncident avec de fortes variations de cours. L'écart est acceptable pour un suivi patrimonial, et la méthode est documentée dans le rapport PDF.
- **Dépendance :** la valorisation sur une période demande les cours de clôture à chaque borne, ce qui justifie l'historique des clôtures stocké dans PostgreSQL, quotidien sur les 100 dernières séances et hebdomadaire au-delà ([ADR 0002](0002-market-data-cache-budget.md)).
- **À réexaminer** avec le suivi des dividendes et du solde espèces : les versements sur l'enveloppe deviendront alors les flux, à la place des achats et des ventes.
