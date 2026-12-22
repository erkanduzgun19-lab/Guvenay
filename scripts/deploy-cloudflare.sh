#!/usr/bin/env bash
# Continuous deployment runner for Cloudflare Workers Builds (not a user CMD step).
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
echo 'GUVENAY V15.6.1 - verifying tests'
npm test
echo 'Applying idempotent presence schema to the existing D1 database'
npx wrangler d1 execute guvenay-pro-data --remote --file=migrations/0002_presence.sql --yes
echo 'Deploying to the existing Worker name and preserving its bindings'
npx wrangler deploy
