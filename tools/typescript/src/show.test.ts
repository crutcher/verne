// Tests of tools/typescript/src/show.ts (#3448): items, ranges and outlines of small files of each language.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { braceLast, items, needle, outline, run } from "./show.ts";

let dir = "";
const at = (f: string) => join(dir, f);

const RATTLE = [
  "use foo::bar;", //                                   1
  "", //                                                2
  "/// A pair.", //                                     3
  "#[derive(Clone)]", //                                4
  "pub struct Pair {", //                               5
  "    a: u32,", //                                     6
  "}", //                                               7
  "", //                                                8
  "pub const LIMIT: u64 = 3;", //                       9
  "", //                                                10
  "impl Pair {", //                                     11
  "    /// Its sum.", //                                12
  "    pub fn sum(&self) -> u32", //                    13
  "        ensures result == self.a", //                14
  "    {", //                                           15
  "        self.a", //                                  16
  "    }", //                                           17
  "", //                                                18
  "    fn twice(&self) -> u32 {", //                    19
  "        let f = |x| { x };", //                      20
  "        f(self.a) * 2", //                           21
  "    }", //                                           22
  "}", //                                               23
  "", //                                                24
  "impl<T> Show for Pair {", //                         25
  "    fn sum(&self) -> u32 { 0 }", //                  26
  "}", //                                               27
  "", //                                                28
  "pub trait Show {", //                                29
  "    fn sum(&self) -> u32;", //                       30
  "}", //                                               31
  "", //                                                32
  "fn long(", //                                        33
  "    a: u32,", //                                     34
  ") -> u32", //                                        35
  "    requires a > 0", //                              36
  "{", //                                               37
  "    fn inner() {}", //                               38
  "    a", //                                           39
  "}", //                                               40
].join("\n");

const ANTT = [
  "from std.Nat use ℕ", //                              1
  "", //                                                2
  "-- ---- Lemmas", //                                  3
  "", //                                                4
  "-- Doubling.", //                                    5
  "abbrev pub double : ℕ → ℕ", //                       6
  "double zero = zero", //                              7
  "double (suc n) = suc (suc (double n))", //           8
  "", //                                                9
  "-- Comment for the data.", //                        10
  "pub data Result : Type 0 where", //                  11
  "  finished : ℕ → Result", //                         12
  "  out_of_fuel : Result", //                          13
  "", //                                                14
  "pub double-zero : double zero ≡ zero", //            15
  "double-zero = refl", //                              16
].join("\n");

const TS = [
  "import { x } from \"y\";", //                        1
  "", //                                                2
  "/** Adds. */", //                                    3
  "export function add(", //                            4
  "  a: number,", //                                    5
  "  b: number,", //                                    6
  "): number {", //                                     7
  "  const inner = () => 1;", //                        8
  "  return a + b;", //                                 9
  "}", //                                               10
  "", //                                                11
  "export const LIMIT = 3;", //                         12
  "", //                                                13
  "export class Box {", //                              14
  "  private n = 0;", //                                15
  "  get(): number {", //                               16
  "    if (this.n) {", //                               17
  "      return 1;", //                                 18
  "    }", //                                           19
  "    return this.n;", //                              20
  "  }", //                                             21
  "}", //                                               22
  "", //                                                23
  "type T =", //                                        24
  "  | 1", //                                           25
  "  | 2;", //                                          26
].join("\n");

const PY = [
  "import os", //                                       1
  "", //                                                2
  "", //                                                3
  "@cache", //                                          4
  "def top(a,", //                                      5
  "        b):", //                                     6
  "    def inner():", //                                7
  "        pass", //                                    8
  "", //                                                9
  "    return a", //                                    10
  "", //                                                11
  "", //                                                12
  "class C:", //                                        13
  "    def m(self):", //                                14
  "        return 1", //                                15
].join("\n");

const MD = [
  "# Title", //                                         1
  "", //                                                2
  "## One", //                                          3
  "text", //                                            4
  "```sh", //                                           5
  "# not a heading", //                                 6
  "```", //                                             7
  "", //                                                8
  "## Two", //                                          9
  "more", //                                            10
].join("\n");

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "show-"));
  for (const [f, t] of [["a.rt", RATTLE], ["a.antt", ANTT], ["a.ts", TS], ["a.py", PY], ["a.md", MD]] as const) {
    writeFileSync(at(f), `${t}\n`);
  }
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const table = (path: string, text: string) => items(path, text).map((i) => `${i.first}-${i.sig}-${i.last} ${i.kind} ${i.name}`);

