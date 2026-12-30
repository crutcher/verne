// Tests of tools/typescript/src/builtins_table.ts (#1766): the table's rules, and the real table's outputs.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { code, lookupRows, main, opRows, parse, rattleBytes, runs, spec, TABLE } from "./builtins_table.ts";

const HEAD = "key\tname\tkind\tprints\tnothrow\tmin\tmax\tflags";
const table = (...rows: string[]) => [HEAD, ...rows].join("\n") + "\n";

test("operations are numbered by place, intrinsics from INTRINSIC_BASE (1000), aliases share", () => {
  const rows = parse(
    table(
      "plus\t+\top\tfalse\tfalse\t1\t-\tfuzz",
      "div_sign\t÷\t=div\tfalse\tfalse\t2\t2\t-",
      "div\tdiv\top\tfalse\tfalse\t2\t2\t-",
      "add_float\tadd_float\tintrinsic\tfalse\tfalse\t2\t2\t-",
    ),
  );
  expect(rows.map((r) => [r.key, r.op])).toEqual([
    ["plus", 1],
    ["div_sign", 2],
    ["div", 2],
    ["add_float", 1000],
  ]);
  expect(lookupRows(rows).map((l) => l.name)).toEqual(["+", "÷", "div", "add_float", "Core.Intrinsics.add_float"]);
});

test("a row added at the end changes no other row's number", () => {
  const a = parse(table("plus\t+\top\tfalse\tfalse\t1\t-\t-", "x\tx\tintrinsic\tfalse\tfalse\t1\t1\t-"));
  const b = parse(table("plus\t+\top\tfalse\tfalse\t1\t-\t-", "x\tx\tintrinsic\tfalse\tfalse\t1\t1\t-", "minus\t-\top\tfalse\tfalse\t1\t2\t-"));
  expect(b.slice(0, 2).map((r) => r.op)).toEqual(a.map((r) => r.op));
});

test("malformed tables are refused, by line", () => {
  expect(() => parse("key\tname\n")).toThrow(/header/);
  expect(() => parse(table("Plus\t+\top\tfalse\tfalse\t1\t-\t-"))).toThrow(/:2: a key/);
  expect(() => parse(table("plus\t+\top\tfalse\tfalse\t1\t-\t-", "plus\t++\top\tfalse\tfalse\t1\t-\t-"))).toThrow(/:3: key plus/);
  expect(() => parse(table("plus\t+\top\tfalse\tfalse\t1\t-\t-", "plus2\t+\top\tfalse\tfalse\t1\t-\t-"))).toThrow(/:3: name \+/);
  expect(() => parse(table("a\ta\t=b\tfalse\tfalse\t1\t-\t-"))).toThrow(/names no op row/);
  expect(() => parse(table("a\ta\top\tmaybe\tfalse\t1\t-\t-"))).toThrow(/true or false/);
  expect(() => parse(table("a\ta\top\tfalse\tfalse\t1\t-\tshiny"))).toThrow(/unknown flag/);
  expect(() => parse(table("a\ta\tintrinsic\tfalse\tfalse\t1\t-\tcore"))).toThrow(/only the flag proc/);
  expect(parse(table("a\ta\tintrinsic\tfalse\tfalse\t1\t-\tproc"))[0]?.flags.has("proc")).toBe(true);
  expect(() => parse(table("a\tCore.Intrinsics.b\top\tfalse\tfalse\t1\t-\t-", "b\tb\tintrinsic\tfalse\tfalse\t1\t1\t-"))).toThrow(/derived/);
});

test("byte strings and runs", () => {
  expect(rattleBytes("÷")).toBe("\\xc3\\xb7");
  expect(rattleBytes('a"\\')).toBe("a\\x22\\x5c");
  expect(runs([47, 21, 42, 43, 44, 31, 34])).toEqual([
    [21, 21],
    [31, 31],
    [34, 34],
    [42, 44],
    [47, 47],
  ]);
});

test("the real table: today's numbers, and its outputs are current", () => {
  const rows = parse(readFileSync(join(ROOT, TABLE), "utf8"));
  const op = (k: string) => rows.find((r) => r.key === k)?.op;
  expect([op("plus"), op("println"), op("tuple"), op("colon"), op("char"), op("add_float")]).toEqual([1, 22, 28, 33, 53, 1000]);
  expect(opRows(rows).length).toBeGreaterThanOrEqual(57);
  expect(main(["--check"])).toBe(0);
});

test("each operation has a key-named test and constant, in code and spec", () => {
  const rows = parse(table("plus\t+\top\tfalse\tfalse\t1\t-\t-", "div_sign\t÷\t=div\tfalse\tfalse\t2\t2\t-", "div\tdiv\top\tfalse\tfalse\t2\t2\t-", "add_float\tadd_float\tintrinsic\tfalse\tfalse\t2\t2\t-"));
  const c = code(rows);
  const s = spec(rows);
  expect(s).toContain("unfoldable pub op_of : List ℕ → ℕ");
  expect(c).toContain("pub fn op_of(n: &[u8]) -> u64\n    ensures { result ≡ spec.op_of n.now }\n{\n    op_of_from_0(n)\n}");
  expect(c).toContain("pub(crate) fn is_div(k: u64) -> bool\n    ensures { result ≡ spec.is_div k }\n{\n    k == 2\n}");
  expect(c).toContain("pub const OP_ADD_FLOAT: u64 = 1000;");
  expect(c).not.toContain("is_div_sign");
  expect(s).toContain("abbrev pub OP_DIV : ℕ\nOP_DIV = 2\n\nabbrev pub is_div : ℕ → Bool\nis_div k = eqb k OP_DIV");
  expect(s).toContain('is_intrinsic_name x =\n  same x (bytes "add_float")\n');
  expect(c).toContain('    same(x, b"add_float")\n}');
});
