// Sum the three proof actions for each library. Use the first build of
// each method. A later profile may omit the action or record a cache hit.
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { methods } from "./examples";

const times = new Map<string,number>();
for (const file of process.argv.slice(2)) {
  const {traceEvents} = JSON.parse(gunzipSync(readFileSync(file)).toString());
  for (const event of traceEvents) {
    if (event.cat !== "action processing") continue;
    const m = event.name.match(/Checking the (contracts|theorem|typing) of \/\/docs\/frontier\/rfc02\/melt-rattle\/(\w+):\2$/);
    if (!m) continue;
    const id = m[2]+"/"+m[1];
    if (!times.has(id)) times.set(id,event.dur / 1e6);
  }
}
console.log("method  contracts  theorem  typing  sum (seconds)");
for (const [method,key] of methods) {
  const costs = ["contracts","theorem","typing"].map(stage=>times.get(key+"/"+stage));
  if (!costs.every((t): t is number => t !== undefined)) continue;
  console.log(method,...[...costs,costs.reduce((s,t)=>s+t,0)].map(t=>t.toFixed(2)));
}