test("Rattle items: doc and attributes above, contracts, an impl's and a trait's fns by owner, nested fns left out", () => {
  expect(table("a.rt", RATTLE)).toEqual([
    "3-5-7 struct Pair",
    "9-9-9 const LIMIT",
    "11-11-23 impl impl Pair",
    "12-13-17 fn Pair::sum",
    "19-19-22 fn Pair::twice",
    "25-25-27 impl impl Show for Pair",
    "26-26-26 fn Pair::sum",
    "29-29-31 trait Show",
    "30-30-30 fn Show::sum",
    "33-33-40 fn long",
  ]);
});

test("AnTT items: clauses belong to their declaration, comments to the one below, constructors by name", () => {
  expect(table("a.antt", ANTT)).toEqual([
    "5-6-8 abbrev pub double",
    "10-11-13 pub data Result",
    "12-12-12 constructor finished",
    "13-13-13 constructor out_of_fuel",
    "15-15-16 pub double-zero",
  ]);
});

test("TypeScript items: a multi-line signature, a class's methods, a multi-line type", () => {
  expect(table("a.ts", TS)).toEqual([
    "3-4-10 function add",
    "12-12-12 const LIMIT",
    "14-14-22 class Box",
    "16-16-21 method Box.get",
    "24-24-26 type T",
  ]);
});

test("Python items: decorators above, a class's methods, nested defs left out", () => {
  expect(table("a.py", PY)).toEqual(["4-5-10 def top", "13-13-15 class C", "14-14-15 def C.m"]);
});

test("Markdown headings run to the next of their level or higher, outside code fences", () => {
  expect(table("a.md", MD)).toEqual(["1-1-10 h1 Title", "3-3-7 h2 One", "9-9-10 h2 Two"]);
});

test("braceLast: a one-line item, and a closing line that reopens", () => {
  expect(braceLast(["struct A;", "x"], 0, 0)).toBe(1);
  expect(braceLast(["fn f(", "    a: u32,", ") -> u32 {", "    a", "}", "fn g() {}"], 0, 0)).toBe(5);
});

test("needle: the part a file must hold", () => {
  expect(needle("Pair::sum")).toBe("sum");
  expect(needle("Box.get")).toBe("get");
  expect(needle("impl Show for Pair")).toBe("Pair");
  expect(needle("double-zero")).toBe("double-zero");
});

test("show prints one item with its range; several names in one call", () => {
  const r = run(["Pair::twice", "double", "--in", dir]);
  expect(r.code).toBe(0);
  expect(r.out[0]).toMatch(/a\.rt:19-22 fn Pair::twice <==$/u);
  expect(r.out.slice(1, 5)).toEqual(RATTLE.split("\n").slice(18, 22));
  expect(r.out[5]).toMatch(/a\.antt:5-8 abbrev pub double <==$/u);
  expect(r.out.length).toBe(10);
});

test("a last part that names several items lists them and exits 2; --all prints them; -n numbers", () => {
  const amb = run(["sum", "--in", at("a.rt")]);
  expect(amb.code).toBe(2);
  expect(amb.out.length).toBe(4);
  const all = run(["sum", "--in", at("a.rt"), "--all", "-n"]);
  expect(all.code).toBe(0);
  expect(all.out.filter((l) => l.startsWith("==>")).length).toBe(3);
  expect(all.out[1]).toBe("12\t    /// Its sum.");
});

test("a full name wins over last parts; an unknown name exits 1", () => {
  expect(run(["LIMIT", "--in", at("a.rt")]).code).toBe(0);
  const none = run(["nothing", "--in", dir]);
  expect(none.code).toBe(1);
  expect(none.out[0]).toContain("no item named nothing");
});

test("outline: one line per item, first lines only", () => {
  const o = outline(at("a.ts"), `${TS}\n`);
  expect(o[0]).toMatch(/a\.ts \(26 lines, 5 items\) <==$/u);
  expect(o[1]).toBe(`${"4-10".padEnd(11)} export function add(`);
  expect(o[4]).toBe(`${"16-21".padEnd(11)}   get(): number {`);
  expect(run(["--outline", at("a.md"), at("a.py")]).out.length).toBe(8);
  expect(run(["--outline", join(dir, "missing.rt")]).code).toBe(1);
});
