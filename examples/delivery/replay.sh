#!/bin/sh
# Two synthetic returns; no network, agent or actual delivery service.
set -eu
sample=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cli="$sample/../../composition/arc.ts"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
arc() { node "$cli" "$@" --json; }
a=arc-000099 l=loop-000001 r=run-000001
arc open "$a" 'A reader receives an accessible report.' >/dev/null
arc loop "$a" "$l" 'How can a reader tell acknowledgement from delivery?' >/dev/null
for t in turn-000001 turn-000002; do
  arc turn < "$sample/$t/proposal.json" >/dev/null
  arc run start "$a" "$l" "$t" "$r" synthetic-delivery "fixture-$t" > assignment-output.json
  node --input-type=module - "$sample/$t/checks.json" <<'JS' > return.json
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
console.log(JSON.stringify({...read('assignment-output.json').observations,checks:read(process.argv[2])}));
JS
  expect=$(node -p "require('./assignment-output.json').observations.assignmentSha256")
  expected=0
  [ "$t" != turn-000001 ] || expected=1
  code=0; arc run record < return.json > produced.json || code=$?
  [ "$code" = "$expected" ] || { cat produced.json >&2; exit 1; }
  code=0; arc run verify "$a" "$l" "$t" "$r" --expect "$expect" > replayed.json || code=$?
  [ "$code" = "$expected" ] || { cat replayed.json >&2; exit 1; }
  cmp produced.json replayed.json
  if [ -f "$sample/$t/decision.json" ]; then arc decide < "$sample/$t/decision.json" >/dev/null; fi
  arc memory add < "$sample/$t/lesson.json" >/dev/null
done
case "${1:-ledger}" in
  ledger) arc ledger "$a" ;;
  memory) arc memory list "$a" ;;
  *) printf '%s\n' 'usage: sh replay.sh [ledger|memory]' >&2; exit 2 ;;
esac
