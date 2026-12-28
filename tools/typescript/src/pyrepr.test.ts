// Tests of tools/typescript/lib/pyrepr.ts's float helpers (#2117): Python's float repr, round and `g`
// format, and json.dumps with PyFloat values and separators. The expected strings are Python 3's.
import { expect, test } from "bun:test";
import { PyFloat, pyDumps, pyFloatRepr, pyG, pyRoundTo } from "../lib/pyrepr.ts";

test("a float as Python's repr writes it", () => {
  const cases: [number, string][] = [[1, "1.0"], [0.25, "0.25"], [85, "85.0"], [1e16, "1e+16"], [1.5e-5, "1.5e-05"], [0.0001, "0.0001"],
    [123456789.123, "123456789.123"], [0.1 + 0.2, "0.30000000000000004"], [12345678901234567, "1.2345678901234568e+16"], [-2.5, "-2.5"], [-0, "-0.0"], [0, "0.0"]];
  for (const [x, text] of cases) expect(pyFloatRepr(x)).toBe(text);
});

test("round(x, n) rounds the exact binary value, a tie to even", () => {
  expect(pyRoundTo(2.675, 2)).toBe(2.67);  // 2.67499999...
  expect(pyRoundTo(0.125, 2)).toBe(0.12);  // an exact tie
  expect(pyRoundTo(0.375, 2)).toBe(0.38);
  expect(pyRoundTo(2.5, 0)).toBe(2);
  expect(pyRoundTo(3.5, 0)).toBe(4);
  expect(pyRoundTo(1 / 3, 1)).toBe(0.3);
  expect(pyRoundTo(1234.5678, 2)).toBe(1234.57);
  expect(pyRoundTo(-0.25, 1)).toBe(-0.2);
});

test("format(x, 'g')", () => {
  expect([85, 0.5, 260, 1234567, 0.00001, 100000, 2.0000001].map(pyG)).toEqual(["85", "0.5", "260", "1.23457e+06", "1e-05", "100000", "2"]);
});

test("json.dumps: floats as Python writes them, the compact separators, and DEL escaped", () => {
  const data = { a: [new PyFloat(1), 1, new PyFloat(0.5), null], b: { c: "\x7fé" } };
  expect(pyDumps(data, { separators: [",", ":"], ensureAscii: true })).toBe('{"a":[1.0,1,0.5,null],"b":{"c":"\\u007f\\u00e9"}}');
  expect(pyDumps(data)).toBe('{"a": [1.0, 1, 0.5, null], "b": {"c": "\x7fé"}}');
  expect(pyDumps([new PyFloat(2), []], { indent: 1 })).toBe("[\n 2.0,\n []\n]");
  expect(JSON.stringify(new PyFloat(2))).toBe("2");
});
