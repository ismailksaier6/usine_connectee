@echo off
rem Installe sur un nouveau PC Windows les outils du serveur : WSL 2, Git et Docker Desktop.
rem Texte sans accents : l'affichage depend de la langue de la console.
setlocal
title Usine Connectee - 1. Installation des outils

rem Relance en administrateur si besoin
net session >nul 2>&1
if errorlevel 1 (
  echo Autorisation administrateur demandee...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

echo Ce script installe : WSL 2, Git et Docker Desktop.
echo En continuant, vous acceptez leurs licences, dont celle de Docker Desktop :
echo https://www.docker.com/legal/docker-subscription-service-agreement
echo.
echo Fermez cette fenetre pour annuler.
pause

where winget >nul 2>&1
if errorlevel 1 (
  echo ERREUR : winget est absent. Installez "Programme d'installation d'application"
  echo depuis le Microsoft Store, puis relancez ce fichier.
  goto fin
)

powershell -NoProfile -Command "if ((Get-CimInstance Win32_ComputerSystem).HypervisorPresent -or (Get-CimInstance Win32_Processor).VirtualizationFirmwareEnabled -contains $true) { exit 0 } else { exit 1 }"
if errorlevel 1 (
  echo ERREUR : la virtualisation est desactivee. Docker ne peut pas fonctionner sans elle.
  echo Activez "Intel VT-x" ou "AMD SVM" dans le BIOS, puis relancez ce fichier.
  goto fin
)

set "ECHEC="

echo.
echo [1/3] WSL 2
wsl --status >nul 2>&1
if errorlevel 1 (
  wsl --install --no-distribution || set "ECHEC=1"
) else (
  echo Deja installe.
)

echo.
echo [2/3] Git
where git >nul 2>&1
if errorlevel 1 (
  winget install -e --id Git.Git --accept-source-agreements --accept-package-agreements || set "ECHEC=1"
) else (
  echo Deja installe.
)

echo.
echo [3/3] Docker Desktop
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
  echo Deja installe.
) else (
  winget install -e --id Docker.DockerDesktop --accept-source-agreements --accept-package-agreements || set "ECHEC=1"
)

echo.
if defined ECHEC (
  echo ERREUR : une installation a echoue, voir les messages ci-dessus.
  echo Redemarrez le PC puis relancez ce fichier : ce qui est deja installe sera ignore.
) else (
  echo Termine. REDEMARREZ LE PC, puis lancez 2-demarrer-serveur.bat
)

:fin
echo.
pause
