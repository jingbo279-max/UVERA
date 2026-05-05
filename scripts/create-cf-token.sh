#!/usr/bin/env bash
# Create a scoped Cloudflare API token for UVERA CI deploy.
#
# Why this script: the dashboard "Edit Cloudflare Workers" template gives the
# right scope quickly, but if you'd rather not click through the UI, this
# script does the same via API.
#
# Prerequisites (one-time, ~30 seconds in the dashboard):
#   1. Open https://dash.cloudflare.com/profile/api-tokens
#   2. Make sure you're in the LONGVV.DEV account (not feifeixp)
#   3. Scroll to the bottom — find "Global API Key", click "View",
#      enter your password, copy the value.
#
# Usage:
#   export CF_EMAIL=longvv.dev@gmail.com
#   export CF_GLOBAL_KEY='<the value you just copied>'
#   bash scripts/create-cf-token.sh
#
# The script prints a fresh API token. Copy it into GitHub repo
# Settings → Secrets → Repository secrets → CLOUDFLARE_API_TOKEN
# (replace the existing one created earlier).

set -euo pipefail

: "${CF_EMAIL:?Need CF_EMAIL — see header for usage}"
: "${CF_GLOBAL_KEY:?Need CF_GLOBAL_KEY — see header for usage}"

ACCOUNT_ID="d2acf946d8f80f382be77437a71c4832"
API="https://api.cloudflare.com/client/v4"

curl_cf() {
  # NOTE: no -f — we want to see error bodies, not just exit codes.
  curl -sS \
    -H "X-Auth-Email: $CF_EMAIL" \
    -H "X-Auth-Key: $CF_GLOBAL_KEY" \
    -H "Content-Type: application/json" \
    "$@"
}

echo "→ Step 1: identify user…"
USER_ID=$(curl_cf "$API/user" | python3 -c 'import sys,json;print(json.load(sys.stdin)["result"]["id"])')
echo "  USER_ID=$USER_ID"

echo "→ Step 1b: look up zone ID for uvera.ai…"
ZONE_ID=$(curl_cf "$API/zones?name=uvera.ai" | python3 -c '
import sys, json
r = json.load(sys.stdin)
if not r.get("success") or not r.get("result"):
    sys.stderr.write("Could not find zone uvera.ai. Response: " + json.dumps(r) + "\n")
    sys.exit(1)
print(r["result"][0]["id"])
')
echo "  ZONE_ID=$ZONE_ID"

echo "→ Step 2: fetch permission group IDs…"
PGROUPS_JSON=$(curl_cf "$API/user/tokens/permission_groups")

pid() {
  local name="$1"
  echo "$PGROUPS_JSON" | python3 -c "
import sys, json
groups = json.load(sys.stdin)['result']
matches = [g['id'] for g in groups if g['name'] == '$name']
if not matches:
    sys.stderr.write(f'permission group not found: $name\n')
    sys.exit(1)
print(matches[0])
"
}

ID_WORKERS_SCRIPTS_W=$(pid "Workers Scripts Write")
ID_WORKERS_SCRIPTS_R=$(pid "Workers Scripts Read")
ID_WORKERS_R2_W=$(pid "Workers R2 Storage Write")
ID_WORKERS_R2_R=$(pid "Workers R2 Storage Read")
ID_WORKERS_KV_W=$(pid "Workers KV Storage Write")
ID_WORKERS_KV_R=$(pid "Workers KV Storage Read")
ID_WORKERS_TAIL=$(pid "Workers Tail Read")
ID_WORKERS_ROUTES_W=$(pid "Workers Routes Write")
ID_WORKERS_ROUTES_R=$(pid "Workers Routes Read")
ID_WORKERS_OBS_W=$(pid "Workers Observability Write")
ID_ACCOUNT_CUSTOM_ASSET_W=$(pid "Account Custom Asset Write")
ID_ACCOUNT_CUSTOM_ASSET_R=$(pid "Account Custom Asset Read")
ID_ACCOUNT_SETTINGS=$(pid "Account Settings Read")
ID_USER_DETAILS=$(pid "User Details Read")
echo "  found all permission groups"

echo "→ Step 3: create token…"
PAYLOAD=$(cat <<JSON
{
  "name": "uvera-ci-deploy",
  "policies": [
    {
      "effect": "allow",
      "resources": { "com.cloudflare.api.account.${ACCOUNT_ID}": "*" },
      "permission_groups": [
        { "id": "${ID_WORKERS_SCRIPTS_W}" },
        { "id": "${ID_WORKERS_SCRIPTS_R}" },
        { "id": "${ID_WORKERS_R2_W}" },
        { "id": "${ID_WORKERS_R2_R}" },
        { "id": "${ID_WORKERS_KV_W}" },
        { "id": "${ID_WORKERS_KV_R}" },
        { "id": "${ID_WORKERS_TAIL}" },
        { "id": "${ID_WORKERS_OBS_W}" },
        { "id": "${ID_ACCOUNT_CUSTOM_ASSET_W}" },
        { "id": "${ID_ACCOUNT_CUSTOM_ASSET_R}" },
        { "id": "${ID_ACCOUNT_SETTINGS}" }
      ]
    },
    {
      "effect": "allow",
      "resources": { "com.cloudflare.api.account.zone.${ZONE_ID}": "*" },
      "permission_groups": [
        { "id": "${ID_WORKERS_ROUTES_W}" },
        { "id": "${ID_WORKERS_ROUTES_R}" }
      ]
    },
    {
      "effect": "allow",
      "resources": { "com.cloudflare.api.user.${USER_ID}": "*" },
      "permission_groups": [
        { "id": "${ID_USER_DETAILS}" }
      ]
    }
  ]
}
JSON
)

RESP_FILE=$(mktemp -t cf-token-resp.XXXXXX)
trap "rm -f '$RESP_FILE'" EXIT
curl_cf -X POST "$API/user/tokens" -d "$PAYLOAD" -o "$RESP_FILE"

python3 <"$RESP_FILE" <<'PY'
import sys, json
raw = sys.stdin.read()
try:
    r = json.loads(raw)
except json.JSONDecodeError:
    print("❌ Non-JSON response from Cloudflare:")
    print(raw)
    sys.exit(1)
if r.get("success"):
    print()
    print("✅ Token created. Copy the value below into GitHub repo")
    print("   Settings → Secrets → CLOUDFLARE_API_TOKEN (replace existing):")
    print()
    print(r["result"]["value"])
    print()
else:
    print("❌ Cloudflare rejected the token-creation request:")
    print(json.dumps(r.get("errors", r), indent=2, ensure_ascii=False))
    print()
    print("Full response:")
    print(json.dumps(r, indent=2, ensure_ascii=False))
    sys.exit(1)
PY
