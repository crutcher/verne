// Tests of tools/typescript/src/rowmerge.ts (#1742).
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bothAdded, DRIVER, GENERATED_DRIVER, mergeThree, ordered, resolveMarkers, sortRows } from "./rowmerge.ts";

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
  expect(resolveMarkers(text)).toEqual({ text, resolved: 0, left: 1 });
});

test("a table's divider line among rows is not mistaken for a marker", () => {
  const text = "| a | b |\n|---|---|\n=======\n";
  expect(resolveMarkers(text).text).toBe(text);
});

for (const name of ["regressions", "ledger"]) {
  test(`replay ${name}: git conflicts, rowmerge gives what main has`, () => {
    const plain = spawnSync("git", ["merge-file", "-p", data(`${name}.ours`), data(`${name}.base`), data(`${name}.theirs`)]);
    expect(plain.status).toBeGreaterThan(0);
    const got = mergeThree(data(`${name}.base`), data(`${name}.ours`), data(`${name}.theirs`));
    expect(got.left).toBe(0);
    expect(got.resolved).toBeGreaterThan(0);
    expect(got.text).toBe(readFileSync(data(`${name}.main`), "utf8"));
  });
}

test("replay edited: a layer that changed a neighbouring row keeps its conflict", () => {
  const got = mergeThree(data("edited.base"), data("edited.ours"), data("edited.theirs"));
  expect(got.left).toBe(1);
  expect(got.text).toContain("<<<<<<<");
});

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
