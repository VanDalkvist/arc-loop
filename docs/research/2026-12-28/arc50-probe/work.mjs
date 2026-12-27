import { readFileSync } from 'node:fs';
const [mode,command,...args] = process.argv.slice(2);
if (!['base','first','second'].includes(mode)) throw new Error('select base, first, or second');
if (command === 'run') {
  const fact = JSON.parse(readFileSync(args[0],'utf8'));
  if (mode === 'first') {
    if (!args[1] || !args[2]) {console.error('Expected run identity and receipt after source file');process.exit(2);}
    if (args[1] !== fact.run || args[2] !== fact.receipt) process.exit(3);
  }
  console.log(JSON.stringify({run:fact.run,receipt:fact.receipt,outcome:fact.outcome}));
} else if (command === 'summary') {
  if (mode === 'base') process.exit(2);
  const rows=args.map(p=>JSON.parse(readFileSync(p,'utf8')));
  console.log(JSON.stringify({runs:rows.length,pass:rows.filter(r=>r.outcome==='PASS').length,fail:rows.filter(r=>r.outcome==='FAIL').length}));
} else {process.exit(2);}
