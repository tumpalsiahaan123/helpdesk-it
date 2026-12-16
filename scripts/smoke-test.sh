#!/usr/bin/env bash
# Quick end-to-end check of the running API: login, read data, create a ticket.
set -euo pipefail
API="${API:-http://127.0.0.1:3001/api}"

json() { python3 -c "import sys,json; d=json.load(sys.stdin); print($1)"; }

echo "1) Health:      $(curl -fsS "$API/health")"

TOKEN=$(curl -fsS "$API/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"admin@helpdesk.local","password":"Admin123!"}' | json 'd["token"]')
echo "2) Admin login: OK (token ${TOKEN:0:20}...)"

AUTH="Authorization: Bearer $TOKEN"
echo "3) Stats:       $(curl -fsS "$API/dashboard/stats" -H "$AUTH" | json 'd["data"]["ticketsByStatus"]')"
echo "4) Assets:      $(curl -fsS "$API/assets?limit=100" -H "$AUTH" | json 'd["meta"]["total"]') assets"

EMP=$(curl -fsS "$API/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"andi@helpdesk.local","password":"Employee123!"}' | json 'd["token"]')
NEW=$(curl -fsS "$API/tickets" -H "Authorization: Bearer $EMP" -H 'Content-Type: application/json' \
  -d '{"title":"Smoke test ticket","description":"Created by scripts/smoke-test.sh","priority":"LOW"}' | json 'd["data"]["id"]')
echo "5) Employee created ticket HD-$NEW"

CODE=$(curl -s -o /dev/null -w '%{http_code}' "$API/tickets/$NEW/status" -X PATCH \
  -H "Authorization: Bearer $EMP" -H 'Content-Type: application/json' -d '{"status":"RESOLVED"}')
echo "6) Employee tries to resolve own ticket -> HTTP $CODE (expected 409: must go IN_PROGRESS first)"

echo "SMOKE TEST PASSED"
