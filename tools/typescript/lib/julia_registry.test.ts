// Tests of lib/julia_registry.ts (#4082): the registry's ranges, a scratch registry's releases and
// closure, a scratch repository as a package's remote (a tag, a moved tag, a subdir), and the lock's text.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  closure,
  compatMisses,
  fetchPinned,
  inRange,
  inSpec,
  locate,
  parseVer,
  readLock,
  readRoots,
  realGit,
  Registry,
  writeLock,
  type Pinned,
} from "./julia_registry.ts";

let tmp = "";
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "julia-registry-test-"));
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

describe("ranges", () => {
  const v = parseVer;
  test.each([
    ["0.3-0", "0.3.0", true], ["0.3-0", "0.9.9", true], ["0.3-0", "1.0.0", false], ["0.3-0", "0.2.9", false],
    ["1.2.3-1", "1.14.0", true], ["1.10.0-1", "1.14.0", true], ["1.10.0-1", "2.0.0", false],
    ["0", "0.5.1", true], ["0", "1.0.0", false], ["0.5", "0.5.7", true], ["0.5", "0.6.0", false],
    ["*", "9.9.9", true], ["1-*", "7.0.0", true], ["0.18 - 0.21", "0.21.4", true], ["0.18 - 0.21", "1.15.0", false],
  ] as const)("%s admits %s: %p", (range, ver, want) => expect(inRange(v(ver), range)).toBe(want));
  test("a prerelease is its numbers", () => expect(inRange(v("1.14.0-rc2"), "1.10-1")).toBe(true));
  test("a compat list admits by any range", () => expect(inSpec(v("1.15.0"), ["0.21", "1"])).toBe(true));
  test("two dashes are refused", () => expect(() => inRange(v("1.0.0"), "1-2-3")).toThrow("two dashes"));
});

