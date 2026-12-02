#!/usr/bin/env sh
cd "$(dirname "$0")/backend" || exit 1
if [ "$1" = "local" ]; then export DB_CLIENT=sqlite; fi
[ -f .env ] || { [ -f .env.example ] && cp .env.example .env; }
if [ ! -d node_modules ]; then npm install --no-audit --no-fund || exit 1; fi
echo "Abra no navegador: http://localhost:3000"
node servidor-principal.js
