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

test("start: a program that changes a global ends the export", () => {
  for (const name of ["state", "edge", "lamp"]) {
    const { code, err, image } = batch(at(name));
    expect([name, code, image]).toEqual([name, 1, undefined]);
    expect(err).toContain(`a program global changed during export, when ${name === "lamp" ? "t002" : "t001"} ran`);
  }
  const call = julia(exporter, join(programs, "lamp.jl"), "t002()", "LampImage");
  expect(call.err).toContain("a program global changed during export");
  expect(existsSync(join(work, "definition/src/LampImage.antt"))).toBe(false);
  expect(row(batch(at("cycle")).image, "t001")).toContain("bits Bool 1, [], [])");
  expect(julia(at("snapshot"), exporter)).toEqual({ code: 0, out: "", err: "" });
});

test("start: where the exporter's interpreter and Julia differ, a second Julia decides", () => {
  // Julia's compiled code is wrong, here and there alike. Its answer counts, and the row says both
  const branch = row(batch(at("branch")).image, "t001");
  expect(branch).toContain("bits Bool 1, [], [])");
  expect(branch).toContain("; the toy answers false, and rc1 answers true");
  // The second run saw what the first one left inside a function's code
  const hidden = batch(at("hidden")).image;
  expect(row(hidden, "t001")).toBeUndefined();
  expect(hidden).toContain("--     t001: not judged: the toy answers 1, and rc1 answers 2, and another rc1 answers 1");
  const call = julia(exporter, at("hidden"), "t001()", "HiddenImage");
  expect(call.err).toContain("not judged: the toy answers 1, and rc1 answers 2");
  expect(existsSync(join(work, "definition/src/HiddenImage.antt"))).toBe(false);
});

/** A script as the yardstick sees it: lowered statement by statement in one process, and run from there in another. */
function lowered(file: string, docs = false) {
  const stem = join(mkdtempSync(join(work, "lowered-")), file.split("/").pop()!.replace(/\.\w+$/, "")), wrapped = stem + ".jl";
  const first = julia(join(work, "yardstick/lower.jl"), ...(docs ? ["--docs"] : []), file, stem + ".jls");
  writeFileSync(wrapped, readFileSync(join(work, "yardstick/wrapped.jl"), "utf8").replaceAll("@DOCS@", String(docs)).replaceAll("@PATH@", JSON.stringify(stem + ".jls")));
  return { first, wrapped, second: ["-e", "include(ARGS[1]); include(ARGS[2]); t001()", exporter, wrapped] };
}
/** Julia on the script itself. The name is the one that lower.jl gives it, since a warning says where it comes from. */
const direct = (file: string) => ["-e", 'include_string(Main, read(ARGS[1], String), "program.jl")', file];
function same(name: string, file = at(name)) {
  const { first, second } = lowered(file), plain = julia(...direct(file));
  expect(plain.code).toBe(0);
  expect(first.err).not.toContain("CANT ");
  expect(julia(...second)).toEqual(plain);
  return plain;
}

test("name: the first function without a name is #1", () => {
  expect(same("one").out).toBe("#1\n");
});

test("once: a statement is lowered once, and written down before it runs", () => {
  expect(same("two").out).toBe("#1\n#3\n");
  expect(same("sharing").out).toBe("true\n1\n");
  expect(row(batch(lowered(at("two")).wrapped).image, "t001")).toContain(`${bytes("#1\n#3\n")}, [])`);
});

test("edition: a script is parsed with the syntax of Main", () => {
  expect(same("typegroup").out).toBe("true\n");
});

test("warnings: what Julia writes while it lowers a statement comes before that statement", () => {
  for (const name of ["warning", "expansion"]) {
    const plain = same(name), { wrapped, second } = lowered(at(name));
    expect(joined(...second)).toBe(joined(...direct(at(name))));
    expect(row(batch(wrapped).image, "t001")).toContain(`${bytes(plain.out)}, ${bytes(plain.err)})`);
    if (name === "warning") expect(plain.err).toMatch(/^before\n┌ Warning: Assignment to `s` in soft scope/);
    else expect(plain.out).toBe("A1B");
  }
  // an example of the documentation: the prompt shows nothing more
  const example = join(work, "example.in");
  writeFileSync(example, "macro m() print(1) end;\n\x01\n@m\n\x01\n");
  expect(julia(...lowered(example, true).second).out).toBe("1");
});

