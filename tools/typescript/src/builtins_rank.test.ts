// Tests of tools/typescript/src/builtins_rank.ts (#2725).
import { expect, test } from "bun:test";
import { lowers, markdown, rank, readCallees, readFunctions, readInventory, readStandins, renderTsv } from "./builtins_rank.ts";

const PROBE = [
  "row\tplus\t+\tgeneric\tBase\t157",
  "method\tplus\tbase/int.jl:88\tsig",
  "callee\tplus\tbase/int.jl:88\tintrinsic\tadd_int",
  "method\tplus\tbase/float.jl:487\tsig",
  "callee\tplus\tbase/float.jl:487\tintrinsic\tadd_float",
  "callee\tplus\tbase/float.jl:487\tintrinsic\tadd_float",
  "row\tne\t!=\tgeneric\tBase\t2",
  "method\tne\tbase/operators.jl:280\tsig",
  "callee\tne\tbase/operators.jl:280\tgeneric\tBase.==",
  "callee\tne\tbase/operators.jl:280\tgeneric\tBase.!",
  "row\tne_sign\t≠\tgeneric\tBase\t2",
  "method\tne_sign\tbase/operators.jl:280\tsig",
  "row\tlen\tlength\tgeneric\tBase\t85",
  "method\tlen\tbase/tuple.jl:30\tsig",
  "callee\tlen\tbase/tuple.jl:30\tbuiltin\tnfields",
  "callee\tlen\tbase/tuple.jl:30\tbuiltin\t_apply_iterate",
  "method\tlen\tbase/tuple.jl:165\tsig",
  "callee\tlen\tbase/tuple.jl:165\tgeneric\tBase.promote",
  "",
].join("\n");

// file, ?, index, line, byte, length, forms, outcome
const INVENTORY = [
  "base/int.jl\t\t1\t80\t0\t1\tf\tlowers",
  "base/int.jl\t\t2\t90\t0\t1\tf\trefused",
  "base/float.jl\t\t1\t480\t0\t1\tf\tlowers",
  "base/operators.jl\t\t1\t280\t0\t1\tf\tlowers",
  "base/tuple.jl\t\t1\t20\t0\t1\tf\tlowers",
  "base/tuple.jl\t\t2\t160\t0\t1\tf\tlowers",
].join("\n");

test("a method's statement is the last one starting at or above its line", () => {
  const inv = readInventory(INVENTORY);
  expect(lowers(inv, "base/int.jl:88")).toBe(true);
  expect(lowers(inv, "base/int.jl:90")).toBe(false);
  expect(lowers(inv, "base/int.jl:79")).toBeNull();
  expect(lowers(inv, "base/none.jl:1")).toBeNull();
});

test("stand-ins rank ready first, then those that only lower short, then those that need primitives; by programs within", () => {
  const rows = rank({
    table: [
      { key: "plus", name: "+", kind: "op", aliasOf: null },
      { key: "ne", name: "!=", kind: "op", aliasOf: null },
      { key: "ne_sign", name: "≠", kind: "alias", aliasOf: "ne" },
      { key: "len", name: "length", kind: "op", aliasOf: null },
      { key: "add_float", name: "add_float", kind: "intrinsic", aliasOf: null },
      { key: "not", name: "!", kind: "op", aliasOf: null },
      { key: "eq", name: "==", kind: "op", aliasOf: null },
    ],
    audit: [
      { key: "plus", name: "+", cls: "stand-in", rc1: "Base" },
      { key: "ne", name: "!=", cls: "stand-in", rc1: "Base" },
      { key: "ne_sign", name: "≠", cls: "stand-in", rc1: "Base" },
      { key: "len", name: "length", cls: "stand-in", rc1: "Base" },
      { key: "add_float", name: "add_float", cls: "primitive", rc1: "Core.IntrinsicFunction" },
    ],
    callees: readCallees(PROBE),
    inventory: readInventory(INVENTORY),
    prelude: new Map([["base/tuple.jl", [[163, 172]]]]),
    functions: readFunctions("function\tverne\tmethods\tdirect\treach\trefused_direct\trefused_reach\tcalls\nBase.+\thas\t1\t40\t50\t3\t9\t2\nBase.length\thas\t1\t70\t80\t1\t2\t1\n"),
    known: new Set(["_apply_iterate"]),
  });
  // `nfields` is no primitive of the table, and no Core name eval knows: `length` needs it first.
  expect(rows.map((r) => [r.key, r.tier, r.aliases, r.primitives, r.functions, r.prelude, r.lower, r.refused, r.calls])).toEqual([
    ["ne", "ready", ["≠"], [], [], 0, 1, 0, 0],
    ["len", "primitives", [], ["nfields"], ["Base.promote"], 1, 2, 0, 70],
    ["plus", "primitives", [], ["add_int"], [], 0, 2, 0, 40],
  ]);
  expect(renderTsv(rows).split("\n")[1]).toBe("1\tne\t!= ≠\tready\t1\t0\t1\t0\t0\t-\t-\t0\t0\t-");
  expect(markdown(rows)).toContain("| 1 | `!=` `≠` | ready | 1 (0 / 1 / 0) | none | none | not measured | 0 | 0 |");
});

test("a stand-in ready on one level but whose whole chain meets a function Verne lacks ranks as `chain`, its nearest blocker first (#3001)", () => {
  const base = {
    table: [
      { key: "ne", name: "!=", kind: "op", aliasOf: null },
      { key: "ne_sign", name: "≠", kind: "alias", aliasOf: "ne" },
      { key: "not", name: "!", kind: "op", aliasOf: null },
      { key: "eq", name: "==", kind: "op", aliasOf: null },
    ],
    audit: [{ key: "ne", name: "!=", cls: "stand-in", rc1: "Base" }],
    callees: readCallees(PROBE),
    inventory: readInventory(INVENTORY),
    prelude: new Map(),
    functions: null,
    known: new Set<string>(),
  };
  const standins = readStandins("key\tname\tfunction\tmethods\tblockers\tchain\nne\t!=\t!=\t1\t2\tBase.Fix2,Base.memchr\n");
  expect(standins.get("ne")).toEqual(["Base.Fix2", "Base.memchr"]);
  const [ne] = rank({ ...base, standins });
  expect([ne?.tier, ne?.chain]).toEqual(["chain", ["Base.Fix2", "Base.memchr"]]);
  expect(renderTsv([ne!]).split("\n")[1]?.endsWith("\tBase.Fix2,Base.memchr")).toBe(true);
  expect(markdown([ne!])).toContain("| 2 (`Fix2`) |");
  // A chain that meets nothing keeps it ready; one no program reaches isn't measured.
  expect(rank({ ...base, standins: readStandins("h\nne\t!=\t!=\t1\t0\t-\n") })[0]?.tier).toBe("ready");
  expect(rank({ ...base, standins: readStandins("h\nne\t!=\t-\t0\t-\t-\n") })[0]?.chain).toBeNull();
});
