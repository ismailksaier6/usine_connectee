# API REST

Base : `http://IP_DU_SERVEUR:8082/api` (Nginx relaie `/api` vers le backend, port interne 3000).
Corps et réponses en JSON (sauf l’import et l’export CSV). Les erreurs ont la forme `{ "error": "message" }`.

| Code | Signification |
|---|---|
| 200 / 201 | Succès / création |
| 400 | Données invalides (le message précise le champ) |
| 401 | Connexion requise (pas connecté ou session expirée), ou identifiants incorrects |
| 403 | Action non autorisée pour le rôle de l’utilisateur |
| 404 | Ressource introuvable |
| 409 | Suppression refusée : des données y sont liées |
| 413 | Export trop volumineux |
| 500 / 503 | Erreur serveur / base indisponible |

---

## Santé

### `GET /health`
```json
{ "status": "ok", "database": "connected" }
```
`503` avec `"database": "unavailable"` si MariaDB ne répond pas.

---

## Connexion — `/auth`

Toutes les routes demandent d’être connecté, sauf `GET /health`, `POST /auth/login` et `POST /auth/logout`.
La session est un cookie `session_v2` (`HttpOnly`, 12 heures), envoyé automatiquement par le navigateur.

| Rôle | Droits |
|---|---|
| `operator` | Tout consulter, ajouter, modifier, importer, acquitter les alarmes |
| `moderator` | Les mêmes, supprimer automates et variables, lectures `/modbus` à la demande |
| `admin` | Les mêmes, et gérer les comptes (`/users`) |

- `POST /auth/login` → `200` avec l’utilisateur et le cookie ; `401` si l’identifiant ou le mot de passe est incorrect.
  ```json
  { "username": "admin", "password": "…" }
  ```
- `POST /auth/logout` → termine la session.
- `GET /auth/me` → `{ "id": 1, "username": "admin", "role": "admin" }`.

Avec `curl`, garder le cookie dans un fichier :

```bash
curl -c cookies.txt -H "Content-Type: application/json" -d '{"username":"admin","password":"…"}' http://localhost:8082/api/auth/login
curl -b cookies.txt http://localhost:8082/api/variables
```

Le premier administrateur se crée avec `backend/scripts/create-user.js` (voir le README), les autres comptes avec `/users`.

---

## Automates — `/plcs`

| Champ | Type | Règle |
|---|---|---|
| `name` | texte | 1 à 100 caractères |
| `ip_address` | texte | adresse IPv4 ou IPv6 |
| `port` | entier | 1 à 65535, défaut 502 |
| `unit_id` | entier | 0 à 255, défaut 1 |

- `GET /plcs` → liste des automates.
- `POST /plcs` → `201` avec l’automate créé.
  ```json
  { "name": "Automate_Labo", "ip_address": "192.168.1.100", "port": 502, "unit_id": 1 }
  ```
- `PUT /plcs/:id` → modifie l’automate (mêmes champs).
- `DELETE /plcs/:id` (modérateur ou administrateur) → `409` si des variables lui sont associées.

---

## Variables — `/variables`

| Champ | Type | Règle |
|---|---|---|
| `plc_id` | entier | automate existant |
| `name` | texte | 1 à 100 caractères |
| `register_address` | entier | 0 à 65535 |
| `register_type` | texte | `holding` (défaut) ou `input` |
| `data_type` | texte | `int16`, `uint16` (défaut), `int32`, `uint32`, `float32` |
| `word_order` | texte | `ABCD` (défaut), `CDAB`, `BADC`, `DCBA` — types 32 bits |
| `unit` | texte | 24 caractères max |
| `formula` | texte ou `null` | équation de conversion, `x` = valeur brute, 100 caractères max, ex. `x / 100` ; défaut `null` (valeur brute) |
| `min_value` / `max_value` | nombre ou `null` | seuils d’alarme, comparés à la valeur après équation ; `min_value` < `max_value` ; défaut `null` (pas de seuil) |
| `interval_ms` | entier | fréquence de lecture, ≥ 200, défaut 1000 |
| `enabled` | booléen | variable lue ou non, défaut `true` |
| `keep_history` | booléen | `true` : mesures conservées sans limite ; `false` : supprimées après 7 jours, défaut `false` |

