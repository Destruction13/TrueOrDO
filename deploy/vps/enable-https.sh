#!/usr/bin/env bash
set -Eeuo pipefail
mode=${1:-preview}
source_dir=${2:?Source directory required}
ip=${PARTYCHAOS_VPS_IP:?Set PARTYCHAOS_VPS_IP}
preview=${PARTYCHAOS_PREVIEW_HOST:?Set PARTYCHAOS_PREVIEW_HOST}
[[ "$preview" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]+$ ]] || exit 2
if [[ "$mode" == preview ]]; then
    cert_name=partyhouse-preview
    domains=("$preview")
elif [[ "$mode" == domain ]]; then
    cert_name=partychaos
    domains=(partychaos.ru www.partychaos.ru)
else
    echo 'Usage: enable-https.sh preview|domain SOURCE_DIR' >&2
    exit 2
fi
args=()
for domain in "${domains[@]}"; do
    [[ "$(dig +short A "$domain" | tail -1)" == "$ip" ]] || {
        echo "DNS for $domain must point to $ip first." >&2
        exit 1
    }
    ipv6=$(dig +short AAAA "$domain")
    [[ -z "$ipv6" ]] || { echo "Check or remove the AAAA record for $domain first." >&2; exit 1; }
    args+=(-d "$domain")
done
install -d -m 755 /var/www/letsencrypt/.well-known/acme-challenge
certbot certonly --webroot -w /var/www/letsencrypt \
    --non-interactive --agree-tos --register-unsafely-without-email \
    --cert-name "$cert_name" "${args[@]}"
python3 "$source_dir/deploy/vps/configure-nginx.py"
