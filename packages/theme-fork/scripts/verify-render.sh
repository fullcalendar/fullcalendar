#!/usr/bin/env bash
# Only a complete run against production builds can update the checked-in fingerprint.
set -eu
cd "$(dirname "$0")/.."
export TZ=America/New_York
unset THEME_FORK_SKIP_ANGULAR THEME_FORK_FORKS_WRITTEN THEME_FORK_PACKS TEST_PREACT_10 FORK_RENDER_SIZE

pnpm run generate
before=$(node scripts/render-fingerprint.ts --print)

# Build the CLI first, then all the workspace packages the tests depend on.
# Run the production builds directly so a previous dev build can't supply the stock themes.
pnpm run build
pnpm --filter '@fullcalendar/theme-fork^...' --filter '@fullcalendar/mui' --fail-if-no-match run build

reports=$(mktemp -d)
trap 'rm -rf "$reports"' EXIT
for suite in test:render:full test:render:preact10; do
  report="$reports/$suite.json"
  pnpm run "$suite" --allowOnly=false --reporter=default --reporter=json --outputFile.json="$report"
  node scripts/check-render-report.ts "$suite" "$report"
done

# Use a fresh process and fresh templates in case someone edited the themes during the run.
pnpm run generate
after=$(node scripts/render-fingerprint.ts --print)
if [ "$before" != "$after" ]; then
  echo "Render inputs changed during verification. Run test:render:verify again." >&2
  exit 1
fi

printf '%s\n' "$after" > render-verification.json
echo "Verified the full matrix. Commit render-verification.json with your changes."
