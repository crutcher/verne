import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { add, differences, filesUnder, packages, pinnedParts, STDLIB_DIR } from "./stdlib.ts";

/** A folder with these files (path → text). */
function tree(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "stdlib_test-"));
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
  return dir;
}

const RC1 = { "Pkg/Project.toml": "name = \"Pkg\"\n", "Pkg/src/Pkg.jl": "module Pkg\ninclude(\"a.jl\")\nend\n", "Pkg/src/a.jl": "f() = 1\n", "Pkg/src/sub/b.jl": "g() = 2\n", "Pkg/test/runtests.jl": "", "Pkg/docs/src/index.md": "" };

test("a package's pinned parts: Project.toml, its licence if any, and all of src/, sorted", () => {
  const rc1 = tree({ ...RC1, "Pkg/LICENSE.md": "MIT\n" });
  try {
    expect(pinnedParts(join(rc1, "Pkg"))).toEqual(["LICENSE.md", "Project.toml", "src/Pkg.jl", "src/a.jl", "src/sub/b.jl"]);
    expect(filesUnder(join(rc1, "absent"))).toEqual([]);
  } finally {
    rmSync(rc1, { recursive: true });
  }
});

test("add copies the pinned parts; --check's differences find a changed, an extra and a missing file", () => {
  const rc1 = tree(RC1);
  const root = tree({});
  try {
    expect(add("Pkg", rc1, root)).toBe(4);
    expect(packages(root)).toEqual(["Pkg"]);
    const ours = join(root, STDLIB_DIR, "Pkg");
    expect(filesUnder(ours)).toEqual(["Project.toml", "src/Pkg.jl", "src/a.jl", "src/sub/b.jl"]);
    expect(differences("Pkg", ours, join(rc1, "Pkg"))).toEqual([]);
    writeFileSync(join(ours, "src/a.jl"), "f() = 2\n");
    writeFileSync(join(ours, "src/new.jl"), "");
    writeFileSync(join(ours, "notes.txt"), "");
    rmSync(join(ours, "src/sub/b.jl"));
    const found = differences("Pkg", ours, join(rc1, "Pkg"));
    expect(found).toHaveLength(4);
    expect(found[0]).toContain("notes.txt: not a pinned part");
    expect(found[1]).toContain("src/a.jl: differs");
    expect(found[2]).toContain("src/new.jl: the reference Julia's Pkg has no src/new.jl");
    expect(found[3]).toContain("src/sub/b.jl: missing");
    expect(() => add("None", rc1, root)).toThrow("no package None");
  } finally {
    rmSync(rc1, { recursive: true });
    rmSync(root, { recursive: true });
  }
});
