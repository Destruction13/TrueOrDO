#!/usr/bin/env python3
"""Configure only PartyHouse's virtual hosts; keep the other VPS sites intact."""
from pathlib import Path
import argparse
import gzip
import hashlib
import os
import re
import subprocess

PREVIEW = os.environ.get("PARTYCHAOS_PREVIEW_HOST", "")
if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9.-]+", PREVIEW):
    raise SystemExit("Set PARTYCHAOS_PREVIEW_HOST to the review hostname")
PRIMARY = "partychaos.ru"
TARGET = Path("/etc/nginx/sites-available/partyhouse")
LINK = Path("/etc/nginx/sites-enabled/partyhouse")
SNIPPET = Path("/etc/nginx/snippets/partyhouse-proxy.inc")
STATIC = Path("/opt/partyhouse/static")

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--source-dir", type=Path, default=Path(__file__).resolve().parents[2])
args = parser.parse_args()
dist = args.source_dir / "client/dist"
if not (dist / "index.html").is_file():
    raise SystemExit(f"Client distribution not found: {dist}")


def publish_immutable(source, target):
    """Retain hashed resources so tabs from older releases can still load them."""
    if source.is_symlink():
        raise RuntimeError(f"Unexpected symlink: {source}")
    data = source.read_bytes()
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        if hashlib.sha256(target.read_bytes()).digest() != hashlib.sha256(data).digest():
            raise RuntimeError(f"Immutable asset name collision: {target}")
    else:
        temporary = target.with_name(target.name + ".tmp")
        temporary.write_bytes(data)
        temporary.chmod(0o644)
        temporary.replace(target)
    zipped = target.with_name(target.name + ".gz")
    if target.suffix in {".js", ".css", ".svg", ".json"} and len(data) > 1024 and not zipped.exists():
        compressed = gzip.compress(data, compresslevel=6, mtime=0)
        if len(compressed) < len(data):
            temporary = zipped.with_name(zipped.name + ".tmp")
            temporary.write_bytes(compressed)
            temporary.chmod(0o644)
            temporary.replace(zipped)


asset_dirs = sorted(Path("/opt/partyhouse/releases").glob("*/source/client/dist/assets"))
asset_dirs.append(dist / "assets")
for directory in asset_dirs:
    for source in sorted(directory.rglob("*")):
        if source.is_file():
            publish_immutable(source, STATIC / "assets" / source.relative_to(directory))

# Current releases include these in dist; the first performance hotfix stages
# the identical files here without rebuilding the running application.
font_dir = dist / "fonts/site"
if font_dir.is_dir():
    for source in sorted(font_dir.rglob("*")):
        if source.is_file():
            publish_immutable(source, STATIC / "fonts/site" / source.relative_to(font_dir))
font_css = "/fonts/site/site-fonts-cc490eb595607d10.css"
if not (STATIC / font_css.lstrip("/")).is_file():
    raise SystemExit("Self-hosted site fonts must be staged before configuring Nginx")

GOOGLE_FONTS = "https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700&family=Oswald:wght@400;500&family=Roboto+Condensed:wght@400;500;700&family=Space+Grotesk:wght@400;500;600&display=swap"

