/** Tests of the check that a binary of Verne starts from this tree's Base (`stored_process.ts`). */
import { expect, test } from "bun:test";
import { preludeTexts, processParts, staleProcess } from "./stored_process.ts";

const bytes = (b: Buffer | string) => `[${[...Buffer.from(b)].join(", ")}]`;
const long = (c: string) => Buffer.from(c.repeat(40));

test("a binary is refused when a text of Base or a part of the stored process differs", () => {
  const rt = `pub const INT_JL: [u8; 4] = ${bytes("f(x)")};\npub const ABC_JL: [u8; 1] = ${bytes("g")};\n`;
  const texts = preludeTexts(rt);
  expect(texts.map((t) => [t.name, t.text.toString()])).toEqual([["INT_JL", "f(x)"], ["ABC_JL", "g"]]);
  const process = `const PART_0: [u8; 40] = ${bytes(long("a"))};\nconst PART_1: [u8; 40] = ${bytes(long("b"))};\nconst PART_2: [u8; 1] = [7];\n`;
  // A part of a few bytes says nothing, and is left out.
  expect(processParts(process).length).toBe(2);
  const printer = Buffer.from("..f(x)..g..");
  const good = Buffer.concat([printer, long("b"), long("a")]);
  expect(staleProcess(good, printer, process, texts)).toBeUndefined();
  expect(staleProcess(Buffer.concat([printer, long("a")]), printer, process, texts)).toContain("1 of 2 parts differ");
  expect(staleProcess(Buffer.from("f(y) g"), printer, process, texts)).toBe("it was built with another INT_JL");
  expect(staleProcess(good, Buffer.from("old"), process, texts)).toContain("writes Base's process was built with another INT_JL");
  expect(staleProcess(good, printer, "", texts)).toContain("gave no process");
});
