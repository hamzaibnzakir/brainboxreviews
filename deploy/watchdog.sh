#!/bin/sh
# Restarts the app when it stops answering. Docker restarts a container that exits, but not one that hangs.
# Cron (as root):  */2 * * * * /opt/brainboxreviews/deploy/watchdog.sh >> /var/log/brainbox-watchdog.log 2>&1
# Prints only when something is wrong. `sh watchdog.sh status` shows the current state.
set -u
URL="${HEALTH_URL:-http://127.0.0.1:3310/healthz}"
APP="${APP_CONTAINER:-brainbox-app-1}"
DB="${DB_CONTAINER:-brainbox-db-1}"
STATE="${STATE_DIR:-/run/brainbox-watchdog}"
FAILS_BEFORE_RESTART=3
MIN_BETWEEN_RESTARTS=1800
mkdir -p "$STATE"

say() { echo "$(date -Is) $*"; }
body=$(curl -s -m 10 "$URL" 2>/dev/null) || body=""
[ "${1:-}" = status ] && { say "health: ${body:-no answer}"; exit 0; }

problem=""
case "$body" in
  *'"ok":true'*) case "$body" in *'"jobs":"late"'*) problem="background jobs are hanging" ;; esac ;;
  *'"ok":false'*) problem="the database can't be reached" ;;
  *)
    # Our way to the app may be closed while the app is fine. Docker checks it from the inside.
    if [ "$(docker inspect -f '{{.State.Health.Status}}' "$APP" 2>/dev/null)" = healthy ]; then
      say "WARNING: no answer on $URL, but Docker says the app is healthy. Not restarting."
      exit 0
    fi
    problem="no answer from the app" ;;
esac
# Restarting doesn't help here (the email account needs a person), so only write it down.
case "$body" in *'"email":"paused"'*) say "WARNING: sending is paused, the email service refuses our account. See: docker logs $APP | grep PAUSED" ;; esac

if [ -z "$problem" ]; then
  [ -f "$STATE/fails" ] && say "ok again"
  rm -f "$STATE/fails"
  exit 0
fi
fails=$(( $(cat "$STATE/fails" 2>/dev/null || echo 0) + 1 ))
echo "$fails" > "$STATE/fails"
say "problem $fails/$FAILS_BEFORE_RESTART: $problem"
[ "$fails" -lt "$FAILS_BEFORE_RESTART" ] && exit 0
last=$(cat "$STATE/last-restart" 2>/dev/null || echo 0)
now=$(date +%s)
[ $(( now - last )) -lt "$MIN_BETWEEN_RESTARTS" ] && { say "already restarted less than 30 minutes ago, leaving it for a person"; exit 0; }
echo "$now" > "$STATE/last-restart"
rm -f "$STATE/fails"
if [ "$(docker inspect -f '{{.State.Health.Status}}' "$DB" 2>/dev/null)" != healthy ]; then
  say "restarting $DB"; docker restart -t 30 "$DB" >/dev/null
fi
say "restarting $APP"
docker restart -t 30 "$APP" >/dev/null && say "restarted"
