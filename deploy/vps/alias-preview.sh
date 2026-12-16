#!/usr/bin/env bash
# Isolated, guest-playable review deployment. Run as root on the PartyChaos VPS.
set -Eeuo pipefail
base=/opt/partychaos-alias-preview
host=${ALIAS_PREVIEW_HOST:?Set ALIAS_PREVIEW_HOST}
[[ "$host" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]+$ ]] || exit 2
project=partychaos-alias-preview
upstream_port=3013
umask 077
install -d -m 755 "$base"
exec 9>"$base/deploy.lock"
flock -w 60 9

configure_tls() (
    local nginx_file="/etc/nginx/sites-available/$project"
    local enabled="/etc/nginx/sites-enabled/$project"
    local cert="/etc/letsencrypt/live/$project"
    local marker="# Managed by PartyChaos isolated Alias preview"
    local work
    work=$(mktemp -d "$base/nginx.XXXXXX")
    trap 'rm -f "$work/before" "$work/desired"; rmdir "$work"' EXIT
    if [[ -e "$nginx_file" ]]; then
        grep -Fxq "$marker" "$nginx_file" || { echo "Unrecognized preview vhost" >&2; return 1; }
        cp "$nginx_file" "$work/before"
    fi
    if [[ -e "$enabled" || -L "$enabled" ]]; then
        [[ -L "$enabled" && "$(readlink -f "$enabled")" == "$nginx_file" ]] || return 1
    fi
    restore_previous() {
        if [[ -e "$work/before" ]]; then
            install -m 644 "$work/before" "$nginx_file"
        else
            rm -f -- "$enabled" "$nginx_file"
        fi
        nginx -t && systemctl reload nginx
    }
    activate_config() {
        install -m 644 "$work/desired" "$nginx_file"
        if [[ ! -L "$enabled" ]]; then ln -s "$nginx_file" "$enabled"; fi
        if ! (nginx -t && systemctl reload nginx); then restore_previous; return 1; fi
    }
    local webroot=/var/www/letsencrypt
    install -d -m 755 "$webroot/.well-known/acme-challenge"
    cat > "$work/desired" <<CONF
$marker
server {
    listen 80;
    listen [::]:80;
    server_name $host;
    location ^~ /.well-known/acme-challenge/ { root $webroot; try_files \$uri =404; }
    location / { return 301 https://$host\$request_uri; }
}
CONF
    if [[ ! -s "$cert/fullchain.pem" ]]; then
        activate_config
        if ! certbot certonly --non-interactive --webroot -w "$webroot" --cert-name "$project" -d "$host" \
                --deploy-hook 'nginx -t && systemctl reload nginx'; then
            restore_previous; return 1
        fi
    fi
    cat >> "$work/desired" <<CONF
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name $host;
    ssl_certificate $cert/fullchain.pem;
    ssl_certificate_key $cert/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 12m;
    add_header X-Robots-Tag "noindex, noarchive" always;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header Upgrade \$http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 90s;
    location / { proxy_pass http://127.0.0.1:$upstream_port; }
}
CONF
    activate_config
)

activate_release() {
    local id=${1:-}
    [[ "$id" =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || return 2
    local stage="$base/releases/$id" source="$base/releases/$id/source"
    test -f "$stage/files.sha256" && test -f "$stage/source.tar.gz"
    if [[ ! -d "$source" ]]; then
        local unpack
        unpack=$(mktemp -d "$stage/unpacking.XXXXXX")
        tar --extract --gzip --file "$stage/source.tar.gz" --directory "$unpack" --no-same-owner
        (cd "$unpack" && sha256sum --check --quiet "$stage/files.sha256")
        mv -T "$unpack" "$source"
    fi
    (cd "$source" && sha256sum --check --quiet "$stage/files.sha256")
    install -d -o 1000 -g 1000 -m 750 "$base/data" "$base/uploads" "$base/bugs"
    if [[ ! -s "$base/runtime.env" ]]; then
        local temp_env
        temp_env=$(mktemp "$base/runtime.XXXXXX")
        {
            printf 'NODE_ENV=production\nPORT=3001\nDATABASE_URL=file:/data/preview.db\n'
            printf 'CLIENT_ORIGIN=https://%s\nAPP_BASE_URL=https://%s\n' "$host" "$host"
            printf 'SESSION_SECRET=%s\n' "$(openssl rand -hex 48)"
        } > "$temp_env"
        mv -T "$temp_env" "$base/runtime.env"
    fi
    docker build -t "$project:$id" -f "$source/deploy/vps/Dockerfile" "$source"
    if [[ -s "$base/data/preview.db" && ! -e "$stage/pre-release.db" ]]; then
        python3 - "$base/data/preview.db" "$stage/pre-release.db" <<'PY'
import sqlite3, sys
with sqlite3.connect(sys.argv[1]) as source, sqlite3.connect(sys.argv[2]) as backup:
    source.backup(backup)
PY
    fi
    local common=(--env-file "$base/runtime.env" --mount "type=bind,src=$base/data,dst=/data"
        --mount "type=bind,src=$base/uploads,dst=/app/server/uploads"
        --mount "type=bind,src=$base/bugs,dst=/app/docs/plan" --init --read-only
        --tmpfs /tmp:size=128m,mode=1777 --memory 1g --cpus 1.5 --pids-limit 256)
    docker run --rm "${common[@]}" "$project:$id" sh -ec \
        '../node_modules/.bin/prisma migrate deploy --schema prisma/schema.prisma && node prisma/seed.js'
    local previous
    previous=$(docker inspect -f '{{.Config.Image}}' "$project" 2>/dev/null || true)
    if [[ -n "$previous" ]]; then
        [[ "$previous" == "$project:"* ]] || { echo 'Unexpected container owner' >&2; return 1; }
        docker rm -f "$project" >/dev/null
    fi
    start_app() {
        docker run --detach --name "$project" --restart unless-stopped "${common[@]}" \
            --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 \
            -p "127.0.0.1:$upstream_port:3001" \
            --health-cmd "node -e \"fetch('http://127.0.0.1:3001/api/health').then(r=>process.exit(r.ok?0:1))\"" \
            --health-interval 30s --health-retries 3 --health-timeout 5s --health-start-period 20s "$1" >/dev/null
    }
    if ! (start_app "$project:$id" && curl -fsS --retry-all-errors --retry 15 --retry-delay 1 \
          --max-time 3 "http://127.0.0.1:$upstream_port/api/health" >/dev/null); then
        docker rm -f "$project" >/dev/null 2>&1 || true
        if [[ -n "$previous" ]]; then start_app "$previous"; fi
        return 1
    fi
    ln -sfn "$stage" "$base/current.next"
    mv -Tf "$base/current.next" "$base/current"
    printf 'Healthy preview release %s\n' "$id"
}

case "${1:-}" in
    tls) configure_tls ;;
    activate) activate_release "${2:-}" ;;
    *) echo 'Usage: alias-preview.sh tls | activate RELEASE_ID' >&2; exit 2 ;;
esac
