#!/usr/bin/env bash
# Installe le service vocal dans le répertoire de données utilisateur.
# Les sources restent dans le paquet OpenFox-se ; l'environnement Python survit aux mises à jour.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}/openfox-se/voice-service"

mkdir -p "$DATA"
for item in install.sh pyproject.toml run.sh voice_service scripts systemd; do
  if [ -e "$HERE/$item" ]; then
    rm -rf "$DATA/$item"
    cp -a "$HERE/$item" "$DATA/$item"
  fi
done

exec bash "$DATA/install.sh"
