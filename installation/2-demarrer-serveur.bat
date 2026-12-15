@echo off
rem Recupere le projet, le configure et demarre le serveur.
rem Peut etre relance : il met alors a jour le projet, sans toucher aux donnees.
setlocal
title Usine Connectee - 2. Demarrage du serveur

set "DEPOT=https://github.com/ismailksaier6/usine_connectee.git"
set "BRANCHE=main"
set "DOSSIER=%USERPROFILE%\usine_connectee"
set "SITE=http://localhost:8081"

rem Lance depuis une copie du projet : on utilise cette copie
if exist "%~dp0..\docker-compose.yml" set "DOSSIER=%~dp0.."

where git >nul 2>&1 || goto outils
where docker >nul 2>&1 || goto outils

echo [1/5] Docker
docker info >nul 2>&1 && goto docker_pret
echo Demarrage de Docker Desktop. Au premier lancement, acceptez ses conditions dans sa fenetre.
start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
for /l %%i in (1,1,60) do (
  docker info >nul 2>&1 && goto docker_pret
  ping -n 6 127.0.0.1 >nul
)
echo ERREUR : Docker ne repond pas. Attendez que Docker Desktop soit demarre, puis relancez ce fichier.
goto fin
:docker_pret
echo Docker est pret.

echo.
echo [2/5] Projet
if exist "%DOSSIER%\docker-compose.yml" goto mise_a_jour
echo Une fenetre GitHub peut s'ouvrir : le depot est prive, connectez-vous avec un compte autorise.
git clone -b %BRANCHE% %DEPOT% "%DOSSIER%"
if errorlevel 1 (
  echo ERREUR : le projet n'a pas pu etre telecharge.
  goto fin
)
cd /d "%DOSSIER%" || goto fin
goto configuration
:mise_a_jour
cd /d "%DOSSIER%" || goto fin
if "%~1"=="a_jour" goto configuration
rem La mise a jour peut remplacer ce fichier pendant son execution : on relance donc la nouvelle version
(
  git fetch origin %BRANCHE% && git switch %BRANCHE% && git merge --ff-only origin/%BRANCHE% || echo ATTENTION : pas de mise a jour, la version deja presente est utilisee.
  "%~f0" a_jour
)

:configuration
echo.
echo [3/5] Configuration
if exist .env (
  echo Le fichier .env existe deja : conserve.
  goto demarrage
)
rem Une base existante garde ses anciens mots de passe : un nouveau .env ne pourrait pas l'ouvrir
for %%d in ("%CD%") do docker volume inspect %%~nxd_mariadb_data >nul 2>&1
if not errorlevel 1 (
  echo ERREUR : une base de donnees existe deja sur ce PC, mais le fichier .env est absent.
  echo Remettez l'ancien fichier .env dans "%CD%", puis relancez ce fichier.
  goto fin
)
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; (Get-Content .env.example) -replace 'change_this_root_password', [guid]::NewGuid().ToString('N') -replace 'change_this_app_password', [guid]::NewGuid().ToString('N') | Set-Content .env -Encoding ascii"
if errorlevel 1 (
  echo ERREUR : le fichier .env n'a pas pu etre cree.
  goto fin
)
echo Fichier .env cree avec des mots de passe aleatoires.

:demarrage
echo.
echo [4/5] Demarrage des conteneurs, plusieurs minutes la premiere fois
docker compose up -d --build
if errorlevel 1 (
  echo ERREUR : les conteneurs n'ont pas demarre, voir les messages ci-dessus.
  goto fin
)
for /l %%i in (1,1,60) do (
  curl.exe -s %SITE%/api/health | "%SystemRoot%\System32\find.exe" "connected" >nul && goto serveur_pret
  ping -n 3 127.0.0.1 >nul
)
echo ERREUR : le serveur ne repond pas. Details : docker compose logs backend
goto fin
:serveur_pret
echo Le serveur repond.

echo.
echo [5/5] Compte administrateur
rem Code 0 : un administrateur existe ; 3 : aucun ; autre : erreur
docker compose exec -T backend node -e "const p=require('./config/database');p.query('SELECT COUNT(*) AS n FROM users WHERE role=?',['admin']).then(r=>process.exit(Number(r[0].n)?0:3),e=>{console.error(e.message);process.exit(1)})"
if errorlevel 4 goto erreur_compte
if errorlevel 3 goto creer_compte
if errorlevel 1 goto erreur_compte
echo Un administrateur existe deja.
goto termine
:creer_compte
echo Choisissez le mot de passe du compte "admin" : 8 caracteres minimum, visible pendant la saisie.
docker compose exec backend node scripts/create-user.js admin admin
if errorlevel 1 (
  choice /c ON /m "Compte non cree. Reessayer"
  if not errorlevel 2 goto creer_compte
  goto erreur_compte
)

:termine
echo.
echo ============================================================
echo  Serveur demarre. Sur ce PC : %SITE%
echo  Depuis un autre appareil du meme reseau :
powershell -NoProfile -Command "Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | ForEach-Object { '   http://' + $_.IPv4Address.IPAddress + ':8081' }"
echo  Apres un redemarrage du PC, relancez ce fichier.
echo ============================================================
start "" %SITE%
goto fin

:erreur_compte
echo ERREUR : le compte administrateur n'a pas pu etre verifie ou cree. Relancez ce fichier.
goto fin

:outils
echo ERREUR : Git ou Docker est introuvable.
echo Lancez d'abord 1-installer-outils.bat, puis redemarrez le PC.

:fin
echo.
pause
