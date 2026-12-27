#!/usr/bin/env bash
# Checks who the web server answers, using real containers on a "home" and an
# "outside" network. Needs Docker and jq.
set -uo pipefail
cd "$(dirname "$0")"

image=${NGINX_IMAGE:-nginx:alpine}
id=fin-man-nginx-test-$$
failed=0

cleanup() {
  docker rm -f "$id-web" "$id-backend" >/dev/null 2>&1
  docker network rm "$id-home" "$id-outside" >/dev/null 2>&1
  rm -f "$stub"
}
stub=$(mktemp)
trap cleanup EXIT

check() { # description, expected, actual
  if [[ $3 == "$2" ]]; then
    echo "  ok    $1"
  else
    echo "  FAIL  $1: expected '$2', got '$3'"
    failed=1
  fi
}

# Stands in for the API and says what it was asked.
cat >"$stub" <<'CONF'
server {
  listen 3000;
  location / { return 200 "$request_method $request_uri"; }
}
CONF
chmod 644 "$stub"

set -e
docker network create --subnet 172.31.250.0/24 "$id-home" >/dev/null
# A range reserved for examples, so it counts as an internet address.
docker network create --subnet 203.0.113.0/24 "$id-outside" >/dev/null
docker run -d --name "$id-backend" --network "$id-home" --network-alias backend \
  -v "$stub:/etc/nginx/conf.d/default.conf:ro" "$image" >/dev/null
docker create --name "$id-web" --network "$id-home" --network-alias web \
  -v "$PWD/nginx.conf:/etc/nginx/conf.d/default.conf:ro" "$image" >/dev/null
docker network connect --alias web "$id-outside" "$id-web"
docker start "$id-web" >/dev/null
set +e

from() { # network, curl arguments
  local network=$1
  shift
  docker run --rm --network "$id-$network" "$image" \
    curl -s -m 5 --retry 5 --retry-connrefused --retry-delay 1 "$@"
}
status() { from "$1" -o /dev/null -w '%{http_code}' "${@:2}"; }
pi=(-H 'Host: majormoneypi.local')

echo 'At home, through the app'
check 'opens the app' 200 "$(status home "${pi[@]}" http://web/)"
check 'opens a screen directly' 200 "$(status home "${pi[@]}" http://web/accounts)"
check 'reaches the API' 'GET /accounts?x=1' \
  "$(from home "${pi[@]}" 'http://web/api/accounts?x=1')"
check 'keeps names with spaces and accents' 'GET /recurring-transactions/user/Jo%C3%A3o%20P' \
  "$(from home "${pi[@]}" http://web/api/recurring-transactions/user/Jo%C3%A3o%20P)"
check 'saves from the app itself' 'POST /accounts' \
  "$(from home "${pi[@]}" -X POST -H 'Origin: http://majormoneypi.local' http://web/api/accounts)"
check 'works by IP address and port' 'POST /accounts' \
  "$(from home -H 'Host: 192.168.1.20:4200' -X POST -H 'Origin: http://192.168.1.20:4200' http://web/api/accounts)"
check 'works on localhost' 200 "$(status home -H 'Host: localhost:4200' http://web/)"

echo 'Other websites'
check 'cannot save' 403 \
  "$(status home "${pi[@]}" -X POST -H 'Origin: http://example.com' http://web/api/accounts)"
check 'cannot save from a hidden origin' 403 \
  "$(status home "${pi[@]}" -X POST -H 'Origin: null' http://web/api/accounts)"
check 'cannot pass as ours with a similar name' 403 \
  "$(status home "${pi[@]}" -X POST -H 'Origin: http://majormoneypi.local.example.com' http://web/api/accounts)"
check 'cannot point their name at the app' 403 "$(status home -H 'Host: example.com' http://web/api/accounts)"

echo 'From outside the home network'
check 'cannot open the app' 403 "$(status outside "${pi[@]}" http://web/)"
check 'cannot reach the API' 403 "$(status outside "${pi[@]}" http://web/api/accounts)"

echo 'On the Raspberry Pi'
published=$(docker compose -f ../docker-compose.pi.yml config --format json |
  jq -r '.services | to_entries[] | .key as $name | .value.ports[]? | "\($name) \(.host_ip // "any") \(.published)"')
check 'only the app is open, and only on IPv4' 'frontend 0.0.0.0 80' "$published"

exit $failed
