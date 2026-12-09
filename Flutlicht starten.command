#!/bin/zsh
# Startet den Flutlicht-Server und öffnet das Spiel im Browser. Beenden mit Ctrl+C oder Fenster schließen.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && source "$NVM_DIR/nvm.sh"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js ist nicht installiert. Bitte auf https://nodejs.org die Version LTS installieren."
  read "?Zum Schließen Enter drücken."; exit 1
fi
(sleep 2; open "http://localhost:8080") &
node --no-warnings dist/server.mjs
