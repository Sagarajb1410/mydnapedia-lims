#!/usr/bin/env bash
# Sets up the live MyDNAPedia LIMS on a Linux server so that it runs all the
# time: it starts by itself when the server boots, restarts by itself if it
# ever stops, and keeps running after everyone logs out.
#
# Works on Ubuntu / Debian and on RHEL / Rocky / AlmaLinux / CentOS Stream.
# Run it from inside the unzipped LIMS folder:
#
#   sudo bash deploy/setup-server.sh                       (asks the questions)
#   sudo bash deploy/setup-server.sh admin.mydnapedia.org:8080
#   sudo bash deploy/setup-server.sh lims.mydnapedia.org   (https on 443)
#
# The address can be:
#   name:port or IP:port   plain http on that port, e.g. admin.mydnapedia.org:8080
#   IP alone               plain http on port 80, e.g. 10.20.30.2
#   name alone             https on 443 with a free certificate that renews itself
#                          (the name's DNS must already point to this server and
#                          ports 80 and 443 must be open to the internet)
#
# Optional 2nd and 3rd arguments: admin email, S3 backup bucket.
# Running it again is safe: it keeps the data and remembers the answers.
set -euo pipefail

APP=/opt/mydnapedia-lims
DATA=/var/lib/mydnapedia-lims
ENVF=/etc/mydnapedia-lims.env
SRC="$(cd "$(dirname "$0")/.." && pwd)"

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m%s\033[0m\n\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "Run this with sudo:  sudo bash deploy/setup-server.sh"
[ -f "$SRC/src/server.js" ] || fail "Run this from inside the unzipped LIMS folder."
command -v systemctl >/dev/null || fail "This server has no systemd, so the LIMS cannot be kept running by it."

# Earlier answers, if this was run before.
saved() { [ -f "$ENVF" ] && sed -n "s/^$1=//p" "$ENVF" | head -1 || true; }
OLD_ADDR="$(saved LIMS_ADDRESS)"
ADDR="${1:-}"
ADMIN_EMAIL="${2:-$(saved FIRST_ADMIN_EMAIL)}"
BUCKET="${3:-$(saved BACKUP_BUCKET)}"

if [ -z "$ADDR" ]; then
  echo
  echo "Which address will people type to open the LIMS?"
  echo "  For example  admin.mydnapedia.org:8080   or   10.20.30.2   or   lims.mydnapedia.org"
  if [ -n "$OLD_ADDR" ]; then
    read -r -p "Address [$OLD_ADDR]: " ADDR; ADDR="${ADDR:-$OLD_ADDR}"
  else
    read -r -p "Address: " ADDR
  fi
fi
ADDR="$(echo "$ADDR" | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##; s/[[:space:]]//g')"
[ -n "$ADDR" ] || fail "An address is needed, for example admin.mydnapedia.org:8080"

HOSTPART="${ADDR%%:*}"
PORTPART=""
[[ "$ADDR" == *:* ]] && PORTPART="${ADDR##*:}"
[[ "$HOSTPART" =~ ^([a-z0-9-]+\.)+[a-z0-9-]+$ ]] || fail "\"$ADDR\" does not look like an address such as admin.mydnapedia.org:8080"
if [ -n "$PORTPART" ]; then
  [[ "$PORTPART" =~ ^[0-9]{1,5}$ ]] && [ "$PORTPART" -ge 1 ] && [ "$PORTPART" -le 65535 ] || fail "\"$PORTPART\" is not a port number."
fi
IS_IP=0; [[ "$HOSTPART" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] && IS_IP=1

if [ -n "$PORTPART" ] || [ "$IS_IP" = 1 ]; then
  MODE=http; WEBPORT="${PORTPART:-80}"
  URL="http://$HOSTPART$([ "$WEBPORT" = 80 ] || echo ":$WEBPORT")"
else
  MODE=https; WEBPORT=443; URL="https://$HOSTPART"
fi
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@mydnapedia.org}"
INTERNAL_PORT=3000

echo
echo "  Address:   $URL"
echo "  Program:   $APP"
echo "  Data:      $DATA   (database, reports, nightly backups)"
if [ "$MODE" = http ]; then
  echo
  echo "  Note: plain http is not encrypted. That is fine inside the office or a VPN."
  echo "  If people reach it over the open internet, switch to https later by running"
  echo "  this again with just the name, e.g.  sudo bash deploy/setup-server.sh $HOSTPART"
fi

# Which package manager.
if command -v apt-get >/dev/null; then PM=apt
elif command -v dnf >/dev/null; then PM=dnf
elif command -v yum >/dev/null; then PM=yum
else fail "This script knows Ubuntu/Debian (apt) and RHEL/Rocky/Alma (dnf). Install Node.js 22 and Caddy by hand, then run it again."
fi

# Is the web port free? (The test copy started by hand often still holds it.)
port_owner() { ss -ltnpH "( sport = :$1 )" 2>/dev/null | sed -nE 's/.*users:\(\("([^"]+)".*/\1/p' | head -1; }
if command -v ss >/dev/null; then
  OWNER="$(port_owner "$WEBPORT")"
  if [ -n "$OWNER" ] && [ "$OWNER" != caddy ]; then
    ss -ltnp "( sport = :$WEBPORT )" || true
    fail "Port $WEBPORT is already used by \"$OWNER\" (above). Stop that program first (for example the LIMS test copy started by hand), then run this again."
  fi
  OWNER="$(port_owner "$INTERNAL_PORT")"
  if [ -n "$OWNER" ] && ! systemctl is-active --quiet mydnapedia-lims; then
    fail "Port $INTERNAL_PORT is already used by \"$OWNER\". Stop that program first (for example the LIMS test copy started by hand), then run this again."
  fi
fi

say "1/6 System updates and tools"
if [ "$PM" = apt ]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https rsync unattended-upgrades iproute2 cron
else
  $PM install -y curl ca-certificates rsync iproute cronie tar gzip
  $PM install -y dnf-plugins-core 2>/dev/null || true
  systemctl enable --now crond 2>/dev/null || true
fi

say "2/6 Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  if [ "$PM" = apt ]; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y nodejs
  else
    curl -fsSL https://rpm.nodesource.com/setup_22.x | bash -
    $PM install -y nodejs
  fi
fi
NODE="$(command -v node)"
"$NODE" -e 'const [a,b]=process.versions.node.split(".").map(Number); if (a<22||(a===22&&b<13)) process.exit(1)' \
  || fail "Node.js $("$NODE" --version) is too old; the LIMS needs 22.13 or newer."
echo "Node.js $("$NODE" --version) at $NODE"

say "3/6 Caddy (the web front door)"
if ! command -v caddy >/dev/null; then
  if [ "$PM" = apt ]; then
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y
    apt-get install -y caddy
  else
    $PM copr enable -y @caddy/caddy 2>/dev/null || true
    $PM install -y caddy
  fi
fi
caddy version

say "4/6 The LIMS"
id lims >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin lims
mkdir -p "$APP" "$DATA"
if [ "$SRC" != "$APP" ]; then
  rsync -a --delete --exclude data --exclude data-own --exclude demo-data "$SRC/" "$APP/"
fi
chown -R root:root "$APP"
chown -R lims:lims "$DATA"
chmod 700 "$DATA"
cat > "$ENVF" <<ENV
LIMS_ADDRESS=$ADDR
LIMS_STAGE=live
HOST=127.0.0.1
PORT=$INTERNAL_PORT
DATA_DIR=$DATA
STORAGE=local
BACKUP_BUCKET=$BUCKET
FIRST_ADMIN_EMAIL=$ADMIN_EMAIL
PUBLIC_URL=$URL
SECURE_COOKIES=$([ "$MODE" = https ] && echo 1 || echo 0)
NIGHTLY_BACKUP=0
ENV
chmod 640 "$ENVF"
sed "s#/usr/bin/node#$NODE#" "$APP/deploy/mydnapedia-lims.service" > /etc/systemd/system/mydnapedia-lims.service
systemctl daemon-reload
systemctl enable mydnapedia-lims >/dev/null
systemctl restart mydnapedia-lims

say "5/6 Web address and firewall"
if [ "$MODE" = https ]; then
  sed "s/{DOMAIN}/$HOSTPART/" "$APP/deploy/Caddyfile" > /etc/caddy/Caddyfile
else
  sed "s/{DOMAIN}/http:\/\/:$WEBPORT/" "$APP/deploy/Caddyfile" > /etc/caddy/Caddyfile
fi
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || { caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; fail "The web front door settings did not check out (above)."; }
systemctl enable caddy >/dev/null
systemctl restart caddy

open_port() {
  if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
    ufw allow "$1/tcp" >/dev/null
  elif command -v firewall-cmd >/dev/null && systemctl is-active --quiet firewalld; then
    firewall-cmd --permanent --add-port="$1/tcp" >/dev/null && firewall-cmd --reload >/dev/null
  fi
}
if [ "$MODE" = https ]; then open_port 80; open_port 443; else open_port "$WEBPORT"; fi
if command -v getenforce >/dev/null && [ "$(getenforce)" = Enforcing ] && command -v semanage >/dev/null; then
  semanage port -a -t http_port_t -p tcp "$WEBPORT" 2>/dev/null || true
fi

say "6/6 Nightly backup at 01:30"
timedatectl set-timezone Asia/Kolkata 2>/dev/null || true
cat > /etc/cron.d/mydnapedia-lims-backup <<CRON
30 1 * * * root bash $APP/deploy/backup.sh >> /var/log/mydnapedia-lims-backup.log 2>&1
CRON
if [ -n "$BUCKET" ] && ! command -v aws >/dev/null; then
  if command -v snap >/dev/null; then snap install aws-cli --classic; else echo "For S3 backups, install the AWS CLI (aws) as well."; fi
fi

# Check that it answers.
OK=0
for _ in $(seq 1 20); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$INTERNAL_PORT/login"; then OK=1; break; fi
  sleep 1
done
echo
if [ "$OK" = 1 ]; then
  printf '\033[1;32mDone. The LIMS is running at  %s/login\033[0m\n' "$URL"
  echo "It starts by itself when the server boots and restarts by itself if it stops."
else
  echo "The LIMS did not answer yet. Its last messages:"
  journalctl -u mydnapedia-lims -n 30 --no-pager || true
fi
if [ -f "$DATA/FIRST-SIGN-IN.txt" ]; then echo; cat "$DATA/FIRST-SIGN-IN.txt"; fi
if [ "$MODE" = http ] && [ "$WEBPORT" != 80 ]; then
  echo
  echo "If it opens on the server but not from other computers, ask IT to allow port $WEBPORT"
  echo "in the cloud / data-centre firewall (security group) as well."
fi
if [ -n "$BUCKET" ]; then echo; echo "For backups to S3, run: sudo aws configure   (paste the backup access key, region ap-south-1)"; fi
echo
echo "Useful commands:  sudo systemctl status mydnapedia-lims    sudo journalctl -u mydnapedia-lims -n 50"
