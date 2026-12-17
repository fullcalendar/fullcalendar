#!/bin/bash
#
# Packs the six framework packages (and what they depend on from this workspace, and this package),
# installs them into scratch projects outside the workspace, and runs each one's fork CLI the ways an
# app would: npx, npm exec, pnpm exec and pnpm dlx. Type-checks the Angular root and locale
# exports, a React + Classic fork, and the theme-fork API in the scratch projects.
#
#   scripts/smoke-packed.sh <work-dir>
#
# <work-dir> must be new or empty, or one this script made before (marked with .smoke-packed), which it
# then empties.
# Needs a production build first (`pnpm build` at the root: `pnpm dev`'s builds don't pack). Installs
# offline from pnpm's store, so it needs the store this workspace was installed from (PNPM_STORE,
# default `pnpm store path`), and the scratch projects' other dependencies are pinned to the
# versions this workspace installed (installed(), below), which the store has. npm needs a writable cache (npm_config_cache, default
# <work-dir>/npm-cache). Exits non-zero on the first failure.

set -euo pipefail

WORK="${1:?Usage: scripts/smoke-packed.sh <work-dir>}"
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
PNPM="${PNPM:-pnpm}"
PNPM_STORE="${PNPM_STORE:-$("$PNPM" store path)}"

mkdir -p "$WORK"
WORK="$(cd "$WORK" && pwd)"
PACKS="$WORK/packs"
export npm_config_cache="${npm_config_cache:-$WORK/npm-cache}"
if [ -n "$(ls -A "$WORK")" ]; then
  if [ ! -f "$WORK/.smoke-packed" ]; then
    echo "$WORK isn't empty, and isn't a directory this script made"
    exit 1
  fi
  rm -rf "$PACKS" "$WORK"/app-*
fi
touch "$WORK/.smoke-packed"
mkdir -p "$PACKS"

# 1. Pack, each from its publish directory
pack_package() {
  local pkg_dir="$1" publish_dir
  publish_dir="$(node -e "console.log(require('$pkg_dir/package.json').publishConfig.directory)")"
  (cd "$pkg_dir/$publish_dir" && "$PNPM" pack --pack-destination "$PACKS" > /dev/null)
}

frameworks=(react preact vue3 angular vanilla web-component)
for dir in "${frameworks[@]}" core-types headless-calendar theme-fork; do
  pack_package "$ROOT/standard/packages/$dir"
done
ls "$PACKS"