/** A registry package: its versions (with tree, yanked) and ranged deps and compat. */
function pkg(reg: string, name: string, uuid: string, o: { repo?: string; subdir?: string; versions: Record<string, string | [string, true]>; deps?: Record<string, Record<string, string>>; compat?: Record<string, Record<string, string>> }) {
  const d = join(reg, name[0]!, name);
  write(join(d, "Package.toml"), `name = "${name}"\nuuid = "${uuid}"\nrepo = "${o.repo ?? `https://example.invalid/${name}.jl.git`}"\n${o.subdir ? `subdir = "${o.subdir}"\n` : ""}`);
  write(join(d, "Versions.toml"), Object.entries(o.versions).map(([ver, t]) =>
    `["${ver}"]\ngit-tree-sha1 = "${Array.isArray(t) ? t[0] : t}"\n${Array.isArray(t) ? "yanked = true\n" : ""}`).join("\n"));
  const ranged = (x?: Record<string, Record<string, string>>) =>
    Object.entries(x ?? {}).map(([r, kv]) => `["${r}"]\n${Object.entries(kv).map(([k, val]) => `${k} = ${val.startsWith("[") ? val : `"${val}"`}`).join("\n")}\n`).join("\n");
  if (o.deps) write(join(d, "Deps.toml"), ranged(o.deps));
  if (o.compat) write(join(d, "Compat.toml"), ranged(o.compat));
  return { uuid, path: `${name[0]}/${name}`, name };
}

function registry(dir: string, ps: { uuid: string; path: string; name: string }[]) {
  write(join(dir, "Registry.toml"), `name = "Scratch"\n[packages]\n${ps.map((p) => `${p.uuid} = { name = "${p.name}", path = "${p.path}" }`).join("\n")}\n`);
  return new Registry(dir);
}

const T = (c: string) => c.repeat(40);
const U = (c: string) => `${c.repeat(8)}-0000-0000-0000-000000000000`;

describe("Registry and closure", () => {
  const make = () => {
    const reg = join(tmp, "reg");
    return registry(reg, [
      pkg(reg, "Top", U("a"), { versions: { "1.0.0": T("1"), "1.1.0": T("2"), "2.0.0-rc1": T("3"), "1.2.0": [T("4"), true] },
        deps: { "1": { Mid: U("b"), Dates: U("e") } }, compat: { "1.0": { julia: "1.6-1" }, "1.1": { julia: "1.6-1", Mid: "0.1" } } }),
      pkg(reg, "Mid", U("b"), { versions: { "0.1.0": T("5"), "0.2.0": T("6") }, deps: { "0": { Leaf: U("c") } },
        compat: { "0.1": { julia: "1" }, "0.2": { julia: "1.15-1" } } }),
      pkg(reg, "Leaf", U("c"), { versions: { "0.3.0": T("7") } }),
      pkg(reg, "Other", U("d"), { versions: { "1.0.0": T("8") }, deps: { "1": { Leaf: U("c") } } }),
    ]);
  };
  test("a release: the newest, not yanked, not a prerelease, admitting the Julia", () => {
    const r = make().release(U("a"), parseVer("1.14.0-rc2"));
    expect(r?.version).toBe("1.1.0");
    expect(r?.tree).toBe(T("2"));
    expect(r?.compat).toEqual({ Mid: "0.1" });
    expect(make().release(U("b"), parseVer("1.14.0"))?.version).toBe("0.1.0");
    expect(make().release(U("b"), parseVer("1.15.0"))?.version).toBe("0.2.0");
  });
  test("the closure: sets, deps, stdlibs left out, requires", () => {
    const ms = closure(make(), [{ name: "Top", sets: ["s1"] }, { name: "Other", sets: ["s2", "s1"] }], new Set(["Dates"]), parseVer("1.14.0"));
    expect(ms.map((m) => [m.name, m.version, m.sets, m.requires])).toEqual([
      ["Leaf", "0.3.0", ["deps"], []],
      ["Mid", "0.1.0", ["deps"], ["Leaf"]],
      ["Other", "1.0.0", ["s1", "s2"], ["Leaf"]],
      ["Top", "1.1.0", ["s1"], ["Mid"]],
    ]);
    expect(compatMisses(ms)).toEqual([]);
  });
  test("a pick outside a dependent's compat is a miss", () => {
    const ms = closure(make(), [{ name: "Top", sets: ["s"] }], new Set(["Dates"]), parseVer("1.15.0"));
    expect(compatMisses(ms)).toEqual(["Top 1.1.0 wants Mid 0.1, has 0.2.0"]);
  });
  test("a dep neither registered nor a stdlib, and a name not registered, are refused", () => {
    expect(() => closure(make(), [{ name: "Top", sets: ["s"] }], new Set(), parseVer("1.14.0"))).toThrow("neither registered nor a stdlib");
    expect(() => closure(make(), [{ name: "Nope", sets: ["s"] }], new Set(), parseVer("1.14.0"))).toThrow("not in the registry");
  });
});

describe("locate and fetchPinned", () => {
  /** A scratch repository: a commit tagged v1.0.0, a later one, and the tag moved to it (its tree then differs). */
  const remote = () => {
    const r = join(tmp, "remote");
    mkdirSync(r, { recursive: true });
    git(r, "init", "-q", "-b", "main");
    write(join(r, "Pkg/src/Pkg.jl"), "module Pkg end\n");
    write(join(r, "README"), "one\n");
    git(r, "add", "-A");
    git(r, "commit", "-q", "-m", "one");
    const first = git(r, "rev-parse", "HEAD");
    const tree = git(r, "rev-parse", "HEAD^{tree}");
    const sub = git(r, "rev-parse", "HEAD:Pkg");
    git(r, "tag", "v1.0.0");
    write(join(r, "README"), "two\n");
    git(r, "commit", "-q", "-am", "two");
    return { url: r, first, tree, sub, second: git(r, "rev-parse", "HEAD") };
  };
  test("by its tag, its tree checked", () => {
    const r = remote();
    expect(locate(realGit, join(tmp, "loc"), { name: "Pkg", version: "1.0.0", repo: r.url, tree: r.tree })).toEqual({ commit: r.first, how: "tag v1.0.0" });
  });
  test("a subdir's tree, by the tag", () => {
    const r = remote();
    expect(locate(realGit, join(tmp, "loc"), { name: "Pkg", version: "1.0.0", repo: r.url, subdir: "Pkg", tree: r.sub })?.how).toBe("tag v1.0.0");
  });
  test("a tag whose tree differs: found by search", () => {
    const r = remote();
    git(r.url, "tag", "-f", "v1.0.0", r.second);
    expect(locate(realGit, join(tmp, "loc"), { name: "Pkg", version: "1.0.0", repo: r.url, tree: r.tree })).toEqual({ commit: r.first, how: "search" });
  });
  test("a tree nowhere in the history: null", () => {
    const r = remote();
    expect(locate(realGit, join(tmp, "loc"), { name: "Pkg", version: "1.0.0", repo: r.url, tree: T("9") })).toBeNull();
  });
  test("fetchPinned: the package's folder, reused, and a wrong tree refused", () => {
    const r = remote();
    const dir = join(tmp, "src");
    expect(fetchPinned(realGit, dir, { repo: r.url, commit: r.first, tree: r.sub, subdir: "Pkg" })).toBe(join(dir, "Pkg"));
    let fetches = 0;
    const counting = (args: string[], cwd?: string) => {
      if (args[0] === "fetch") fetches++;
      return realGit(args, cwd);
    };
    fetchPinned(counting, dir, { repo: r.url, commit: r.first, tree: r.sub, subdir: "Pkg" });
    expect(fetches).toBe(0);
    expect(() => fetchPinned(realGit, join(tmp, "src2"), { repo: r.url, commit: r.first, tree: T("9") })).toThrow("the lock says");
  });
});

describe("the files", () => {
  test("the lock's text reads back", () => {
    const row: Pinned = { name: "A", uuid: U("a"), version: "1.0.0", repo: "https://x/A.jl.git", tree: T("1"), sets: ["s", "t"], requires: ["B"], commit: T("2"), found: "tag v1.0.0" };
    const b: Pinned = { ...row, name: "B", subdir: "lib/B", sets: ["deps"], requires: [], found: "search" };
    const head = { registry: { url: "u", commit: T("3") }, julia: { version: "1.14.0-rc2", commit: T("4") } };
    expect(readLock(writeLock(head, [row, b]))).toEqual({ head, rows: [row, b] });
  });
  test("a bad SHA, a missing header and a root named twice are refused", () => {
    expect(() => readLock("# registry\tu\tc\n# julia\tv\tc\nname\tuuid\tversion\tsets\trepo\tsubdir\ttree\tcommit\tfound\trequires\nA\tu\t1\ts\tr\t-\tzz\tzz\tsearch\t-\n")).toThrow("isn't a SHA");
    expect(() => readLock("name\n")).toThrow("no `# registry` line");
    expect(() => readRoots("name\tsets\nA\ts\nA\tt\n")).toThrow("named twice");
    expect(() => readRoots("name\tsets\nA\t-\n")).toThrow("in no set");
  });
});
