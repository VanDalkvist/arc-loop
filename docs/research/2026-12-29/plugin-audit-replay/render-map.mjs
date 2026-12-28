#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const dir=path.dirname(new URL(import.meta.url).pathname);
const render=(j)=>{let {columns:cols,rows,header,footer,evidenceHeader}=j;let m=header+`\n|Способность / команда / средство|${cols.join("|")}|\n|---|${cols.map(()=>":---:").join("|")}|\n`,e=evidenceHeader;for(let row of rows){if(row.group){m+="|"+row.group+"|"+cols.join("|")+"|\n";continue}let signs=row.new.map(s=>s.startsWith("?")?"?":s==="—"?"—":`[${s.split(" ")[0]}](map-evidence.md#${row.id})`);m+="|"+row.label+"|"+[...row.old,...signs].join("|")+"|\n";e+=`\n## ${row.id}\n**${row.label}**\n\n`+row.new.map((s,i)=>`- ${cols[9+i]}: ${s}`).join("\n")+"\n"}return {map:m+footer,evidence:e}}
const j=JSON.parse(fs.readFileSync(path.join(dir,'map.json'),'utf8'));
const o=render(j);
for(const [file,content] of [['map.md',o.map],['map-evidence.md',o.evidence]]) {const dst=path.join(dir,file);if(process.argv.includes('--check')){if(fs.readFileSync(dst,'utf8')!==content)throw Error('map drift: '+file)}else fs.writeFileSync(dst,content)}
