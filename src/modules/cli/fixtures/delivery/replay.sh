#!/bin/sh
# Two synthetic returns; no network, agent or actual delivery service.
set -eu
sample=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cli="$sample/../../../../composition/arc-loop.ts"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
cli_exec() { node "$cli" "$@" --json; }
a=arc-000001 l=loop-000001 r=run-000001
cli_exec arc create --ideal 'A reader receives an accessible report.' --criteria '[{"id":"ISC-1","criterion":"The intended reader can open the completed report."}]' >/dev/null
for t in turn-000001 turn-000002; do
  prediction=$(node -p "const {schemaVersion,arcId,loopId,turnId,checks,...p}=require('$sample/$t/proposal.json'); JSON.stringify({...p,checks:checks.map(c=>c.criterion)})")
  cli_exec arc plan "$a" --question 'How can a reader tell acknowledgement from delivery?' --prediction "$prediction" >/dev/null
  hypothesis=$(node -p "require('$sample/$t/proposal.json').hypothesis")
  cli_exec arc assign "$a" --hypothesis "$hypothesis" --target synthetic-delivery --revision "fixture-$t" >/dev/null
  cli_exec arc observe "$a" --revision "fixture-$t" --facts "$(cat "$sample/$t/checks.json")" > produced.json
  cli_exec arc verify "$a" --revision "fixture-$t" > replayed.json
  cmp produced.json replayed.json
  if [ -f "$sample/$t/decision.json" ]; then
    cli_exec arc decide "$a" --revision "fixture-$t" --decision "$(node -p "require('$sample/$t/decision.json').decision")" --reason "$(node -p "require('$sample/$t/decision.json').reason")" >/dev/null
  fi
  lesson=$(node -p "const l=require('$sample/$t/lesson.json'),r=require('./replayed.json').result; JSON.stringify({...l,source:{...l.source,arcId:r.arcId,resultSha256:require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync('.arc-loop/arcs/$a/loops/$l/turns/$t/runs/$r/result.json')).digest('hex')}})")
  cli_exec memory add --payload "$lesson" >/dev/null
done
case "${1:-ledger}" in
  ledger) cli_exec arc show "$a" ;;
  memory) cli_exec memory list --full ;;
  *) printf '%s\n' 'usage: sh replay.sh [ledger|memory]' >&2; exit 2 ;;
esac