test("warnings: an expansion that writes to both streams is refused", () => {
  const { first, wrapped } = lowered(at("both"));
  expect(first.err).toContain("CANT one expansion writes to both streams in unknown order");
  const { code, err, image } = batch(wrapped);
  expect([code, image]).toEqual([1, undefined]);
  expect(err).toContain("cannot replay a rejected statement");
});

test("streams: a warning from Julia's C code is in the row of the program that caused it", () => {
  const { err, image } = batch(at("import"));
  const warning = (to: string) => `WARNING: import of A.origin into ${to} conflicts with an existing identifier; ignored.\n`;
  expect(err).toBe("");
  const wrote = { t001: ["", ""], t002: ["", warning("B")], t003: ["", "from Julia\n"], t004: ["before after\n", `left\n${warning("C")}right\n`], t005: ["", ""] };
  for (const [f, [one, two]] of Object.entries(wrote)) expect(row(image, f)).toContain(`struct Nothing empty, ${bytes(one!)}, ${bytes(two!)})`);
});

test("alone: a script may give its own meaning to every name that the tools use", () => {
  for (const f of ["+", "push!", "serialize", "open", "write", "println", "Ref", "length", "getindex"]) {
    const file = join(work, "shadow.jl");
    writeFileSync(file, `${f}(x, y) = nothing\nBase.println(2)\nBase.println(3)\n`);
    expect([f, same(f, file).out]).toEqual([f, "2\n3\n"]);
  }
});

test("alone: a script finds nothing in Main that a plain Julia doesn't have", () => {
  const plain = julia(...direct(at("alone"))), { first, wrapped } = lowered(at("alone")), { image } = batch(wrapped);
  expect(plain.code).toBe(0);
  expect(plain.out).toBe("Symbol[]\n21ScriptSetup()\n[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]\n");
  expect(first).toEqual(plain);
  expect(row(image, "t001")).toContain(`${bytes(plain.out)}, ${bytes(plain.err)})`);
});

test("alone: an example may define a show and a println", () => {
  const file = join(work, "shows.in");
  writeFileSync(file, ["show(x) = 1", "println(x) = 2;", "print(x) = 3;", "showerror(x, y) = 4;", "[1, 2]", "error(5)", "x = 6"].join("\n\x01\n"));
  const shown = julia(join(work, "yardstick/show_inputs.jl"), file);
  expect(shown).toEqual({ code: 0, out: "show (generic function with 1 method)\n2-element Vector{Int64}:\n 1\n 2\nERROR: 5\n6\n", err: "" });
  expect(julia(...lowered(file, true).second)).toEqual(shown);
});

test("alone: a statement that got lost is noticed", () => {
  const { wrapped } = lowered(at("two")), data = wrapped.replace(/\.jl$/, ".jls");
  const cut = `using Serialization; (tag, inputs, bytes, n) = deserialize(ARGS[1]); serialize(ARGS[1], (tag, inputs, bytes, n + 1))`;
  expect(julia("-e", cut, data).code).toBe(0);
  const { code, err, image } = batch(wrapped);
  expect([code, image]).toEqual([1, undefined]);
  expect(err).toMatch(/the lowerer saved \d+ objects, and here are \d+/);
});

test("detours: the exporter's own function isn't in an image, and what it finds is", () => {
  const { image } = batch(at("binders"));
  expect(image).not.toMatch(/detours|Main\.Export/);
  expect(image).toContain("table_find‹");
});

test("isolated: a number inside a function's code starts as the program finds it", () => {
  const { image } = batch(at("hidden"), "--isolated");
  expect(row(image, "t001")).toContain("bits Int64 1, [], [])");
  const counter = image!.match(/lit \(ref RefValue⟨Int64⟩ \(start (\d+)\)\)/)![1]!;
  expect(image!.split("\n").find(l => l.includes(`(start ${counter}, record {`))).toContain("cells = [ some (bits Int64 0) ]");
});

test("isolated: what it can't compare exactly is refused", () => {
  for (const [name, why] of [["state", "a program global changed during export"], ["lamp", "isolation requires exactly one test"],
      ["throws", "isolation cannot certify an exception"], ["pid", "discovery disagrees with fresh Julia"]] as const) {
    const { code, err, image } = batch(at(name), "--isolated");
    expect([name, code, image]).toEqual([name, 1, undefined]);
    expect(err).toContain(why);
  }
});
