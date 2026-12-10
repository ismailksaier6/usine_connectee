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
| `simulator` | `simulator/Dockerfile` | Automate Modbus TCP de test | 5020 |

Seul le frontend est exposé au réseau : la base de données n’est pas accessible depuis l’extérieur.

## Backend en couches

| Couche | Fichiers | Rôle |
|---|---|---|
| Routes | `routes/*Routes.js` | Points d’accès de l’API |
| Controllers | `controllers/*Controller.js` | Validation des requêtes, réponses HTTP |
| Services | `services/` | Logique métier |
| Config | `config/database.js` | Pool de connexions MariaDB |
| Utils | `utils/validators.js` | Règles de validation |

Services :

- `modbusService` : connexion Modbus TCP, lecture des registres holding / input, décodage
  (`int16`, `uint16`, `int32`, `uint32`, `float32`, ordre des mots).
- `monitoringService` : acquisition périodique (`startMonitoring` / `stopMonitoring`).
- `measurementService` : enregistrement et lecture des mesures.
- `csvService` : génération des exports CSV.
- `retentionService` : supprime toutes les heures les mesures de plus de 7 jours, sauf pour les variables `keep_history`.

## Acquisition périodique

1. Au démarrage, `startMonitoring()` lit en base les variables actives dont l’automate est actif.
2. Chaque variable reçoit son propre timer à sa fréquence `interval_ms`.
3. À chaque tick : lecture Modbus → décodage → `INSERT` dans `measurements` avec l’horodatage.
4. Toutes les 5 s, la configuration est relue : un timer est créé, recréé ou arrêté si une variable
   a été ajoutée, modifiée ou désactivée. Aucun redémarrage n’est nécessaire.
5. Si une lecture est encore en cours, le tick suivant est ignoré (pas d’empilement).
   Une erreur (automate injoignable, registre invalide) est journalisée une seule fois, puis au retour à la normale.

## Base de données

```
plcs (1) ──< variables (1) ──< measurements
```

| Table | Contenu |
|---|---|
| `plcs` | Nom, IP, port, Unit ID, actif |
| `variables` | Automate, registre, type de registre, type de donnée, ordre des mots, unité, fréquence, active |
| `measurements` | Variable, valeur (`DOUBLE`), horodatage `DATETIME(3)` ; index `(variable_id, recorded_at)` |

Les clés étrangères sont en `ON DELETE RESTRICT` : un automate avec des variables, ou une variable
avec des mesures, ne peut pas être supprimé, pour protéger l’historique.

## Frontend

| Page | Script | Rôle |
|---|---|---|
| `index.html` | `dashboard.js` | Tableau de bord (démonstration ou mesures réelles), Chart.js |
| `configuration.html` | `configuration.js`, `variables.js` | Automates et variables |
| `history.html` | `history.js` | Historique par période, export CSV |

`api.js` centralise les appels `fetch` vers `/api`.

## Choix techniques

- **Lecture seule** côté automates : l’application ne peut pas modifier un process.
- **Modbus TCP** : protocole ouvert, pris en charge par la plupart des automates industriels.
- **Fréquence par variable** (≥ 200 ms) plutôt qu’une fréquence globale.
- **Timers Node.js** (`setInterval`) plutôt que `node-cron`, dont la granularité minimale est la seconde.
