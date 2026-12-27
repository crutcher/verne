// Changes here affect scratch copies only. The checker still has to
// accept each jump and Rattle still has to prove each generated kernel.
import { readFileSync, writeFileSync } from "node:fs";
import { strict as check } from "node:assert";
import { methods } from "../melt-rattle/examples";

const w = process.env.EVAL_WORK!;
const read = (file: string) => readFileSync(file, "utf8");
function edit(path: string, before: string, after: string) {
  const old = read(path);
  check.equal(old.split(before).length, 2, path + " changed at " + before);
  writeFileSync(path, old.replace(before, () => after));
}

if (process.argv[2] === "prepare") {
  // Make define_method available to the top-level redefinition example.
  // Its type number is the old declaration count. No events are added here.
  const image = "unknown-inputs/src/ProgramImage.antt";
  writeFileSync(image, read(w + "/export/ProgramImage.antt"));
  edit(image, "from std.List use List,", "from std.List use ◌++◌, List,");
  const name = [...new TextEncoder().encode("#define_method")].join(", ");
  edit(image, "types = declarations;", "types = declarations ++ [ a_builtin [ " + name + " ] 0 Builtin.define_method ];");
  edit("melt-rattle/prepare.ts", 'process.env.TOP = "1";', "delete process.env.TOP;");
  // End a path before peeking into a suspended caller.
  const start = "function halve(v: V): [V, V] {";
  edit("melt-proof/emit.ts", start, start + '\n      if (isReg(v) && !v.natural && v.i === 1) throw new Leave("caller");');
  console.log(methods.map(([m,key]) => {
    const signature = read("melt-rattle/"+key+"/src/lib.rt").match(/pub fn \w+\(left: u64, ([^)]+)\)/);
    check(signature);
    return "Program:" + m + ":" + signature[1].split(",").length;
  }).join(" "));
}

if (process.argv[2] === "nested") {
  // Let the printer see a second opaque register in every state.
  // Refuse a jump that fails to pass BOTH values unchanged.
  const r = "melt-rattle/";
  edit(r+"wire.ts", "[...any], [0]", "[...any], [0, 1]");
  edit(r+"wire.ts", 'check.equal(take(), 1);\n          check.deepEqual(trees[take()], [2, 0], "jump must preserve heap");',
    'check.equal(take(), 2);\n          check.deepEqual(trees[take()], [2, 0]);\n          check.deepEqual(trees[take()], [2, 1]);');
  edit(r+"graph.ts", "[ any 0 ]", "[ any 0, any 1 ]");
  const words = r+"src/Words.antt";
  edit(words, "pub heap : V", "pub heap : V\n  pub caller : V");
  writeFileSync(words, read(words).replaceAll("[ known c.heap ]", "[ known c.heap, known c.caller ]")
    .replace("[ c.heap ]", "[ c.heap, c.caller ]"));
  // Use the same graph-to-contract reader as the existing kernels.
  const verify = read(r+"verify.ts").split("const trial=graph(");
  check.equal(verify.length,2);
  writeFileSync(r+"verify.ts",verify[0]);
}
