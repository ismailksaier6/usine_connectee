# SI de l’Usine Connectée

Application web **open source** de relevé et de supervision des données de process industriels.
Elle lit périodiquement des variables d’automates (API/PLC) en **Modbus TCP**, les enregistre dans **MariaDB**
et les affiche sur un **tableau de bord** accessible depuis un navigateur du réseau local.

Projet réalisé dans le cadre du hackathon « SI de l’Usine Connectée » (PAUC – FISE, 2026/2027).

---

## Sommaire

1. [Fonctionnalités](#fonctionnalités)
2. [Architecture](#architecture)
3. [Technologies](#technologies)
4. [Arborescence](#arborescence)
5. [Installation et lancement](#installation-et-lancement)
6. [Comptes et rôles](#comptes-et-rôles)
7. [Utilisation](#utilisation)
8. [Tester avec le simulateur Modbus](#tester-avec-le-simulateur-modbus)
9. [Accès depuis un autre poste du réseau](#accès-depuis-un-autre-poste-du-réseau)
10. [API REST](#api-rest)
11. [Tests](#tests)
12. [Dépannage](#dépannage)
13. [Sécurité et limites](#sécurité-et-limites)
14. [Organisation Git](#organisation-git)

---

## Fonctionnalités

| Module | Description |
|---|---|
| Comptes et rôles | Connexion obligatoire ; **opérateur** : consulter, ajouter, modifier, acquitter ; **administrateur** : en plus, supprimer automates et variables |
| Gestion des automates | Ajouter, modifier, supprimer un automate (IP, port, Unit ID) |
| Gestion des variables | Registre, type de registre (holding / input), type de donnée (int16, uint16, int32, uint32, float32), ordre des mots, unité, fréquence, activation, voyant de connexion vert / rouge par variable (mis à jour toutes les 5 s) |
| Saisie rapide | Écrire `%MW400`, `%MD400` ou `%MF400` comme adresse remplit le type de registre, le type de donnée et l’ordre des mots |
| Import CSV | Ajouter plusieurs variables d’un coup depuis un fichier CSV (modèle à télécharger dans **Configuration**) |
| Équation de conversion | Valeur affichée calculée à partir de la valeur brute, par exemple `x / 100` |
| Acquisition | Lecture Modbus TCP périodique de chaque variable active, à sa propre fréquence (≥ 200 ms) |
| Prise en compte à chaud | Ajout / modification / désactivation d’une variable appliqué en moins de 5 s, **sans redémarrer** le serveur |
| Historisation | Chaque mesure est enregistrée avec son horodatage (milliseconde) ; conservation 7 jours, ou illimitée si « Conserver tout l’historique » est coché sur la variable |
| Tableau de bord | Une carte et un graphique Chart.js par variable, valeur actuelle, état de la donnée, mode démonstration ou mesures réelles |
| Seuils et alarmes | Seuil min et / ou max par variable, dans l’unité affichée. En cas de dépassement : carte rouge sur le tableau de bord, pastille dans le menu et ligne dans le journal **Alarmes**, à acquitter. Seuils tracés en pointillés sur les graphiques |
| Historique | Courbe (moyenne et plage min – max), statistiques (min, moyenne, max, écart-type, amplitude) et tableau paginé des mesures avec leur écart à la moyenne, par variable et par période, avec raccourcis 1 h / 8 h / 24 h / 7 jours |
| Export CSV | Téléchargement des mesures d’une période, prêt pour Excel |
| Accessibilité | Mode sombre, couleurs adaptées au daltonisme et voyants reconnaissables à leur forme |
| Déploiement | Tout l’applicatif démarre avec une seule commande Docker Compose |

## Architecture

```
 Navigateur (poste du réseau local)
        │  http://IP_DU_SERVEUR:8081
        ▼
 ┌──────────────┐  /api/*  ┌──────────────────┐   SQL   ┌──────────────┐
 │  frontend    │ ───────▶ │  backend         │ ──────▶ │  database    │
 │  Nginx       │          │  Node.js/Express │         │  MariaDB     │
 │  HTML/CSS/JS │          │  + acquisition   │         │  (volume)    │
 └──────────────┘          └────────┬─────────┘         └──────────────┘
                                    │ Modbus TCP (port 502)
                                    ▼
                     Automates réels  ou  simulator (conteneur)
```

- Le navigateur ne parle qu’à **Nginx**, qui sert les pages et relaie `/api/*` vers le backend.
- Le **backend** est le seul à accéder à la base de données et aux automates.
- La communication avec les automates est en **lecture seule**.

Détails : [docs/architecture.md](docs/architecture.md).

## Technologies

| Partie | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript, Chart.js |
| Backend | Node.js, Express.js, dotenv |
| Communication industrielle | Modbus TCP – bibliothèque `modbus-serial` |
| Base de données | MariaDB 11.4 (connecteur `mariadb`) |
| Serveur web | Nginx |
| Conteneurisation | Docker, Docker Compose (WSL 2 sous Windows) |
| Versionnement | Git, GitHub (branches, pull requests) |

## Arborescence

```
usine_connectee/
├── frontend/              Pages web servies par Nginx
│   ├── login.html         Connexion
│   ├── index.html         Tableau de bord
│   ├── configuration.html Automates et variables
│   ├── history.html       Historique et export CSV
│   ├── alarms.html        Journal des alarmes et acquittement
│   ├── css/style.css
│   ├── js/                api.js, layout.js, login.js, dashboard.js, configuration.js, variables.js, history.js,
│   │                      alarms.js, chart.umd.min.js (Chart.js local)
│   └── nginx.conf         Fichiers statiques + proxy /api → backend
├── backend/               API REST + acquisition
│   ├── server.js          Point d’entrée, démarre l’acquisition
│   ├── config/            Connexion MariaDB, mise à jour des tables (migrate.js)
│   ├── routes/            Points d’accès de l’API
│   ├── controllers/       Traitement des requêtes
│   ├── middleware/        Contrôle de la connexion et des rôles
│   ├── scripts/           create-user.js : créer un compte
│   ├── services/          Modbus, acquisition, mesures, alarmes, CSV
│   ├── utils/             Validation des données reçues, équations
│   └── Dockerfile
├── installation/          Scripts d’installation et de démarrage pour Windows
├── simulator/             Automate Modbus TCP simulé (tests sans matériel)
├── database/schema.sql    Tables de la base (plcs, variables, measurements, alarms…)
├── docs/                  architecture.md, api.md
├── .github/workflows/     Tests automatiques (GitHub Actions)
├── docker-compose.yml
└── .env.example           Modèle des variables d’environnement
```

## Installation et lancement

### Installation automatique (nouveau PC Windows)

Deux fichiers du dossier `installation/` suffisent, à copier sur le nouveau PC (clé USB par exemple) :

1. **`1-installer-outils.bat`** installe WSL 2, Git et Docker Desktop. **Redémarrer** ensuite le PC.
2. **`2-demarrer-serveur.bat`** télécharge le projet dans `C:\Users\<nom>\usine_connectee`, crée `.env` avec des mots de passe
   aléatoires, démarre les conteneurs et demande le mot de passe du compte `admin`.

- Le dépôt est privé : se connecter à GitHub avec un compte autorisé quand la fenêtre s’ouvre.
- Au premier lancement de Docker Desktop, accepter ses conditions d’utilisation.
- Relancer le deuxième fichier après un redémarrage du PC, ou pour mettre à jour le projet : les données sont conservées.
- La base est vide sur un nouveau PC : automates, variables et comptes ne sont pas copiés depuis l’ancien.

Les étapes ci-dessous font la même chose à la main.

### Prérequis

- **Git**
- **Docker Desktop** (sous Windows : avec **WSL 2**)
- Node.js 22+ uniquement pour lancer les tests ou développer le backend hors Docker

### 1. Récupérer le projet

```bash
git clone https://github.com/ismailksaier6/usine_connectee.git
cd usine_connectee
```

### 2. Configurer l’environnement

Copier le modèle puis **changer les deux mots de passe** :

```bash
cp .env.example .env        # PowerShell : Copy-Item .env.example .env
```

| Variable | Rôle |
|---|---|
| `DB_ROOT_PASSWORD` | Mot de passe administrateur MariaDB |
| `DB_NAME` | Nom de la base (`usine_connectee`) |
| `DB_USER` / `DB_PASSWORD` | Compte utilisé par le backend |
| `PORT` | Port interne du backend (3000) |

Le fichier `.env` est ignoré par Git : les mots de passe ne sont jamais publiés.

### 3. Démarrer

```bash
docker compose up -d --build
```

Quatre conteneurs démarrent : `frontend`, `backend`, `database`, `simulator`.
Au premier lancement, MariaDB crée les tables à partir de `database/schema.sql`.

### 4. Créer le premier compte

Aucun compte n’existe au départ : sans cette étape, impossible de se connecter.

```bash
docker compose exec backend node scripts/create-user.js admin admin
```

Le premier `admin` est l’identifiant, le second le rôle (`admin`, `moderator` ou `operator`). Le mot de passe est demandé ensuite
(8 caractères minimum) ; il s’affiche pendant la saisie. Pour un opérateur :

```bash
docker compose exec backend node scripts/create-user.js operateur operator
```

Relancer la commande avec un identifiant existant change son mot de passe et son rôle.
Les comptes sont dans la base de **ce** PC : chaque installation crée les siens.

### 5. Vérifier

- Application : <http://localhost:8081>, puis se connecter
- Santé de l’API : <http://localhost:8081/api/health> → `{"status":"ok","database":"connected"}`

### Commandes utiles

```bash
docker compose ps                 # état des conteneurs
docker compose logs -f backend    # journal du backend (erreurs de lecture Modbus…)
docker compose down               # arrêter (les données sont conservées)
git pull                          # récupérer une nouvelle version, puis :
docker compose up -d --build      # la lancer ; la base est mise à jour au démarrage, sans perte de données
```

## Comptes et rôles

Chaque utilisateur se connecte avec son identifiant et son mot de passe. Trois rôles :

| | Opérateur | Modérateur | Administrateur |
|---|---|---|---|
| Tableau de bord, historique, alarmes, export CSV, acquittement | Oui | Oui | Oui |
| Ajouter et modifier des automates et des variables, import CSV | Oui | Oui | Oui |
| Supprimer des automates et des variables | Non | Oui | Oui |
| Créer des utilisateurs et choisir leur rôle (onglet **Utilisateurs**) | Non | Non | Oui |

Le premier administrateur se crée en ligne de commande (voir [Créer le premier compte](#4-créer-le-premier-compte)).
Il crée ensuite les autres comptes dans l’onglet **Utilisateurs** : identifiant, mot de passe et rôle,
puis change un rôle, donne un nouveau mot de passe (les sessions ouvertes du compte sont fermées)
ou supprime un compte. Un administrateur ne peut ni changer son propre rôle ni supprimer son compte,
et il reste toujours au moins un administrateur. Un changement de rôle s’applique immédiatement.

## Utilisation

1. **Configuration** → ajouter un automate : nom, adresse IP, port (502 par défaut), Unit ID.
2. **Configuration** → ajouter une ou plusieurs variables : automate, nom, adresse de registre,
   type de registre, type de donnée, unité, fréquence (ms). Une variable active est lue automatiquement.
   Pour en ajouter beaucoup, voir [Importer des variables](#importer-des-variables-csv).
3. **Tableau de bord** → choisir *Mesures réelles* dans « Source des données ».
   Le mode *Démonstration* affiche des valeurs simulées sans automate.
4. **Historique** → choisir une variable (ou toutes) et une période, puis **Afficher** ou **Exporter en CSV**.
5. **Alarmes** → voir les alarmes en cours et passées, les filtrer par variable ou par date, et les **Acquitter**.

### Adresse et équation de conversion

- **Adresse** : `%MW400` (entier 16 bits), `%MD400` (entier 32 bits), `%MF400` (réel 32 bits) ou simplement `400`.
  Avec un préfixe `%MW`, `%MD` ou `%MF`, le type de registre, le type de donnée et l’ordre des mots se remplissent seuls ;
  ils restent modifiables.
- **Équation** : `x` est la valeur brute lue sur l’automate. Autorisé : nombres, `x`, `+ - * /` et parenthèses.
  Exemple : l’automate envoie `1976` pour 19,76 °C → équation `x / 100`. Vide = valeur brute.

La base garde toujours la valeur brute et la conversion est faite à l’affichage : corriger une équation corrige
aussi l’affichage des anciennes mesures. Les alarmes déjà enregistrées ne sont pas recalculées.

### Importer des variables (CSV)

**Configuration** → *Importer un fichier CSV* : choisir l’automate, puis le fichier. Le plus simple est de partir du modèle
proposé sur la page. La première ligne contient les noms des colonnes, dans n’importe quel ordre ; le séparateur est `;` ou `,`.

| Colonne | Contenu |
|---|---|
| `nom` (obligatoire) | Nom de la variable |
| `adresse` (obligatoire) | `%MW400`, `%MD400`, `%MF400` ou `400` |
| `unite`, `equation` | Comme dans le formulaire |
| `min`, `max` | Seuils d’alarme |
| `frequence_ms` | 1000 par défaut, 200 minimum |
| `historique` | `oui` pour conserver tout l’historique, `non` par défaut |
| `activee` | `oui` par défaut |
| `type_registre`, `type_donnees`, `ordre_mots` | Pour remplacer ce qui est déduit de l’adresse |

- S’il y a une erreur, **rien** n’est importé et chaque ligne en erreur est indiquée.
- Une variable dont l’adresse existe déjà sur l’automate est ignorée, jamais modifiée.
- 1000 variables maximum par fichier.

### Seuils et alarmes

1. Dans **Configuration**, modifier une variable et remplir *Seuil min* et / ou *Seuil max*
   (vide = pas de seuil). La valeur comparée est celle affichée, **après** l’équation de conversion :
   avec `x / 100`, écrire `80` pour 80 °C, pas `8000`.
2. Une alarme commence dès que la valeur dépasse un seuil. Une valeur exactement égale au seuil n’est pas une alarme.
3. Elle se termine quand la valeur est restée **10 secondes** de suite dans la plage, ce qui évite une alarme
   à chaque oscillation autour du seuil.
4. **Acquitter** (administrateur ou opérateur) enregistre qui a vu l’alarme et quand. Cela ne l’arrête pas :
   une alarme acquittée reste « En cours » tant que la valeur est hors plage.

Les alarmes sont détectées par le serveur, même si aucune page n’est ouverte. Le mode *Démonstration* n’en crée pas.
Si l’automate ne répond plus ou si la variable est désactivée, une alarme en cours le reste jusqu’aux lectures suivantes.

Pour essayer avec le [simulateur](#tester-avec-le-simulateur-modbus) : une variable sur le registre 100 (valeur 25)
avec un seuil max de `20` déclenche une alarme ; passer le seuil à `30` la termine après une dizaine de secondes.

### Accessibilité

Les états ne reposent jamais sur la couleur seule : chaque voyant a une forme, en plus de son texte.

| Voyant | État |
|---|---|
| Rond plein | Données récentes, variable connectée |
| Triangle | Données anciennes, en attente, alarme terminée à acquitter |
| Carré | Défaut de lecture, variable déconnectée, alarme |
| Anneau | Aucune lecture réelle (démonstration, en attente de données, non lue) |

Deux interrupteurs dans l’en-tête, combinables et mémorisés dans le navigateur :

- **Mode sombre** ;
- **Couleurs adaptées** : bleu, jaune et orange à la place du vert, de l’orange et du rouge, que les personnes
  daltoniennes (rouge-vert) confondent. Les seuils des graphiques suivent aussi.

Pour le démontrer dans Chrome : outils de développement → *Rendering* → *Emulate vision deficiencies* → *Deuteranopia*,
puis activer **Couleurs adaptées**.

### Supprimer une variable

Seuls un modérateur ou l’administrateur peuvent supprimer une variable. Si elle a des mesures ou des alarmes, l’application demande
une confirmation, car elles sont supprimées **définitivement** avec elle. Pour les garder, la **désactiver**.

## Tester avec le simulateur Modbus

Le conteneur `simulator` est un automate Modbus TCP (port 502, Unit ID 1) avec des valeurs fixes :

| Type de registre | Adresse | Valeur |
|---|---|---|
| Holding | 100 / 101 / 102 | 25 / 50 / 75 |
| Input | 200 / 201 / 202 | 123 / 456 / 789 |

1. Le simulateur a une IP fixe sur le réseau Docker : **`172.30.0.10`** (définie dans `docker-compose.yml`).
2. Dans **Configuration**, créer un automate avec l’IP `172.30.0.10`, port `502`, Unit ID `1`.
3. Ajouter par exemple une variable *Température* (holding, registre 100, °C) et une variable *Pression* (input, registre 200, bar).
4. Le tableau de bord en mode *Mesures réelles* affiche 25 °C et 123 bar, mis à jour chaque seconde.

> L’IP ne change pas quand les conteneurs sont recréés. Si `docker compose up` affiche « Pool overlaps »,
> le sous-réseau `172.30.0.0/24` est déjà utilisé sur ce PC : le changer dans `docker-compose.yml`
> (avec l’IP du simulateur), puis mettre à jour l’IP de l’automate dans **Configuration**.

## Accès depuis un autre poste du réseau

Le PC qui exécute Docker joue le rôle de serveur. L’application est publiée sur son port **8081**.

1. **Trouver l’IP du serveur** (carte Wi-Fi ou Ethernet connectée au réseau local) :
   ```powershell
   ipconfig
   ```
   Exemple : `Adresse IPv4 . . . : 192.168.1.42`. L’IP peut changer d’un jour ou d’un réseau à l’autre :
   la vérifier avant chaque démonstration.
2. **Désactiver le VPN** du serveur s’il y en a un (ou activer son option « autoriser le réseau local ») :
   un VPN actif bloque souvent les connexions venant des autres postes.
3. **Depuis l’autre poste** (PC ou téléphone, connecté au **même réseau**, pas en données mobiles),
   ouvrir `http://192.168.1.42:8081` (remplacer par l’IP du serveur).

Aucune règle de pare-feu n’est à créer : à l’installation, Docker Desktop autorise déjà les connexions
entrantes vers les ports publiés (règle « Docker Desktop Backend »), y compris sur un réseau en profil **Public**.
Testé sur le réseau de l’école, depuis un téléphone.

Si la page ne s’ouvre pas :

- Vérifier depuis le serveur que `http://IP_DU_SERVEUR:8081/api/health` répond.
- Vérifier que la règle « Docker Desktop Backend » est active (Pare-feu Windows → Règles de trafic entrant).
  À défaut, la créer pour le port 8081 (PowerShell **administrateur**) :
  ```powershell
  New-NetFirewallRule -DisplayName "Usine Connectee 8081" -Direction Inbound -Protocol TCP -LocalPort 8081 -Action Allow
  ```
- Certains réseaux (Wi-Fi invité) isolent les appareils entre eux : utiliser alors un partage de connexion
  ou un routeur dédié auquel les deux postes se connectent.

### Accès aux automates réels

Le backend lit les automates depuis son conteneur : le PC serveur doit pouvoir joindre leurs IP
(même réseau ou route vers le réseau industriel), et le port **502** doit être ouvert côté automate.
Vérifier depuis **Configuration** ou avec `POST /api/modbus/test`.

## API REST

Toutes les routes sont préfixées par `/api` et demandent d’être connecté, sauf `/health`, `/auth/login` et `/auth/logout`.
Les suppressions sont réservées au modérateur et à l’administrateur, la gestion des comptes à l’administrateur. Documentation complète : [docs/api.md](docs/api.md).

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/health` | État du backend et de la base (sans connexion) |
| POST | `/auth/login`, `/auth/logout` | Se connecter / se déconnecter |
| GET | `/auth/me` | Utilisateur connecté |
| GET / POST | `/plcs` | Lister / ajouter des automates |
| PUT / DELETE | `/plcs/:id` | Modifier / supprimer un automate |
| GET / POST | `/variables` | Lister / ajouter des variables |
| GET | `/variables/status` | État de connexion (voyant vert / rouge) |
| PUT / DELETE | `/variables/:id` | Modifier / supprimer une variable |
| POST | `/variables/import` | Importer des variables (CSV) |
| POST | `/modbus/test` | Tester la connexion à un automate |
| POST | `/modbus/read-value` | Lire et décoder une valeur à la demande |
| GET | `/measurements/latest` | Dernière mesure de chaque variable |
| GET | `/measurements/history` | N dernières mesures d’une variable |
| GET | `/measurements` | Mesures d’une période |
| GET | `/measurements/summary` | Courbe et statistiques d’une période |
| GET | `/measurements/export` | Export CSV d’une période |
| GET | `/alarms` | Journal des alarmes |
| GET | `/alarms/summary` | Nombre d’alarmes en cours et à acquitter |
| POST | `/alarms/:id/acknowledge` | Acquitter une alarme |
| GET / POST | `/users` | Lister / créer des comptes (administrateur) |
| PUT / DELETE | `/users/:id` | Changer le rôle ou le mot de passe / supprimer un compte (administrateur) |

## Tests

```bash
cd backend
npm install
npm test
```

`npm test` vérifie, sans automate ni base de données :

- le décodage Modbus (int16, uint16, int32, uint32, float32 dans les ordres ABCD, CDAB, BADC, DCBA) ;
- la validation des variables, les équations de conversion et l’import CSV ;
- le contrôle de la connexion et des rôles ;
- l’état de connexion des variables et les statistiques de l’historique ;
- le déclenchement et la fin des alarmes ;
- le générateur CSV (en-tête, échappement des `;` et `"`, protection contre les formules Excel).

Les tests sont aussi lancés automatiquement par GitHub Actions (`.github/workflows/test.yml`) à chaque push
sur `main` / `develop` et sur chaque pull request : le résultat (✅ / ❌) s’affiche dans la pull request.
Le fonctionnement complet se teste avec le simulateur (voir plus haut).

## Dépannage

| Problème | Solution |
|---|---|
| `/api/health` indique `database: unavailable` | Attendre que `database` soit *healthy* (`docker compose ps`) |
| Impossible de se connecter après l’installation, ou mot de passe oublié | Créer le compte ou changer son mot de passe avec `create-user.js` (voir [Créer le premier compte](#4-créer-le-premier-compte)) |
| La valeur affichée est 10 ou 100 fois trop grande | Remplir l’équation de la variable, par exemple `x / 100` |
| Une variable n’affiche aucune mesure | `docker compose logs backend` : IP, port, Unit ID ou registre incorrect ; vérifier que la variable **et** l’automate sont actifs |
| Modification de `database/schema.sql` sans effet | Le script ne s’exécute qu’au premier démarrage. Pour une base existante, ajouter le même changement dans `backend/config/migrate.js`, appliqué à chaque démarrage du backend. En développement uniquement, repartir de zéro : `docker compose down -v` (**efface toutes les données, comptes compris**) |
| Accents ou « ° » mal affichés dans Excel | Ouvrir le CSV par double-clic (il est encodé en UTF-8 avec BOM) |

## Sécurité et limites

- Connexion obligatoire, avec trois rôles (opérateur, modérateur, administrateur) ; les droits sont vérifiés par le serveur.
  Les mots de passe sont hachés (scrypt) et une session dure 12 heures. Choisir de vrais mots de passe avant d’utiliser
  l’application sur le réseau de l’usine.
- L’application est servie en **HTTP**, donc les mots de passe circulent en clair : à utiliser uniquement sur un réseau local
  de confiance, **jamais exposé sur Internet**.
- Communication automate en **lecture seule** : aucune écriture de registre n’est possible depuis l’application.
- Toutes les données reçues par l’API sont validées (IP, ports, registres, types, dates).
- Les mesures de plus de 7 jours sont supprimées automatiquement (vérification toutes les heures), sauf pour les variables où « Conserver tout l’historique » est coché. Les alarmes sont conservées sans limite.
- Chart.js est fourni localement (`frontend/js/chart.umd.min.js`, v4.5.1) : le tableau de bord fonctionne sans Internet.
- Une connexion TCP est ouverte à chaque lecture : adapté à quelques dizaines de variables, à mutualiser au-delà.

## Organisation Git

- `main` : version stable livrée.
- `develop` : intégration des fonctionnalités.
- `feature/*` : une branche par fonctionnalité, fusionnée dans `develop` par **pull request** après relecture du binôme.
- Commits au format `type: description` (`feat`, `fix`, `chore`, `docs`).

## Auteurs

- Ismail KSAIER
- Mohamed BAHA
