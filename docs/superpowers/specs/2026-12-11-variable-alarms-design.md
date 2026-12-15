# Alarmes sur seuils min / max — design

Date : 2026-12-11 · Statut : validé

## Pourquoi

Une valeur hors de sa plage normale (température trop haute, humidité trop basse…) doit se voir
tout de suite sur le tableau de bord **et** laisser une trace, pour savoir après coup ce qui s'est
passé, quand, combien de temps, et qui l'a vu.

## Objectifs

- Chaque variable peut avoir un **min** et/ou un **max** (facultatifs), dans l'unité affichée,
  c'est-à-dire **après l'équation de conversion** (on saisit 80 °C, pas 8000).
- Dépassement → **alarme** : visible en direct et enregistrée dans un journal.
- Une alarme doit être **acquittée** par quelqu'un (admin ou opérateur) ; on garde qui et quand.

## Hors périmètre

- Pas d'alerte e-mail / SMS / son. Plus tard : quand les comptes auront une adresse e-mail,
  envoyer un e-mail pour les alarmes répétées (le journal `alarms` servira de base).
- Pas de seuils à plusieurs niveaux (alerte puis alarme).
- Pas de seuils sur les signaux tout-ou-rien (%MW108–113 en bits) : la lecture bit n'existe pas encore.

## À éviter absolument

- Une alarme qui clignote des dizaines de fois par minute quand la valeur oscille sur un seuil.
- Une alarme ratée parce que personne n'avait la page ouverte.

## Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **Contrôle dans la boucle de lecture du backend** (retenue) | Fonctionne sans écran ouvert ; une seule source de vérité ; le journal est fiable | Un peu plus de code côté serveur |
| Contrôle dans la page du tableau de bord | Simple | Aucune alarme si personne ne regarde ; une alarme par navigateur ouvert |
| Calcul après coup à partir de l'historique | Rien à changer dans la boucle | Pas de direct ; l'historique est purgé après 7 jours sauf « historique conservé » |

## Ce qui est décidé

### Données

- `variables` : `min_value DOUBLE NULL`, `max_value DOUBLE NULL` (migration + `schema.sql`).
  Validation : nombres ou vide ; si les deux sont remplis, `min < max`.
- Nouvelle table `alarms` :
  - `variable_id` (supprimée avec la variable, après la même confirmation que l'historique),
  - `kind` : `min` ou `max`, `limit_value` : le seuil au moment du déclenchement,
  - `started_at`, `ended_at` (NULL tant qu'elle est active), `worst_value` (pire valeur atteinte),
  - `acknowledged_at`, `acknowledged_by` (utilisateur, NULL si pas encore acquittée).

### Détection (backend, boucle de lecture)

- À chaque lecture, la valeur convertie est comparée aux seuils **actuels** de la variable.
- Sortie de plage → une alarme démarre (une seule à la fois par variable) ; `worst_value` est mise à jour tant qu'elle dure.
- **Anti-clignotement** : l'alarme ne se termine qu'après **10 secondes** de suite revenue dans la plage.
- Passage direct de « sous le min » à « au-dessus du max » : l'alarme min se termine, une alarme max démarre.
- Au redémarrage du backend, les alarmes encore ouvertes en base sont reprises (pas de doublon).
- Variable désactivée, automate injoignable ou valeur incalculable (division par 0) : pas de nouvelle
  mesure, donc l'alarme active reste active jusqu'à la prochaine lecture dans la plage.

### Acquittement

- Admin **et** opérateur peuvent acquitter. Une alarme acquittée l'est pour tout le monde.
- Une alarme reste **mise en avant tant qu'elle n'est pas acquittée**, même si la valeur est revenue normale.
- On peut acquitter une alarme encore active : elle reste rouge (la valeur est toujours hors plage) mais n'est plus « à acquitter ».

### Affichage

- **Tableau de bord** : carte rouge si alarme active (« Au-dessus du max : 85,2 °C (max 80 °C) ») ;
  si l'alarme est finie mais pas acquittée, la carte le signale aussi. Un compteur d'alarmes actives / à acquitter.
- **Menu** : un onglet « Alarmes » avec le nombre d'alarmes à acquitter, visible sur toutes les pages.
- **Page Alarmes** : les alarmes actives et non acquittées en haut, puis le journal ; filtres variable et dates ;
  bouton « Acquitter » sur chaque ligne.
- **Formulaire variable** : champs « Min » et « Max ». **Import CSV** : colonnes facultatives `min` et `max`.

### API

- `GET /api/alarms` : filtres `state` (`open` = active ou non acquittée), `variableId`, `from`, `to`.
- `POST /api/alarms/:id/acknowledge`.

## Laissé au choix du développeur

- Le détail de la mise en page (couleurs déjà disponibles : `--fault`, `--stale`, `--ok`).
- La fréquence de rafraîchissement du compteur du menu (quelques secondes).
- Le journal n'est pas purgé (une ligne par alarme, très peu de volume) : à revoir s'il grossit.

## Étapes (une branche, commits séparés)

1. Seuils sur les variables (base, validation, formulaire, CSV).
2. Table `alarms`, détection dans la boucle de lecture, API, tests.
3. Tableau de bord (cartes + compteur) et onglet du menu.
4. Page Alarmes avec acquittement.
