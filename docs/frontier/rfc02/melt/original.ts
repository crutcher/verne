// Draw from the two exported example suites. Take all their source methods
// with one or more ordinary untyped arguments, instantiated here at Int64.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

export const source = (suite: string) =>
  readFileSync(import.meta.dir + "/../unknown-inputs/src/" + suite + "Image.antt", "utf8");

const required = ["s", "gcds", "pairs", ">", "*"];
const pool = ["Programs", "Extras"].flatMap(suite =>
  source(suite).split("\n\n").flatMap(block => {
    const name = block.match(/^([^\s‹]+)‹(programs|extras)·jl:\d+› = record \{/m)?.[1];
    if (!name || required.includes(name) || !block.includes("body = some")) return [];
    if (!/sig = named Tuple′ \(more \(typ typeof⟨[^⟩]+⟩\) (?:\(more \(typ Any\) )+empty\)+;/.test(block)) return [];
    return [{ suite, name, key: createHash("sha256").update("20261227/" + name).digest("hex") }];
  }));
pool.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
// METHODS="Programs:power:2 Base:gcd:2" takes others: suite, name, number of Int64 arguments.
const others = process.env.METHODS?.split(" ").map(s => s.split(":")).map(([suite, name, n]) => ({ suite, name, argc: +n }));
export const selection = others ?? [...required.map(name => ({ suite: "Programs", name })), ...pool.slice(0, 5)];
if (import.meta.main) {
  console.log("Ranked pool", pool.map(m => m.name).join(" "));
  for (const { suite, name } of selection) console.log(suite, name);
}
