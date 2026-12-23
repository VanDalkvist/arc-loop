#!/bin/sh
# Two synthetic returns; no network, agent or actual delivery service.
set -eu
sample=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cli="$sample/../../../../composition/arc-loop.ts"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
cli_exec() { node "$cli" "$@" --json; }
a=arc-000099 l=loop-000001 r=run-000001
cli_exec open "$a" 'A reader receives an accessible report.' --criteria '[{"id":"ISC-1","criterion":"The intended reader can open the completed report."}]' >/dev/null
cli_exec loop "$a" "$l" 'How can a reader tell acknowledgement from delivery?' >/dev/null
for t in turn-000001 turn-000002; do
  cli_exec turn --payload "$(cat "$sample/$t/proposal.json")" >/dev/null
  cli_exec run start "$a" "$l" "$t" "$r" synthetic-delivery "fixture-$t" > assignment-output.json
  node --input-type=module - "$sample/$t/checks.json" <<'JS' > return.json
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
console.log(JSON.stringify({...read('assignment-output.json').observations,checks:read(process.argv[2])}));
JS
  expect=$(node -p "require('./assignment-output.json').observations.assignmentSha256")
  expected=0
  [ "$t" != turn-000001 ] || expected=1
  code=0; cli_exec run record --payload "$(cat return.json)" > produced.json || code=$?
  [ "$code" = "$expected" ] || { cat produced.json >&2; exit 1; }
  code=0; cli_exec run verify "$a" "$l" "$t" "$r" --expect "$expect" > replayed.json || code=$?
  [ "$code" = "$expected" ] || { cat replayed.json >&2; exit 1; }
  cmp produced.json replayed.json
  # These are fresh synthetic runs: bind the fixture's interpretation to this run's receipt.
  bind() { node --input-type=module - "$1" ".arc-loop/arcs/$a/loops/$l/turns/$t/runs/$r/result.json" <<'JS'
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const template=JSON.parse(readFileSync(process.argv[2],'utf8'));
const resultSha256=createHash('sha256').update(readFileSync(process.argv[3])).digest('hex');
console.log(JSON.stringify(template.source ? {...template,source:{...template.source,resultSha256}} : {...template,resultSha256}));
JS
  }
  if [ -f "$sample/$t/decision.json" ]; then cli_exec decide --payload "$(bind "$sample/$t/decision.json")" >/dev/null; fi
  cli_exec memory add --payload "$(bind "$sample/$t/lesson.json")" >/dev/null
done
case "${1:-ledger}" in
  ledger) cli_exec ledger "$a" ;;
  memory) cli_exec memory list ;;
  *) printf '%s\n' 'usage: sh replay.sh [ledger|memory]' >&2; exit 2 ;;
esac
