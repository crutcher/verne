// Tests of tools/typescript/src/rowmerge.ts (#1742).
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bothAdded, DRIVER, GENERATED_DRIVER, mergeThree, ordered, resolveMarkers, rowByRow, sortRows } from "./rowmerge.ts";

const DATA = join(import.meta.dir, "rowmerge_testdata");
const data = (name: string) => join(DATA, name);

test("both sides added rows: ours stay, theirs follow", () => {
  expect(bothAdded({ ours: ["| a |"], base: [], theirs: ["| b |"] })).toEqual(["| a |", "| b |"]);
});

test("a row both sides added is kept once; blank lines aren't rows", () => {
  expect(bothAdded({ ours: ["x", "", "y"], base: [], theirs: ["x", "", "z"] })).toEqual(["x", "", "y", "", "z"]);
});

const section = (name: string, ...rows: string[]) => ["", `## ${name}`, "", "| Name | Says |", "|---|---|", ...rows];

test("each side adds a section with a table: both tables keep their header", () => {
  const [ours, theirs] = [section("A", "| a |", "| same |"), section("B", "| b |", "| same |")];
  expect(bothAdded({ ours, base: [], theirs })).toEqual([...ours, ...theirs]);
});

test("both sides add one section with different rows: one header, all rows", () => {
  const got = bothAdded({ ours: section("A", "| a |"), base: [], theirs: section("A", "| a |", "| b |") });
  expect(got!.filter((line) => line.trim() !== "")).toEqual(["## A", "| Name | Says |", "|---|---|", "| a |", "| b |"]);
});

test("theirs adds a row that ours has, then a section: the row once, the section whole", () => {
  const ours = ["| a |", ...section("A", "| x |")];
  expect(bothAdded({ ours, base: [], theirs: ["| a |", ...section("B", "| y |")] })).toEqual([...ours, ...section("B", "| y |")]);
});

test("lines the three sides share at the start and the end are set aside", () => {
  expect(bothAdded({ ours: ["h", "a", "t"], base: ["h", "t"], theirs: ["h", "b", "t"] })).toEqual(["h", "a", "b", "t"]);
});

test("a side that changed or removed a base line leaves the conflict", () => {
  expect(bothAdded({ ours: ["row 1, edited"], base: ["row 1"], theirs: ["row 1", "row 2"] })).toBeNull();
  expect(bothAdded({ ours: [], base: ["row 1"], theirs: ["row 1", "row 2"] })).toBeNull();
});

test("markers: a both-added block is resolved, an edit is left, the rest is untouched", () => {
  const text = [
    "top",
    "<<<<<<< ours",
    "a",
    "||||||| base",
    "=======",
    "b",
    ">>>>>>> theirs",
    "middle",
    "<<<<<<< ours",
    "x2",
    "||||||| base",
    "x",
    "=======",
    "x3",
    ">>>>>>> theirs",
    "end",
    "",
  ].join("\n");
  const got = resolveMarkers(text);
  expect(got.resolved).toBe(1);
  expect(got.left).toBe(1);
  expect(got.text.startsWith("top\na\nb\nmiddle\n<<<<<<< ours\nx2\n||||||| base\nx\n=======\nx3\n>>>>>>> theirs\nend\n")).toBe(true);
});

test("markers without a base section are left: an edit can't be told from an addition", () => {
  const text = "<<<<<<< ours\na\n=======\nb\n>>>>>>> theirs\n";
  expect(resolveMarkers(text)).toEqual({ text, resolved: 0, left: 1, notes: [] });
});

test("a table's divider line among rows is not mistaken for a marker", () => {
  const text = "| a | b |\n|---|---|\n=======\n";
  expect(resolveMarkers(text).text).toBe(text);
});

test("one module added by both in two places, which git takes without a conflict (#4452)", () => {
  const files = ["base", "ours", "theirs"].map((side) => data(`twins.${side}`)) as [string, string, string];
  const plain = spawnSync("git", ["merge-file", "-p", files[1], files[0], files[2]], { encoding: "utf8" });
  expect(plain.status).toBe(0);
  expect(plain.stdout.match(/^pub mod Leaf$/gm)?.length).toBe(2);
  const got = mergeThree(...files, "crates/verne/types/specs/Lemmas.antt");
  expect(got.left).toBe(0);
  expect(got.text).toBe(readFileSync(data("twins.main"), "utf8"));
});

