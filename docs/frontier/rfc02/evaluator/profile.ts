// Run separately from any timing. Ticks count iterations of the dispatch loop.
import { readFileSync } from "node:fs";
const [file, bin, ...opts] = process.argv.slice(2);
if (!file || !bin) throw Error("Usage: bun profile.ts PACK BINARY [--plain]");
const {globals, owners} = JSON.parse(readFileSync(file+".json", "utf8"));
const buf = readFileSync(file);
const code = new Uint32Array(buf.buffer, buf.byteOffset, buf.length / 4);
const p = Bun.spawnSync([bin, file, "--profile", ...opts], {maxBuffer: 100_000_000});
if (!p.success) throw Error(p.stderr.toString().slice(-600));
const self = Array(globals.length).fill(0), calls = self.slice(), cost = self.slice();
const ops = Array(13).fill(0);
let which = 0, total = 0, ticks = 0;
for (const line of p.stderr.toString().trim().split("\n")) {
  const [tag, a, b, c] = line.split(" ");
  if (tag === "pc") {
    while (owners[which+1]?.[0] <= Number(a)) which++;
    self[owners[which][1]] += Number(b);
    ops[code[Number(a)]!] += Number(b);
    total += Number(b);
  } else if (tag === "call") {
    calls[Number(a)] = Number(b);
    cost[Number(a)] = Number(c);
  } else if (tag === "ticks") ticks = Number(a);
  else console.log(line);
}
console.log({ticks, total, ops});
for (const counts of [self,cost]) {
  console.log(counts === self ? "% code node visits" : "% inclusive ticks", " calls, definition");
  const order = counts.map((_,i) => i).sort((a,b) => counts[b] - counts[a]);
  for (const i of order.slice(0,40)) {
    const pct = 100*counts[i]/(counts === self ? total : ticks);
    console.log(pct.toFixed(2), calls[i], JSON.stringify(globals[i]));
  }
}
