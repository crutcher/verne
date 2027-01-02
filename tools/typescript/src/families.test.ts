// Tests of tools/typescript/src/families.ts: what a law says, and why a method gets none.
import { expect, test } from "bun:test";
import codes from "../lib/families/codes.json";
import { cautious, changes, split } from "../lib/families/codes";
import { type Code, type Law, Cannot } from "../lib/families/evaluate";
import { make } from "../lib/families/generate";
import { argumentsW, needsW } from "../lib/families/rows";
import { files } from "../lib/families/table";
import { vJ, vW } from "../lib/families/terms";

/** The laws of all methods in the table that come before `f`, and that of `f`. */
function law(f: string, args: string): { said: string; asked: string; text: string; needs: string } {
  const laws: Law[] = [];
  for (const file of files)
    for (const m of file.methods) {
      if (m.join) continue;
      try {
        const made = make(m, codes as Code[], laws, file.name);
        laws.push(made.law);
        if (m.f === f && m.args.join() === args) return { said: vW(made.law.result), asked: vJ(made.law.result), text: made.text, needs: needsW(made.run.needs) };
      } catch (e) { if (!(e instanceof Cannot) || (m.f === f && m.args.join() === args)) throw e; }
    }
  throw new Error("not in the table");
}

test("a law gives the result as arithmetic over whole numbers", () => {
  expect(law(">", "T,T").said).toBe("y < x");
  expect(law("min", "T,T").said).toBe("y if y < x, else x");
});

test("the same result in words, and as the Julia program that asks for it", () => {
  const own = law("getproperty", "core,ifelse");
  expect(own.said).toBe("Core's own `ifelse`");
  expect(own.asked).toBe("Core.ifelse");
});

test("the final theorem has no condition of its own, and one proof serves ten types", () => {
  const { text } = law(">", "T,T");
  expect(text).toContain("In T x → In T y → cl.Calls bs0 w0 wm.warm wm.warm");
  expect(text.match(/pub greater-body :/g)?.length).toBe(1);
});

test("a method that calls one without a law says which", () => {
  let why: unknown;
  try { law("max", "chr,chr"); } catch (e) { why = e; }
  expect(why).toBeInstanceOf(Cannot);
  expect((why as Cannot).what).toContain("isless");
});

test("the table says all that the record asks for", () => {
  expect(law("isequal", "T,T").needs).toBe("names: `==`, `Bool`; laws: Core's `typeassert`");
  expect(law("cmp", "T,T").needs).toBe("names: `ifelse`, `isless`; laws: `ifelse`, `isless`");
  expect(law("isnan", "T").needs).toBe("always");
});

test("arguments in words", () => {
  expect(argumentsW(["T", "T"])).toBe("two integers of one type");
  expect(argumentsW(["T", "int64"])).toBe("an integer of any type, an `Int64`");
  expect(argumentsW(["missing", "T"])).toBe("`missing`, an integer of any type");
  expect(argumentsW(["T", "T"], "unsigned")).toBe("two unsigned integers of one type");
});

test("the printer's answer becomes entries, and what changed is named", () => {
  const entry = (f: string, settled: boolean, code: string[]) => ({ f, args: "i i", sp: [], nargs: 3, va: false, slots: ["x", "#unused#"], code, settled, builtin: false });
  const before = [entry("cmp", true, ["ret _2"]), entry("max", false, ["ret _2"]), entry("min", true, ["ret _2"])] as Code[];
  const answer = [{ ...entry("cmp", true, ["ret _3"]), slots: ["x", "#unused#15540"] }, entry("max", true, ["ret _2"]), { f: "copy", args: "c", none: "Unsupported(1582)" }].map(e => JSON.stringify(e)).join("\n") + "\n";
  const { codes, none } = split(answer), now = cautious(before, codes);
  expect(none).toEqual([{ call: "copy c", why: "Unsupported(1582)" }]);
  expect(now.map(c => c.settled)).toEqual([true, false]);
  expect(now[0]!.slots).toEqual(["x", "#unused#"]);
  expect(changes(before, now)).toEqual(["changed: cmp i i", "gone: min i i"]);
});
