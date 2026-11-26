#!/bin/bash
# This entry point is deliberately unavailable on developer machines.
set -euo pipefail
umask 077
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_OS:-} == Linux && ${GITHUB_EVENT_NAME:-} == workflow_dispatch ]]
[[ ${GITHUB_RUN_ATTEMPT:-} == 1 && ${OPERATION:-} =~ ^(qualify|title)$ ]]
if [[ $OPERATION == title ]]; then
  [[ $APPROVED_RUN == "$GITHUB_RUN_NUMBER" && $APPROVED_SHA == "$GITHUB_SHA" && $PROVIDER_COST_VERIFIED == true && -n $UPLOAD_HOST ]]
  [[ -n ${LT_USERNAME:-} && -n ${LT_ACCESS_KEY:-} && -n ${VERIFICATION_EVIDENCE_KEY:-} ]]
fi
work=$(mktemp -d "$RUNNER_TEMP/savoir.XXXXXXXX")
proof="$RUNNER_TEMP/savoir-proof"
root=/opt/savoir-cloud
state=/var/lib/savoir-cloud
ns=savoir-cloud
db=savoir_cloud_0067
[[ ! -e $root && ! -e $state && ! -e $proof ]]
mkdir "$proof"
cleanup() {
  sudo systemctl stop savoir-cloud-worker.service 2>/dev/null || true
  # All network bridges and service data live only on the disposable hosted VM.
  docker rm -fv savoir-cloud-db savoir-cloud-redis savoir-cloud-s3 >/dev/null 2>&1 || true
}
trap cleanup EXIT
node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify([process.env.LT_USERNAME||"",process.env.LT_ACCESS_KEY||""]),{mode:0o600})' "$work/auth-input"
unset LT_USERNAME LT_ACCESS_KEY
secret() { openssl rand -hex 32; }
export POSTGRES_PASSWORD=$(secret) MINIO_ROOT_USER=ci-storage-root MINIO_ROOT_PASSWORD=$(secret)
export CI_REDIS_PASS=$(secret) S3_SECRET_ACCESS_KEY=$(secret)
app_pass=$(secret); worker_pass=$(secret)
export NODE_ENV=development DOTENV_CONFIG_PATH=/dev/null
export REDIS_URL="redis://:$CI_REDIS_PASS@127.0.0.1:63272/0"
export S3_ENDPOINT=http://127.0.0.1:63273 S3_REGION=us-east-1 S3_BUCKET=savoir-cloud-private S3_ACCESS_KEY_ID=ci-evidence
export DATABASE_URL="postgres://postgres:$POSTGRES_PASSWORD@127.0.0.1:63271/$db"
app_url="postgres://qual_app:$app_pass@127.0.0.1:63271/$db"
worker_url="postgres://qual_worker:$worker_pass@127.0.0.1:63271/$db"
export VERIFICATION_ENABLED=true VERIFICATION_DEV_FIXTURE=true VERIFICATION_TIMEOUT_SECONDS=180
export VERIFICATION_CONCURRENCY=1 VERIFICATION_CREDIT_BUDGET=100 VERIFICATION_CREDIT_RESERVATION=50 VERIFICATION_RETENTION_DAYS=1
export VERIFICATION_EVIDENCE_KEY=${VERIFICATION_EVIDENCE_KEY:-$(openssl rand -base64 32)}
[[ $VERIFICATION_EVIDENCE_KEY =~ ^[A-Za-z0-9+/]{43}=$ ]]
export VERIFICATION_KANE_ENTRY="$root/kane/node_modules/@testmuai/kane-cli/bin/kane-cli.cjs"
export VERIFICATION_KANE_AUTH_DIR="$state/.testmuai/kaneai"
common=(--detach --security-opt no-new-privileges --pids-limit 192 --memory 768m --cpus 1)
docker run "${common[@]}" --name savoir-cloud-db -p 127.0.0.1:63271:5432 -e POSTGRES_PASSWORD -e POSTGRES_DB="$db" pgvector/pgvector:pg16
docker run "${common[@]}" --name savoir-cloud-redis -p 127.0.0.1:63272:6379 -e CI_REDIS_PASS redis:7-alpine sh -ec 'umask 077; echo "requirepass $CI_REDIS_PASS" >/data/cloud.conf; exec redis-server /data/cloud.conf --maxmemory-policy noeviction'
docker run "${common[@]}" --name savoir-cloud-s3 -p 127.0.0.1:63273:9000 -e MINIO_ROOT_USER -e MINIO_ROOT_PASSWORD pgsty/silo:RELEASE.2026-10-26T00-00-00Z server /data --quiet --anonymous
for i in {1..45}; do
  if docker exec savoir-cloud-db pg_isready -q -d "$db" && curl -fsS --max-time 2 http://127.0.0.1:63273/minio/health/ready >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec -i -e S3_SECRET_ACCESS_KEY savoir-cloud-s3 sh -eu <<'SH'
