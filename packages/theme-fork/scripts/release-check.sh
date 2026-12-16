#!/bin/bash
#
# The theme fork's release checks (FORK-CLI.md section 8, "every combination before each release"):
# packs the packages and runs each framework's fork CLI from its tarball (smoke-packed.sh), then
# renders every theme, framework, styling, palette and dark-mode technique next to the stock theme,
# with each fork written by the packed package's own CLI (`pnpm test:render:full` with
# THEME_FORK_PACKS, tests-render/write-forks.ts), which must write what the source generates.
#
#   scripts/release-check.sh [<work-dir>]
#
# <work-dir> as smoke-packed.sh takes it: new or empty, or one this script made before. Default: a new
# temporary directory, removed when the checks pass. Needs a production build first (`pnpm build` at
# the root), as smoke-packed.sh does, and local ports for the browser. Runs the Node tests first.
# Skip the `pnpm dlx` check because it can't install unpublished dependencies offline.

set -euo pipefail

PKG="$(cd "$(dirname "$0")/.." && pwd)"
PNPM="${PNPM:-pnpm}"
TEMPORARY=""
if [ -z "${1:-}" ]; then
  TEMPORARY="$(mktemp -d "${TMPDIR:-/tmp}/theme-fork-release.XXXXXX")"
fi
WORK="${1:-$TEMPORARY}"
mkdir -p "$WORK"
WORK="$(cd "$WORK" && pwd)" # the render step runs in the package's directory

started=$SECONDS
echo "== theme-fork release checks, in $WORK"
(cd "$PKG" && "$PNPM" test)
PNPM="$PNPM" SMOKE_SKIP_DLX=1 "$PKG/scripts/smoke-packed.sh" "$WORK"

echo "== the full render matrix, from the packed packages"
(cd "$PKG" && THEME_FORK_PACKS="$WORK/packs" "$PNPM" run test:render:full)

echo "== Classic Preact forks with Preact 10"
(cd "$PKG" && THEME_FORK_PACKS="$WORK/packs" "$PNPM" run test:render:preact10)

echo "theme-fork release checks passed in $(( (SECONDS - started) / 60 )) min"
if [ -n "$TEMPORARY" ]; then
  rm -rf "$TEMPORARY"
fi
