#!/bin/bash
# Called on a fresh GitHub VM. The worker namespace has only lo and no default route.
set -euo pipefail
root=/run/savoir-cloud
ns=savoir-cloud
install -d -m 700 "$root/sockets"
ip netns add "$ns"
ip -n "$ns" link set lo up
mkdir -p "/etc/netns/$ns"
echo '127.0.0.1 localhost' > "/etc/netns/$ns/hosts"
echo 'nameserver 127.0.0.1' > "/etc/netns/$ns/resolv.conf"
cfg="$root/haproxy.cfg"
cat > "$cfg" <<'CONFIG'
global
  maxconn 64
defaults
  mode tcp
  timeout connect 8s
  timeout client 240s
  timeout server 240s
CONFIG
relay() {
  local ip=$1 port=$2 sock=$3
  ip netns exec "$ns" socat "TCP4-LISTEN:$port,bind=$ip,fork,reuseaddr" "UNIX-CONNECT:$sock" </dev/null >/dev/null 2>&1 &
}
for port in 63271 63272 63273; do
  sock="$root/sockets/service-$port"
  socat "UNIX-LISTEN:$sock,fork,mode=0600" "TCP4:127.0.0.1:$port" </dev/null >/dev/null 2>&1 &
  relay 127.0.0.1 "$port" "$sock"
done
# Fixed production endpoints from the 0.10.9 desktop/controller configuration.
hosts=(auth.lambdatest.com kaneai-api.lambdatest.com test-manager-api.lambdatest.com)
if [[ -n ${UPLOAD_HOST:-} ]]; then
  [[ $UPLOAD_HOST =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]+$ && ${#UPLOAD_HOST} -le 253 ]]
  hosts+=("$UPLOAD_HOST")
fi
for i in "${!hosts[@]}"; do
  host=${hosts[$i]}
  upstream=$(python3 - "$host" <<'PY'
import ipaddress, socket, sys
ips = [entry[4][0] for entry in socket.getaddrinfo(sys.argv[1],443,socket.AF_INET,socket.SOCK_STREAM)]
assert ips and all(ipaddress.ip_address(x).is_global for x in ips)
print(ips[0])
PY
)
  addr="127.77.0.$((i+1))"
  sock="$root/sockets/tls-$i"
  printf '%s %s\n' "$addr" "$host" >> "/etc/netns/$ns/hosts"
  cat >> "$cfg" <<CONFIG
listen endpoint$i
  bind $sock mode 600
  tcp-request inspect-delay 5s
  tcp-request content reject if { req.ssl_hello_type 1 } !{ req.ssl_sni -i $host }
  tcp-request content accept if { req.ssl_hello_type 1 } { req.ssl_sni -i $host }
  tcp-request content reject if WAIT_END
  server origin $upstream:443
CONFIG
  relay "$addr" 443 "$sock"
done
haproxy -c -f "$cfg"
haproxy -D -f "$cfg" -p "$root/proxy.pid"
# No CA injection, TLS termination or forwarding to caller-supplied addresses.
[[ -z $(ip -n "$ns" route show default) ]]
