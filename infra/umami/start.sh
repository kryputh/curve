#!/bin/sh
set -eu
cd /app
export PATH="$PWD/node_modules/.bin:$PATH"
node scripts/check-db.js
node scripts/update-tracker.js
node secure-admin.mjs
export HOSTNAME=0.0.0.0
exec node server.js
