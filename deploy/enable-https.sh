#!/usr/bin/env bash
# Moves the live site to https://riderzpro.com. Run on the server, once, after the domain's DNS points
# here:   bash deploy/enable-https.sh owner@example.com
# Running it accepts Let's Encrypt's terms of service; the email gets certificate expiry notices.
# It checks DNS first, gets the certificate, switches nginx (and back if its test fails), sets the
# site address, then prints the rebuild command. The certificate renews itself.
set -euo pipefail
EMAIL="${1:?Give the email for certificate notices}"
DOMAIN=riderzpro.com
cd "$(dirname "$0")/.."

HERE=$(curl -fsS --max-time 10 https://checkip.amazonaws.com | tr -d '[:space:]')
for name in "$DOMAIN" "www.$DOMAIN"; do
  AT=$(getent ahostsv4 "$name" | awk '{print $1}' | sort -u | tr '\n' ' ')
  [ "$AT" = "$HERE " ] || { echo "STOP: $name points to ${AT:-nothing}, not to this server ($HERE). Nothing was changed."; exit 1; }
done

command -v certbot >/dev/null || { sudo apt-get update -q; sudo apt-get install -y -q certbot; }
sudo mkdir -p /var/www/letsencrypt
sudo certbot certonly --webroot -w /var/www/letsencrypt -d "$DOMAIN" -d "www.$DOMAIN" \
  --non-interactive --agree-tos -m "$EMAIL" --deploy-hook "systemctl reload nginx"

SITE=/etc/nginx/sites-available/riderzpro
sudo cp "$SITE" "$HOME/nginx-riderzpro.before-https"
sudo cp deploy/nginx/riderzpro-https.conf "$SITE"
if ! sudo nginx -t; then
  sudo cp "$HOME/nginx-riderzpro.before-https" "$SITE"
  echo "STOP: nginx refused the https settings; the old ones are back."
  exit 1
fi
sudo systemctl reload nginx

cp .env "$HOME/env.before-https" && chmod 600 "$HOME/env.before-https"
sed -i "s#^NEXT_PUBLIC_SITE_URL=.*#NEXT_PUBLIC_SITE_URL=https://$DOMAIN#" .env
echo "https is on. The site address is built into the pages, so rebuild now:"
echo "  nohup ~/deploy-main.sh >> ~/deploy-main.log 2>&1 < /dev/null &"