### `GET /variables/status`
État de connexion des variables en cours d’acquisition, d’après leur dernière lecture Modbus :

```json
[
  { "variable_id": 4, "state": "connected", "last_read_at": "2026-12-15T08:38:42.872Z", "error": null },
  { "variable_id": 5, "state": "disconnected", "last_read_at": null, "error": "connect ECONNREFUSED 192.168.1.20:502" }
]
```

`state` : `connected` (dernière lecture réussie), `disconnected` (dernière lecture en échec, avec
`error`) ou `pending` (pas encore de lecture depuis le démarrage ou la dernière modification).
Une variable absente n’est pas lue (variable ou automate désactivé). État gardé en mémoire :
il repart de `pending` au redémarrage du backend.

- `GET /variables` → liste, avec `plc_name`.
- `POST /variables` → `201`.
  ```json
  { "plc_id": 1, "name": "Température four", "register_address": 100, "unit": "°C", "interval_ms": 1000 }
  ```
- `PUT /variables/:id` → modifie la variable ; pris en compte par l’acquisition en moins de 5 s.
- `DELETE /variables/:id` (modérateur ou administrateur) → `409` si la variable a des mesures ou des alarmes, avec leur nombre
  (`measurements`, `alarms`). `DELETE /variables/:id?withHistory=true` supprime aussi cet historique, définitivement.

### `POST /variables/import?plcId=1`
Ajoute les variables d’un fichier CSV (`Content-Type: text/csv`, 1 Mo et 1000 variables max). Colonnes : voir le README.

- `201` → `skipped` : lignes ignorées, car leur adresse existe déjà sur l’automate.
  ```json
  { "imported": 12, "skipped": [{ "line": 4, "name": "MesTemp", "register_address": 401 }] }
  ```
- `400` si une ligne est invalide : rien n’est importé.
  ```json
  { "error": "Fichier refusé, aucune variable importée", "errors": ["Ligne 3 : adresse « abc » invalide (ex. %MW400 ou 400)"] }
  ```

---

## Modbus (lecture à la demande) — `/modbus` (modérateur ou administrateur)

Corps commun : `ip`, `port` (défaut 502), `unitId` (défaut 1).

- `POST /modbus/test` → teste la connexion.
  ```json
  { "ip": "192.168.1.100", "port": 502, "unitId": 1 }
  ```
- `POST /modbus/read-holding` → lit des holding registers bruts : `address`, `quantity`.
- `POST /modbus/read-value` → lit et décode une valeur : `address`, `dataType`, `wordOrder`, `registerType`.

Réponse : `{ "success": true, ... }` ou `{ "success": false, "message": "..." }`.

---

## Mesures — `/measurements`

Une mesure : `{ "variable_id": 6, "value": 25, "recorded_at": "2026-11-28T18:50:53.666Z" }`
(dates en UTC, format ISO 8601). `value` est la valeur après l’équation de la variable, `null` si elle est
incalculable (division par 0) ; la base garde la valeur brute.

### `GET /measurements/latest`
Dernière mesure de chaque variable ayant au moins une mesure. Utilisée par le tableau de bord.

### `GET /measurements/history?variableId=6&limit=30`
Les `limit` dernières mesures d’une variable (1 à 1000, défaut 100), dans l’ordre chronologique.

### `GET /measurements?variableId=6&from=…&to=…&order=desc`
Mesures entre `from` et `to` (dates ISO), pour une variable ou toutes si `variableId` est absent.
Limité à 1000 lignes ; chaque ligne contient aussi `variable_name` et `unit`.
`order` : `asc` (défaut, les plus anciennes d’abord) ou `desc` (les plus récentes d’abord, utilisé par la page Historique).