/** The merge of three lists, given as lines. */
const threeLists = (base: string[], ours: string[], theirs: string[], path = "Lemmas.antt") => {
  const dir = mkdtempSync(join(tmpdir(), "rowmerge-twins-"));
  try {
    const files = [base, ours, theirs].map((lines, i) => {
      writeFileSync(join(dir, `${i}`), [...lines, ""].join("\n"));
      return join(dir, `${i}`);
    }) as [string, string, string];
    return mergeThree(...files, path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test("twins and their comments (#4452)", () => {
  const [a, b, c, d] = ["pub mod A", "pub mod B", "pub mod C", "pub mod D"] as const;
  const x = "pub mod X";
  const base = [a, b, c, d];
  const text = (...lines: string[]) => [...lines, ""].join("\n");
  const note = "-- About X.";
  // The same comment, once, where ours has it; theirs' other module keeps its place.
  expect(threeLists(base, [a, b, c, d, note, x], [a, note, x, b, c, "pub mod T", d])).toMatchObject({ left: 0, text: text(a, b, c, "pub mod T", d, note, x) });
  // Only ours has a comment: nothing of theirs is lost.
  expect(threeLists(base, [a, b, c, d, note, x], [a, x, b, c, d])).toMatchObject({ left: 0, text: text(a, b, c, d, note, x) });
  // Theirs' comment also heads another module, so it stays with that one.
  expect(threeLists(base, [a, b, c, d, x], [a, note, x, "pub mod Y", b, c, d])).toMatchObject({ left: 0, text: text(a, note, "pub mod Y", b, c, d, x) });
  // A comment that both sides added to head one module, under which theirs put another: ours has both.
  const shared = threeLists(base, ["pub mod Y", a, note, x, b, c, d], [a, note, x, "pub mod Y", b, c, d]);
  expect(shared).toMatchObject({ left: 0, text: text("pub mod Y", a, note, x, b, c, d) });
  // Two comments: a conflict around both copies, and `--resolve` doesn't settle it by itself.
  const two = threeLists(base, [a, b, c, d, "-- Ours.", x], [a, "-- Theirs.", x, b, c, d]);
  expect(two.left).toBe(1);
  expect(two.text).toContain(text("<<<<<<< listed twice: keep one", "-- Theirs.", x, "||||||| base", "=======", ">>>>>>> rowmerge"));
  expect(two.text).toContain(text("<<<<<<< listed twice: keep one", "-- Ours.", x, "||||||| base", "=======", ">>>>>>> rowmerge"));
  expect(resolveMarkers(two.text)).toMatchObject({ resolved: 0, left: 2 });
  // Twice for another cause, a module that both moved: marked too.
  const long = [a, b, c, d, "pub mod E", "pub mod F", "pub mod G", x];
  const to = (i: number) => [...long.slice(0, i), x, ...long.slice(i, -1)];
  const moved = threeLists(long, to(1), to(4));
  expect(moved.left).toBe(1);
  expect(moved.text.match(/^<{7} listed twice/gm)?.length).toBe(2);
});

test("one row added by both in two places of a table, or of a `.tsv` (#4452)", () => {
  const head = ["| Name | Says |", "|---|---|"];
  const base = [...head, row("a"), row("b"), row("c"), row("d")];
  const got = threeLists(base, [...base, row("x")], [...head, row("a"), row("x"), row("b"), row("c"), row("d")], "PROOFS.md");
  expect(got).toMatchObject({ left: 0, text: [...base, row("x"), ""].join("\n") });
  // With a conflict in the merge until theirs' copy is gone.
  const near = threeLists(base, [...head, row("a"), row("x"), row("b"), row("c"), row("d")], [...head, row("a"), row("t"), row("b"), row("x"), row("c"), row("d")], "PROOFS.md");
  expect(near.left).toBe(0);
  expect(near.text.split("\n").slice(2, -1).sort()).toEqual(["a", "b", "c", "d", "t", "x"].map((k) => row(k)).sort());
  // In another table it is another row.
  const second = ["", "## Other", "", ...head, row("o")];
  const both = threeLists([...base, ...second], [...base, row("x"), ...second], [...base, ...second, row("x")], "PROOFS.md");
  expect(both.text.split("\n").filter((line) => line === row("x")).length).toBe(2);
  const tsv = ["1\ta", "2\tb", "3\tc", "4\td"];
  expect(threeLists(tsv, [...tsv, "9\tx"], ["1\ta", "9\tx", "2\tb", "3\tc", "4\td"], "registry.tsv").text).toBe([...tsv, "9\tx", ""].join("\n"));
  // A list of programs repeats lines on purpose.
  const programs = ["p 1", "p 2", "p 3", "p 4"];
  expect(threeLists(programs, [...programs, "q"], ["p 1", "q", "p 2", "p 3", "p 4"], "regressions.txt").text).toBe(["p 1", "q", "p 2", "p 3", "p 4", "q", ""].join("\n"));
});

for (const name of ["regressions", "ledger", "edited"]) {
  test(`replay ${name}: git conflicts, rowmerge gives what main has`, () => {
    const plain = spawnSync("git", ["merge-file", "-p", data(`${name}.ours`), data(`${name}.base`), data(`${name}.theirs`)]);
    expect(plain.status).toBeGreaterThan(0);
    const got = mergeThree(data(`${name}.base`), data(`${name}.ours`), data(`${name}.theirs`));
    expect(got.left).toBe(0);
    expect(got.resolved).toBeGreaterThan(0);
    expect(got.text).toBe(readFileSync(data(`${name}.main`), "utf8"));
  });
}

const row = (key: string, says = "says") => `| ${key} | ${says} |`;

test("rows against the base: each side's change, addition and removal; the same change once (#4444)", () => {
  const base = [row("a"), row("b"), row("c"), row("d")];
  const ours = [row("a", "ours"), row("b"), row("c", "both"), row("o")];
  const theirs = [row("a"), row("t"), row("b", "theirs"), row("c", "both"), row("d")];
  expect(rowByRow({ ours, base, theirs })).toEqual([row("a", "ours"), row("t"), row("b", "theirs"), row("c", "both"), row("o")]);
});

test("rows that take a person are left (#4444)", () => {
  const base = [row("a"), row("b")];
  const left = (ours: string[], theirs: string[], b = base) => expect(rowByRow({ ours, base: b, theirs })).toBeNull();
  left([row("a", "1"), row("b")], [row("a", "2"), row("b")]); // changed differently
  left([row("b")], [row("a", "2"), row("b")]); // removed and changed
  left([row("a"), row("b"), row("c", "1")], [row("a"), row("b"), row("c", "2")]); // added differently
  left([row("x", "1"), row("b")], [row("y", "2"), row("b")]); // one row renamed two ways
  left([row("b"), row("a")], [row("a"), row("b", "2")]); // moved
  left([row("a"), row("b"), row("c")], ["| a | says | more |", "| b | says | more |"]); // a column added
  left([row("a"), row("a", "2"), row("b")], [row("a", "3"), row("b")]); // two rows under one name
  left([row("a", "1"), "prose"], [row("a"), "prose", row("c")], [row("a"), "prose"]); // not only rows
  left([row("a")], [row("b")], []); // no base to compare with
  left(["| A(x) => 1"], ["| A(x) => 2", "| B => 3"], ["| A(x) => 1"]); // code, not a table
});

const table = (...rows: string[]) => ["| Name | Says |", "|---|---|", ...rows];
const markers = (ours: string[], base: string[], theirs: string[]) => ["<<<<<<< ours", ...ours, "||||||| base", ...base, "=======", ...theirs, ">>>>>>> theirs"];

test("both sides add one name with different rows: the conflict stays (#4444)", () => {
  const text = [...table(row("a")), ...markers([row("c", "1")], [], [row("c", "2")]), ""].join("\n");
  expect(resolveMarkers(text)).toEqual({ text, resolved: 0, left: 1, notes: [] });
});

test("a row isn't added beside one of its name elsewhere in the table (#4444)", () => {
  const text = [...table(row("c", "1")), row("a"), ...markers([row("o")], [], [row("c", "2")]), ""].join("\n");
  expect(resolveMarkers(text).left).toBe(1);
});

test("a row doesn't move into the other side's table (#4444)", () => {
  const theirs = [row("t"), "", "## T", "", ...table(row("u"))];
  const ours = [row("o"), "", "## O", "", ...table(row("p"))];
  const text = [...table(row("a")), ...markers(ours, [], theirs), ""].join("\n");
  expect(resolveMarkers(text).left).toBe(1);
});

test("both sides add one section: its further rows join the table; other prose there is left (#4444)", () => {
  const lines = (...more: string[]) => ["", "## A", "", ...table(row("a")), ...more];
  const added = (ours: string[], theirs: string[]) => resolveMarkers([...markers(ours, [], theirs), ""].join("\n"));
  expect(added(lines(), lines(row("b"))).text).toBe([...lines(row("b")), ""].join("\n"));
  expect(added(lines("", "ours says"), lines(row("b"))).left).toBe(1);
  expect(added(lines(), lines("", "theirs says")).left).toBe(1);
});

/** `rows` under the table's header, merged by git and then settled. */
function threeTables(base: string[], ours: string[], theirs: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "rowmerge-move-"));
  try {
    for (const [name, rows] of [["base", base], ["ours", ours], ["theirs", theirs]] as const) {
      writeFileSync(join(dir, name), [...rows, ""].join("\n"));
    }
    return mergeThree(join(dir, "base"), join(dir, "ours"), join(dir, "theirs"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a move of which git took half leaves the conflict: no row doubled, no removal undone (#4444)", () => {
  const rows = (...r: string[]) => table(...r.map((x) => row(x[0]!, x.slice(1))));
  for (const [base, ours, theirs] of [
    [["a1", "b1", "c1", "d1"], ["b2", "c1", "a1", "d1"], ["b1", "c1", "d1", "a1"]],
    [["a1", "b1", "c1", "d1"], ["b2", "c1", "a3", "d1"], ["b1", "c1", "d1", "a4"]],
    [["a1", "b1", "c1"], ["b2", "c1", "a1"], ["b1", "c1"]],
  ]) {
    expect(threeTables(rows(...base!), rows(...ours!), rows(...theirs!)).left).toBe(1);
  }
});

test("a row that one side removed and the other moved and changed stays a conflict (#4444)", () => {
  const rows = (...r: string[]) => table(...r);
  const got = threeTables(rows(row("a"), row("b")), rows(row("b"), row("o")), rows(row("b"), row("a", "theirs")));
  expect(got).toMatchObject({ left: 1, resolved: 0 });
});

test("a row that ours has in another section doesn't go missing from the one theirs adds it to (#4444)", () => {
  const under = (name: string, ...rows: string[]) => ["", `## ${name}`, "", ...table(...rows.map((r) => row(r)))];
  const text = [...markers([...under("B", "x"), ...under("A", "a")], [], under("A", "a", "x")), ""].join("\n");
  expect(resolveMarkers(text).left).toBe(1);
});

test("a row doesn't land in a second table of the same header (#4444)", () => {
  const text = [...table(row("a")), ...markers([row("o"), "", ...table(row("p"))], [], [row("t")]), ""].join("\n");
  expect(resolveMarkers(text).left).toBe(1);
});

describe("a list of modules (#4444)", () => {
  const merged = (ours: string[], theirs: string[], above: string[] = [], below = "") =>
    resolveMarkers([...above, ...markers(ours, [], theirs), below].join("\n"));
  const lines = (...l: string[]) => [...l, ""].join("\n");

  test("a repeated module takes its comment with it", () => {
    const got = merged(["-- A.", "pub mod A", "pub mod B"], ["-- A.", "pub mod A", "-- C.", "pub mod C"]);
    expect(got.text).toBe(lines("-- A.", "pub mod A", "pub mod B", "-- C.", "pub mod C"));
    expect(got.notes).toEqual([]);
  });

  test("a comment stays with the modules below it that are new", () => {
    const got = merged(["pub mod A"], ["-- Both.", "pub mod A", "pub mod B"]);
    expect(got.text).toBe(lines("pub mod A", "-- Both.", "pub mod B"));
  });

  test("two comments on one module: ours stays, and the output says so", () => {
    for (const [ours, above] of [[["-- ours.", "pub mod A"], []], [["pub mod A"], ["-- ours."]]] as const) {
      const got = merged([...ours], ["-- theirs.", "pub mod A", "pub mod B"].slice(0, 2), [...above]);
      expect(got.text).toBe(lines(...above, ...ours));
      expect(got.notes).toEqual(["theirs' comment on pub mod A isn't ours'; ours stays, theirs was: -- theirs."]);
    }
  });

  test("comments whose module is below the conflict: ours stays next to it", () => {
    const got = merged(["pub mod A", "-- ours."], ["pub mod B", "-- theirs."], [], "pub mod C");
    expect(got.text).toBe("pub mod A\npub mod B\n-- ours.\npub mod C");
    expect(got.notes).toEqual(["two comments above the same lines; kept ours, dropped theirs: -- theirs."]);
  });

  test("a blank line doesn't part a comment from its module", () => {
    const got = merged(["-- ours.", "pub mod A"], ["-- theirs.", "", "pub mod A"]);
    expect(got.text).toBe(lines("-- ours.", "pub mod A"));
    expect(got.notes).toHaveLength(1);
  });

  test("a module that would be listed twice leaves the conflict", () => {
    expect(merged(["pub mod B"], ["pub mod A"], ["pub mod A"]).left).toBe(1);
  });
});

/** A small seeded generator (mulberry32), so a failure names its case. */
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `base`'s rows with some changed, removed, and new ones put in; names of new rows come from a small pool, so sides collide. */
function side(rand: () => number, base: string[], says: string, pool = "n"): string[] {
  const out: string[] = [];
  const add = () => {
    const name = `${pool}${Math.floor(rand() * 6)}`;
    if (rand() < 0.2 && !out.some((r) => r.startsWith(`| ${name} |`))) out.push(row(name, rand() < 0.3 ? "same" : says));
  };
  for (const line of base) {
    add();
    const r = rand();
    const name = line.split("|")[1]!.trim();
    if (r < 0.6) out.push(line);
    else if (r < 0.8) out.push(row(name, rand() < 0.3 ? "same" : says));
  }
  add();
  return out;
}

/** `rows` with one of them put elsewhere, now and then. */
function moved(rand: () => number, rows: string[]): string[] {
  if (rows.length < 2 || rand() > 0.4) return rows;
  const out = [...rows];
  const [one] = out.splice(Math.floor(rand() * out.length), 1);
  out.splice(Math.floor(rand() * (out.length + 1)), 0, one!);
  return out;
}

/** What a three-way merge of named rows must give, over whole tables: every name's row, or `null` for a conflict. */
function expected(base: string[], ours: string[], theirs: string[]): Map<string, string> | null {
  const named = (rows: string[]) => new Map(rows.map((r) => [r.split("|")[1]!.trim(), r]));
  const [b, o, t] = [named(base), named(ours), named(theirs)];
  const out = new Map<string, string>();
  for (const k of new Set([...b.keys(), ...o.keys(), ...t.keys()])) {
    const [was, mine, yours] = [b.get(k), o.get(k), t.get(k)];
    if (mine !== yours && mine !== was && yours !== was) return null;
    const now = mine === was ? yours : mine;
    if (now !== undefined) out.set(k, now);
  }
  return out;
}

test("made-up tables: no row is lost or doubled, and what both sides changed stays a conflict (#4444)", () => {
  let settled = 0;
  let left = 0;
  for (let seed = 0; seed < 20000; seed++) {
    const rand = random(seed);
    const base = Array.from({ length: Math.floor(rand() * 6) }, (_, i) => row(`b${i}`));
    const ours = side(rand, base, "ours");
    const theirs = side(rand, base, "theirs");
    const got = resolveMarkers([...table(row("top")), ...markers(ours, base, theirs), row("end"), ""].join("\n"));
    const want = expected(base, ours, theirs);
    const about = `seed ${seed}:\n${got.text}`;
    if (got.left > 0) {
      left++;
      // Left as it was; and only where it must be, or where a name that both removed may have come back as another.
      expect(got.text, about).toContain("<<<<<<<");
      if (want !== null) {
        const has = (rows: string[], line: string) => rows.some((r) => r.split("|")[1] === line.split("|")[1]);
        expect(base.some((r) => !has(ours, r) && !has(theirs, r)), about).toBe(true);
      }
      continue;
    }
    settled++;
    expect(want, about).not.toBeNull();
    const rows = got.text.split("\n").slice(3, -2);
    expect([...rows].sort(), about).toEqual([...want!.values()].sort());
    // Each side's rows that are in the result keep its order; a row that both added stands where ours has it.
    for (const one of [ours, theirs.filter((r) => base.includes(r) || !ours.includes(r))]) {
      const kept = one.filter((r) => rows.includes(r));
      expect(rows.filter((r) => kept.includes(r)), about).toEqual(kept);
    }
  }
  expect(settled).toBeGreaterThan(5000);
  expect(left).toBeGreaterThan(5000);
}, 120_000);

test("made-up tables through git: a merge without a conflict left holds each row once, as three-way merge says (#4444)", () => {
  const dir = mkdtempSync(join(tmpdir(), "rowmerge-rows-"));
  let settled = 0;
  try {
    for (let seed = 0; seed < 1500; seed++) {
      const rand = random(seed);
      const base = Array.from({ length: 2 + Math.floor(rand() * 8) }, (_, i) => row(`b${i}`));
      // New names differ by side: git itself takes two rows of one name that stand at different places.
      const ours = moved(rand, side(rand, base, "ours", "o"));
      const theirs = moved(rand, side(rand, base, "theirs", "t"));
      const want = expected(base, ours, theirs);
      for (const [name, rows] of [["base", base], ["ours", ours], ["theirs", theirs]] as const) {
        writeFileSync(join(dir, name), [...table(...rows), ""].join("\n"));
      }
      const got = mergeThree(join(dir, "base"), join(dir, "ours"), join(dir, "theirs"));
      if (got.left > 0 || got.resolved === 0) continue;
      settled++;
      const about = `seed ${seed}:\n${got.text}`;
      expect(want, about).not.toBeNull();
      expect(got.text.split("\n").slice(2, -1).sort(), about).toEqual([...want!.values()].sort());
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  expect(settled).toBeGreaterThan(100);
}, 120_000);

function git(cwd: string, ...args: string[]): { status: number; out: string } {
  const run = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { status: run.status ?? -1, out: run.stdout + run.stderr };
}

/**
 * A repository with a ledger, the attribute, and two branches that each add a row at its end.
 * `driver` sets the clone's `merge.rows.driver` as `--install` would; `tool` puts the tool where
 * that command looks for it.
 */
function twoLayers(driver: boolean, tool: boolean): string {
  const dir = mkdtempSync(join(tmpdir(), "rowmerge-"));
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "test@example.invalid");
  git(dir, "config", "user.name", "test");
  if (driver) {
    git(dir, "config", "merge.rows.driver", DRIVER);
  }
  if (tool) {
    mkdirSync(join(dir, "tools", "typescript"), { recursive: true });
    symlinkSync(import.meta.dir, join(dir, "tools", "typescript", "src"));
  }
  writeFileSync(join(dir, ".gitattributes"), "PROOFS.md merge=rows\n");
  writeFileSync(join(dir, "PROOFS.md"), "| Claim | Status |\n|---|---|\n| one | proved |\n");
  git(dir, "add", ".gitattributes", "PROOFS.md");
  git(dir, "commit", "-q", "-m", "base");
  for (const [branch, row] of [["a", "| two | proved |"], ["b", "| three | tested |"]] as const) {
    git(dir, "switch", "-q", "-c", branch, "main");
    writeFileSync(join(dir, "PROOFS.md"), `| Claim | Status |\n|---|---|\n| one | proved |\n${row}\n`);
    git(dir, "commit", "-q", "-am", branch);
  }
  return dir;
}

test("in a repository: two layers that each add a ledger row merge, and rebase, without a conflict", () => {
  const dir = twoLayers(true, true);
  try {
    git(dir, "switch", "-q", "a");
    expect(git(dir, "merge", "-q", "--no-edit", "b").status).toBe(0);
    expect(readFileSync(join(dir, "PROOFS.md"), "utf8")).toBe(
      "| Claim | Status |\n|---|---|\n| one | proved |\n| two | proved |\n| three | tested |\n",
    );
    git(dir, "switch", "-q", "b");
    expect(git(dir, "rebase", "-q", "a").status).toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("in a repository without the driver installed, git merges as it always did: a conflict with markers", () => {
  const dir = twoLayers(false, true);
  try {
    git(dir, "switch", "-q", "a");
    expect(git(dir, "merge", "-q", "--no-edit", "b").status).not.toBe(0);
    expect(readFileSync(join(dir, "PROOFS.md"), "utf8")).toContain("<<<<<<<");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("on a commit from before the tool, the installed driver falls back to git's merge: markers, not a bare failure", () => {
  const dir = twoLayers(true, false);
  try {
    git(dir, "switch", "-q", "a");
    expect(git(dir, "merge", "-q", "--no-edit", "b").status).not.toBe(0);
    expect(readFileSync(join(dir, "PROOFS.md"), "utf8")).toContain("<<<<<<<");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("ordered row files", () => {
    test("the refusal registry's rows sort by code under the header, blank lines dropped", () => {
        const t = "code\tname\n4001\tn\n4520\tp\n4002\to\n\n10000\tq\n";
        expect(ordered("tests/refusals/registry.tsv", t)).toBe("code\tname\n4001\tn\n4002\to\n4520\tp\n10000\tq\n");
        expect(sortRows("h\n2\tb\n1\ta", 1)).toBe("h\n1\ta\n2\tb");
    });
    test("a file with no order, or a row whose key isn't a number, is left as it is", () => {
        expect(ordered("README.md", "b\na\n")).toBe("b\na\n");
        expect(sortRows("h\nx\ty\n1\ta\n", 1)).toBe("h\nx\ty\n1\ta\n");
    });
});

test("in a repository: a generated file both layers changed keeps one side, and the merge and the rebase go on (#3390)", () => {
  const dir = mkdtempSync(join(tmpdir(), "rowmerge-gen-"));
  try {
    git(dir, "init", "-q", "-b", "main");
    git(dir, "config", "user.email", "test@example.invalid");
    git(dir, "config", "user.name", "test");
    git(dir, "config", "merge.generated.driver", GENERATED_DRIVER);
    mkdirSync(join(dir, "tools", "typescript"), { recursive: true });
    symlinkSync(import.meta.dir, join(dir, "tools", "typescript", "src"));
    writeFileSync(join(dir, ".gitattributes"), "out.rt merge=generated\n");
    writeFileSync(join(dir, "out.rt"), "// generated\nconst N: u32 = 1;\n");
    git(dir, "add", ".gitattributes", "out.rt");
    git(dir, "commit", "-q", "-m", "base");
    for (const [branch, n] of [["a", "2"], ["b", "3"]] as const) {
      git(dir, "switch", "-q", "-c", branch, "main");
      writeFileSync(join(dir, "out.rt"), `// generated\nconst N: u32 = ${n};\n`);
      git(dir, "commit", "-q", "-am", branch);
    }
    git(dir, "switch", "-q", "a");
    expect(git(dir, "merge", "-q", "--no-edit", "b").status).toBe(0);
    expect(readFileSync(join(dir, "out.rt"), "utf8")).toBe("// generated\nconst N: u32 = 2;\n");
    git(dir, "switch", "-q", "b");
    expect(git(dir, "rebase", "-q", "a").status).toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
