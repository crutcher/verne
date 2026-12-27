// Summarise the full results. A fork is a state difference, not an
// observation. Keep unknown continuations apart from finished runs.
import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { lot, read } from "./lot";
import { validate, type Run, type Runs } from "./run";

const [dir, dest] = process.argv.slice(2);
const images = [["id", "name", "image", "old_moves", "old_end", "old_losses",
  ...["primitive", "operator"].flatMap(label => ["first", "moves", "end", "stdout", "stderr"].map(k => label + "_" + k))]];
const losses = [["id", "old_move", "first_for", "type", "x", "op", "y", "wrapped",
  "old_end_caught", "throw_end_caught", "stack_from_top"]];
const siteCount = new Map<string, Set<string>>();
function end(r: Run) {
  if (r.end === "none") return "limit";
  if (r.end.startsWith("some (stops ")) {
    const msg = Buffer.from((r.end.match(/\d+/g) ?? []).map(Number)).toString();
    return r.end.startsWith("some (stops (gave_up ") &&
      msg === "this image has no method for the call, and rc1 may have one" ? "missing method" : "gap";
  }
  if (r.end.startsWith("some (returned ")) return "return";
  if (r.end.startsWith("some (exits ")) return r.end;
  assert(r.end.startsWith("some (uncaught "));
  const n = r.end.match(/^some \(uncaught \(\w+ \(named (\d+) /)?.[1];
  return n === "62" ? "OverflowError" : "uncaught#" + (n ?? "?");
}
function compare(a: string, b: string) {
  if (a === b) return "=";
  let i = 0;
  while (a.slice(i, i + 2) === b.slice(i, i + 2)) i += 2;
  return "byte " + i / 2 + " " + (a.slice(i, i + 2) || "EOF") + ">" + (b.slice(i, i + 2) || "EOF");
}
const changes = [0, 0], gaps = [0, 0];
const signMismatches: string[] = [];
let unsigned = 0;
let moves = 0;
for (const c of lot) {
  const path = dir + "/" + c.id + ".json";
  if (!dest && !existsSync(path)) continue;
  const runs: Runs = JSON.parse(read(path));
  validate(c, runs);
  const {oldRun: old, lowRun: low, opRun: op} = runs;
  moves += old.moves;
  const firstSigned = old.events.find(e => e.type.startsWith("Int"));
  if (firstSigned?.move !== op.events[0]?.move) signMismatches.push(c.id);
  unsigned += old.events.filter(e => e.type.startsWith("UInt")).length;
  const row = [c.id, c.name, c.dir.split("/").at(-1)!, String(c.moves), end(old), String(old.events.length)];
  for (const [j, r] of [low, op].entries()) {
    if (r.events.length) changes[j]++;
    if (["limit", "missing method", "gap"].includes(end(r))) gaps[j]++;
    row.push(String(r.events[0]?.move ?? "-"), String(r.moves), end(r), compare(old.out, r.out), compare(old.err, r.err));
  }
  images.push(row);
  if (old.events.length) console.log(row.join(" "));
  for (const e of old.events) {
    const stack = e.stack.map(f => f.name + "@" + f.file.split("/").at(-1) + ":" + f.line + "#" + f.pc);
    if (!siteCount.has(stack[0])) siteCount.set(stack[0], new Set());
    siteCount.get(stack[0])!.add(c.id);
    const first = [low, op].map((r, j) => r.events[0]?.move === e.move ? ["primitive","operator"][j] : "").filter(Boolean);
    losses.push([c.id, String(e.move), first.join(",") || "-", e.type, e.x, e.op, e.y, e.wrapped,
      e.old.join(","), e.raised.join(","), stack.join(" > ")]);
  }
}
for (const [k, ids] of siteCount) console.log(k, ids.size, [...ids].join(","));
console.log(images.length - 1, "images,", moves, "old moves,", losses.length - 1, "losses");
console.log("Primitive, operator", {changes, gaps});
console.log(unsigned, "unsigned losses. Different first moves with a signed filter instead of operators", signMismatches);
if (dest) {
  mkdirSync(dest, {recursive: true});
  for (const [name, rows] of Object.entries({images, losses})) {
    assert(rows.every(row => row.every(x => !/[\t\n\r]/.test(x))));
    writeFileSync(dest + "/" + name + ".tsv", rows.map(r => r.join("\t")).join("\n") + "\n");
  }
}
