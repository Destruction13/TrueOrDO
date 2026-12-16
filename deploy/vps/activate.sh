#!/usr/bin/env bash
set -Eeuo pipefail
preview=${PARTYCHAOS_PREVIEW_HOST:?Set PARTYCHAOS_PREVIEW_HOST}
[[ "$preview" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]+$ ]] || exit 2
release=${1:?Release ID required}
[[ "$release" =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || exit 2
base=/opt/partyhouse
stage="$base/releases/$release"
source_dir="$stage/source"
trap 'result=$?; printf "%s\n" "$result" > "$stage/activation.exit"' EXIT
exec 9>/var/lock/partyhouse-deploy.lock
flock -w 60 9
test ! -d "$source_dir"
install -d -m 755 "$source_dir"
tar -xzf "$stage/source.tar.gz" -C "$source_dir" --no-same-owner
(cd "$source_dir" && sha256sum --check --quiet "$stage/files.sha256")
install -d -m 700 "$base/backups"
install -d -m 755 -o 1000 -g 1000 "$base/data" "$base/uploads" "$base/uploads/avatars" "$base/bugs"
if [[ ! -e "$base/runtime.env" ]]; then
    umask 077
    {
        echo NODE_ENV=production
        echo PORT=3001
        echo DATABASE_URL=file:/data/site.db
        echo CLIENT_ORIGIN=https://"$preview"
        echo APP_BASE_URL=https://"$preview"
        printf 'SESSION_SECRET=%s\n' "$(openssl rand -hex 48)"
    } > "$base/runtime.env"
fi
printf 'PARTYHOUSE_RELEASE=%s\nPARTYHOUSE_SOURCE_DIR=%s\n' "$release" "$source_dir" > "$stage/release.env"
compose=(docker compose --env-file "$stage/release.env" -f "$source_dir/deploy/vps/compose.yaml")
"${compose[@]}" config --quiet
"${compose[@]}" build
if [[ -s "$base/data/site.db" ]]; then
    python3 - "$base/data/site.db" "$base/backups/$release.db" <<'PY'
import sqlite3, sys
with sqlite3.connect(sys.argv[1]) as source, sqlite3.connect(sys.argv[2]) as target:
    source.backup(target)
PY
fi
"${compose[@]}" run --rm --no-deps app sh -c '../node_modules/.bin/prisma migrate deploy --schema prisma/schema.prisma && node prisma/seed.js'
"${compose[@]}" up -d --wait --wait-timeout 90
curl --fail --silent --show-error --max-time 10 http://127.0.0.1:3012/api/health
python3 "$source_dir/deploy/vps/configure-nginx.py"
read -ra health_hosts <<< "${PARTYCHAOS_HEALTH_HOSTS:-}"
for host in "${health_hosts[@]}"; do
    [[ "$host" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]+$ ]] || exit 2
    curl --fail --silent --show-error --max-time 15 --resolve "$host:443:127.0.0.1" "https://$host/healthz"
done
if [[ -L "$base/current" ]]; then
    ln -sfn "$(readlink -f "$base/current")" "$base/previous"
fi
ln -sfn "$stage" "$base/current.next"
mv -Tf "$base/current.next" "$base/current"
printf '\nPublished PartyHouse release %s\n' "$release"