export MC_HOST_ci="http://$MINIO_ROOT_USER:$MINIO_ROOT_PASSWORD@127.0.0.1:9000"
mc mb ci/savoir-cloud-private >/dev/null
mc anonymous set private ci/savoir-cloud-private >/dev/null
mc ilm rule add --prefix verification/ --expire-days 1 ci/savoir-cloud-private >/dev/null
echo '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["s3:ListBucket","s3:GetBucketLocation"],"Resource":["arn:aws:s3:::savoir-cloud-private"]},{"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject"],"Resource":["arn:aws:s3:::savoir-cloud-private/verification/*"]}]}' >/tmp/policy.json
mc admin policy create ci evidence /tmp/policy.json >/dev/null
mc admin user add ci ci-evidence "$S3_SECRET_ACCESS_KEY" >/dev/null
mc admin policy attach ci evidence --user ci-evidence >/dev/null
SH
node scripts/cloud-verification/state.mjs empty
npm run db:migrate
DATABASE_APP_URL="$app_url" npm run db:provision-runtime
DATABASE_APP_URL="$worker_url" npm run db:provision-runtime
export DATABASE_APP_URL="$app_url" CLOUD_IDS="$work/ids.json" CLOUD_PROOF="$proof"
node scripts/cloud-verification/state.mjs seed
sudo useradd --system --home-dir "$state" --shell /usr/sbin/nologin savoirworker
sudo useradd --system --no-create-home --shell /usr/sbin/nologin savoirapp
sudo install -d -o savoirworker -g savoirworker -m 700 "$state"
sudo mount -t tmpfs -o "size=512m,mode=0700,uid=$(id -u savoirworker),gid=$(id -g savoirworker)" tmpfs "$state"
sudo install -d -m 755 "$root" "$root/probes"
sudo install -d -m 700 /run/savoir-cloud
sudo cp -a dist node_modules package.json "$root/"
sudo cp -a "$RUNNER_TEMP/kane" "$root/kane"
sudo install -m 755 scripts/cloud-verification/chrome-guard "$root/chrome-guard"
sudo install -m 644 scripts/cloud-verification/runner-probe.mjs "$root/probes/"
sudo install -o savoirworker -g savoirworker -m 600 "$work/auth-input" "$state/auth-input"
sudo env UPLOAD_HOST="${UPLOAD_HOST:-}" bash scripts/cloud-verification/network.sh
node_bin=$(realpath "$(command -v node)")
chrome_launcher=$(realpath /usr/bin/google-chrome)
[[ -f /opt/google/chrome/chrome && $chrome_launcher != /opt/google/chrome/chrome ]]
(
  export DATABASE_APP_URL="$worker_url"
  for k in NODE_ENV REDIS_URL DATABASE_APP_URL S3_ENDPOINT S3_BUCKET S3_REGION S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY VERIFICATION_ENABLED VERIFICATION_DEV_FIXTURE VERIFICATION_TIMEOUT_SECONDS VERIFICATION_CONCURRENCY VERIFICATION_CREDIT_BUDGET VERIFICATION_CREDIT_RESERVATION VERIFICATION_RETENTION_DAYS VERIFICATION_EVIDENCE_KEY VERIFICATION_KANE_ENTRY VERIFICATION_KANE_AUTH_DIR; do
    printf '%s=%s\n' "$k" "${!k}"
  done
) > "$work/worker.env"
sudo install -m 600 "$work/worker.env" /run/savoir-cloud/worker.env
isolation=(--property="WorkingDirectory=$root"
  --setenv="PATH=$(dirname "$node_bin"):/usr/bin:/bin" --property="NetworkNamespacePath=/run/netns/$ns"
  --property="BindReadOnlyPaths=/etc/netns/$ns/hosts:/etc/hosts /etc/netns/$ns/resolv.conf:/etc/resolv.conf $root/chrome-guard:$chrome_launcher"
  --property=ProtectHome=yes --property=ProtectSystem=strict --property=PrivateTmp=yes
  --property=ProtectProc=invisible --property=RestrictSUIDSGID=yes
  --property="InaccessiblePaths=-/run/docker.sock -/run/containerd -/run/dbus -/run/savoir-cloud -/run/systemd/private -/run/nscd -/run/user -/run/netns -/run/systemd/resolve/io.systemd.Resolve"
  --property=NoNewPrivileges=yes --property=UMask=0077 --property=LimitCORE=0
  --property=CPUQuota=150% --property=MemoryMax=2G --property=TasksMax=256 --property=RuntimeMaxSec=12min
  --property="TemporaryFileSystem=/tmp:size=512M,mode=1777")
