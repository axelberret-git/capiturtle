# ADR 0002 — Cache des données de marché et budget Twelve Data

- **Statut :** accepté
- **Date :** 2026-11-30
- **Ticket :** CAP-17

## Contexte

Les cours et historiques viennent de **Twelve Data**, qui facture chaque requête en crédits. Le plan gratuit donne **8 crédits par minute et 800 par jour**, et un cours coûte en général 1 crédit par symbole. La correspondance ISIN → ticker passe par **OpenFIGI**, gratuit mais limité en débit.

Si chaque ouverture de l'application interrogeait le fournisseur, la consommation croîtrait avec le nombre d'utilisateurs et le budget serait épuisé en quelques minutes. Le produit doit pourtant rester **rapide** (affichage immédiat) et **honnête** sur la fraîcheur des cours.

## Options envisagées

1. **Appel au fournisseur à la demande**, depuis l'API, à chaque requête utilisateur. Toujours frais, mais une consommation proportionnelle au trafic, un dépassement de quota garanti et une latence subie par l'utilisateur. Écarté.
2. **Cache par utilisateur.** Évite les appels répétés d'un même utilisateur, mais un même actif détenu par N utilisateurs coûte N fois. Écarté.
3. **Cache serveur mutualisé, alimenté par un worker planifié**, avec un budget contrôlé. La consommation dépend du nombre d'**actifs distincts**, pas du nombre d'utilisateurs. Retenu.

## Décision

### Seul le worker consomme des crédits

**L'API n'appelle jamais Twelve Data pour répondre à un utilisateur.** Elle lit uniquement Valkey (cours récents) et PostgreSQL (clôtures, historique). Toute requête au fournisseur passe par un job BullMQ exécuté par le worker, derrière l'interface `MarketDataProvider`, ce qui permet de changer de fournisseur sans toucher au reste du code.

### Deux niveaux de cache

| Niveau      | Technologie           | Rôle                                                                                                                                   |
| ----------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Appareil    | TanStack Query + MMKV | Affiche instantanément les dernières données connues, même hors ligne, puis les met à jour en arrière-plan (_stale-while-revalidate_). |
| Serveur     | Valkey                | Un cours est demandé une seule fois au fournisseur, puis servi à tous les utilisateurs qui suivent cet actif.                          |
| Persistance | PostgreSQL            | Un cours de clôture par actif et par jour, et l'historique quotidien complet. Source des calculs de performance.                       |

### Rafraîchissement

- **Périmètre :** seuls les actifs détenus ou suivis (watchlist) par au moins un utilisateur sont rafraîchis.
- **Heures de marché :** uniquement pendant l'ouverture de la place de cotation (Euronext 9h00–17h30, NYSE 15h30–22h00, heure de Paris), hors week-ends et jours fériés.
- **Intervalle :** 15 minutes par défaut (`MARKET_REFRESH_INTERVAL_MIN`).
- **Priorité :** les actifs consultés récemment passent en premier quand le budget est contraint.
- **Clôture :** un cours de clôture par actif et par jour est enregistré dans PostgreSQL.
- **Historique incrémental :** l'historique quotidien d'un actif est téléchargé une seule fois, puis complété d'une bougie par jour.
- **Ordres antérieurs :** un ordre plus ancien que l'historique stocké déclenche un téléchargement complémentaire jusqu'à sa date (1 requête), puis un recalcul de la valorisation.
- **ISIN :** la correspondance OpenFIGI est mise en cache 30 jours. Elle ne consomme aucun crédit Twelve Data.

### Budget de crédits

Le budget est contrôlé dans Valkey, avant chaque appel au fournisseur :

| Mécanisme           | Règle                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Limiteur par minute | _Token bucket_ de 8 jetons par minute (`TWELVE_DATA_MINUTE_CREDITS`). Un job sans jeton attend la minute suivante.    |
| Compteur journalier | Incrémenté à chaque crédit consommé, remis à zéro chaque jour (`TWELVE_DATA_DAILY_CREDITS`, 800).                     |
| Seuil de 80 %       | L'intervalle de rafraîchissement est **doublé**.                                                                      |
| Seuil de 95 %       | Les rafraîchissements **s'arrêtent**. La marge restante est réservée aux historiques complémentaires et aux clôtures. |

Quand les cours ne sont plus rafraîchis, l'application affiche les derniers cours connus **avec leur horodatage** (« Cours au 14:30 »). Elle n'affiche jamais un cours ancien comme s'il était frais.

### Estimation

```
crédits/jour ≈ actifs distincts × (minutes d'ouverture ÷ intervalle) + actifs distincts (clôtures)
```

Sur Euronext (510 minutes d'ouverture) avec un intervalle de 15 minutes, chaque actif coûte 35 crédits par jour : le plan gratuit couvre environ **22 actifs distincts**, quel que soit le nombre d'utilisateurs.

## Conséquences

- **Plus simple :** la consommation est prévisible et indépendante du trafic. L'API répond vite, sans dépendre de la disponibilité du fournisseur.
- **Plus difficile :** les cours ont jusqu'à 15 minutes de retard, ce qui convient à un investisseur long terme mais doit être affiché clairement. Le worker devient un composant critique, à surveiller.
- **Risque majeur, à vérifier dans CAP-3 :** le plan gratuit de Twelve Data réserve le temps réel aux marchés américains, et les places européennes (Euronext) demandent un plan payant. Or le public cible détient surtout des ETF cotés sur Euronext (PEA). Si l'accès gratuit à Euronext est confirmé insuffisant, il faudra un plan payant ou un autre fournisseur, ce que l'interface `MarketDataProvider` permet sans réécriture.
- **Risque juridique :** l'usage gratuit est réservé à un cadre personnel. Une ouverture au public nécessitera un plan avec droits d'affichage.
- **À préciser dans CAP-3 :** l'heure de remise à zéro du quota journalier côté Twelve Data, pour aligner le compteur Valkey dessus.
