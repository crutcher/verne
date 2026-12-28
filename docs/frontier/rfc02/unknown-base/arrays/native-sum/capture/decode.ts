// Write Live.antt from the listings. It is data only: the names of the instructions are their bytes, and meaning/Intel.antt says what
// they do. The addresses in sum get 1,000 added, to keep them apart from those in the kernel.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { strict as assert } from "node:assert";

function blocks(file: string, pc: number): string[] {
  const rows = readFileSync(file, "utf8").trimEnd().split("\n").map(line => line.split("\t"));
  const starts = new Set(rows.filter(r => r[2].startsWith("j")).map(r => r[3].slice(1)));
  const result: string[] = [];
  let first = pc;
  let ops: string[] = [];
  function end(next: number, last: string) {
    result.push(`(${first}, [ ${ops.join(", ")} ], ${next}, ${last})`);
    first = next;
    ops = [];
  }
  let next = pc;
  for (const [where, bytes, name] of rows) {
    assert.equal(next, pc + Number(where));
    if (starts.has(where) && ops.length) end(next, "go");
    assert.match(bytes, /^(?:[0-9a-f]{2})+(?:@(?:blend|zeros|kernel))?$/);
    const opcode = "I.x" + bytes.replace("@", "_");
    next += bytes.includes("@") ? 10 : bytes.length / 2;
    if (name.startsWith("j") || name === "ret" || name === "call") end(next, opcode);
    else ops.push(opcode);
  }
  assert.equal(ops.length, 1);
  assert.equal(rows.at(-1)![2], "nop");
  // The nop at the end is never reached. Going on behind it has no meaning.
  end(next, "(λ k s. stuck)");
  return result;
}

export function decode(dir: string, output: string) {
  let data = `-- WRITTEN BY capture/decode.ts from the listings beside this file. Not for reading: run.sh makes it again and compares.
from std.List use List, [], ◌∷◌
from openbase.Block use Target, baseline, host
from openbase.Fetch use Row
from openbase.Frame use go, stuck
use openbase.Intel as I

abbrev pub image : Target → List Row
`;
  for (const [cpu, key] of [["x86-64", "baseline"], ["native", "host"]]) {
    const table = [...blocks(join(dir, cpu, "kernel.txt"), 0), ...blocks(join(dir, cpu, "sum.txt"), 1000)];
    data += `image ${key} = [\n  ${table.join(",\n  ")} ]\n`;
  }
  writeFileSync(output, data);
}

if (import.meta.main) decode(Bun.argv[2], Bun.argv[3]);