# The versions this workspace installed, as a JSON object of exact versions: what an offline install
# finds in the store. <package dir> <name>..., each found up from the package dir as Node would
installed() {
  node -e "
    const fs = require('fs'), path = require('path')
    const [dir, ...names] = process.argv.slice(1)
    const versions = {}
    for (const name of names) {
      let at = path.resolve(dir)
      while (!fs.existsSync(path.join(at, 'node_modules', name, 'package.json'))) {
        if (at === path.dirname(at)) {
          throw new Error(name + ' isn\\'t installed in or above ' + dir)
        }
        at = path.dirname(at)
      }
      versions[name] = JSON.parse(fs.readFileSync(path.join(at, 'node_modules', name, 'package.json'), 'utf8')).version
    }
    console.log(JSON.stringify(versions))
  " "$@"
}

# what the framework packages' apps install beside them: from theme-fork's install, which its tests
# use too, and the peer dependency every FullCalendar package has, from fullcalendar's
TOOLS="$ROOT/standard/packages/theme-fork"
TEMPORAL="$(installed "$ROOT/standard/packages/vanilla" temporal-polyfill)"
TSLIB="$(installed "$TOOLS" tslib)"

tarball() { # the tarball of a package name, ex: @fullcalendar/react -> .../fullcalendar-react-7.1.5.tgz
  local base="${1#@}"
  ls "$PACKS/${base//\//-}"-[0-9]*.tgz
}

# 2. A scratch project per package, with the workspace's packages from their tarballs
# Scheduler points agents to the base package and ships no skills of its own.
if [ -d "$ROOT/premium/packages" ]; then
  for dir in "${frameworks[@]}"; do
    base_pkg="$(node -p "require('$ROOT/standard/packages/$dir/package.json').name")"
    pack_package "$ROOT/premium/packages/$dir-scheduler"
    archive="$(tarball "$base_pkg-scheduler")"
    files="$(tar -tzf "$archive")"
    if grep -q '^package/skills/' <<< "$files"; then
      echo "FAIL: $base_pkg-scheduler packed duplicate skills"
      exit 1
    fi
    readme="$(tar -xOf "$archive" package/README.md)"
    for skill in theming upgrade-to-v7; do
      grep -Fq "node_modules/$base_pkg/skills/fullcalendar-$dir-$skill/SKILL.md" <<< "$readme"
    done
    echo "ok: $base_pkg-scheduler points to the base skills"
  done
fi

make_app() { # <dir> <package> <other dependencies as JSON>, besides temporal-polyfill
  local dir="$1" pkg="$2" deps="$3"
  mkdir -p "$dir"
  node -e "
    const [dir, pkg, deps, core, headless, vanilla, packed, temporal, tslib] = process.argv.slice(1)
    const overrides = { '@fullcalendar/core': 'file:' + core, '@full-ui/headless-calendar': 'file:' + headless, 'fullcalendar': 'file:' + vanilla }
    require('fs').writeFileSync(dir + '/package.json', JSON.stringify({
      name: 'app', private: true, type: 'module',
      dependencies: { ...JSON.parse(temporal), ...JSON.parse(deps), [pkg]: 'file:' + packed },
      pnpm: { overrides: { ...overrides, ...JSON.parse(temporal), ...JSON.parse(tslib) } },
    }, null, 2))
  " "$dir" "$pkg" "$deps" "$(tarball @fullcalendar/core)" "$(tarball @full-ui/headless-calendar)" "$(tarball fullcalendar)" "$(tarball "$pkg")" "$TEMPORAL" "$TSLIB"
  (cd "$dir" && "$PNPM" install --offline --store-dir "$PNPM_STORE" --config.confirmModulesPurge=false --config.auto-install-peers=false > install.log 2>&1) || {
    cat "$dir/install.log"
    exit 1
  }

  # Check the installed skill paths, including Angular's separately built package.
  local base="$dir/node_modules/$pkg" source="$ROOT/standard/skills"
  local framework="${pkg#@fullcalendar/}"
  if [ "$pkg" = fullcalendar ]; then
    framework=vanilla
  fi
  local prefix="fullcalendar-$framework"
  local upgrade="$source/upgrade-to-v7"
  if [ "$framework" != react ]; then
    upgrade="$upgrade/$framework"
  fi
  for skill in theming upgrade-to-v7; do
    local name="$prefix-$skill"
    local entry="$base/skills/$name/SKILL.md"
    grep -Fxq "name: $name" "$entry"
    grep -Fq "node_modules/$pkg/skills/$name/SKILL.md" "$base/README.md"
  done
  # Only frontmatter and the link between the skills change at build time.
  cmp <(sed '1,/^---$/d' "$source/theming/SKILL.md") <(sed '1,/^---$/d' "$base/skills/$prefix-theming/SKILL.md")
  cmp <(sed '1,/^---$/d' "$upgrade/SKILL.md") <(sed '1,/^---$/d' "$base/skills/$prefix-upgrade-to-v7/SKILL.md")
  for file in views.md dates-and-locales.md; do
    cmp "$source/theming/$file" "$base/skills/$prefix-theming/$file"
  done
  local reference="$base/skills/$prefix-upgrade-to-v7/theming.md"
  grep -Fq "../$prefix-theming/SKILL.md" "$reference"
  cmp "$upgrade/theming.md" <(sed "s|$prefix-theming/SKILL.md|theming/SKILL.md|g" "$reference")
  if [ "$(find "$base/skills" -type f | wc -l)" -ne 5 ]; then
    echo "FAIL: unexpected files in $pkg/skills"
    exit 1
  fi
  echo "ok: $pkg installed both skills and their README paths"
}

VERSION="$(node -p "require('$ROOT/standard/packages/theme-fork/package.json').version")"

check_fork() { # <dir> <out> <package> <file>...: the files are there, each with the package's header
  local dir="$1" out="$2" pkg="$3"
  shift 3
  for file in "$@"; do
    if ! head -3 "$dir/$out/$file" | grep -qF "Forked from $pkg@$VERSION "; then
      echo "FAIL: $dir/$out/$file is missing, or its header isn't $pkg@$VERSION's"
      exit 1
    fi
  done
  echo "ok: $out: $*"
}

run_all() { # <package> <bin name> <other dependencies as JSON> <theme> <styling> <expected files>...
  local pkg="$1" bin="$2" deps="$3" theme="$4" styling="$5"
  shift 5
  local dir="$WORK/app-$bin"
  echo "== $pkg"
  make_app "$dir" "$pkg" "$deps"
  cd "$dir"

  npx --offline "$pkg" theme-fork "$theme" --out out-npx --styling "$styling" --json > npx.json
  check_fork "$dir" out-npx "$pkg" "$@"
  node -e "
    const report = JSON.parse(require('fs').readFileSync('npx.json', 'utf8'))
    if (!report.ok || report.package !== process.argv[1] || report.version !== process.argv[2]) {
      console.log('FAIL: --json says ' + JSON.stringify([report.ok, report.package, report.version]))
      process.exit(1)
    }
  " "$pkg" "$VERSION"

  npm exec --offline -- "$bin" theme-fork "$theme" --out out-npm-exec --styling "$styling" > /dev/null
  check_fork "$dir" out-npm-exec "$pkg" "$@"

  "$PNPM" exec "$bin" theme-fork "$theme" --out out-pnpm-exec --styling "$styling" > /dev/null
  check_fork "$dir" out-pnpm-exec "$pkg" "$@"

  # the same command again: the overwrite guard
  local code=0
  npx --offline "$pkg" theme-fork "$theme" --out out-npx --styling "$styling" --json > again.json || code=$?
  if [ "$code" -ne 2 ] || ! grep -q OUTPUT_EXISTS again.json; then
    echo "FAIL: a second fork into the same directory exited $code, not 2 with OUTPUT_EXISTS"
    exit 1
  fi
  echo "ok: exits 2 for files already there"

  local listing
  listing="$("$PNPM" exec "$bin" theme-fork --list)" # not piped into head, which pipefail would fail on
  echo "${listing%%$'\n'*}"
  cd "$WORK"
}

run_all @fullcalendar/react fullcalendar-react "$(installed "$TOOLS" react react-dom typescript @types/react)" \
  classic css EventCalendar.jsx theme.css palette.css
run_all @fullcalendar/preact fullcalendar-preact "$(installed "$TOOLS" preact)" \
  pulse tailwind EventCalendar.jsx palette.css
# The CLIs work without installing Vue or Angular. The type check below uses the workspace's Angular.
run_all @fullcalendar/vue3 fullcalendar-vue3 '{}' \
  breezy css-modules EventCalendar.vue theme.module.css palette.css
run_all @fullcalendar/angular fullcalendar-angular "$(installed "$TOOLS" fullcalendar typescript)" \
  monarch css event-calendar.component.ts event-calendar.component.html theme.css palette.css

# Test Angular's root and locale subpaths against the packed Vanilla peer.
(
  cd "$WORK/app-fullcalendar-angular"
  # Resolve the Angular declarations from the workspace without an offline peer install.
  for peer in core common; do
    if [ ! -d "$TOOLS/node_modules/@angular/$peer" ]; then
      echo "Missing @angular/$peer in $TOOLS/node_modules for the packed Angular type check" >&2
      exit 1
    fi
  done
  ln -s "$TOOLS/node_modules/@angular" node_modules/@angular
  node --input-type=module <<'EOF'
import assert from 'node:assert/strict'
import { readdirSync, writeFileSync } from 'node:fs'
import allLocales from '@fullcalendar/angular/locales-all'

const codes = readdirSync('node_modules/fullcalendar/locales')
assert.ok(codes.includes('es'))
assert.equal(codes.length, allLocales.length)
const imports = ["export { FullCalendarComponent, FullCalendarModule } from '@fullcalendar/angular'"]
for (const [i, code] of codes.entries()) {
  const angular = await import(`@fullcalendar/angular/locales/${code}`)
  const vanilla = await import(`fullcalendar/locales/${code}`)
  assert.equal(angular.default, vanilla.default, code)
  imports.push(`export { default as locale${i} } from '@fullcalendar/angular/locales/${code}'`)
}
writeFileSync('angular.mts', imports.join('\n'))
console.log(`ok: ${codes.length} Angular locale modules match Vanilla`)
EOF
  ./node_modules/.bin/tsc --noEmit --strict --module nodenext --target es2022 angular.mts
  ./node_modules/.bin/tsc --noEmit --strict --module esnext --moduleResolution bundler --target es2022 angular.mts
  echo "ok: Angular root and locale types resolve with NodeNext and bundler"
)

run_all fullcalendar fullcalendar '{}' \
  forma css event-calendar.js theme.css palette.css

echo "== @fullcalendar/web-component"
make_app "$WORK/app-fullcalendar-web-component" @fullcalendar/web-component '{}'
cd "$WORK/app-fullcalendar-web-component"
npx --offline @fullcalendar/web-component theme-fork breezy --palette-only --out out-npx > /dev/null
check_fork "$WORK/app-fullcalendar-web-component" out-npx @fullcalendar/web-component palette.css
npm exec --offline -- fullcalendar-web-component theme-fork breezy --palette-only --out out-npm-exec > /dev/null
check_fork "$WORK/app-fullcalendar-web-component" out-npm-exec @fullcalendar/web-component palette.css
"$PNPM" exec fullcalendar-web-component theme-fork breezy --palette-only --out out-pnpm-exec > /dev/null
check_fork "$WORK/app-fullcalendar-web-component" out-pnpm-exec @fullcalendar/web-component palette.css
if npx --offline @fullcalendar/web-component theme-fork breezy --out full --styling css 2> refused.txt; then
  echo "FAIL: a full Web Component fork wasn't refused"
  exit 1
fi
if ! grep -q UNSUPPORTED_VARIANT refused.txt; then
  echo "FAIL: a full Web Component fork wasn't refused with UNSUPPORTED_VARIANT"
  exit 1
fi
echo "ok: a full fork is refused"
cd "$WORK"

# 3. pnpm dlx, from a tarball. It installs what the package depends on, which offline needs the
# store to have: not after a version bump, whose packages aren't published (SMOKE_SKIP_DLX=1)
if [ -n "${SMOKE_SKIP_DLX:-}" ]; then
  echo "== pnpm dlx: skipped (SMOKE_SKIP_DLX)"
else
  echo "== pnpm dlx"
  (cd "$WORK/app-fullcalendar-react" && "$PNPM" --config.store-dir="$PNPM_STORE" --config.offline=true dlx "$(tarball @fullcalendar/react)" theme-fork classic --out out-dlx --styling css --ts > /dev/null)
  check_fork "$WORK/app-fullcalendar-react" out-dlx @fullcalendar/react EventCalendar.tsx
fi

# 4. A React + Classic fork, TypeScript, type-checks in its project with the packed package
echo "== type-check"
cd "$WORK/app-fullcalendar-react"
npx --offline @fullcalendar/react theme-fork classic --out src/calendar-theme --styling css --ts --no-scheduler > /dev/null
cat > tsconfig.json <<'EOF'
{
  "compilerOptions": {
    "target": "es2022",
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": []
  },
  "include": ["src"]
}
EOF
cat > src/app.tsx <<'EOF'
import { useRef } from 'react'
import type { CalendarRef } from '@fullcalendar/react'
import '@fullcalendar/react/skeleton.css'
import './calendar-theme/theme.css'
import './calendar-theme/palette.css'
import { EventCalendar } from './calendar-theme/EventCalendar'

export function App() {
  const ref = useRef<CalendarRef>(null)
  return <EventCalendar ref={ref} initialView="dayGridMonth" events={[{ title: 'Meeting', start: '2026-12-04' }]} />
}
EOF
echo "declare module '*.css'" > src/css.d.ts
./node_modules/.bin/tsc -p .
echo "ok: the React + Classic fork type-checks"

# 5. @fullcalendar/theme-fork itself: each entry point imports in Node, type-checks, and bundles for a
# browser, from the packed package
echo "== @fullcalendar/theme-fork"
dir="$WORK/app-theme-fork"
mkdir -p "$dir"
node -e "
  const [file, packed, tools] = process.argv.slice(1)
  require('fs').writeFileSync(file, JSON.stringify({
    name: 'app', private: true, type: 'module',
    dependencies: { '@fullcalendar/theme-fork': 'file:' + packed, ...JSON.parse(tools) },
  }))
" "$dir/package.json" "$(tarball @fullcalendar/theme-fork)" "$(installed "$TOOLS" typescript)"
(cd "$dir" && "$PNPM" install --offline --store-dir "$PNPM_STORE" > install.log 2>&1) || { cat "$dir/install.log"; exit 1; }
cd "$dir"
cat > forks.mts <<'EOF'
import { forkTheme as react, listThemes } from '@fullcalendar/theme-fork/react'
import { forkTheme as preact } from '@fullcalendar/theme-fork/preact'
import { forkTheme as vanilla } from '@fullcalendar/theme-fork/vanilla'
import { forkTheme as vue3 } from '@fullcalendar/theme-fork/vue3'
import { forkTheme as angular } from '@fullcalendar/theme-fork/angular'
import { forkTheme as webComponent } from '@fullcalendar/theme-fork/web-component'
import { type ForkOptions, generateThemeFork, THEME_NAMES } from '@fullcalendar/theme-fork'

const options: ForkOptions = { theme: 'classic', styling: 'css', colorScheme: 'class', darkClass: 'dark', scheduler: false }
const counts = [react, preact, vanilla, vue3, angular].map((fork) => Object.keys(fork(options).files).length)
counts.push(Object.keys(webComponent({ theme: 'classic', paletteOnly: true }).files).length)
console.log(listThemes().themes.length === THEME_NAMES.length && typeof generateThemeFork === 'function' ? counts.join(',') : 'FAIL')
EOF
result="$(node forks.mts)"
if [ "$result" != "3,3,3,3,4,1" ]; then
  echo "FAIL: the entry points forked $result files"
  exit 1
fi
echo "ok: every entry point forks in Node"
echo '{ "compilerOptions": { "target": "es2022", "module": "nodenext", "strict": true, "noEmit": true, "types": [] }, "include": ["forks.mts"] }' > tsconfig.json
./node_modules/.bin/tsc -p .
echo "ok: their types resolve (nodenext)"
"$ROOT/standard/packages/theme-fork/node_modules/.bin/esbuild" forks.mts --bundle --platform=browser --format=esm \
  --outfile=bundle.js --log-level=warning
if grep -q '"node:' bundle.js; then
  echo "FAIL: the browser bundle imports Node's modules"
  exit 1
fi
echo "ok: they bundle for a browser ($(wc -c < bundle.js | tr -d ' ') bytes, all six)"
cd "$WORK"

echo "All passed"
