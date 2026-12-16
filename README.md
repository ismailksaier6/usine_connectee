# SI de l’Usine Connectée

Application web **open source** de relevé et de supervision des données de process industriels.
Elle lit périodiquement des variables d’automates (API/PLC) en **Modbus TCP**, les enregistre dans **MariaDB**
et les affiche sur un **tableau de bord** accessible depuis un navigateur du réseau local.

Projet réalisé dans le cadre du hackathon « SI de l’Usine Connectée » (PAUC – FISE, 2026/2027).

## Sommaire

1. [Fonctionnalités](#fonctionnalités)
2. [Architecture](#architecture)
3. [Technologies](#technologies)
4. [Arborescence](#arborescence)
5. [Installation et lancement](#installation-et-lancement)
6. [Comptes et rôles](#comptes-et-rôles)
7. [Tester avec le simulateur Modbus](#tester-avec-le-simulateur-modbus)
8. [Accès depuis un autre poste du réseau](#accès-depuis-un-autre-poste-du-réseau)
9. [API REST](#api-rest)
10. [Tests](#tests)
11. [Sécurité et limites](#sécurité-et-limites)
12. [Organisation Git](#organisation-git)
13. [Auteurs et licence](#auteurs-et-licence)

## Fonctionnalités

| Module | Description |
|---|---|
| Automates et variables | Ajout, modification et suppression depuis le navigateur, import CSV, saisie rapide (`%MW400`), équation de conversion (`x / 100`) |
| Acquisition | Lecture Modbus TCP de chaque variable à sa propre fréquence (≥ 200 ms) ; changements appliqués en moins de 5 s, **sans redémarrer** |
| Tableau de bord | Schéma de l’automate relié à ses variables, alarmes à acquitter, et une ligne par variable avec sa courbe en direct et ses seuils |
| Seuils et alarmes | Min / max par variable, journal des alarmes et acquittement |
| Historique | Courbe, statistiques et tableau par période ; conservation 7 jours, ou illimitée par variable |
| Export CSV | Mesures d’une plage de dates, prêtes pour Excel |
| Comptes et rôles | Connexion obligatoire ; opérateur, modérateur ou administrateur |
| Accessibilité | Thèmes sombre et clair, couleurs adaptées au daltonisme, voyants reconnaissables à leur forme |

Mode d’emploi détaillé : [docs/utilisation.md](docs/utilisation.md).

![Tableau de bord, avec une alarme en cours](docs/captures/tableau-de-bord.png)

| Historique | Alarmes, avec les couleurs adaptées |
|---|---|
| ![Page Historique : courbe et statistiques, en thème clair](docs/captures/historique.png) | ![Page Alarmes : journal et acquittement](docs/captures/alarmes.png) |

Captures réalisées avec le simulateur et des données d’exemple.

## Architecture

```
 Navigateur (poste du réseau local)
        │  http://IP_DU_SERVEUR:8082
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

Détails et modèle de données : [docs/architecture.md](docs/architecture.md).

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
├── frontend/              Pages web (HTML, CSS, JS) et configuration Nginx
├── backend/               API REST et acquisition : routes → controllers → services
├── database/schema.sql    Tables de la base
├── simulator/             Automate Modbus TCP simulé (tests sans matériel)
├── installation/          Scripts d’installation pour Windows
├── docs/                  Guide d’utilisation, architecture, API
├── .github/workflows/     Tests automatiques (GitHub Actions)
├── docker-compose.yml
└── .env.example           Modèle des variables d’environnement
```

## Installation et lancement

### Installation automatique (nouveau PC Windows)

Copier le dossier **complet** du projet sur le nouveau PC (ZIP téléchargé depuis GitHub puis extrait, ou clé USB), puis lancer
les deux fichiers de `installation/` depuis ce dossier :

1. **`1-installer-outils.bat`** installe WSL 2, Git et Docker Desktop. **Redémarrer** ensuite le PC.
2. **`2-demarrer-serveur.bat`** crée `.env` avec des mots de passe
   aléatoires, démarre les conteneurs et demande le mot de passe du compte `admin`.

- Au premier lancement de Docker Desktop, accepter ses conditions d’utilisation.
- Relancer le deuxième fichier après un redémarrage du PC : les données sont conservées.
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

Si le dépôt est privé, se connecter à GitHub avec un compte autorisé.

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

- Application : <http://localhost:8082>, puis se connecter
- Santé de l’API : <http://localhost:8082/api/health> → `{"status":"ok","database":"connected"}`

### Commandes utiles

```bash
docker compose ps                 # état des conteneurs
docker compose logs -f backend    # journal du backend (erreurs de lecture Modbus…)
docker compose down               # arrêter (les données sont conservées)
git pull                          # récupérer une nouvelle version, puis :
docker compose up -d --build      # la lancer ; la base est mise à jour au démarrage, sans perte de données
```

> **Mise à jour depuis la première version** : l’application passe du port 8081 au port **8082**, et le simulateur de
> `172.30.0.10` à **`172.31.0.10`**. Corriger l’IP de l’automate simulé dans **Configuration**, puis se reconnecter.

## Comptes et rôles

Chaque utilisateur se connecte avec son identifiant et son mot de passe. Trois rôles :

| | Opérateur | Modérateur | Administrateur |
|---|---|---|---|
| Tableau de bord, historique, alarmes, export CSV, acquittement | Oui | Oui | Oui |
| Ajouter et modifier des automates et des variables, import CSV | Oui | Oui | Oui |
| Supprimer des automates et des variables | Non | Oui | Oui |
| Créer des utilisateurs et choisir leur rôle (onglet **Utilisateurs**) | Non | Non | Oui |

L’administrateur gère les comptes dans l’onglet **Utilisateurs** : voir le [guide](docs/utilisation.md#comptes-et-rôles).

## Tester avec le simulateur Modbus

Le conteneur `simulator` est un automate Modbus TCP (port 502, Unit ID 1) dont les valeurs varient comme de vrais capteurs :

| Signal | Holding | Input | Valeurs (après `x / 100`) |
|---|---|---|---|
| Température | 100 | 200 | 20 à 24 °C |
| Humidité | 101 | 201 | 44 à 52 % |
| Pression | 102 | 202 | 2,8 à 3,6 bar |

Comme sur un vrai automate, les registres contiennent des entiers : la valeur multipliée par 100.

1. Le simulateur a une IP fixe sur le réseau Docker : **`172.31.0.10`** (définie dans `docker-compose.yml`).
2. Dans **Configuration**, créer un automate avec l’IP `172.31.0.10`, port `502`, Unit ID `1`.
3. Toujours dans **Configuration**, importer `simulator/variables.csv` sur cet automate : il crée les trois variables
   avec leur équation et leurs seuils.
4. Le tableau de bord affiche les trois courbes. La pression dépasse son seuil de 3,4 bar environ 40 secondes toutes les
   2 minutes : une alarme commence, puis se termine seule.

> L’IP ne change pas quand les conteneurs sont recréés. Si `docker compose up` affiche « Pool overlaps »,
> le sous-réseau `172.31.0.0/24` est déjà utilisé sur ce PC : le changer dans `docker-compose.yml`
> (avec l’IP du simulateur), puis mettre à jour l’IP de l’automate dans **Configuration**.

## Accès depuis un autre poste du réseau

Le PC qui exécute Docker joue le rôle de serveur. L’application est publiée sur son port **8082**.

1. **Trouver l’IP du serveur** (carte Wi-Fi ou Ethernet connectée au réseau local) :
   ```powershell
   ipconfig
   ```
   Exemple : `Adresse IPv4 . . . : 192.168.1.42`. L’IP peut changer d’un jour ou d’un réseau à l’autre :
   la vérifier avant chaque démonstration.
2. **Désactiver le VPN** du serveur s’il y en a un (ou activer son option « autoriser le réseau local ») :
   un VPN actif bloque souvent les connexions venant des autres postes.
3. **Depuis l’autre poste** (PC ou téléphone, connecté au **même réseau**, pas en données mobiles),
   ouvrir `http://192.168.1.42:8082` (remplacer par l’IP du serveur).

Aucune règle de pare-feu n’est à créer : à l’installation, Docker Desktop autorise déjà les connexions
entrantes vers les ports publiés (règle « Docker Desktop Backend »), y compris sur un réseau en profil **Public**.
Testé sur le réseau de l’école, depuis un téléphone.

Si la page ne s’ouvre pas :

- Vérifier depuis le serveur que `http://IP_DU_SERVEUR:8082/api/health` répond.
- Vérifier que la règle « Docker Desktop Backend » est active (Pare-feu Windows → Règles de trafic entrant).
  À défaut, la créer pour le port 8082 (PowerShell **administrateur**) :
  ```powershell
  New-NetFirewallRule -DisplayName "Usine Connectee 8082" -Direction Inbound -Protocol TCP -LocalPort 8082 -Action Allow
  ```
- Certains réseaux (Wi-Fi invité) isolent les appareils entre eux : utiliser alors un partage de connexion
  ou un routeur dédié auquel les deux postes se connectent.

### Accès aux automates réels

Le backend lit les automates depuis son conteneur : le PC serveur doit pouvoir joindre leurs IP
(même réseau ou route vers le réseau industriel), et le port **502** doit être ouvert côté automate.
Vérifier depuis **Configuration** ou avec `POST /api/modbus/test`.

## API REST

Toutes les routes sont préfixées par `/api` : automates, variables, mesures, alarmes, comptes et lectures Modbus.
Elles demandent d’être connecté, sauf `/health`, `/auth/login` et `/auth/logout`.

Référence complète : [docs/api.md](docs/api.md).

## Tests

```bash
cd backend
npm install
npm test
```

Ces tests ne demandent ni automate ni base de données : décodage Modbus, validation, équations, import et export CSV, rôles,
alarmes et statistiques. GitHub Actions les lance à chaque push sur `main` / `develop` et sur chaque pull request.

## Sécurité et limites

- Les droits de chaque rôle sont vérifiés par le serveur, les mots de passe sont hachés (scrypt) et une session dure 12 heures.
- L’application est servie en **HTTP** : à utiliser sur un réseau local de confiance, **jamais exposée sur Internet**.
  Choisir de vrais mots de passe avant de l’utiliser sur le réseau de l’usine.
- Communication avec les automates en **lecture seule** : aucune écriture de registre n’est possible.
- Une connexion TCP est ouverte à chaque lecture : adapté à quelques dizaines de variables, à mutualiser au-delà.

## Organisation Git

- `main` : version stable livrée.
- `develop` : intégration des fonctionnalités.
- `feature/*` : une branche par fonctionnalité, fusionnée dans `develop` par **pull request** après relecture du binôme.
- Commits au format `type: description` (`feat`, `fix`, `chore`, `docs`).

## Auteurs et licence

Ismail KSAIER et Mohamed BAHA.

Code sous [licence MIT](LICENSE).
