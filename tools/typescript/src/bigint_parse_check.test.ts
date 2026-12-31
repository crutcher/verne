import { expect, test } from "bun:test";
import { compareAnswers, driverInput, juliaProgram, readCases } from "./bigint_parse_check.ts";

const cases = readCases();

test("the sign corpus covers every prefix and digit once", () => {
  const prefixes = ["", "+", "-", "++", "+-", "-+", "--"];
  const digits = [..."0123456789"];
  const expected = prefixes.flatMap(prefix => digits.map(digit => prefix + digit));
  const signs = cases.filter(entry => entry.group === "sign");
  expect(signs.map(entry => entry.text)).toEqual(expected);
  expect(signs.filter(entry => entry.grammar !== entry.rc2).map(entry => entry.text))
    .toEqual(["+-", "--"].flatMap(prefix => digits.map(digit => prefix + digit)));
});

test("the answers follow the decimal grammar", () => {
  for (const { text, grammar } of cases) {
    const matched = /^[+-]?[0-9]+/.exec(text);
    expect(grammar).toBe(matched?.[0] === text ? BigInt(text).toString() : "nothing");
  }
});

test("the driver and program get the same whitespace bytes", () => {
  const whitespace = cases.filter(entry => ["1 2", "1\n2", "1\u00a02"].includes(entry.text));
  expect(driverInput(whitespace)).toBe("fromtext 312032 a\nfromtext 310a32 a\nfromtext 31c2a032 a\n");
  expect(juliaProgram(whitespace)).toBe(
    'println(tryparse(BigInt, "1 2"))\nprintln(tryparse(BigInt, "1\\n2"))\nprintln(tryparse(BigInt, "1\u00a02"))\n',
  );
});

test("rc2 zero is allowed only for the recorded inputs", () => {
  const zero = cases.filter(entry => ["+0", "+-0", "--0"].includes(entry.text));
  const observed = "0\n0\n0\n";
  expect(compareAnswers(zero, observed, "plain").problems).toEqual([]);
  expect(compareAnswers(zero, observed, "patched").problems).toEqual([
    'Patched Julia "+-0": expected nothing, got "0"',
    'Patched Julia "--0": expected nothing, got "0"',
  ]);
});

test("every response has a line and belongs to its input", () => {
  const digits = cases.slice(1, 3);
  expect(() => compareAnswers(digits, "1\n", "plain")).toThrow("expected 2 newline-terminated answer lines");
  expect(() => compareAnswers(digits, "1\n2\n3\n", "plain")).toThrow("expected 2 newline-terminated answer lines");
  expect(() => compareAnswers(digits, "1\n2", "plain")).toThrow("expected 2 newline-terminated answer lines");
  expect(compareAnswers(digits, "2\n1\n", "plain").problems).toEqual([
    'Plain Julia "1": expected 1, got "2"',
    'Plain Julia "2": expected 2, got "1"',
  ]);
});
