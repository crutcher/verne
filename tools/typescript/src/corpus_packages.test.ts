// Tests of tools/typescript/src/corpus_packages.ts (#4082): `lock` end to end over a scratch registry, a
// scratch Julia tree and a scratch repository as each package's remote; a second `lock` with nothing
// changed asks the network nothing; `check`'s faults.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type Git, PACKAGE_ROOTS, PACKAGES, readLock, realGit } from "../lib/julia_registry.ts";
import { check, type Env, main, stdlibNames } from "./corpus_packages.ts";

let tmp = "";
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "corpus-packages-test-"));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const write = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const git = (dir: string, ...args: string[]) => {
  const out = realGit(["-c", "user.name=t", "-c", "user.email=t@t", ...args], dir);
  if (out === null) throw new Error(`git ${args.join(" ")}`);
  return out.trim();
};
const repo = (dir: string, files: Record<string, string>) => {
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  for (const [p, t] of Object.entries(files)) write(join(dir, p), t);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "c");
  return git(dir, "rev-parse", "HEAD");
};

/** A world: two packages' remotes, a registry naming them (A needs B and the stdlib Dates), a Julia tree. */
function world() {
  const a = join(tmp, "remotes/A");
  const aCommit = repo(a, { "src/A.jl": "module A end\n" });
  git(a, "tag", "v1.0.0");
  const b = join(tmp, "remotes/B");
  const bCommit = repo(b, { "src/B.jl": "module B end\n" });
  git(b, "tag", "v0.2.0");
  const reg = join(tmp, "registry");
  const U = (c: string) => `${c.repeat(8)}-0000-0000-0000-000000000000`;
  write(join(reg, "Registry.toml"), `name = "S"\n[packages]\n${U("a")} = { name = "A", path = "A/A" }\n${U("b")} = { name = "B", path = "B/B" }\n`);
  write(join(reg, "A/A/Package.toml"), `name = "A"\nuuid = "${U("a")}"\nrepo = "${a}"\n`);
  write(join(reg, "A/A/Versions.toml"), `["1.0.0"]\ngit-tree-sha1 = "${git(a, "rev-parse", "HEAD^{tree}")}"\n`);
  write(join(reg, "A/A/Deps.toml"), `["1"]\nB = "${U("b")}"\nDates = "${U("d")}"\n`);
  write(join(reg, "A/A/Compat.toml"), `["1"]\njulia = "1.10.0-1"\nB = "0.1"\n`);
  write(join(reg, "B/B/Package.toml"), `name = "B"\nuuid = "${U("b")}"\nrepo = "${b}"\n`);
  write(join(reg, "B/B/Versions.toml"), `["0.2.0"]\ngit-tree-sha1 = "${git(b, "rev-parse", "HEAD^{tree}")}"\n`);
  repo(reg, {});
  const julia = join(tmp, "julia");
  const jCommit = repo(julia, { "stdlib/Dates/src/Dates.jl": "", "stdlib/Pkg.version": "PKG_SHA1 = 1\n", "stdlib/Makefile": "" });
  const root = join(tmp, "verne");
  write(join(root, PACKAGE_ROOTS), "# roots\nname\tsets\nA\tpicked\n");
  let fetches = 0;
  const counting: Git = (args, cwd, input) => {
    if (args[0] === "fetch") fetches++;
    return realGit(args, cwd, input);
  };
  const errs: string[] = [];
  const env: Env = { root, build: join(tmp, "build"), git: counting, julia: () => ({ version: "1.14.0-rc2", commit: jCommit }), juliaSrc: julia, err: (s) => errs.push(s) };
  return { env, errs, fetches: () => fetches, reg, aCommit, bCommit, root };
}

describe("lock", () => {
  test("the closure pinned: sets, deps, commits by tag; a compat miss reported", () => {
    const w = world();
    expect(main(["lock", "--registry", w.reg], w.env)).toBe(0);
    const { head, rows } = readLock(readFileSync(join(w.root, PACKAGES), "utf8"));
    expect(head.julia).toEqual({ version: "1.14.0-rc2", commit: w.env.julia().commit });
    expect(rows.map((r) => [r.name, r.version, r.sets, r.commit, r.found, r.requires])).toEqual([
      ["A", "1.0.0", ["picked"], w.aCommit, "tag v1.0.0", ["B"]],
      ["B", "0.2.0", ["deps"], w.bCommit, "tag v0.2.0", []],
    ]);
    expect(w.errs.join("")).toContain("2 packages (deps 1, picked 1)");
    expect(w.errs.join("")).toContain("A 1.0.0 wants B 0.1, has 0.2.0");
    expect(main(["check"], w.env)).toBe(0);
  });
  test("a second lock with nothing changed fetches nothing and writes the same bytes", () => {
    const w = world();
    main(["lock", "--registry", w.reg], w.env);
    const before = readFileSync(join(w.root, PACKAGES), "utf8");
    const n = w.fetches();
    expect(main(["lock", "--registry", w.reg], w.env)).toBe(0);
    expect(w.fetches()).toBe(n);
    expect(readFileSync(join(w.root, PACKAGES), "utf8")).toBe(before);
  });
  test("a release whose commit isn't found: nothing written, exit 1", () => {
    const w = world();
    write(join(w.reg, "B/B/Versions.toml"), `["0.2.0"]\ngit-tree-sha1 = "${"9".repeat(40)}"\n`);
    expect(main(["lock", "--registry", w.reg], w.env)).toBe(1);
    expect(w.errs.join("")).toContain("B 0.2.0: no commit of");
  });
  test("the stdlib's names: folders and pins, not the Makefile", () => {
    const w = world();
    expect([...stdlibNames(realGit, w.env.juliaSrc, w.env.julia().commit)].sort()).toEqual(["Dates", "Pkg"]);
  });
  test("a bad command line is exit 2", () => {
    const w = world();
    expect(main(["frob"], w.env)).toBe(2);
    expect(main(["lock", "--nope"], w.env)).toBe(2);
  });
});

describe("check", () => {
  const head = "# registry\tu\t" + "1".repeat(40) + "\n# julia\tv\t" + "2".repeat(40) + "\nname\tuuid\tversion\tsets\trepo\tsubdir\ttree\tcommit\tfound\trequires\n";
  const row = (name: string, sets: string, requires = "-") => `${name}\tu\t1.0.0\t${sets}\tr\t-\t${"3".repeat(40)}\t${"4".repeat(40)}\tsearch\t${requires}\n`;
  test("holds, and each fault", () => {
    const roots = "name\tsets\nA\ts,t\n";
    expect(check(roots, head + row("A", "s,t", "B") + row("B", "deps"))).toEqual([]);
    expect(check(roots, head + row("B", "deps"))).toEqual(["A: a root, not in the lock"]);
    expect(check(roots, head + row("A", "s", "B") + row("B", "deps"))).toEqual(["A: the roots put it in s,t, the lock in s"]);
    expect(check(roots, head + row("A", "s,t", "B") + row("B", "t"))).toEqual(["B: in t, but no root names it"]);
    expect(check(roots, head + row("A", "s,t", "C"))).toEqual(["A: requires C, which isn't locked"]);
  });
});