unit=("${isolation[@]}" --property=User=savoirworker --property=Group=savoirworker
  --property="EnvironmentFile=/run/savoir-cloud/worker.env" --setenv="HOME=$state" --property="ReadWritePaths=$state")
sudo systemd-run --quiet --wait --pipe "${unit[@]}" "$node_bin" probes/runner-probe.mjs "$OPERATION"
sudo systemd-run --quiet --unit=savoir-cloud-worker "${unit[@]}" "$node_bin" dist/workers/verification.worker.js
node scripts/cloud-verification/state.mjs ready
if [[ $OPERATION == title ]]; then
  mapfile -t ids < <(node -e 'console.log(Object.values(require(process.env.CLOUD_IDS)).join("\n"))')
  [[ ${#ids[@]} == 4 ]]
  sudo cp -a src tsconfig.json "$root/"
  (
    for k in DATABASE_APP_URL NODE_ENV REDIS_URL VERIFICATION_ENABLED VERIFICATION_DEV_FIXTURE VERIFICATION_TIMEOUT_SECONDS VERIFICATION_CREDIT_BUDGET VERIFICATION_CREDIT_RESERVATION; do
      printf '%s=%s\n' "$k" "${!k}"
    done
  ) > "$work/app.env"
  sudo install -m 600 "$work/app.env" /run/savoir-cloud/app.env
  appunit=("${isolation[@]}" --property=User=savoirapp --property=Group=savoirapp
    --setenv=HOME=/tmp --property=EnvironmentFile=/run/savoir-cloud/app.env)
  # Exactly one invocation. Always inspect settlement even if the smoke exits nonzero.
  smoke=0
  sudo systemd-run --quiet --wait --pipe "${appunit[@]}" "$(command -v npm)" run verification:smoke -- --approve-provider-credits "${ids[@]}" || smoke=$?
  audit=0
  node scripts/cloud-verification/state.mjs evidence || audit=$?
  # Accounting comes from the terminal record. A balance snapshot can include other organization usage.
  sudo systemd-run --quiet --wait --pipe "${unit[@]}" "$node_bin" probes/runner-probe.mjs balance-after || echo 'Post-run balance unavailable'
  [[ $audit == 0 ]] || exit "$audit"
  exit "$smoke"
fi
