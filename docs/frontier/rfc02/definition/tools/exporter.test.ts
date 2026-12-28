// Small programs that the exporter once got wrong, one test for each fault. Needs Julia 1.14.0-rc1:
//
//     JULIA=.../bin/julia bun test ./exporter.test.ts [-t NAME]
//
// RFC02 names another copy of docs/frontier/rfc02 to test instead of this one, such as an older commit written out with `git archive`.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const { JULIA } = process.env;
if (!JULIA) throw Error("Set JULIA to the julia of 1.14.0-rc1");
setDefaultTimeout(300_000);
const programs = join(import.meta.dir, "programs/exporter"), from = resolve(process.env.RFC02 ?? join(import.meta.dir, "../.."));
// A copy, since the exporter writes the image of a single call beside the definition
const work = mkdtempSync(join(tmpdir(), "exporter-")), tools = join(work, "definition/tools"), exporter = join(tools, "export.jl");
for (const x of ["definition/tools", "definition/src", "definition/prelude", "definition/table.tsv", "yardstick"])
  cpSync(join(from, x), join(work, x), { recursive: true });
afterAll(() => rmSync(work, { recursive: true, force: true }));

type Said = { code: number; out: string; err: string };
function run(command: string[]): Said {
  const p = Bun.spawnSync(command, { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() };
}
const flags = ["-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
const julia = (...args: string[]) => run([JULIA, ...flags, ...args]);
/** Both streams as one, in the order in which they were written. */
const joined = (...args: string[]) => run(["sh", "-c", 'exec "$@" 2>&1', "sh", JULIA, ...flags, ...args]).out;
const at = (name: string) => join(programs, name + ".jl");
const imageOf = (file: string) => file.split("/").pop()!.replace(/\.jl$/, "").replace(/^./, c => c.toUpperCase()) + "Image.antt";

/** Exports a file of programs. `image` is undefined if none was written. */
function batch(file: string, ...more: string[]): Said & { image?: string } {
  const out = mkdtempSync(join(work, "out-")), path = join(out, imageOf(file));
  const said = julia(exporter, "--batch", file, out, ...more);
  return { ...said, image: existsSync(path) ? readFileSync(path, "utf8") : undefined };
}
/** The row of a program in an image: its answer, and the bytes that it writes to the two streams. */
const row = (image: string | undefined, f: string) => image?.split("\n").find(l => l.startsWith(`  (struct typeof⟨${f}⟩ empty, `));
const bytes = (s: string) => s ? "(" + [...Buffer.from(s)].join(" ∷ ") + " ∷ [])" : "[]";

test("binders: types that are alike keep the variables that they bind", () => {
  const { image } = batch(at("binders"));
  const means = (n: string) => image!.match(new RegExp(`^  means \\d+ '${n}' \\(constant \\(some \\(typ (.*)\\)\\)\\),?  -- \\d+ Main\\.${n}$`, "m"))![1]!;
  const [a, b] = [means("A"), means("B")];
  expect(means("Alias")).toBe(a);
  expect(b).not.toBe(a);
  expect(means("C")).toBe(`(union Nothing ${a})`);
  expect(means("D")).toBe(`(union Nothing ${b})`);
});
