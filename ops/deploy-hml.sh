#!/usr/bin/env bash
set -euo pipefail
fail() { printf '%s\n' "$*" >&2; exit 1; }

service=garbiati-chat-hml
job=garbiati-chat-hml-migrate
user=chat_hml
database=chat_hml
db_secret=garbiati-chat-hml-db-password

mode=${1:-}
case "$mode" in --check|--release|--bootstrap) ;; *) fail 'Use --check, --release, or --bootstrap.';; esac
[[ ${HML_PROJECT:-} =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] || fail 'Set HML_PROJECT.'
[[ ${HML_PROJECT_NUMBER:-} =~ ^[0-9]{6,20}$ ]] || fail 'Set HML_PROJECT_NUMBER.'
[[ ${HML_REGION:-} =~ ^[a-z]+(-[a-z]+)+[0-9]$ ]] || fail 'Set HML_REGION.'
[[ ${HML_ARTIFACT_REPO:-} =~ ^[a-z][a-z0-9-]{2,40}-hml$ ]] || fail 'Set dedicated HML_ARTIFACT_REPO ending in -hml.'
[[ ${HML_SQL_INSTANCE:-} =~ ^[a-z][a-z0-9-]{2,40}-hml$ ]] || fail 'Set dedicated HML_SQL_INSTANCE ending in -hml.'
[[ ${HML_DB_SECRET_VERSION:-} =~ ^[1-9][0-9]*$ ]] || fail 'Set numeric HML_DB_SECRET_VERSION.'
sha=$(git rev-parse HEAD)
tree=$(git rev-parse HEAD^{tree})
origin="https://${service}-${HML_PROJECT_NUMBER}.${HML_REGION}.run.app"
connection="${HML_PROJECT}:${HML_REGION}:${HML_SQL_INSTANCE}"
registry="${HML_REGION}-docker.pkg.dev"
repo="$registry/$HML_PROJECT/$HML_ARTIFACT_REPO/chat"
app_identity="garbiati-chat-hml@${HML_PROJECT}.iam.gserviceaccount.com"
setup_identity="garbiati-chat-hml-setup@${HML_PROJECT}.iam.gserviceaccount.com"

check_hml_head() {
  [[ ${GITHUB_REF:-} == refs/heads/HML && ${GITHUB_SHA:-} == "$sha" ]] ||
    fail 'Use this workflow only on HML at the checked-out revision.'
  local tip
  tip=$(git ls-remote --exit-code origin refs/heads/HML | cut -f1)
  [[ "$tip" == "$sha" ]] || fail 'HML has moved; request deployment for the new head.'
}

if [[ "$mode" == --bootstrap ]]; then
  [[ -z ${GITHUB_ACTIONS:-} ]] || fail 'Bootstrap is an operator-only step.'
  [[ ${HML_ACCOUNTS_SECRET_VERSION:-} =~ ^[1-9][0-9]*$ ]] ||
    fail 'Set numeric HML_ACCOUNTS_SECRET_VERSION.'
  [[ -z $(git status --porcelain) ]] || fail 'Bootstrap only from a clean approved checkout.'
  [[ $(git symbolic-ref --short HEAD) == HML ]] || fail 'Check out the approved HML branch first.'
  [[ $(git ls-remote --exit-code origin refs/heads/HML | cut -f1) == "$sha" ]] ||
    fail 'Bootstrap requires the exact current remote HML commit.'
else
  check_hml_head
fi
[[ "$mode" != --check ]] || { printf 'Validated HML revision %s\n' "$sha"; exit 0; }

gcloud_target() { gcloud --project "$HML_PROJECT" --quiet "$@"; }
run() { gcloud_target run "$@" --region "$HML_REGION"; }
[[ $(gcloud_target projects describe "$HML_PROJECT" --format='value(projectNumber)') == "$HML_PROJECT_NUMBER" ]] ||
  fail 'Configured project ID and number disagree.'

services=$(run services list --format=json)
jobs=$(run jobs list --format=json)
existing=$(jq -r --arg name "$service" '[.[] | select(.metadata.name==$name)] | length' <<<"$services")
migrate_exists=$(jq -r --arg name "$job" '[.[] | select(.metadata.name==$name)] | length' <<<"$jobs")
if [[ "$mode" == --bootstrap ]]; then
  [[ "$existing" == 0 && "$migrate_exists" == 0 ]] ||
    fail 'Bootstrap expects new HML resources; inspect existing service/job instead of replacing.'
else
  [[ "$existing" == 1 && "$migrate_exists" == 1 ]] ||
    fail 'The HML service and migration job must first be bootstrapped.'
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
run_id=${GITHUB_RUN_ID:-0}
attempt=${GITHUB_RUN_ATTEMPT:-0}
run_number=${GITHUB_RUN_NUMBER:-0}
release_base=${HML_RELEASE_BASE:-0.1}
[[ "$release_base" =~ ^[0-9]{1,4}\.[0-9]{1,4}$ ]] || fail 'Invalid HML_RELEASE_BASE.'
build_version=""
if [[ "$mode" == --release ]]; then
  [[ "$run_number" =~ ^[1-9][0-9]{0,11}$ && "$attempt" =~ ^[1-9][0-9]{0,5}$ ]] || fail 'Invalid workflow build sequence.'
  build_version="$release_base.$run_number.$attempt"
fi
[[ "$run_id" =~ ^[0-9]+$ && "$attempt" =~ ^[0-9]+$ ]] || fail 'Invalid run ID.'
suffix="r$(openssl rand -hex 6)"
nonce="${sha:0:12}-$run_id-$attempt-$suffix"
tag="$repo:$nonce"
candidate="c-$suffix"
revision="$service-$suffix"

gcloud_target auth configure-docker "$registry"
docker buildx build --platform linux/amd64 --provenance=false --sbom=false \
  --label "org.opencontainers.image.revision=$sha" --tag "$tag" --metadata-file "$tmp/build.json" --push .
digest=$(jq -er '."containerimage.digest" | select(test("^sha256:[a-f0-9]{64}$"))' "$tmp/build.json")
image="$repo@$digest"

envs="APP_ORIGIN=$origin,PGHOST=/cloudsql/$connection,PGUSER=$user,PGDATABASE=$database"
invite_issuer=${HML_INVITE_ISSUER:-}
if [[ -n "$invite_issuer" && ! "$invite_issuer" =~ ^[a-z][a-z0-9_-]{1,31}$ ]]; then fail 'Invalid HML_INVITE_ISSUER.'; fi
app_envs="$envs"
if [[ -n "$invite_issuer" ]]; then app_envs+=",FARILINK_INVITE_ISSUER=$invite_issuer"; fi
if [[ -n "$build_version" ]]; then app_envs+=",FARILINK_BUILD_VERSION=$build_version,FARILINK_RELEASE_CHANNEL=HML"; fi
db_binding="PGPASSWORD=$db_secret:$HML_DB_SECRET_VERSION"
common_job=(--image "$image" --tasks 1 --parallelism 1 --max-retries 0 --task-timeout 120s
  --cpu 1 --memory 512Mi --command node --args setup.ts --set-cloudsql-instances "$connection")

if [[ "$mode" == --bootstrap ]]; then
  seed_job=garbiati-chat-hml-seed
  # This service account is operator-only. It is not one the CI identity can act as.
  seed_identity="garbiati-chat-hml-seed@${HML_PROJECT}.iam.gserviceaccount.com"
  run jobs deploy "$seed_job" "${common_job[@]}" --service-account "$seed_identity" \
    --set-env-vars "$envs,HOSTED_DEMO_ACCOUNTS_FILE=/run/chat-seed/accounts.json" \
    --set-secrets "$db_binding,/run/chat-seed/accounts.json=garbiati-chat-hml-accounts:$HML_ACCOUNTS_SECRET_VERSION"
  run jobs execute "$seed_job" --wait
  run jobs delete "$seed_job"
else
  check_hml_head
fi

run jobs deploy "$job" "${common_job[@]}" --service-account "$setup_identity" \
  --set-env-vars "$envs" --set-secrets "$db_binding"
run jobs execute "$job" --wait

# Record the active revision before migration/traffic changes. Current HML is
# single-revision; don't silently alter an operator's split traffic.
before=''
new_flags=(--no-allow-unauthenticated)
if [[ "$existing" == 1 ]]; then
  before=$(run services describe "$service" --format=json |
    jq -er '[.status.traffic[] | select(.percent > 0)] | select(length==1 and .[0].percent==100) | .[0].revisionName')
  new_flags=(--no-traffic --tag "$candidate")
fi

run deploy "$service" --image "$image" --revision-suffix "$suffix" \
  --service-account "$app_identity" --execution-environment gen2 \
  --port 8080 --cpu 1 --memory 512Mi --timeout 300s \
  --min 0 --max 1 --concurrency 40 --ingress all --add-cloudsql-instances "$connection" \
  --command node --args server.ts --set-env-vars "$app_envs" --set-secrets "$db_binding" \
  "${new_flags[@]}"

run revisions describe "$revision" --format=json |
  jq -e '
    .status.conditions | any(.type=="Ready" and .status=="True")
  ' >/dev/null
observed_image=$(run revisions describe "$revision" --format=json |
  jq -er '.status.imageDigest // .spec.containers[0].image')
[[ "${observed_image##*@}" == "$digest" ]] || fail 'Ready revision does not report expected image digest.'

probe() {
  local headers=()
  if [[ "$mode" == --bootstrap ]]; then
    headers=(-H "Authorization: Bearer $(gcloud_target auth print-identity-token)")
  fi
  curl --fail --silent --show-error --connect-timeout 8 --max-time 20 --retry 3 --retry-delay 2 \
    "${headers[@]}" "$1/api/health" | jq -e '.ready == true' >/dev/null || return 1
  if [[ -n "$build_version" ]]; then
    curl --fail --silent --show-error --connect-timeout 8 --max-time 20 "${headers[@]}" "$1/" |
      grep -F 'name="farilink-build" content="'"$build_version"' · HML"' >/dev/null || return 1
  fi
}
if [[ "$existing" == 1 ]]; then
  tagged=$(run services describe "$service" --format=json |
    jq -er --arg tag "$candidate" --arg revision "$revision" '
        .status.traffic[] | select(.tag==$tag and .revisionName==$revision) | .url
      ')
  [[ "$tagged" == https://*.run.app ]] || fail 'Unexpected tagged URL.'
  probe "$tagged"
  check_hml_head
  run services update-traffic "$service" --to-revisions "$revision=100"
fi

if ! probe "$origin"; then
  if [[ -n "$before" ]]; then
    run services update-traffic "$service" --to-revisions "$before=100"
  fi
  fail 'Expected HTTPS hostname failed the readiness check.'
fi
run services describe "$service" --format=json |
  jq -e --arg revision "$revision" '
      [.status.traffic[] | select(.percent > 0)] | length==1 and .[0].percent==100 and .[0].revisionName==$revision
    ' >/dev/null
if [[ "$existing" == 1 ]]; then
  run services update-traffic "$service" --remove-tags "$candidate" || printf 'Warning: remove candidate tag %s manually.\n' "$candidate" >&2
fi

mkdir -p .hml-receipt
jq -n --arg sha "$sha" --arg tree "$tree" --arg image "$image" --arg revision "$revision" \
  --arg origin "$origin" --arg version "$build_version" --arg rollback "$before" --arg run "${GITHUB_SERVER_URL:-}/${GITHUB_REPOSITORY:-}/actions/runs/$run_id" \
  '{sha:$sha,tree:$tree,image:$image,revision:$revision,origin:$origin,version:$version,rollbackRevision:$rollback,run:$run,readiness:"passed"}' \
  > .hml-receipt/release.json
if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  {
    printf '### HML revision verified\n\n'
    printf -- '- URL: %s\n- Git SHA: `%s`\n- Tree: `%s`\n- Image: `%s`\n- Ready revision: `%s`\n' "$origin" "$sha" "$tree" "$image" "$revision"
  } >>"$GITHUB_STEP_SUMMARY"
fi
if [[ "$mode" == --bootstrap ]]; then
  printf 'Ready and private %s (%s); review and allow unauthenticated invocation separately.\n' "$origin" "$revision"
else
  printf 'Ready %s (%s)\n' "$origin" "$revision"
fi
