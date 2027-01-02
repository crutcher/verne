// Tests of tools/typescript/src/families.ts: what a law says, and why a method gets none.
import { expect, test } from "bun:test";
import codes from "../lib/families/codes.json";
import { type Code, type Law, Cannot } from "../lib/families/evaluate";
import { make } from "../lib/families/generate";
import { argumentsW } from "../lib/families/rows";
import { files } from "../lib/families/table";
import { vW } from "../lib/families/terms";

/** The laws of all methods in the table that come before `f`, and that of `f`. */
function law(f: string, args: string): { said: string; text: string } {
  const laws: Law[] = [];
  for (const file of files)
    for (const m of file.methods) {
      if (m.join) continue;
      try {
        const made = make(m, codes as Code[], laws, file.name);
        laws.push(made.law);
        if (m.f === f && m.args.join() === args) return { said: vW(made.law.result), text: made.text };
      } catch (e) { if (!(e instanceof Cannot) || (m.f === f && m.args.join() === args)) throw e; }
    }
  throw new Error("not in the table");
}

test("a law gives the result as arithmetic over whole numbers", () => {
  expect(law(">", "T,T").said).toBe("y < x");
  expect(law("min", "T,T").said).toBe("y if y < x, else x");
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

test("arguments in words", () => {
  expect(argumentsW(["T", "T"])).toBe("two integers of one type");
  expect(argumentsW(["T", "int64"])).toBe("an integer of any type, an `Int64`");
  expect(argumentsW(["missing", "T"])).toBe("`missing`, an integer of any type");
  expect(argumentsW(["T", "T"], "unsigned")).toBe("two unsigned integers of one type");
});
