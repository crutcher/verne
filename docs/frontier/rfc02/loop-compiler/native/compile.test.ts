// Run from this directory with bun test compile.test.ts.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { analyse, compile, paths } from "./compile.ts";

function fixture(name: string) {
  return readFileSync(`${import.meta.dir}/../bench/ir/${name}.txt`, "utf8");
}

test("only a full trip to the single backedge earns credit", () => {
  const loops: [string, number, number[]][] = [
    ["gcd", 3, [20, 23]],
    ["collatz", 6, [36, 29, 37, 30]],
    ["prime", 3, [25]],
    ["lcg", 3, [18]],
    ["sum", 3, [15]],
    ["oldsum", 3, [15]],
    ["first", 3, [17]],
    ["last", 3, [18]],
    ["infinite", 3, [10]],
    ["countdown", 3, [14]],
    ["toggle", 9, [23, 22]],
    ["trap", 4, [18]],
  ];
  for (const [name, head, fuel] of loops) {
    const { head: pc, routes } = analyse(fixture(name));
    expect(pc).toBe(head);
    expect(routes.map(r => r.fuel)).toEqual(fuel);
    expect(routes.map(r => r.need)).toEqual(fuel);
    expect(routes.map(r => r.steps)).toEqual(name === "countdown" ? [19] : name === "oldsum" ? [20] : fuel);
  }
  // Prime's pc 21 returns a result. No compiled path includes that pc.
  expect(paths(fixture("prime"))[0]).not.toContain(21);
});

test("read the old n before changing b and n in the same branch", () => {
  const { live, routes } = analyse(fixture("gcd"));
  expect([...live.keys()]).toEqual([2, 3]);
  expect(routes[1]!.output.get(3)).toBe(live.get(2));
  expect(routes[1]!.output.get(2)?.name).toBe("v26");
});

test("the entry guards distinguish Bool and Int64", () => {
  const { live, routes } = analyse(fixture("toggle"));
  expect(live.get(2)?.kind).toBe("Int");
  expect(live.get(3)?.kind).toBe("Bool");
  expect(live.get(4)?.kind).toBe("Int");
  for (const route of routes) expect(route.code.find(s => s.pc === 30)?.boolEq).toBe(true);
});

test("a callee near the backedge needs fuel beyond the caller's own cost", () => {
  const loop = "Main.>\n_2\n%1(%2, Int64(0x0))\ngoto #1\n";
  const [r] = analyse(loop).routes;
  expect([r!.fuel, r!.need, r!.steps]).toEqual([4, 8, 9]);
});

test("changing the order of the input listings changes the code table", () => {
  const module = compile([fixture("toggle"), fixture("sum")]);
  expect(module).toContain("0 => 9,");
  expect(module).toContain("1 => 3,");
});

test("decline effects, outer SSA dependencies and nested loops", () => {
  expect(() => analyse("Main.println\n_2\n%1(%2)\ngoto #1\n")).toThrow("unsupported operand");
  expect(() => analyse("_2\n_3 = %1\ngoto #2\n")).toThrow("SSA read without definition");
  expect(() => analyse("_2\n_3\ngoto #2 if not %2\ngoto #1\n")).toThrow("multiple backedges");
});
