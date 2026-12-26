#!/bin/sh
# Cloudflare Workers Builds: test and deploy to EXISTING guvenay-akilli-ilan.
set -eu
cd "$(dirname "$0")/.."
echo 'GUVENAY V15.6.2 - verifying tests'
npm test
# Cloudflare supplies WORKERS_CI_BRANCH for preview builds. Never touch the
# production D1 database or Worker from a pull-request/preview branch.
if [ "${WORKERS_CI_BRANCH:-main}" != "main" ]; then
  echo "Preview branch ${WORKERS_CI_BRANCH}: tests passed; skipping production database and deploy."
  exit 0
fi
echo 'Applying idempotent presence schema to the existing D1 database'
npx wrangler d1 execute guvenay-pro-data --remote --file=migrations/0002_presence.sql --yes
echo 'Deploying to the existing Worker name and preserving its bindings'
npx wrangler deploy
