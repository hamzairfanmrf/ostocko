#!/usr/bin/env bash
# End-to-end check of the price check against a RUNNING instance: signs in as
# a pharmacy user, uploads a file, waits for the result and prints the lines.
#
# Use it to prove the OCR service works with a scan or a photo:
#
#   EMAIL=owner@my-pharmacy.com PASSWORD='...' \
#     ./scripts/test-price-check.sh scripts/samples/sample-invoice-photo.jpg
#
# Other samples: scripts/samples/sample-invoice.pdf (text PDF, no OCR needed)
# and scripts/samples/sample-order.csv. BASE_URL defaults to localhost:3001.
set -euo pipefail
FILE="${1:?usage: test-price-check.sh <file>}"
BASE_URL="${BASE_URL:-http://localhost:3001}"
: "${EMAIL:?set EMAIL (a pharmacy user)}"
: "${PASSWORD:?set PASSWORD}"
JAR="$(mktemp)"; trap 'rm -f "$JAR"' EXIT
api() { curl -sS -b "$JAR" -c "$JAR" "$@"; }
field() { python3 -c "import sys,json; d=json.load(sys.stdin); d=d.get('data',d) if isinstance(d,dict) else d; print(d.get('$1','') if isinstance(d,dict) else '')"; }

echo "→ Signing in to $BASE_URL as $EMAIL"
LOGIN=$(python3 -c "import json,os; print(json.dumps({'email':os.environ['EMAIL'],'password':os.environ['PASSWORD']}))")
api -X POST "$BASE_URL/api/auth/login" -H 'Content-Type: application/json' -d "$LOGIN" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); sys.exit(0 if d.get('success') else print('Sign-in failed:', d.get('error',{}).get('message')) or 1)"

echo "→ What this installation can read:"
api "$BASE_URL/api/price-checks/capabilities" | python3 -c "
import sys,json
d=json.load(sys.stdin).get('data',{})
for k,label in (('spreadsheets','Excel / CSV'),('textPdf','PDF with text'),('scansAndPhotos','Scans and photos (OCR service)'),('aiExtraction','AI line extraction (AI gateway)')):
    print('   %-34s %s' % (label, 'yes' if d.get(k) else 'NOT CONFIGURED'))"

echo "→ Uploading $FILE"
RESP=$(api -X POST "$BASE_URL/api/price-checks" -F "file=@$FILE")
ID=$(echo "$RESP" | field id)
if [ -z "$ID" ]; then
  echo "Upload refused: $(echo "$RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('error',{}).get('message'))")"
  exit 1
fi

STATUS=$(echo "$RESP" | field status)
WAITED=0
while [ "$STATUS" = "PROCESSING" ]; do
  [ "$WAITED" -ge 300 ] && { echo "Still processing after 5 minutes — the OCR service has not called back. Check BACKEND_URL is reachable from it and OCR_WEBHOOK_SECRET matches."; exit 1; }
  printf '   waiting for the OCR service… %ss\r' "$WAITED"
  sleep 4; WAITED=$((WAITED + 4))
  RESP=$(api "$BASE_URL/api/price-checks/$ID")
  STATUS=$(echo "$RESP" | field status)
done
echo

echo "$RESP" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
if d['status']!='COMPLETED':
    print('FAILED:', d.get('errorMessage')); sys.exit(1)
print('COMPLETED — %d lines read, %d matched, possible saving %s %s' % (d['lineCount'], d['matchedCount'], d['potentialSavings'], d['currency']))
for l in d['lines']:
    best = l['offers'][0] if l['offers'] else None
    print('   %-40s qty %-5s pays %-9s → %s' % (l['name'][:40], l['quantity'], l['currentPrice'], ('%s at %s' % (best['effectiveUnitPrice'], best['supplierName'])) if best else 'not found'))
print('Check the lines above against the document: names, quantities and prices must match it exactly.')"
