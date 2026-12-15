#!/usr/bin/env bash
# Deploy the Laravel backend on the production server.
#
# Run ON the server as the "ubuntu" user:
#   bash /var/www/html/creativals-os/scripts/deploy-backend.sh
# or from a workstation:
#   ssh oracle-vm 'bash /var/www/html/creativals-os/scripts/deploy-backend.sh'
#
# Safe by design: fast-forward pull only, additive `migrate --force` only.
# It never runs migrate:fresh / refresh / reset / db:wipe or any seeder.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/html/creativals-os}"
BRANCH="${BRANCH:-main}"

cd "$APP_DIR"

before="$(git rev-parse HEAD)"
git fetch --quiet origin "$BRANCH"
git merge --ff-only "origin/$BRANCH"
after="$(git rev-parse HEAD)"
echo "Code: ${before:0:7} -> ${after:0:7}"

cd backend

# Install PHP packages only when the lock file changed (the server has 1 GB RAM).
if [ "$before" != "$after" ] && ! git diff --quiet "$before" "$after" -- composer.lock; then
    echo "composer.lock changed: installing packages"
    COMPOSER_MEMORY_LIMIT=-1 composer install --no-dev --optimize-autoloader --no-interaction --no-progress
fi

php artisan migrate --force

php artisan config:cache
php artisan route:cache
php artisan view:clear

# Keep everything writable by the web server (Apache runs as www-data).
chgrp -R www-data storage bootstrap/cache 2>/dev/null || true
chmod -R g+rwX storage bootstrap/cache 2>/dev/null || true

# Queue workers hold old code in memory; restart them under Supervisor.
sudo -n supervisorctl restart 'creativals-worker:*' >/dev/null && echo "Queue worker restarted"

HEALTH_URL="${HEALTH_URL:-https://140.245.231.188.nip.io/api/v1/health}"
code="$(curl -s -o /dev/null -w '%{http_code}' -m 20 "$HEALTH_URL" || true)"
echo "Health check: ${code:-failed}"
echo "Deployed ${after:0:7}"
[ "$code" = "200" ]
