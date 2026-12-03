# 靜態網站：用 Caddy 提供 docs/（Railway 會注入 PORT）
FROM caddy:2-alpine
COPY docs /srv
COPY Caddyfile /etc/caddy/Caddyfile
