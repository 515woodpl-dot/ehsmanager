#!/bin/bash
# Zero-downtime deploy: the new version is built in .next-build while the
# live site keeps running from .next. Only a successful build is swapped in,
# so a failed build never takes the site down. The previous build is kept in
# .next-prev for a quick rollback:  bash deploy.sh --rollback

set -u

# The app runs under PM2 as the limited "webapps" user (see /usr/local/bin/apps). Before
# that move it ran in root's PM2, so restart it wherever it is running. The build output
# (.next) must belong to webapps so Next.js can write its cache.
restart_app() {
  if [ -x /usr/local/bin/apps ] && /usr/local/bin/apps describe studio-manager >/dev/null 2>&1; then
    chown -R webapps:webapps .next
    /usr/local/bin/apps restart studio-manager
  else
    pm2 restart studio-manager
  fi
}

# Everything runs inside main(), so bash reads the whole file before the
# git reset below replaces it with the new version.
main() {
  APP=/var/www/ehsmanager
  cd "$APP" || exit 1

  # Plain, non-interactive build: no Next.js telemetry, upgrade prompts or AI-agent hooks.
  export NEXT_TELEMETRY_DISABLED=1
  export CI=1

  if [ "${1:-}" = "--rollback" ]; then
    [ -f .next-prev/BUILD_ID ] || { echo "❌ No previous build to roll back to."; exit 1; }
    echo "⏪ Rolling back to the previous build..."
    mv .next .next-failed && mv .next-prev .next && mv .next-failed .next-prev
    restart_app
    echo "✅ Rolled back. (Run deploy.sh again to return to the newest version.)"
    exit 0
  fi

  echo "🚀 EHS Studio Manager — Deploying..."

  echo "📥 Pulling latest code..."
  git fetch origin || { echo "❌ Could not reach GitHub. Nothing changed."; exit 1; }
  git reset --hard origin/main

  echo "📦 Installing dependencies..."
  npm install --legacy-peer-deps --no-audit --no-fund || { echo "❌ npm install failed. The live site is unchanged."; exit 1; }
  # Installed packages must be exactly the ones in the committed package-lock.json (what
  # "npm ci" guarantees, without deleting node_modules under the running site). Only the
  # app's own version number may differ.
  if ! node -e '
    const strip = lock => { const copy = JSON.parse(JSON.stringify(lock)); delete copy.version; if (copy.packages && copy.packages[""]) delete copy.packages[""].version; return JSON.stringify(copy) }
    const committed = JSON.parse(require("child_process").execSync("git show HEAD:package-lock.json"))
    process.exit(strip(committed) === strip(require("./package-lock.json")) ? 0 : 1)'; then
    git checkout -- package-lock.json
    echo "❌ package-lock.json does not match package.json. Run npm install locally, commit package-lock.json and push. The live site is unchanged."
    exit 1
  fi
  git checkout -- package-lock.json 2>/dev/null || true

  echo "🔨 Building (the live site stays up meanwhile)..."
  rm -rf .next-build
  if ! NEXT_DIST_DIR=.next-build npm run build; then
    echo "❌ Build failed. The live site is unchanged — check the errors above."
    rm -rf .next-build
    exit 1
  fi
  [ -f .next-build/BUILD_ID ] || { echo "❌ Build produced no BUILD_ID. The live site is unchanged."; exit 1; }

  echo "🔁 Switching to the new build..."
  rm -rf .next-prev
  [ -d .next ] && mv .next .next-prev
  mv .next-build .next
  restart_app

  echo "✅ Done! $(git log --oneline -1) is live at https://manager.elliesheartstrings.com"
}

main "$@"
exit $?
