#!/bin/bash
# The monthly refresh, run by the Mac's scheduler (see scripts/scheduleListings.ts): reads floor plans
# and prices with Firecrawl, then saves the new listings.json to GitHub. Only that file is committed,
# so work in progress in this folder is left alone.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "--- $(date)"
git pull --ff-only
npm run fetch-listings
git add public/data/listings.json
if git diff --cached --quiet; then
  echo "Nothing new to save."
  exit 0
fi
git commit -m "Refresh floor plans and prices from landlords' sites" -- public/data/listings.json
git push