### `GET /measurements/summary?variableId=6&from=…&to=…&points=300`
Résumé de la période calculé par la base, sans renvoyer chaque mesure : la période est découpée
en `points` tranches égales (10 à 1000, défaut 300, 1 s minimum par tranche).

```json
{
  "bucket_ms": 12000,
  "variables": [
    {
      "variable_id": 6, "variable_name": "Température four", "unit": "°C",
      "count": 120, "min": 178.2, "avg": 184.3, "max": 190.3, "stddev": 3.1, "range": 12.1,
      "points": [{ "t": "2026-12-11T09:49:47.000Z", "min": 179.1, "avg": 180.2, "max": 181.3, "count": 2 }]
    }
  ]
}
```

`t` est le milieu de la tranche ; une tranche sans mesure est absente. `stddev` est l’écart-type
des mesures de la période, `range` l’amplitude (maximum − minimum). L’équation de conversion
s’applique aux valeurs brutes agrégées : exact pour une équation affine (`x / 100`).

### `GET /measurements/export?variableId=6&from=…&to=…`
Mêmes filtres, renvoie un fichier `mesures_AAAA-MM-JJ.csv` (100 000 lignes max, sinon `413`) :

```
date_utc;variable_id;variable;valeur;unite
2026-11-28T18:51:17.684Z;3;Pression;123;bar
```

UTF-8 avec BOM et séparateur `;` pour une ouverture directe dans Excel.

---

## Alarmes — `/alarms`

Une alarme est créée par l’acquisition quand la valeur convertie d’une variable passe strictement sous `min_value`
ou au-dessus de `max_value`. Elle se termine après 10 s de suite dans la plage. Une variable a au plus une alarme en cours.

### `GET /alarms?state=open&variableId=6&from=…&to=…`
Journal des alarmes, 500 lignes max : en cours d’abord, puis à acquitter, puis les plus récentes.

- `state` : `all` (défaut) ou `open` (en cours **ou** pas encore acquittées).
- `variableId`, `from`, `to` : facultatifs ; les dates (ISO) filtrent sur le début de l’alarme.

```json
[
  {
    "id": 12, "variable_id": 6, "variable_name": "Température four", "unit": "°C",
    "min_value": 20, "max_value": 80,
    "kind": "max", "limit_value": 80, "worst_value": 85.2,
    "started_at": "2026-12-15T08:14:45.599Z", "ended_at": null,
    "acknowledged_at": null, "acknowledged_by_name": null
  }
]
```

`kind` : seuil dépassé (`min` ou `max`). `limit_value` : ce seuil au début de l’alarme ; `min_value` / `max_value` :
seuils actuels de la variable. `worst_value` : valeur la plus éloignée du seuil. `ended_at` à `null` : alarme en cours.

### `GET /alarms/summary`
```json
{ "active": 1, "unacknowledged": 3 }
```

### `POST /alarms/:id/acknowledge`
Acquitte l’alarme au nom de l’utilisateur connecté (tous les rôles).
`404` si elle n’existe pas ou a déjà été acquittée.

---

## Utilisateurs — `/users` (administrateur)

Un compte : `{ "id": 2, "username": "j.dupont", "role": "moderator", "created_at": "2026-12-15T08:00:00.000Z" }`.
Rôles : `admin`, `moderator`, `operator`.

### `GET /users`
Liste des comptes (sans les mots de passe).

### `POST /users`
`{ "username": "j.dupont", "password": "au moins 8 caractères", "role": "operator" }`.
Identifiant de 3 à 50 caractères (lettres sans accent, chiffres, `.` `_` `-`). `409` si l’identifiant existe déjà.

### `PUT /users/:id`
`{ "role": "moderator" }` et / ou `{ "password": "…" }`. Un nouveau mot de passe ferme les autres sessions
du compte. Refusé (`400`) pour changer son propre rôle ; `409` si cela retirerait le dernier administrateur.

### `DELETE /users/:id`
Supprime le compte et ses sessions. Refusé pour son propre compte (`400`) et pour le dernier administrateur (`409`).
