# Alarmes sur seuils min / max — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** seuils min/max par variable, alarmes détectées par le backend, journal en base, affichage direct et acquittement.

**Architecture:** la boucle de lecture (`monitoringService`) passe chaque valeur convertie à un `alarmService` qui tient l'état des alarmes en mémoire (repris de la base au démarrage) et écrit la table `alarms`. Une API `/api/alarms` sert le tableau de bord, le compteur du menu et une page Alarmes.

**Tech Stack:** Node 22 / Express 4 / mariadb 3, MariaDB 11.4, HTML + JS sans framework, tests `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-variable-alarms-design.md`

## Global Constraints

- Seuils comparés à la valeur **après équation** (`applyFormula` de `backend/utils/formula.js`).
- Une seule alarme ouverte (`ended_at IS NULL`) par variable à la fois.
- Fin d'alarme après **10 000 ms** de suite dans la plage (`ALARM_CLEAR_DELAY_MS = 10000`).
- Admin et opérateur peuvent acquitter ; toutes les routes `/api/alarms` exigent une session.
- Textes d'interface en français ; messages d'erreur API en français, format `{ error }`.
- Commits sans aucune mention de Claude ; pas de PR avant demande explicite.

## Review Focus

- Valeur exactement égale au seuil → **pas** d'alarme (dépassement strict `<` / `>`).
- Backend redémarré pendant une alarme → elle continue, pas de deuxième alarme ouverte.
- Seuil modifié ou supprimé pendant une alarme → évaluée avec les seuils actuels ; seuil supprimé = valeur « dans la plage » → fin après 10 s.
- Valeur `null` (division par 0 dans l'équation) → ignorée, l'état ne change pas.
- Variable supprimée avec des alarmes mais plus de mesures (purgées après 7 jours) → la confirmation est quand même demandée.

---

### Task 1: Seuils sur les variables

**Files:**
- Modify: `backend/config/migrate.js`, `database/schema.sql` — `min_value DOUBLE NULL`, `max_value DOUBLE NULL` sur `variables` (après `formula`).
- Modify: `backend/utils/validators.js`, `backend/utils/validators.test.js`
- Modify: `backend/controllers/variableController.js` (INSERT, UPDATE, import)
- Modify: `backend/services/variableImportService.js` + test — colonnes `min`, `max` (virgule décimale acceptée)
- Modify: `frontend/configuration.html`, `frontend/js/variables.js` — champs « Min » / « Max », remplis en modification, conservés par Activer/Désactiver, affichés dans la liste (« 20 → 80 »)
- Modify: `frontend/modele-variables.csv` — colonnes `min;max`

**Interfaces:**
- Produces: `validateVariable(body).value.min_value / .max_value` : `number | null`.

- [ ] **Step 1: tests** dans `validators.test.js` :
  `validateVariable(base).value.min_value === null`, `{min_value: 20, max_value: 80}` accepté, `{min_value: "20"}` refusé (message `Seuil min invalide`), `{min_value: 80, max_value: 20}` refusé (`Le seuil min doit être inférieur au max`), `{min_value: 80, max_value: 80}` refusé.
  Dans `variableImportService.test.js` : `min;max` = `20;80,5` → `20` et `80.5` ; `min` = `abc` → `Ligne N : min « abc » invalide`.
- [ ] **Step 2:** `cd backend && node --test` → les nouveaux tests échouent.
- [ ] **Step 3:** implémenter (validation : `null`/absent = pas de seuil ; nombre fini sinon ; formulaire : champ vide → `null`).
- [ ] **Step 4:** `node --test` → tout passe.
- [ ] **Step 5:** commit `feat(alarms): min and max limits on variables`.

### Task 2: Détection, journal et API

**Files:**
- Modify: `backend/config/migrate.js`, `database/schema.sql` — table :
  ```sql
  CREATE TABLE IF NOT EXISTS alarms (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    variable_id INT UNSIGNED NOT NULL,
    kind ENUM('min','max') NOT NULL,
    limit_value DOUBLE NOT NULL,
    started_at DATETIME(3) NOT NULL,
    ended_at DATETIME(3) NULL,
    worst_value DOUBLE NOT NULL,
    acknowledged_at DATETIME(3) NULL,
    acknowledged_by INT UNSIGNED NULL,
    CONSTRAINT fk_alarm_variable FOREIGN KEY (variable_id) REFERENCES variables(id) ON DELETE CASCADE,
    CONSTRAINT fk_alarm_ack_user FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_alarm_open (ended_at, acknowledged_at),
    INDEX idx_alarm_variable_time (variable_id, started_at)
  ) ENGINE=InnoDB
  ```
- Create: `backend/services/alarmService.js`, `backend/services/alarmService.test.js`
- Create: `backend/controllers/alarmController.js`, `backend/routes/alarmRoutes.js`; Modify: `backend/server.js` (`app.use('/api/alarms', alarmRoutes)` après `requireAuth`)
- Modify: `backend/services/monitoringService.js` — `loadActiveVariables` ajoute `v.formula, v.min_value, v.max_value` ; après `saveMeasurement`, `await alarmService.processReading(variable, applyFormula(variable.formula, result.value))` dans son propre try/catch (une erreur d'alarme ne bloque pas la mesure).
- Modify: `backend/server.js` — `await alarmService.loadOpenAlarms()` avant `startMonitoring()`.
- Modify: `backend/controllers/variableController.js` `deleteVariable` — le 409 compte aussi les alarmes : `{ error, measurements, alarms }` ; message « Cette variable possède N mesures et M alarmes enregistrées ».
- Modify: `frontend/js/variables.js` — la 2e confirmation cite mesures **et** alarmes.

**Interfaces:**
- Produces (pur, sans base) : `nextAlarmStep(current, value, limits, now)` où
  `current = null | { id, kind, limit_value, worst_value, insideSince: number|null }`,
  `limits = { min: number|null, max: number|null }`, `now` en ms.
  Retourne `{ current, actions }`, `actions` ⊂ `[{type:"end"}, {type:"start", kind, limit_value, value}, {type:"worst", value}]`, dans l'ordre d'exécution.
- Produces (base) : `loadOpenAlarms(): Promise<void>`, `processReading(variable, value): Promise<void>`,
  `listAlarms({ state, variableId, from, to }): Promise<Row[]>` (lignes avec `variable_name`, `unit`, `acknowledged_by_name` ; ouvertes en premier puis `started_at DESC`, 500 max),
  `getSummary(): Promise<{ active, unacknowledged }>`, `acknowledge(id, userId): Promise<boolean>` (false si introuvable ou déjà acquittée).
- API : `GET /api/alarms?state=open|all&variableId=&from=&to=` ; `GET /api/alarms/summary` ; `POST /api/alarms/:id/acknowledge` → 200 `{ message }`, 404 `{ error: "Alarme introuvable ou déjà acquittée" }`.

- [ ] **Step 1: tests** `alarmService.test.js` sur `nextAlarmStep` (limites `{min: 20, max: 80}`) :
  - `null`, 50 → aucune action ; `null`, 80 → aucune action (strict) ;
  - `null`, 85 → `start max` limite 80 valeur 85 ;
  - max actif pire 85, 90 → `worst 90` ; 82 → aucune action, pire reste 90 ;
  - max actif, 70 à t=0 → aucune action, `insideSince = 0` ; 70 à t=9 999 → rien ; 70 à t=10 000 → `end` ;
  - max actif dedans depuis t=0, 85 à t=5 000 → `insideSince = null`, pas de fin ;
  - max actif, 10 → `end` puis `start min` limite 20 ;
  - `{min: null, max: null}` avec max actif, 50 à t=0 puis t=10 000 → `end` ;
  - valeur `null` → `{ current inchangé, actions: [] }`.
- [ ] **Step 2:** `node --test services/alarmService.test.js` → échec.
- [ ] **Step 3:** implémenter `nextAlarmStep` (fonction pure), puis `processReading` qui applique les actions en base (`INSERT`, `UPDATE worst_value = ?` seulement si changée, `UPDATE ended_at = NOW(3)`) et garde `current` dans une `Map` par variable ; `loadOpenAlarms` remplit la Map depuis `alarms WHERE ended_at IS NULL` (`insideSince = null`).
- [ ] **Step 4:** `node --test` → tout passe ; `docker compose up -d --build backend` → `Backend listening`, pas d'erreur de migration.
- [ ] **Step 5:** commit `feat(alarms): detect limit breaches and log them`.

### Task 3: Tableau de bord et onglet du menu

**Files:**
- Modify: `frontend/index.html` — 4e `stat-card` « Alarmes actives » (`id="alarm-count"`).
- Modify: `frontend/js/dashboard.js` — à chaque rafraîchissement réel, `GET /api/alarms?state=open` ; pour une variable avec alarme active : texte `Au-dessus du max : 85,2 °C (max 80 °C)` / `Sous le min : …`, état de carte `alarm` ; alarme finie non acquittée : texte d'état suivi de ` · alarme à acquitter`. `statusState` renvoie `alarm` pour les textes qui commencent par `Au-dessus` / `Sous le`.
- Modify: `frontend/css/style.css` — `[data-state="alarm"]` en `--fault`, bordure gauche visible.
- Modify: `frontend/index.html`, `configuration.html`, `history.html` — lien `<a href="alarms.html">Alarmes <span class="alarm-badge" hidden></span></a>`.
- Modify: `frontend/js/layout.js` — si connecté, `GET /api/alarms/summary` au chargement puis toutes les 10 s ; badge = `unacknowledged`, caché à 0.

- [ ] **Step 1:** implémenter.
- [ ] **Step 2:** vérifier dans le navigateur (simulateur, registre 100 = 25) : max 20 → carte rouge + compteur 1 + badge 1 ; max 30 → après ~10 s carte normale avec « alarme à acquitter ».
- [ ] **Step 3:** commit `feat(alarms): show alarms on the dashboard and in the menu`.

### Task 4: Page Alarmes avec acquittement

**Files:**
- Create: `frontend/alarms.html` (même en-tête et structure que `history.html`), `frontend/js/alarms.js`
- Modify: `frontend/css/style.css` si besoin (réutiliser `.panel`, `.data-table`, `.history-form`).

- [ ] **Step 1:** page : filtres variable / du / au + bouton Filtrer ; tableau Variable, Type (« Max » / « Min »), Seuil, Début, Fin (« En cours »), Pire valeur (avec unité), Acquittée (« par X le … » ou bouton « Acquitter ») ; lignes actives en `--fault`, non acquittées en gras ; rafraîchissement auto toutes les 10 s quand aucun filtre de date.
- [ ] **Step 2:** « Acquitter » → `POST /api/alarms/:id/acknowledge`, puis recharge la liste et le badge du menu (exposer `window.refreshAlarmBadge` depuis `layout.js`).
- [ ] **Step 3:** vérifier en opérateur : acquitter une alarme terminée → elle passe en « par operator le … », badge -1 ; acquitter une alarme active → reste « En cours » mais acquittée.
- [ ] **Step 4:** commit `feat(alarms): alarm log page with acknowledgement`.

### Task 5: Vérification complète

- [ ] `cd backend && node --test` → 0 échec.
- [ ] Sur le simulateur : redémarrer le backend pendant une alarme → une seule alarme ouverte (`SELECT COUNT(*) FROM alarms WHERE ended_at IS NULL AND variable_id = ?` = 1).
- [ ] Supprimer une variable de test avec alarmes → la confirmation cite les alarmes ; plus aucune ligne dans `alarms`.
- [ ] Nettoyer les variables de test.
