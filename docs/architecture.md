# Architecture

## Vue d’ensemble

```
Navigateur ──HTTP:8081──▶ Nginx (frontend) ──/api──▶ Express (backend) ──SQL──▶ MariaDB
                                                          │
                                                          └──Modbus TCP:502──▶ Automates / simulateur
```

Quatre services Docker Compose sur un même réseau Docker :

| Service | Image | Rôle | Port publié |
|---|---|---|---|
| `frontend` | `nginx:stable-alpine` | Sert les pages, relaie `/api` vers `backend:3000` | 8081 |
| `backend` | `backend/Dockerfile` (Node 22) | API REST + acquisition périodique | — |
| `database` | `mariadb:11.4` | Configuration et mesures (volume `mariadb_data`) | — |
| `simulator` | `simulator/Dockerfile` | Automate Modbus TCP de test, valeurs variables | 5020 |

Seul le frontend est exposé au réseau : la base de données n’est pas accessible depuis l’extérieur.

## Backend en couches

| Couche | Fichiers | Rôle |
|---|---|---|
| Routes | `routes/*Routes.js` | Points d’accès de l’API |
| Middleware | `middleware/auth.js` | Session et rôle exigés avant les routes protégées |
| Controllers | `controllers/*Controller.js` | Validation des requêtes, réponses HTTP |
| Services | `services/` | Logique métier |
| Config | `config/database.js`, `config/migrate.js` | Pool de connexions MariaDB, mise à jour des tables au démarrage |
| Utils | `utils/validators.js`, `utils/formula.js` | Règles de validation, équations de conversion |

Services :

- `modbusService` : connexion Modbus TCP, lecture des registres holding / input, décodage
  (`int16`, `uint16`, `int32`, `uint32`, `float32`, ordre des mots).
- `monitoringService` : acquisition périodique (`startMonitoring` / `stopMonitoring`) et état de connexion de chaque variable.
- `measurementService` : enregistrement et lecture des mesures.
- `alarmService` : déclenchement, fin, journal et acquittement des alarmes.
- `authService` : mots de passe (scrypt) et sessions.
- `userService` : création, rôle, mot de passe et suppression des comptes.
- `variableImportService` : lecture et vérification du CSV d’import.
- `csvService` : génération des exports CSV.
- `retentionService` : supprime toutes les heures les mesures de plus de 7 jours, sauf pour les variables `keep_history`.

## Acquisition périodique

1. Au démarrage, la base est mise à jour (`migrate`) et les alarmes encore en cours sont reprises, puis
   `startMonitoring()` lit en base les variables actives dont l’automate est actif.
2. Chaque variable reçoit son propre timer à sa fréquence `interval_ms`.
3. À chaque tick : lecture Modbus → décodage → `INSERT` de la valeur **brute** dans `measurements` avec l’horodatage,
   puis comparaison de la valeur **convertie** aux seuils de la variable.
4. Toutes les 5 s, la configuration est relue : un timer est créé, recréé ou arrêté si une variable
   a été ajoutée, modifiée ou désactivée. Aucun redémarrage n’est nécessaire.
5. Si une lecture est encore en cours, le tick suivant est ignoré (pas d’empilement).
   Une erreur (automate injoignable, registre invalide) est journalisée une seule fois, puis au retour à la normale.

## Alarmes

À chaque lecture, `alarmService` compare la valeur convertie aux seuils `min_value` / `max_value` :

- dépassement strict → une ligne dans `alarms` ; la pire valeur est mise à jour tant que l’alarme dure ;
- 10 s de suite dans la plage → `ended_at` est rempli. Ce délai évite une alarme par oscillation autour du seuil ;
- une variable a au plus une alarme en cours, gardée en mémoire et relue en base au démarrage ;
- l’acquittement (qui, quand) est indépendant de la fin de l’alarme.

La décision (`nextAlarmStep`) est une fonction pure, testée sans base de données.

## Connexion

`POST /api/auth/login` crée une ligne dans `sessions` et un cookie `HttpOnly`, `SameSite=Strict`, valable 12 h.
`requireAuth` protège toutes les autres routes sauf `/api/health` ; `requireRole("admin", "moderator")` protège les suppressions et `/api/modbus`, `requireRole("admin")` la gestion des comptes (`/api/users`).
Dans le navigateur, `layout.js` renvoie vers `login.html` à la première réponse `401`.

## Base de données

```
plcs (1) ──< variables (1) ──< measurements
                          └──< alarms
users (1) ──< sessions
```

| Table | Contenu |
|---|---|
| `plcs` | Nom, IP, port, Unit ID, actif |
| `variables` | Automate, registre, type de registre, type de donnée, ordre des mots, unité, équation, seuils min / max, fréquence, active, historique conservé |
| `measurements` | Variable, valeur brute (`DOUBLE`), horodatage `DATETIME(3)` ; index `(variable_id, recorded_at)` |
| `alarms` | Variable, seuil dépassé, pire valeur, début, fin, acquittement (qui, quand) |
| `users` | Identifiant, mot de passe haché, rôle (`admin` / `moderator` / `operator`) |
| `sessions` | Jeton, utilisateur, expiration |

`plcs` et `variables` gardent aussi l’utilisateur qui a créé et modifié la ligne en dernier.

La base refuse (`ON DELETE RESTRICT`) de supprimer un automate qui a des variables, ou une variable qui a des mesures.
Pour une variable, l’API demande une confirmation (`withHistory=true`), puis supprime ses mesures et ses alarmes avec elle.

`database/schema.sql` ne s’exécute qu’à la création de la base ; `config/migrate.js` applique les mêmes changements
aux bases existantes, à chaque démarrage du backend. Toute modification des tables doit être faite dans les **deux** fichiers.

## Frontend

| Page | Script | Rôle |
|---|---|---|
| `login.html` | `login.js` | Connexion |
| `index.html` | `dashboard.js`, `plc-drawing.js` | Tableau de bord en direct : schéma de l’automate, alarmes à acquitter, courbes Chart.js |
| `configuration.html` | `configuration.js`, `variables.js` | Automates et variables |
| `history.html` | `history.js` | Courbe, statistiques et mesures d’une période, export CSV |
| `alarms.html` | `alarms.js` | Journal des alarmes, acquittement |
| `users.html` | `users.js` | Gestion des comptes (administrateur) |

`api.js` centralise les appels `fetch` vers `/api`. `layout.js`, chargé par toutes les pages, gère le thème et les couleurs adaptées,
l’utilisateur connecté et le nombre d’alarmes du menu.

## Choix techniques

- **Lecture seule** côté automates : l’application ne peut pas modifier un process.
- **Modbus TCP** : protocole ouvert, pris en charge par la plupart des automates industriels.
- **Fréquence par variable** (≥ 200 ms) plutôt qu’une fréquence globale.
- **Timers Node.js** (`setInterval`) plutôt que `node-cron`, dont la granularité minimale est la seconde.
