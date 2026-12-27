import {readFileSync} from "node:fs";
const release=process.argv[2]||"base", action=process.argv[3]||"latest";
const data=JSON.parse(readFileSync(new URL(release+".json",import.meta.url)));
if(action==="latest"){if(!data.latest){console.error("receipt required");process.exit(2)}console.log(JSON.stringify(data.latest))}
else if(action==="summary")console.log(JSON.stringify(data.summary));
else if(action==="health")console.log("ready");
else process.exit(1)
