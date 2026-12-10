# API REST

Base : `http://IP_DU_SERVEUR:8081/api` (Nginx relaie `/api` vers le backend, port interne 3000).
Corps et réponses en JSON (sauf l’export CSV). Les erreurs ont la forme `{ "error": "message" }`.

| Code | Signification |
|---|---|
| 200 / 201 | Succès / création |
| 400 | Données invalides (le message précise le champ) |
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
- `DELETE /plcs/:id` → `409` si des variables lui sont associées.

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
| `interval_ms` | entier | fréquence de lecture, ≥ 200, défaut 1000 |
| `enabled` | booléen | variable lue ou non, défaut `true` |
| `keep_history` | booléen | `true` : mesures conservées sans limite ; `false` : supprimées après 7 jours, défaut `false` |

- `GET /variables` → liste, avec `plc_name`.
- `POST /variables` → `201`.
  ```json
  { "plc_id": 1, "name": "Température four", "register_address": 100, "unit": "°C", "interval_ms": 1000 }
  ```
- `PUT /variables/:id` → modifie la variable ; pris en compte par l’acquisition en moins de 5 s.
- `DELETE /variables/:id` → `409` si la variable a des mesures (la désactiver à la place).

---

## Modbus (lecture à la demande) — `/modbus`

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
(dates en UTC, format ISO 8601).

### `GET /measurements/latest`
Dernière mesure de chaque variable ayant au moins une mesure. Utilisée par le tableau de bord.

### `GET /measurements/history?variableId=6&limit=30`
Les `limit` dernières mesures d’une variable (1 à 1000, défaut 100), dans l’ordre chronologique.

### `GET /measurements?variableId=6&from=…&to=…`
Mesures entre `from` et `to` (dates ISO), pour une variable ou toutes si `variableId` est absent.
Limité aux 1000 premières ; chaque ligne contient aussi `variable_name` et `unit`.

### `GET /measurements/export?variableId=6&from=…&to=…`
Mêmes filtres, renvoie un fichier `mesures_AAAA-MM-JJ.csv` (100 000 lignes max, sinon `413`) :

```
date_utc;variable_id;variable;valeur;unite
2026-11-28T18:51:17.684Z;3;Pression;123;bar
```

UTF-8 avec BOM et séparateur `;` pour une ouverture directe dans Excel.