proxy = """client_max_body_size 12m;
server_tokens off;
access_log /var/log/nginx/partyhouse.access.log partyhouse_performance;
error_log /var/log/nginx/partyhouse.error.log warn;
gzip on;
gzip_vary on;
gzip_proxied any;
gzip_comp_level 6;
gzip_min_length 1024;
gzip_types text/plain text/css application/javascript application/json application/wasm image/svg+xml;
gzip_static on;
location ^~ /.well-known/acme-challenge/ {
    root /var/www/letsencrypt;
    default_type text/plain;
    try_files $uri =404;
}
location ~ (^|/)\\. { deny all; }
location /assets/ {
    root /opt/partyhouse/static;
    try_files $uri =404;
    add_header Cache-Control "public, max-age=31536000, immutable";
}
location /fonts/site/ {
    root /opt/partyhouse/static;
    try_files $uri =404;
    add_header Cache-Control "public, max-age=31536000, immutable";
}
location / {
    proxy_pass http://127.0.0.1:3012;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Accept-Encoding "";
    # HTML is rewritten below; an old upstream ETag must not keep the external
    # font URL alive through 304 responses. Media can still revalidate normally.
    proxy_set_header If-None-Match $partyhouse_if_none_match;
    proxy_set_header If-Modified-Since $partyhouse_if_modified_since;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $partyhouse_upgrade;
    proxy_hide_header Cache-Control;
    add_header Cache-Control $partyhouse_cache_control always;
    sub_filter_once on;
    sub_filter 'GOOGLE_FONTS_URL' 'LOCAL_FONTS_URL';
    sub_filter '<link rel="preconnect" href="https://fonts.googleapis.com" />' '';
    sub_filter '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />' '';
    proxy_read_timeout 75s;
    proxy_send_timeout 75s;
}
"""
proxy = proxy.replace("GOOGLE_FONTS_URL", GOOGLE_FONTS).replace("LOCAL_FONTS_URL", font_css)

config = """map $http_upgrade $partyhouse_upgrade { default upgrade; '' close; }
map $uri $partyhouse_cache_control {
    ~^/api(?:/|$) "no-store";
    default "no-cache";
}
map $uri $partyhouse_if_none_match {
    default "";
    ~*\\.(?:png|jpe?g|webp|svg|ico|mp3|mp4|ogg|woff2?|ttf)$ $http_if_none_match;
}
map $uri $partyhouse_if_modified_since {
    default "";
    ~*\\.(?:png|jpe?g|webp|svg|ico|mp3|mp4|ogg|woff2?|ttf)$ $http_if_modified_since;
}
log_format partyhouse_performance '$remote_addr - $remote_user [$time_local] "$request" '
    '$status $body_bytes_sent "$http_referer" "$http_user_agent" '
    'rt=$request_time urt=$upstream_response_time gzip=$gzip_ratio';
"""
for names, cert_name, canonical in [
    ([PRIMARY, "www." + PRIMARY], "partychaos", PRIMARY),
    ([PREVIEW], "partyhouse-preview", PREVIEW),
]:
    hosts = " ".join(names)
    cert = Path("/etc/letsencrypt/live") / cert_name
    has_tls = (cert / "fullchain.pem").is_file()
    config += f"server {{\n    listen 80;\n    listen [::]:80;\n    server_name {hosts};\n"
    if has_tls:
        config += f"""    location ^~ /.well-known/acme-challenge/ {{
        root /var/www/letsencrypt;
        default_type text/plain;
        try_files $uri =404;
    }}
    location / {{ return 301 https://{canonical}$request_uri; }}
"""
    else:
        config += "    include /etc/nginx/snippets/partyhouse-proxy.inc;\n"
    config += "}\n"
    if has_tls:
        config += f"""server {{
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name {hosts};
    ssl_certificate {cert}/fullchain.pem;
    ssl_certificate_key {cert}/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_tickets off;
"""
        if len(names) > 1:
            config += f"    if ($host = www.{PRIMARY}) {{ return 301 https://{PRIMARY}$request_uri; }}\n"
        config += "    include /etc/nginx/snippets/partyhouse-proxy.inc;\n}\n"

previous = TARGET.read_bytes() if TARGET.exists() else None
previous_snippet = SNIPPET.read_bytes() if SNIPPET.exists() else None
try:
    SNIPPET.write_text(proxy)
    TARGET.write_text(config)
    if not LINK.exists():
        LINK.symlink_to(TARGET)
    subprocess.run(["nginx", "-t"], check=True)
    subprocess.run(["systemctl", "reload", "nginx"], check=True)
except BaseException:
    if previous is None:
        LINK.unlink(missing_ok=True)
        TARGET.unlink(missing_ok=True)
    else:
        TARGET.write_bytes(previous)
    if previous_snippet is None:
        SNIPPET.unlink(missing_ok=True)
    else:
        SNIPPET.write_bytes(previous_snippet)
    raise
print("PartyHouse Nginx configuration is active.")
