// For 20 lengths and both kernels, the tree of additions that replay.jl found has to be the one that AnTT gets from the meaning of the
// instructions. These are the only comparisons between the two.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { strict as assert } from "node:assert";

function term(input: string): string {
  let i = 0;
  function parse(): string {
    if (input[i] === "(") {
      ++i;
      const l = parse();
      assert.equal(input[i++], ",");
      const r = parse();
      assert.equal(input[i++], ")");
      return "(plus " + l + " " + r + ")";
    }
    if (input[i] === "z") {
      ++i;
      return "pad";
    }
    const n = input.slice(i).match(/^\d+/);
    assert(n);
    i += n[0].length;
    return "(load " + n[0] + ")";
  }
  const r = parse();
  assert.equal(i, input.length);
  return r;
}

export function compare(dir: string, target: string, limit = 2049) {
  let out = `from std.Option use some
from std.Path use refl, ◌≡◌
from openbase.Trace use load, plus, pad
from openbase.Unique use play
from openbase.Block use baseline, host
from openbase.Walk use prog
from openbase.Short use start

`;
  let count = 0;
  for (const [cpu, c] of [["x86-64", "baseline"], ["native", "host"]]) {
    const data = readFileSync(join(dir, cpu, "trees.txt"), "utf8").trimEnd();
    for (const line of data.split("\n")) {
      const [n, tree] = line.split(" ");
      assert.match(n, /^\d+$/);
      if (+n > limit) continue;
      const name = c + n;
      out += `${name} : play (prog ${c}) 300 (start ${n}) ≡ some (some ${term(tree)})\n${name} = refl\n`;
      ++count;
    }
  }
  writeFileSync(target, out);
  return count;
}

if (import.meta.main) console.log(compare(Bun.argv[2], Bun.argv[3]), "trees to compare");
