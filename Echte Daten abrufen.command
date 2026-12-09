#!/bin/zsh
# Holt echte Kader von football-data.org mit dem Schlüssel aus der Datei .env
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && source "$NVM_DIR/nvm.sh"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js ist nicht installiert. Bitte auf https://nodejs.org die Version LTS installieren und danach erneut doppelklicken."
  read "?Zum Schließen Enter drücken."; exit 1
fi
if ! node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"; then
  echo "Ihre Node.js-Version $(node --version) ist zu alt. Bitte auf https://nodejs.org die Version LTS installieren."
  read "?Zum Schließen Enter drücken."; exit 1
fi
echo "Flutlicht ruft jetzt echte Kader ab. Das dauert einige Minuten."
node --no-warnings dist/server.mjs --fetch-data
echo
read "?Fertig. Zum Schließen Enter drücken."
