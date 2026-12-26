// Tests of tools/typescript/src/builtins_audit.ts (#2725).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { AUDIT, audit, BEFORE, groupSources, parseAudit, problems, readProbe, render, UNSTATED } from "./builtins_audit.ts";
import { parse as parseTable, TABLE } from "./builtins_table.ts";

const PROBE = [
  "row\tegal\t===\tbuiltin\tCore\t1",
  "row\tadd_float\tadd_float\tintrinsic\tCore.Intrinsics\t1",
  "row\tplus\t+\tgeneric\tBase\t157",
  "method\tplus\tbase/int.jl:88\tTuple{typeof(+), T, T} where T<:BitInteger",
  "callee\tplus\tbase/int.jl:88\tintrinsic\tadd_int",
  "method\tplus\tbase/bool.jl:145\tTuple{typeof(+), Bool, Bool}",
  "method\tplus\tbase/int.jl:1098\tTuple{typeof(+), Integer, Integer}",
  "row\trem\trem\tgeneric\tBase\t140",
  "method\trem\tbase/int.jl:625\tTuple{typeof(rem), Int8, Type{Int8}}",
  "method\trem\tbase/int.jl:625\tTuple{typeof(rem), Int16, Type{Int8}}",
  "",
].join("\n");

test("a builtin or an intrinsic is a primitive; a generic function, a stand-in with the methods it covers", () => {
  const rows = audit(readProbe(PROBE), new Map([["plus", BEFORE]]));
  expect(rows.map((r) => [r.key, r.cls, r.rc1, r.covers, r.sources, r.reason])).toEqual([
    ["egal", "primitive", "Core.Builtin", null, "-", "-"],
    ["add_float", "primitive", "Core.IntrinsicFunction", null, "-", "-"],
    ["plus", "stand-in", "Base", 3, "base/bool.jl:145;base/int.jl:88,1098", BEFORE],
    // Methods an `@eval` loop defines share a line: each is counted, the line given once.
    ["rem", "stand-in", "Base", 2, "base/int.jl:625", UNSTATED],
  ]);
  expect(groupSources(["b.jl:10", "a.jl:9", "b.jl:2", "b.jl:10"])).toBe("a.jl:9;b.jl:2,10");
  expect(() => audit(readProbe("row\tzz\tzz\tmissing\t-\t0\n"), new Map())).toThrow(/names nothing in rc1/);
});

test("the table round-trips, and the check names a row with no class, a wrong class, or a stand-in with no reason", () => {
  const rows = audit(readProbe(PROBE), new Map([["plus", BEFORE], ["rem", "the prelude can't load int.jl yet, #2065"]]));
  const back = parseAudit(render(rows));
  expect(render(back)).toBe(render(rows));
  const table = rows.map(({ key, name }) => ({ key, name }));
  expect(problems(table, back)).toEqual([]);
  // A row builtins.tsv gained, not yet classed.
  expect(problems([...table, { key: "sqrt", name: "sqrt" }], back)[0]).toMatch(/row 5, sqrt \(sqrt\), has no class/);
  // A row renamed there.
  expect(problems([{ key: "egal", name: "≡" }, ...table.slice(1)], back)[0]).toMatch(/row 1, egal \(≡\), has no class/);
  // A row it dropped.
  expect(problems(table.slice(0, 3), back)[0]).toMatch(/rem isn't a row of/);
  const unstated = parseAudit(render(audit(readProbe(PROBE), new Map([["plus", BEFORE]]))));
  expect(problems(table, unstated)).toEqual([expect.stringMatching(/rem \(rem\) is a stand-in for rc1's Base.rem.*say in its reason column why/)]);
  const wrong = back.map((r) => (r.key === "egal" ? { ...r, cls: "stand-in" as const } : r));
  expect(problems(table, wrong)).toEqual([expect.stringMatching(/egal is Core.Builtin in rc1, so it is a primitive, not stand-in/), expect.stringMatching(/egal \(===\) is a stand-in/)]);
  expect(() => parseAudit("key\tname\n")).toThrow(/the header must be/);
  expect(() => parseAudit(render(rows).replace("primitive", "builtin"))).toThrow(/class is primitive or stand-in/);
});

test("the checked-in audit classes every row of builtins.tsv, in order, each stand-in with its reason", () => {
  const table = parseTable(readFileSync(join(ROOT, TABLE), "utf8"));
  const rows = parseAudit(readFileSync(join(ROOT, AUDIT), "utf8"));
  expect(problems(table, rows)).toEqual([]);
  const egal = rows.find((r) => r.name === "===");
  expect(egal?.cls).toBe("primitive");
  expect(rows.find((r) => r.name === "+")?.cls).toBe("stand-in");
});
